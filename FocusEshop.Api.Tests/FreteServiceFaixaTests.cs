using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Seleção de faixa de frete. Regra de negócio: vence a faixa MENOR cujo
    /// AteKm ainda cobre a distância — nunca a última da lista.
    /// </summary>
    public class FreteServiceFaixaTests
    {
        private readonly FreteService _frete = new(new FakeHttpClientFactory(new FakeCepHandler()));

        private static FaixaFrete Faixa(decimal ateKm, decimal valor, int ordem = 0)
            => new() { AteKm = ateKm, Valor = valor, Ordem = ordem };

        [Fact]
        public void Seleciona_A_Faixa_Menor_Que_Cobre_A_Distancia()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15), Faixa(100, 25) };

            var faixa = _frete.SelecionarFaixa(30, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(15, faixa!.Valor);
        }

        [Fact]
        public void Limite_Da_Faixa_E_Inclusivo()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15) };

            var faixa = _frete.SelecionarFaixa(10, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(5, faixa!.Valor);
        }

        [Fact]
        public void Passou_Um_Centimetro_Da_Faixa_Cai_Para_A_Proxima()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15) };

            var faixa = _frete.SelecionarFaixa(10.01, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(15, faixa!.Valor);
        }

        [Fact]
        public void Distancia_A_Exatamente_No_Limite_Da_Ultima_Faixa_E_Atendida()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15) };

            var faixa = _frete.SelecionarFaixa(50, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(15, faixa!.Valor);
        }

        [Fact]
        public void Distancia_Acima_Da_Ultima_Faixa_Retorna_Null()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15) };

            Assert.Null(_frete.SelecionarFaixa(50.01, faixas));
        }

        [Fact]
        public void Sem_Faixas_Cadastradas_Retorna_Null()
        {
            Assert.Null(_frete.SelecionarFaixa(5, Array.Empty<FaixaFrete>()));
        }

        [Fact]
        public void Faixas_Desordenadas_Ainda_Escolhe_A_Menor_Valida()
        {
            // A ordem de chegada não pode influenciar o resultado.
            var faixas = new[] { Faixa(100, 25, ordem: 0), Faixa(10, 5, ordem: 1), Faixa(50, 15, ordem: 2) };

            var faixa = _frete.SelecionarFaixa(30, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(15, faixa!.Valor);
        }

        [Fact]
        public void Distancia_Negativa_Nunca_Encontra_Faixa()
        {
            var faixas = new[] { Faixa(10, 5) };

            Assert.Null(_frete.SelecionarFaixa(-1, faixas));
        }

        [Fact]
        public void Distancia_Zero_Encontra_A_Menor_Faixa()
        {
            var faixas = new[] { Faixa(10, 5), Faixa(50, 15) };

            var faixa = _frete.SelecionarFaixa(0, faixas);

            Assert.NotNull(faixa);
            Assert.Equal(5, faixa!.Valor);
        }

        [Fact]
        public void Faixa_Unica_Cobre_Qualquer_Distancia_Dentro_Do_Limite()
        {
            var faixas = new[] { Faixa(100, 25) };

            Assert.Equal(25, _frete.SelecionarFaixa(99.9, faixas)!.Valor);
            Assert.Equal(25, _frete.SelecionarFaixa(0, faixas)!.Valor);
        }
    }
}
