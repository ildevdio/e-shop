using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    public class EntregaPedido : IEmpresa
    {
        public int EntregaId { get; set; }
        public Entrega? Entrega { get; set; }

        public int PedidoId { get; set; }
        public Pedido? Pedido { get; set; }

        public int EmpresaId { get; set; } = 0;
    }
}
