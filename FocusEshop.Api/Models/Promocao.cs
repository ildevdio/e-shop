using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace FocusEshop.Api.Models
{
    public class Promocao : IEmpresa
    {
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        [Required, MaxLength(200)]
        public string Titulo { get; set; } = string.Empty;

        [MaxLength(500)]
        public string? Descricao { get; set; }

        /// <summary>"percentual" ou "valor"</summary>
        [Required, MaxLength(20)]
        public string Tipo { get; set; } = "percentual";

        public decimal Valor { get; set; }

        public DateTime? DataInicio { get; set; }
        public DateTime? DataFim { get; set; }

        public bool Ativa { get; set; } = true;

        /// <summary>
        /// Onde a promoção incide: "produto" (desconto no preço dos itens) ou
        /// "frete" (desconto no valor do frete). Separa uma regra de desconto de
        /// preço de uma promoção de frete grátis, que antes se confundiam.
        /// </summary>
        [Required, MaxLength(20)]
        public string Aplicacao { get; set; } = "produto";

        public ICollection<PromocaoProduto> Produtos { get; set; } = new List<PromocaoProduto>();

        /// <summary>
        /// Regras de cálculo. Esta coleção é a fonte de verdade do motor de
        /// precificação. <see cref="Tipo"/> e <see cref="Valor"/> acima são
        /// mantidos por compatibilidade com o formulário atual e são convertidos
        /// em uma regra equivalente sempre que a promoção é gravada.
        /// </summary>
        public ICollection<PromocaoRegra> Regras { get; set; } = new List<PromocaoRegra>();
    }

    public class PromocaoProduto : IEmpresa
    {
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int PromocaoId { get; set; }
        [JsonIgnore]
        public Promocao? Promocao { get; set; }

        public int ProdutoId { get; set; }
        public Produto? Produto { get; set; }

        /// <summary>Preço promocional fixo por produto. Null = usar o desconto da promoção (percentual/valor).</summary>
        public decimal? PrecoPromocional { get; set; }
    }

    /// <summary>
    /// Uma condição de desconto dentro de uma promoção. Modelada como linha
    /// (e não como coluna) para que novos tipos de regra entrem em uso sem
    /// exigir migração de schema.
    /// </summary>
    public class PromocaoRegra : IEmpresa
    {
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int PromocaoId { get; set; }
        [JsonIgnore]
        public Promocao? Promocao { get; set; }

        /// <summary>
        /// "percentual" (desconto %), "valor" (desconto em R$),
        /// "frete_gratis" (só faz sentido com <see cref="Promocao.Aplicacao"/> = "frete")
        /// ou "valor_minimo" (valor mínimo do pedido para a promoção valer).
        /// </summary>
        [Required, MaxLength(30)]
        public string Tipo { get; set; } = "percentual";

        /// <summary>
        /// "subtrai" (desconto sobre o preço) ou "sobreposicao"
        /// (o valor da regra é o preço final). "subtrai" é o padrão.
        /// </summary>
        [Required, MaxLength(20)]
        public string Operador { get; set; } = "subtrai";

        public decimal Valor { get; set; }

        public int Ordem { get; set; }
    }
}
