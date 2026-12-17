using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Uma tentativa de pagamento por cartão de um pedido.
    ///
    /// O dado do cartão não existe aqui nem em lugar nenhum do sistema: o
    /// formulário roda no navegador pelo SDK do provedor, que devolve um token
    /// de uso único, e este registro guarda só o resultado da conversa com o
    /// provedor - quem é, quanto valia e o que o provedor respondeu.
    ///
    /// Fica separado de <see cref="Pedido.Pagamento"/> (a forma escolhida) de
    /// propósito: "o cliente escolheu cartão" e "o cartão passou" são duas
    /// verdades diferentes, e só a segunda pode liberar a separação. Um mesmo
    /// pedido pode ter várias tentativas - cartão recusado, cartão novo,
    /// token sem resposta - e a história inteira precisa continuar de pé.
    /// </summary>
    public class PagamentoTentativa : IEmpresa
    {
        /// <summary>Em conversa com o provedor, ainda. Não é aprovação.</summary>
        public const string StatusPendente = "Pendente";

        /// <summary>O provedor confirmou a cobrança.</summary>
        public const string StatusAprovado = "Aprovado";

        /// <summary>O provedor recusou. Não é para tentar passar sozinho depois.</summary>
        public const string StatusRecusado = "Recusado";

        /// <summary>Desistência - normalmente o pedido venceu o prazo e foi cancelado.</summary>
        public const string StatusCancelado = "Cancelado";

        /// <summary>Devolvido ao cliente pelo provedor.</summary>
        public const string StatusEstornado = "Estornado";

        [Key]
        public int Id { get; set; }

        public int EmpresaId { get; set; } = 0;

        public int PedidoId { get; set; }
        public Pedido? Pedido { get; set; }

        [Required]
        [StringLength(30)]
        public string Provedor { get; set; } = "mercadopago";

        /// <summary>
        /// Identificador do pagamento dentro do provedor. Nulo quando a
        /// tentativa nem chegou a ser enviada (falha de rede, sem credencial) -
        /// e nesse caso não há o que consultar lá fora.
        /// </summary>
        [StringLength(60)]
        public string? ExternoId { get; set; }

        /// <summary>"credito" ou "debito". Derivado da forma escolhida no checkout.</summary>
        [Required]
        [StringLength(20)]
        public string Metodo { get; set; } = "credito";

        /// <summary>Valor cobrado no provedor. Sempre o do pedido lido no banco.</summary>
        public decimal Valor { get; set; }

        [Required]
        [StringLength(20)]
        public string Status { get; set; } = StatusPendente;

        /// <summary>
        /// O status exatamente como o provedor o escreveu (ex. "in_process").
        /// Guardado cru para conferência posterior; a decisão usa o <see cref="Status"/>.
        /// </summary>
        [StringLength(40)]
        public string? StatusProvedor { get; set; }

        /// <summary>
        /// Motivo legível de uma recusa, ou a observação do provedor. Nada de
        /// número de cartão, código de segurança ou nome do titular: esse
        /// texto vem da resposta do provedor, que não devolve esses campos.
        /// </summary>
        [StringLength(400)]
        public string? Motivo { get; set; }

        public DateTime CriadaEm { get; set; } = DateTime.UtcNow;

        /// <summary>
        /// Prazo em que o pedido é cancelado sozinho por falta de aprovação.
        /// </summary>
        public DateTime ExpiraEm { get; set; }

        public DateTime? AprovadaEm { get; set; }

        /// <summary>Da última fala com o provedor (criação, webhook ou consulta).</summary>
        public DateTime? AtualizadaEm { get; set; }
    }
}
