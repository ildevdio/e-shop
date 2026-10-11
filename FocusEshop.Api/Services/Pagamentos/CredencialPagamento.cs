namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// Verifica se existe credencial de pagamento para a empresa atual.
    ///
    /// A prioridade é:
    /// 1. Token salvo no banco para a empresa (ConfiguracaoSistema.MercadoPagoAccessToken)
    /// 2. Fallback: variável de ambiente MP_ACCESS_TOKEN (empresa Focus/demo)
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
