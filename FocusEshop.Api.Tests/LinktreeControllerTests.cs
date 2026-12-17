using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// A página de links pelos dois lados: a gravação pela API e a leitura
    /// pública das filiais.
    ///
    /// O teste que segura a porta de verdade é o da gravação: o editor do
    /// painel é um formulário, e formulário se contorna. A regra precisa morar
    /// em quem grava, e é por isso que o 400 vem do servidor e não da validação
    /// do campo.
    /// </summary>
    public class LinktreeControllerTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly ConfiguracoesController _controller;

        public LinktreeControllerTests()
        {
            _controller = new ConfiguracoesController(
                _ctx.Db,
                _ctx.Tenant,
                new AuthServiceDuble(),
                null!,
                null!);
        }

        private Task<string?> LinksGravados()
            => _ctx.Db.ConfiguracoesSistema.AsNoTracking().Select(c => c.LinksBio).FirstAsync();

        private ConfiguracaoSistema Filial(int id, string nome, string slug, int? matrizId, bool ativo = true)
            => new()
            {
                // A configuração da empresa não tem coluna EmpresaId: o
                // filtro global de multi-tenancy dela é o próprio Id.
                Id = id,
                NomeEmpresa = nome,
                Slug = slug,
                Ativo = ativo,
                EmpresaMatrizId = matrizId,
                // Populados de propósito: a projeção deste endpoint não pode
                // crescer por acidente e sair expondo o cadastro da loja.
                Cnpj = "55.444.333/0001-99",
                Endereco = "Rua Interna, 1",
                Telefone = "1933334444"
            };

        // ---- Gravação ----

        [Fact]
        public async Task Link_invalido_nao_grava_nada()
        {
            await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "X", "url": "javascript:alert(1)" }]"""
            });

            // O retorno é de propósito ignorado aqui: o que importa é o que
            // sobrou no banco. O 400 é verificado no teste seguinte.
            Assert.Null(await LinksGravados());
        }

        [Fact]
        public async Task Link_invalido_responde_400_trazendo_o_motivo_de_cada_um()
        {
            var resultado = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "X", "url": "javascript:alert(1)" }]"""
            });

            var erro = Assert.IsType<BadRequestObjectResult>(resultado);
            var erros = Leitor.Valor<List<string>>(Leitor.Corpo(erro), "erros");

            Assert.NotEmpty(erros);
            Assert.NotNull(Leitor.Campo(erro, "message"));
        }

        [Fact]
        public async Task Link_valido_no_formato_antigo_e_gravado_normalizado()
        {
            var resultado = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "Loja", "url": "https://exemplo.com" }]"""
            });

            Assert.IsType<OkObjectResult>(resultado);

            var gravado = await LinksGravados();
            Assert.Contains("\"tipo\":\"link\"", gravado);
            Assert.Contains("https://exemplo.com", gravado);
        }

        [Fact]
        public async Task Pagina_apagada_pelo_comerciante_fica_apagada()
        {
            await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "Loja", "url": "https://exemplo.com" }]"""
            });

            // Lista vazia é uma escolha, não ausência: o comerciante olhou a
            // página, decidiu que não quer links e salvou.
            await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto { LinksBio = "[]" });

            Assert.Equal("[]", await LinksGravados());
        }

        [Fact]
        public async Task Bloco_de_filial_sobe_pelo_mesmo_caminho_do_resto()
        {
            var resultado = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "Loja", "url": "https://exemplo.com" }, { "tipo": "filial" }]"""
            });

            Assert.IsType<OkObjectResult>(resultado);
            Assert.Contains("\"tipo\":\"filial\"", await LinksGravados());
        }

        [Fact]
        public async Task Aparencia_acima_do_teto_e_recusada()
        {
            var resultado = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinktreeAparencia = new string('x', LinktreeBlocos.MaximoAparencia + 1)
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
        }

        [Fact]
        public async Task Aparencia_dentro_do_teto_passa()
        {
            var resultado = await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinktreeAparencia = """{"temaFundo":"escuro"}"""
            });

            Assert.IsType<OkObjectResult>(resultado);
        }

        [Fact]
        public async Task Quem_nao_manda_links_nao_toca_neles()
        {
            await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto
            {
                LinksBio = """[{ "titulo": "Loja", "url": "https://exemplo.com" }]"""
            });

            // Uma edição de slogan não pode apagar a página de links: campo
            // ausente é "não mexe", e o texto só chega aqui quando a tela
            // realmente salvou a página.
            await _controller.AtualizarConfiguracao(new ConfiguracaoSistemaDto { Slogan = "Novo slogan" });

            Assert.Contains("https://exemplo.com", await LinksGravados());
        }

        // ---- Filiais públicas ----

        [Fact]
        public async Task Filiais_publicas_devolve_as_filhas_e_nao_a_propria_loja()
        {
            _ctx.Seed(
                Filial(3, "Filial Campinas", "campinas", 1),
                Filial(4, "Filial Santos", "santos", 1));

            var resultado = await _controller.GetFiliaisPublicas();

            Assert.Equal(new[] { "Filial Campinas", "Filial Santos" }, Nomes(resultado));
        }

        [Fact]
        public async Task Filial_desativada_nao_aparece()
        {
            _ctx.Seed(Filial(3, "Filial Fechada", "fechada", 1, ativo: false));

            var resultado = await _controller.GetFiliaisPublicas();

            Assert.Empty(Nomes(resultado));
        }

        [Fact]
        public async Task Loja_de_outro_grupo_nao_aparece()
        {
            // Sem este filtro, uma rede poderia listar a filial de um
            // concorrente só por estar no mesmo banco.
            _ctx.Seed(Filial(3, "Outra Rede", "outra-rede", 99));

            var resultado = await _controller.GetFiliaisPublicas();

            Assert.Empty(Nomes(resultado));
        }

        [Fact]
        public async Task Loja_sem_filiais_devolve_lista_vazia_e_nao_erro()
        {
            // Ter o bloco de filiais configurado numa loja que não tem filiais
            // é uma configuração normal: a loja não está errada, só não tem
            // rede ainda. A página pública esconde o bloco nesse caso.
            var resultado = await _controller.GetFiliaisPublicas();

            Assert.IsType<OkObjectResult>(resultado);
            Assert.Empty(Itens(resultado));
        }

        [Fact]
        public async Task Filiais_publicas_nao_expoem_cadastro_da_loja()
        {
            // Endpoint anônimo alimentando uma página pública. Nome, cidade,
            // logo e slug é o que um cliente já vê andando por uma rede; CNPJ,
            // endereço e telefone não entram.
            _ctx.Seed(Filial(3, "Filial Campinas", "campinas", 1));

            var campos = Itens(await _controller.GetFiliaisPublicas())
                .First()
                .GetType()
                .GetProperties()
                .Select(p => p.Name)
                .OrderBy(n => n, StringComparer.Ordinal)
                .ToList();

            Assert.Equal(new[] { "cidade", "logoUrl", "nomeEmpresa", "slug" }, campos);
        }

        /// <summary>
        /// O endpoint devolve a lista direto, sem embrulhar em objeto nomeado.
        /// Não dá para usar o <c>Leitor.Lista</c>, que procura uma propriedade
        /// pelo nome.
        /// </summary>
        private static List<object> Itens(IActionResult resultado)
            => ((System.Collections.IEnumerable)Leitor.Corpo(resultado)).Cast<object>().ToList();

        private static List<string> Nomes(IActionResult resultado)
            => Itens(resultado)
                .Select(i => (string?)i.GetType().GetProperty("nomeEmpresa")?.GetValue(i))
                .Where(n => n != null)
                .Select(n => n!)
                .ToList();

        public void Dispose() => _ctx.Dispose();

        /// <summary>
        /// A página de links não cria nem valida senha, mas o controller recebe
        /// o serviço de autenticação na construção. Preferi um dublê que falha
        /// com mensagem a um <c>null</c>: se um dia alguém passar a chamar o
        /// serviço neste caminho, o teste diz "este caminho não é coberto" em vez
        /// de estourar <c>NullReferenceException</c> num lugar que não ajuda
        /// ninguém a descobrir o problema.
        /// </summary>
        private sealed class AuthServiceDuble : IAuthService
        {
            public string GenerateJwtToken(Usuario usuario) => Fora();

            public string GenerateJwtToken(Usuario usuario, int empresaAtivaId) => Fora();

            public string HashPassword(string password) => "hash-falso";

            public bool VerifyPassword(string password, string hash) => false;

            private static string Fora()
                => throw new NotSupportedException(
                    "A pagina de links nao usa autenticacao; se este duble foi chamado, o teste precisa ser revisto.");
        }
    }
}
