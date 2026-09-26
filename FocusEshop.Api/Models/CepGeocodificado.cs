namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Geocodificação de CEP em memória, persistida no banco.
    ///
    /// Sem esta tabela, cada cotação e cada criação de pedido fazia uma consulta
    /// HTTP a um serviço público de CEP. Sob carga — ou quando esse serviço passa
    /// por rate limit ou queda — a consulta falhava, e a falha de frete virava
    /// frete grátis. Com o cache, o serviço externo é consultado uma vez por CEP e
    /// nunca mais para aquele CEP.
    ///
    /// Implementa <b>não</b> <see cref="IEmpresa"/> de propósito: coordenada de CEP
    /// é dado de referência, igual para todas as lojas. Um tenant não deve conseguir
    /// filtrar nem apagar o cache dos outros, e um tenant que crescer não duplica
    /// a mesma linha.
    /// </summary>
    public class CepGeocodificado
    {
        /// <summary>Chave primária: os 8 dígitos do CEP, sem máscara.</summary>
        public string Cep { get; set; } = string.Empty;

        public double? Latitude { get; set; }
        public double? Longitude { get; set; }

        /// <summary>Sigla da UF, quando algum dos provedoresinformou.</summary>
        public string? Uf { get; set; }

        /// <summary>
        /// Código municipal do IBGE. É o que permite chegar no centroide quando a
        /// fonte primária de coordenadas falha.
        /// </summary>
        public string? CodigoIbge { get; set; }

        /// <summary>
        /// Qual provedor respondeu: "brasilapi", "ibge" ou "viacep". Guarda de onde
        /// veio o dado — importante quando o IBGE muda o formato da resposta e o
        /// centroide começa a sair errado.
        /// </summary>
        public string? Origem { get; set; }

        /// <summary>
        /// Marcado quando o CEP foi consultado e nenhum provedor o conhecia. Existe
        /// para não repetir a consulta a cada cotação de um CEP digitado errado:
        /// o resultado negativo também é um resultado.
        /// </summary>
        public bool NaoEncontrado { get; set; }

        public DateTime ConsultadoEm { get; set; }

        /// <summary>
        /// Verdadeiro quando há coordenadas suficientes para medir distância.
        /// </summary>
        public bool TemCoordenadas => Latitude.HasValue && Longitude.HasValue;
    }
}
