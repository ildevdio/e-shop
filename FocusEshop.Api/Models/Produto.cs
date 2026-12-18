using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace FocusEshop.Api.Models
{
    public class Produto : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        [Required]
        [StringLength(150)]
        public string Nome { get; set; } = string.Empty;

        public decimal PesoUnidade { get; set; }

        [StringLength(50)]
        public string CodigoERP { get; set; } = string.Empty;

        public int? DepartamentoId { get; set; }

        [ForeignKey(nameof(DepartamentoId))]
        public Departamento? Departamento { get; set; }

        public int? CategoriaId { get; set; }

        [ForeignKey(nameof(CategoriaId))]
        public Categoria? Categoria { get; set; }

        public int? SubCategoriaId { get; set; }

        [ForeignKey(nameof(SubCategoriaId))]
        public SubCategoria? SubCategoria { get; set; }

        public int? MarcaId { get; set; }

        [ForeignKey(nameof(MarcaId))]
        public Marca? Marca { get; set; }

        public decimal PrecoVarejo { get; set; }

        /// <summary>Custo de aquisição. Base da margem nos relatórios.</summary>
        public decimal PrecoCusto { get; set; }

        public decimal PrecoAtacado { get; set; }

        public decimal QuantidadeMinimaAtacado { get; set; } = 5;

        public bool VendidoAGranel { get; set; }

        [StringLength(50)]
        public string? Embalagem { get; set; }

        [StringLength(50)]
        public string? UnidadeVenda { get; set; }

        /// <summary>
        /// Categorias de detalhes do produto em JSON: [{ titulo, conteudo,
        /// exibicao: "chip" | "texto" | "aba" }]. "chip" aparece junto ao
        /// nome, "texto" no corpo e "aba" na seção de detalhes da vitrine.
        /// </summary>
        public string? DetalhesJson { get; set; }

        [StringLength(200)]
        public string? ImagemUrl { get; set; }

        [JsonIgnore]
        public byte[]? ImagemBytes { get; set; }

        [StringLength(30)]
        public string? ImagemContentType { get; set; }

        public bool Ativo { get; set; } = true;

        public bool Destaque { get; set; }

        public decimal Estoque { get; set; }

        public decimal ValorFrete { get; set; }
    }
}
