using System.Security.Cryptography;
using System.Text;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Resolve a senha mestre de suporte usada por POST /api/Auth/validar-senha-mestre.
    ///
    /// Precedência: variável de ambiente MASTER_PASSWORD, depois a chave de
    /// configuração "MasterPassword". Sem nenhuma das duas, cai em <see cref="ValorPadrao"/>
    /// para que a instalação local funcione sem setup.
    ///
    /// O valor padrão é uma senha conhecida e curta — ela existe por conveniência de
    /// desenvolvimento, não por segurança. Em ambiente publicado a variável
    /// MASTER_PASSWORD precisa estar definida (render.yaml já a declara como
    /// `sync: false`, ou seja, o painel exige que seja preenchida).
    /// </summary>
    public static class SenhaMestre
    {
        public const string VariavelAmbiente = "MASTER_PASSWORD";
        public const string ChaveConfiguracao = "MasterPassword";

        /// <summary>Senha usada quando nada foi configurado. Ver <see cref="UsandoValorPadrao"/>.</summary>
        public const string ValorPadrao = "***REMOVED***";

        /// <summary>Senha em vigor, já com o padrão aplicado.</summary>
        public static string Resolver(IConfiguration? configuration = null)
        {
            var configurada =
                Environment.GetEnvironmentVariable(VariavelAmbiente)
                ?? configuration?[ChaveConfiguracao];

            return string.IsNullOrWhiteSpace(configurada) ? ValorPadrao : configurada;
        }

        /// <summary>
        /// Verdadeiro quando a senha em vigor é a senha padrão — situação que deve
        /// gerar aviso no log, porque qualquer um que leia o código a conhece.
        /// </summary>
        public static bool UsandoValorPadrao(IConfiguration? configuration = null)
            => string.Equals(Resolver(configuration), ValorPadrao, StringComparison.Ordinal);

        /// <summary>
        /// Confere a senha informada em tempo constante. A comparação por operador
        /// de igualdade encerra no primeiro caractere diferente, o que expõe o
        /// prefixo correto a quem mede o tempo de resposta.
        /// </summary>
        public static bool Corresponde(string? informada, IConfiguration? configuration = null)
        {
            var esperada = Encoding.UTF8.GetBytes(Resolver(configuration));
            var recebida = Encoding.UTF8.GetBytes(informada ?? string.Empty);
            return CryptographicOperations.FixedTimeEquals(esperada, recebida);
        }
    }
}
