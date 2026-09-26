using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Frete dentro da cotação: faixa por distância, ida/ida-e-volta, acréscimo por
    /// produto e promoções de frete.
    ///
    /// A origem dos testes é São Paulo (com lat/long fixos) e o destino Campinas.
    /// </summary>
    public class PrecificacaoServiceFreteTests
    {
        private static RequisicaoCotacao Pedido(params (int Id, decimal Qtd)[] itens) => new()
        {
            Itens = itens.Select(i => new ItemCotacao { ProdutoId = i.Id, Quantidade = i.Qtd }).ToList(),
            TipoEntrega = "Entrega",
            Cep = CepsConhecidos.Campinas
        };

        [Fact]
        public async Task So_Ida_Cobra_O_Valor_Da_Faixa()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100, estoque: 100m));

            var cotacao = await c.Cotar(Pedido((100, 2m)));

            Assert.True(cotacao.Ok);
            Assert.True(cotacao.FreteAplicado);
            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Equal(10m, cotacao.ValorFreteBruto);
        }

        [Fact]
        public async Task Ida_E_Volta_Sem_Valor_Proprio_Cobra_O_Dobro_Da_Ida()
        {
            using var c = new Cenario().ComFrete(valor: 10m, valorIdaVolta: null);
            c.Com(Fabrica.Produto(100));

            var soIda = await c.Cotar(Pedido((100, 1m)));

            var idaVolta = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                TipoRota = TipoRota.IdaEVolta,
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(10m, soIda.ValorFrete);
            Assert.Equal(20m, idaVolta.ValorFrete);
            Assert.Equal(TipoRota.IdaEVolta, idaVolta.TipoRota);
        }

        [Fact]
        public async Task Ida_E_Volta_Com_Valor_Proprio_Nao_Dobra_A_Ida()
        {
            using var c = new Cenario().ComFrete(valor: 10m, valorIdaVolta: 15m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                TipoRota = TipoRota.IdaEVolta,
                Cep = CepsConhecidos.Campinas
            });

            // 15, não 20: a faixa define um preço de ida e volta, não o dobro.
            Assert.Equal(15m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Ida_E_Volta_Gratis_Registrado_Como_Zero_E_Diferente_De_Ausente()
        {
            using var c = new Cenario().ComFrete(valor: 10m, valorIdaVolta: 0m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                TipoRota = TipoRota.IdaEVolta,
                Cep = CepsConhecidos.Campinas
            });

            // Zero aqui é "cadastrado como grátis"; nulo é que dispara o dobro.
            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("ida")]
        [InlineData("IDA")]
        [InlineData("Ida e Voltas")]
        [InlineData("Volta")]
        public async Task Tipo_De_Rota_Desconhecido_Cai_Para_So_Ida(string? tipoRota)
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                TipoRota = tipoRota,
                Cep = CepsConhecidos.Campinas
            });

            // O servidor nunca deve errar a favor de si: valor não reconhecido
            // vira só-ida, que é o mais barato para o cliente.
            Assert.Equal(TipoRota.Ida, cotacao.TipoRota);
            Assert.Equal(10m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Frete_Desligado_Nao_Cobra_Ema_Explica_No_Pedido()
        {
            using var c = new Cenario().ComFrete(freteAtivo: false);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(Pedido((100, 1m)));

            Assert.True(cotacao.Ok);
            Assert.False(cotacao.FreteAplicado);
            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.NotNull(cotacao.MensagemFrete);
        }

        [Fact]
        public async Task Retirada_No_Local_Nunca_Cobra_Frete()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.False(cotacao.FreteAplicado);
        }

        [Fact]
        public async Task Fora_Da_Area_De_Entrega_Bloqueia_O_Pedido()
        {
            // Faixa de 1 km: Campinas está a ~100 km de São Paulo. Não há canal
            // que feche a venda assim — a política é "bloquear sempre".
            // Ver PrecificacaoServiceBloqueioFreteTests.
            using var c = new Cenario().ComFrete(ateKm: 1m, valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(Pedido((100, 2m)));

            Assert.False(cotacao.Ok);
            Assert.True(cotacao.FreteBloqueado);
            Assert.False(cotacao.FreteAplicado);
            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.Contains(cotacao.Erros, e => e.Contains("fora da área"));
        }

        [Fact]
        public async Task Acrescimo_Por_Produto_Soma_Ao_Frete_Da_Faixa()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m, valorFrete: 2m),
                Fabrica.Produto(101, varejo: 50m, valorFrete: 0.5m));

            var cotacao = await c.Cotar(Pedido((100, 3m), (101, 2m)));

            // 10 da faixa + (2 × 3) + (0,5 × 2) = 17.
            Assert.Equal(17m, cotacao.ValorFrete);
            Assert.Equal(17m, cotacao.ValorFreteBruto);
            Assert.Equal(6m, cotacao.Itens[0].ValorFreteProduto);
        }

        [Fact]
        public async Task Frete_Fora_Da_Area_Desconsidera_O_Acrecimo_Por_Produto()
        {
            using var c = new Cenario().ComFrete(ateKm: 1m, valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m, valorFrete: 2m));

            var cotacao = await c.Cotar(Pedido((100, 3m)));

            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Cep_De_Destino_Inexistente_Bloqueia_A_Cotacao()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.CepSemResposta
            });

            Assert.False(cotacao.Ok);
            Assert.True(cotacao.FreteBloqueado);
            Assert.False(cotacao.FreteAplicado);
            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Cep_De_Destino_Incompleto_Bloqueia_A_Cotacao()
        {
            // "1234" tem 4 dígitos, e CEP nenhum. Destino sem CEP é destino
            // desconhecido: tratar como "sem CEP" devolveria frete zerado.
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = "1234"
            });

            Assert.False(cotacao.Ok);
            Assert.True(cotacao.FreteBloqueado);
            Assert.False(cotacao.FreteAplicado);
        }

        [Fact]
        public async Task Frete_Aparece_Uma_Vez_No_Valor_Final()
        {
            // Regressão: a vitrine mandava valorTotal já com o frete somado E
            // acrescimo = frete, e o servidor somava os dois — o cliente pagava 2×.
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(Pedido((100, 2m)));

            // 100 de itens + 10 de frete = 110. Nem 100, nem 120.
            Assert.Equal(100m, cotacao.Subtotal);
            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Equal(110m, cotacao.ValorFinal);
        }

        [Fact]
        public async Task Cotacao_Zerada_Em_Pedido_Sem_Frete_Tem_Valor_Final_Zero()
        {
            using var c = new Cenario().ComFrete(freteAtivo: false);
            c.Com(Fabrica.Produto(100, varejo: 0m));

            var cotacao = await c.Cotar(Pedido((100, 1m)));

            Assert.Equal(0m, cotacao.ValorFinal);
        }
    }
}
