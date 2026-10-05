namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Histórico de uma transferência de pedido entre filiais.
    ///
    /// A Transferência responde ao caso do briefing: o cliente fica mais perto da
    /// filial Y do que da filial X, e o pedido foi feito na X. Mover o
    /// <c>Pedido.EmpresaId</c> resolve a operação, mas sozinha não deixa rastro -
    /// sem esta tabela não haveria como responder quem trocou o pedido de filial,
    /// nem quando, nem por quê.
    ///
    /// Por isso o registro guarda as duas pontas. O
    /// <see cref="PedidoId"/> sozinho é ambíguo depois da troca: ele não diz se o
    /// pedido nasceu aqui ou veio de fora. <see cref="EmpresaId"/> guarda a filial
    /// que tinha a responsabilidade no instante da troca, e
    /// <see cref="EmpresaDestinoId"/> a que passou a tê-la.
    ///
    /// O <c>EmpresaId</c> é a filial de origem, coerente com
    /// <see cref="TransferenciaEstoque"/>. A filial de destino lê o mesmo
    /// registro pela consulta de histórico, que ignora o filtro e pergunta pelas
    /// duas pontas.
    /// </summary>
    public class TransferenciaPedido : IEmpresa
    {
        public int Id { get; set; }

        /// <summary>Filial que tinha o pedido antes da troca.</summary>
        public int EmpresaId { get; set; }

        /// <summary>Filial que passou a ser responsável pelo pedido.</summary>
        public int EmpresaDestinoId { get; set; }

        public int PedidoId { get; set; }

        /// <summary>Quem fez a troca.</summary>
        public int UsuarioId { get; set; }

        /// <summary>Nome do usuário no momento da troca, pelo mesmo motivo do
        /// histórico de estoque: o cadastro do usuário muda, o passado não.</summary>
        public string UsuarioNome { get; set; } = string.Empty;

        public DateTime DataHora { get; set; }

        /// <summary>
        /// Por que o pedido saiu da filial. Sem isso o histórico fica sem
        /// explicação para quem abrir o pedido depois e encontrar a origem
        /// diferente do esperado.
        /// </summary>
        public string? Motivo { get; set; }
    }
}