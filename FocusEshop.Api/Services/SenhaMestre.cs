using System.Security.Cryptography;
using System.Text;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Senha mestre de suporte usada por POST /api/Auth/validar-senha-mestre.
    ///
    /// A senha <b>não tem valor padrão no código</b>, de propósito. Este arquivo
    /// é versionado e o repositório é público: uma senha escrita aqui é uma senha
    /// publicada, e esta liberação emite um JWT com <c>Role = "AdminMaster"</c> —
    /// sessão administrativa completa. Onde a senha vive:
    ///
    /// <list type="bullet">
    ///   <item><description><c>MASTER_PASSWORD</c> no ambiente (Render, deploy).</description></item>
    ///   <item><description><c>FocusEshop.Api/.env</c> no desenvolvimento — já é lido
    ///   por <c>Program.cs</c> e está no <c>.gitignore</c> e no <c>.dockerignore</c>.</description></item>
    ///   <item><description>chave <c>MasterPassword</c> de appsettings, para quem
    ///   preferir configuração em vez de variável.</description></item>
    /// </list>
    ///
    /// Sem nenhuma dessas, o acesso de suporte fica indisponível — que é a resposta
    /// correta. Recusar por padrão é infinitamente melhor do que aceitar uma senha
    /// que todo mundo que leu o repositório conhece.
    /// </summary>
    public static class SenhaMestre
    {
        public const string VariavelAmbiente = "MASTER_PASSWORD";
        public const string ChaveConfiguracao = "MasterPassword";

        /// <summary>
        /// Senha configurada, ou <c>null</c> se nenhuma estiver definida.
        /// </summary>
        public static string? Resolver(IConfiguration? configuration = null)
        {
            // Branco conta como ausente em cada nível, não só no fim. Sem isso, um
            // MASTER_PASSWORD="" plantado pelo painel de deploy — que é o que
            // acontece quando a variável existe mas o secret não foi preenchido —
            // esconderia a senha do appsettings e desligaria o acesso de suporte
            // sem nenhuma mensagem.
            var doAmbiente = Environment.GetEnvironmentVariable(VariavelAmbiente);
            if (!string.IsNullOrWhiteSpace(doAmbiente))
                return doAmbiente;

            var daConfiguracao = configuration?[ChaveConfiguracao];
            return string.IsNullOrWhiteSpace(daConfiguracao) ? null : daConfiguracao;
        }

        /// <summary>Verdadeiro quando há senha mestre configurada.</summary>
        public static bool EstaConfigurada(IConfiguration? configuration = null)
            => Resolver(configuration) is not null;

        /// <summary>
        /// Confere a senha informada em tempo constante. A comparação por operador
        /// de igualdade encerra no primeiro caractere diferente, o que expõe o
        /// prefixo correto a quem mede o tempo de resposta.
        /// </summary>
        public static bool Corresponde(string? informada, IConfiguration? configuration = null)
        {
            var esperada = Resolver(configuration);
            if (esperada is null)
                return false;

            return CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(esperada),
                Encoding.UTF8.GetBytes(informada ?? string.Empty));
        }
    }
}
