using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Título a pagar ou a receber. <c>Tipo</c> define o comportamento:
    /// "Pagar" = saída de dinheiro (contas a pagar), "Receber" = entrada
    /// (contas a receber). O saldo é mantido em <c>ValorPago</c> e
    /// <c>Status</c> reflete Aberto / Parcial / Quitado / Vencido / Cancelado.
    /// </summary>
    public class Titulo : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        [Required]
        [StringLength(20)]
        public string Tipo { get; set; } = "Receber"; // Pagar | Receber

        [Required]
        [StringLength(200)]
        public string Descricao { get; set; } = string.Empty;

        [StringLength(100)]
        public string? NumeroDocumento { get; set; }

        [Column(TypeName = "numeric(18,2)")]
        public decimal ValorTotal { get; set; }

        /// <summary>Valor já quitado (soma das parcelas pagas). Nunca recebido do cliente.</summary>
        [Column(TypeName = "numeric(18,2)")]
        public decimal ValorPago { get; set; } = 0;

        [Required]
        [StringLength(20)]
        public string Status { get; set; } = "Aberto"; // Aberto, Parcial, Quitado, Vencido, Cancelado

        public int? ClienteId { get; set; }
        public Cliente? Cliente { get; set; }

        public DateTime DataEmissao { get; set; } = DateTime.UtcNow;
        public DateTime? DataVencimento { get; set; }

        [StringLength(500)]
        public string? Observacao { get; set; }

        public ICollection<Parcela> Parcelas { get; set; } = new List<Parcela>();
    }
}
