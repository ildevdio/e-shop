using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Cupom aplicado sobre valores calculados no servidor.
    ///
    /// O caso que dá nome ao conjunto: <c>frete_gratis</c> usava receber
    /// <c>valorFrete = 0</c> da vitrine e devolvia desconto zero. Aqui o frete é o
    /// de verdade, vindo de <c>PrecificacaoService</c>.
    /// </summary>
    public class PrecificacaoServiceCupomTests
    {
        private static RequisicaoCotacao Pedido(
            string? cupom,
            params (int Id, decimal Qtd)[] itens) => new()
        {
            Itens = itens.Select(i => new ItemCotacao { ProdutoId = i.Id, Quantidade = i.Qtd }).ToList(),
            TipoEntrega = "Retirada",
            CodigoCupom = cupom
        };

        private static RequisicaoCotacao PedidoComFrete(string? cupom, params (int Id, decimal Qtd)[] itens) => new()
        {
            Itens = itens.Select(i => new ItemCotacao { ProdutoId = i.Id, Quantidade = i.Qtd }).ToList(),
            TipoEntrega = "Entrega",
            Cep = CepsConhecidos.Campinas,
            CodigoCupom = cupom
        };

        // ---- Frete grátis ----

        [Fact]
        public async Task Cupom_De_Frete_Gratis_Zera_O_Frete_Real()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis"));

            var cotacao = await c.Cotar(PedidoComFrete("FRETEGRATIS", (100, 2m)));

            Assert.True(cotacao.Ok);
            Assert.Equal(10m, cotacao.ValorFreteBruto);
            Assert.Equal(0m, cotacao.ValorFrete);
            // O abatimento mora no frete, não em Desconto. Somar nos dois faria
            // Recalcular() descontar R$ 10 duas vezes (total 80 em vez de 100).
            Assert.Equal(0m, cotacao.Desconto);
            Assert.Equal(100m, cotacao.ValorFinal);
            Assert.Contains("frete grátis", cotacao.MensagemCupom);
        }

        [Fact]
        public async Task Cupom_De_Frete_Gratis_Nao_Se_Anuncia_Como_Se_Fosse_Promocao()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis"));

            var cotacao = await c.Cotar(PedidoComFrete("FRETEGRATIS", (100, 2m)));

            // PromocaoFrete* é a vitrine explicando qual REGRA de promoção zerou o
            // frete. Cupom tem canal próprio (MensagemCupom); se ele escrevesse
            // aqui, a loja anunciaria uma promoção que não existe.
            Assert.Null(cotacao.PromocaoFreteId);
            Assert.Null(cotacao.PromocaoFreteTitulo);
            Assert.Contains("frete grátis", cotacao.MensagemCupom);
        }

        [Fact]
        public async Task Cupom_De_Frete_Gratis_Nao_Rouba_A_Explicacao_Da_Promocao_De_Frete()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Promocao(2, titulo: "Frete grátis na promoção",
                    aplicacao: "frete", regras: new[] { Fabrica.Regra("frete_gratis", 0m) }),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis"));

            var cotacao = await c.Cotar(PedidoComFrete("FRETEGRATIS", (100, 2m)));

            Assert.Equal(0m, cotacao.ValorFrete);
            // Ambos zeram o frete; a explicação da linha continua sendo a promoção,
            // porque foi a promoção que a loja cadastrou para valer.
            Assert.Equal(2, cotacao.PromocaoFreteId);
            Assert.Equal("Frete grátis na promoção", cotacao.PromocaoFreteTitulo);
        }

        [Fact]
        public async Task Cupom_De_Frete_Gratis_Respeita_O_Valor_Maximo_De_Desconto()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis", valorMaximoDesconto: 4m));

            var cotacao = await c.Cotar(PedidoComFrete("FRETEGRATIS", (100, 2m)));

            // O teto vale mesmo quando o cupom promete frete grátis: ele abate até
            // R$ 4 do frete de R$ 10 e o cliente paga os R$ 6 restantes.
            Assert.Equal(6m, cotacao.ValorFrete);
            Assert.Equal(10m, cotacao.ValorFreteBruto);
            Assert.Equal(0m, cotacao.Desconto);
            Assert.Equal(106m, cotacao.ValorFinal);
        }

        [Fact]
        public async Task Cupom_De_Frete_Gratis_Nao_Zera_Frete_Que_Nao_Existe()
        {
            // Sem entrega, não há o que zerar: o pedido segue sem desconto em vez de
            // receber um desconto fantasma.
            using var c = new Cenario().ComFrete(freteAtivo: false);
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Cupom("FRETEGRATIS", tipo: "frete_gratis"));

            var cotacao = await c.Cotar(Pedido("FRETEGRATIS", (100, 2m)));

            Assert.Contains(cotacao.Erros, e => e.Contains("não gera desconto"));
        }

        // ---- Percentual e valor ----

        [Fact]
        public async Task Cupom_Percentual_Incide_Sobre_O_Subtotal()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Cupom("DEZ", tipo: "percentual", valor: 10m));

            var cotacao = await c.Cotar(Pedido("DEZ", (100, 2m)));

            Assert.Equal(40m, cotacao.Desconto);
            Assert.Equal(360m, cotacao.ValorFinal);
        }

        [Fact]
        public async Task Cupom_Em_Valor_Conta_Por_Produto_Distinto()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 200m),
                Fabrica.Produto(101, varejo: 200m),
                Fabrica.Cupom("DEZREAIS", tipo: "valor", valor: 10m));

            var cotacao = await c.Cotar(Pedido("DEZREAIS", (100, 5m), (101, 2m)));

            // 10 por produto distinto, não por unidade: 2 produtos = 20.
            Assert.Equal(20m, cotacao.Desconto);
        }

        [Fact]
        public async Task Cupom_Em_Valor_Conta_O_Produto_Distinto_Um_Vez_Mesmo_Repetido()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Cupom("DEZREAIS", tipo: "valor", valor: 10m));

            var cotacao = await c.Cotar(Pedido("DEZREAIS", (100, 5m)));

            Assert.Equal(10m, cotacao.Desconto);
        }

        [Fact]
        public async Task Cupom_De_Desconto_Maior_Que_O_Total_Nunca_Torna_O_Pedido_Negativo()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 15m),
                Fabrica.Cupom("MUITO", tipo: "percentual", valor: 100m));

            var cotacao = await c.Cotar(Pedido("MUITO", (100, 1m)));

            Assert.Equal(0m, cotacao.ValorFinal);
            Assert.True(cotacao.Desconto <= cotacao.Subtotal + cotacao.TaxaEmbalagem);
        }

        [Fact]
        public async Task Cupom_De_Pedido_Vazio_Nao_Quebra_A_Cotacao()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 0m),
                Fabrica.Cupom("ZERO", tipo: "percentual", valor: 50m));

            var cotacao = await c.Cotar(Pedido("ZERO", (100, 1m)));

            Assert.Equal(0m, cotacao.ValorFinal);
        }

        // ---- Validações ----

        [Fact]
        public async Task Cupom_Inexistente_E_Recusado_Com_Mensagem()
        {
            using var c = new Cenario();
            c.Com(Fabrica.Produto(100, varejo: 100m));

            var cotacao = await c.Cotar(Pedido("NAOEXISTE", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("não encontrado"));
        }

        [Fact]
        public async Task Cupom_Inativo_E_Recusado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("OFF", ativo: false));

            var cotacao = await c.Cotar(Pedido("OFF", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("inativo"));
        }

        [Fact]
        public async Task Cupom_Que_Ainda_Nao_Iniciou_E_Recusado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("FUTURO", dataInicio: DateTime.UtcNow.AddDays(1)));

            var cotacao = await c.Cotar(Pedido("FUTURO", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("ainda não está ativo"));
        }

        [Fact]
        public async Task Cupom_Expirado_E_Recusado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("VENCIDO", dataFim: DateTime.UtcNow.AddDays(-1)));

            var cotacao = await c.Cotar(Pedido("VENCIDO", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("expirou"));
        }

        [Fact]
        public async Task Cupom_Que_Atingiu_O_Limite_De_Uso_E_Recusado()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("ESGOTADO", usosMaximos: 5, usosRealizados: 5));

            var cotacao = await c.Cotar(Pedido("ESGOTADO", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("limite de uso"));
        }

        [Fact]
        public async Task Cupom_Com_Uso_Disponivel_Ainda_Aplica()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("QUASE", usosMaximos: 5, usosRealizados: 4));

            var cotacao = await c.Cotar(Pedido("QUASE", (100, 1m)));

            Assert.True(cotacao.Ok);
            Assert.Equal(10m, cotacao.Desconto);
        }

        [Fact]
        public async Task Pedido_Abaixo_Do_Valor_Minimo_Recusa_O_Cupom()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 40m),
                Fabrica.Cupom("MINIMO", valorMinimo: 100m));

            var cotacao = await c.Cotar(Pedido("MINIMO", (100, 1m)));

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("Valor mínimo"));
        }

        [Fact]
        public async Task Pedido_No_Valor_Minimo_Aceita_O_Cupom()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("MINIMO", valorMinimo: 100m));

            var cotacao = await c.Cotar(Pedido("MINIMO", (100, 1m)));

            Assert.True(cotacao.Ok);
            Assert.Equal(10m, cotacao.Desconto);
        }

        [Fact]
        public async Task Cupom_De_Pedido_Nao_Exige_Entrega_Com_Frete()
        {
            // Regra histórica: o valor mínimo olha itens + embalagem, sem o frete.
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("MINIMO", valorMinimo: 100m));

            var cotacao = await c.Cotar(PedidoComFrete("MINIMO", (100, 1m)));

            Assert.True(cotacao.Ok);
        }

        [Fact]
        public async Task Codigo_Do_Cupom_E_Case_Insensitive_E_Ignora_Espacos()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("DEZ"));

            var cotacao = await c.Cotar(Pedido("  dez  ", (100, 1m)));

            Assert.True(cotacao.Ok);
            Assert.Equal(10m, cotacao.Desconto);
        }

        // ---- Restrição por cliente ----

        [Fact]
        public async Task Cupom_Restrito_Recusa_Quem_Nao_Esta_Na_Lista()
        {
            using var c = new Cenario();
            var cliente = Fabrica.Cliente(10, Fabrica.CpfTeste);
            var cupom = Fabrica.Cupom("VIP");
            cupom.Clientes.Add(new CupomCliente
            {
                Id = 1,
                CupomId = 0,
                ClienteId = 10,
                Cupom = cupom,
                Cliente = cliente
            });

            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                cliente,
                cupom);

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "VIP",
                CpfCnpj = Fabrica.CpfForaDaLista
            });

            // Antes essa lista era carregada e nunca consultada: o cupom restrito
            // valia para qualquer comprador.
            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("não está disponível"));
        }

        [Fact]
        public async Task Cupom_Restrito_Recusa_Visitante_Sem_Cpf()
        {
            using var c = new Cenario();
            var cliente = Fabrica.Cliente(10, Fabrica.CpfTeste);
            var cupom = Fabrica.Cupom("VIP");
            cupom.Clientes.Add(new CupomCliente { Id = 1, ClienteId = 10, Cupom = cupom, Cliente = cliente });

            c.Com(Fabrica.Produto(100, varejo: 100m), cliente, cupom);

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "VIP"
            });

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("restrito a clientes cadastrados"));
        }

        [Fact]
        public async Task Cupom_Restrito_Aceita_O_Cliente_Da_Lista()
        {
            using var c = new Cenario();
            var cliente = Fabrica.Cliente(10, Fabrica.CpfTeste);
            var cupom = Fabrica.Cupom("VIP");
            cupom.Clientes.Add(new CupomCliente { Id = 1, ClienteId = 10, Cupom = cupom, Cliente = cliente });

            c.Com(Fabrica.Produto(100, varejo: 100m), cliente, cupom);

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "VIP",
                CpfCnpj = Fabrica.CpfTeste
            });

            Assert.True(cotacao.Ok);
            Assert.Equal(10m, cotacao.Desconto);
        }

        [Fact]
        public async Task Cupom_Restrito_Aceita_Quando_O_Cliente_Id_E_Informado()
        {
            using var c = new Cenario();
            var cliente = Fabrica.Cliente(10, Fabrica.CpfTeste);
            var cupom = Fabrica.Cupom("VIP");
            cupom.Clientes.Add(new CupomCliente { Id = 1, ClienteId = 10, Cupom = cupom, Cliente = cliente });

            c.Com(Fabrica.Produto(100, varejo: 100m), cliente, cupom);

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "VIP",
                ClienteId = 10
            });

            Assert.True(cotacao.Ok);
        }

        // ---- Consumo de uso ----

        [Fact]
        public async Task Previa_Nao_Consome_Uso_Do_Cupom()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("UNICO", usosMaximos: 1));

            // A vitrine chama a cotação a cada tecla digitada e a cada mudança de
            // item. Queimar o uso ali esgotaria o cupom antes do pedido existir.
            await c.Cotar(Pedido("UNICO", (100, 1m)));
            await c.Cotar(Pedido("UNICO", (100, 1m)));
            await c.Cotar(Pedido("UNICO", (100, 1m)));

            var cupom = c.Ctx.Db.Cupons.Single(x => x.Codigo == "UNICO");
            Assert.Equal(0, cupom.UsosRealizados);
        }

        [Fact]
        public async Task Criacao_Do_Pedido_Consome_O_Uso_Do_Cupom()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Cupom("UNICO", usosMaximos: 1));

            await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "UNICO",
                RegistrarUsoCupom = true
            });

            var cupom = c.Ctx.Db.Cupons.Single(x => x.Codigo == "UNICO");
            Assert.Equal(1, cupom.UsosRealizados);
        }

        [Fact]
        public async Task Cupom_Recusado_Nao_Consome_Uso()
        {
            using var c = new Cenario();
            c.Com(
                Fabrica.Produto(100, varejo: 10m),
                Fabrica.Cupom("MINIMO", usosMaximos: 10, valorMinimo: 500m));

            await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 1m } },
                TipoEntrega = "Retirada",
                CodigoCupom = "MINIMO",
                RegistrarUsoCupom = true
            });

            var cupom = c.Ctx.Db.Cupons.Single(x => x.Codigo == "MINIMO");
            Assert.Equal(0, cupom.UsosRealizados);
        }

        [Fact]
        public async Task Cupom_E_Promocao_Compostam_O_Desconto()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 100m),
                Fabrica.Promocao(1, tipo: "percentual", valor: 10m),
                Fabrica.Cupom("DEZ", tipo: "percentual", valor: 10m));

            var cotacao = await c.Cotar(PedidoComFrete("DEZ", (100, 1m)));

            // 90 de subtotal (promoção de 10%) + 10 de frete = 100; o cupom tira
            // 10% de 90 = 9, e o resultado é 91.
            Assert.Equal(90m, cotacao.Subtotal);
            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Equal(9m, cotacao.Desconto);
            Assert.Equal(91m, cotacao.ValorFinal);
        }
    }
}
