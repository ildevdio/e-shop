using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Parcela de um título. Sempre vinculada a um título; não existe parcela
    /// solta. <c>Status</c>: Pendente, Pago, Atrasado, Cancelado.
    /// </summary>
    public class Parcela : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int TituloId { get; set; }
        public Titulo? Titulo { get; set; }

        public int NumeroParcela { get; set; } // 1, 2, 3...

        [Column(TypeName = "numeric(18,2)")]
        public decimal Valor { get; set; }

        public DateTime DataVencimento { get; set; }

        public DateTime? DataPagamento { get; set; }

        /// <summary>Valor efetivamente pago na parcela. Pode diferir de Valor (desconto/juros).</summary>
        [Column(TypeName = "numeric(18,2)")]
        public decimal? ValorPago { get; set; }

        [Required]
        [StringLength(20)]
        public string Status { get; set; } = "Pendente"; // Pendente, Pago, Atrasado, Cancelado

        [StringLength(500)]
        public string? Observacao { get; set; }
    }
}
