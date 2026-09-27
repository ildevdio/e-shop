using FocusEshop.Api.Models;

namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// Geometria da etiqueta, derivada do <see cref="EtiquetaModelo"/>.
    ///
    /// Esta classe é a fonte única das dimensões. É o que a ETAPA 3.3 pede e o
    /// que não existia antes: sem ela, cada destino de impressão carrega seu
    /// próprio número mágico - 640 pontos aqui, 48 colunas ali, 12 pontos de
    /// fonte em outro lugar - e o primeiro rolo trocado produz etiqueta
    /// cortada, com o endereço faltando na dobra, ou com o código de barras
    /// ilegível porque a coluna inteira saiu.
    ///
    /// Tudo aqui é derivado do modelo em milímetros e do DPI. Nada é fixo. Se
    /// amanhã entrar um rolo de 60 mm, o número errado não está em
    /// <c>EtiquetaDimensao</c> nem em nenhum renderizador: ele não existe em
    /// lugar nenhum, porque ninguém digitou.
    /// </summary>
    public sealed class EtiquetaDimensao
    {
        /// <summary>Milímetros por polegada. Constante física, não configuração.</summary>
        public const double MilimetrosPorPolegada = 25.4;

        /// <summary>
        /// Avanço horizontal de um caractere em fonte monoespaçada, em fração
        /// do corpo da fonte.
        ///
        /// É a largura de uma célula da grade, não a de um "0" ou de um "W": a
        /// fonte é monoespaçada de propósito justamente para esta conta fechar
        /// em vez de depender de quais caracteres entraram na linha. As fontes
        /// debitmap das térmicas (12x24, 9x17) seguem exatamente esta razão.
        /// </summary>
        public const double AvancoCaractere = 0.6;

        public EtiquetaModelo Modelo { get; }

        public EtiquetaDimensao(EtiquetaModelo modelo)
        {
            Modelo = modelo;
        }

        /// <summary>Milímetros que um ponto da impressora cobre.</summary>
        public double MilimetrosPorPonto => MilimetrosPorPolegada / Modelo.Dpi;

        /// <summary>
        /// Milímetros para pontos de impressora. <c>AwayFromZero</c> porque
        /// arredondar para baixo acumularia perda: uma margem de 2 mm arredondada
        /// em 15,9 pontos e uma fonte de 2,5 mm em 19,7 daria uma etiqueta
        /// visivelmente diferente do papel, e o operador perceberia no teste,
        /// não no servidor.
        /// </summary>
        public int PontosPorMilimetro(double milimetros) =>
            (int)Math.Round(milimetros * Modelo.Dpi / MilimetrosPorPolegada, MidpointRounding.AwayFromZero);

        public int PontosLargura => PontosPorMilimetro((double)Modelo.LarguraMm);

        public int PontosAltura => PontosPorMilimetro((double)Modelo.AlturaMm);

        public int PontosMargem => PontosPorMilimetro((double)Modelo.MargemMm);

        public int PontosAlturaLinha => Math.Max(1, PontosPorMilimetro((double)Modelo.AlturaLinhaMm));

        public int PontosFonte => Math.Max(1, PontosPorMilimetro((double)Modelo.TamanhoFonteMm));

        /// <summary>Largura útil, já fora das margens dos dois lados.</summary>
        public int PontosUtilizados => PontosLargura - (2 * PontosMargem);

        /// <summary>Altura útil, já fora das margens de cima e de baixo.</summary>
        public int PontosUtilizadosAltura => PontosAltura - (2 * PontosMargem);

        /// <summary>
        /// Quantos caracteres cabem numa linha. É o que os renderizadores de
        /// texto usam para quebrar linha, e o que a interface usa para avisar
        /// que um endereço não coube inteiro.
        /// </summary>
        public int CaracteresPorLinha
        {
            get
            {
                var larguraCaractere = (int)Math.Round(PontosFonte * AvancoCaractere, MidpointRounding.AwayFromZero);
                return Math.Max(8, PontosUtilizados / Math.Max(1, larguraCaractere));
            }
        }

        /// <summary>Quantas linhas de texto cabem na etiqueta.</summary>
        public int LinhasPorEtiqueta => Math.Max(1, PontosUtilizadosAltura / PontosAlturaLinha);

        /// <summary>
        /// Quanto texto cabe, em linhas, sem considerar o tipo de cada linha.
        /// O <see cref="EtiquetaPapel"/> pesa mais na altura real: um título
        /// ocupa duas alturas de linha, um separador ocupa meia.
        /// </summary>
        public int CapacidadeEmLinhas => LinhasPorEtiqueta;

        /// <summary>
        /// Altura, em linhas de texto, que uma linha deste papel ocupa.
        /// Usado pelo layout para decidir se o conteúdo cabe antes de renderizar.
        /// </summary>
        public static int AlturaDeLinha(EtiquetaPapel papel) => papel switch
        {
            EtiquetaPapel.Titulo => 2,
            EtiquetaPapel.Destaque => 2,
            EtiquetaPapel.CodigoBarras => 6,
            EtiquetaPapel.Separador => 1,
            _ => 1
        };

        /// <summary>
        /// O modelo é utilizável? Dimensões zero produziriam uma etiqueta em
        /// branco sem erro nenhum - divisão por zero, <c>-0</c> pontos, e o
        /// operador descobriria que a impressora "não imprimiu".
        /// </summary>
        public bool EhUtilizavel =>
            Modelo.Dpi > 0
            && Modelo.LarguraMm > 0
            && Modelo.AlturaMm > 0
            && Modelo.AlturaLinhaMm > 0
            && Modelo.TamanhoFonteMm > 0
            && PontosUtilizados > 0
            && PontosUtilizadosAltura > 0;

        /// <summary>Resumo para a resposta da API e para a tela de diagnóstico.</summary>
        public object Resumir() => new
        {
            modeloId = Modelo.Id,
            nome = Modelo.Nome,
            tipo = Modelo.Tipo,
            larguraMm = Modelo.LarguraMm,
            alturaMm = Modelo.AlturaMm,
            margemMm = Modelo.MargemMm,
            dpi = Modelo.Dpi,
            pontosLargura = PontosLargura,
            pontosAltura = PontosAltura,
            pontosMargem = PontosMargem,
            caracteresPorLinha = CaracteresPorLinha,
            linhasPorEtiqueta = LinhasPorEtiqueta
        };
    }
}
