namespace FocusEshop.Api.Models
{
    /// <summary>
    /// Histórico de uma transferência de estoque entre filiais.
    ///
    /// Antes desta tabela não existia nenhum rastro de movimento de estoque: o
    /// <c>Produto.Estoque</c> era sobrescrito e pronto, e a única forma de saber
    /// de onde veio uma mercadoria era memória de quem Balkão. O registro existe
    /// para responder às quatro perguntas que o briefing faz - origem, destino,
    /// produto, quantidade - mais quem pediu e quando.
    ///
    /// <see cref="EmpresaId"/> é a filial de <b>origem</b>, e é por ele que o
    /// registro aparece no histórico da origem. A filial de destino enxerga o
    /// mesmo registro pela consulta de histórico, que ignora o filtro e pergunta
    /// pelas duas pontas.
    ///
    /// Os dois produtos ficam guardados porque a transferência exige que o
    /// operador confirme qual linha do catálogo de destino corresponde à de
    /// origem. Guardar só o de origem deixaria o registro sem forma de explicar
    /// o que foi creditado do outro lado.
    /// </summary>
    public class TransferenciaEstoque : IEmpresa
    {
        public int Id { get; set; }

        /// <summary>Filial de onde a mercadoria saiu.</summary>
        public int EmpresaId { get; set; }

        /// <summary>Filial que recebeu a mercadoria.</summary>
        public int EmpresaDestinoId { get; set; }

        /// <summary>Produto debitado, na filial de origem.</summary>
        public int ProdutoId { get; set; }

        /// <summary>
        /// Produto creditado, na filial de destino. Nasce preenchido: quando o
        /// destino ainda não tinha o produto, a transferência cria a linha antes
        /// de mover o saldo, então sempre há um id do outro lado.
        /// </summary>
        public int ProdutoDestinoId { get; set; }

        public decimal Quantidade { get; set; }

        /// <summary>
        /// Quem pediu. <c>Restrict</c> na FK: usuário não é apagado em silêncio
        /// para destravar um histórico, igual ao stamp de recebimento do troco.
        /// </summary>
        public int UsuarioId { get; set; }

        /// <summary>
        /// Nome do usuário no momento da transferência. O login pode ser trocado e
        /// o nome editado depois; o histórico precisa continuar legível.
        /// </summary>
        public string UsuarioNome { get; set; } = string.Empty;

        public DateTime DataHora { get; set; }

        public string? Observacao { get; set; }
    }
}