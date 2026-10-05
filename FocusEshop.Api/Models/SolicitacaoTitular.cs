using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Canal de entrada do titular exercising um direito do art. 18º, com a
    /// trilha de quem atendeu e por quê.
    ///
    /// A LGPD dá ao titular nove direitos e dá ao controlador a obrigação de
    /// "receber requerimento de oposição" e de garantir correção e eliminação
    /// (art. 18º). O problema prático é que <em>garantir</em> é diferente de
    /// <em>executar</em>: se o pedido chega por telefone e ninguém anota, o
    /// controlador não consegue demonstrar depois que atendeu no prazo, que é
    /// exatamente o que se pergunta numa fiscalização.
    ///
    /// Por isso o pedido entra no banco na hora em que chega. A execução
    /// acontece em tools separadas e degrada: o que não pode mais ser feito é
    /// o pedido não existir.
    ///
    /// O prazo do art. 19º, II - 15 dias para resposta completa - fica
    /// calculado em <see cref="PrazoEm"/> no momento da abertura, não
    /// consultado na hora de exibir. Um prazo recalculado a partir de "agora"
    /// é sempre 15 dias e nunca denuncia atraso nenhum.
    /// </summary>
    public class SolicitacaoTitular : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        public int ClienteId { get; set; }
        public Cliente? Cliente { get; set; }

        /// <summary>
        /// Um dos direitos do art. 18º, em nome curto estável:
        /// "Acesso", "Portabilidade", "Correcao", "Eliminacao",
        /// "Anonimizacao", "RevogacaoDeConsentimento" ou "Informacao".
        /// </summary>
        [Required]
        [StringLength(40)]
        public string Tipo { get; set; } = "Acesso";

        /// <summary>
        /// "Aberta", "EmAndamento", "Atendida" ou "Recusada".
        /// Recusada continua sendo um registro válido: negar um pedido com
        /// justificativa (art. 16) é melhor do que deixá-lo sem resposta.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Situacao { get; set; } = "Aberta";

        /// <summary>
        /// Texto do titular, ou o motivo informado pelo atendente no momento do
        /// registro. Preserva a palavra de quem pediu.
        /// </summary>
        [StringLength(1000)]
        public string? Descricao { get; set; }

        /// <summary>
        /// O que foi feito ou por que não foi possível. Basis legal.
        /// </summary>
        [StringLength(1000)]
        public string? Resposta { get; set; }

        /// <summary>
        /// Como o pedido chegou: "Loja", "Email", "Telefone", "Presencial".
        /// </summary>
        [StringLength(20)]
        public string Origem { get; set; } = "Loja";

        [StringLength(45)]
        public string? IpAddress { get; set; }

        public DateTime AbertaEm { get; set; } = DateTime.UtcNow;

        /// <summary>
        /// Prazo legal do art. 19º, II, calculado na abertura.
        /// </summary>
        public DateTime PrazoEm { get; set; } = DateTime.UtcNow.AddDays(15);

        public DateTime? AtendidaEm { get; set; }
        public int? AtendidaPorUsuarioId { get; set; }
        public Usuario? AtendidaPorUsuario { get; set; }
    }
}