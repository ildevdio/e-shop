using System.Globalization;
using System.Text.Json;
using FocusEshop.Api.Models;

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
    /// Resultado da consulta de frete. "Fora da área de entrega" é um estado de
    /// negócio válido, não um erro: por isso <see cref="Disponivel"/> e não exceção.
    /// </summary>
    public sealed record ResultadoFreteSimulacao(
        bool Disponivel,
        double DistanciaKm,
        decimal ValorFrete,
        FaixaFrete? Faixa,
        string Mensagem)
    {
        /// <summary>Preço da faixa considerando ida e volta, para exibição e conferência.</summary>
        public decimal ValorIdaVolta => Faixa is null ? 0 : (Faixa.ValorIdaVolta ?? Faixa.Valor * 2m);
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

        Task<(double Lat, double Lng)?> BuscarCoordenadas(string cep);

        Task<ResultadoFreteSimulacao> CalcularAsync(
            bool freteAtivo,
            string? cepOrigem,
            double? origemLat,
            double? origemLng,
            string? cepDestino,
            IReadOnlyCollection<FaixaFrete> faixas,
            string? tipoRota = null);
    }

    public class FreteService : IFreteService
    {
        private readonly IHttpClientFactory _httpClientFactory;

        public FreteService(IHttpClientFactory httpClientFactory)
        {
            _httpClientFactory = httpClientFactory;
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
            try
            {
                var http = _httpClientFactory.CreateClient();
                using var resp = await http.GetAsync($"https://brasilapi.com.br/api/cep/v2/{cep}");
                if (!resp.IsSuccessStatusCode)
                    return null;

                using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync());
                if (!doc.RootElement.TryGetProperty("location", out var location))
                    return null;
                var coords = location.GetProperty("coordinates");
                if (!TryLerCoordenada(coords, "latitude", out var lat)) return null;
                if (!TryLerCoordenada(coords, "longitude", out var lng)) return null;
                return (lat, lng);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[BuscarCoordenadas] CEP={cep} ERRO: {ex}");
                return null;
            }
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

        public async Task<ResultadoFreteSimulacao> CalcularAsync(
            bool freteAtivo,
            string? cepOrigem,
            double? origemLat,
            double? origemLng,
            string? cepDestino,
            IReadOnlyCollection<FaixaFrete> faixas,
            string? tipoRota = null)
        {
            if (!freteAtivo)
                return Indisponivel("A entrega com taxa de frete não está habilitada.");

            var cepOrigemLimpo = LimparCep(cepOrigem);
            var cepDestinoLimpo = LimparCep(cepDestino);

            if (cepOrigemLimpo.Length != 8)
                return Indisponivel("Cadastre o CEP da empresa na configuração para calcular o frete.");

            if (cepDestinoLimpo.Length != 8)
                return Indisponivel("Informe um CEP de destino válido.");

            if (!origemLat.HasValue || !origemLng.HasValue)
            {
                var coordsOrigem = await BuscarCoordenadas(cepOrigemLimpo);
                if (coordsOrigem is null)
                    return Indisponivel("Não foi possível localizar o CEP da empresa. Confira o CEP cadastrado.");

                origemLat = coordsOrigem.Value.Lat;
                origemLng = coordsOrigem.Value.Lng;
            }

            var coordsDestino = await BuscarCoordenadas(cepDestinoLimpo);
            if (coordsDestino is null)
                return Indisponivel("CEP de destino não encontrado. Confira e tente novamente.");

            var distanciaKm = DistanciaKm(origemLat.Value, origemLng.Value, coordsDestino.Value.Lat, coordsDestino.Value.Lng);

            var faixa = SelecionarFaixa(distanciaKm, faixas);

            if (faixa == null)
                return new ResultadoFreteSimulacao(
                    false,
                    distanciaKm,
                    0,
                    null,
                    "O endereço informado está fora da área de entrega.");

            var valor = ValorDaFaixa(faixa, tipoRota);
            var valorIdaVolta = faixa.ValorIdaVolta ?? faixa.Valor * 2m;
            var sufixo = TipoRota.EhIdaEVolta(tipoRota) ? " (ida e volta)" : string.Empty;

            return new ResultadoFreteSimulacao(
                true,
                distanciaKm,
                valor,
                faixa,
                $"Frete{sufixo} de R$ {valor.ToString("0.##", CultureInfo.InvariantCulture)} para até {faixa.AteKm.ToString("0.#", CultureInfo.InvariantCulture)} km.");
        }

        private static ResultadoFreteSimulacao Indisponivel(string mensagem)
            => new(false, 0, 0, null, mensagem);
    }
}
