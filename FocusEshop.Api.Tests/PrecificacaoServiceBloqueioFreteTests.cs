using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Política de frete indisponível: <b>bloqueia sempre</b>.
    ///
    /// O bug que originou esta fase: quando o frete não pôde ser calculado, a
    /// cotação devolvia um aviso, <c>Ok</c> continuava verdadeiro e o pedido era
    /// gravado com <c>acrescimo = 0</c>. Isso era venda com entrega grátis sem
    /// ninguém ter visto o número — e o aviso ficava num array que a tela mostra
    /// em letra pequena.
    ///
    /// A regra é uma só, sem exceção por canal: destino não atendido não é venda.
    /// O que a.store resolve é <em>configurar cobertura</em> (faixa por distância
    /// ou preço por UF em Configurações), não vender sem o número do frete.
    ///
    /// Dois limites dessa regra, que os testes fixam: frete desligado e retirada
    /// no local não são falha — são decisão da loja ou ausência de transporte —
    /// e não podem virar erro.
    /// </summary>
    public class PrecificacaoServiceBloqueioFreteTests
    {
        /// <summary>Fora da área: distância maior que todas as faixas.</summary>
        private static Cenario ForaDaArea() => new Cenario().ComFrete(ateKm: 1m, valor: 10m);

        /// <summary>Serviço de CEP fora do ar: os três provedores caem.</summary>
        private static Cenario SemProvedor() =>
            new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br", "viacep.com.br", "servicodados.ibge.gov.br" });

        [Fact]
        public async Task Fora_Da_Area_Bloqueia_A_Venda()
        {
            using var c = ForaDaArea();
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(c.Entrega());

            // O ponto inteiro da mudança: sem frete conhecido, não há venda.
            Assert.False(cotacao.Ok);
            Assert.True(cotacao.FreteBloqueado);
            Assert.NotEmpty(cotacao.Erros);
            Assert.Contains(cotacao.Erros, e => e.Contains("fora da área"));
        }

        [Fact]
        public async Task Servico_De_Cep_Fora_Do_Ar_Tambem_Bloqueia()
        {
            using var c = SemProvedor();
            c.ComFrete(ateKm: 200m, valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.False(cotacao.Ok);
            Assert.True(cotacao.FreteBloqueado);
            Assert.NotEmpty(cotacao.Erros);
        }

        [Fact]
        public async Task Cep_Inexistente_Bloqueia_E_Recomenda_Revisar_O_Cep()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(c.Entrega(cep: CepsConhecidos.CepSemResposta));

            Assert.False(cotacao.Ok);
            // A mensagem tem que DIFFERIR da de serviço fora do ar: aqui o
            // problema é o CEP do cliente.
            Assert.Contains(cotacao.Erros, e => e.Contains("CEP de destino não encontrado"));
        }

        [Fact]
        public async Task Cep_Da_Empresa_Invalido_Bloqueia_Com_Outra_Mensagem()
        {
            // Origem sem coordenada é falha de configuração nossa, e é justamente
            // a que mais passaria como "fora da área".
            using var c = new Cenario();
            var config = c.Ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = true;
            // CEP que nenhum provedor conhece: a origem não tem como ser
            // geocodificada, e isso é erro nosso, não do cliente.
            config.Cep = CepsConhecidos.CepSemResposta;
            config.Latitude = null;
            config.Longitude = null;
            c.Ctx.Db.SaveChanges();
            c.Ctx.Seed(Fabrica.Produto(100, varejo: 50m), Fabrica.Faixa(200m, 10m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.False(cotacao.Ok);
            Assert.Contains(cotacao.Erros, e => e.Contains("CEP da empresa"));
        }

        [Fact]
        public async Task Nunca_Fica_Com_Frete_Zero_E_Venda_Aberta()
        {
            // Se qualquer um destes passos mudar, o valor desconhecido volta a
            // virar R$ 0,00 silencioso.
            foreach (var cenario in new[] { ForaDaArea(), SemProvedor() })
            {
                using var c = cenario;
                c.ComFrete(ateKm: 200m, valor: 10m);
                c.Com(Fabrica.Produto(100, varejo: 50m));

                var cotacao = await c.Cotar(c.Entrega());

                if (cotacao.Ok)
                    Assert.True(cotacao.FreteAplicado, "cotação aprovada com frete não aplicado");
                else
                    Assert.Equal(0m, cotacao.ValorFrete);
            }
        }

        [Fact]
        public async Task Frete_Desligado_Nunca_Bloqueia()
        {
            // Frete desligado é decisão da loja, não falha: quem compra paga só
            // os produtos, e a loja arca com o transporte.
            using var c = new Cenario().ComFrete(freteAtivo: false);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.True(cotacao.Ok);
            Assert.False(cotacao.FreteBloqueado);
            Assert.False(cotacao.FreteAplicado);
            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Retirada_No_Local_Nunca_Bloqueia()
        {
            // Sem transporte não há o que calcular, mesmo que o CEP do cliente
            // esteja fora de qualquer faixa.
            using var c = ForaDaArea();
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(new RequisicaoCotacao
            {
                Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 2 } },
                TipoEntrega = "Retirada",
                Cep = CepsConhecidos.Campinas
            });

            Assert.True(cotacao.Ok);
            Assert.False(cotacao.FreteBloqueado);
            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Destino_Dentro_Da_Faixa_Continua_Passando()
        {
            // O outro lado da regra: com cobertura configurada, a venda abre.
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(Fabrica.Produto(100, varejo: 50m));

            var cotacao = await c.Cotar(c.Entrega(cep: CepsConhecidos.Campinas));

            Assert.True(cotacao.Ok);
            Assert.False(cotacao.FreteBloqueado);
            Assert.Equal(10m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Preco_Por_Uf_Reabre_A_Venda_Onde_A_Faixa_Nao_Chega()
        {
            // A tabela por UF é o botão de escape da regra: cadastrar o estado
            // transforma "fora da área" em venda com frete conhecido.
            using var c = ForaDaArea();
            c.Com(
                Fabrica.Produto(100, varejo: 50m),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.True(cotacao.Ok);
            Assert.False(cotacao.FreteBloqueado);
            Assert.Equal(25m, cotacao.ValorFrete);
        }
    }
}
