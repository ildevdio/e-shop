using System.Security.Claims;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

using static FocusEshop.Api.Tests.Leitor;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// A sub-aba "Pagamentos" de Configurações pelo caminho inteiro: o que a
    /// tela grava, o que volta na próxima abertura e o que a vitrine anônima
    /// enxerga no boot.
    ///
    /// O ponto que estes testes seguram é a divisão de duas verdades que
    /// costumam se misturar: <c>pagamentoCartaoAtivo</c> é o que a loja
    /// <b>deseja</b> (interruptor), <c>cartaoDisponivel</c> é o que o servidor
    /// <b>consegue</b> (existe Access Token). Só o primeiro é configurável e
    /// nenhum dos dois é segredo — o que não pode aparecer aqui é o Access
    /// Token, que nunca passa pelo controlador.
    ///
    /// A chave pública vai para a vitrine de propósito: é ela que identifica a
    /// aplicação no navegador. Um teste dedicado existe porque o costume do
    /// projeto é tratar tudo que parece chave como segredo (SMTP, Google Maps),
    /// e apertar esse costume esconderia a chave e deixaria o cartão
    /// impossível de montar.
    /// </summary>
    [Collection("ambiente-mp")]
    public class ConfiguracaoPagamentoTests : IDisposable
    {
        private const string ChavePublica = "APP_USR-teste-123";

        private readonly ContextoTeste _ctx = new();
        private readonly ConfiguracoesController _controller;
        private readonly string? _tokenAnterior = Environment.GetEnvironmentVariable("MP_ACCESS_TOKEN");

        public ConfiguracaoPagamentoTests()
        {
            _controller = new ConfiguracoesController(
                _ctx.Db,
                _ctx.Tenant,
                new AuthServiceDuble(),
                null!,
                null!);

            Autenticar(logado: true);
        }

        public void Dispose()
        {
            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", _tokenAnterior);
            _ctx.Dispose();
        }

        [Fact]
        public async Task Grava_o_interruptor_e_a_chave_publica()
        {
            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                PagamentoCartaoAtivo = true,
                MercadoPagoPublicKey = $"  {ChavePublica}  ",
            });

            Assert.IsType<OkObjectResult>(r);

            var config = await NoBanco();
            Assert.True(config.PagamentoCartaoAtivo);
            // Espaço das pontas é erro de digitação, não conteúdo: a chave não
            // vale mais se chegar com um espaço que o SDK não espera.
            Assert.Equal(ChavePublica, config.MercadoPagoPublicKey);
        }

        [Fact]
        public async Task Campos_nao_enviados_nao_apagam_a_configuracao_de_pagamento()
        {
            await GravarPagamento();

            // Salvar o tema da loja não pode custar a configuração de cartão de
            // quem acabou de preencher - mesma razão dos campos de etiqueta.
            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto());

            Assert.IsType<OkObjectResult>(r);

            var config = await NoBanco();
            Assert.True(config.PagamentoCartaoAtivo);
            Assert.Equal(ChavePublica, config.MercadoPagoPublicKey);
        }

        [Fact]
        public async Task Chave_vazia_limpa_a_chave_e_nao_desliga_o_interruptor()
        {
            await GravarPagamento();

            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                MercadoPagoPublicKey = "   ",
            });

            Assert.IsType<OkObjectResult>(r);

            var config = await NoBanco();
            Assert.Null(config.MercadoPagoPublicKey);
            // Nulo significaria "não mexeu"; a string vazia é o apagamento
            // pedido pelo operador. Os dois não podem ser a mesma coisa.
            Assert.True(config.PagamentoCartaoAtivo);
        }

        [Fact]
        public async Task Chave_grande_demais_e_recusada_e_o_que_esta_gravado_permanece()
        {
            await GravarPagamento();

            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                MercadoPagoPublicKey = new string('a', 121),
            });

            Assert.IsType<BadRequestObjectResult>(r);

            var config = await NoBanco();
            Assert.Equal(ChavePublica, config.MercadoPagoPublicKey);
            Assert.True(config.PagamentoCartaoAtivo);
        }

        [Fact]
        public async Task A_vitrine_anonima_recebe_interruptor_e_chave_publica()
        {
            await GravarPagamento();
            Autenticar(logado: false);

            var r = await _controller.GetConfiguracao();

            // Sem sessão nenhuma, que é como o comprador abre a loja.
            Assert.True((bool)Campo(r, "pagamentoCartaoAtivo")!);
            Assert.Equal(ChavePublica, Campo(r, "mercadoPagoPublicKey"));
        }

        [Fact]
        public async Task A_vitrine_anonima_nao_recebe_o_que_e_operacao_interna()
        {
            await GravarPagamento();
            Autenticar(logado: false);

            var r = await _controller.GetConfiguracao();

            // Controle: a chave pública passa, a operação interna não. Sem esta
            // asserção o teste acima não provaria nada além de "campo existe".
            Assert.Null(Campo(r, "smtpSenha"));
            Assert.Null(Campo(r, "impressoraExpedicao"));
        }

        [Fact]
        public async Task CartaoDisponivel_diz_a_verdade_sobre_a_credencial_do_servidor()
        {
            // Sem Access Token: o interruptor pode até estar ligado, e a loja
            // não pode oferecer cartão - mostrar o formulário seria prometer
            // uma cobrança que o servidor não faz.
            await GravarPagamento();
            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", null);

            var semCredencial = await _controller.GetConfiguracao();
            Assert.False((bool)Campo(semCredencial, "cartaoDisponivel")!);
            Assert.True((bool)Campo(semCredencial, "pagamentoCartaoAtivo")!);

            Environment.SetEnvironmentVariable("MP_ACCESS_TOKEN", "APP_USR-qualquer");

            var comCredencial = await _controller.GetConfiguracao();
            Assert.True((bool)Campo(comCredencial, "cartaoDisponivel")!);
        }

        private async Task GravarPagamento()
        {
            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                PagamentoCartaoAtivo = true,
                MercadoPagoPublicKey = ChavePublica,
            });

            Assert.IsType<OkObjectResult>(r);
        }

        private async Task<ConfiguracaoSistema> NoBanco()
            => await _ctx.Db.ConfiguracoesSistema.AsNoTracking().FirstAsync();

        private void Autenticar(bool logado)
        {
            // Identity sem tipo de autenticação = sessão anônima, que é o que
            // a vitrine manda no boot.
            var identidade = logado
                ? new ClaimsIdentity(new[] { new Claim(ClaimTypes.Name, "Admin") }, "Teste")
                : new ClaimsIdentity();

            _controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identidade) }
            };
        }

        private sealed class AuthServiceDuble : IAuthService
        {
            public string GenerateJwtToken(Usuario usuario) => Fora();

            public string GenerateJwtToken(Usuario usuario, int empresaAtivaId) => Fora();

            public string HashPassword(string password) => "hash-falso";

            public bool VerifyPassword(string password, string hash) => false;

            private static string Fora()
                => throw new NotSupportedException(
                    "A configuracao de pagamento nao usa autenticacao; se este duble foi chamado, o teste precisa ser revisto.");
        }
    }

    /// <summary>
    /// Junta num único grupo sequencial as classes que mexem em
    /// <c>MP_ACCESS_TOKEN</c>: elas alteram o ambiente do processo inteiro e,
    /// rodando em paralelo, uma enxergaria a credencial que a outra acabou de
    /// gravar - falso positivo e falso negativo na mesma volta.
    /// </summary>
    [CollectionDefinition("ambiente-mp")]
    public class AmbienteMpCollection : ICollectionFixture<object>
    {
    }
}
