using System.Net;
using System.Text;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Responde no formato da BrasilAPI (v2) usado por <c>FreteService</c>:
    /// <c>{ "location": { "coordinates": { "longitude": "-46.6333", "latitude": "-23.5505" } } }</c>.
    /// CEPs não mapeados devolvem 404, como a API real.
    /// </summary>
    internal sealed class FakeCepHandler : HttpMessageHandler
    {
        private readonly Dictionary<string, (double Lat, double Lng)> _coordenadas;

        public FakeCepHandler(Dictionary<string, (double Lat, double Lng)>? coordenadas = null)
        {
            _coordenadas = coordenadas ?? new Dictionary<string, (double Lat, double Lng)>();
        }

        /// CEPs consultados, na ordem, para validar cache/ordem de chamadas.
        public List<string> CepsConsultados { get; } = new();

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var cep = request.RequestUri!.AbsolutePath.Split('/').Last();
            CepsConsultados.Add(cep);

            if (!_coordenadas.TryGetValue(cep, out var c))
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound));

            var json = $"{{\"location\":{{\"coordinates\":{{\"longitude\":\"{c.Lng.ToString(System.Globalization.CultureInfo.InvariantCulture)}\",\"latitude\":\"{c.Lat.ToString(System.Globalization.CultureInfo.InvariantCulture)}\"}}}}}}";

            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(json, Encoding.UTF8, "application/json")
            });
        }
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

    internal static class CepsConhecidos
    {
        public const string SaoPaulo = "01001000";
        public const string Campinas = "13010000";
        public const string RioDeJaneiro = "20040020";
        public const string CepInexistente = "99999999";

        public static Dictionary<string, (double Lat, double Lng)> MapaPadrao() => new()
        {
            [SaoPaulo] = (-23.5505, -46.6333),
            [Campinas] = (-22.9058, -47.0608),
            [RioDeJaneiro] = (-22.9068, -43.1729)
        };
    }
}
