using System.Globalization;
using System.Net;
using System.Text.Json;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Services
{
    /// <summary>Tipos de rota suportados no cálculo de frete.</summary>
    public static class TipoRota
    {
        public const string Ida = "Ida";
        public const string IdaEVolta = "IdaEVolta";

        /// <summary>
        /// Normaliza o texto recebido. Qualquer valor que não seja reconhecidamente
        /// "ida e volta" cai para "Ida", que é o comportamento histórico e o mais
        /// barato para o cliente — o servidor nunca deve errar a favor de si.
        /// </summary>
        public static string Normalizar(string? tipoRota)
            => string.Equals(tipoRota, IdaEVolta, StringComparison.OrdinalIgnoreCase)
                ? IdaEVolta
                : Ida;

        public static bool EhIdaEVolta(string? tipoRota) => Normalizar(tipoRota) == IdaEVolta;
    }

    /// <summary>
    /// Por que a geocodificação de um CEP terminou como terminou.
    ///
    /// A distinção entre <see cref="NaoEncontrado"/> e <see cref="Indisponivel"/> é o
    /// que separa um erro do cliente de uma falha nossa, e as duas não podem virar a
    /// mesma mensagem: mandar o cliente "confira seu CEP" quando o serviço está fora
    /// do ar faz ele perder a venda por um motivo que não é dele.
    /// </summary>
    public enum StatusGeocodificacao
    {
        /// <summary>Coordenadas obtidas.</summary>
        Ok,

        /// <summary>
        /// O CEP existe e a UF é conhecida, mas nenhum provedor entregou
        /// coordenada. Serve ao preço por região, que não precisa de distância.
        /// </summary>
        SemCoordenadas,

        /// <summary>Nenhum provedor conhece este CEP.</summary>
        NaoEncontrado,

        /// <summary>Os provedores falharam por rede, timeout ou erro do serviço.</summary>
        Indisponivel
    }

    /// <summary>Resultado da consulta de um CEP, já vindo do cache quando possível.</summary>
    public sealed class ResultadoGeocodificacao
    {
        public StatusGeocodificacao Status { get; init; }
        public double? Lat { get; init; }
        public double? Lng { get; init; }
        public string? Uf { get; init; }
        public string? CodigoIbge { get; init; }
        public string? Origem { get; init; }

        /// <summary>Prova de que a consulta foi respondida sem sair para a rede.</summary>
        public bool VeioDoCache { get; init; }

        public bool TemCoordenadas => Lat.HasValue && Lng.HasValue;

        public static ResultadoGeocodificacao NaoEncontrado() =>
            new() { Status = StatusGeocodificacao.NaoEncontrado };

        public static ResultadoGeocodificacao Indisponivel() =>
            new() { Status = StatusGeocodificacao.Indisponivel };
    }

    /// <summary>Por que o frete não pôde ser calculado.</summary>
    public enum MotivoFreteIndisponivel
    {
        Nenhum,
        FreteDesativado,
        CepOrigemInvalido,
        CepDestinoInvalido,
        OrigemNaoLocalizada,
        DestinoNaoEncontrado,
        ServicoIndisponivel,
        ForaDaArea
    }

    /// <summary>
    /// Resultado da consulta de frete. "Fora da área de entrega" é um estado de
    /// negócio válido, não um erro técnico: por isso o motivo, e não a exceção,
    /// é que diz ao chamador o que aconteceu.
    /// </summary>
    public sealed record ResultadoFreteSimulacao(
        bool Disponivel,
        double DistanciaKm,
        decimal ValorFrete,
        FaixaFrete? Faixa,
        string Mensagem,
        MotivoFreteIndisponivel Motivo = MotivoFreteIndisponivel.Nenhum,
        string? Uf = null,
        RegiaoFrete? Regiao = null,
        string? OrigemCoordenadas = null)
    {
        /// <summary>Preço da faixa considerando ida e volta, para exibição e conferência.</summary>
        public decimal ValorIdaVolta => Faixa is null ? 0 : (Faixa.ValorIdaVolta ?? Faixa.Valor * 2m);

        /// <summary>
        /// Verdadeiro quando a falha é nossa ou do serviço externo — não uma resposta
        /// de negócio. Não muda o desfecho da cotação (frete indisponível bloqueia
        /// em qualquer canal); serve para o texto de erro distinguir "não atendemos
        /// ali" de "não conseguimos consultar o CEP agora".
        /// </summary>
        public bool FalhaTecnica =>
            Motivo is MotivoFreteIndisponivel.ServicoIndisponivel
                 or MotivoFreteIndisponivel.DestinoNaoEncontrado
                 or MotivoFreteIndisponivel.CepDestinoInvalido
                 or MotivoFreteIndisponivel.CepOrigemInvalido
                 or MotivoFreteIndisponivel.OrigemNaoLocalizada;
    }

    public interface IFreteService
    {
        /// Normaliza um CEP para os 8 dígitos esperados.
        string LimparCep(string? cep);

        /// Distância em linha reta (Haversine), em quilômetros.
        double DistanciaKm(double lat1, double lng1, double lat2, double lng2);

        /// Primeira faixa cuja distância máxima cobre a distância informada.
        /// Retorna null quando a distância está fora de todas as faixas.
        FaixaFrete? SelecionarFaixa(double distanciaKm, IReadOnlyCollection<FaixaFrete> faixas);

        /// Preço da faixa para o tipo de rota informado. Ida e volta sem valor
        /// próprio cai em 2 × <see cref="FaixaFrete.Valor"/>.
        decimal ValorDaFaixa(FaixaFrete faixa, string? tipoRota);

        /// Coordenadas do CEP, ou null quando não foi possível obtê-las.
        Task<(double Lat, double Lng)?> BuscarCoordenadas(string cep);

        /// Geocodificação completa, com cache e cadeia de provedores.
        Task<ResultadoGeocodificacao> ConsultarCepAsync(string? cep);

        Task<ResultadoFreteSimulacao> CalcularAsync(
            bool freteAtivo,
            string? cepOrigem,
            double? origemLat,
            double? origemLng,
            string? cepDestino,
            IReadOnlyCollection<FaixaFrete> faixas,
            string? tipoRota = null,
            IReadOnlyCollection<RegiaoFrete>? regioes = null);
    }

    public class FreteService : IFreteService
    {
        /// <summary>
        /// Client nomeado da geocodificação, com timeout curto. O default do
        /// HttpClient é 100 s: uma consulta travada segurava a requisição de
        /// cotação por quase dois minutos, e o cliente da loja só via um erro
        /// genérico depois de todo esse tempo.
        /// </summary>
        public const string ClienteGeocodificacao = "geocodificacao";

        /// <summary>
        /// Tempo que uma resposta Negativemente consultada fica guardada. Curto de
        /// propósito: um CEP errado no formulário é comum e não deve ficar
        /// bloqueado por semanas, mas também não deve gerar uma chamada externa a
        /// cada tentativa.
        /// </summary>
        private static readonly TimeSpan ValidadeNegativo = TimeSpan.FromHours(12);

        /// <summary>
        /// Tempo que uma resposta positiva fica guardada. Coordenada de CEP não muda
        /// com o tempo, então o cache é praticamente permanente; a validade existe
        /// apenas para permitir uma reconsulta forçada quando o dado for corrigido.
        /// </summary>
        private static readonly TimeSpan ValidadePositivo = TimeSpan.FromDays(30);

        private readonly IHttpClientFactory _httpClientFactory;
        private readonly AppDbContext? _context;

        public FreteService(IHttpClientFactory httpClientFactory, AppDbContext? context = null)
        {
            _httpClientFactory = httpClientFactory;
            _context = context;
        }

        public string LimparCep(string? cep) => new((cep ?? "").Where(char.IsDigit).Take(8).ToArray());

        public double DistanciaKm(double lat1, double lng1, double lat2, double lng2)
        {
            const double raioTerra = 6371;
            double dLat = (lat2 - lat1) * Math.PI / 180;
            double dLng = (lng2 - lng1) * Math.PI / 180;
            double a = Math.Sin(dLat / 2) * Math.Sin(dLat / 2) +
                       Math.Cos(lat1 * Math.PI / 180) * Math.Cos(lat2 * Math.PI / 180) *
                       Math.Sin(dLng / 2) * Math.Sin(dLng / 2);
            return raioTerra * 2 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(1 - a));
        }

        public FaixaFrete? SelecionarFaixa(double distanciaKm, IReadOnlyCollection<FaixaFrete> faixas)
        {
            if (faixas.Count == 0 || distanciaKm < 0)
                return null;

            return faixas
                .Where(f => distanciaKm <= (double)f.AteKm)
                .OrderBy(f => f.AteKm)
                .FirstOrDefault();
        }

        public decimal ValorDaFaixa(FaixaFrete faixa, string? tipoRota)
            => TipoRota.EhIdaEVolta(tipoRota)
                ? faixa.ValorIdaVolta ?? faixa.Valor * 2m
                : faixa.Valor;

        public async Task<(double Lat, double Lng)?> BuscarCoordenadas(string cep)
        {
            var resultado = await ConsultarCepAsync(cep);
            return resultado.TemCoordenadas ? (resultado.Lat!.Value, resultado.Lng!.Value) : null;
        }

        #region Geocodificação

        /// <summary>
        /// Geocodifica um CEP consultando o cache antes de qualquer rede.
        ///
        /// A cadeia de provedores é BrasilAPI → ViaCEP → centroide do IBGE. A ordem
        /// não é decorativa: o IBGE só é endereçável pelo código municipal, e quem
        /// fornece esse código é o BrasilAPI ou o ViaCEP. Um CEP que a BrasilAPI não
        /// conhece ainda assim é consultado nos outros dois, porque a cobertura
        /// deles é diferente.
        /// </summary>
        public async Task<ResultadoGeocodificacao> ConsultarCepAsync(string? cep)
        {
            var limpo = LimparCep(cep);
            if (limpo.Length != 8)
                return ResultadoGeocodificacao.NaoEncontrado();

            var doCache = await TentarCacheAsync(limpo);
            if (doCache is not null)
                return doCache;

            double? lat = null, lng = null;
            string? uf = null, codigoIbge = null, origem = null;
            var algumProvedorConhece = false;
            var algumProvedorFalhou = false;

            var brasil = await ConsultarBrasilApiAsync(limpo);
            if (brasil.Dados is not null)
            {
                algumProvedorConhece = true;
                lat = brasil.Dados.Lat; lng = brasil.Dados.Lng;
                uf = brasil.Dados.Uf ?? uf;
                codigoIbge = brasil.Dados.CodigoIbge ?? codigoIbge;
                if (lat is not null && lng is not null)
                    origem = "brasilapi";
            }
            else if (brasil.Falhou)
            {
                algumProvedorFalhou = true;
            }

            // O ViaCEP entra sempre: mesmo sem coordenada, é ele que costuma trazer a
            // UF, e a UF sozinha já resolve o preço por região.
            var viaCep = await ConsultarViaCepAsync(limpo);
            if (viaCep.Dados is not null)
            {
                algumProvedorConhece = true;
                uf ??= viaCep.Dados.Uf;
                codigoIbge ??= viaCep.Dados.CodigoIbge;
                if (origem is null)
                    origem = "viacep";
            }
            else if (viaCep.Falhou)
            {
                algumProvedorFalhou = true;
            }

            // Centroide do município é o último recurso de coordenada.
            if (lat is null || lng is null)
            {
                if (codigoIbge is not null)
                {
                    var centroide = await ConsultarCentroideIbgeAsync(codigoIbge);
                    if (centroide is not null)
                    {
                        lat = centroide.Value.Lat;
                        lng = centroide.Value.Lng;
                        origem = "ibge";
                    }
                }
            }

            ResultadoGeocodificacao resultado;
            if (lat is not null && lng is not null)
                resultado = new ResultadoGeocodificacao
                {
                    Status = StatusGeocodificacao.Ok,
                    Lat = lat, Lng = lng, Uf = uf, CodigoIbge = codigoIbge, Origem = origem
                };
            else if (algumProvedorConhece)
                // O CEP existe, mas ninguém entregou coordenada. Não é erro: é o
                // caso em que a UF salva o cálculo pelo preço por região.
                resultado = new ResultadoGeocodificacao
                {
                    Status = StatusGeocodificacao.SemCoordenadas,
                    Uf = uf, CodigoIbge = codigoIbge, Origem = origem
                };
            else if (algumProvedorFalhou)
                resultado = ResultadoGeocodificacao.Indisponivel();
            else
                resultado = ResultadoGeocodificacao.NaoEncontrado();

            await GravarCacheAsync(limpo, resultado);
            return resultado;
        }

        private async Task<ResultadoGeocodificacao?> TentarCacheAsync(string cep)
        {
            if (_context is null) return null;

            var linha = await _context.CepsGeocodificados
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Cep == cep);

            if (linha is null) return null;

            var idade = DateTime.UtcNow - linha.ConsultadoEm;
            if (!linha.NaoEncontrado && idade > ValidadePositivo) return null;
            if (linha.NaoEncontrado && idade > ValidadeNegativo) return null;

            if (linha.NaoEncontrado)
                return new ResultadoGeocodificacao
                {
                    Status = StatusGeocodificacao.NaoEncontrado, VeioDoCache = true
                };

            return new ResultadoGeocodificacao
            {
                Status = linha.TemCoordenadas ? StatusGeocodificacao.Ok : StatusGeocodificacao.SemCoordenadas,
                Lat = linha.Latitude,
                Lng = linha.Longitude,
                Uf = linha.Uf,
                CodigoIbge = linha.CodigoIbge,
                Origem = linha.Origem,
                VeioDoCache = true
            };
        }

        private async Task GravarCacheAsync(string cep, ResultadoGeocodificacao resultado)
        {
            if (_context is null) return;

            var linha = new CepGeocodificado
            {
                Cep = cep,
                Latitude = resultado.Lat,
                Longitude = resultado.Lng,
                Uf = resultado.Uf,
                CodigoIbge = resultado.CodigoIbge,
                Origem = resultado.Origem,
                NaoEncontrado = resultado.Status == StatusGeocodificacao.NaoEncontrado,
                ConsultadoEm = DateTime.UtcNow
            };

            try
            {
                _context.CepsGeocodificados.Add(linha);
                await _context.SaveChangesAsync();
            }
            catch (Exception ex)
            {
                // Falha de cache não pode derrubar o frete: a resposta do provedor
                // já está na mão e é válida. Perde-se só o economia de chamada.
                Console.Error.WriteLine($"[FreteService] falha ao gravar cache do CEP {cep}: {ex.Message}");
            }
        }

        private sealed record ProvedorCep(double? Lat, double? Lng, string? Uf, string? CodigoIbge);

        /// <summary>
        /// Resposta de um provedor, em três estados.
        ///
        /// A distinção entre "não conhece" e "falhou" é o que permite dizer ao
        /// cliente a coisa certa. Um 404 de todos os provedores significa que o CEP
        /// não existe, e aí o culpado é o CEP. Um 503 ou um timeout é falha nossa,
        /// e mandar o cliente revisar o endereço o faz perder a venda por um motivo
        /// que não tem nada a ver com ele. Tratar os dois como a mesma coisa foi o
        /// que produzia a mensagem errada.
        /// </summary>
        private readonly record struct RespostaProvedor(ProvedorCep? Dados, bool Falhou)
        {
            public static RespostaProvedor ComDados(ProvedorCep dados) => new(dados, false);
            public static RespostaProvedor SemDados() => new(null, false);
            public static RespostaProvedor ComFalha() => new(null, true);
        }

        /// <summary>
        /// BrasilAPI: coordenada (ponto), UF e código do IBGE.
        /// </summary>
        private async Task<RespostaProvedor> ConsultarBrasilApiAsync(string cep)
        {
            var resposta = await ConsultarAsync($"https://brasilapi.com.br/api/cep/v2/{cep}");
            if (resposta.Documento is not { } doc)
                return resposta.Falhou ? RespostaProvedor.ComFalha() : RespostaProvedor.SemDados();

            using (doc)
            {
                // A API responde 200 mesmo para CEP que não constam na base de
                // coordenadas; o que separa um CEP válido é a presença do bloco
                // location. Ausência de coordenada aqui é "sem dados", não falha.
                if (!doc.RootElement.TryGetProperty("location", out var location) ||
                    !location.TryGetProperty("coordinates", out var coords))
                    return RespostaProvedor.SemDados();

                if (!TryLerCoordenada(coords, "latitude", out var lat) ||
                    !TryLerCoordenada(coords, "longitude", out var lng))
                    return RespostaProvedor.SemDados();

                return RespostaProvedor.ComDados(
                    new ProvedorCep(lat, lng, LerTexto(doc.RootElement, "state"), LerCodigoIbge(doc.RootElement)));
            }
        }

        /// <summary>
        /// ViaCEP: sem coordenada, mas com UF e código do IBGE — que é o que abre a
        /// porta para o centroide do IBGE e para o preço por região.
        /// </summary>
        private async Task<RespostaProvedor> ConsultarViaCepAsync(string cep)
        {
            var resposta = await ConsultarAsync($"https://viacep.com.br/ws/{cep}/json/");
            if (resposta.Documento is not { } doc)
                return resposta.Falhou ? RespostaProvedor.ComFalha() : RespostaProvedor.SemDados();

            using (doc)
            {
                // ViaCEP responde 200 com {"erro":"true"} para CEP desconhecido. Ler
                // só o status code trataria um CEP inválido como válido.
                if (doc.RootElement.TryGetProperty("erro", out var erro) &&
                    erro.ValueKind is JsonValueKind.String or JsonValueKind.True)
                    return RespostaProvedor.SemDados();

                var uf = LerTexto(doc.RootElement, "uf");
                if (string.IsNullOrWhiteSpace(uf))
                    return RespostaProvedor.SemDados();

                return RespostaProvedor.ComDados(
                    new ProvedorCep(null, null, uf, LerTexto(doc.RootElement, "ibge")));
            }
        }

        /// <summary>
        /// Centroide do polígono municipal no IBGE, como último recurso de
        /// coordenada. A resposta traz a malha inteira, então o centroide é
        /// calculado aqui pelo anel de maior área.
        /// </summary>
        private async Task<(double Lat, double Lng)?> ConsultarCentroideIbgeAsync(string codigoIbge)
        {
            var url = "https://servicodados.ibge.gov.br/api/v3/malhas/municipios/" +
                      Uri.EscapeDataString(codigoIbge) +
                      "?formato=application/vnd.geo+json&qualidade=minima";

            var doc = await ConsultarAsync(url);
            if (doc.Documento is not { } documento)
                return null;

            using (documento)
            {
                if (!documento.RootElement.TryGetProperty("features", out var features) ||
                    features.ValueKind != JsonValueKind.Array)
                    return null;

                var aneis = new List<List<(double Lng, double Lat)>>();

                foreach (var feature in features.EnumerateArray())
                {
                    if (!feature.TryGetProperty("geometry", out var geometry)) continue;
                    if (!geometry.TryGetProperty("coordinates", out var coordenadas)) continue;

                    // O GeoJSON do IBGE é Polygon ou MultiPolygon, e os dois têm a
                    // mesma raiz — a diferença está só na profundidade. Ler por
                    // profundidade é mais seguro que testar a forma: município com
                    // ilha (Niterói, Santos) vem como MultiPolygon, e um teste
                    // errado ali devolveria o centroide do polígono errado.
                    var anel = LerAnelExterno(coordenadas);
                    if (anel.Count >= 3) aneis.Add(anel);
                }

                var maior = AnelDeMaiorArea(aneis);
                return maior is not null ? Centroidede(maior) : null;
            }
        }

        /// <summary>
        /// Extrai o anel externo de <c>coordinates</c>, seja Polygon
        /// (<c>[anel]</c>) ou MultiPolygon (<c>[poligono]</c>). Escolhe o
        /// polígono de maior área em vez do primeiro: em MultiPolygon o primeiro
        /// pode ser uma ilha minuscule, e o centroide dela fica longe do município.
        /// </summary>
        private static List<(double Lng, double Lat)> LerAnelExterno(JsonElement coordenadas)
        {
            if (coordenadas.ValueKind != JsonValueKind.Array || coordenadas.GetArrayLength() == 0)
                return new List<(double Lng, double Lat)>();

            // Polygon: coordenadas[0] é o anel externo, e é ele que LerAnel quer.
            // Passar a lista inteira faria LerAnel iterar sobre anéis em vez de
            // pontos, cada posição lida como um array e descartada — o resultado
            // seria um centroide nulo silenciosamente.
            if (EhPosicao(coordenadas[0]))
                return LerAnel(coordenadas[0]);

            // MultiPolygon: coordenadas[0] é um polígono, e cada um tem um anel
            // externo em [0].
            var candidatos = new List<List<(double Lng, double Lat)>>();
            foreach (var poligono in coordenadas.EnumerateArray())
            {
                if (poligono.ValueKind != JsonValueKind.Array || poligono.GetArrayLength() == 0) continue;
                var anel = LerAnel(poligono[0]);
                if (anel.Count >= 3) candidatos.Add(anel);
            }

            return AnelDeMaiorArea(candidatos) ?? new List<(double Lng, double Lat)>();
        }

        /// <summary>
        /// Verdadeiro quando o elemento é uma posição <c>[lng, lat]</c> — isto é,
        /// quando o primeiro item é numérico. É o teste que separa anel de polígono
        /// sem depender do nome do tipo declarado.
        /// </summary>
        private static bool EhPosicao(JsonElement elemento)
        {
            if (elemento.ValueKind != JsonValueKind.Array || elemento.GetArrayLength() == 0) return false;
            var primeiro = elemento[0];
            if (primeiro.ValueKind != JsonValueKind.Array || primeiro.GetArrayLength() == 0) return false;
            return primeiro[0].ValueKind is JsonValueKind.Number or JsonValueKind.String;
        }

        private static List<(double Lng, double Lat)> LerAnel(JsonElement coordenadas)
        {
            var pontos = new List<(double Lng, double Lat)>();
            if (coordenadas.ValueKind != JsonValueKind.Array) return pontos;

            foreach (var ponto in coordenadas.EnumerateArray())
            {
                if (ponto.ValueKind != JsonValueKind.Array || ponto.GetArrayLength() < 2) continue;
                if (!TryLerNumero(ponto[0], out var lng)) continue;
                if (!TryLerNumero(ponto[1], out var lat)) continue;
                pontos.Add((lng, lat));
            }

            return pontos;
        }

        private static List<(double Lng, double Lat)>? AnelDeMaiorArea(List<List<(double Lng, double Lat)>> aneis)
        {
            List<(double Lng, double Lat)>? maior = null;
            var maiorArea = 0d;

            foreach (var anel in aneis)
            {
                var area = Math.Abs(AreaComShoelace(anel));
                if (area > maiorArea)
                {
                    maiorArea = area;
                    maior = anel;
                }
            }

            return maior;
        }

        private static double AreaComShoelace(List<(double Lng, double Lat)> anel)
        {
            var soma = 0d;
            for (var i = 0; i < anel.Count; i++)
            {
                var (lng1, lat1) = anel[i];
                var (lng2, lat2) = anel[(i + 1) % anel.Count];
                soma += lng1 * lat2 - lng2 * lat1;
            }

            return soma / 2d;
        }

        private static (double Lat, double Lng)? Centroidede(List<(double Lng, double Lat)> anel)
        {
            var cx = 0d;
            var cy = 0d;
            var area = 0d;

            for (var i = 0; i < anel.Count; i++)
            {
                var (lng1, lat1) = anel[i];
                var (lng2, lat2) = anel[(i + 1) % anel.Count];
                var cruz = lng1 * lat2 - lng2 * lat1;
                area += cruz;
                cx += (lng1 + lng2) * cruz;
                cy += (lat1 + lat2) * cruz;
            }

            area /= 2d;
            if (Math.Abs(area) < 1e-12) return null;

            return (cy / (6d * area), cx / (6d * area));
        }

        /// <summary>
        /// Executa o GET e classifica a resposta.
        ///
        /// Um 404 é o serviço dizendo que não conhece o CEP, e não
        /// indisponibilidade. O resto — 429, 5xx, timeout, DNS — é falha. Colapsar
        /// os dois em "não respondeu" é o que fazia a mensagem de "CEP não
        /// encontrado" aparecer quando o serviço é que estava fora do ar, e mandava
        /// o cliente revisar um endereço que estava certo.
        ///
        /// Devolve o documento em vez de usar <c>out</c> porque um método assíncrono
        /// não aceita parâmetro <c>out</c>.
        /// </summary>
        private async Task<RespostaHttp> ConsultarAsync(string url)
        {
            HttpResponseMessage? resposta = null;

            try
            {
                var http = _httpClientFactory.CreateClient(ClienteGeocodificacao);
                resposta = await http.GetAsync(url);

                if (resposta.StatusCode == HttpStatusCode.NotFound)
                    return RespostaHttp.NaoEncontrado();

                if (!resposta.IsSuccessStatusCode)
                {
                    Console.Error.WriteLine(
                        $"[FreteService] {new Uri(url).Host} HTTP {(int)resposta.StatusCode}");
                    return RespostaHttp.ComFalha();
                }

                await using var stream = await resposta.Content.ReadAsStreamAsync();
                return RespostaHttp.Com(await JsonDocument.ParseAsync(stream));
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[FreteService] {new Uri(url).Host} ERRO: {ex.Message}");
                return RespostaHttp.ComFalha();
            }
            finally
            {
                resposta?.Dispose();
            }
        }

        private readonly record struct RespostaHttp(JsonDocument? Documento, bool Falhou)
        {
            public static RespostaHttp Com(JsonDocument documento) => new(documento, false);
            public static RespostaHttp NaoEncontrado() => new(null, false);
            public static RespostaHttp ComFalha() => new(null, true);
        }

        private static string? LerTexto(JsonElement raiz, string propriedade)
            => raiz.TryGetProperty(propriedade, out var el) && el.ValueKind == JsonValueKind.String
                ? el.GetString()
                : null;

        private static string? LerCodigoIbge(JsonElement raiz)
        {
            if (!raiz.TryGetProperty("ibge", out var ibge)) return null;
            if (ibge.ValueKind == JsonValueKind.String) return ibge.GetString();
            if (ibge.ValueKind == JsonValueKind.Object && ibge.TryGetProperty("city", out var city))
                return LerTexto(ibge, "city");
            return null;
        }

        /// <summary>
        /// A BrasilAPI devolve as coordenadas como string, mas o contrato do serviço
        /// já mudou para número em outros endpoints. Aceitar os dois formatos evita
        /// que uma mudança do lado deles derrube o frete inteiro: uma falha aqui
        /// aparece para o cliente como "CEP não encontrado", que é enganoso.
        /// </summary>
        private static bool TryLerCoordenada(JsonElement coords, string propriedade, out double valor)
        {
            valor = 0;
            if (!coords.TryGetProperty(propriedade, out var el))
                return false;

            switch (el.ValueKind)
            {
                case JsonValueKind.Number when el.TryGetDouble(out valor):
                    return true;
                case JsonValueKind.String:
                    return double.TryParse(
                        el.GetString(),
                        NumberStyles.Float,
                        CultureInfo.InvariantCulture,
                        out valor);
                default:
                    return false;
            }
        }

        private static bool TryLerNumero(JsonElement el, out double valor)
        {
            valor = 0;
            switch (el.ValueKind)
            {
                case JsonValueKind.Number when el.TryGetDouble(out valor):
                    return true;
                case JsonValueKind.String:
                    return double.TryParse(
                        el.GetString(),
                        NumberStyles.Float,
                        CultureInfo.InvariantCulture,
                        out valor);
                default:
                    return false;
            }
        }

        #endregion

        public async Task<ResultadoFreteSimulacao> CalcularAsync(
            bool freteAtivo,
            string? cepOrigem,
            double? origemLat,
            double? origemLng,
            string? cepDestino,
            IReadOnlyCollection<FaixaFrete> faixas,
            string? tipoRota = null,
            IReadOnlyCollection<RegiaoFrete>? regioes = null)
        {
            if (!freteAtivo)
                return Indisponivel("A entrega com taxa de frete não está habilitada.", MotivoFreteIndisponivel.FreteDesativado);

            var cepOrigemLimpo = LimparCep(cepOrigem);
            var cepDestinoLimpo = LimparCep(cepDestino);

            if (cepOrigemLimpo.Length != 8)
                return Indisponivel("Cadastre o CEP da empresa na configuração para calcular o frete.", MotivoFreteIndisponivel.CepOrigemInvalido);

            if (cepDestinoLimpo.Length != 8)
                return Indisponivel("Informe um CEP de destino válido.", MotivoFreteIndisponivel.CepDestinoInvalido);

            if (!origemLat.HasValue || !origemLng.HasValue)
            {
                var coordsOrigem = await ConsultarCepAsync(cepOrigemLimpo);
                if (!coordsOrigem.TemCoordenadas)
                {
                    return Indisponivel(
                        "Não foi possível localizar o CEP da empresa. Confira o CEP cadastrado.",
                        coordsOrigem.Status == StatusGeocodificacao.NaoEncontrado
                            ? MotivoFreteIndisponivel.OrigemNaoLocalizada
                            : MotivoFreteIndisponivel.ServicoIndisponivel);
                }

                origemLat = coordsOrigem.Lat;
                origemLng = coordsOrigem.Lng;
            }

            // Locais em vez dos parâmetros: o compilador não acompanha o
            // estreitamento de null através da reatribuição acima, e um .Value
            // silenciosamente vazio aqui viraria distância 0 — que é o menor
            // preço possível, ou seja, a falha mais cara possível.
            var latOrigem = origemLat ?? throw new InvalidOperationException("Origem sem latitude.");
            var lngOrigem = origemLng ?? throw new InvalidOperationException("Origem sem longitude.");

            var destino = await ConsultarCepAsync(cepDestinoLimpo);
            var latDestino = destino.Lat;
            var lngDestino = destino.Lng;

            // Preço por região tem precedência sobre a escada de distância, e não
            // precisa de coordenada: só da UF. É o que mantém o frete calculável
            // quando os provedores de geocodificação estão fora.
            if (destino.Uf is not null && regioes is not null)
            {
                var regiao = regioes.FirstOrDefault(r =>
                    string.Equals(r.Uf, destino.Uf, StringComparison.OrdinalIgnoreCase));

                if (regiao is not null)
                {
                    var valorRegiao = TipoRota.EhIdaEVolta(tipoRota)
                        ? regiao.ValorIdaVolta ?? regiao.Valor * 2m
                        : regiao.Valor;

                    return new ResultadoFreteSimulacao(
                        true,
                        0,
                        valorRegiao,
                        null,
                        $"Frete de R$ {valorRegiao.ToString("0.##", CultureInfo.InvariantCulture)} para {regiao.Uf.ToUpperInvariant()}.",
                        MotivoFreteIndisponivel.Nenhum,
                        destino.Uf.ToUpperInvariant(),
                        regiao,
                        destino.Origem);
                }
            }

            if (!latDestino.HasValue || !lngDestino.HasValue)
            {
                return destino.Status switch
                {
                    StatusGeocodificacao.NaoEncontrado => Indisponivel(
                        "CEP de destino não encontrado. Confira e tente novamente.",
                        MotivoFreteIndisponivel.DestinoNaoEncontrado),

                    // O CEP existe e a loja não tem preço por UF, mas a distância é
                    // indispensável aqui: sem coordenada não há como saber se está
                    // dentro da área.
                    _ => Indisponivel(
                        "Não foi possível consultar o CEP agora. Tente novamente em instantes.",
                        MotivoFreteIndisponivel.ServicoIndisponivel)
                };
            }

            var distanciaKm = DistanciaKm(latOrigem, lngOrigem, latDestino.Value, lngDestino.Value);

            var faixa = SelecionarFaixa(distanciaKm, faixas);

            if (faixa == null)
                return new ResultadoFreteSimulacao(
                    false,
                    distanciaKm,
                    0,
                    null,
                    "O endereço informado está fora da área de entrega.",
                    MotivoFreteIndisponivel.ForaDaArea,
                    destino.Uf?.ToUpperInvariant(),
                    null,
                    destino.Origem);

            var valor = ValorDaFaixa(faixa, tipoRota);
            var sufixo = TipoRota.EhIdaEVolta(tipoRota) ? " (ida e volta)" : string.Empty;

            return new ResultadoFreteSimulacao(
                true,
                distanciaKm,
                valor,
                faixa,
                $"Frete{sufixo} de R$ {valor.ToString("0.##", CultureInfo.InvariantCulture)} para até {faixa.AteKm.ToString("0.#", CultureInfo.InvariantCulture)} km.",
                MotivoFreteIndisponivel.Nenhum,
                destino.Uf?.ToUpperInvariant(),
                null,
                destino.Origem);
        }

        private static ResultadoFreteSimulacao Indisponivel(string mensagem, MotivoFreteIndisponivel motivo)
            => new(false, 0, 0, null, mensagem, motivo);
    }
}
