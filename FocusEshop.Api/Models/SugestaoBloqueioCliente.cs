using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Sugestão de bloqueio de cliente feita por qualquer setor. Um usuário do
    /// setor Financeiro avalia e aprova ou rejeita. Quando aprovada, o cliente
    /// fica com <c>BloqueadoFinanceiro = true</c> e seus pedidos são barrados.
    /// <c>Status</c>: Pendente, Aprovada, Rejeitada.
    /// </summary>
    public class SugestaoBloqueioCliente : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int ClienteId { get; set; }
        public Cliente? Cliente { get; set; }

        [Required]
        [StringLength(1000)]
        public string Motivo { get; set; } = string.Empty;

        [Required]
        [StringLength(20)]
        public string Status { get; set; } = "Pendente"; // Pendente, Aprovada, Rejeitada

        public int SugeridoPorUsuarioId { get; set; }
        public Usuario? SugeridoPorUsuario { get; set; }

        public DateTime SugeridoEm { get; set; } = DateTime.UtcNow;

        public int? AnalisadoPorUsuarioId { get; set; }
        public Usuario? AnalisadoPorUsuario { get; set; }

        public DateTime? AnalisadoEm { get; set; }

        [StringLength(1000)]
        public string? ObservacaoAnalise { get; set; }
    }
}
