using System.Globalization;
using System.Net;
using System.Text;
using FocusEshop.Api.Services.Pagamentos;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Falsifica os três provedores de CEP usados por <c>FreteService</c>,
    /// reproduzindo os comportamentos que importam:
    ///
    /// - BrasilAPI devolve 200 mesmo para CEP que não constam na base de
    ///   coordenadas, e o que separa um CEP válido é apresenceça do bloco
    ///   <c>location</c>;
    /// - ViaCEP devolve 200 com <c>{"erro":"true"}</c> para CEP desconhecido —
    ///   testar só o status code trataria CEP inválido como válido;
    /// - o centroide do IBGE é addressing pelo código municipal, que só o
    ///   BrasilAPI ou o ViaCEP sabem dizer.
    ///
    /// Cada provedor pode ser tirado do ar isoladamente, que é o que permite
    /// testar a cadeia: um CEP que o BrasilAPI não resolve mas o ViaCEP sim
    /// chega ao centroide pelo código do IBGE.
    /// </summary>
    internal sealed class FakeCepHandler : HttpMessageHandler
    {
        private readonly Dictionary<string, (double Lat, double Lng)> _coordenadas;
        private readonly Dictionary<string, (string Uf, string CodigoIbge)> _municipios;
        private readonly Dictionary<string, (double Lat, double Lng)> _centroidesIbge;
        private readonly HashSet<string> _provedoresForaDoAr;

        public FakeCepHandler(
            Dictionary<string, (double Lat, double Lng)>? coordenadas = null,
            Dictionary<string, (string Uf, string CodigoIbge)>? municipios = null,
            Dictionary<string, (double Lat, double Lng)>? centroidesIbge = null,
            string[]? provedoresForaDoAr = null)
        {
            _coordenadas = coordenadas ?? new Dictionary<string, (double Lat, double Lng)>();
            _municipios = municipios ?? new Dictionary<string, (string Uf, string CodigoIbge)>();
            _centroidesIbge = centroidesIbge ?? new Dictionary<string, (double Lat, double Lng)>();
            _provedoresForaDoAr = new HashSet<string>(
                provedoresForaDoAr ?? Array.Empty<string>(),
                StringComparer.OrdinalIgnoreCase);
        }

        /// <summary>URLs consultadas, na ordem. Serve para provar cache e cadeia.</summary>
        public List<string> Consultas { get; } = new();

        /// <summary>
        /// CEPs consultados, sem repetição, na ordem da primeira consulta.
        ///
        /// Um CEP pode gerar até três requisições — BrasilAPI, ViaCEP e centroide
        /// do IBGE —, então contar requisições não conta CEPs. Esta lista conta
        /// CEPs, que é o que as asserções sobre a cadeia precisam saber.
        /// </summary>
        public List<string> CepsConsultados { get; } = new();

        public int ConsultasPara(string host)
            => Consultas.Count(u => u.Contains(host, StringComparison.OrdinalIgnoreCase));

        public int TotalDeConsultas => Consultas.Count;

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            var uri = request.RequestUri!;
            Consultas.Add(uri.AbsoluteUri);

            if (_provedoresForaDoAr.Contains(uri.Host))
                return Task.FromResult(Resposta(HttpStatusCode.ServiceUnavailable, "{}"));

            if (uri.Host.Contains("brasilapi", StringComparison.OrdinalIgnoreCase))
            {
                var cep = UltimoSegmento(uri);
                if (!CepsConsultados.Contains(cep)) CepsConsultados.Add(cep);
                return Task.FromResult(BrasilApi(cep));
            }

            if (uri.Host.Contains("viacep", StringComparison.OrdinalIgnoreCase))
            {
                var cep = Segmento(uri, 1);
                if (!CepsConsultados.Contains(cep)) CepsConsultados.Add(cep);
                return Task.FromResult(ViaCep(cep));
            }

            if (uri.Host.Contains("ibge", StringComparison.OrdinalIgnoreCase))
                return Task.FromResult(Ibge(DepoisDe(uri, "municipios")));

            return Task.FromResult(Resposta(HttpStatusCode.NotFound, "{}"));
        }

        private HttpResponseMessage BrasilApi(string cep)
        {
            // Base de coordenadas do BrasilAPI.
            if (_coordenadas.TryGetValue(cep, out var c))
            {
                return Resposta(HttpStatusCode.OK,
                    $"{{\"cep\":\"{cep}\",\"state\":\"SP\",\"city\":\"X\",\"ibge\":{{\"city\":\"3509502\",\"state\":\"35\"}}," +
                    $"\"location\":{{\"type\":\"Point\",\"coordinates\":{{\"longitude\":\"{Num(c.Lng)}\",\"latitude\":\"{Num(c.Lat)}\"}}}}}}");
            }

            // CEP que o ViaCEP conhece mas o BrasilAPI não tem coordenada: resposta
            // 200 sem o bloco location, como o serviço real devolve.
            if (_municipios.TryGetValue(cep, out var m))
                return Resposta(HttpStatusCode.OK,
                    $"{{\"cep\":\"{cep}\",\"state\":\"{m.Uf}\",\"ibge\":{{\"city\":\"{m.CodigoIbge}\"}}}}");

            return Resposta(HttpStatusCode.NotFound, "{}");
        }

        private HttpResponseMessage ViaCep(string cep)
        {
            if (_municipios.TryGetValue(cep, out var m))
            {
                return Resposta(HttpStatusCode.OK,
                    $"{{\"cep\":\"{cep}\",\"localidade\":\"X\",\"uf\":\"{m.Uf}\",\"ibge\":\"{m.CodigoIbge}\"}}");
            }

            if (_coordenadas.TryGetValue(cep, out var c))
                return Resposta(HttpStatusCode.OK,
                    $"{{\"cep\":\"{cep}\",\"localidade\":\"X\",\"uf\":\"SP\",\"ibge\":\"3509502\"}}");

            // ViaCEP responde 200 mesmo quando não conhece o CEP.
            return Resposta(HttpStatusCode.OK, "{\"erro\":\"true\"}");
        }

        private HttpResponseMessage Ibge(string codigoMunicipio)
        {
            if (!_centroidesIbge.TryGetValue(codigoMunicipio, out var centro))
                return Resposta(HttpStatusCode.NotFound, "{}");

            // Polígono em L, para o centroide ponderado por área cair no vértice de
            // 90 graus. Um quadrado daria o mesmo resultado pela média simples dos
            // vértices, e o teste passaria mesmo com a fórmula errada.
            var d = 0.02d;
            var (lng, lat) = (centro.Lng, centro.Lat);
            var anel = new[]
            {
                $"[{Num(lng)},{Num(lat)}]",
                $"[{Num(lng + 2 * d)},{Num(lat)}]",
                $"[{Num(lng + 2 * d)},{Num(lat + 2 * d)}]",
                $"[{Num(lng)},{Num(lat + 2 * d)}]"
            };

            // Fecha na ordem: anel, coordinates, geometry, feature, features, root.
            return Resposta(HttpStatusCode.OK,
                "{\"type\":\"FeatureCollection\",\"features\":[{\"type\":\"Feature\",\"geometry\":{" +
                $"\"type\":\"Polygon\",\"coordinates\":[[{string.Join(",", anel)}]]}}}}]}}");
        }

        private static string Segmento(Uri uri, int indice)
        {
            var partes = uri.AbsolutePath.Trim('/').Split('/');
            return indice < partes.Length ? Uri.UnescapeDataString(partes[indice]) : "";
        }

        /// <summary>
        /// Último segmento do caminho, para URLs cujo recurso é o fim da rota
        /// (<c>/api/cep/v2/{cep}</c>).
        /// </summary>
        private static string UltimoSegmento(Uri uri)
            => Uri.UnescapeDataString(uri.AbsolutePath.Trim('/').Split('/').Last());

        /// <summary>
        /// Segmento que vem depois de um marcador, para URLs com sufixo
        /// (<c>/ws/{cep}/json/</c>, <c>/malhas/municipios/{codigo}</c>). Ler pela
        /// posição fixa é frágil: qualquer trecho novo no caminho desloca o
        /// índice e o fake passa a responder "CEP desconhecido" para tudo.
        /// </summary>
        private static string DepoisDe(Uri uri, string marcador)
        {
            var partes = uri.AbsolutePath.Trim('/').Split('/');
            var indice = Array.IndexOf(partes, marcador);
            return indice >= 0 && indice + 1 < partes.Length
                ? Uri.UnescapeDataString(partes[indice + 1])
                : "";
        }

        private static string Num(double valor) => valor.ToString("0.##########", CultureInfo.InvariantCulture);

        private static HttpResponseMessage Resposta(HttpStatusCode status, string json)
            => new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
    }

    /// <summary>
    /// Falso factory que devolve o mesmo handler para todos os clients, evitando
    /// qualquer chamada de rede durante os testes.
    /// </summary>
    internal sealed class FakeHttpClientFactory : IHttpClientFactory
    {
        private readonly HttpMessageHandler _handler;

        public FakeHttpClientFactory(HttpMessageHandler handler) => _handler = handler;

        public HttpClient CreateClient(string name) => new(_handler, disposeHandler: false);
    }

    /// <summary>
    /// O provedor de pagamento atrás da interface, sem rede. Devolve o status
    /// que o teste pediu e guarda o que recebeu, para que as asserções
    /// confiram a <b>chamada</b> (valor cobrado, token recebido) em vez de
    /// adivinhar o que saiu.
    ///
    /// Não traduz status: quem traduz é <see cref="PagamentoCartao"/>, que tem
    /// teste próprio. Aqui só se entrega o que um provedor devolveria.
    /// </summary>
    internal sealed class GatewayPagamentoFalso : IPagamentoGateway
    {
        /// <summary>false simula servidor sem MP_ACCESS_TOKEN.</summary>
        public bool Configuravel { get; set; } = true;

        /// <summary>true simula rede fora: a chamada falha, o cartão não.</summary>
        public bool SemResposta { get; set; }

        public string StatusRetornado { get; set; } = "approved";

        public string? MotivoRetornado { get; set; }

        private int _proximoId = 1;

        public List<ComandoPagamento> Cobrancas { get; } = new();
        public List<string> Consultas { get; } = new();

        /// <summary>O que a consulta ao provedor devolve, por id.</summary>
        private readonly Dictionary<string, string> _consultaveis = new();

        public string Provedor => "mercadopago";

        public bool Configurado => Configuravel;

        public void Registrar(string externoId, string status) => _consultaveis[externoId] = status;

        public Task<RespostaGateway> CriarPagamentoAsync(ComandoPagamento comando, CancellationToken ct = default)
        {
            Cobrancas.Add(comando);

            if (SemResposta)
                return Task.FromResult(RespostaGateway.Falha("Sem resposta do provedor."));

            var externoId = $"mp-{_proximoId++}";
            _consultaveis[externoId] = StatusRetornado;
            return Task.FromResult(RespostaGateway.Ok(externoId, StatusRetornado, MotivoRetornado));
        }

        public Task<RespostaGateway?> ConsultarPagamentoAsync(string externoId, CancellationToken ct = default)
        {
            Consultas.Add(externoId);

            if (!_consultaveis.TryGetValue(externoId, out var status))
                return Task.FromResult<RespostaGateway?>(null);

            return Task.FromResult<RespostaGateway?>(RespostaGateway.Ok(externoId, status, null));
        }
    }

    internal static class CepsConhecidos
    {
        public const string SaoPaulo = "01001000";
        public const string Campinas = "13010000";
        public const string RioDeJaneiro = "20040020";

        /// <summary>
        /// CEP que nenhum provedor do fake conhece. O nome é do fake, não da
        /// realidade: 99999999 é um CEP real e válido (Sarandi/PR), então usá-lo
        /// com um provedor de verdade devolveria sucesso, não erro.
        /// </summary>
        public const string CepSemResposta = "99999999";

        /// <summary>Código municipal do IBGE de Campinas, usado pela cadeia ViaCEP → IBGE.</summary>
        public const string IbgeCampinas = "3509502";

        public const string UfCampinas = "SP";

        public static Dictionary<string, (double Lat, double Lng)> MapaPadrao() => new()
        {
            [SaoPaulo] = (-23.5505, -46.6333),
            [Campinas] = (-22.9058, -47.0608),
            [RioDeJaneiro] = (-22.9068, -43.1729)
        };

        /// <summary>
        /// UF e código do IBGE por CEP, para o provedor que não entrega coordenada.
        /// </summary>
        public static Dictionary<string, (string Uf, string CodigoIbge)> MunicipiosPadrao() => new()
        {
            [SaoPaulo] = ("SP", "3550308"),
            [Campinas] = (UfCampinas, IbgeCampinas),
            [RioDeJaneiro] = ("RJ", "3304557")
        };

        /// <summary>Centroide que o fake do IBGE devolve para cada código municipal.</summary>
        public static Dictionary<string, (double Lat, double Lng)> CentroidesPadrao() => new()
        {
            [IbgeCampinas] = (-22.9058, -47.0608)
        };
    }
}
