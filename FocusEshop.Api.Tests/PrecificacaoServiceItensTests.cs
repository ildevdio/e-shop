using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Consolidação de linhas, validação de entrada e o peso/embalagem que
    /// alimentam a etiqueta e a rota.
    /// </summary>
    public class PrecificacaoServiceItensTests
    {
        private static RequisicaoCotacao Pedido(params (int Id, decimal Qtd)[] itens) => new()
        {
            Itens = itens.Select(i => new ItemCotacao { ProdutoId = i.Id, Quantidade = i.Qtd }).ToList(),
            TipoEntrega = "Retirada"
        };

        [Fact]
        public async Task Linhas_Repetidas_Do_Mesmo_Produto_Viram_Uma_So()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m));

            var cotacao = await c.Cotar(Pedido((100, 2m), (100, 3m)));

            Assert.Single(cotacao.Itens);
            Assert.Equal(5m, cotacao.Itens[0].Quantidade);
            Assert.Equal(50m, cotacao.Subtotal);
        }

        [Fact]
        public async Task Consolidar_Linhas_E_O_Que_Impede_De_Dividir_A_Quantidade_Para_Fugir_Do_Estoque()
        {
            // 4 unidades pedidos em 4 linhas separadas somam 4, e é contra 4 que a
            // checagem de estoque acontece.
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m, estoque: 4m));

            var cotacao = await c.Cotar(Pedido((100, 1m), (100, 1m), (100, 1m), (100, 1m)));

            Assert.Equal(4m, cotacao.Itens[0].Quantidade);
        }

        [Fact]
        public async Task Item_Com_Produto_Inexistente_E_Recusado()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m));

            var cotacao = await c.Cotar(Pedido((100, 1m), (999, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("#999"));
        }

        [Fact]
        public async Task Item_Inativo_E_Recusado_Com_O_Nome_Do_Produto()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, nome: "Castanha", ativo: false));

            var cotacao = await c.Cotar(Pedido((100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("Castanha"));
        }

        [Theory]
        [InlineData(0)]
        [InlineData(-1)]
        [InlineData(-0.5)]
        public async Task Quantidade_Nao_Positiva_E_Recusada(decimal quantidade)
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m));

            var cotacao = await c.Cotar(Pedido((100, quantidade)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("Quantidade inválida"));
        }

        [Fact]
        public async Task Pedido_Sem_Itens_E_Recusado()
        {
            using var c = new Cenario();

            var cotacao = await c.Cotar(Pedido());

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("ao menos um produto"));
        }

        [Fact]
        public async Task Produto_Id_Zero_Ou_Negativo_E_Silenciosamente_Ignorado()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m));

            var cotacao = await c.Cotar(Pedido((0, 1m), (100, 1m)));

            Assert.True(cotacao.Ok);
            Assert.Single(cotacao.Itens);
            Assert.Equal(100, cotacao.Itens[0].ProdutoId);
        }

        [Fact]
        public async Task Peso_Total_Vem_Do_Cadastro_E_E_Somado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, peso: 0.5m),
                Fabrica.Produto(101, peso: 1.25m));

            var cotacao = await c.Cotar(Pedido((100, 4m), (101, 2m)));

            // 0,5 × 4 + 1,25 × 2 = 4,5
            Assert.Equal(4.5m, cotacao.PesoTotal);
            Assert.Equal(0.5m, cotacao.Itens[0].PesoUnitario);
            Assert.Equal(1.25m, cotacao.Itens[1].PesoUnitario);
        }

        [Fact]
        public async Task Quantidade_Fracionada_De_Granel_Conta_No_Peso()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, peso: 1m, unidadeVenda: "KG"));

            var cotacao = await c.Cotar(Pedido((100, 0.75m)));

            Assert.Equal(0.75m, cotacao.PesoTotal);
        }

        [Fact]
        public async Task Taxa_De_Embalagem_Cobra_Sobre_1kg_De_1_Unidade()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 50m, unidadeVenda: "KG"),
                Fabrica.Produto(101, varejo: 50m, unidadeVenda: "UN"));

            var cotacao = await c.Cotar(Pedido((100, 1m), (101, 1m)));

            // Só o produto vendido a quilo, na unidade exata.
            Assert.Equal(2m, cotacao.TaxaEmbalagem);
            Assert.Equal(2m, cotacao.Itens[0].TaxaEmbalagem);
            Assert.Equal(0m, cotacao.Itens[1].TaxaEmbalagem);
        }

        [Theory]
        [InlineData(0.5)]
        [InlineData(1.5)]
        [InlineData(2)]
        [InlineData(10)]
        public async Task Taxa_De_Embalagem_Valida_Apenas_Na_Quantidade_Um(decimal quantidade)
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 50m, unidadeVenda: "KG"));

            var cotacao = await c.Cotar(Pedido((100, quantidade)));

            Assert.Equal(0m, cotacao.TaxaEmbalagem);
        }

        [Fact]
        public async Task Taxa_De_Embalagem_Nunca_E_Cobrada_Duas_Vezes_No_Item_Repetido()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 50m, unidadeVenda: "KG"));

            // Duas linhas de 1 kg somam 2 kg: continua sem taxa de embalagem de 1 kg.
            var cotacao = await c.Cotar(Pedido((100, 1m), (100, 1m)));

            Assert.Equal(0m, cotacao.TaxaEmbalagem);
        }

        [Fact]
        public async Task Desconto_Do_Item_Registra_A_Diferenca_Entre_Tabela_E_Cobrado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 20m));

            var cotacao = await c.Cotar(Pedido((100, 3m)));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitarioBase);
            Assert.Equal(80m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(60m, cotacao.Itens[0].DescontoItem);
            Assert.Equal(240m, cotacao.Itens[0].TotalItem);
        }

        [Fact]
        public async Task Valor_Final_E_Sempre_Soma_Menos_Desconto()
        {
            using var c = new Cenario().ComFrete(valor: 15m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m, unidadeVenda: "KG"),
                Fabrica.Promocao(1, tipo: "percentual", valor: 10m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            // 90 + 2 (embalagem) + 15 (frete) = 107
            Assert.Equal(90m, cotacao.Subtotal);
            Assert.Equal(2m, cotacao.TaxaEmbalagem);
            Assert.Equal(15m, cotacao.ValorFrete);
            Assert.Equal(107m, cotacao.ValorFinal);
        }

        [Fact]
        public async Task Produto_Da_Outra_Empresa_Nao_Entra_No_Pedido()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 10m));
            c.Com(Fabrica.Produto(101, varejo: 10m, empresaId: 2));

            var cotacao = await c.Cotar(Pedido((101, 1m)));

            // Filtro global de tenant: nem chega a ser tratado como "não encontrado"
            // pela regra de negócio, simplesmente não existe para esta empresa.
            Assert.False(cotacao.Ok);
        }
    }
}
