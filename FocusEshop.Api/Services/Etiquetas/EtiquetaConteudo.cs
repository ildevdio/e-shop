namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// O papel de uma linha dentro da etiqueta. Não é decoração: o renderizador
    /// precisa saber para dar a altura certa a cada linha, e a interface precisa
    /// saber o que é endereço e o que é observação.
    /// </summary>
    public enum EtiquetaPapel
    {
        /// <summary>Cabeçalho - o que a etiqueta é.</summary>
        Titulo,

        /// <summary>Número do pedido, código do produto. O que se procura.</summary>
        Destaque,

        /// <summary>Endereço, nome, quantidade. O que se lê.</summary>
        Corpo,

        /// <summary>Código de barras. Reservado à altura da imagem.</summary>
        CodigoBarras,

        /// <summary>Linha divisória.</summary>
        Separador
    }

    /// <summary>
    /// Uma linha de etiqueta já pronta: o texto e o papel dela.
    ///
    /// O layout entrega isto, e os três renderizadores consomem a mesma lista.
    /// Nenhum renderizador decide o que entra na etiqueta - se o HTML mostra uma
    /// linha e o ESC/POS não, é porque o HTML decidiu, e isso é um defeito de
    /// layout, não de renderização.
    /// </summary>
    public sealed class EtiquetaLinha
    {
        public EtiquetaPapel Papel { get; }

        public string Texto { get; }

        public EtiquetaLinha(EtiquetaPapel papel, string texto)
        {
            Papel = papel;
            Texto = texto;
        }

        public static EtiquetaLinha Titulo(string texto) => new(EtiquetaPapel.Titulo, texto);

        public static EtiquetaLinha Destaque(string texto) => new(EtiquetaPapel.Destaque, texto);

        public static EtiquetaLinha Corpo(string texto) => new(EtiquetaPapel.Corpo, texto);

        public static EtiquetaLinha Codigo(string texto) => new(EtiquetaPapel.CodigoBarras, texto);

        public static EtiquetaLinha Separador() => new(EtiquetaPapel.Separador, string.Empty);
    }

    /// <summary>
    /// Conteúdo de uma etiqueta: as linhas, o código de barras e o que ficou
    /// para trás na montagem.
    ///
    /// <see cref="Problemas"/> e <see cref="Avisos"/> existem porque o defeito
    /// mais caro de uma etiqueta é o silencioso. Endereço que não cabe é cortado,
    /// a metade some, e o motoboy não encontra o lugar - sem nenhum erro em
    /// lugar nenhum. O layout conta o que ficou de fora e a resposta da API
    /// carrega isso para a tela avisar o operador.
    /// </summary>
    public sealed class EtiquetaConteudo
    {
        public string Tipo { get; init; } = "Produto";

        public int PedidoId { get; init; }

        public int ItemPedidoId { get; init; }

        /// <summary>
        /// Código de barras impresso. Vem do snapshot do item, não do produto
        /// atual: ver <see cref="Models.ItemPedido.CodigoBarras"/>.
        /// </summary>
        public string? CodigoBarras { get; init; }

        /// <summary>
        /// O código cabe no Code 128-B (ASCII imprimível). Quando falso, os
        /// renderizadores de térmica passam o texto para a impressora e ela
        /// decide; o HTML, que não tem quem codifique, mostra o texto e diz
        /// que não é bipável em vez de desenhar barras que não bipam.
        /// </summary>
        public bool CodigoBarrasCodificavel { get; init; }

        public IReadOnlyList<EtiquetaLinha> Linhas { get; init; } = Array.Empty<EtiquetaLinha>();

        /// <summary>
        /// Quantos problemas a montagem desta etiqueta encontrou.
        ///
        /// Não é só texto cortado. Um produto que saiu do cadastro, um endereço
        /// sem número e um CEP em branco contam aqui do mesmo jeito, porque para
        /// o operador o que importa é o mesmo: saiu papel, e ele precisa saber
        /// que algo nele não está direito. O motivo de cada um está em
        /// <see cref="Avisos"/>; este número é a contagem, não a explicação.
        /// </summary>
        public int Problemas { get; init; }

        /// <summary>Altura total em linhas de texto, já contando o papel de cada uma.</summary>
        public int AlturaEmLinhas { get; init; }

        /// <summary>Observações legíveis, para a tela mostrar junto da etiqueta.</summary>
        public IReadOnlyList<string> Avisos { get; init; } = Array.Empty<string>();
    }
}
