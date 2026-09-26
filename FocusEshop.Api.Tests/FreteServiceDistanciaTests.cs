using FocusEshop.Api.Services;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Cobertura da fórmula de Haversine (R = 6371 km). Tolerâncias generosas
    /// porque o objetivo é validar a fórmula e seus casos de borda, não
    /// reproduzir uma distância rodoviária.
    /// </summary>
    public class FreteServiceDistanciaTests
    {
        private readonly FreteService _frete = new(new FakeHttpClientFactory(new FakeCepHandler()));

        [Fact]
        public void Distancia_Entre_o_mesmo_ponto_e_zero()
        {
            var d = _frete.DistanciaKm(-23.5505, -46.6333, -23.5505, -46.6333);

            Assert.Equal(0, d, 6);
        }

        [Fact]
        public void Distancia_E_simetrica()
        {
            var aB = _frete.DistanciaKm(-23.5505, -46.6333, -22.9058, -47.0608);
            var bA = _frete.DistanciaKm(-22.9058, -47.0608, -23.5505, -46.6333);

            Assert.Equal(aB, bA, 9);
        }

        [Fact]
        public void Distancia_SaoPaulo_Campinas_Fica_Em_Forma_Plausivel()
        {
            var d = _frete.DistanciaKm(-23.5505, -46.6333, -22.9058, -47.0608);

            // Reto ~ 84 km. Faixa folgada de propósito: a área urbana não é o alvo do teste.
            Assert.InRange(d, 80, 88);
        }

        [Fact]
        public void Distancia_Antipodal_Equivale_A_Metade_Da_Circunferencia()
        {
            // (0,0) e (0,180) são antípodas: metade de 2*pi*6371 ~= 20015 km.
            var d = _frete.DistanciaKm(0, 0, 0, 180);

            Assert.Equal(20015, d, 0);
        }

        [Fact]
        public void Distancia_Atravessa_O_Equador()
        {
            // 1 grau de latitude cruzando o equador: ~111,19 km, e a mesma
            // distância no sentido inverso.
            var sul = _frete.DistanciaKm(-0.5, 0, 0.5, 0);
            var norte = _frete.DistanciaKm(0.5, 0, -0.5, 0);

            Assert.InRange(sul, 111, 112);
            Assert.Equal(sul, norte, 6);
        }

        [Fact]
        public void Distancia_Ignora_Hemisferio_Dos_Meridianos()
        {
            // Cruza o meridiano de Greenwich: 10° a leste e 10° a oeste.
            var d = _frete.DistanciaKm(0, -10, 0, 10);

            Assert.InRange(d, 2223, 2225);
        }

        [Fact]
        public void Distancia_Polar_Nao_Estoura()
        {
            // Haversine perde precisão perto dos polos; o objetivo é garantir que
            // o resultado continua finito e nao negativo (frequentemente 1-a na formula).
            var d = _frete.DistanciaKm(89.9, 0, -89.9, 0);

            Assert.True(double.IsFinite(d), $"distância deve ser finita, veio {d}");
            Assert.True(d > 0, $"distância deve ser positiva, veio {d}");
        }

        [Fact]
        public void Distancia_Entre_Polos_Opostos_E_Positiva()
        {
            var d = _frete.DistanciaKm(90, 0, -90, 0);

            Assert.InRange(d, 20000, 20016);
        }

        [Theory]
        [InlineData(null, "")]
        [InlineData("", "")]
        [InlineData("01001-000", "01001000")]
        [InlineData("01001000", "01001000")]
        [InlineData(" 01001 000 ", "01001000")]
        [InlineData("123456789012", "12345678")]
        [InlineData("abc", "")]
        public void LimparCep_Remove_Nao_Digitos_E_Limita_A_Oito(string? entrada, string esperado)
        {
            Assert.Equal(esperado, _frete.LimparCep(entrada));
        }
    }
}
