using FocusEshop.Api.Models;
using FocusEshop.Api.Services.Etiquetas;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Geometria da etiqueta: a fonte única de dimensões.
    ///
    /// Estes números são o contrato entre o rolo de papel e o software. Um
    /// milímetro errado aqui não aparece como erro: aparece como etiqueta
    /// impressa um pouco maior que o papel, com a última linha de endereço na
    /// dobra, ou com o código de barras cortado pela metade. Por isso os
    /// valores das rolinhas padrão (58 mm e 80 mm a 203 dpi) são afirmados um
    /// por um, e não apenas as relações entre eles.
    /// </summary>
    public class EtiquetaDimensaoTests
    {
        private static EtiquetaDimensao Rolo(
            decimal larguraMm = 80m,
            decimal alturaMm = 40m,
            decimal margemMm = 2m,
            decimal alturaLinhaMm = 3.5m,
            decimal fonteMm = 2.5m,
            int dpi = 203) => new(new EtiquetaModelo
            {
                Id = 99,
                EmpresaId = 1,
                Nome = "Rolo de teste",
                Tipo = "Produto",
                LarguraMm = larguraMm,
                AlturaMm = alturaMm,
                MargemMm = margemMm,
                AlturaLinhaMm = alturaLinhaMm,
                TamanhoFonteMm = fonteMm,
                Dpi = dpi,
                Ativo = true
            });

        [Fact]
        public void Rolo_de_80mm_a_203dpi_vira_639_pontos()
        {
            // 80 x 203 / 25,4 = 639,37. Este é o número que a térmica de 80 mm
            // espera, e ele é o que separa "cabe" de "não cabe" no cálculo
            // final da etiqueta.
            var dim = Rolo(larguraMm: 80m, alturaMm: 40m);

            Assert.Equal(639, dim.PontosLargura);
            Assert.Equal(320, dim.PontosAltura);
            Assert.Equal(16, dim.PontosMargem);
            Assert.Equal(607, dim.PontosUtilizados);
            Assert.Equal(288, dim.PontosUtilizadosAltura);
        }

        [Fact]
        public void Rolo_de_58mm_a_203dpi_vira_464_pontos()
        {
            // 58 x 203 / 25,4 = 463,54. As duas rolinhas mais vendidas no
            // balcão, e as duas com conta diferente - por isso as duas são
            // testadas: um arredondamento reta para baixo encolheria a de 58 mm
            // em quase um ponto e a de 80 mm em um terço de ponto, e o operador
            // veria a borda direita da etiqueta torta.
            var dim = Rolo(larguraMm: 58m, alturaMm: 40m, margemMm: 1.5m, alturaLinhaMm: 3.2m, fonteMm: 2m);

            Assert.Equal(464, dim.PontosLargura);
            Assert.Equal(320, dim.PontosAltura);
            Assert.Equal(12, dim.PontosMargem);   // 1,5 mm
            Assert.Equal(440, dim.PontosUtilizados);
        }

        [Fact]
        public void Arredondamento_vai_para_fora_do_zero_e_nao_para_o_par_mais_proximo()
        {
            // O que este teste precisa provar é que o arredondamento é
            // AwayFromZero e não o ToEven padrão do .NET. Para isso o valor
            // precisa cair EXATAMENTE no meio entre dois inteiros, porque é só
            // no meio que os dois modos discordam: em 2,5 o AwayFromZero dá 3 e
            // o ToEven dá 2.
            //
            // Um valor perto do meio não prova nada. O 0,0626 mm a 203 dpi dá
            // 0,5003 ponto - acima do meio - e os dois modos devolvem 1. Ele
            // aparece mais abaixo, registrado com o valor que produz, porque
            // antes estava aqui com um comentário dizendo que o ToEven daria
            // zero, o que é falso: o teste passaria do mesmo jeito se alguém
            // "simplificasse" Math.Round(x) para o ToEven padrão.
            //
            // O DPI de 254 é artificial, e está aqui por um motivo só: é o
            // menor DPI inteiro que faz um milímetro decimal exato cair no
            // meio. 0,25 mm x 254 / 25,4 dá 2,5 exato, sem resto de ponto
            // flutuante. Nenhum DPI de impressora real (203, 300) admite um
            // vetor assim escrito em decimal: 203 / 25,4 é dízima periódica, e
            // o meio não é alcançado exatamente. O que se está testando é o
            // modo de arredondamento, não uma impressora - e para isso basta um
            // DPI que produza o meio.
            var meiaoExato = Rolo(dpi: 254);

            // 0,25 mm -> 2,5 pontos: AwayFromZero 3, ToEven 2.
            // 0,25 e 1,25 são exatos em binário (2^-2 e 5/4), então o meio cai
            // exato e o teste não depende da representação do literal.
            Assert.Equal(3, meiaoExato.PontosPorMilimetro(0.25));

            // 1,25 mm -> 12,5 pontos: AwayFromZero 13, ToEven 12.
            Assert.Equal(13, meiaoExato.PontosPorMilimetro(1.25));

            // 0,0626 mm a 203 dpi -> 0,5003 ponto: os dois modos dão 1. Fica
            // registrado pelo valor real, não como prova do AwayFromZero.
            Assert.Equal(1, Rolo().PontosPorMilimetro(0.0626));
        }

        [Fact]
        public void Caracteres_por_linha_vem_da_fonte_e_nao_da_largura_so()
        {
            // Fonte de 2,5 mm a 203 dpi = 20 pontos; célula monoespaçada de
            // 0,6 -> 12 pontos. 607 / 12 = 50 colunas.
            Assert.Equal(50, Rolo().CaracteresPorLinha);

            // 100x150 com margem 2 e fonte 2,5: 799 - 32 = 767 / 12 = 63.
            var expedicao = Rolo(larguraMm: 100m, alturaMm: 150m, alturaLinhaMm: 4m);
            Assert.Equal(63, expedicao.CaracteresPorLinha);
        }

        [Fact]
        public void Caracteres_por_linha_tem_piso_para_nao_virar_texto_ilegivel()
        {
            // Fonte enorme em rolo estreito dá 1 ou 2 colunas. Cortar a 1
            // coluna transformaria toda a etiqueta em um caractere por linha;
            // o piso de 8 mantém a etiqueta legível e, mais importante, faz
            // o layout avisar que o modelo está errado em vez de renderizar
            // um retângulo vazio.
            var dim = Rolo(larguraMm: 10m, alturaMm: 40m, margemMm: 0m, fonteMm: 12m);

            Assert.True(dim.CaracteresPorLinha >= 8, $"caiu para {dim.CaracteresPorLinha} colunas");
        }

        [Fact]
        public void Linhas_por_etiqueta_vem_da_altura_util_e_da_altura_de_linha()
        {
            // 288 pontos úteis / 28 pontos por linha = 10 linhas.
            Assert.Equal(10, Rolo().LinhasPorEtiqueta);

            // Expedição 100x150, margem 2, linha 4 mm: 1199 - 32 = 1167 / 32 = 36.
            Assert.Equal(36, Rolo(larguraMm: 100m, alturaMm: 150m, alturaLinhaMm: 4m).LinhasPorEtiqueta);
        }

        [Theory]
        [InlineData(0, 80, 40, 3.5, 2.5, 203)]   // largura zerada
        [InlineData(80, 0, 40, 3.5, 2.5, 203)]   // altura zerada
        [InlineData(80, 40, 45, 3.5, 2.5, 203)]  // margem come a etiqueta inteira
        [InlineData(10, 40, 8, 3.5, 2.5, 203)]   // margem maior que a largura útil: sobra -48 de largura e ainda 192 de altura, e a altura de sobra não compensa - não existe linha de texto que caiba
        [InlineData(80, 40, 2, 0, 2.5, 203)]     // altura de linha zerada
        [InlineData(80, 40, 2, 3.5, 0, 203)]     // fonte zerada
        [InlineData(80, 40, 2, 3.5, 2.5, 0)]     // dpi zerado
        public void Geometria_inutilizavel_e_recusada(
            int largura, int altura, decimal margem, decimal linha, decimal fonte, int dpi)
        {
            var dim = new EtiquetaDimensao(new EtiquetaModelo
            {
                Id = 98,
                Nome = "Ruim",
                Tipo = "Produto",
                LarguraMm = largura,
                AlturaMm = altura,
                MargemMm = margem,
                AlturaLinhaMm = linha,
                TamanhoFonteMm = fonte,
                Dpi = dpi
            });

            Assert.False(dim.EhUtilizavel);
        }

        [Fact]
        public void Geometria_normal_e_aceita()
        {
            Assert.True(Rolo().EhUtilizavel);
        }

        [Theory]
        [InlineData(EtiquetaPapel.Titulo, 2)]
        [InlineData(EtiquetaPapel.Destaque, 2)]
        [InlineData(EtiquetaPapel.CodigoBarras, 6)]
        [InlineData(EtiquetaPapel.Separador, 1)]
        [InlineData(EtiquetaPapel.Corpo, 1)]
        public void Cada_tipo_de_linha_tem_o_seu_peso_em_altura(EtiquetaPapel papel, int esperado)
        {
            // O peso em altura mora aqui e não em cada renderizador: se o HTML
            // disser que a barra ocupa 6 linhas e a disser que ocupa 3, a
            // etiqueta do navegador e a da térmica ficam com endereços
            // diferentes - e só uma delas está no rolo certo.
            Assert.Equal(esperado, EtiquetaDimensao.AlturaDeLinha(papel));
        }

        [Fact]
        public void Resumir_devolve_a_geometria_que_a_tela_mostra_ao_operador()
        {
            // A tela de impressão e a de diagnóstico leem este resumo. Se um
            // campo mudar de nome aqui, quebra quem lê - por isso o resumo é
            // lido pelo mesmo caminho que a interface usa, e não pela entidade.
            var resumo = Rolo().Resumir();

            Assert.Equal(80m, Leitor.Valor<decimal>(resumo, "larguraMm"));
            Assert.Equal(639, Leitor.Valor<int>(resumo, "pontosLargura"));
            Assert.Equal(320, Leitor.Valor<int>(resumo, "pontosAltura"));
            Assert.Equal(16, Leitor.Valor<int>(resumo, "pontosMargem"));
            Assert.Equal(50, Leitor.Valor<int>(resumo, "caracteresPorLinha"));
            Assert.Equal(10, Leitor.Valor<int>(resumo, "linhasPorEtiqueta"));
        }

        [Fact]
        public void Densidades_diferentes_nao_reaproveitam_o_numero_de_pontos()
        {
            // A mesma etiqueta física a 300 dpi tem 945 pontos, não 639. Guardar
            // pontos em vez de milímetros faria a etiqueta da térmica ser
            // reinterpretada como uma etiqueta quase três vezes maior na de
            // mesa - por isso a conversão é sempre a partir do milímetro e do
            // DPI do modelo.
            var em203 = Rolo(dpi: 203);
            var em300 = Rolo(dpi: 300);

            Assert.Equal(639, em203.PontosLargura);
            Assert.Equal(945, em300.PontosLargura);
        }
    }
}
