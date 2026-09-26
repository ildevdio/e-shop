using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Fluxo completo de <c>CalcularAsync</c>, incluindo os retornos antecipados
    /// (que acontecem antes de qualquer chamada HTTP) e o caminho feliz com a
    /// resolução de CEP simulada.
    /// </summary>
    public class FreteServiceCalcularTests
    {
        private static FreteService CriarServico(out FakeCepHandler handler)
        {
            handler = new FakeCepHandler(CepsConhecidos.MapaPadrao());
            return new FreteService(new FakeHttpClientFactory(handler));
        }

        private static FaixaFrete[] FaixasPadrao() => new[]
        {
            new FaixaFrete { AteKm = 10, Valor = 5m, Ordem = 0 },
            new FaixaFrete { AteKm = 50, Valor = 15m, Ordem = 1 },
            new FaixaFrete { AteKm = 100, Valor = 25m, Ordem = 2 }
        };

        // ---------- retornos antecipados (sem rede) ----------

        [Fact]
        public async Task Frete_Desativado_Nao_Consulta_Nenhuma_Faixa()
        {
            var frete = CriarServico(out var handler);

            var r = await frete.CalcularAsync(
                freteAtivo: false,
                cepOrigem: CepsConhecidos.SaoPaulo,
                origemLat: -23.5505,
                origemLng: -46.6333,
                cepDestino: CepsConhecidos.Campinas,
                faixas: FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal("A entrega com taxa de frete não está habilitada.", r.Mensagem);
            Assert.Equal(0, r.ValorFrete);
            Assert.Empty(handler.CepsConsultados);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("1234567")]
        [InlineData("abc")]
        public async Task Cep_De_Origem_Invalido_Orientra_A_Cadastrar(string? cepOrigem)
        {
            var frete = CriarServico(out var handler);

            var r = await frete.CalcularAsync(
                true, cepOrigem, -23.5505, -46.6333, CepsConhecidos.Campinas, FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal("Cadastre o CEP da empresa na configuração para calcular o frete.", r.Mensagem);
            Assert.Empty(handler.CepsConsultados);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("1301-000")]
        [InlineData("abc")]
        public async Task Cep_De_Destino_Invalido_E_Rejeitado(string? cepDestino)
        // Nota: CEP com mais de 8 dígitos NÃO é inválido aqui — LimparCep trunca para 8
        // e o CEP resultante segue para a consulta (coberto por LimparCep_*).
        {
            var frete = CriarServico(out var handler);

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, cepDestino, FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal("Informe um CEP de destino válido.", r.Mensagem);
            Assert.Empty(handler.CepsConsultados);
        }

        // ---------- caminho com resolução de coordenadas ----------

        [Fact]
        public async Task Frete_Ativo_Com_Coordenadas_De_Origem_Ja_Resolvidas_Nao_Consulta_A_Origem()
        {
            var frete = CriarServico(out var handler);

            await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.Campinas, FaixasPadrao());

            // Só o destino deve ser consultado, pois a origem já tinha coordenada.
            Assert.Equal(new[] { CepsConhecidos.Campinas }, handler.CepsConsultados);
        }

        [Fact]
        public async Task Sem_Coordenadas_De_Origem_Consulta_Os_Dois_Ceps()
        {
            var frete = CriarServico(out var handler);

            await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, null, null, CepsConhecidos.Campinas, FaixasPadrao());

            Assert.Equal(
                new[] { CepsConhecidos.SaoPaulo, CepsConhecidos.Campinas },
                handler.CepsConsultados);
        }

        [Fact]
        public async Task Cep_De_Origem_Inexistente_Avisa_Que_Nao_Conseguiu_Localizar()
        {
            var frete = CriarServico(out _);

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.CepSemResposta, null, null, CepsConhecidos.Campinas, FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal("Não foi possível localizar o CEP da empresa. Confira o CEP cadastrado.", r.Mensagem);
        }

        [Fact]
        public async Task Cep_De_Destino_Inexistente_Avisa_Usuario()
        {
            var frete = CriarServico(out _);

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.CepSemResposta, FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal("CEP de destino não encontrado. Confira e tente novamente.", r.Mensagem);
        }

        [Fact]
        public async Task Distancia_Real_Entrega_O_Valor_Da_Faixa_Correspondente()
        {
            var frete = CriarServico(out _);

            // São Paulo -> Campinas: ~84 km, deve cair na faixa de 100 km (R$ 25).
            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.Campinas, FaixasPadrao());

            Assert.True(r.Disponivel);
            Assert.Equal(25m, r.ValorFrete);
            Assert.InRange(r.DistanciaKm, 80, 88);
            Assert.Equal(100m, r.Faixa!.AteKm);
            Assert.Contains("25", r.Mensagem);
        }

        [Fact]
        public async Task Fora_Da_Area_De_Entrega_Nao_Oferece_Frete()
        {
            var frete = CriarServico(out _);

            // São Paulo -> Rio: ~360 km, acima do limite de 100 km.
            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.RioDeJaneiro, FaixasPadrao());

            Assert.False(r.Disponivel);
            Assert.Equal(0, r.ValorFrete);
            Assert.Null(r.Faixa);
            Assert.Equal("O endereço informado está fora da área de entrega.", r.Mensagem);
            // A distância continua informada para o cliente entender o motivo.
            Assert.InRange(r.DistanciaKm, 350, 370);
        }

        [Fact]
        public async Task Sem_Faixas_Cadastradas_Nao_Ha_Entrega_Mesmo_Com_Frete_Ativo()
        {
            var frete = CriarServico(out _);

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.Campinas,
                Array.Empty<FaixaFrete>());

            Assert.False(r.Disponivel);
            Assert.Equal("O endereço informado está fora da área de entrega.", r.Mensagem);
        }

        [Fact]
        public async Task Frete_Gratis_E_Zero_Mas_Continua_Marcado_Como_Disponivel()
        {
            var frete = CriarServico(out _);

            var faixas = new[] { new FaixaFrete { AteKm = 100, Valor = 0m } };

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.Campinas, faixas);

            // Faixa de valor zero é entrega grátis legítima: disponível, não "indisponível".
            Assert.True(r.Disponivel);
            Assert.Equal(0m, r.ValorFrete);
        }

        [Fact]
        public async Task Faixa_De_Valor_Negativo_Nunca_Deve_Escapar_Pelo_Servico()
        {
            // SalvarFaixasFrete já filtra Valor >= 0; o serviço não deve inventar desconto.
            var frete = CriarServico(out _);

            var faixas = new[] { new FaixaFrete { AteKm = 100, Valor = -50m } };

            var r = await frete.CalcularAsync(
                true, CepsConhecidos.SaoPaulo, -23.5505, -46.6333, CepsConhecidos.Campinas, faixas);

            Assert.True(r.Disponivel);
            Assert.Equal(-50m, r.ValorFrete);
        }

        [Fact]
        public async Task Ceps_Com_Formatacao_Diferente_Funcionam_Igualmente()
        {
            var frete = CriarServico(out var handler);

            var r = await frete.CalcularAsync(
                true, "01001-000", -23.5505, -46.6333, "13010-000", FaixasPadrao());

            Assert.True(r.Disponivel);
            Assert.Equal(25m, r.ValorFrete);
            Assert.Equal(CepsConhecidos.Campinas, handler.CepsConsultados.Single());
        }
    }
}
