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
    /// A configuração de etiqueta pelos dois lados da API: a gravação pela tela
    /// de Configurações e a leitura que a mesma tela faz ao abrir.
    ///
    /// O caminho é o da página inteira - <c>PUT /api/Configuracoes</c> grava,
    /// <c>GET /api/Configuracoes</c> devolve - e não o de
    /// <c>PUT /api/Configuracoes/empresas/{id}</c>, que é a edição de filial e
    /// tem DTO próprio. Uma tela que grava num DTO que não o lê devolve o campo
    /// vazio na próxima abertura e dá a impressão de que nada foi salvo.
    ///
    /// O outro ponto que estes testes seguram é quem vê o quê: a vitrine abre o
    /// GET sem sessão para aplicar o tema, e nome de impressora não é tema.
    /// </summary>
    public class ConfiguracaoEtiquetaTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly ConfiguracoesController _controller;

        public ConfiguracaoEtiquetaTests()
        {
            _controller = new ConfiguracoesController(
                _ctx.Db,
                _ctx.Tenant,
                new AuthServiceDuble(),
                null!,
                null!);

            Autenticar(logado: true);
        }

        public void Dispose() => _ctx.Dispose();

        private void Autenticar(bool logado)
        {
            // ClaimsIdentity só é "autenticada" quando recebe tipo de
            // autenticação no construtor; sem tipo, IsAuthenticated fica falso.
            // O teste da vitrine precisa do identity sem tipo — com tipo ele
            // seria uma sessão de verdade e estaria medindo a resposta logada.
            var identidade = logado
                ? new ClaimsIdentity(new[] { new Claim(ClaimTypes.Name, "Admin") }, "Teste")
                : new ClaimsIdentity();

            _controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identidade) }
            };
        }

        private async Task GravarCampos()
        {
            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                EtiquetaExpedicaoCampos = """{"mostrarEndereco":false,"mostrarPeso":false}""",
                EtiquetaProdutoCampos = """{"mostrarNome":false,"mostrarCodigo":false}""",
                ImpressoraExpedicao = "Zebra ZD421",
                ImpressoraProduto = "TSC TE200",
                ImpressaoFormatoPadrao = "escpos"
            });

            Assert.IsType<OkObjectResult>(r);
        }

        private async Task<ConfiguracaoSistema> NoBanco()
            => await _ctx.Db.ConfiguracoesSistema.AsNoTracking().FirstAsync();

        [Fact]
        public async Task Grava_os_campos_no_banco()
        {
            await GravarCampos();

            var config = await NoBanco();

            Assert.Equal("""{"mostrarEndereco":false,"mostrarPeso":false}""", config.EtiquetaExpedicaoCampos);
            Assert.Equal("""{"mostrarNome":false,"mostrarCodigo":false}""", config.EtiquetaProdutoCampos);
            Assert.Equal("Zebra ZD421", config.ImpressoraExpedicao);
            Assert.Equal("TSC TE200", config.ImpressoraProduto);
            Assert.Equal("escpos", config.ImpressaoFormatoPadrao);
        }

        [Fact]
        public async Task Devolve_os_campos_para_a_sessao_logada()
        {
            await GravarCampos();

            var r = await _controller.GetConfiguracao();

            Assert.Equal("""{"mostrarEndereco":false,"mostrarPeso":false}""", Campo(r, "etiquetaExpedicaoCampos"));
            Assert.Equal("""{"mostrarNome":false,"mostrarCodigo":false}""", Campo(r, "etiquetaProdutoCampos"));
            Assert.Equal("Zebra ZD421", Campo(r, "impressoraExpedicao"));
            Assert.Equal("TSC TE200", Campo(r, "impressoraProduto"));
            Assert.Equal("escpos", Campo(r, "impressaoFormatoPadrao"));
        }

        [Fact]
        public async Task A_vitrine_anonima_nao_recebe_impressoras_nem_o_desenho_do_papel()
        {
            // O GET anônimo é o da vitrine, que chama no boot só para aplicar o
            // tema da loja. Nome de impressora e o JSON que desenha o papel não
            // são tema - e entregar a operação interna a quem não tem sessão é
            // um vazamento que ninguém pediu.
            await GravarCampos();
            Autenticar(logado: false);

            var r = await _controller.GetConfiguracao();

            Assert.Null(Campo(r, "etiquetaExpedicaoCampos"));
            Assert.Null(Campo(r, "etiquetaProdutoCampos"));
            Assert.Null(Campo(r, "impressoraExpedicao"));
            Assert.Null(Campo(r, "impressoraProduto"));
        }

        [Fact]
        public async Task Campo_nao_enviado_nao_apaga_o_que_esta_gravado()
        {
            // A mesma ação salva tema, SMTP, carrinho e etiqueta, e nem todo
            // chamador manda os cinco campos. Nulo significa "não vim no corpo",
            // e não "apague": sem essa distinção, salvar a cor principal da
            // loja apagaria a configuração de quem acabou de preencher a
            // etiqueta.
            await GravarCampos();

            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                ImpressoraExpedicao = "Zebra ZT230"
            });

            Assert.IsType<OkObjectResult>(r);

            var config = await NoBanco();

            Assert.Equal("Zebra ZT230", config.ImpressoraExpedicao);
            Assert.Equal("TSC TE200", config.ImpressoraProduto);
            Assert.Equal("""{"mostrarNome":false,"mostrarCodigo":false}""", config.EtiquetaProdutoCampos);
            Assert.Equal("escpos", config.ImpressaoFormatoPadrao);
        }

        [Fact]
        public async Task Formato_fora_da_lista_e_recusado_e_nada_e_gravado()
        {
            await GravarCampos();

            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                ImpressaoFormatoPadrao = "pdf"
            });

            var recusa = Assert.IsType<BadRequestObjectResult>(r);
            Assert.Contains("html, escpos ou zpl", (string?)Campo(recusa, "message") ?? string.Empty);

            var config = await NoBanco();
            Assert.Equal("escpos", config.ImpressaoFormatoPadrao);
        }

        [Fact]
        public async Task Formato_em_maiusculas_normaliza_para_minusculas()
        {
            await GravarCampos();

            var r = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                ImpressaoFormatoPadrao = "  HTML  "
            });

            Assert.IsType<OkObjectResult>(r);
            Assert.Equal("html", (await NoBanco()).ImpressaoFormatoPadrao);
        }

        /// <summary>
        /// Este caminho não usa autenticação nenhuma. O dublê falha com mensagem
        /// em vez de virar <c>null</c>: se um dia passar a usar, o teste diz
        /// qual é o caminho que precisa de revisão em vez de estourar
        /// <c>NullReferenceException</c> num lugar que não ajuda a descobrir.
        /// </summary>
        private sealed class AuthServiceDuble : IAuthService
        {
            public string GenerateJwtToken(Usuario usuario) => Fora();

            public string GenerateJwtToken(Usuario usuario, int empresaAtivaId) => Fora();

            public string HashPassword(string password) => "hash-falso";

            public bool VerifyPassword(string password, string hash) => false;

            private static string Fora()
                => throw new NotSupportedException(
                    "A configuracao de etiqueta nao usa autenticacao; se este duble foi chamado, o teste precisa ser revisto.");
        }
    }
}
