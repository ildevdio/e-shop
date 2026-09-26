using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Preço de frete por UF, com precedência sobre a escada de distância.
    ///
    /// A escada por distância responde "quanto custa por quilômetro", o que é
    /// ruim para loja brasileira: a distância entre duas capitais do mesmo estado
    /// pode custar mais que entre estados vizinhos. A tabela por região existe
    /// para isso — e, não por acaso, é também o que mantém o frete calculável
    /// quando nenhum provedor de coordenada responde, porque preço por UF não
    /// precisa de distância.
    /// </summary>
    public class FreteServiceRegiaoTests
    {
        [Fact]
        public async Task Regiao_Por_UF_Passa_A_Valer_Antes_Da_Faixa_Por_Distancia()
        {
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            // 25 pela região, não 10 pela faixa: a região tem precedência.
            Assert.Equal(25m, cotacao.ValorFrete);
            Assert.Equal(CepsConhecidos.UfCampinas, cotacao.RegiaoFreteNome);
        }

        [Fact]
        public async Task UF_Sem_Regiao_Cadastrada_Cai_Na_Escada_Por_Distancia()
        {
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao("MG", 40m));

            var cotacao = await c.Cotar(c.Entrega());

            // Região de MG não vale para Campinas: a escada responde.
            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Null(cotacao.RegiaoFreteNome);
        }

        [Fact]
        public async Task Loja_Sem_Nenhuma_Regiao_Comporta_Exatamente_Como_Antes()
        {
            // A tabela nasce vazia, e vazia precisa significar "não configurado".
            // É o que garante que nenhuma loja existente mude de comportamento
            // só por causa desta fase.
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.Equal(10m, cotacao.ValorFrete);
            Assert.Null(cotacao.RegiaoFreteId);
        }

        [Fact]
        public async Task Regiao_Responde_Mesmo_Sem_Coordenada_De_Qualquer_Provedor()
        {
            // O BrasilAPI responde e o ViaCEP entrega a UF; o IBGE está fora. Não há
            // coordenada, mas a região não precisa de uma.
            using var c = new Cenario(provedoresForaDoAr: new[] { "servicodados.ibge.gov.br" });
            c.ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.True(cotacao.FreteAplicado, cotacao.MensagemFrete);
            Assert.Equal(25m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Regiao_Responde_Com_Os_Três_Provedores_Fora_Desde_Que_A_UF_Espere_Via_ViaCep()
        {
            // Só o ViaCEP de pé, mas ele devolve a UF: a região salva o cálculo.
            using var c = new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br", "servicodados.ibge.gov.br" });
            c.ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.True(cotacao.FreteAplicado, cotacao.MensagemFrete);
            Assert.Equal(25m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Fora_Da_Area_De_Distancia_Pode_Ainda_Ter_Regiao_Cadastrada()
        {
            // Faixa de 1 km e destino a ~100 km: fora da área pela escada. Mas o
            // destino é SP e SP tem preço próprio, então a venda acontece.
            using var c = new Cenario().ComFrete(ateKm: 1m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.True(cotacao.FreteAplicado, cotacao.MensagemFrete);
            Assert.Equal(25m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Ida_E_Volta_De_Regiao_Respeita_Valor_Proprio()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m, valorIdaVolta: 40m));

            var cotacao = await c.Cotar(c.Entrega(TipoRota.IdaEVolta));

            // 40, não 50: a região define um preço de ida e volta próprio, assim
            // como a faixa define.
            Assert.Equal(40m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Ida_E_Volta_De_Regiao_Sem_Valor_Proprio_Cai_No_Dobro()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m, valorIdaVolta: null));

            var cotacao = await c.Cotar(c.Entrega(TipoRota.IdaEVolta));

            // Nulo é "não cadastrado" e dispara o dobro; 0 seria "cadastrado como
            // grátis". A distinção é a mesma da faixa.
            Assert.Equal(50m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Ida_E_Volta_De_Regiao_Gratis_Registrado_Como_Zero_Cobra_Zero()
        {
            using var c = new Cenario().ComFrete(valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m, valorIdaVolta: 0m));

            var cotacao = await c.Cotar(c.Entrega(TipoRota.IdaEVolta));

            Assert.Equal(0m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task UF_Da_Regiao_E_Case_Insensivel()
        {
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao("sp", 25m));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.Equal(25m, cotacao.ValorFrete);
        }

        [Fact]
        public async Task Regiao_De_Outra_Empresa_Nao_Entra_No_Pedido_Desta()
        {
            // A tabela tem filtro de multi-tenancy como qualquer dado de loja. Sem
            // o filtro, o preço de frete da loja A vazaria para a loja B.
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 99m, empresaId: 2));

            var cotacao = await c.Cotar(c.Entrega());

            Assert.Equal(10m, cotacao.ValorFrete);
        }

        [Fact]
        public void Modelo_Exige_Uma_Regiao_Por_UF_Por_Loja()
        {
            // Sem a restrição única, o resultado do frete passaria a depender da
            // ordem de leitura — e o frete é justamente o valor que não pode ser
            // ambíguo.
            //
            // A verificação é feita no modelo, e não salvando duas linhas, porque o
            // provedor InMemory não aplica índices únicos: um teste que dependesse
            // da gravação passaria sem provar nada em produção, onde quem barra a
            // duplicata é o PostgreSQL. A migração cria IX_RegioesFrete_EmpresaId_Uf.
            var indice = c_padrao();

            Assert.True(indice.IsUnique);
            Assert.Equal(
                new[] { nameof(RegiaoFrete.EmpresaId), nameof(RegiaoFrete.Uf) },
                indice.Properties.Select(p => p.Name).ToArray());
        }

        private static Microsoft.EntityFrameworkCore.Metadata.IIndex c_padrao()
        {
            using var ctx = new ContextoTeste();
            return ctx.Db.Model
                .FindEntityType(typeof(RegiaoFrete))!
                .GetIndexes()
                .Single();
        }

        [Fact]
        public async Task Frete_De_Regiao_Entra_Como_Acrescimo_Uma_Vez_No_Valor_Final()
        {
            using var c = new Cenario().ComFrete(ateKm: 200m, valor: 10m);
            c.Com(
                Fabrica.Produto(100, varejo: 50m, valorFrete: 2m),
                Fabrica.Regiao(CepsConhecidos.UfCampinas, 25m));

            var cotacao = await c.Cotar(c.Entrega());

            // 25 da região + (2 × 2) do acréscimo por produto = 29, e 29 no total
            // uma vez só.
            Assert.Equal(29m, cotacao.ValorFrete);
            Assert.Equal(100m, cotacao.Subtotal);
            Assert.Equal(129m, cotacao.ValorFinal);
        }
    }
}
