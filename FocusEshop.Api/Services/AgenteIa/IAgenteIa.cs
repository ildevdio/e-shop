namespace FocusEshop.Api.Services.AgenteIa
{
    /// <summary>
    /// Contrato do agente de IA do sistema (ainda não implementado).
    ///
    /// Ponto de extensão: qualquer implementação futura (LLM interno ou
    /// externo) entra por aqui e é registrada no Program.cs. O agente só lê
    /// contexto e propõe respostas/ações - preço, frete, estoque e permissões
    /// continuam sendo decididos pelo servidor.
    /// </summary>
    public interface IAgenteIa
    {
        Task<AgenteIaResposta> ResponderAsync(AgenteIaContexto contexto, CancellationToken ct = default);
    }

    /// <summary>Contexto montado pela aplicação antes de chamar o agente.</summary>
    public record AgenteIaContexto(
        int EmpresaId,
        int? UsuarioId,
        string Mensagem,
        IReadOnlyList<AgenteIaMensagem> Historico);

    public record AgenteIaMensagem(string Autor, string Texto, DateTime Em);

    /// <summary>Resposta do agente - a aplicação decide o que fazer com ela.</summary>
    public record AgenteIaResposta(string Texto, IReadOnlyList<AgenteIaAcao>? Acoes = null);

    /// <summary>
    /// Ação sugerida (ex.: abrir um pedido, filtrar estoque). Nunca é
    /// executada pelo agente sozinho: quem executa é a aplicação, com as
    /// mesmas permissões do usuário.
    /// </summary>
    public record AgenteIaAcao(string Nome, IReadOnlyDictionary<string, string> Parametros);
}
