using FocusEshop.Api.Services;
using Microsoft.Extensions.Configuration;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Senha mestre de suporte (POST /api/Auth/validar-senha-mestre).
    ///
    /// Esse endpoint é anônimo e emite um JWT com Role = "AdminMaster" — ou seja,
    /// quem acerta a senha entra com sessão administrativa completa. Por isso os
    /// testes cobrem as duas propriedades que importam: a precedência da
    /// configuração sobre o padrão embutido, e a impossibilidade de uma senha
    /// vazia ser aceita.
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

        [Fact]
        public void Sem_Configuracao_Qualquer_Aceita_A_Senha_Padrao()
        {
            using var _ = SemVariavelDeAmbiente();

            // É o modo de desenvolvimento: sem MASTER_PASSWORD, o acesso de
            // suporte abre com a senha padrão em vez de recusar todo mundo.
            Assert.True(SenhaMestre.UsandoValorPadrao());
            Assert.True(SenhaMestre.Corresponde(SenhaMestre.ValorPadrao));
            Assert.True(SenhaMestre.Corresponde("***REMOVED***"));
        }

        [Fact]
        public void Variavel_De_Ambiente_Tem_Precedencia_Sobre_A_Configuracao()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "da-variavel");

            var config = Config((SenhaMestre.ChaveConfiguracao, "da-configuracao"));

            Assert.True(SenhaMestre.Corresponde("da-variavel", config));
            Assert.False(SenhaMestre.Corresponde("da-configuracao", config));
            Assert.False(SenhaMestre.UsandoValorPadrao(config));
        }

        [Fact]
        public void Senha_Padrao_Deixa_De_Valer_Assim_Que_Ha_Configuracao()
        {
            using var _ = SemVariavelDeAmbiente();

            var config = Config((SenhaMestre.ChaveConfiguracao, "s3nh4-bem-mais-forte"));

            Assert.False(SenhaMestre.Corresponde("***REMOVED***", config));
            Assert.False(SenhaMestre.Corresponde(SenhaMestre.ValorPadrao, config));
            Assert.True(SenhaMestre.Corresponde("s3nh4-bem-mais-forte", config));
        }

        [Theory]
        [InlineData("")]
        [InlineData("   ")]
        [InlineData("\t")]
        public void Configuracao_Em_Branco_Cai_No_Padrao(string emBranco)
        {
            using var _ = SemVariavelDeAmbiente();

            // Espaço em branco é o caso perigoso: `string.IsNullOrEmpty` não pega,
            // e uma senha " " seria trivial de acertar.
            var config = Config((SenhaMestre.ChaveConfiguracao, emBranco));

            Assert.True(SenhaMestre.UsandoValorPadrao(config));
            Assert.True(SenhaMestre.Corresponde("***REMOVED***", config));
            Assert.False(SenhaMestre.Corresponde(emBranco, config));
        }

        [Theory]
        [InlineData("")]
        [InlineData(" ")]
        [InlineData("27735")]
        [InlineData("***REMOVED*** ")]
        [InlineData("***REMOVED***3")]
        [InlineData("277354")]
        public void Senha_Informada_Errada_Nunca_Passa(string informada)
        {
            using var _ = SemVariavelDeAmbiente();

            Assert.False(SenhaMestre.Corresponde(informada));
        }

        [Fact]
        public void Senha_Nula_Nunca_E_Aceita()
        {
            using var _ = SemVariavelDeAmbiente();

            // Antes do padrão existir, um `request.Senha` nulo era comparado como
            // string vazia e podia dar match numa senha configurada vazia.
            Assert.False(SenhaMestre.Corresponde(null));
        }

        [Fact]
        public void Senha_Com_Acento_OU_Caractere_Especial_Continua_Valendo_Como_Configurada()
        {
            using var _ = SemVariavelDeAmbiente();
            Environment.SetEnvironmentVariable(SenhaMestre.VariavelAmbiente, "Sênha-ç-Ê-🙂");

            // A comparação é por bytes UTF-8 de tamanho fixo; caractere multibyte
            // não pode ser truncado nem comparado por metade.
            Assert.True(SenhaMestre.Corresponde("Sênha-ç-Ê-🙂"));
            Assert.False(SenhaMestre.Corresponde("Sênha-ç-Ê"));
        }
    }
}
