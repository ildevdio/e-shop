using System.Security.Claims;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Conferência de pedido.
    ///
    /// O teste central é <see cref="Recusa_conclusao_com_item_sem_conferir"/>, e
    /// ele existe por causa de um defeito concreto: a tela marcava cada item
    /// apenas no estado do React, chamava "concluir" sem conferir nada, e o
    /// servidor obedecia. O pedido ia para <c>ProntoEntrega</c> sem ninguém ter
    /// olhado um único produto. A verificação mora no servidor agora, e o teste
    /// trava isso.
    ///
    /// Os demais cobrem o que a bipagem precisa acertar: o código duplicado (que
    /// <c>CodigoERP</c> permite, por não ter índice único), o item de pedido
    /// antigo sem código gravado, o leitor mandando o código com sujeira em
    /// volta, e a corrida de dois conferentes no mesmo pedido.
    /// </summary>
    public class PedidosControllerConferenciaTests : IDisposable
    {
        private const int UsuarioConferente = 7;

        private readonly ContextoTeste _ctx = new();
        private readonly PedidosController _controller;

        public PedidosControllerConferenciaTests()
        {
            var cep = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            var frete = new FreteService(new FakeHttpClientFactory(cep), _ctx.Db);
            _controller = new PedidosController(
                _ctx.Db, _ctx.Emails, new PrecificacaoService(_ctx.Db, frete), frete);

            Autenticar(UsuarioConferente);
            _ctx.Seed(Usuario(), Cliente());
        }

        public void Dispose() => _ctx.Dispose();

        // ---------- infra ----------

        private void Autenticar(int usuarioId)
        {
            var identidade = new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, usuarioId.ToString()),
                new Claim(ClaimTypes.Name, "Conferente"),
                new Claim(ClaimTypes.Role, "Admin"),
                new Claim("EmpresaId", "1")
            }, "Teste");

            _controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identidade) }
            };
        }

        private Usuario Usuario() => new()
        {
            Id = UsuarioConferente,
            EmpresaId = 1,
            Nome = "Conferente",
            UsuarioLogin = "conferente",
            Role = "Admin"
        };

        private Cliente Cliente() => new()
        {
            Id = 10,
            EmpresaId = 1,
            RazaoSocialNome = "Padaria Teste",
            CpfCnpj = Fabrica.CpfTeste
        };

        /// <summary>
        /// Pedido com itens já gravados, como se tivesse sido criado pelo balcão.
        /// Os itens vão prontos com o código de barras copiado do produto, que é
        /// o que <c>MontarPedido</c> faz.
        /// </summary>
        private async Task<int> PedidoComItens(
            params (int ProdutoId, string Codigo, bool Conferido)[] itens)
        {
            var pedido = new Pedido
            {
                EmpresaId = 1,
                ClienteId = 10,
                Status = "EmConferencia",
                TipoEntrega = "Entrega",
                DataCriacao = DateTime.UtcNow,
                Itens = itens.Select(i => new ItemPedido
                {
                    ProdutoId = i.ProdutoId,
                    Quantidade = 1,
                    PrecoUnitario = 10m,
                    PesoUnitario = 0.5m,
                    CodigoBarras = i.Codigo,
                    Status = "Pendente",
                    Conferido = i.Conferido,
                    ConferidoPorUsuarioId = i.Conferido ? UsuarioConferente : null
                }).ToList()
            };

            _ctx.Db.Pedidos.Add(pedido);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            return pedido.Id;
        }

        private async Task<ItemPedido> ItemAsync(int itemId)
            => await _ctx.Db.ItensPedido.AsNoTracking().FirstAsync(i => i.Id == itemId);

        private async Task<Pedido> PedidoAsync(int pedidoId)
            => await _ctx.Db.Pedidos.AsNoTracking().FirstAsync(p => p.Id == pedidoId);

        // ---------- a regra central ----------

        [Fact]
        public async Task Recusa_conclusao_com_item_sem_conferir()
        {
            var pedidoId = await PedidoComItens(
                (100, "CAS001", Conferido: true),
                (101, "CHI001", Conferido: false));

            var resultado = await _controller.ConcluirConferencia(pedidoId);

            var erro = Assert.IsType<BadRequestObjectResult>(resultado);

            // A resposta diz o que falta, para o operador não precisar caçar
            // item por item na lista.
            var corpo = erro.Value;
            Assert.NotNull(corpo);
            var tipo = corpo.GetType();
            var mensagem = (string)tipo.GetProperty("message")!.GetValue(corpo)!;
            var situacao = (string)tipo.GetProperty("situacao")!.GetValue(corpo)!;
            var pendentes = (int)tipo.GetProperty("itensPendentes")!.GetValue(corpo)!;

            Assert.Equal("itensPendentes", situacao);
            Assert.Equal(1, pendentes);
            Assert.Contains("Faltam 1", mensagem);

            // O ponto do teste: o pedido não avançou.
            var pedido = await PedidoAsync(pedidoId);
            Assert.Equal("EmConferencia", pedido.Status);
            Assert.Null(pedido.ConferidoEm);
        }

        [Fact]
        public async Task Conclui_quando_todos_os_itens_foram_conferidos()
        {
            var pedidoId = await PedidoComItens(
                (100, "CAS001", Conferido: true),
                (101, "CHI001", Conferido: true));

            var resultado = await _controller.ConcluirConferencia(pedidoId);

            Assert.IsType<NoContentResult>(resultado);

            var pedido = await PedidoAsync(pedidoId);
            Assert.Equal("ProntoEntrega", pedido.Status);
        }

        [Fact]
        public async Task Grava_quem_conferiu_e_quando()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: true));

            await _controller.ConcluirConferencia(pedidoId);

            var pedido = await PedidoAsync(pedidoId);
            Assert.Equal(UsuarioConferente, pedido.ConferidoPorUsuarioId);
            Assert.NotNull(pedido.ConferidoEm);
        }

        [Fact]
        public async Task Conclusao_usa_o_usuario_do_token_e_nao_o_enviado_pela_tela()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));

            await _controller.ConferirItem(pedidoId, await PrimeiroItemAsync(pedidoId));

            var item = await ItemAsync(await PrimeiroItemAsync(pedidoId));
            Assert.Equal(UsuarioConferente, item.ConferidoPorUsuarioId);
        }

        [Fact]
        public async Task Recusa_conferencia_sem_usuario_no_token()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));
            var itemId = await PrimeiroItemAsync(pedidoId);

            // Token sem id: a política padrão já barraria, mas a conferência sem
            // autor é justamente o registro que precisa existir.
            _controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity())
                }
            };

            var concluir = await _controller.ConcluirConferencia(pedidoId);
            var conferirItem = await _controller.ConferirItem(pedidoId, itemId);
            var bipar = await _controller.ConferirPorCodigo(pedidoId, new ConferirPorCodigoDto { Codigo = "CAS001" });

            Assert.IsType<UnauthorizedObjectResult>(concluir);
            Assert.IsType<UnauthorizedObjectResult>(conferirItem);
            Assert.IsType<UnauthorizedObjectResult>(bipar);
        }

        [Fact]
        public async Task Pedido_de_retirada_va_para_ProntoRetirada()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: true));
            await AlterarAsync(pedidoId, p => p.TipoEntrega = "Retirada");

            await _controller.ConcluirConferencia(pedidoId);

            Assert.Equal("ProntoRetirada", (await PedidoAsync(pedidoId)).Status);
        }

        [Fact]
        public async Task Recusa_conclusao_antes_da_separacao_quando_separacao_esta_ativa()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: true));
            await AlterarAsync(pedidoId, p => p.Status = "Pendente");
            foreach (var i in await _ctx.Db.ItensPedido.Where(i => i.PedidoId == pedidoId).ToListAsync())
                i.Separado = false;
            await _ctx.Db.SaveChangesAsync();

            // A configuração já vem semeada; ajustar a linha existente evita
            // criar uma segunda e deixar ObterConfiguracao achando a errada.
            foreach (var c in await _ctx.Db.ConfiguracoesSistema.ToListAsync())
                c.SeparacaoAtiva = true;
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            var resultado = await _controller.ConcluirConferencia(pedidoId);

            Assert.IsType<BadRequestObjectResult>(resultado);

            // Todos conferidos, e ainda assim barrado: a etapa anterior importa
            // mais que a conferência estar pronta.
            Assert.Equal("Pendente", (await PedidoAsync(pedidoId)).Status);
        }

        // ---------- bipagem ----------

        [Fact]
        public async Task Bipar_codigo_confere_o_item()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));
            var itemId = await PrimeiroItemAsync(pedidoId);

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "CAS001" });

            var ok = Assert.IsType<OkObjectResult>(resultado);
            Assert.NotNull(ok.Value);
            var tipo = ok.Value.GetType();
            Assert.Equal(true, tipo.GetProperty("conferido")!.GetValue(ok.Value));
            Assert.Equal(itemId, (int)tipo.GetProperty("itemId")!.GetValue(ok.Value)!);

            var item = await ItemAsync(itemId);
            Assert.True(item.Conferido);
            Assert.Equal(UsuarioConferente, item.ConferidoPorUsuarioId);
        }

        [Fact]
        public async Task Bip_ignora_espacos_e_caixa_do_codigo()
        {
            // Leitor de código de barras é teclado: às vezes manda o código com
            // quebra de linha e o cadastro do produto nem sempre está em caixa
            // alta. Comparar o texto cru rejeitaria bip válido.
            var pedidoId = await PedidoComItens((100, "cas-001", Conferido: false));

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "  CAS-001 \n" });

            Assert.IsType<OkObjectResult>(resultado);
        }

        [Fact]
        public async Task Bipar_codigo_que_nao_e_do_pedido_recusa()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "OUTRO99" });

            var erro = Assert.IsType<BadRequestObjectResult>(resultado);
            var tipo = erro.Value!.GetType();
            Assert.Equal("foraDoPedido", tipo.GetProperty("situacao")!.GetValue(erro.Value));
        }

        [Fact]
        public async Task Bipar_codigo_duplicado_no_pedido_devolve_ambiguo()
        {
            // CodigoERP não tem índice único, então dois itens do mesmo pedido
            // podem ter o mesmo código. Bipar não pode escolher um dos dois no
            // acaso: seria marcar como conferido o item errado.
            var pedidoId = await PedidoComItens(
                (100, "DUP01", Conferido: false),
                (101, "DUP01", Conferido: false));

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "DUP01" });

            var erro = Assert.IsType<ConflictObjectResult>(resultado);
            var tipo = erro.Value!.GetType();
            Assert.Equal("ambiguo", tipo.GetProperty("situacao")!.GetValue(erro.Value));

            // Nenhum item marcado: a dúvida fica com o operador.
            var itens = await _ctx.Db.ItensPedido.AsNoTracking()
                .Where(i => i.PedidoId == pedidoId).ToListAsync();
            Assert.All(itens, i => Assert.False(i.Conferido));
        }

        [Fact]
        public async Task Bipar_item_ja_conferido_avisa_sem_desmarcar()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: true));
            var itemId = await PrimeiroItemAsync(pedidoId);

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "CAS001" });

            var erro = Assert.IsType<ConflictObjectResult>(resultado);
            var tipo = erro.Value!.GetType();
            Assert.Equal("jaConferido", tipo.GetProperty("situacao")!.GetValue(erro.Value));
            Assert.Equal(itemId, (int)tipo.GetProperty("itemId")!.GetValue(erro.Value)!);
            Assert.True((await ItemAsync(itemId)).Conferido);
        }

        [Fact]
        public async Task Bipar_codigo_vazio_recusa_sem_tocar_no_pedido()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "   " });

            var erro = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Equal("codigoVazio", erro.Value!.GetType().GetProperty("situacao")!.GetValue(erro.Value));
        }

        [Fact]
        public async Task Pedido_antigo_sem_codigo_gravado_cai_no_codigo_atual_do_produto()
        {
            // Itens criados antes do campo existir têm CodigoBarras nulo. Sem o
            // fallback para o cadastro, todo pedido antigo ficaria impossível de
            // conferir por bip depois desta mudança.
            _ctx.Seed(Fabrica.Produto(100, nome: "Castanha", codigoErp: "CAS001"));

            var pedido = new Pedido
            {
                EmpresaId = 1,
                ClienteId = 10,
                Status = "EmConferencia",
                TipoEntrega = "Entrega",
                Itens =
                {
                    new ItemPedido
                    {
                        ProdutoId = 100,
                        Quantidade = 1,
                        PrecoUnitario = 10m,
                        PesoUnitario = 0.5m,
                        CodigoBarras = null,
                        Status = "Pendente"
                    }
                }
            };
            _ctx.Db.Pedidos.Add(pedido);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            var resultado = await _controller.ConferirPorCodigo(
                pedido.Id, new ConferirPorCodigoDto { Codigo = "CAS001" });

            Assert.IsType<OkObjectResult>(resultado);
        }

        [Fact]
        public async Task Snapshot_do_codigo_vence_sobre_o_cadigo_atual_do_produto()
        {
            // O operador bipa o que está impresso na caixa, que é o código do
            // momento do pedido. Se o cadastro mudou depois, o pedido antigo
            // precisa continuar resolvendo o que foi pedido.
            _ctx.Seed(Fabrica.Produto(100, nome: "Castanha", codigoErp: "NOVO999"));

            var pedidoId = await PedidoComItens((100, "VELHO111", Conferido: false));

            var peloAntigo = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "VELHO111" });
            Assert.IsType<OkObjectResult>(peloAntigo);

            // E o código novo do cadastro não pertence a este pedido.
            var peloNovo = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "NOVO999" });
            var erro = Assert.IsType<BadRequestObjectResult>(peloNovo);
            Assert.Equal("foraDoPedido", erro.Value!.GetType().GetProperty("situacao")!.GetValue(erro.Value));
        }

        // ---------- conferência manual ----------

        [Fact]
        public async Task Conferir_item_manual_alterna_o_estado()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));
            var itemId = await PrimeiroItemAsync(pedidoId);

            var primeiro = await _controller.ConferirItem(pedidoId, itemId);
            Assert.IsType<OkObjectResult>(primeiro);
            Assert.True((await ItemAsync(itemId)).Conferido);

            // Desmarcar também funciona: conferir errado tem que ter volta.
            await _controller.ConferirItem(pedidoId, itemId);
            var item = await ItemAsync(itemId);
            Assert.False(item.Conferido);
            Assert.Null(item.ConferidoPorUsuarioId);
        }

        [Fact]
        public async Task Conferir_item_de_outro_pedido_retorna_404()
        {
            var pedidoA = await PedidoComItens((100, "CAS001", Conferido: false));
            var pedidoB = await PedidoComItens((101, "CHI001", Conferido: false));

            var itemDoB = await _ctx.Db.ItensPedido.AsNoTracking()
                .FirstAsync(i => i.PedidoId == pedidoB);

            // O item existe, mas não pertence a este pedido. Sem o filtro pelo
            // pedido, o conferenceador marcaria o item de outro pedido conferido.
            var resultado = await _controller.ConferirItem(pedidoA, itemDoB.Id);

            Assert.IsType<NotFoundResult>(resultado);
            Assert.False((await ItemAsync(itemDoB.Id)).Conferido);
        }

        // ---------- concorrência ----------

        [Fact]
        public async Task Duas_pessoas_concluindo_o_mesmo_pedido_derruba_com_409()
        {
            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: true));

            // A tela do conferente já tinha o pedido carregado — é essa leitura
            // antiga que torna a corrida observável. Sem o token, o WHERE do
            // UPDATE traria o Status original ("EmConferencia"), a gravação
            // sobrescreveria a do colega em silêncio e os dois sairiam da tela
            // achando que concluíram.
            _ctx.Db.ChangeTracker.Clear();
            await _ctx.Db.Pedidos.Include(p => p.Itens).FirstAsync(p => p.Id == pedidoId);

            using (var outro = new ContextoTeste(_ctx.NomeBase))
            {
                var pedido = await outro.Db.Pedidos.FirstAsync(p => p.Id == pedidoId);
                pedido.Status = "ProntoEntrega";
                await outro.Db.SaveChangesAsync();
            }

            var resultado = await _controller.ConcluirConferencia(pedidoId);

            Assert.IsType<ConflictObjectResult>(resultado);
        }

        private Task<int> PrimeiroItemAsync(int pedidoId)
            => _ctx.Db.ItensPedido.AsNoTracking()
                .Where(i => i.PedidoId == pedidoId)
                .OrderBy(i => i.Id)
                .Select(i => i.Id)
                .FirstAsync();

        /// <summary>
        /// Ajusta o pedido por fora, como se outra tela tivesse mexido nele.
        /// <c>ExecuteUpdate</c> não existe no provedor em memória, então a
        /// alteração passa pela carga e gravação comuns.
        /// </summary>
        private async Task AlterarAsync(int pedidoId, Action<Pedido> mudar)
        {
            var pedido = await _ctx.Db.Pedidos.FirstAsync(p => p.Id == pedidoId);
            mudar(pedido);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();
        }

        // ---------- o item não pode sumir quando o produto some ----------

        [Fact]
        public async Task Item_continua_visivel_quando_o_produto_foi_apagado()
        {
            // Este é o teste mais importante da página depois do da regra
            // central. Com Include(...).ThenInclude(Produto), um item cujo
            // produto não existe era descartado da coleção inteira. Numa
            // conferência isso significava pedido com zero itens na tela, zero
            // pendentes no servidor, e "conferido" liberado sem ninguém ver um
            // produto — o defeito exato que a etapa existe para impedir,
            // reintroduzido por um detalhe de Include.
            _ctx.Seed(Fabrica.Produto(100, nome: "Castanha", codigoErp: "CAS001"));

            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));

            var produto = await _ctx.Db.Produtos.FirstAsync(p => p.Id == 100);
            _ctx.Db.Produtos.Remove(produto);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            // A lista da esteira precisa mostrar o item.
            var resposta = await _controller.GetPedidosEmConferencia();
            var naEsteira = Assert.IsType<OkObjectResult>(resposta).Value as List<Pedido>;
            Assert.NotNull(naEsteira);
            var pedido = Assert.Single(naEsteira);
            Assert.Single(pedido.Itens);

            // E a conclusão precisa recusar, porque o item segue não conferido.
            var resultado = await _controller.ConcluirConferencia(pedidoId);

            var erro = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Equal("itensPendentes", erro.Value!.GetType().GetProperty("situacao")!.GetValue(erro.Value));
            Assert.Equal("EmConferencia", (await PedidoAsync(pedidoId)).Status);
        }

        [Fact]
        public async Task Bipar_codigo_de_item_com_produto_apagado_ainda_confunde()
        {
            // O código do item é snapshot, então continua valendo mesmo sem o
            // cadastro do produto. Conferir o que foi pedido não pode depender
            // de o produto ainda existir.
            _ctx.Seed(Fabrica.Produto(100, nome: "Castanha", codigoErp: "CAS001"));

            var pedidoId = await PedidoComItens((100, "CAS001", Conferido: false));

            var produto = await _ctx.Db.Produtos.FirstAsync(p => p.Id == 100);
            _ctx.Db.Produtos.Remove(produto);
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();

            var resultado = await _controller.ConferirPorCodigo(
                pedidoId, new ConferirPorCodigoDto { Codigo = "CAS001" });

            var ok = Assert.IsType<OkObjectResult>(resultado);
            Assert.Equal(true, ok.Value!.GetType().GetProperty("conferido")!.GetValue(ok.Value));
        }
    }
}
