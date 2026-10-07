namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// O único lugar do sistema que lê <c>MP_ACCESS_TOKEN</c>.
    ///
    /// Existe para que a pergunta "o servidor consegue cobrir cartão?" tenha
    /// uma resposta só. Quem faz a cobrança é o <see cref="MercadoPagoGateway"/>,
    /// quem conta a resposta para a vitrine é <c>GET /api/Configuracoes</c> —
    /// e se cada um ler a variável por conta, dá para um dizer "disponível"
    /// enquanto o outro responde 503, que é o tipo de mentira que a tela só
    /// descobre na hora do cliente preencher o cartão.
    ///
    /// O Access Token nunca sai daqui para o navegador: este helper só devolve
    /// a disponibilidade. O que vai para o front é a chave pública, guardada
    /// em <c>ConfiguracaoSistema.MercadoPagoPublicKey</c> — chave pública não
    /// cobra nada.
    /// </summary>
    public static class CredencialPagamento
    {
        public static string? AccessToken => Environment.GetEnvironmentVariable("MP_ACCESS_TOKEN");

        /// <summary>
        /// true quando existe credencial no ambiente. Sem ela nada é cobrado:
        /// a rota de pagamento responde 503 e a vitrine esconde o cartão.
        /// </summary>
        public static bool Disponivel => !string.IsNullOrWhiteSpace(AccessToken);
    }
}
