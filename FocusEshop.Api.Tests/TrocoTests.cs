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
    /// Troco de pedidos pagos em dinheiro.
    ///
    /// O que estes testes travam, além da conta: <b>onde</b> cada valor é
    /// gravado e <b>quem</b> pode gravá-lo. Existem dois momentos distintos que
    /// usam o mesmo campo, e confundi-los é o erro que faria o caixa fechar
    /// errado:
    ///
    /// <list type="bullet">
    /// <item><b>Declaração</b> — o cliente diz no site que vai pagar com troco.
    /// Grava o valor, mas não carimba o recebimento: ninguém na empresa viu
    /// dinheiro nenhum.</item>
    /// <item><b>Fato</b> — o balcão ou o motorista recebeu. Carimba hora e
    /// usuário, e só isso conta na conciliação.</item>
    /// </list>
    ///
    /// Um teste porrecorrente seria gravitar em volta do "50 vira 13"; o que
    /// segura a regra é o conjunto: valor abaixo do total recusado antes de
    /// qualquer gravação, edição que aumenta o total recusada, pagamento que
    /// deixa de ser dinheiro recusado, e arredondamento conferindo o número
    /// gravado com o número validado.
    /// </summary>
    public class TrocoTests : IDisposable
    {
        private const int UsuarioBalcao = 7;

        /// <summary>Total usado em boa parte dos testes: produto sem unidade KG
        /// (sem taxa de embalagem) e frete desligado.</summary>
        private const decimal Total = 26.99m;

        private readonly ContextoTeste _ctx = new();
        private readonly PedidosController _controller;

        public TrocoTests()
        {
            var cep = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            var frete = new FreteService(new FakeHttpClientFactory(cep), _ctx.Db);
            _controller = new PedidosController(
                _ctx.Db, _ctx.Emails, new PrecificacaoService(_ctx.Db, frete), frete);

            // Frete desligado e explícito: o teste do troco não pode depender de
            // distância, faixa nem geocodificação para chegar num total que ele
            // consegue conferir de cabeça.
            var config = _ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = false;
            _ctx.Db.SaveChanges();

            Autenticar(UsuarioBalcao);
        }

        private void Autenticar(int usuarioId) => Autenticar(_controller, usuarioId);

        private static void Autenticar(PedidosController controller, int usuarioId)
        {
            var identidade = new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, usuarioId.ToString()),
                new Claim(ClaimTypes.Name, "Operador"),
                new Claim(ClaimTypes.Role, "Admin"),
                new Claim("EmpresaId", "1")
            }, "Teste");

            controller.ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(identidade) }
            };
        }

        private Cliente Cliente(int id = 10, string cpf = Fabrica.CpfTeste)
        {
            var cliente = new Cliente
            {
                Id = id,
                RazaoSocialNome = "Padaria Teste",
                CpfCnpj = cpf,
                TipoPessoa = "PJ",
                Cep = CepsConhecidos.Campinas
            };
            _ctx.Seed(cliente);
            return cliente;
        }

        private Produto Produto(int id, decimal preco = Total)
            => new()
            {
                Id = id,
                Nome = "Produto",
                PrecoVarejo = preco,
                Estoque = 100m,
                Ativo = true,
                PesoUnidade = 0.5m
            };

        private static CriarItemPedidoDto Item(int produtoId, decimal quantidade = 1m)
            => new() { ProdutoId = produtoId, Quantidade = quantidade };

        private CriarPedidoDto Dto(
            int clienteId,
            string? pagamento = PagamentoTroco.FormaDinheiro,
            decimal? valorRecebido = null,
            decimal acrescimo = 0m)
            => new()
            {
                ClienteId = clienteId,
                TipoEntrega = "Entrega",
                Pagamento = pagamento,
                ValorRecebido = valorRecebido,
                Acrescimo = acrescimo,
                Itens = new List<CriarItemPedidoDto> { Item(100) }
            };

        private SolicitacaoCatalogoDto Solicitacao(
            string cpf = Fabrica.CpfTeste,
            string pagamento = PagamentoTroco.FormaDinheiro,
            decimal? valorRecebido = null)
            => new()
            {
                SolicitanteNome = "Fulano de Tal",
                SolicitanteTelefone = "1932223344",
                CpfCnpj = cpf,
                Cep = CepsConhecidos.Campinas,
                Logradouro = "Rua das Flores",
                Numero = "120",
                Bairro = "Centro",
                Cidade = "Campinas",
                Estado = "SP",
                TipoEntrega = "Entrega",
                Pagamento = pagamento,
                ValorRecebido = valorRecebido,
                Itens = new List<CriarItemPedidoDto> { Item(100) }
            };

        private async Task<Pedido> PedidoGravado(int id)
        {
            var pedido = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == id);
            return pedido;
        }

        private async Task<Pedido> CriarPedidoEmDinheiro(decimal? valorRecebido, decimal acrescimo = 0m)
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.CreatePedido(
                Dto(cliente.Id, PagamentoTroco.FormaDinheiro, valorRecebido, acrescimo));

            var criado = Assert.IsType<CreatedAtActionResult>(resultado);
            var referencia = Assert.IsType<Pedido>(criado.Value);
            return await PedidoGravado(referencia.Id);
        }

        // ---- A conta ----

        [Fact]
        public void Sem_valor_informado_o_troco_e_zero_e_nao_ha_erro()
        {
            var resultado = PagamentoTroco.Calcular(null, PagamentoTroco.FormaDinheiro, Total);

            Assert.True(resultado.Valido);
            Assert.Null(resultado.Erro);
            Assert.Null(resultado.ValorRecebido);
            Assert.Equal(0m, resultado.Troco);
        }

        [Fact]
        public void Valor_igual_ao_total_da_troco_zero()
        {
            var resultado = PagamentoTroco.Calcular(Total, PagamentoTroco.FormaDinheiro, Total);

            Assert.True(resultado.Valido);
            Assert.Equal(Total, resultado.ValorRecebido);
            Assert.Equal(0m, resultado.Troco);
        }

        [Fact]
        public void O_exemplo_da_regra_cinco_dez_para_vinte_e_seis_e_noventa_e_nove_da_troco_de_vinte_e_tres_e_zero_e_um()
        {
            // O exemplo do enunciado: total 26,99, entrega 50,00, troco 23,01.
            // A aritmética foi conferida à mão de propósito - 23,02 e 22,99
            // são os dois erros que aparecem quando alguém escreve o número sem
            // fazer a conta, e um teste aceitaria qualquer um dos três.
            var resultado = PagamentoTroco.Calcular(50m, PagamentoTroco.FormaDinheiro, Total);

            Assert.True(resultado.Valido);
            Assert.Equal(23.01m, resultado.Troco);
        }

        [Fact]
        public void Trinta_e_sete_de_cinquenta_para_trinta_e_sete_da_troco_de_treze()
        {
            var resultado = PagamentoTroco.Calcular(50m, PagamentoTroco.FormaDinheiro, 37m);

            Assert.Equal(13m, resultado.Troco);
        }

        [Theory]
        [InlineData(0.01, 26.98)]
        [InlineData(0.02, 26.97)]
        public void Valor_abaixo_do_total_e_recusado_com_a_diferenca(decimal recebido, decimal falta)
        {
            var resultado = PagamentoTroco.Calcular(recebido, PagamentoTroco.FormaDinheiro, Total);

            Assert.False(resultado.Valido);
            Assert.Null(resultado.ValorRecebido);
            // Vírgula decimal, e não ponto: a mensagem é lida no balcão, em
            // português, e "R$ 0,03" é o mesmo formato que o resto da API já
            // devolve (os cupons saem com {valor:F2} no pt-BR do servidor).
            // Este teste antes fixava o ponto, porque foi escrito em cima da
            // implementação - e a implementação estava errada.
            Assert.Contains($"Faltam R$ {falta.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',')}", resultado.Erro);
        }

        [Theory]
        [InlineData(10, "R$ 10,00")]
        [InlineData(20.01, "R$ 20,01")]
        public void Mensagem_de_recusa_formata_o_valor_com_virgula_decimal(decimal recebido, string esperado)
        {
            var resultado = PagamentoTroco.Calcular(recebido, PagamentoTroco.FormaDinheiro, Total);

            Assert.False(resultado.Valido);
            Assert.Contains(esperado, resultado.Erro);
            // Trava contra a volta do ponto: a cultura-invariant é o que garante
            // a mesma saída em qualquer máquina, mas quem lê o número é gente.
            Assert.DoesNotContain("R$ " + esperado.Substring(3).Replace(',', '.'), resultado.Erro);
        }

        [Fact]
        public void Valor_negativo_e_recusado()
        {
            var resultado = PagamentoTroco.Calcular(-10m, PagamentoTroco.FormaDinheiro, Total);

            Assert.False(resultado.Valido);
            Assert.Equal("O valor entregue não pode ser negativo.", resultado.Erro);
        }

        [Fact]
        public void Negativo_pequeno_e_recusado_pelo_sinal_e_nao_pelo_total()
        {
            // "-0,001" arredondado viraria "0,00" e cairia na mensagem de valor
            // baixo demais, que descreve um problema que o operador não tem: ele
            // digitou um sinal a mais. O teste existe porque a ordem das
            // checagens é o que decide a mensagem.
            var resultado = PagamentoTroco.Calcular(-0.001m, PagamentoTroco.FormaDinheiro, Total);

            Assert.False(resultado.Valido);
            Assert.Equal("O valor entregue não pode ser negativo.", resultado.Erro);
        }

        [Theory]
        [InlineData("PIX")]
        [InlineData("Boleto")]
        [InlineData("Cartão de Crédito")]
        [InlineData(null)]
        public void Pagamento_que_nao_e_dinheiro_e_recusado(string? pagamento)
        {
            var resultado = PagamentoTroco.Calcular(50m, pagamento, Total);

            Assert.False(resultado.Valido);
            Assert.Contains("só existe para pagamento em dinheiro", resultado.Erro);
        }

        [Fact]
        public void Dinheiro_com_caixa_diferente_e_aceito()
        {
            // A tela grava exatamente o texto do <option>. Se alguém escrever
            // "dinheiro" num valor maiúsculo herdado de outra tela, recusar seria
            // um defeito, não rigor.
            var resultado = PagamentoTroco.Calcular(50m, "dinheiro", Total);

            Assert.True(resultado.Valido);
            Assert.Equal(23.01m, resultado.Troco);
        }

        [Theory]
        [InlineData(50.005, 50.01, 23.02)]
        [InlineData(50.004, 50.00, 23.01)]
        [InlineData(26.995, 27.00, 0.01)]
        public void Valor_com_mais_de_casas_e_arredondado_para_centavos(decimal informado, decimal gravado, decimal troco)
        {
            // A coluna é numeric sem precisão: quem arredonda é o código. Sem
            // isto o troco guardado teria casas que nenhuma nota tem, e a
            // conciliação fecharia com um centavo que ninguém entregou.
            var resultado = PagamentoTroco.Calcular(informado, PagamentoTroco.FormaDinheiro, Total);

            Assert.True(resultado.Valido);
            Assert.Equal(gravado, resultado.ValorRecebido);
            Assert.Equal(troco, resultado.Troco);
        }

        [Fact]
        public void O_troco_nunca_sai_negativo_e_o_total_exato_passa()
        {
            // Duas afirmações, e a segunda é a que impede a primeira de virar
            // vácuo: um troco negativo é o sintoma de um total que subiu depois
            // do dinheiro recebido, e o valor zero é o caso legítimo de quem
            // paga o exato.
            foreach (var recebido in new[] { -10m, 0m, 0.01m, 26.98m, Total, Total + 0.01m, 1000m })
            {
                var resultado = PagamentoTroco.Calcular(recebido, PagamentoTroco.FormaDinheiro, Total);

                // Só vale para o que foi aceito: recusado não tem troco nenhum.
                if (resultado.Valido)
                {
                    Assert.True(resultado.Troco >= 0m, $"Troco negativo em {recebido}: {resultado.Troco}");
                    Assert.True(recebido >= Total, $"Aceitou {recebido}, que é menor que o total {Total}.");
                }
            }

            // A contraprovada: no total exato e acima, tem de passar, senão a
            // regra acima ficaria satisfeita por recusar tudo.
            Assert.True(PagamentoTroco.Calcular(Total, PagamentoTroco.FormaDinheiro, Total).Valido);
            Assert.True(PagamentoTroco.Calcular(1000m, PagamentoTroco.FormaDinheiro, Total).Valido);
        }

        // ---- Criacao no balcao ----

        [Fact]
        public async Task Criar_em_dinheiro_grava_valor_troco_hora_e_usuario()
        {
            var pedido = await CriarPedidoEmDinheiro(50m);

            Assert.Equal(Total, pedido.ValorFinal);
            Assert.Equal(50m, pedido.ValorRecebido);
            Assert.Equal(23.01m, pedido.Troco);
            Assert.NotNull(pedido.PagamentoRecebidoEm);
            Assert.Equal(UsuarioBalcao, pedido.PagamentoRecebidoPorUsuarioId);
        }

        [Fact]
        public async Task Criar_sem_valor_nao_grava_troco_nem_carimbo()
        {
            var pedido = await CriarPedidoEmDinheiro(null);

            Assert.Equal(Total, pedido.ValorFinal);
            Assert.Null(pedido.ValorRecebido);
            Assert.Equal(0m, pedido.Troco);
            Assert.Null(pedido.PagamentoRecebidoEm);
            Assert.Null(pedido.PagamentoRecebidoPorUsuarioId);
        }

        [Fact]
        public async Task Criar_com_valor_menor_que_o_total_e_recusado_sem_gravar_nada()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.CreatePedido(Dto(cliente.Id, PagamentoTroco.FormaDinheiro, 10m));

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("Faltam", (string?)Leitor.Campo(resultado, "message"));
            Assert.Empty(_ctx.Db.Pedidos);
        }

        [Fact]
        public async Task Criar_com_valor_em_pedido_pago_no_cartao_e_recusado()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.CreatePedido(Dto(cliente.Id, "Cartão de Crédito", 50m));

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("dinheiro", (string?)Leitor.Campo(resultado, "message"));
            Assert.Empty(_ctx.Db.Pedidos);
        }

        [Fact]
        public async Task Valor_recusado_nao_deixa_pedido_gravado()
        {
            // A criação abre transação e baixa o estoque antes de montar o
            // pedido, então a recusa do troco precisa desfazer a baixa.
            //
            // O que este teste prova é a metade que o provedor em memória
            // consegue: nenhum pedido foi gravado. A devolução do estoque em si
            // não é verificável aqui, porque o InMemory não implementa
            // transação e o Rollback é um no-op — o `ContextoTeste` silencia o
            // aviso disso de propósito. Um teste que exigisse o estoque de volta
            // reprovaria para sempre neste provedor, e é esse o tipo de teste que
            // ensina a pessoa a ignorar vermelho. O rollback só se prova contra
            // um banco relacional de verdade.
            var cliente = Cliente();
            _ctx.Seed(Produto(100, preco: Total));

            var resultado = await _controller.CreatePedido(Dto(cliente.Id, PagamentoTroco.FormaDinheiro, 10m));

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_ctx.Db.Pedidos);
            Assert.Empty(_ctx.Db.ItensPedido);
        }

        [Fact]
        public async Task Valor_arredondado_e_gravado_com_o_numero_validado()
        {
            var pedido = await CriarPedidoEmDinheiro(50.005m);

            Assert.Equal(50.01m, pedido.ValorRecebido);
            Assert.Equal(23.02m, pedido.Troco);
        }

        // ---- Vitrine, rota anonima ----

        [Fact]
        public async Task Catalogo_anonimo_grava_o_troco_mas_nao_carimba_o_recebimento()
        {
            // O mesmo campo com dois sentidos: aqui o cliente promete, e não há
            // dinheiro na mão de ninguém. Carimbar aqui faria a conciliação do
            // caixa somar uma promessa como se fosse recebimento.
            var cliente = Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.SolicitacaoCatalogo(Solicitacao(valorRecebido: 50m));

            var criado = Assert.IsType<CreatedAtActionResult>(resultado);
            var referencia = Assert.IsType<Pedido>(criado.Value);
            var pedido = await PedidoGravado(referencia.Id);

            Assert.Equal(50m, pedido.ValorRecebido);
            Assert.Equal(23.01m, pedido.Troco);
            Assert.Null(pedido.PagamentoRecebidoEm);
            Assert.Null(pedido.PagamentoRecebidoPorUsuarioId);
        }

        [Fact]
        public async Task Catalogo_anonimo_recusa_valor_menor_que_o_total()
        {
            Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.SolicitacaoCatalogo(Solicitacao(valorRecebido: 10m));

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_ctx.Db.Pedidos);
        }

        // ---- Cotacao: a previa do troco ----

        [Fact]
        public async Task Cotacao_devolve_o_troco_calculado_pelo_servidor()
        {
            Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.Cotacao(new CotacaoDto
            {
                ClienteId = 10,
                TipoEntrega = "Entrega",
                Pagamento = PagamentoTroco.FormaDinheiro,
                ValorRecebido = 50m,
                Itens = new List<ItemCotacaoDto> { new() { ProdutoId = 100, Quantidade = 1m } }
            });

            var cotacao = Assert.IsType<OkObjectResult>(resultado);
            var lido = Assert.IsType<Cotacao>(cotacao.Value);

            Assert.Equal(Total, lido.ValorFinal);
            Assert.Equal(23.01m, lido.Troco);
            Assert.Null(lido.TrocoErro);
        }

        [Fact]
        public async Task Cotacao_com_valor_invalido_continua_valida_e_explica_o_troco()
        {
            // Não pode entrar em Erros: o cliente digitando "5" no meio de "50"
            // derrubaria o carrinho inteiro e perderia o pedido inteiro.
            Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.Cotacao(new CotacaoDto
            {
                ClienteId = 10,
                TipoEntrega = "Entrega",
                Pagamento = PagamentoTroco.FormaDinheiro,
                ValorRecebido = 5m,
                Itens = new List<ItemCotacaoDto> { new() { ProdutoId = 100, Quantidade = 1m } }
            });

            var cotacao = Assert.IsType<OkObjectResult>(resultado);
            var lido = Assert.IsType<Cotacao>(cotacao.Value);

            Assert.True(lido.Ok);
            Assert.Equal(Total, lido.ValorFinal);
            Assert.Null(lido.Troco);
            Assert.NotNull(lido.TrocoErro);
        }

        [Fact]
        public async Task Cotacao_sem_valor_nao_devolve_troco()
        {
            Cliente();
            _ctx.Seed(Produto(100));

            var resultado = await _controller.Cotacao(new CotacaoDto
            {
                ClienteId = 10,
                TipoEntrega = "Entrega",
                Pagamento = PagamentoTroco.FormaDinheiro,
                Itens = new List<ItemCotacaoDto> { new() { ProdutoId = 100, Quantidade = 1m } }
            });

            var cotacao = Assert.IsType<OkObjectResult>(resultado);
            var lido = Assert.IsType<Cotacao>(cotacao.Value);

            Assert.Null(lido.Troco);
            Assert.Null(lido.TrocoErro);
        }

        // ---- Edicao ----

        [Fact]
        public async Task Editar_informando_valor_calcula_e_carimba()
        {
            var pedido = await CriarPedidoEmDinheiro(null);
            var antes = pedido.PagamentoRecebidoEm;

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                InformarValorRecebido = true,
                ValorRecebido = 50m
            });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);

            Assert.Equal(50m, depois.ValorRecebido);
            Assert.Equal(23.01m, depois.Troco);
            Assert.NotNull(depois.PagamentoRecebidoEm);
            Assert.Equal(UsuarioBalcao, depois.PagamentoRecebidoPorUsuarioId);
            Assert.NotEqual(antes, depois.PagamentoRecebidoEm);
        }

        [Fact]
        public async Task Editar_que_aumenta_o_total_acima_do_valor_recebido_e_recusada()
        {
            // Decisão do dono do negócio: recusa, em vez de zerar o valor em
            // silêncio. Zerar esconderia a divergência de quem só olha o caixa
            // no fim do mês, e o troco guardado viraria negativo.
            var pedido = await CriarPedidoEmDinheiro(50m);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                ValorTotal = 60m
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("Faltam", (string?)Leitor.Campo(resultado, "message"));

            var depois = await PedidoGravado(pedido.Id);
            Assert.Equal(Total, depois.ValorFinal);
            Assert.Equal(23.01m, depois.Troco);
        }

        [Fact]
        public async Task Editar_que_baixa_o_total_aumenta_o_troco()
        {
            var pedido = await CriarPedidoEmDinheiro(50m);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                Desconto = 10m
            });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);

            Assert.Equal(16.99m, depois.ValorFinal);
            Assert.Equal(33.01m, depois.Troco);
        }

        [Fact]
        public async Task Editar_trocando_para_cartao_com_valor_registrado_e_recusada()
        {
            var pedido = await CriarPedidoEmDinheiro(50m);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                Pagamento = "Cartão de Crédito"
            });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("dinheiro", (string?)Leitor.Campo(resultado, "message"));

            var depois = await PedidoGravado(pedido.Id);
            Assert.Equal(PagamentoTroco.FormaDinheiro, depois.Pagamento);
        }

        [Fact]
        public async Task Editar_pedido_pago_no_cartao_sem_valor_registrado_passa()
        {
            // O caminho comum: a edição não mexe no valor, e um pedido sem
            // valor declarado tem de continuar editável mesmo fora do dinheiro.
            var pedido = await CriarPedidoEmDinheiro(null);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                Pagamento = "Cartão de Crédito",
                Observacao = "troquei de forma"
            });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);
            Assert.Equal("Cartão de Crédito", depois.Pagamento);
        }

        [Fact]
        public async Task Limpar_o_valor_recebido_apaga_valor_troco_e_carimbo()
        {
            var pedido = await CriarPedidoEmDinheiro(50m);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                InformarValorRecebido = true,
                ValorRecebido = null
            });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);

            Assert.Null(depois.ValorRecebido);
            Assert.Equal(0m, depois.Troco);
            Assert.Null(depois.PagamentoRecebidoEm);
            Assert.Null(depois.PagamentoRecebidoPorUsuarioId);
        }

        [Fact]
        public async Task Edicao_sem_sinalizador_nao_apaga_o_valor_registrado()
        {
            // O sinalizador existe por isso: sem ele, nulo significaria "não
            // mexe" e "limpa" ao mesmo tempo, e o operador nunca conseguiria
            // apagar um valor digitado errado.
            var pedido = await CriarPedidoEmDinheiro(50m);

            var resultado = await _controller.AtualizarPedido(pedido.Id, new AtualizarPedidoDto
            {
                Observacao = "só um recado",
                ValorRecebido = null
            });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);

            Assert.Equal(50m, depois.ValorRecebido);
            Assert.Equal(23.01m, depois.Troco);
        }

        // ---- Recebimento na entrega ou no balcao ----

        [Fact]
        public async Task Receber_pagamento_grava_valor_troco_hora_e_usuario()
        {
            var pedido = await CriarPedidoEmDinheiro(null);

            var resultado = await _controller.ReceberPagamento(
                pedido.Id, new ReceberPagamentoDto { ValorRecebido = 50m });

            Assert.IsType<OkObjectResult>(resultado);
            var depois = await PedidoGravado(pedido.Id);

            Assert.Equal(50m, depois.ValorRecebido);
            Assert.Equal(23.01m, depois.Troco);
            Assert.NotNull(depois.PagamentoRecebidoEm);
            Assert.Equal(UsuarioBalcao, depois.PagamentoRecebidoPorUsuarioId);
        }

        [Fact]
        public async Task Receber_pagamento_preserva_o_valor_declarado_no_site()
        {
            // O cliente pediu troco de 50 na vitrine; o motorista recebeu outra
            // quantia. O registro do motorista é o fato e prevalece.
            var cliente = Cliente();
            _ctx.Seed(Produto(100));
            var criado = await _controller.SolicitacaoCatalogo(Solicitacao(valorRecebido: 50m));
            var referencia = Assert.IsType<Pedido>(Assert.IsType<CreatedAtActionResult>(criado).Value);
            var declarado = await PedidoGravado(referencia.Id);

            Assert.Null(declarado.PagamentoRecebidoEm);

            await _controller.ReceberPagamento(
                declarado.Id, new ReceberPagamentoDto { ValorRecebido = 30m });

            var depois = await PedidoGravado(declarado.Id);
            Assert.Equal(30m, depois.ValorRecebido);
            Assert.Equal(3.01m, depois.Troco);
            Assert.NotNull(depois.PagamentoRecebidoEm);
        }

        [Fact]
        public async Task Receber_pagamento_recusa_valor_menor_que_o_total()
        {
            var pedido = await CriarPedidoEmDinheiro(null);

            var resultado = await _controller.ReceberPagamento(
                pedido.Id, new ReceberPagamentoDto { ValorRecebido = 10m });

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("Faltam", (string?)Leitor.Campo(resultado, "message"));

            var depois = await PedidoGravado(pedido.Id);
            Assert.Null(depois.ValorRecebido);
            Assert.Null(depois.PagamentoRecebidoEm);
        }

        [Fact]
        public async Task Receber_pagamento_recusa_pedido_pago_no_cartao()
        {
            var cliente = Cliente();
            _ctx.Seed(Produto(100));
            var resultado = await _controller.CreatePedido(Dto(cliente.Id, "Cartão de Crédito"));
            var referencia = Assert.IsType<Pedido>(Assert.IsType<CreatedAtActionResult>(resultado).Value);

            var resposta = await _controller.ReceberPagamento(
                referencia.Id, new ReceberPagamentoDto { ValorRecebido = 50m });

            Assert.IsType<BadRequestObjectResult>(resposta);
        }

        [Fact]
        public async Task Receber_pagamento_de_pedido_inexistente_responde_404()
        {
            var resultado = await _controller.ReceberPagamento(
                9999, new ReceberPagamentoDto { ValorRecebido = 50m });

            Assert.IsType<NotFoundResult>(resultado);
        }

        // ---- Trovão de empresa ----

        [Fact]
        public async Task Troco_de_um_pedido_nao_e_acessivel_de_outra_empresa()
        {
            // O filtro de multi-tenancy é global e silencioso: um bug aqui
            // devolveria o troco do pedido de outra empresa em vez de 404, e
            // ninguém notaria num teste que só tem uma empresa.
            //
            // Precisa de um contexto novo porque o `FindAsync` do
            // `ReceberPagamento` olha o change tracker antes do banco, e o
            // tracker é justamente onde o filtro global não age. Trocar só o
            // tenant no contexto atual não provaria nada: o pedido criado ali
            // continua rastreado e voltaria sem passar por consulta nenhuma. Um
            // contexto novo sobre o mesmo banco é a forma de produção, onde cada
            // requisição abre o seu.
            var cliente = Cliente();
            _ctx.Seed(Produto(100));
            var criado = await _controller.CreatePedido(
                Dto(cliente.Id, PagamentoTroco.FormaDinheiro, 50m));
            var referencia = Assert.IsType<Pedido>(Assert.IsType<CreatedAtActionResult>(criado).Value);

            using var outro = new ContextoTeste(_ctx.NomeBase);
            outro.Tenant.EmpresaId = 99;
            var cep = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            var frete = new FreteService(new FakeHttpClientFactory(cep), outro.Db);
            var controller = new PedidosController(
                outro.Db, outro.Emails, new PrecificacaoService(outro.Db, frete), frete);
            Autenticar(controller, UsuarioBalcao);

            var resultado = await controller.ReceberPagamento(
                referencia.Id, new ReceberPagamentoDto { ValorRecebido = 60m });

            Assert.IsType<NotFoundResult>(resultado);
        }

        public void Dispose() => _ctx.Dispose();
    }
}
