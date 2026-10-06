namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// O que sai daqui para o provedor. É um comando, não um registro: o
    /// <see cref="TokenCartao"/> é de uso único e expira em minutos, existe só
    /// durante esta chamada e não é gravado, logado nem devolvido para
    /// ninguém.
    /// </summary>
    public sealed record ComandoPagamento(
        int PedidoId,
        int TentativaId,
        decimal Valor,
        string Metodo,
        string TokenCartao,
        string? MetodoProvedor,
        string? NomePagador,
        string? DocumentoPagador,
        string? EmailPagador);

    /// <summary>
    /// O que o provedor respondeu, já traduzido pelo gateway para quem
    /// chama. <see cref="Sucesso"/> false significa que não houve conversa
    /// (sem credencial, rede fora, resposta inesperada) e <b>não</b> deve ser
    /// lido como recusa: a tentativa fica pendente, porque recusar seria
    /// mentir sobre um pagamento que pode ter acontecido.
    /// </summary>
    public sealed class RespostaGateway
    {
        public bool Sucesso { get; init; }

        /// <summary>Id do pagamento no provedor; nulo quando não chegamos a criar.</summary>
        public string? ExternoId { get; init; }

        /// <summary>Status cru vindo do provedor (ex. "approved", "rejected").</summary>
        public string? StatusProvedor { get; init; }

        /// <summary>Motivo legível quando houve recusa, ou null.</summary>
        public string? Motivo { get; init; }

        /// <summary>Erro de operação (configuração/rede/uso). Só para log e aviso técnico.</summary>
        public string? Erro { get; init; }

        public static RespostaGateway Falha(string erro) => new() { Sucesso = false, Erro = erro };

        public static RespostaGateway Ok(string externoId, string statusProvedor, string? motivo) => new()
        {
            Sucesso = true,
            ExternoId = externoId,
            StatusProvedor = statusProvedor,
            Motivo = motivo,
        };
    }

    /// <summary>
    /// Fronteira entre o sistema e o provedor de pagamento. Existe para que
    /// nenhuma outra parte do código saiba que o provedor é o Mercado Pago:
    /// o banco, o pedido e a conferência não podem depender de como um
    /// provedor escreve "aprovado".
    ///
    /// Testes usam um gateway falso nesta mesma interface; a implementação de
    /// produção é <see cref="MercadoPagoGateway"/>.
    /// </summary>
    public interface IPagamentoGateway
    {
        /// <summary>Nome do provedor, gravado na tentativa.</summary>
        string Provedor { get; }

        /// <summary>
        /// false quando não há credencial no servidor. Nesse caso nada é
        /// cobrado e o chamador avisa que cartão não está disponível - em vez
        /// de fingir que o pagamento saiu.
        /// </summary>
        bool Configurado { get; }

        Task<RespostaGateway> CriarPagamentoAsync(ComandoPagamento comando, CancellationToken ct = default);

        /// <summary>
        /// Consulta o estado real no provedor. Retorna null quando o provedor
        /// não conhece o id (tentativa antiga ou apagada lá fora).
        /// </summary>
        Task<RespostaGateway?> ConsultarPagamentoAsync(string externoId, CancellationToken ct = default);
    }
}
