using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    public class ItemPedido : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int PedidoId { get; set; }
        public Pedido? Pedido { get; set; }

        public int ProdutoId { get; set; }
        public Produto? Produto { get; set; }

        public decimal Quantidade { get; set; }
        public decimal PrecoUnitario { get; set; }
        public decimal PesoUnitario { get; set; }

        public bool Separado { get; set; } = false;

        public int? SeparadoPorUsuarioId { get; set; }
        public Usuario? SeparadoPorUsuario { get; set; }

        /// <summary>
        /// Conferência do item. Deliberadamente separada de <see cref="Separado"/> e
        /// de <see cref="Status"/>: separação e conferência são etapas distintas do
        /// fluxo e podem ocorrer em ordens diferentes. Se compartilhassem o mesmo
        /// campo, uma etapa sobrescreveria a outra e o pedido poderia avançar sem
        /// ter passado pela outra.
        /// </summary>
        public bool Conferido { get; set; } = false;

        public int? ConferidoPorUsuarioId { get; set; }
        public Usuario? ConferidoPorUsuario { get; set; }

        /// <summary>
        /// Código de barras do item no momento do pedido.
        ///
        /// É cópia do <c>Produto.CodigoERP</c> por dois motivos: o operador bipa o
        /// que está impresso na caixa, e uma alteração de cadastro não pode
        /// reescrever o que foi pedido. Para itens criados antes deste campo
        /// existir, o valor é nulo e a conferência cai no código atual do produto.
        /// </summary>
        [StringLength(50)]
        public string? CodigoBarras { get; set; }

        [Required]
        [StringLength(50)]
        public string Status { get; set; } = "Pendente";
    }
}
