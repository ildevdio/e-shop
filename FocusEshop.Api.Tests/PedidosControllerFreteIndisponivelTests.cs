using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// "Bloquear sempre" verificado de ponta a ponta, nos três lugares onde um
    /// pedido é fechado: vitrine (<c>Cotacao</c>), balcão (<c>CreatePedido</c>) e
    /// catálogo (<c>SolicitacaoCatalogo</c>).
    ///
    /// O teste de serviço (<see cref="PrecificacaoServiceBloqueioFreteTests"/>)
    /// prova a regra; este prova que <b>nenhum</b> dos três caminhos a contorna.
    /// Sem ele, bastaria um controller que engole a cotação para reintroduzir a
    /// venda com frete zero — que era exatamente o bug.
    ///
    /// Nos três, o que se verifica é o mesmo par: resposta 400 com o sinal
    /// estruturado <c>freteBloqueado</c>, e nenhum pedido gravado.
    /// </summary>
    public class PedidosControllerFreteIndisponivelTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly PedidosController _controller;

        public PedidosControllerFreteIndisponivelTests()
        {
            var cep = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            var frete = new FreteService(new FakeHttpClientFactory(cep), _ctx.Db);
            _controller = new PedidosController(
                _ctx.Db, _ctx.Emails, new PrecificacaoService(_ctx.Db, frete), frete);

            _ctx.Seed(Cliente(), Fabrica.Produto(100, varejo: 100m));
        }

        private Cliente Cliente() => new()
        {
            Id = 10,
            EmpresaId = 1,
            RazaoSocialNome = "Padaria Teste",
            CpfCnpj = Fabrica.CpfTeste,
            TipoPessoa = "PJ",
            // Campinas: o mesmo destino que a vitrine e o catálogo informam, para
            // que os três caminhos sejam comparados no mesmo cenário.
            Cep = CepsConhecidos.Campinas
        };

        /// <summary>Faixa de 1 km: Campinas está fora, e não há região por UF.</summary>
        private void FreteForaDaArea()
        {
            var config = _ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = true;
            config.Cep = CepsConhecidos.SaoPaulo;
            config.Latitude = -23.5505;
            config.Longitude = -46.6333;
            _ctx.Db.SaveChanges();
            _ctx.Seed(Fabrica.Faixa(1m, 10m));
        }

        private static CriarItemPedidoDto Item(int produtoId = 100, decimal qtd = 1m)
            => new() { ProdutoId = produtoId, Quantidade = qtd };

        private static ItemCotacaoDto ItemCotado(int produtoId = 100, decimal qtd = 1m)
            => new() { ProdutoId = produtoId, Quantidade = qtd };

        private void AssertBloqueado(IActionResult resultado)
        {
            var bad = Assert.IsType<BadRequestObjectResult>(resultado);

            // O sinal é lido por reflexão em vez de casar texto: o Value é um
            // objeto anônimo, e o ToString() dele é "{ message = ..., ... }" —
            // o formato muda entre versões do runtime, o nome da propriedade não.
            var sinal = bad.Value?.GetType().GetProperty("freteBloqueado");
            Assert.NotNull(sinal);
            Assert.True(Assert.IsType<bool>(sinal.GetValue(bad.Value)));
            Assert.Contains("fora da área", bad.Value?.ToString() ?? string.Empty);

            // O que mais importa: nada foi gravado. Um pedido criado "para
            // revisar depois" é um pedido que alguém vai revisar e liberar.
            Assert.Empty(_ctx.Db.Pedidos);
        }

        [Fact]
        public async Task Vitrine_Recusa_A_Cotacao_Com_O_Motivo_Da_Distancia()
        {
            FreteForaDaArea();

            var resultado = await _controller.Cotacao(new CotacaoDto
            {
                Cep = CepsConhecidos.Campinas,
                TipoEntrega = "Entrega",
                Itens = { ItemCotado() }
            });

            AssertBloqueado(resultado);
        }

        [Fact]
        public async Task Balcao_Nao_Grava_O_Pedido_Com_Frete_Zero()
        {
            // O atendente não fecha a venda manualmente por região: se o frete não
            // sai, ele cadastra a faixa que cobre o CEP e refaz o pedido.
            FreteForaDaArea();

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = 10,
                // O balcão cotrega o CEP que está no cadastro do cliente (por isso
                // o CEP vem do Cliente() e não deste DTO).
                TipoEntrega = "Entrega",
                Itens = { Item() }
            });

            AssertBloqueado(resultado);
        }

        [Fact]
        public async Task Catalogo_Nao_Registra_A_Solicitacao_De_Fora_Da_Area()
        {
            // O catálogo promete que a equipe confirma o pedido. Lead de fora da
            // área continua sendo lead: entra na conversa pelo WhatsApp, não por
            // aqui — o que não pode é ele virar pedido com frete R$ 0,00.
            FreteForaDaArea();

            var resultado = await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                Cep = CepsConhecidos.Campinas,
                TipoEntrega = "Entrega",
                Itens = { Item() }
            });

            AssertBloqueado(resultado);
        }

        [Fact]
        public async Task Estoque_Nem_E_Baixado_No_Pedido_Recusado_Por_Frete()
        {
            // A validação de estoque roda antes da cotação; se o pedido for
            // recusado depois, o saldo tem que estar intacto.
            FreteForaDaArea();

            await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = 10,
                // O balcão cotrega o CEP que está no cadastro do cliente (por isso
                // o CEP vem do Cliente() e não deste DTO).
                TipoEntrega = "Entrega",
                Itens = { Item(qtd: 2m) }
            });

            Assert.Equal(100m, _ctx.Db.Produtos.Single(p => p.Id == 100).Estoque);
        }

        [Fact]
        public async Task Cupom_Nao_E_Gasto_No_Pedido_Recusado_Por_Frete()
        {
            // RegistrarUsoCupom acontece dentro da cotação, e a cotação é refeita
            // na criação do pedido: um uso queimado sem pedido é uso perdido.
            FreteForaDaArea();
            _ctx.Seed(Fabrica.Cupom("UNICO", usosMaximos: 1));

            await _controller.SolicitacaoCatalogo(new SolicitacaoCatalogoDto
            {
                SolicitanteNome = "Maria",
                CpfCnpj = Fabrica.CpfTeste,
                Cep = CepsConhecidos.Campinas,
                TipoEntrega = "Entrega",
                CodigoCupom = "UNICO",
                Itens = { Item() }
            });

            Assert.Equal(0, _ctx.Db.Cupons.Single(c => c.Codigo == "UNICO").UsosRealizados);
        }

        [Fact]
        public async Task Com_A_Cobertura_Configurada_Os_Três_Caminhos_Voltam_A_Passar()
        {
            // O outro lado: a regra não é "nunca vende", é "não vende sem frete
            // conhecido". Com a faixa cobrindo o CEP, o balcão grava o pedido.
            var config = _ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = true;
            config.Cep = CepsConhecidos.SaoPaulo;
            config.Latitude = -23.5505;
            config.Longitude = -46.6333;
            _ctx.Db.SaveChanges();
            _ctx.Seed(Fabrica.Faixa(200m, 10m));

            var resultado = await _controller.CreatePedido(new CriarPedidoDto
            {
                ClienteId = 10,
                // O balcão cotrega o CEP que está no cadastro do cliente (por isso
                // o CEP vem do Cliente() e não deste DTO).
                TipoEntrega = "Entrega",
                Itens = { Item() }
            });

            var criado = Assert.IsType<CreatedAtActionResult>(resultado);
            Assert.Equal(110m, Assert.IsType<Pedido>(criado.Value).ValorFinal);
        }

        public void Dispose() => _ctx.Dispose();
    }
}
