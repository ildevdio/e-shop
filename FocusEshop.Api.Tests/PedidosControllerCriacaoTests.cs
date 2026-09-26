using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Criação de pedido pelo endpoint de atendimento e pelo catálogo.
    ///
    /// Foco em três garantias: o preço vem do cadastro, o estoque nunca fica
    /// negativo e a quantidade pedida é comparada com o saldo — não apenas se o
    /// produto "tem estoque".
    /// </summary>
    public class PedidosControllerCriacaoTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly IFreteService _frete;
        private readonly IPrecificacaoService _precificacao;
        private readonly PedidosController _controller;

        public PedidosControllerCriacaoTests()
        {
            var cep = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            _frete = new FreteService(new FakeHttpClientFactory(cep));
            _precificacao = new PrecificacaoService(_ctx.Db, _frete);
            _controller = new PedidosController(_ctx.Db, _ctx.Emails, _precificacao, _frete);
        }

        private Cliente Cliente(int id = 10, string cpf = Fabrica.CpfTeste, string cep = CepsConhecidos.Campinas)
        {
            var cliente = new Cliente
            {
                Id = id,
                RazaoSocialNome = "Padaria Teste",
                CpfCnpj = cpf,
                TipoPessoa = "PJ",
                Cep = cep
            };
            _ctx.Seed(cliente);
            return cliente;
        }

        private Produto Produto(
            int id,
            decimal preco = 100m,
            decimal estoque = 100m,
            bool ativo = true,
            string nome = "Produto") => new()
        {
            Id = id,
            Nome = nome,
            PrecoVarejo = preco,
            Estoque = estoque,
            Ativo = ativo,
            PesoUnidade = 0.5m
        };

        private void AtivarFrete(decimal valor = 10m)
        {
            var config = _ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = true;
            config.Cep = CepsConhecidos.SaoPaulo;
            config.Latitude = -23.5505;
            config.Longitude = -46.6333;
            _ctx.Db.SaveChanges();
            _ctx.Seed(Fabrica.Faixa(200m, valor));
        }

        private static CriarItemPedidoDto Item(int produtoId, decimal qtd, decimal precoFalso = 0.01m)
            => new() { ProdutoId = produtoId, Quantidade = qtd, PrecoUnitario = precoFalso, PesoUnitario = 99m };

        private async Task<Pedido> PedidoCriado(IActionResult resultado)
        {
            var criado = Assert.IsType<CreatedAtActionResult>(resultado);
            var referencia = Assert.IsType<Pedido>(criado.Value);

            // Relê do "banco" para o teste olhar o que foi realmente gravado.
            // Os itens vêm numa consulta própria porque AsNoTracking não popula
            // a coleção de navegação.
            var pedido = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == referencia.Id);
            var itens = await _ctx.Db.ItensPedido.AsNoTracking().Where(i => i.PedidoId == pedido.Id).ToListAsync();

            pedido.Itens = itens;
            return pedido;
        }

        // ---- Preço vem do cadastro ----

        [Fact]
        public async Task Preco_Unitario_Adulterado_Pelo_Cliente_E_Ignorado()
        {
            // Regressão de segurança: o item mandava precoUnitario e o servidor
            // gravava. Um POST forjado comprava R$ 100 por R$ 0,01.
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 100m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m, precoFalso: 0.01m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(100m, pedido.Itens.Single().PrecoUnitario);
            Assert.Equal(200m, pedido.ValorTotal);
            Assert.Equal(200m, pedido.ValorFinal);
        }

        [Fact]
        public async Task Peso_Unitario_Adulterado_Pelo_Cliente_E_Ignorado()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 50m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 4m) } // o item manda pesoUnitario = 99
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(0.5m, pedido.Itens.Single().PesoUnitario);
            Assert.Equal(2m, pedido.PesoTotal);
        }

        [Fact]
        public async Task Valor_Total_Adulterado_Pelo_Cliente_E_Ignorado()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 80m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                ValorTotal = 1m, // o cliente "informa" que o pedido custou 1 real
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(160m, pedido.ValorTotal);
        }

        [Fact]
        public async Task Desconto_Do_Atendimento_Continua_Valendo_Porque_Exige_Login()
        {
            // Diferença deliberada em relação à vitrine: no atendimento interno quem
            // aplica desconto é o vendedor, autenticado e auditado.
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 100m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                Desconto = 30m,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(170m, pedido.ValorFinal);
            Assert.Equal(30m, pedido.Desconto);
        }

        [Fact]
        public async Task Frete_Nao_Cai_Duas_Vezes_No_Valor_Final()
        {
            // Regressão: o frontend mandava valorTotal já com frete e acrescimo = frete.
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 100m));
            AtivarFrete(valor: 12m);

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Entrega",
                Itens = { Item(100, 2m) }
            });

            var pedido = await PedidoCriado(resultado);

            // 200 de itens + 12 de frete = 212. Nem 200, nem 224.
            Assert.Equal(200m, pedido.ValorTotal);
            Assert.Equal(12m, pedido.Acrescimo);
            Assert.Equal(212m, pedido.ValorFinal);
        }

        [Fact]
        public async Task Frete_Registrado_Na_Pedido_Inclui_O_Acrecimo_Por_Produto()
        {
            var cliente = Cliente();
            var p = Produto(100, preco: 100m);
            p.ValorFrete = 3m;
            _ctx.Seed(p);
            AtivarFrete(valor: 12m);

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Entrega",
                Itens = { Item(100, 2m) }
            });

            var pedido = await PedidoCriado(resultado);

            // 12 da faixa + 3 × 2 do produto = 18.
            Assert.Equal(18m, pedido.ValorFrete);
            Assert.Equal(218m, pedido.ValorFinal);
        }

        [Fact]
        public async Task Acrescimo_Informado_Pelo_Vendedor_Tem_Preferencia_No_Atendimento()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 100m));
            AtivarFrete(valor: 12m);

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Entrega",
                Acrescimo = 25m, // frete fechado na negociação
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(25m, pedido.Acrescimo);
            Assert.Equal(125m, pedido.ValorFinal);
            // O calculado fica registrado para conferência.
            Assert.Equal(12m, pedido.ValorFrete);
        }

        [Fact]
        public async Task Desconto_Maior_Que_O_Pedido_Clampa_O_Valor_Final_Em_Zero()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 30m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                Desconto = 500m,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(0m, pedido.ValorFinal);
            Assert.Equal(30m, pedido.Desconto);
        }

        // ---- Estoque ----

        [Fact]
        public async Task Quantidade_Maior_Que_O_Saldo_E_Recusada()
        {
            // Antes a validação só olhava "Estoque <= 0": 999 unidades de um item
            // com 3 em estoque passavam e o saldo ia para menos.
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 3m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 999m) }
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_ctx.Db.Pedidos);
            Assert.Equal(3m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
        }

        [Fact]
        public async Task Quantidade_Exatamente_Igual_Ao_Saldo_E_Aceita()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 3m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 3m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(0m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
            Assert.Equal(3m, pedido.Itens.Single().Quantidade);
        }

        [Fact]
        public async Task Quantidade_Dividida_Em_Varias_Linhas_Nao_Escape_Da_Validacao()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 3m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m), Item(100, 2m) }
            });

            // 2 + 2 = 4 > 3. Duas linhas de 2 não são duas compras de 2.
            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_ctx.Db.Pedidos);
        }

        [Fact]
        public async Task Estoque_E_Baixado_Com_A_Soma_Das_Linhas()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 10m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m), Item(100, 3m) }
            });

            await PedidoCriado(resultado);

            Assert.Equal(5m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
        }

        [Fact]
        public async Task Produto_Inativo_Nao_Pode_Ser_Vendido()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 50m, ativo: false, nome: "Descontinuado"));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var bad = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("Descontinuado", bad.Value!.ToString());
        }

        [Fact]
        public async Task Produto_Sem_Estoque_Nao_Pode_Ser_Vendido()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 0m, nome: "Esgotado"));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var bad = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("sem estoque", bad.Value!.ToString());
        }

        [Fact]
        public async Task Produto_Inexistente_Nao_Pode_Ser_Vendido()
        {
            var cliente = Cliente();

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(999, 1m) }
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
        }

        [Theory]
        [InlineData(0)]
        [InlineData(-3)]
        public async Task Quantidade_Nao_Positiva_E_Recusada(decimal quantidade)
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m, estoque: 50m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, quantidade) }
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Equal(50m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
        }

        [Fact]
        public async Task Cliente_Inexistente_E_Recusado()
        {
            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = 999,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
        }

        [Fact]
        public async Task Pedido_Do_Cliente_Bloqueado_Nasce_Bloqueado_Pelo_Financeiro()
        {
            var cliente = Cliente();
            cliente.BloqueadoFinanceiro = true;
            _ctx.Db.Clientes.Update(cliente);
            _ctx.Db.SaveChanges();
            _ctx.Seed(Produto(100, preco: 10m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal("BloqueadoFinanceiro", pedido.Status);
        }

        [Fact]
        public async Task Cliente_Liberado_Nasce_Com_Status_Pendente()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: 10m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = cliente.Id,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal("Pendente", pedido.Status);
        }

        // ---- Catálogo (fluxo anônimo da loja) ----

        [Fact]
        public async Task Solicitacao_De_Catalogo_Cobra_O_Frete_Calculado()
        {
            // Mudança de comportamento: antes o catálogo mandava acrescimo: 0, então
            // o frete nunca era cobrado nesse fluxo. Agora a cotação do servidor é a
            // autoridade e o frete aparece.
            _ctx.Seed(Produto(100, preco: 100m));
            AtivarFrete(valor: 15m);

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                Cep = CepsConhecidos.Campinas,
                TipoEntrega = "Entrega",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(115m, pedido.ValorFinal);
            Assert.Equal("AguardandoConfirmacao", pedido.Status);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Aplica_Promocao_De_Produto()
        {
            _ctx.Seed(
                Produto(100, preco: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 20m));

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 2m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(160m, pedido.ValorTotal);
        }

        [Fact]
        public async Task Cupom_De_Frete_Gratis_No_Catalogo_Desconta_O_Frete_Real()
        {
            // A vitrine chamava ProcessarCupom(codigo, valorTotal, 0, ...), com
            // valorFrete fixo em 0: o frete grátis rendia desconto zero.
            _ctx.Seed(
                Produto(100, preco: 100m),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis"));
            AtivarFrete(valor: 20m);

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                Cep = CepsConhecidos.Campinas,
                TipoEntrega = "Entrega",
                CodigoCupom = "FRETEGRATIS",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            // 100 de itens + 20 de frete, com o frete abatido: 100.
            Assert.Equal(100m, pedido.ValorFinal);
            // O frete bruto fica registrado para conferência; o que se cobra é 0.
            Assert.Equal(20m, pedido.ValorFrete);
            Assert.Equal(0m, pedido.Acrescimo);
            Assert.Equal(0m, pedido.Desconto);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Consome_O_Uso_Do_Cupom_Uma_Vez()
        {
            _ctx.Seed(
                Produto(100, preco: 100m),
                Fabrica.Cupom("UNICO", tipo: "percentual", valor: 10m, usosMaximos: 1));

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                TipoEntrega = "Retirada",
                CodigoCupom = "UNICO",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(90m, pedido.ValorFinal);
            Assert.Equal(1, _ctx.Db.Cupons.Single(x => x.Codigo == "UNICO").UsosRealizados);
            Assert.NotNull(pedido.CupomId);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Exige_Nome_E_Cpf()
        {
            _ctx.Seed(Produto(100, preco: 10m));

            var semNome = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "   ",
                CpfCnpj = Fabrica.CpfTeste,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var semCpf = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = "",
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            Assert.IsType<BadRequestObjectResult>(semNome);
            Assert.IsType<BadRequestObjectResult>(semCpf);
            Assert.Empty(_ctx.Db.Pedidos);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Recusa_Quantidade_Acima_Do_Estoque()
        {
            _ctx.Seed(Produto(100, preco: 10m, estoque: 2m));

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 5m) }
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_ctx.Db.Pedidos);
            Assert.Equal(2m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Vincula_O_Pedido_Ao_Cliente_Conhecido()
        {
            Cliente(10, Fabrica.CpfTeste);
            _ctx.Seed(Produto(100, preco: 10m));

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Equal(10, pedido.ClienteId);
        }

        [Fact]
        public async Task Solicitacao_De_Catalogo_Aceita_Visitante_Nao_Cadastrado()
        {
            _ctx.Seed(Produto(100, preco: 10m));

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Visitante",
                CpfCnpj = Fabrica.CpfForaDaLista,
                TipoEntrega = "Retirada",
                Itens = { Item(100, 1m) }
            });

            var pedido = await PedidoCriado(resultado);

            Assert.Null(pedido.ClienteId);
            Assert.Equal("Visitante", pedido.SolicitanteNome);
        }

        public void Dispose() => _ctx.Dispose();
    }
}
