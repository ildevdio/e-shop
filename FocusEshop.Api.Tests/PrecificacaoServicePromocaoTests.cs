using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Regras de promoção no motor de precificação: percentual, valor, preço fixo,
    /// valor mínimo, sobreposição,Legado sem regras e a escolha da "melhor" promoção.
    ///
    /// Sem frete ativo, para que o teste olhe só para o preço do item.
    /// </summary>
    public class PrecificacaoServicePromocaoTests
    {
        private static RequisicaoCotacao Pedido(int produtoId, decimal qtd = 1m) => new()
        {
            Itens = { new ItemCotacao { ProdutoId = produtoId, Quantidade = qtd } },
            TipoEntrega = "Retirada"
        };

        // ---- Percentual e valor ----

        [Fact]
        public async Task Regra_Percentual_Aplica_Sobre_O_Preco_De_Tabela()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Promocao(1, regras: new[] { Fabrica.Regra("percentual", 10m) }));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(180m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(180m, cotacao.Subtotal);
            Assert.Equal(1, cotacao.Itens[0].PromocaoId);
        }

        [Fact]
        public async Task Regra_Em_Valor_Aplica_Sobre_O_Preco_De_Tabela()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Promocao(1, tipo: "valor", valor: 30m));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(170m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Percentual_Maior_Que_Cem_Clampa_E_Nunca_Fica_Negativo()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 150m));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(0m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Desconto_Em_Valor_Maior_Que_O_Preco_Clampa_Em_Zero()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 20m),
                Fabrica.Promocao(1, tipo: "valor", valor: 500m));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(0m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Preco_Promocional_Maior_Que_O_Varejo_Clampa_No_Varejo()
        {
            // Cadastro com erro: "promoção" que cobra mais que o preço de tabela.
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, produtos: new[] { (100, (decimal?)500m) }));

            var cotacao = await c.Cotar(Pedido(100));

            // Promoção nunca encarece o produto.
            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        // ---- Alcance da promoção ----

        [Fact]
        public async Task Promocao_Com_Lista_De_Produtos_So_Aplica_Neles()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Produto(101, varejo: 100m),
                Fabrica.Promocao(1, valor: 50m, tipo: "percentual", produtos: new[] { (100, (decimal?)null) }));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens =
                {
                    new ItemCotacao { ProdutoId = 100, Quantidade = 1m },
                    new ItemCotacao { ProdutoId = 101, Quantidade = 1m }
                },
                TipoEntrega = "Retirada"
            });

            Assert.Equal(50m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(100m, cotacao.Itens[1].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Sem_Lista_De_Produtos_Vale_Para_O_Pedido_Inteiro()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Produto(101, varejo: 200m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 10m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens =
                {
                    new ItemCotacao { ProdutoId = 100, Quantidade = 1m },
                    new ItemCotacao { ProdutoId = 101, Quantidade = 1m }
                },
                TipoEntrega = "Retirada"
            });

            Assert.Equal(90m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(180m, cotacao.Itens[1].PrecoUnitario);
        }

        [Fact]
        public async Task Preco_Fixo_Por_Produto_Tem_Precedencia_Sobre_A_Regra_Geral()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m, produtos: new[] { (100, (decimal?)70m) }));

            var cotacao = await c.Cotar(Pedido(100));

            // 50% daria 50; o que vale é o preço fixo cadastrado.
            Assert.Equal(70m, cotacao.Itens[0].PrecoUnitario);
        }

        // ---- Escolha da promoção vencedora ----

        [Fact]
        public async Task Vence_A_Promocao_Que_Deixa_O_Produto_Mais_Barato()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // A primeira da lista (Id menor) é a fraca: 10%.
                Fabrica.Promocao(1, tipo: "percentual", valor: 10m),
                Fabrica.Promocao(2, tipo: "percentual", valor: 60m));

            var cotacao = await c.Cotar(Pedido(100));

            // Antes isso dependia da ordem de chegada: a vitrine pegava a primeira
            // promoção que casava, não a melhor.
            Assert.Equal(40m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(2, cotacao.Itens[0].PromocaoId);
        }

        [Fact]
        public async Task Empate_De_Promocao_Resolve_Pela_De_Menor_Id()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(7, titulo: "A", tipo: "percentual", valor: 30m),
                Fabrica.Promocao(3, titulo: "B", tipo: "valor", valor: 70m));

            var cotacao = await c.Cotar(Pedido(100));

            // Mesmo resultado em dinheiro; o desempate precisa ser estável.
            Assert.Equal(30m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(3, cotacao.Itens[0].PromocaoId);
        }

        [Fact]
        public async Task Duas_Cotacoes_Do_Mesmo_Pedido_Dao_O_Mesmo_Desconto()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 30m),
                Fabrica.Promocao(2, tipo: "valor", valor: 70m));

            var primeira = await c.Cotar(Pedido(100));
            var segunda = await c.Cotar(Pedido(100));

            Assert.Equal(primeira.Itens[0].PrecoUnitario, segunda.Itens[0].PrecoUnitario);
            Assert.Equal(primeira.Itens[0].PromocaoId, segunda.Itens[0].PromocaoId);
        }

        // ---- Vigência ----

        [Fact]
        public async Task Promocao_Inativa_Nao_Aplica()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m, ativa: false));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Que_Nunca_Iniciou_Nao_Aplica()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m,
                    dataInicio: DateTime.UtcNow.AddDays(2)));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Que_Ja_Expirou_Nao_Aplica()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m,
                    dataFim: DateTime.UtcNow.AddDays(-1)));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Vigente_Agora_Aplica()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m,
                    dataInicio: DateTime.UtcNow.AddDays(-1),
                    dataFim: DateTime.UtcNow.AddDays(1)));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(50m, cotacao.Itens[0].PrecoUnitario);
        }

        // ---- Regras avançadas ----

        [Fact]
        public async Task Valor_Minimo_Bloqueia_A_Promocao_Abaixo_Do_Piso()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 40m),
                Fabrica.Promocao(1, regras: new[]
                {
                    Fabrica.Regra("percentual", 50m),
                    Fabrica.Regra("valor_minimo", 100m)
                }));

            var cotacao = await c.Cotar(Pedido(100));

            // 40 < 100: promoção não vale.
            Assert.Equal(40m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Valor_Minimo_Liberar_A_Promocao_No_Piso_Exato()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, regras: new[]
                {
                    Fabrica.Regra("percentual", 50m),
                    Fabrica.Regra("valor_minimo", 100m)
                }));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(50m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Com_So_Valor_Minimo_Nao_Desconta_Nada()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // Regras gravadas são a fonte da verdade: uma lista só com a
                // condicional significa "sem desconto acima do piso", mesmo que
                // os campos legados Tipo/Valor ainda digam 50%.
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m,
                    regras: new[] { Fabrica.Regra("valor_minimo", 100m) }));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Operador_Sobreposicao_Define_O_Preco_Final()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, regras: new[]
                {
                    Fabrica.Regra("percentual", 20m),
                    Fabrica.Regra("valor", 72m, operador: "sobreposicao")
                }));

            var cotacao = await c.Cotar(Pedido(100));

            // A última regra manda: o preço final é 72, não 100 − 20% − ... 
            Assert.Equal(72m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Operador_Sobreposicao_Em_Percentual_Ignora_O_Acumulo()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, regras: new[]
                {
                    Fabrica.Regra("percentual", 10m),
                    Fabrica.Regra("percentual", 50m, operador: "sobreposicao")
                }));

            var cotacao = await c.Cotar(Pedido(100));

            // 50% de 100, e não 50% do que já tinha baixado.
            Assert.Equal(50m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Regra_De_Frete_Gratis_Nao_Mexe_No_Preco_Do_Item()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, aplicacao: "frete", regras: new[] { Fabrica.Regra("frete_gratis", 0m) }));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.Equal(10m, cotacao.ValorFreteBruto);
            Assert.Equal(100m, cotacao.ValorFinal);
        }

        [Fact]
        public async Task Promocao_De_Frete_Anuncia_Qual_Promocao_Deu_Zero_No_Frete()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(4, titulo: "Frete grátis acima de R$ 100",
                    aplicacao: "frete", regras: new[] { Fabrica.Regra("frete_gratis", 0m) }));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            // Sem isto a vitrine mostra um "Frete R$ 0,00" sem explicar o porquê,
            // e o cliente acha que é bug de cálculo.
            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.Equal(4, cotacao.PromocaoFreteId);
            Assert.Equal("Frete grátis acima de R$ 100", cotacao.PromocaoFreteTitulo);
        }

        [Fact]
        public async Task Sem_Promocao_De_Frete_O_Frete_Nao_Declara_Origem_De_Desconto()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // Promoção de produto não tem nada a ver com o frete: anunciá-la
                // aqui faria a loja mandar o cliente para uma regra que não explica
                // o valor da linha de frete.
                Fabrica.Promocao(1, titulo: "10% nos produtos",
                    aplicacao: "produto", tipo: "percentual", valor: 10m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Null(cotacao.PromocaoFreteId);
            Assert.Null(cotacao.PromocaoFreteTitulo);
        }

        [Fact]
        public async Task A_Origem_Anunciada_E_A_Da_Promocao_Que_Deixou_O_Frete_Mais_Barato()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // Id menor primeiro, mas dá menos desconto: quem vale é a outra.
                Fabrica.Promocao(1, titulo: "Metade do frete",
                    aplicacao: "frete", regras: new[] { Fabrica.Regra("percentual", 50m) }),
                Fabrica.Promocao(2, titulo: "Frete grátis",
                    aplicacao: "frete", regras: new[] { Fabrica.Regra("frete_gratis", 0m) }));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(0m, cotacao.ValorFrete);
            Assert.Equal(2, cotacao.PromocaoFreteId);
            Assert.Equal("Frete grátis", cotacao.PromocaoFreteTitulo);
        }

        [Fact]
        public async Task Promocao_De_Frete_Nunca_Desconta_O_Preco_Do_Item()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // Aplicação "frete", mas com regra de percentual — antes isso
                // desconta o preço do produto.
                Fabrica.Promocao(1, aplicacao: "frete", tipo: "percentual", valor: 50m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Entrega",
                Cep = CepsConhecidos.Campinas
            });

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
            Assert.Null(cotacao.Itens[0].PromocaoId);
        }

        // ---- Compatibilidade com promoções antigas ----

        [Fact]
        public async Task Promocao_Legada_Sem_Regras_Cai_No_Tipo_Valor()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                // Sem regra gravada: o motor usa os campos antigos.
                Fabrica.Promocao(1, tipo: "percentual", valor: 25m, regras: null));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(150m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Promocao_Legada_Em_Valor_Sem_Regras_Tambem_Funciona()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Promocao(1, tipo: "valor", valor: 20m, regras: null));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(180m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Regra_Valida_Substitui_O_Campo_Legado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                // Tipo/Valor dizem 50%, mas a regra gravada manda 10%.
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m,
                    regras: new[] { Fabrica.Regra("percentual", 10m) }));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(180m, cotacao.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Aplicacao_Desconhecida_Nunca_Afeta_O_Preco_Do_Item()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                // Antes das regras, o default era string vazia e o que mandava era
                // a lista de produtos; esse é o cenário que a migração poderia ter
                // deixado para trás.
                Fabrica.Promocao(1, aplicacao: "", tipo: "percentual", valor: 50m));

            var cotacao = await c.Cotar(Pedido(100));

            Assert.Equal(100m, cotacao.Itens[0].PrecoUnitario);
        }

        // ---- Preço de atacado ----

        [Fact]
        public async Task Preco_De_Atacado_Entra_A_Partir_Da_Quantidade_Minima()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 100m, atacado: 80m, minAtacado: 5m));

            var abaixo = await c.Cotar(Pedido(100, 4m));
            var noMinimo = await c.Cotar(Pedido(100, 5m));

            Assert.Equal(100m, abaixo.Itens[0].PrecoUnitario);
            Assert.Equal(80m, noMinimo.Itens[0].PrecoUnitario);
        }

        [Fact]
        public async Task Preco_De_Atacado_Tambem_Recebe_A_Promocao()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m, atacado: 80m, minAtacado: 5m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 50m));

            var cotacao = await c.Cotar(Pedido(100, 10m));

            Assert.Equal(40m, cotacao.Itens[0].PrecoUnitario);
        }
    }
}
