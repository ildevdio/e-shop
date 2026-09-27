using System.Text;

namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// Code 128 conjunto B, apenas codificação - a barra é desenhada por quem
    /// recebe a sequência de larguras.
    ///
    /// Existe para o caminho HTML, que é o único dos três sem quem faça a
    /// codificação: a térmica recebe <c>GS k</c> e o ZPL recebe <c>^BC</c>, e
    /// quem mede e desenha é a própria impressora ou o firmware dela. O
    /// navegador não tem impressora: quem entrega barras para o SVG é esta
    /// classe.
    ///
    /// A tabela abaixo é a do padrão Code 128 com os 107 símbolos, transcrita a
    /// partir de duas implementações independentes que concordam em 107 de
    /// 107. O <see cref="ConferirPadrao"/> existe para manter essa concordância
    /// presa por teste: as larguras de cada símbolo somam 11 módulos, têm 6
    /// elementos com 3 barras e 3 espaços, cada largura entre 1 e 4, e nenhum
    /// par de símbolos repete a mesma sequência. Uma vírgula digitada errada
    /// quebra pelo menos um desses quatro, e o teste falha no lugar em vez de a
    /// etiqueta sair pelo correio sem bipar.
    /// </summary>
    public static class CodigoBarras128
    {
        /// <summary>Início do conjunto B.</summary>
        public const int InicioB = 104;

        /// <summary>Fim do símbolo.</summary>
        public const int Fim = 106;

        private const int Modulo = 103;

        /// <summary>
        /// Larguras de cada símbolo, em módulos, na ordem dos valores 0 a 106.
        /// Cada número é a largura de um elemento, alternando barra, espaço,
        /// barra, espaço... começando sempre por barra.
        /// </summary>
        private static readonly int[][] Padroes =
        {
            new[] {2,1,2,2,2,2}, new[] {2,2,2,1,2,2}, new[] {2,2,2,2,2,1}, new[] {1,2,1,2,2,3},
            new[] {1,2,1,3,2,2}, new[] {1,3,1,2,2,2}, new[] {1,2,2,2,1,3}, new[] {1,2,2,3,1,2},
            new[] {1,3,2,2,1,2}, new[] {2,2,1,2,1,3}, new[] {2,2,1,3,1,2}, new[] {2,3,1,2,1,2},
            new[] {1,1,2,2,3,2}, new[] {1,2,2,1,3,2}, new[] {1,2,2,2,3,1}, new[] {1,1,3,2,2,2},
            new[] {1,2,3,1,2,2}, new[] {1,2,3,2,2,1}, new[] {2,2,3,2,1,1}, new[] {2,2,1,1,3,2},
            new[] {2,2,1,2,3,1}, new[] {2,1,3,2,1,2}, new[] {2,2,3,1,1,2}, new[] {3,1,2,1,3,1},
            new[] {3,1,1,2,2,2}, new[] {3,2,1,1,2,2}, new[] {3,2,1,2,2,1}, new[] {3,1,2,2,1,2},
            new[] {3,2,2,1,1,2}, new[] {3,2,2,2,1,1}, new[] {2,1,2,1,2,3}, new[] {2,1,2,3,2,1},
            new[] {2,3,2,1,2,1}, new[] {1,1,1,3,2,3}, new[] {1,3,1,1,2,3}, new[] {1,3,1,3,2,1},
            new[] {1,1,2,3,1,3}, new[] {1,3,2,1,1,3}, new[] {1,3,2,3,1,1}, new[] {2,1,1,3,1,3},
            new[] {2,3,1,1,1,3}, new[] {2,3,1,3,1,1}, new[] {1,1,2,1,3,3}, new[] {1,1,2,3,3,1},
            new[] {1,3,2,1,3,1}, new[] {1,1,3,1,2,3}, new[] {1,1,3,3,2,1}, new[] {1,3,3,1,2,1},
            new[] {3,1,3,1,2,1}, new[] {2,1,1,3,3,1}, new[] {2,3,1,1,3,1}, new[] {2,1,3,1,1,3},
            new[] {2,1,3,3,1,1}, new[] {2,1,3,1,3,1}, new[] {3,1,1,1,2,3}, new[] {3,1,1,3,2,1},
            new[] {3,3,1,1,2,1}, new[] {3,1,2,1,1,3}, new[] {3,1,2,3,1,1}, new[] {3,3,2,1,1,1},
            new[] {3,1,4,1,1,1}, new[] {2,2,1,4,1,1}, new[] {4,3,1,1,1,1}, new[] {1,1,1,2,2,4},
            new[] {1,1,1,4,2,2}, new[] {1,2,1,1,2,4}, new[] {1,2,1,4,2,1}, new[] {1,4,1,1,2,2},
            new[] {1,4,1,2,2,1}, new[] {1,1,2,2,1,4}, new[] {1,1,2,4,1,2}, new[] {1,2,2,1,1,4},
            new[] {1,2,2,4,1,1}, new[] {1,4,2,1,1,2}, new[] {1,4,2,2,1,1}, new[] {2,4,1,2,1,1},
            new[] {2,2,1,1,1,4}, new[] {4,1,3,1,1,1}, new[] {2,4,1,1,1,2}, new[] {1,3,4,1,1,1},
            new[] {1,1,1,2,4,2}, new[] {1,2,1,1,4,2}, new[] {1,2,1,2,4,1}, new[] {1,1,4,2,1,2},
            new[] {1,2,4,1,1,2}, new[] {1,2,4,2,1,1}, new[] {4,1,1,2,1,2}, new[] {4,2,1,1,1,2},
            new[] {4,2,1,2,1,1}, new[] {2,1,2,1,4,1}, new[] {2,1,4,1,2,1}, new[] {4,1,2,1,2,1},
            new[] {1,1,1,1,4,3}, new[] {1,1,1,3,4,1}, new[] {1,3,1,1,4,1}, new[] {1,1,4,1,1,3},
            new[] {1,1,4,3,1,1}, new[] {4,1,1,1,1,3}, new[] {4,1,1,3,1,1}, new[] {1,1,3,1,4,1},
            new[] {1,1,4,1,3,1}, new[] {3,1,1,1,4,1}, new[] {4,1,1,1,3,1}, new[] {2,1,1,4,1,2},
            new[] {2,1,1,2,1,4}, new[] {2,1,1,2,3,2}, new[] {2,3,3,1,1,1,2}
        };

        /// <summary>
        /// O texto é codificável no Code 128-B?
        ///
        /// O conjunto B cobre o ASCII de 32 a 127. Acento e <c>ç</c> ficam de
        /// fora, e isso importa mais do que parece: <c>Produto.CodigoERP</c> é
        /// livre e ninguém impede que alguém cadastre "AÇÚCAR 1KG" como código.
        /// Responder <c>false</c> deixa a tela avisar que aquela etiqueta não é
        /// bipável, em vez de o HTML desenhar barras que leem outra coisa - ou,
        /// pior, de a impressora térmica simplesmente recusar o comando e a
        /// etiqueta sair em branco.
        /// </summary>
        public static bool PodeCodificar(string? texto)
        {
            if (string.IsNullOrEmpty(texto)) return false;
            return texto.All(c => c >= ' ' && c <= '\u007F');
        }

        /// <summary>
        /// Sequência de larguras de elementos - barra, espaço, barra, espaço,
        /// começando por barra - para desenhar o código de barras.
        ///
        /// Devolve <c>null</c> quando o texto não é codificável, para o chamador
        /// tratar o caso em vez de receber uma lista vazia que parece um código
        /// válido sem nenhuma barra.
        /// </summary>
        public static int[]? Simbolos(string? texto)
        {
            if (!PodeCodificar(texto)) return null;

            var valores = new List<int> { InicioB };

            var acumulado = InicioB;
            var posicao = 1;

            foreach (var caractere in texto!)
            {
                var valor = caractere - ' ';
                valores.Add(valor);
                acumulado += valor * posicao;
                posicao++;
            }

            valores.Add(acumulado % Modulo);
            valores.Add(Fim);

            var larguras = new List<int>();
            foreach (var valor in valores)
                larguras.AddRange(Padroes[valor]);

            return larguras.ToArray();
        }

        /// <summary>
        /// Soma dos módulos de um símbolo. Usado no teste que trava a tabela.
        /// </summary>
        public static int ModulosDoSimbolo(int valor) => Padroes[valor].Sum();

        /// <summary>Padrões brutos, para o teste conferir a tabela inteira.</summary>
        public static IReadOnlyList<int[]> Tabela() => Padroes;

        /// <summary>
        /// Confere os invariantes do padrão sobre a tabela embutida.
        ///
        /// Existe porque a tabela é dado, e dado transcrito é dado que um dia
        /// alguém edita. Os quatro invariantes abaixo pegam a vírgula errada:
        /// </summary>
        public static IReadOnlyList<string> ConferirPadrao()
        {
            var problemas = new List<string>();

            if (Padroes.Length != 107)
                problemas.Add($"a tabela tem {Padroes.Length} símbolos, e Code 128 tem 107");

            for (var valor = 0; valor < Padroes.Length; valor++)
            {
                var padrao = Padroes[valor];
                var soma = padrao.Sum();
                var barras = 0;
                for (var i = 0; i < padrao.Length; i += 2) barras++;

                if (valor < Fim)
                {
                    if (soma != 11) problemas.Add($"símbolo {valor}: {soma} módulos, e todo símbolo de dado tem 11");
                    if (padrao.Length != 6) problemas.Add($"símbolo {valor}: {padrao.Length} elementos, e todo símbolo de dado tem 6");
                    if (barras != 3) problemas.Add($"símbolo {valor}: {barras} barras, e todo símbolo de dado tem 3");
                }
                else
                {
                    // O fim é o único símbolo de 7 elementos e 13 módulos.
                    if (soma != 13) problemas.Add($"símbolo de fim: {soma} módulos, e o fim tem 13");
                    if (padrao.Length != 7) problemas.Add($"símbolo de fim: {padrao.Length} elementos, e o fim tem 7");
                    if (barras != 4) problemas.Add($"símbolo de fim: {barras} barras, e o fim tem 4");
                    if (string.Join("", padrao) != "2331112")
                        problemas.Add($"símbolo de fim: {string.Join("", padrao)}, e o fim é 2331112");
                }

                if (padrao.Any(l => l < 1 || l > 4))
                    problemas.Add($"símbolo {valor}: largura fora de 1 a 4");
            }

            var vistos = new Dictionary<string, int>();
            for (var valor = 0; valor < Padroes.Length; valor++)
            {
                var chave = string.Join(",", Padroes[valor]);
                if (vistos.TryGetValue(chave, out var anterior))
                    problemas.Add($"símbolo {valor} tem a mesma sequência do símbolo {anterior}");
                else
                    vistos[chave] = valor;
            }

            return problemas;
        }

        /// <summary>
        /// Sequência de bytes para o comando <c>GS k</c> das térmicas, para
        /// quem preferir enviar já montado. Devolve <c>null</c> quando o texto
        /// não é codificável.
        /// </summary>
        public static byte[]? ComandoEscPos(string? texto, Encoding? codificacao = null)
        {
            if (!PodeCodificar(texto)) return null;

            var dados = (codificacao ?? Encoding.Latin1).GetBytes(texto!);
            var comando = new List<byte> { 0x1D, 0x6B, 0x49, (byte)dados.Length };
            comando.AddRange(dados);
            return comando.ToArray();
        }
    }
}
