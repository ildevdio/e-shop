namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Preço de frete por estado, que tem precedência sobre a escada de distância.
    ///
    /// A escada de <see cref="FaixaFrete"/> responde "quanto custa por quilômetro",
    /// o que é ruim para loja brasileira: a distância entre duas capitais do mesmo
    /// estado pode custar mais que entre estados vizinhos. Quando existe linha para
    /// a UF do destino, ela manda e a distância nem é consultada.
    ///
    /// Uma linha de região não tem <c>AteKm</c>: distância e UF são chaves
    /// diferentes, e misturá-las numa tabela só produziria meia linha vazia em vez
    /// de um mecanismo limpo. A precedência fica explícita em
    /// <c>PrecificacaoService</c>: região por UF, senão escada por distância.
    ///
    /// A tabela começa vazia, e vazia significa "não configurado" — o
    /// comportamento de uma loja que nunca tocou nesse cadastro é idêntico ao de
    /// antes, porque só a escada de distância responde.
    /// </summary>
    public class RegiaoFrete : IEmpresa
    {
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        /// <summary>Sigla da unidade federativa, em maiúsculas: "SP".</summary>
        public string Uf { get; set; } = string.Empty;

        /// <summary>Preço da rota somente-ida. É a base do cálculo.</summary>
        public decimal Valor { get; set; }

        /// <summary>
        /// Preço da rota ida-e-volta. Quando nulo, vale 2 × <see cref="Valor"/>.
        /// </summary>
        public decimal? ValorIdaVolta { get; set; }

        public int Ordem { get; set; }
    }
}
