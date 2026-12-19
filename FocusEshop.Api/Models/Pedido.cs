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

        /// <summary>
        /// Quanto o cliente vai entregar, ou entregou, para este pedido. Faz
        /// sentido apenas para pagamento em dinheiro, e o troco é a diferença
        /// para o <see cref="ValorFinal"/>.
        ///
        /// Enquanto <see cref="PagamentoRecebidoEm"/> for nulo isto é uma
        /// declaração de intenção: o cliente pediu troco no site e ninguém
        /// verificou. Com o carimbo preenchido, é um fato: o dinheiro entrou na
        /// gaveta de quem recebeu. A distinção existe porque o caixa do mês
        /// fecha sobre os fatos, e somar uma promessa de pagamento é somar
        /// dinheiro que ninguém pagou.
        /// </summary>
        public decimal? ValorRecebido { get; set; }

        /// <summary>
        /// Diferença entre o que o cliente entregou e o total. Sempre calculado
        /// pelo servidor a partir de <see cref="ValorRecebido"/> e
        /// <see cref="ValorFinal"/> - nunca recebido do cliente. Fica em zero
        /// quando não há valor informado.
        /// </summary>
        public decimal Troco { get; set; }

        /// <summary>
        /// Quando o recebimento foi confirmado com dinheiro em mãos, e por
        /// quem. Nulo enquanto o valor for só declaração.
        /// </summary>
        public DateTime? PagamentoRecebidoEm { get; set; }
        public int? PagamentoRecebidoPorUsuarioId { get; set; }
        public Usuario? PagamentoRecebidoPorUsuario { get; set; }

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
        /// Etiqueta do fluxo deste pedido, sobrepondo a configuração da empresa:
        /// liga ou desliga a etapa de separação só para ele. Nulo = segue a
        /// configuração da empresa (<see cref="ConfiguracaoSistema.SeparacaoAtiva"/>).
        /// </summary>
        public bool? SeparacaoAtiva { get; set; }

        /// <summary>
        /// Liga ou desliga a etapa de conferência só para este pedido. Nulo =
        /// segue a configuração da empresa (<see cref="ConfiguracaoSistema.ConferenciaAtiva"/>).
        /// </summary>
        public bool? ConferenciaAtiva { get; set; }

        /// <summary>
        /// Permite bloquear a emissão de etiquetas (caixa, itens, postal) para
        /// este pedido. Nulo = permitido, que é o comportamento padrão.
        /// </summary>
        public bool? EmitirEtiquetas { get; set; }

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
