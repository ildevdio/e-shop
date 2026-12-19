using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Uma variação vendável de um produto: tamanho, cor, sabor, embalagem...
    /// O <see cref="Nome"/> é o rótulo que o cliente vê ("M", "Azul", "500g").
    /// Preço e estoque são próprios quando informados; preço nulo herda o do
    /// produto pai, e o estoque é sempre da variação.
    /// </summary>
    public class ProdutoVariacao : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int ProdutoId { get; set; }

        [JsonIgnore]
        [ForeignKey(nameof(ProdutoId))]
        public Produto? Produto { get; set; }

        [Required]
        [StringLength(100)]
        public string Nome { get; set; } = string.Empty;

        [StringLength(50)]
        public string CodigoERP { get; set; } = string.Empty;

        /// <summary>Preço próprio da variação. Nulo herda o preço do produto.</summary>
        public decimal? PrecoVarejo { get; set; }
        public decimal? PrecoAtacado { get; set; }

        public decimal Estoque { get; set; }

        public int Ordem { get; set; }

        public bool Ativo { get; set; } = true;
    }
}
