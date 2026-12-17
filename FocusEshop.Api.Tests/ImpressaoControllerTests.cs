using System.Reflection;
using System.Security.Claims;
using System.Text.RegularExpressions;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services.Etiquetas;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;

using static FocusEshop.Api.Tests.Leitor;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Fila de impressão de etiquetas.
    ///
    /// O teste que dá nome à fase é
    /// <see cref="Produto_apagado_do_cadastro_recusa_em_vez_de_emitir_etiqueta_sem_nome"/>:
    /// ele existe porque <c>Include(...).ThenInclude(... =&gt; ....Produto)</c>
    /// descarta em silêncio o item cujo produto não existe mais, e a etiqueta
    /// sairia com código, preço e peso e sem nome - um retângulo que o conferente
    /// não consegue casar com nada. Papel impresso não se corrige recarregando
    /// a tela, então a recusa vem antes de qualquer gravação.
    ///
    /// O resto cobre o que a fila promete: emissão idempotente (clique duplo não
    /// duplica etiqueta), etiqueta de snapshot e não de cadastro, reimpressão com
    /// motivo escrito, transições de estado e a corrida de dois agentes no mesmo
    /// trabalho.
    /// </summary>
    public class ImpressaoControllerTests : IDisposable
    {
        private const int UsuarioConferente = 7;
        private const int ModeloExpedicaoPadrao = 2;  // Expedicao 100x150, Padrao = true

        private readonly ContextoTeste _ctx = new();
        private readonly ImpressaoController _controller;

        public ImpressaoControllerTests()
        {
            _controller = NovoController(_ctx);
            AutenticarNo(_controller, UsuarioConferente);
            _ctx.Seed(Usuario(), Cliente(), Produto(100, "Castanha do Pará", "CAS001"));
        }

        public void Dispose() => _ctx.Dispose();

        // ---------- infra ----------

        private static ImpressaoController NovoController(ContextoTeste ctx, int empresaId = 1)
        {
            ctx.Tenant.EmpresaId = empresaId;

            return new ImpressaoController(
                ctx.Db,
                new EtiquetaLayoutService(),
                ctx.Tenant,
                new IEtiquetaRenderer[]
                {
                    new EtiquetaHtmlRenderer(),
                    new EtiquetaEscPosRenderer(),
                    new EtiquetaZplRenderer()
                });
        }

        private static void AutenticarNo(ImpressaoController controller, int? usuarioId)
        {
            var claims = new List<Claim>
            {
                new(ClaimTypes.Name, "Conferente"),
                new(ClaimTypes.Role, "Admin"),
                new("EmpresaId", "1")
            };
            if (usuarioId.HasValue)
                claims.Add(new Claim(ClaimTypes.NameIdentifier, usuarioId.Value.ToString()));

            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(claims, "Teste"))
                }
            };
        }

        private static Usuario Usuario() => new()
        {
            Id = UsuarioConferente,
            EmpresaId = 1,
            Nome = "Conferente",
            UsuarioLogin = "conferente",
            Role = "Admin"
        };

        private static Cliente Cliente() => new()
        {
            Id = 10,
            EmpresaId = 1,
            RazaoSocialNome = "Padaria Teste",
            CpfCnpj = Fabrica.CpfTeste,
            TipoPessoa = "PJ"
        };

        private static Produto Produto(int id, string nome, string codigoErp, int empresaId = 1) => new()
        {
            Id = id,
            EmpresaId = empresaId,
            Nome = nome,
            CodigoERP = codigoErp,
            PrecoVarejo = 25m,
            Estoque = 100m,
            UnidadeVenda = "UN",
            PesoUnidade = 0.5m,
            Ativo = true
        };

        private static ItemPedido Item(int produtoId, string? codigo = null) => new()
        {
            ProdutoId = produtoId,
            Quantidade = 1,
            PrecoUnitario = 25m,
            PesoUnitario = 0.5m,
            CodigoBarras = codigo,
            Status = "Pendente"
        };

        /// <summary>
        /// Pedido pronto, com os itens informados e endereço completo.
        ///
        /// <c>SolicitanteNome</c> e <c>SolicitanteTelefone</c> são gravados
        /// porque é isso que o <c>PedidosController</c> faz na criação: o pedido
        /// guarda o nome de quem pediu no momento em que pediu. Sem esse campo
        /// no fixture, um teste de snapshot mediria o erro errado: o layout
        /// cairia no cadastro e o teste não saberia que a origem do dado estava
        /// errada.
        /// </summary>
        private async Task<int> Pedido(params ItemPedido[] itens)
        {
            var pedido = new Pedido
            {
                EmpresaId = 1,
                ClienteId = 10,
                SolicitanteNome = "Padaria Teste",
                SolicitanteTelefone = "1932223344",
                Status = "EmConferencia",
                TipoEntrega = "Entrega",
                Logradouro = "Rua das Flores",
                Numero = "120",
                Bairro = "Centro",
                Cidade = "Campinas",
                Estado = "SP",
                Cep = "13010000",
                EnderecoConfere = true,
                ValorTotal = 25m,
                ValorFinal = 25m,
                DataCriacao = DateTime.UtcNow,
                Itens = itens
            };

            _ctx.Db.Pedidos.Add(pedido);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            return pedido.Id;
        }

        private Task<int> PedidoComItens(params (int ProdutoId, string? Codigo)[] itens)
            => Pedido(itens.Select(i => Item(i.ProdutoId, i.Codigo)).ToArray());

        // A leitura dos resumos anônimos da API (Corpo, Campo, Situacao, Valor,
        // Lista) vive em <see cref="Leitor"/> e é importada por `using static` no
        // topo do arquivo. O `using static` traz os membros para este escopo sem
        // tocar em nenhum dos pontos de uso.

        /// <summary>
        /// A API não devolve a entidade: devolve um resumo. Ler o resumo com
        /// tipos é o que evita que o teste passe olhando o mesmo objeto que a
        /// tela olha - se o servidor parar de mandar um campo, o teste quebra.
        /// </summary>
        private sealed record Trabalho(
            int Id,
            string Tipo,
            string Status,
            int PedidoId,
            int ItemPedidoId,
            int EtiquetaModeloId,
            string? ModeloNome,
            int Tentativas,
            string? Impressora,
            string? Erro,
            bool Reimpressao,
            int? ReimpressaoDeJobId,
            string? ReimpressaoMotivo,
            int? SolicitadoPorUsuarioId,
            DateTime? IniciadoEm,
            DateTime? ConcluidoEm,
            string? Canal);

        private static Trabalho ParaTrabalho(object o) => new(
            Valor<int>(o, "id"),
            Valor<string>(o, "tipo"),
            Valor<string>(o, "status"),
            Valor<int>(o, "pedidoId"),
            Valor<int>(o, "itemPedidoId"),
            Valor<int>(o, "etiquetaModeloId"),
            Valor<string?>(o, "modeloNome"),
            Valor<int>(o, "tentativas"),
            Valor<string?>(o, "impressora"),
            Valor<string?>(o, "erro"),
            Valor<bool>(o, "reimpressao"),
            Valor<int?>(o, "reimpressaoDeJobId"),
            Valor<string?>(o, "reimpressaoMotivo"),
            Valor<int?>(o, "solicitadoPorUsuarioId"),
            Valor<DateTime?>(o, "iniciadoEm"),
            Valor<DateTime?>(o, "concluidoEm"),
            Valor<string?>(o, "canal"));

        private static List<Trabalho> Trabalhos(IActionResult resultado)
            => Lista(resultado, "trabalhos").Select(ParaTrabalho).ToList();

        private static List<string> TextosDasLinhas(IActionResult resultado)
        {
            var conteudo = Campo(resultado, "conteudo")!;
            return Lista(conteudo, "linhas")
                .Select(l => Valor<string>(l, "texto"))
                .ToList();
        }

        private static List<string> Avisos(IActionResult resultado)
            => Lista(Campo(resultado, "conteudo")!, "avisos").Select(a => (string)a).ToList();

        private Task<ImpressaoJob> JobAsync(int id)
            => _ctx.Db.TrabalhosImpressao.AsNoTracking().FirstAsync(j => j.Id == id);

        /// <summary>Emite e devolve o único trabalho gerado.</summary>
        private async Task<Trabalho> EmitirUm(int pedidoId, int? modeloId = null)
        {
            var r = await _controller.Emitir(new EmitirEtiquetasDto
            {
                PedidoId = pedidoId,
                Tipo = "Produto",
                ModeloId = modeloId
            });

            return Trabalhos(Assert.IsType<OkObjectResult>(r)).Single();
        }

        // ---------- emissão ----------

        [Fact]
        public async Task Emissao_de_produto_cria_um_trabalho_por_item()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"), (100, "CAS001"), (100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            var trabalhos = Trabalhos(Assert.IsType<OkObjectResult>(r));

            Assert.Equal(3, trabalhos.Count);
            Assert.Equal(3, trabalhos.Select(t => t.ItemPedidoId).Distinct().Count());
            Assert.All(trabalhos, t =>
            {
                Assert.Equal("Pendente", t.Status);
                Assert.Equal(UsuarioConferente, t.SolicitadoPorUsuarioId);
                Assert.Equal("Produto", t.Tipo);
                Assert.Null(t.ReimpressaoDeJobId);
                Assert.Null(t.ConcluidoEm);
            });
        }

        [Fact]
        public async Task Emissao_repetida_nao_duplica_a_etiqueta()
        {
            // Duas chamadas da mesma tela - clique duplo, ou o operador achando
            // que não clicou - precisam devolver os mesmos trabalhos. O índice
            // único do banco é a garantia de dado; a consulta de idempotência é
            // o que evita sequer chegar nele.
            var pedidoId = await PedidoComItens((100, "CAS001"), (100, "CAS001"));

            var primeira = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });
            var segunda = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            Assert.Equal(
                Trabalhos((OkObjectResult)primeira).Select(t => t.Id).OrderBy(x => x),
                Trabalhos((OkObjectResult)segunda).Select(t => t.Id).OrderBy(x => x));

            Assert.Equal(2, await _ctx.Db.TrabalhosImpressao.CountAsync());
        }

        [Fact]
        public async Task Cancelado_permite_emitir_de_novo()
        {
            // Cancelar é desfazer um pedido de impressão que ninguém vai
            // satisfazer. Se o índice continuasse valendo, a loja ficaria sem
            // poder pedir aquela etiqueta nunca mais.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Cancelar(job.Id);
            var reemissao = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            Assert.Equal(2, await _ctx.Db.TrabalhosImpressao.CountAsync());
            Assert.DoesNotContain(Trabalhos(Assert.IsType<OkObjectResult>(reemissao)), t => t.Id == job.Id);
        }

        [Fact]
        public async Task Produto_apagado_do_cadastro_recusa_em_vez_de_emitir_etiqueta_sem_nome()
        {
            // O defeito que a fase corrige. A resposta tem de ser recusa, e a
            // recusa vem ANTES de qualquer gravação: nada na fila, para o
            // operador não achar que a etiqueta está a caminho.
            var pedidoId = await PedidoComItens((100, "CAS001"), (100, "CAS001"));
            _ctx.Db.Produtos.Remove(_ctx.Db.Produtos.First(p => p.Id == 100));
            _ctx.Db.SaveChanges();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            Assert.Equal("produtoInexistente", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
            Assert.Empty(await _ctx.Db.TrabalhosImpressao.ToListAsync());
        }

        [Fact]
        public async Task Recusa_de_produto_inexistente_aponta_o_item_ofensivo()
        {
            // O conferente precisa saber qual item foi recusado, não apenas que
            // "algum" foi - senão a tela abre o pedido inteiro procurando.
            var pedidoId = await PedidoComItens((100, "CAS001"), (999, "FANTASMA"), (100, "CAS001"));
            var alvo = await _ctx.Db.ItensPedido.AsNoTracking().SingleAsync(i => i.PedidoId == pedidoId && i.ProdutoId == 999);

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            var itens = Lista(r, "itens");
            Assert.Single(itens);
            Assert.Equal(alvo.Id, Valor<int>(itens[0], "id"));
            Assert.Equal(999, Valor<int>(itens[0], "produtoId"));
        }

        [Fact]
        public async Task Codigo_de_barras_vem_do_snapshot_do_item_e_nao_do_cadastro_atual()
        {
            // O item foi vendido com o código CAS001. Depois alguém corrige o
            // CodigoERP do produto. A etiqueta deste pedido tem de continuar
            // bipando CAS001: foi aquilo que o cliente recebeu.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var item = await _ctx.Db.ItensPedido.AsNoTracking().SingleAsync(i => i.PedidoId == pedidoId);

            var produto = _ctx.Db.Produtos.First(p => p.Id == 100);
            produto.CodigoERP = "NOVO999";
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var job = await EmitirUm(pedidoId);
            var conteudo = Campo(Assert.IsType<OkObjectResult>(await _controller.Conteudo(job.Id)), "conteudo")!;

            Assert.Equal("CAS001", Valor<string>(conteudo, "codigoBarras"));
            Assert.True(Valor<bool>(conteudo, "codigoBarrasCodificavel"));
            Assert.Equal(item.Id, job.ItemPedidoId);
        }

        [Fact]
        public async Task Item_antigo_sem_codigo_gravado_cai_no_codigo_atual_do_produto()
        {
            // Pedido feito antes do campo CodigoBarras existir. O conferente
            // precisa de um código na etiqueta, e o único lugar de onde ele pode
            // sair agora é o cadastro.
            var pedidoId = await PedidoComItens((100, null));

            var job = await EmitirUm(pedidoId);
            var conteudo = Campo(Assert.IsType<OkObjectResult>(await _controller.Conteudo(job.Id)), "conteudo")!;

            Assert.Equal("CAS001", Valor<string>(conteudo, "codigoBarras"));
        }

        [Fact]
        public async Task Codigo_com_acento_avisa_que_a_etiqueta_nao_e_bipavel()
        {
            // CodigoERP é campo livre e ninguém impede "AÇÚCAR 1KG". O Code 128-B
            // não cobre acento; a tela precisa saber disso, senão a etiqueta sai
            // com barras que leem outra coisa.
            _ctx.Seed(Produto(101, "Açúcar", "AÇÚCAR1KG"));
            var pedidoId = await PedidoComItens((101, "AÇÚCAR1KG"));

            var job = await EmitirUm(pedidoId);
            var conteudo = Campo(Assert.IsType<OkObjectResult>(await _controller.Conteudo(job.Id)), "conteudo")!;

            Assert.False(Valor<bool>(conteudo, "codigoBarrasCodificavel"));
            Assert.Null(Valor<object?>(conteudo, "simbolosCodigoBarras"));
            Assert.Contains(Avisos(Assert.IsType<OkObjectResult>(await _controller.Conteudo(job.Id))),
                a => a.Contains("Code 128"));
        }

        [Fact]
        public async Task Emissao_devolve_os_modulos_do_codigo_de_barras_para_o_navegador_desenhar()
        {
            // A conta é do servidor; o desenho é do navegador. Se a interface
            // calculasse, haveria duas implementações do Code 128 no projeto e a
            // errada seria a que o conferente estaria olhando na hora de bipar.
            var pedidoId = await PedidoComItens((100, "CAS001"));

            var job = await EmitirUm(pedidoId);
            var conteudo = Campo(Assert.IsType<OkObjectResult>(await _controller.Conteudo(job.Id)), "conteudo")!;

            var simbolos = Valor<int[]?>(conteudo, "simbolosCodigoBarras");

            Assert.NotNull(simbolos);
            Assert.Equal(CodigoBarras128.Simbolos("CAS001"), simbolos);
        }

        [Fact]
        public async Task Emissao_sem_token_de_usuario_responde_401()
        {
            // A autoria vem do token, nunca do corpo. Sem token não há resposta
            // possível para "quem mandou imprimir".
            var pedidoId = await PedidoComItens((100, "CAS001"));
            AutenticarNo(_controller, null);

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            Assert.IsType<UnauthorizedObjectResult>(r);
            Assert.Empty(await _ctx.Db.TrabalhosImpressao.ToListAsync());
        }

        [Fact]
        public async Task Tipo_de_etiqueta_desconhecido_e_recusado()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Barcode" });

            Assert.Equal("tipoInvalido", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Tipo_com_espaco_no_fim_e_aceito()
        {
            // A comparação é exata e tolerante ao espaço, e não por prefixo nem
            // por "contém" - senão "Produto X" passaria como "Produto".
            var pedidoId = await PedidoComItens((100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = " Produto " });

            Assert.IsType<OkObjectResult>(r);
        }

        [Fact]
        public async Task Modelo_de_outro_tipo_e_recusado()
        {
            // Pedir etiqueta de expedição num rolo de produto produziria uma
            // etiqueta sem o endereço: corretamente formatada e que não vai a
            // lugar nenhum.
            var pedidoId = await PedidoComItens((100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto
            {
                PedidoId = pedidoId,
                Tipo = "Produto",
                ModeloId = ModeloExpedicaoPadrao
            });

            Assert.Equal("modeloInvalido", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Modelo_com_geometria_zerada_e_recusado()
        {
            _ctx.Seed(new EtiquetaModelo
            {
                Id = 50,
                EmpresaId = 1,
                Nome = "Rolo quebrado",
                Tipo = "Produto",
                LarguraMm = 0m,
                AlturaMm = 40m,
                MargemMm = 2m,
                AlturaLinhaMm = 3.5m,
                TamanhoFonteMm = 2.5m,
                Dpi = 203,
                Ativo = true
            });

            var pedidoId = await PedidoComItens((100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto
            {
                PedidoId = pedidoId,
                Tipo = "Produto",
                ModeloId = 50
            });

            Assert.Equal("geometriaInvalida", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Pedido_sem_itens_nao_emite_etiqueta_de_expedicao()
        {
            var pedidoId = await Pedido();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Expedicao" });

            Assert.Equal("pedidoSemItens", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Expedicao_sem_endereco_e_recusada()
        {
            // A etiqueta de expedição sem destino é papel jogado fora. Melhor a
            // tela obrigar a completar o pedido.
            var pedidoId = await Pedido(Item(100, "CAS001"));
            var pedido = _ctx.Db.Pedidos.First(p => p.Id == pedidoId);
            pedido.Logradouro = null;
            pedido.Cidade = null;
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Expedicao" });

            Assert.Equal("enderecoIncompleto", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Retirada_no_local_nao_exige_endereco()
        {
            // Pedido de retirada não tem onde entregar. Exigir endereço aqui seria
            // obrigar o cadastro a inventar um.
            var pedidoId = await Pedido(Item(100, "CAS001"));
            var pedido = _ctx.Db.Pedidos.First(p => p.Id == pedidoId);
            pedido.TipoEntrega = "Retirada";
            pedido.Logradouro = null;
            pedido.Cidade = null;
            pedido.Cep = null;
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Expedicao" });

            Assert.Contains("RETIRADA NO LOCAL", TextosDasLinhas(Assert.IsType<OkObjectResult>(r)));
        }

        [Fact]
        public async Task Expedicao_avisa_endereco_nao_conferido()
        {
            // O conferente precisa saber na mão que aquele endereço não foi
            // confirmado por telefone. Esconder isso numa lista de exceções é o
            // jeito mais rápido de a etiqueta ser colada sem conferir.
            var pedidoId = await Pedido(Item(100, "CAS001"));
            var pedido = _ctx.Db.Pedidos.First(p => p.Id == pedidoId);
            pedido.EnderecoConfere = false;
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Expedicao" });

            Assert.Contains("ENDERECO NAO CONFERIDO", TextosDasLinhas(Assert.IsType<OkObjectResult>(r)));
        }

        [Fact]
        public async Task Expedicao_usa_o_endereco_do_pedido_e_nao_o_do_cadastro_do_cliente()
        {
            // O cliente mudou de endereço depois do pedido. A etiqueta tem de
            // mandar para onde ele pediu, não para onde ele mora hoje.
            var pedidoId = await Pedido(Item(100, "CAS001"));
            var cliente = _ctx.Db.Clientes.First(c => c.Id == 10);
            cliente.RazaoSocialNome = "Nome mudado depois";
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Expedicao" });

            var linhas = TextosDasLinhas(Assert.IsType<OkObjectResult>(r));

            // A comparação é por substring. Assert.Contains sobre uma
            // List<string> é igualdade exata de elemento: o logradouro sai
            // junto com o número ("Rua das Flores, 120"), e a cidade junto com
            // a UF. Casar a linha inteira prenderia o teste numa formatação que
            // ele não está verificando, e o teste passaria a quebrar no dia que
            // a rua ganhasse prefixo - sem que nada de errado tivesse acontecido.
            Assert.Contains(linhas, l => l.Contains("Rua das Flores"));
            Assert.Contains(linhas, l => l.Contains("120"));
            Assert.Contains(linhas, l => l.Contains("Campinas"));
            Assert.Contains(linhas, l => l.Contains("SP"));

            // O nome vem do pedido, não do cadastro: o cliente foi renomeado
            // depois de pedir, e a etiqueta tem de sair com o nome de quando o
            // pedido foi feito.
            Assert.Contains(linhas, l => l.Contains("Padaria Teste"));
            Assert.DoesNotContain(linhas, l => l.Contains("Nome mudado depois"));
        }

        [Fact]
        public async Task Campos_de_etiqueta_configurados_na_empresa_obedece_na_emissao()
        {
            // O JSON nasce no formulário de Configurações, dorme no banco e tem
            // de acordar na montagem. Se o caminho entre os dois se romper, a
            // etiqueta sai com tudo ligado, a tela mostra o campo desligado e
            // ninguém percebe até o papel sair da impressora.
            var config = await _ctx.Db.ConfiguracoesSistema.FirstAsync();
            config.EtiquetaProdutoCampos = """{"mostrarNome":false,"mostrarPedido":false}""";
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            var pedidoId = await PedidoComItens((100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = pedidoId, Tipo = "Produto" });

            var linhas = TextosDasLinhas(Assert.IsType<OkObjectResult>(r));

            // O JSON que foi para o banco desliga duas coisas: o nome do
            // produto e o cabeçalho. As duas têm de chegar desligadas na
            // montagem - é isso que prova que o caminho tela -> banco ->
            // etiqueta está inteiro.
            Assert.DoesNotContain(linhas, l => l.Contains("Castanha do Pará"));
            Assert.DoesNotContain(linhas, l => l.Contains("PRODUTO"));
            Assert.DoesNotContain(linhas, l => l.Contains("PEDIDO #"));

            // O que o JSON não mencionou continua ligado: o código que o
            // conferente bipa e a quantidade contra a qual ele confere.
            Assert.Contains(linhas, l => l.Contains("CAS001"));
            Assert.Contains(linhas, l => l.Contains("QTD:"));
        }

        [Fact]
        public async Task ItemIds_vazio_ou_ausente_emite_todos_os_itens()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"), (100, "CAS001"), (100, "CAS001"));

            var r = await _controller.Emitir(new EmitirEtiquetasDto
            {
                PedidoId = pedidoId,
                Tipo = "Produto",
                ItemIds = new List<int>()
            });

            Assert.Equal(3, Trabalhos(Assert.IsType<OkObjectResult>(r)).Count);
        }

        [Fact]
        public async Task ItemIds_restringe_aos_itens_escolhidos()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"), (100, "CAS001"), (100, "CAS001"));
            var item = await _ctx.Db.ItensPedido.AsNoTracking()
                .Where(i => i.PedidoId == pedidoId)
                .OrderBy(i => i.Id)
                .FirstAsync();

            var r = await _controller.Emitir(new EmitirEtiquetasDto
            {
                PedidoId = pedidoId,
                Tipo = "Produto",
                ItemIds = new List<int> { item.Id }
            });

            var trabalhos = Trabalhos(Assert.IsType<OkObjectResult>(r));

            Assert.Single(trabalhos);
            Assert.Equal(item.Id, trabalhos[0].ItemPedidoId);
        }

        [Fact]
        public async Task Pedido_inexistente_responde_404()
        {
            var r = await _controller.Emitir(new EmitirEtiquetasDto { PedidoId = 9999, Tipo = "Produto" });

            Assert.IsType<NotFoundResult>(r);
        }

        // ---------- reimpressão ----------

        [Fact]
        public async Task Reimpressao_sem_motivo_e_recusada()
        {
            // A segunda etiqueta do mesmo item é indistinguível da primeira no
            // papel. Sem motivo escrito, ninguém consegue dizer depois qual delas
            // foi colada na caixa.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var emBranco = await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto { Motivo = "   " });
            var vazio = await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto());
            var curto = await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto { Motivo = "x" });

            Assert.Equal("motivoObrigatorio", Situacao(Assert.IsType<BadRequestObjectResult>(emBranco)));
            Assert.Equal("motivoObrigatorio", Situacao(Assert.IsType<BadRequestObjectResult>(vazio)));
            Assert.Equal("motivoObrigatorio", Situacao(Assert.IsType<BadRequestObjectResult>(curto)));
            Assert.Single(await _ctx.Db.TrabalhosImpressao.ToListAsync());
        }

        [Fact]
        public async Task Reimpressao_cria_trabalho_novo_apontando_para_o_original()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var r = await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto { Motivo = "Etiqueta rasgada" });

            Assert.IsType<OkObjectResult>(r);
            var reprint = await _ctx.Db.TrabalhosImpressao.AsNoTracking().SingleAsync(j => j.Id != job.Id);

            Assert.Equal(job.Id, reprint.ReimpressaoDeJobId);
            Assert.Equal("Etiqueta rasgada", reprint.ReimpressaoMotivo);
            Assert.Equal("Pendente", reprint.Status);
        }

        [Fact]
        public async Task Reimpressao_pode_acontecer_quantas_vezes_for_preciso()
        {
            // O índice único filtra ReimpressaoDeJobId IS NULL, e é por isso que
            // reimpressão ilimitada continua valendo. Se o filtro sumisse, a loja
            // ficaria sem poder reimprimir a segunda vez.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto { Motivo = "Primeira queda" });
            await _controller.Reimprimir(job.Id, new ReimprimirEtiquetaDto { Motivo = "Segunda queda" });

            Assert.Equal(2, await _ctx.Db.TrabalhosImpressao.CountAsync(j => j.ReimpressaoDeJobId == job.Id));
            Assert.Equal(3, await _ctx.Db.TrabalhosImpressao.CountAsync());
        }

        [Fact]
        public async Task Reimpressao_de_trabalho_inexistente_responde_404()
        {
            var r = await _controller.Reimprimir(9999, new ReimprimirEtiquetaDto { Motivo = "qualquer" });

            Assert.IsType<NotFoundResult>(r);
        }

        // ---------- transições ----------

        [Fact]
        public async Task Confirmar_impressao_registra_o_canal_da_tela()
        {
            // "Tela" é uma declaração do operador, não uma leitura da impressora.
            // Registrar isso no dado é o que impede que "eu imprimi" vire fato.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.ConfirmarImpressao(job.Id);

            var salvo = await JobAsync(job.Id);
            Assert.Equal("Impresso", salvo.Status);
            Assert.Equal("Tela", salvo.Canal);
            Assert.NotNull(salvo.ConcluidoEm);
            Assert.Null(salvo.ErroMensagem);
        }

        [Fact]
        public async Task Confirmar_impressao_duas_vezes_e_idempotente()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.ConfirmarImpressao(job.Id);
            var segundo = await _controller.ConfirmarImpressao(job.Id);

            Assert.IsType<OkObjectResult>(segundo);
            Assert.Equal("Impresso", (await JobAsync(job.Id)).Status);
        }

        [Fact]
        public async Task Confirmar_impressao_limpa_erro_anterior()
        {
            // Uma falha do agente não pode ficar rondando no registro depois que
            // a etiqueta saiu pela tela.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Reivindicar(job.Id, null);
            await _controller.Falhar(job.Id, new FalharImpressaoDto { Erro = "Sem papel" });
            await _controller.ConfirmarImpressao(job.Id);

            Assert.Null((await JobAsync(job.Id)).ErroMensagem);
        }

        [Fact]
        public async Task Cancelar_depois_de_impresso_e_recusado()
        {
            // A saída já aconteceu. Cancelar depois disso reescreveria a verdade
            // do registro, e a fila reenviaria etiqueta de item que já saiu.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.ConfirmarImpressao(job.Id);
            var r = await _controller.Cancelar(job.Id);

            Assert.Equal("jaImpresso", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
            Assert.Equal("Impresso", (await JobAsync(job.Id)).Status);
        }

        [Fact]
        public async Task Confirmar_impressao_de_trabalho_cancelado_e_recusado()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Cancelar(job.Id);
            var r = await _controller.ConfirmarImpressao(job.Id);

            Assert.Equal("cancelado", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Transicao_de_trabalho_inexistente_responde_404()
        {
            Assert.IsType<NotFoundResult>(await _controller.ConfirmarImpressao(9999));
            Assert.IsType<NotFoundResult>(await _controller.Cancelar(9999));
            Assert.IsType<NotFoundResult>(await _controller.Reivindicar(9999, null));
            Assert.IsType<NotFoundResult>(await _controller.Concluir(9999, null));
            Assert.IsType<NotFoundResult>(await _controller.Falhar(9999, new FalharImpressaoDto()));
        }

        // ---------- agente ----------

        [Fact]
        public async Task Agente_reivindica_e_conclui()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            // O nome da impressora vem do corpo da reivindicação, no campo
            // próprio. Este não é o motivo da reimpressão: os dois são campos
            // de intenções diferentes, e cada um ficou no seu DTO.
            Assert.IsType<OkObjectResult>(await _controller.Reivindicar(job.Id, new ReivindicarTrabalhoDto { Impressora = "Zebra ZD421" }));

            var emProcessamento = await JobAsync(job.Id);
            Assert.Equal("Processando", emProcessamento.Status);
            Assert.Equal(1, emProcessamento.Tentativas);
            Assert.Equal("Zebra ZD421", emProcessamento.Impressora);
            Assert.NotNull(emProcessamento.IniciadoEm);

            await _controller.Concluir(job.Id, new ConcluirImpressaoDto { Impressora = "Zebra ZD421" });

            var concluido = await JobAsync(job.Id);
            Assert.Equal("Impresso", concluido.Status);
            Assert.Equal("Agente", concluido.Canal);
            Assert.Equal("Zebra ZD421", concluido.Impressora);
            Assert.Null(concluido.ErroMensagem);
        }

        [Fact]
        public async Task Agente_nao_pode_pegar_trabalho_ja_impresso()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.ConfirmarImpressao(job.Id);
            var r = await _controller.Reivindicar(job.Id, null);

            Assert.Equal("statusInvalido", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Agente_que_ja_pegou_o_trabalho_leva_409_na_segunda_vez()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Reivindicar(job.Id, null);
            var r = await _controller.Reivindicar(job.Id, null);

            Assert.Equal("jaProcessando", Situacao(Assert.IsType<ConflictObjectResult>(r)));
        }

        [Fact]
        public async Task Dois_agentes_no_mesmo_trabalho_o_perdedor_leva_409()
        {
            // A fila inteira existe para a etiqueta não sair duas vezes. A
            // leitura e a marcação são o mesmo SaveChanges, com Status como token:
            // quem chega atrasado recebe 409 em vez de uma segunda etiqueta.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            using var segundo = new ContextoTeste(_ctx.NomeBase);
            var outroAgente = NovoController(segundo);
            AutenticarNo(outroAgente, UsuarioConferente);

            // Leitura de agente: o trabalho está Pendente na tela dele. A
            // consulta é com rastreamento de propósito - é o que guarda o
            // Status original para a comparação de concorrência.
            var naTelaDoAgente = await segundo.Db.TrabalhosImpressao.FirstAsync(j => j.Id == job.Id);

            // Enquanto isso, o outro agente já concluiu a impressão.
            await _controller.ConfirmarImpressao(job.Id);

            var perdedor = await outroAgente.Reivindicar(naTelaDoAgente.Id, null);

            Assert.IsType<ConflictObjectResult>(perdedor);
        }

        [Fact]
        public async Task Falhar_registra_o_erro_e_marca_o_trabalho_como_erro()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Reivindicar(job.Id, null);
            await _controller.Falhar(job.Id, new FalharImpressaoDto { Erro = "Sem papel" });

            var falho = await JobAsync(job.Id);
            Assert.Equal("Erro", falho.Status);
            Assert.Equal("Sem papel", falho.ErroMensagem);
            Assert.Equal("Agente", falho.Canal);
            Assert.NotNull(falho.ConcluidoEm);
        }

        [Fact]
        public async Task Concluir_sem_estar_em_impressao_e_recusado()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var r = await _controller.Concluir(job.Id, null);

            Assert.Equal("statusInvalido", Situacao(Assert.IsType<BadRequestObjectResult>(r)));
        }

        [Fact]
        public async Task Concluir_de_trabalho_ja_impresso_e_idempotente()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            await _controller.Reivindicar(job.Id, null);
            await _controller.Concluir(job.Id, null);

            Assert.IsType<OkObjectResult>(await _controller.Concluir(job.Id, null));
        }

        // ---------- fila e isolamento ----------

        [Fact]
        public async Task Fila_agrupa_por_status_e_filtra_por_pedido()
        {
            var pedidoA = await PedidoComItens((100, "CAS001"));
            var pedidoB = await PedidoComItens((100, "CAS001"));
            var jobA = await EmitirUm(pedidoA);
            var jobB = await EmitirUm(pedidoB);

            await _controller.ConfirmarImpressao(jobA.Id);

            var fila = Assert.IsType<OkObjectResult>(await _controller.Listar());
            var totais = (System.Collections.IDictionary)Campo(fila, "totais")!;

            Assert.Equal(1, totais["Pendente"]);
            Assert.Equal(1, totais["Impresso"]);

            var soDoPedidoB = Assert.IsType<OkObjectResult>(await _controller.Listar(pedidoId: pedidoB));
            var trabalhos = Trabalhos(soDoPedidoB);

            Assert.Single(trabalhos);
            Assert.Equal(jobB.Id, trabalhos[0].Id);
        }

        [Fact]
        public async Task Fila_ignora_o_take_abusivo()
        {
            // `take` vem da query string. Sem teto, um ?take=1000000 traz a fila
            // inteira para a tela e derruba o navegador do conferente.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            await EmitirUm(pedidoId);

            Assert.IsType<OkObjectResult>(await _controller.Listar(take: 1000000));
            Assert.IsType<OkObjectResult>(await _controller.Listar(take: -5));
        }

        [Fact]
        public async Task Fila_traz_o_nome_do_modelo_da_etiqueta()
        {
            // A tela da fila filtra os trabalhos pelo nome do modelo, e mostra
            // "modelo 2" quando o nome não vem. O sintoma é silencioso: a fila
            // aparece, os botões funcionam, e só a busca por nome - que sempre
            // devolvia vazio - denuncia oInclude que faltava na consulta.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            await EmitirUm(pedidoId);

            var trabalhos = Trabalhos(Assert.IsType<OkObjectResult>(await _controller.Listar()));

            Assert.Single(trabalhos);
            // O id do modelo não é fixado aqui de propósito: o que importa é
            // que o nome venha preenchido, e o modelo padrão do tipo "Produto"
            // não é o mesmo do "Expedicao".
            Assert.False(string.IsNullOrWhiteSpace(trabalhos[0].ModeloNome),
                "modeloNome veio vazio: a consulta da fila não carregou EtiquetaModelo.");
            Assert.True(trabalhos[0].EtiquetaModeloId > 0);
        }

        [Fact]
        public async Task Detalhe_e_jobs_do_pedido_trazem_o_nome_do_modelo()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var emitido = await EmitirUm(pedidoId);

            var detalhe = ParaTrabalho(((OkObjectResult)await _controller.Obter(emitido.Id)).Value!);
            var doPedido = ParaTrabalho(((OkObjectResult)await _controller.DoPedido(pedidoId)).Value is
                System.Collections.IEnumerable lista ? lista.Cast<object>().Single() : null!);

            Assert.False(string.IsNullOrWhiteSpace(detalhe.ModeloNome));
            Assert.Equal(detalhe.ModeloNome, doPedido.ModeloNome);
        }

        [Fact]
        public async Task Reimpressao_devolve_o_nome_do_modelo()
        {
            // A reimpressão nasce como um trabalho novo, então a navegação para
            // o modelo não vem do banco por Include: ela precisa ser preenchida
            // de propósito, senão a resposta da reimpressão mente sobre o modelo.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var original = await EmitirUm(pedidoId);

            var r = await _controller.Reimprimir(original.Id, new ReimprimirEtiquetaDto { Motivo = "Etiqueta rasgada" });

            var reimpressao = ParaTrabalho(((OkObjectResult)r).Value!);

            Assert.True(reimpressao.Reimpressao);
            Assert.Equal(original.Id, reimpressao.ReimpressaoDeJobId);
            Assert.False(string.IsNullOrWhiteSpace(reimpressao.ModeloNome));
        }

        [Fact]
        public async Task Fila_de_outra_loja_nao_vaza_trabalhos()
        {
            // Cada filial é uma loja de verdade. A fila da loja 2 não pode ver o
            // trabalho da loja 1: o filtro global é o que garante, e o teste
            // existe para que a exceção não entre em silêncio depois.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            using var outro = new ContextoTeste(_ctx.NomeBase);
            var loja2 = NovoController(outro, empresaId: 2);
            AutenticarNo(loja2, UsuarioConferente);

            var fila = Assert.IsType<OkObjectResult>(await loja2.Listar());

            Assert.Empty(Lista(fila, "trabalhos"));
            Assert.IsType<NotFoundResult>(await loja2.Obter(job.Id));
        }

        [Fact]
        public async Task Catalogo_comum_de_modelos_e_visivel_para_toda_loja()
        {
            // EtiquetaModelo não tem filtro por tenant, de propósito: as quatro
            // geometrias semeadas têm EmpresaId 0 e são o catálogo comum. Sem
            // isso, uma loja nova nasceria sem rolo nenhum.
            var modelos = (System.Collections.IEnumerable)
                ((OkObjectResult)await _controller.GetModelos()).Value!;

            Assert.Equal(4, modelos.Cast<object>().Count());
            Assert.All(modelos.Cast<object>(), m =>
            {
                Assert.Equal(0, Valor<int>(m, "empresaId"));
                Assert.True(Valor<bool>(m, "doCatalogoComum"));
            });
        }

        [Fact]
        public async Task Modelo_da_loja_tem_precedencia_sobre_o_padrao_comum()
        {
            _ctx.Seed(new EtiquetaModelo
            {
                Id = 60,
                EmpresaId = 1,
                Nome = "Produto 80mm (loja)",
                Tipo = "Produto",
                LarguraMm = 80m,
                AlturaMm = 40m,
                MargemMm = 2m,
                AlturaLinhaMm = 3.5m,
                TamanhoFonteMm = 2.5m,
                Dpi = 203,
                Ativo = true,
                Padrao = true
            });

            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            Assert.Equal(60, job.EtiquetaModeloId);
        }

        [Fact]
        public async Task Modelo_da_loja_tem_precedencia_mesmo_sem_ser_padrao()
        {
            // Sem isto, a loja que configura o próprio rolo continuaria vendo o
            // catálogo comum na frente, e o operador trocaria de geometria sem
            // entender por quê.
            _ctx.Seed(new EtiquetaModelo
            {
                Id = 61,
                EmpresaId = 1,
                Nome = "Produto 58mm (loja)",
                Tipo = "Produto",
                LarguraMm = 58m,
                AlturaMm = 40m,
                MargemMm = 1.5m,
                AlturaLinhaMm = 3.2m,
                TamanhoFonteMm = 2m,
                Dpi = 203,
                Ativo = true,
                Padrao = false
            });

            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            Assert.Equal(61, job.EtiquetaModeloId);
        }

        // ---------- formatos ----------

        [Fact]
        public async Task Html_carrega_a_geometria_do_modelo_e_nao_a_do_papel_padrao_do_navegador()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var html = Assert.IsType<ContentResult>(await _controller.Html(job.Id));

            Assert.Equal("text/html; charset=utf-8", html.ContentType);
            // O `@page { size: }` é o que faz a etiqueta sair no rolo certo em
            // vez de no meio de uma folha A4.
            Assert.Contains("size: 80mm 40mm", html.Content);
            Assert.Contains("CAS001", html.Content);
        }

        [Fact]
        public async Task Escpos_saem_em_base64_e_comecam_com_o_reset_da_impressora()
        {
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var resposta = Assert.IsType<OkObjectResult>(await _controller.EscPos(job.Id));
            var bytes = Convert.FromBase64String((string)Campo(resposta, "base64")!);

            // Base64 é o transporte: JSON não carrega byte, e mandar array de
            // números dobraria o tamanho de toda etiqueta da fila.
            Assert.Equal(bytes.Length, (int)Campo(resposta, "bytes")!);
            Assert.Equal("escpos", Campo(resposta, "formato"));
            Assert.Equal(0x1B, bytes[0]);   // ESC
            Assert.Equal(0x40, bytes[1]);   // @
        }

        [Fact]
        public async Task Zpl_entrega_o_comando_do_codigo_de_barras_e_nao_as_baras()
        {
            // Quem codifica em ZPL é a impressora (^BC). Mandar barras prontas
            // seria duplicar a implementação de Code 128 no servidor.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var zpl = Assert.IsType<ContentResult>(await _controller.Zpl(job.Id));

            Assert.Contains("^XA", zpl.Content);
            Assert.Contains("^BC", zpl.Content);
            Assert.Contains("CAS001", zpl.Content);
        }

        [Fact]
        public async Task Zpl_escapa_o_caret_e_o_til_que_sao_comandos_da_impressora()
        {
            // "A^B~C" é um código de barras perfeitamente válido: ^ é 0x5E e ~ é
            // 0x7E, os dois dentro do Code 128-B. Soltos no ^FD, a impressora
            // deixa de ler o dado e passa a obedecer: ^B abre um comando, e a
            // etiqueta sai com o código de outro produto sem nenhum erro. É o
            // modo de falha mais caro que existe aqui, porque o conferente bipa
            // a etiqueta, não o banco de dados.
            var pedidoId = await PedidoComItens((100, "A^B~C"));
            var job = await EmitirUm(pedidoId);

            var zpl = Assert.IsType<ContentResult>(await _controller.Zpl(job.Id)).Content!;

            // O regex só acha campo com ^FH\, então a lista abaixo já é a
            // prova de que todo dado foi declarado hexadecimal. Sem isso o \5E
            // não vira ^: vira cinco, e vírgula, e E.
            var campos = Regex.Matches(zpl, @"\^FH\\\^FD(.*?)\^FS", RegexOptions.Singleline)
                .Select(m => m.Groups[1].Value)
                .ToList();

            Assert.NotEmpty(campos);

            // Invariante: depois de tirar as sequências \hh - que são o escape
            // em si, não dado - não pode sobrar ^ nem ~ em campo nenhum. Note
            // que o código aparece duas vezes na etiqueta, na linha de corpo e
            // na do código de barras; a checagem é em todas, não numa só.
            Assert.All(campos, campo =>
            {
                var dado = Regex.Replace(campo, @"\\[0-9A-Fa-f]{2}", "");
                Assert.DoesNotContain("^", dado);
                Assert.DoesNotContain("~", dado);
            });

            // E o dado tem de estar lá, escapado byte a byte.
            Assert.Contains(campos, campo => campo.Contains(@"A\5EB\7EC"));
        }

        [Fact]
        public async Task Html_desenha_as_barras_na_altura_que_o_layout_reservou()
        {
            // O layout reserva seis linhas para o código de barras. As barras do
            // SVG têm de ocupar essa altura toda: mais baixa sobra papel embaixo,
            // mais alta as barras invadem a linha seguinte. E a altura não pode
            // ser um número solto no renderizador, porque aí a prévia na tela e
            // o papel impresso saem diferentes - e quem compara os dois é o
            // operador, bipando o papel contra a tela.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var html = Assert.IsType<ContentResult>(await _controller.Html(job.Id)).Content!;

            // A altura que o layout reservou: seis linhas de texto, na mesma
            // conta que o ESC/POS e o ZPL fazem. Vem do modelo do trabalho, que
            // é o mesmo que o endpoint usou para desenhar.
            var modelo = await _ctx.Db.ModelosEtiqueta.AsNoTracking()
                .FirstAsync(m => m.Id == job.EtiquetaModeloId);
            var alturaEsperada = new EtiquetaDimensao(modelo).PontosAlturaLinha * 6;

            // O fundo branco é um <rect> também e vem antes; as barras são os
            // que têm x e y="0".
            var alturaDasBarras = Regex.Matches(html, @"<rect x=""[^""]*"" y=""0"" width=""[^""]*"" height=""(\d+)""")
                .Select(m => int.Parse(m.Groups[1].Value))
                .ToList();

            Assert.NotEmpty(alturaDasBarras);
            Assert.All(alturaDasBarras, a => Assert.Equal(alturaEsperada, a));
        }

        [Fact]
        public async Task Item_apagado_apaga_o_trabalho_e_o_conteudo_responde_404()
        {
            // O item sumiu. A chave estrangeira de ImpressaoJob para ItemPedido
            // é cascade, e o trabalho vai junto - que é o comportamento certo,
            // e vale a pena dizer por que.
            //
            // A fila de impressão é fila, não livro de razão: um trabalho cujo
            // item não existe mais não tem o que imprimir. Se a chave fosse
            // restrita, apagar o item do pedido falharia com violação de
            // integridade e o balcão teria de cancelar os trabalhos antes - para
            // um papel que ia ser jogado fora de qualquer jeito.
            //
            // O que este teste trava é o ponto que a ETAPA 3 se preocupou: não
            // pode sair etiqueta em branco. Antes o teste pedia 500 com
            // situacao, o que faria o agente de impressão retentasse para sempre
            // um trabalho que não tem mais item. 404 é "não há nada a fazer
            // aqui", e o agente segue para o próximo.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            var itens = _ctx.Db.ItensPedido.Where(i => i.PedidoId == pedidoId).ToList();
            _ctx.Db.ItensPedido.RemoveRange(itens);
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            // O trabalho foi junto, e não sobrou trabalho órfão na fila.
            Assert.Empty(_ctx.Db.TrabalhosImpressao.AsNoTracking().ToList());

            var r = await _controller.Conteudo(job.Id);

            Assert.IsType<NotFoundResult>(r);
        }

        [Fact]
        public async Task Produto_apagado_depois_da_emissao_avisa_em_vez_de_imprimir_sem_nome()
        {
            // O item continua, e o trabalho também - quem apaga o produto é o
            // cadastro, não o pedido. O código de barras gravado no item é
            // snapshot e continua valendo, que é o que permite bipar.
            var pedidoId = await PedidoComItens((100, "CAS001"));
            var job = await EmitirUm(pedidoId);

            _ctx.Db.Produtos.Remove(_ctx.Db.Produtos.First(p => p.Id == 100));
            _ctx.Db.SaveChanges();
            _ctx.Db.ChangeTracker.Clear();

            var r = await _controller.Conteudo(job.Id);

            // A etiqueta não sai muda: o código de barras continua sendo o do
            // snapshot do item, que é o que o conferente bipa.
            var linhas = TextosDasLinhas(Assert.IsType<OkObjectResult>(r));
            Assert.Contains(linhas, l => l.Contains("CAS001"));

            // E ela avisa, em vez de sair com o nome em branco. Um produto que
            // saiu do cadastro depois do pedido é uma etiqueta sem nome, e
            // etiqueta sem nome é etiqueta que volta para a conferência manual
            // sem que ninguém entenda por quê. O aviso é o que dá o motivo.
            //
            // Isto não conserta a causa - ItemPedido não guarda o nome do
            // produto no momento do pedido, só o código de barras. O nome vem
            // do cadastro, e por isso some junto com o produto. O aviso deixa o
            // problema visível; o conserto é um snapshot de nome no item, e
            // esse campo ainda não existe.
            var avisos = Avisos(r);
            Assert.Contains(avisos, a => a.Contains("não existe mais no cadastro"));
            Assert.Contains(linhas, l => l.Contains("Item #"));
        }

        // ---------- o snapshot da migration ----------

        /// <summary>
        /// O snapshot precisa descrever o mesmo modelo que o contexto monta.
        ///
        /// A migration e o <c>ModelSnapshot</c> foram gerados pelo
        /// <c>dotnet ef</c>, e por isso já nascem corretos. A comparação fica
        /// aqui mesmo assim, porque snapshot divergente não dá erro nenhum no
        /// momento em que diverge: a migration passa, o banco sobe, e o estrago
        /// só aparece na <em>próxima</em> migration, que tenta recriar coluna,
        /// índice e semente que já existem. Descobrir isso em produção, meses
        /// depois, é bem mais caro do que esta comparação.
        ///
        /// Ela compara entidade por entidade, e não o modelo inteiro: uma
        /// diferença em outra entidade do projeto não deve apagar o sinal
        /// quando o que mudou foi a tabela de impressão.
        /// </summary>
        [Theory]
        [InlineData("FocusEshop.Api.Models.EtiquetaModelo")]
        [InlineData("FocusEshop.Api.Models.ImpressaoJob")]
        public void Snapshot_descreve_o_mesmo_que_o_modelo(string nomeEntidade)
        {
            var doSnapshot = ModeloDoSnapshot().GetEntityTypes().SingleOrDefault(t => t.Name == nomeEntidade);
            Assert.NotNull(doSnapshot);

            using var contexto = ContextoRelacional();
            var doModelo = contexto.Model.FindEntityType(nomeEntidade);
            Assert.NotNull(doModelo);

            // Propriedades: mesmo conjunto, mesmo tipo, mesma obrigatoriedade.
            var propsSnapshot = doSnapshot!.GetProperties()
                .OrderBy(p => p.Name)
                .ToDictionary(p => p.Name, p => $"{p.ClrType}|{p.IsNullable}");
            var propsModelo = doModelo!.GetProperties()
                .OrderBy(p => p.Name)
                .ToDictionary(p => p.Name, p => $"{p.ClrType}|{p.IsNullable}");

            Assert.Equal(propsModelo.Keys, propsSnapshot.Keys);
            foreach (var chave in propsModelo.Keys)
                Assert.Equal(propsModelo[chave], propsSnapshot[chave]);

            // Chave primária.
            Assert.Equal(
                doModelo.FindPrimaryKey()!.Properties.Select(p => p.Name).Order(),
                doSnapshot.FindPrimaryKey()!.Properties.Select(p => p.Name).Order());

            // Chaves estrangeiras: mesma origem, mesmo destino, mesmo
            // comportamento de exclusão. Um Cascade trocado por Restrict deixa
            // trabalho de impressão órfão quando o pedido é apagado.
            Assert.Equal(doModelo.GetForeignKeys().Count(), doSnapshot.GetForeignKeys().Count());
            foreach (var fkModelo in doModelo.GetForeignKeys())
            {
                var fkSnapshot = doSnapshot.GetForeignKeys()
                    .SingleOrDefault(f => f.Properties.Select(p => p.Name).SequenceEqual(fkModelo.Properties.Select(p => p.Name)));

                Assert.NotNull(fkSnapshot);
                Assert.Equal(fkModelo.PrincipalEntityType.Name, fkSnapshot!.PrincipalEntityType.Name);
                Assert.Equal(fkModelo.DeleteBehavior, fkSnapshot.DeleteBehavior);
            }

            // Índices: mesmas colunas, mesma unicidade e mesmo filtro. O filtro
            // do índice único é o que mantém a reimpressão possível.
            Assert.Equal(Indices(doModelo), Indices(doSnapshot));
        }

        /// <summary>
        /// O <c>ModelSnapshot</c> é interno - é assim que o gerador o escreve.
        /// Ele é lido por reflexão em vez de exposto como público, para não
        /// brigar com o <c>dotnet ef</c> na próxima migration.
        /// </summary>
        private static IModel ModeloDoSnapshot()
        {
            var tipo = typeof(AppDbContext).Assembly
                .GetType("FocusEshop.Api.Migrations.AppDbContextModelSnapshot", throwOnError: true)!;

            var instancia = Activator.CreateInstance(tipo, nonPublic: true)!;
            return (IModel)instancia.GetType()
                .GetProperty("Model", BindingFlags.Public | BindingFlags.Instance)!
                .GetValue(instancia)!;
        }

        /// <summary>
        /// Contexto que monta o modelo pelo mesmo provider da aplicação.
        ///
        /// A comparação de índices não funciona contra o provider em memória, e
        /// a falha é de quem compara, não do snapshot. Índice automático de
        /// chave estrangeira é convenção relacional: ela não roda sobre o
        /// provider em memória, que não tem índice. Os que o código declara
        /// aparecem nos dois lados; os quatro que a convenção cria para as
        /// chaves estrangeiras aparecem só no lado relacional. O modelo em
        /// memória de <c>ImpressaoJob</c> vinha com três índices contra os
        /// sete do snapshot, e a diferença não era divergência: era o
        /// provider. Comparar os dois dá um falso vermelho que ensina a pessoa
        /// a ignorar o teste, que é pior do que não ter o teste.
        ///
        /// Montar o modelo não abre conexão: a string abaixo nunca é usada para
        /// falar com o Postgres, e <c>EnsureCreated</c> - que abriria - não é
        /// chamado. É o mesmo caminho que o <c>dotnet ef</c> faz para conferir
        /// o modelo em tempo de design.
        /// </summary>
        private static AppDbContext ContextoRelacional() => new(
            new DbContextOptionsBuilder<AppDbContext>()
                .UseNpgsql("Host=localhost;Database=snapshot;Username=snapshot;Password=snapshot")
                .Options,
            new TenantFake());

        private static Dictionary<string, string> Indices(IReadOnlyEntityType tipo)
            => tipo.GetIndexes()
                .Select(i => new
                {
                    Colunas = string.Join(",", i.Properties.Select(p => p.Name)),
                    Descricao = $"unico={i.IsUnique};filtro={RelationalIndexExtensions.GetFilter(i) ?? ""}"
                })
                .ToDictionary(a => a.Colunas, a => a.Descricao, StringComparer.Ordinal);

        [Fact]
        public void Semente_de_modelos_tem_o_que_o_snapshot_promete()
        {
            // A geometria padrão é o que impede uma loja nova de nascer sem rolo
            // para etiqueta. Os quatro registros têm de estar lá, com EmpresaId 0
            // (catálogo comum), porque EtiquetaModelo não tem filtro por tenant.
            var linhas = new[]
            {
                (Id: 1, Tipo: "Expedicao", Largura: 210m, Altura: 297m, Margem: 5m, Linha: 5m, Fonte: 3m, Padrao: false),
                (Id: 2, Tipo: "Expedicao", Largura: 100m, Altura: 150m, Margem: 2m, Linha: 4m, Fonte: 2.5m, Padrao: true),
                (Id: 3, Tipo: "Produto", Largura: 80m, Altura: 40m, Margem: 2m, Linha: 3.5m, Fonte: 2.5m, Padrao: true),
                (Id: 4, Tipo: "Produto", Largura: 58m, Altura: 40m, Margem: 1.5m, Linha: 3.2m, Fonte: 2m, Padrao: false)
            };

            using var ctx = new ContextoTeste();

            foreach (var linha in linhas)
            {
                var modelo = ctx.Db.ModelosEtiqueta.AsNoTracking().FirstOrDefault(m => m.Id == linha.Id);

                Assert.NotNull(modelo);
                Assert.Equal(0, modelo!.EmpresaId);
                Assert.Equal(linha.Tipo, modelo.Tipo);
                Assert.Equal(linha.Largura, modelo.LarguraMm);
                Assert.Equal(linha.Altura, modelo.AlturaMm);
                Assert.Equal(linha.Margem, modelo.MargemMm);
                Assert.Equal(linha.Linha, modelo.AlturaLinhaMm);
                Assert.Equal(linha.Fonte, modelo.TamanhoFonteMm);
                Assert.Equal(203, modelo.Dpi);
                Assert.True(modelo.Ativo);
                Assert.Equal(linha.Padrao, modelo.Padrao);
                Assert.True(new EtiquetaDimensao(modelo).EhUtilizavel);
            }
        }

        [Fact]
        public void Status_da_fila_e_token_de_concorrencia()
        {
            // Dois agentes no mesmo trabalho é o caso normal, não o exótico. Sem
            // token, o segundo SaveChanges sobrescreve o primeiro e os dois saem
            // da tela achando que imprimiram.
            using var ctx = new ContextoTeste();
            var tipo = ctx.Db.Model.FindEntityType(typeof(ImpressaoJob))!;

            Assert.Contains(tipo.GetProperties(),
                p => p.Name == nameof(ImpressaoJob.Status) && p.IsConcurrencyToken);
        }
    }
}
