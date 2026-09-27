using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace FocusEshop.Api.Models
{
    public class Pedido : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int? ClienteId { get; set; }
        public Cliente? Cliente { get; set; }

        [StringLength(200)]
        public string? SolicitanteNome { get; set; }

        [StringLength(30)]
        public string? SolicitanteTelefone { get; set; }

        [StringLength(20)]
        public string? CpfCnpj { get; set; }

        [StringLength(10)]
        public string? Cep { get; set; }

        [StringLength(200)]
        public string? Logradouro { get; set; }

        [StringLength(20)]
        public string? Numero { get; set; }

        [StringLength(100)]
        public string? Complemento { get; set; }

        [StringLength(100)]
        public string? Bairro { get; set; }

        [StringLength(100)]
        public string? Cidade { get; set; }

        [StringLength(2)]
        public string? Estado { get; set; }

        public bool EnderecoConfere { get; set; }

        [Required]
        [StringLength(50)]
        public string Status { get; set; } = "Pendente";

        [Required]
        [StringLength(20)]
        public string TipoEntrega { get; set; } = "Entrega";

        /// <summary>
        /// "Ida" ou "IdaEVolta". Define se o frete foi cobrado uma ou duas vezes.
        /// Colunas novas recebem "Ida", que é o comportamento anterior.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string TipoRota { get; set; } = "Ida";

        /// <summary>
        /// Frete calculado pelo servidor no momento da criação. Fica separado de
        /// <see cref="Acrescimo"/> para preservar o valor original mesmo depois
        /// de a equipe ajustar o acréscimo manualmente na edição do pedido.
        /// </summary>
        public decimal ValorFrete { get; set; }

        [StringLength(50)]
        public string? Pagamento { get; set; }

        public int? PrazoPagamentoDias { get; set; }

        public decimal Desconto { get; set; }
        public decimal Acrescimo { get; set; }
        public decimal ValorFinal { get; set; }

        public int? CupomId { get; set; }
        public Cupom? Cupom { get; set; }
        public decimal DescontoCupom { get; set; }

        public decimal PesoTotal { get; set; }
        public decimal ValorTotal { get; set; }
        public DateTime DataCriacao { get; set; } = DateTime.UtcNow;

        [StringLength(500)]
        public string? Observacao { get; set; }

        public bool LiberadoFinanceiro { get; set; }

        /// <summary>
        /// Quando a conferência terminou e quem terminou. Um pedido só chega a
        /// ProntoEntrega por aqui, então é a única prova de que alguém olhou os
        /// itens de verdade.
        /// </summary>
        public DateTime? ConferidoEm { get; set; }
        public int? ConferidoPorUsuarioId { get; set; }
        public Usuario? ConferidoPorUsuario { get; set; }

        public ICollection<ItemPedido> Itens { get; set; } = new List<ItemPedido>();
        public ICollection<EntregaPedido> EntregaPedidos { get; set; } = new List<EntregaPedido>();
    }
}
