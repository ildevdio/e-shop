using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Avaliação de um produto feita pelo cliente da vitrine.
    ///
    /// Guarda a nota, o comentário e as fotos enviadas. `Aprovada` existe para
    /// o lojista poder esconder uma avaliação ofensiva sem apagar o histórico.
    /// </summary>
    public class AvaliacaoProduto : IEmpresa
    {
        [Key]
        public int Id { get; set; }

        public int EmpresaId { get; set; }

        public int ProdutoId { get; set; }

        [ForeignKey(nameof(ProdutoId))]
        public Produto? Produto { get; set; }

        /// <summary>Cliente identificado, quando a avaliação veio de uma sessão de conta.</summary>
        public int? ClienteId { get; set; }

        [StringLength(120)]
        public string Nome { get; set; } = string.Empty;

        [Range(1, 5)]
        public int Nota { get; set; }

        [StringLength(2000)]
        public string? Comentario { get; set; }

        /// <summary>URLs das fotos enviadas pelo cliente, em JSON.</summary>
        public string? FotosJson { get; set; }

        public bool Aprovada { get; set; } = true;

        public DateTime CriadoEm { get; set; } = DateTime.UtcNow;
    }
}
