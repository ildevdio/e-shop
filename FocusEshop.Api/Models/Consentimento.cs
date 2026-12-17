using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Prova de que a pessoa aceitaou uma finalidade de tratamento (art. 8º da
    /// LGPD).
    ///
    /// A LGPD põe sobre o controlador o ônus da prova de que o consentimento
    /// foi dado de forma livre, informada e inequívoca (art. 8º, §2º). Isso
    /// significa que guardar só um booleano não basta: precisa dar conta de
    /// <em>qual</em> finalidade foi aceita, <em>qual</em> versão do aviso de
    /// privacidade estava na tela no momento, <em>quando</em> e <em>de onde</em>.
    /// É por isso que esta tabela carrega a versão da política e o origem, e não
    /// apenas o sim.
    ///
    /// <see cref="ClienteId"/> é anulável de propósito. O checkout da loja
    /// aceita pedido de convidado, e nesse caso o pedido nasce sem
    /// <c>ClienteId</c> - mas o consentimento continua devendo existir, porque
    /// foi uma pessoa que autorizou o tratamento do próprio pedido. Quando
    /// houver cliente, os dois vínculos ficam preenchidos e o mesmo titular pode
    /// ter consentimentos de compras diferentes.
    /// </summary>
    public class Consentimento : IEmpresa
    {
        [Key]
        public int Id { get; set; }
        public int EmpresaId { get; set; } = 0;

        /// <summary>
        /// Titular cadastrado, quando existe. Nulo em pedido de convidado.
        /// </summary>
        public int? ClienteId { get; set; }
        public Cliente? Cliente { get; set; }

        /// <summary>
        /// Pedido que originou a autorização. É o que amarra o consentimento de
        /// convidado a um fato concreto e auditável.
        /// </summary>
        public int? PedidoId { get; set; }
        public Pedido? Pedido { get; set; }

        /// <summary>
        /// CPF/CNPJ do titular no momento do aceite. Guardar o número junto do
        /// consentimento é o que permite responder a um titular que não está
        /// mais vinculado a nenhum cadastro.
        /// </summary>
        [StringLength(20)]
        public string? CpfCnpj { get; set; }

        /// <summary>
        /// Finalidade específica aceita, como "ExecucaoDePedido" ou
        /// "ComunicacaoDePedido". Nunca um texto livre: o art. 6º, I exige
        /// finalidade determinada, e um campo livre é onde essa exigência
        /// costuma se perder.
        /// </summary>
        [Required]
        [StringLength(60)]
        public string Finalidade { get; set; } = string.Empty;

        /// <summary>
        /// Hipótese legal do art. 7º que sustenta o tratamento. "Consentimento"
        /// é o valor esperado para aceite do titular; os demais existem para o
        /// painel declarar quando o tratamento se apoia em execução de contrato
        /// ou obrigação legal, casos em que não há consentimento a colher.
        /// </summary>
        [Required]
        [StringLength(40)]
        public string BaseLegal { get; set; } = "Consentimento";

        /// <summary>
        /// Versão do aviso de privacidade exibida no momento do aceite. Sem
        /// isso não é possível provar que a pessoa aceitou o texto que valia
        /// naquela data, e sim o que vale hoje.
        /// </summary>
        [Required]
        [StringLength(20)]
        public string VersaoPolitica { get; set; } = string.Empty;

        /// <summary>
        /// Canal do aceite: "Loja" (vitrine), "Painel" ou "Balcao".
        /// </summary>
        [Required]
        [StringLength(20)]
        public string Origem { get; set; } = "Loja";

        public bool Aceito { get; set; }
        public DateTime AceitoEm { get; set; } = DateTime.UtcNow;

        /// <summary>
        /// Revogação (art. 8º, §5º). Preenchida significa que o titular retirou
        /// o consentimento; a linha permanece porque o ônus da prova é nosso e
        /// precisa mostrar tanto o aceite quanto a retirada.
        /// </summary>
        public DateTime? RevogadoEm { get; set; }

        /// <summary>
        /// Endereço IP do solicitante, no máximo o que cabe em IPv6 com
        /// mapa. Entra como evidência de aceite viciado, não como dado de
        /// navegação: o sistema não registra páginas acessadas.
        /// </summary>
        [StringLength(45)]
        public string? IpAddress { get; set; }

        [StringLength(300)]
        public string? UserAgent { get; set; }
    }
}