using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Geocodificação de CEP: cache, cadeia de provedores e o que cada falha
    /// significa.
    ///
    /// Antes desta fase, cada cotação fazia uma consulta HTTP externa e qualquer
    /// falha virava frete R$ 0,00. Estes testes existem para travar as duas
    /// propriedades que corrigem isso: o cache realmente evita a chamada, e a
    /// falha nunca é silenciosa.
    /// </summary>
    public class FreteServiceGeocodificacaoTests
    {
        [Fact]
        public async Task Primeira_Consulta_Busca_Os_Provedores_E_A_Segunda_Vem_Do_Cache()
        {
            using var c = new Cenario();
            var servico = new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db);

            await servico.ConsultarCepAsync(CepsConhecidos.Campinas);
            var depoisDaPrimeira = c.Cep.TotalDeConsultas;

            await servico.ConsultarCepAsync(CepsConhecidos.Campinas);

            // O ponto do cache: a segunda cotação do mesmo CEP não toca a rede.
            Assert.True(depoisDaPrimeira > 0, "a primeira consulta deveria buscar nos provedores");
            Assert.Equal(depoisDaPrimeira, c.Cep.TotalDeConsultas);
        }

        [Fact]
        public async Task Cache_Gravado_Permite_Reconstruir_A_Resposta_Inclusive_A_Origem()
        {
            using var c = new Cenario();

            var primeira = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            var linha = await c.Ctx.Db.CepsGeocodificados
                .SingleAsync(x => x.Cep == CepsConhecidos.Campinas);

            Assert.Equal(primeira.Lat, linha.Latitude);
            Assert.Equal(primeira.Lng, linha.Longitude);
            Assert.Equal(CepsConhecidos.UfCampinas, linha.Uf);
            Assert.Equal("brasilapi", linha.Origem);
            Assert.False(linha.NaoEncontrado);

            // O service novo é outro objeto, mas o cache é do banco: recriar o
            // serviço não pode custar uma chamada externa nova.
            var totalAntes = c.Cep.TotalDeConsultas;
            var segunda = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            Assert.True(segunda.VeioDoCache);
            Assert.Equal(primeira.Lat, segunda.Lat);
            Assert.Equal(totalAntes, c.Cep.TotalDeConsultas);
        }

        [Fact]
        public async Task Cep_Que_Nenhum_Provedor_Conhece_Fica_Negativo_No_Cache()
        {
            using var c = new Cenario();

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.CepSemResposta);

            Assert.Equal(StatusGeocodificacao.NaoEncontrado, resultado.Status);

            var linha = await c.Ctx.Db.CepsGeocodificados
                .SingleAsync(x => x.Cep == CepsConhecidos.CepSemResposta);

            Assert.True(linha.NaoEncontrado);
            Assert.Null(linha.Latitude);
        }

        [Fact]
        public async Task Cep_Com_Erro_Repetido_Nao_Gera_Chamada_External_De_Provedor()
        {
            using var c = new Cenario();
            var servico = new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db);

            await servico.ConsultarCepAsync(CepsConhecidos.CepSemResposta);
            var total = c.Cep.TotalDeConsultas;

            await servico.ConsultarCepAsync(CepsConhecidos.CepSemResposta);

            // CEP digitado errado é comum. Sem o negativo no cache, cada tentativa
            // bateria nos três provedores de novo.
            Assert.Equal(total, c.Cep.TotalDeConsultas);
        }

        [Fact]
        public async Task BrasilApi_Fora_Do_Ar_Ainda_Descobre_A_UF_Pelo_ViaCep()
        {
            using var c = new Cenario(
                provedoresForaDoAr: new[] { "brasilapi.com.br", "servicodados.ibge.gov.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            // Só o ViaCEP de pé, e ele não entrega coordenada. Mas entrega a UF, e
            // a UF sozinha já resolve o preço por região.
            Assert.Equal(StatusGeocodificacao.SemCoordenadas, resultado.Status);
            Assert.Equal(CepsConhecidos.UfCampinas, resultado.Uf);
            Assert.Equal("viacep", resultado.Origem);
            Assert.False(resultado.TemCoordenadas);
        }

        [Fact]
        public async Task Uf_Do_ViaCep_Sobrevive_A_Cadeia_Inteira_Inclusivo_Ao_Centroide()
        {
            // Quando o IBGE devolve a coordenada, a origem do dado passa a ser
            // "ibge", mas a UF veio do ViaCEP e não pode se perder: é ela que
            // alimenta o preço por região.
            using var c = new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            Assert.Equal(StatusGeocodificacao.Ok, resultado.Status);
            Assert.Equal("ibge", resultado.Origem);
            Assert.Equal(CepsConhecidos.UfCampinas, resultado.Uf);
            Assert.Equal(CepsConhecidos.IbgeCampinas, resultado.CodigoIbge);
        }

        [Fact]
        public async Task Brasilapi_E_ViaCep_Fora_Do_Ar_Resulta_Em_Indisponivel_E_Nao_Em_NaoEncontrado()
        {
            using var c = new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br", "viacep.com.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            // A distinção é o ponto: "não encontramos" manda o cliente revisar o
            // CEP; "indisponível" é uma falha nossa, e dizer o contrário faz o
            // cliente perder a venda por um motivo que não é dele.
            Assert.Equal(StatusGeocodificacao.Indisponivel, resultado.Status);
        }

        [Fact]
        public async Task Cadeia_Completa_Chega_Ao_Centroide_Pelo_Codigo_Do_Ibge()
        {
            using var c = new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            // O IBGE é endereçável só pelo código municipal, e quem fornece o
            // código é o ViaCEP. Com o BrasilAPI fora, a cadeia ainda fecha.
            Assert.Equal(StatusGeocodificacao.Ok, resultado.Status);
            Assert.Equal("ibge", resultado.Origem);
            Assert.True(resultado.TemCoordenadas);
        }

        [Fact]
        public async Task Provedor_Que_Responde_Nao_Desliga_Os_Outros_Quando_A_Cadeia_Falha()
        {
            using var c = new Cenario(provedoresForaDoAr: new[] { "servicodados.ibge.gov.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.Campinas);

            // IBGE fora não afeta quem já tem coordenada: a resposta é a mesma.
            Assert.Equal(StatusGeocodificacao.Ok, resultado.Status);
            Assert.Equal("brasilapi", resultado.Origem);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("1234")]
        [InlineData("abc")]
        public async Task Cep_Mal_Formado_Nao_Chega_Ao_Provedor(string? cep)
        {
            using var c = new Cenario();

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(cep);

            Assert.Equal(StatusGeocodificacao.NaoEncontrado, resultado.Status);
            Assert.Equal(0, c.Cep.TotalDeConsultas);
        }

        [Fact]
        public async Task Cep_Com_Mais_De_Oito_Digitos_E_Truncado_Pelo_LimparCep()
        {
            using var c = new Cenario();

            // Comportamento documentado, não corrigido: LimparCep corta em 8
            // dígitos, então "13010000123" vira "13010000" e segue como
            // válido. Registrar o comportamento evita que um dia ele mude em
            // silêncio.
            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync("13010000123");

            Assert.Equal(StatusGeocodificacao.Ok, resultado.Status);
        }

        [Fact]
        public async Task ViaCep_Com_Erro_Em_HTTP_200_Nao_E_Tratado_Como_Cep_Valido()
        {
            // O ViaCEP responde 200 com {"erro":"true"} para CEP desconhecido.
            // Se o status code fosse a única checagem, este CEP viraria
            // "SemCoordenadas com UF" e o preço por região responderia por um
            // endereço que não existe.
            using var c = new Cenario(
                municipios: new Dictionary<string, (string Uf, string CodigoIbge)>(),
                provedoresForaDoAr: new[] { "brasilapi.com.br" });

            var resultado = await new FreteService(new FakeHttpClientFactory(c.Cep), c.Ctx.Db)
                .ConsultarCepAsync(CepsConhecidos.CepSemResposta);

            Assert.Equal(StatusGeocodificacao.Indisponivel, resultado.Status);
            Assert.Null(resultado.Uf);
        }

        [Fact]
        public void Centroide_Usa_Formula_Ponderada_Por_Area_E_Nao_A_Media_Dos_Vertices()
        {
            // Polígono em L: vértices (0,0), (2,0), (2,2), (1,1), (0,2).
            //
            // A média simples dos cinco vértices daria (1, 1) e o centroide
            // ponderado por área dá (1, 0,7777…). A diferença em y é o que separa
            // a fórmula certa da errada — um polígono simétrico, como um quadrado,
            // daria o mesmo resultado pelas duas e o teste passaria em vazio.
            var metodo = typeof(FreteService).GetMethod(
                "Centroidede",
                System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static);

            Assert.NotNull(metodo);

            var anel = new List<(double Lng, double Lat)>
            {
                (0, 0), (2, 0), (2, 2), (1, 1), (0, 2)
            };

            var bruto = metodo!.Invoke(null, new object[] { anel });
            Assert.NotNull(bruto);

            var (lat, lng) = ((double, double))bruto!;

            Assert.Equal(2d / 3d * 7d / 6d, lat, 6);   // 14/18
            Assert.Equal(1d, lng, 6);
        }

        [Fact]
        public async Task Centroide_Calculado_Pelo_IBGE_Alimenta_A_Distancia_Real()
        {
            using var c = new Cenario(provedoresForaDoAr: new[] { "brasilapi.com.br" });
            c.ComFrete(ateKm: 200m, valor: 10m);
            c.Com(Fabrica.Produto(100));

            var cotacao = await c.Cotar(c.Entrega());

            // O centroide devolvido pelo fake é o mesmo ponto de Campinas, então a
            // distância tem de sair em ~100 km — prova de que a geometria entrou
            // no cálculo, e não que o valor ficou em algum lugar do caminho.
            Assert.True(cotacao.FreteAplicado, cotacao.MensagemFrete);
            Assert.InRange(cotacao.DistanciaKm, 80d, 120d);
            Assert.Equal(10m, cotacao.ValorFrete);
        }
    }
}
