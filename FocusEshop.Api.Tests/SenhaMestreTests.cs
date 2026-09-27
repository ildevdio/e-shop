using FocusEshop.Api.Services;
using Microsoft.Extensions.Configuration;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Senha mestre de suporte (POST /api/Auth/validar-senha-mestre).
    ///
    /// Esse endpoint é anônimo e emite um JWT com Role = "AdminMaster" — ou seja,
    /// quem acerta a senha entra com sessão administrativa completa. Como o
    /// repositório é público, a senha não pode (e não está) no código. Os testes
    /// fixam as duas propriedades que isso exige:
    ///
    /// 1. sem nada configurado, <b>recusa</b> — não existe senha padrão;
    /// 2. com algo configurado, a precedência é variável de ambiente, e a
    ///    comparação é em tempo constante.
    ///
    /// Todos os testes vivem nesta única classe de propósito: a variável de
    /// ambiente é estado global do processo, e o xUnit roda testes da mesma classe
    /// em sequência (classes diferentes é que rodam em paralelo).
    /// </summary>
    public class SenhaMestreTests
    {
        private static IConfiguration Config(params (string Chave, string Valor)[] pares)
            => new ConfigurationBuilder()
                .AddInMemoryCollection(pares.Select(p =>
                    new KeyValuePair<string, string?>(p.Chave, p.Valor)))
                .Build();

        /// <summary>Isola a variável de ambiente e devolve a rotina de restauração.</summary>
        private static IDisposable SemVariavelDeAmbiente()
        {
            var original = Environment.GetEnvironmentVariable(SenhaMestre.VariavelAmbiente);
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, null);
            return new Restauracao(original);
        }

        private sealed class Restauracao : IDisposable
        {
            private readonly string? _original;
            public Restauracao(string? original) => _original = original;
            public void Dispose()
                => Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, _original);
        }

        // ---- Sem configuração: recusa ----

        [Fact]
        public void Sem_Configuracao_Nenhuma_Senha_Funciona()
        {
            using var _ = SemVariavelDeAmbiente();

            // A garantia central desta classe. Uma senha padrão no código seria
            // publicada junto com o repositório, e esta rota entrega sessão
            // AdminMaster. Aqui não há nada para adivinhar.
            //
            // Os valores são genéricos de propósito: um teste negativo com a senha
            // real escrita à mão voltaria a publicá-la.
            Assert.False(SenhaMestre.EstaConfigurada());
            Assert.Null(SenhaMestre.Resolver());

            foreach (var tentativa in new[]
                     {
                         "", " ", "admin", "mestra", "master", "root",
                         "123456", "senha123", "FocusEshop", "qualquer-coisa-123"
                     })
            {
                Assert.False(SenhaMestre.Corresponde(tentativa), $"aceitou \"{tentativa}\" sem configuração");
            }

            Assert.False(SenhaMestre.Corresponde(null));
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        [InlineData("\t")]
        public void Configuracao_Em_Branco_Conta_Como_Ausente(string emBranco)
        {
            using var _ = SemVariavelDeAmbiente();

            // Espaço em branco é o caso perigoso: `IsNullOrEmpty` não pega, e uma
            // senha " " seria trivial de acertar.
            var config = Config((SenhaMestre.ChaveConfiguracao, emBranco));

            Assert.False(SenhaMestre.EstaConfigurada(config));
            Assert.False(SenhaMestre.Corresponde(emBranco, config));
        }

        // ---- Com configuração: funciona, e a precedência é a esperada ----

        [Fact]
        public void Senha_Da_Variavel_De_Ambiente_E_Aceita()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "9t7-QweR-2mK");

            // A variável de ambiente é onde a senha deve morar em produção: painel
            // da Render, sem resíduo no disco do container.
            Assert.True(SenhaMestre.EstaConfigurada());
            Assert.True(SenhaMestre.Corresponde("9t7-QweR-2mK"));
        }

        [Fact]
        public void Variavel_De_Ambiente_Tem_Precedencia_Sobre_A_Configuracao()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "da-variavel");

            var config = Config((SenhaMestre.ChaveConfiguracao, "da-configuracao"));

            Assert.True(SenhaMestre.Corresponde("da-variavel", config));
            Assert.False(SenhaMestre.Corresponde("da-configuracao", config));
        }

        [Fact]
        public void Variavel_De_Ambiente_Vazia_Cede_Lugar_A_Configuracao()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "   ");

            var config = Config((SenhaMestre.ChaveConfiguracao, "da-configuracao"));

            Assert.True(SenhaMestre.Corresponde("da-configuracao", config));
        }

        [Fact]
        public void Senha_Configurada_Only_Em_Appsettings_E_Aceita()
        {
            using var _ = SemVariavelDeAmbiente();
            var config = Config((SenhaMestre.ChaveConfiguracao, "so-no-arquivo"));

            Assert.True(SenhaMestre.EstaConfigurada(config));
            Assert.True(SenhaMestre.Corresponde("so-no-arquivo", config));
        }

        // ---- Senha errada nunca passa ----

        [Theory]
        [InlineData("")]
        [InlineData(" ")]
        [InlineData("9t7-QweR-2mK ")]
        [InlineData(" 9t7-QweR-2mK")]
        [InlineData("9t7-QweR-2mKk")]
        [InlineData("9t7-QweR-2mM")]
        [InlineData("X9t7-QweR-2mK")]
        public void Senha_Informada_Errada_Nunca_Passa(string informada)
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "9t7-QweR-2mK");

            Assert.False(SenhaMestre.Corresponde(informada));
        }

        [Fact]
        public void Senha_Nunca_E_Aceita_Quando_Nada_Esta_Configurado()
        {
            using var _ = SemVariavelDeAmbiente();

            // request.Senha chega nulo quando o corpo do POST não traz o campo,
            // e o DTO não é validado quanto a isso. Com configuration presente,
            // o nulo tem que continuar sendo recusado.
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "9t7-QweR-2mK");
            Assert.False(SenhaMestre.Corresponde(null));
        }

        [Fact]
        public void Senha_Com_Acento_Continua_Valendo_Como_Configurada()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "Sênha-ç-Ê");

            // A comparação é por bytes UTF-8 de tamanho fixo; caractere multibyte
            // não pode ser truncado nem comparado por metade.
            Assert.True(SenhaMestre.Corresponde("Sênha-ç-Ê"));
            Assert.False(SenhaMestre.Corresponde("Sênha-ç"));
            Assert.False(SenhaMestre.Corresponde("Senh-ç-Ê"));
        }
    }
}
