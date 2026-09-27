using System.Globalization;
using System.Text;

namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// Ajuste de texto às dimensões da etiqueta.
    ///
    /// Existe separado do <see cref="EtiquetaDimensao"/> porque quebrar linha e
    /// decidir o que fazer quando não cabe é uma decisão de conteúdo, e os três
    /// renderizadores precisam tomar a mesma. Se o HTML encolhesse a fonte para
    /// o endereço caber e a térmica cortasse, o operador veria duas etiquetas
    /// diferentes para o mesmo pedido - e a da térmica seria a que some na
    /// dobra do papel.
    /// </summary>
    public static class TextoEtiqueta
    {
        /// <summary>
        /// Quebra o texto em linhas de até <paramref name="colunas"/>, sem
        /// perder nada: uma palavra mais longa que a linha vira linha própria.
        ///
        /// A quebra é por palavra, e não por caractere, porque cortar
        /// "Avenida" no meio produz um endereço que o motoboy não consegue ler
        /// e que ninguém percebe que está errado.
        /// </summary>
        public static List<string> Envolver(string? texto, int colunas)
        {
            var linhas = new List<string>();
            if (string.IsNullOrWhiteSpace(texto)) return linhas;

            if (colunas < 1) colunas = 1;

            foreach (var paragrafo in texto.Replace("\r\n", "\n").Split('\n'))
            {
                var limpa = paragrafo.Trim();
                if (limpa.Length == 0)
                {
                    linhas.Add(string.Empty);
                    continue;
                }

                var atual = new StringBuilder();
                foreach (var palavra in limpa.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                {
                    // Palavra sozinha maior que a linha: não há como quebrá-la sem
                    // destruir a informação, então ela ocupa a linha inteira e
                    // o aviso de estouro fica por conta de quem chamou.
                    if (palavra.Length > colunas)
                    {
                        if (atual.Length > 0) { linhas.Add(atual.ToString()); atual.Clear(); }
                        linhas.Add(palavra);
                        continue;
                    }

                    var tentativa = atual.Length == 0 ? palavra : atual + " " + palavra;
                    if (tentativa.Length > colunas)
                    {
                        linhas.Add(atual.ToString());
                        atual.Clear();
                        atual.Append(palavra);
                    }
                    else
                    {
                        atual.Clear();
                        atual.Append(tentativa);
                    }
                }

                if (atual.Length > 0) linhas.Add(atual.ToString());
            }

            return linhas;
        }

        /// <summary>
        /// Corta o texto para <paramref name="colunas"/> marcando o corte.
        ///
        /// Só é usado onde não há alternativa - endereço de tamanho fixo, nome de
        /// produto. Todo corte vira uma linha de aviso, porque texto cortado em
        /// silêncio é o defeito que a etiqueta não pode ter.
        /// </summary>
        public static string? Cortar(string? texto, int colunas)
        {
            if (string.IsNullOrEmpty(texto)) return null;
            if (texto.Length <= colunas) return texto;

            // O reticências ocupa um caractere: sem descontar, o resultado fica
            // com colunas + 1 e transborda a linha - que é justamente o defeito
            // que a linha curta está tentando evitar.
            if (colunas <= 1) return texto.Substring(0, 1);
            return texto.Substring(0, colunas - 1) + "…";
        }

        /// <summary>Centraliza, preenchendo com espaços até <paramref name="colunas"/>.</summary>
        public static string Centralizar(string texto, int colunas)
        {
            if (texto.Length >= colunas) return texto;
            var esquerda = (colunas - texto.Length) / 2;
            return new string(' ', esquerda) + texto;
        }

        /// <summary>Preenche à direita com espaços - usado por colunas lado a lado.</summary>
        public static string AjustarDireita(string texto, int colunas)
            => texto.Length >= colunas ? texto : texto.PadRight(colunas);

        /// <summary>
        /// Duas colunas lado a lado, com um espaço entre elas.
        ///
        /// A largura de cada coluna vem da geometria, nunca do
        /// <c>string.Length</c> do conteúdo: um nome com acento ocupa o mesmo
        /// espaço que um sem, e medir a string daria largura diferente para
        /// linhas que precisam alinhar.
        /// </summary>
        public static string Lado(string esquerda, string direita, int larguraEsquerda, int larguraDireita)
        {
            var e = AjustarDireita(esquerda, larguraEsquerda);
            var d = AjustarDireita(direita, larguraDireita);
            return (e + " " + d).TrimEnd();
        }

        /// <summary>Reais no formato brasileiro, que é o que o operador espera ver.</summary>
        public static string Dinheiro(decimal valor) => valor.ToString("C2", new CultureInfo("pt-BR"));

        /// <summary>Quantidade sem casas decimais quando é inteira.</summary>
        public static string Quantidade(decimal quantidade)
            => quantidade == decimal.Truncate(quantidade)
                ? decimal.Truncate(quantidade).ToString("0", new CultureInfo("pt-BR"))
                : quantidade.ToString("0.###", new CultureInfo("pt-BR"));

        /// <summary>Quilos com até três casas, sem o ",00" à toa.</summary>
        public static string Quilos(decimal peso)
            => peso <= 0
                ? string.Empty
                : peso.ToString("0.###", new CultureInfo("pt-BR")) + " kg";

        /// <summary>
        /// CEP no formato dos correios. O snapshot do pedido já vem com máscara
        /// ou sem; a etiqueta é o lugar onde o CEP precisa estar legível, e um
        /// CEP sem máscara na etiqueta é o que o motoboy digita errado.
        /// </summary>
        public static string Cep(string? cep)
        {
            var apenas = new string((cep ?? string.Empty).Where(char.IsDigit).ToArray());
            if (apenas.Length != 8) return cep ?? string.Empty;
            return $"{apenas.Substring(0, 5)}-{apenas.Substring(5, 3)}";
        }
    }
}
