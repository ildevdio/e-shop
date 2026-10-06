using System.Net;
using System.Text;

namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// Desenho de uma etiqueta em um destino específico.
    ///
    /// Recebe geometria e conteúdo prontos e não sabe de onde vieram. É a razão
    /// de o layout ser testável sem impressora: os testes do
    /// <see cref="EtiquetaLayoutService"/> e da geometria cobrem o que importa -
    /// o que está na etiqueta e se cabe - e estes três caminhos são conversões.
    /// </summary>
    public interface IEtiquetaRenderer
    {
        /// <summary>Identificador do formato, como aparece na API.</summary>
        string Formato { get; }

        /// <summary>Desenha. Devolve a etiqueta pronta para o destino.</summary>
        object Render(EtiquetaDimensao dimensao, EtiquetaConteudo conteudo, EtiquetaContexto contexto);
    }

    /// <summary>
    /// Quem pediu a etiqueta. Vai impresso nela.
    ///
    /// Uma etiqueta sem a identificação de quem e de onde saiu é papel solto. E
    /// em caso de cliente reclamando de item trocado, "qual etiqueta era a
    /// certa" só se responde olhando o nome de quem colou.
    /// </summary>
    public sealed class EtiquetaContexto
    {
        public string NomeEmpresa { get; init; } = string.Empty;

        public string Telefone { get; init; } = string.Empty;

        public string? CorPrincipal { get; init; }

        /// <summary>Cor da barra do código de barras. Padrão: preto.</summary>
        public string? CorCodigoBarras { get; init; }

        public string DataHora { get; init; } = string.Empty;

        /// <summary>JSON com flags de campos para etiqueta de Expedição.</summary>
        public string? EtiquetaExpedicaoCampos { get; init; }

        /// <summary>JSON com flags de campos para etiqueta de Produto.</summary>
        public string? EtiquetaProdutoCampos { get; init; }
    }

    /// <summary>
    /// Etiqueta em HTML, para o navegador.
    ///
    /// É o caminho que não depende de agente nenhum, e por isso o que fecha a
    /// etapa sem instalar nada na loja. O truque é <c>@page { size: }</c> com as
    /// medidas vindas de <see cref="EtiquetaDimensao"/>: quem manda no tamanho
    /// do papel é o servidor, e a caixa de diálogo de impressão do navegador vai
    /// aparecer já com a geometria certa - desde que a pessoa não troque o
    /// papel para A4, que é sempre uma opção que ninguém desliga.
    ///
    /// O documento é completo e autocontido de propósito: ele vai para dentro de
    /// um <c>iframe</c> via <c>srcdoc</c>, e um iframe não carrega folha de
    /// estilo externa nem repete a autenticação. Tudo inline.
    /// </summary>
    public class EtiquetaHtmlRenderer : IEtiquetaRenderer
    {
        public string Formato => "html";

        public object Render(EtiquetaDimensao dimensao, EtiquetaConteudo conteudo, EtiquetaContexto contexto)
        {
            var modelo = dimensao.Modelo;
            var margem = modelo.MargemMm.ToString(System.Globalization.CultureInfo.InvariantCulture);
            var alturaLinha = modelo.AlturaLinhaMm.ToString(System.Globalization.CultureInfo.InvariantCulture);
            var fonte = modelo.TamanhoFonteMm.ToString(System.Globalization.CultureInfo.InvariantCulture);
            var corBarra = string.IsNullOrWhiteSpace(contexto.CorCodigoBarras) ? "#000" : contexto.CorCodigoBarras!;

            var html = new StringBuilder();
            html.Append("<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">");
            html.Append("<title>").Append(E($"Etiqueta pedido #{conteudo.PedidoId}")).Append("</title>");
            html.Append("<style>");
            html.Append($"@page {{ size: {Invariant(modelo.LarguraMm)}mm {Invariant(modelo.AlturaMm)}mm; margin: 0; }}");
            html.Append("html,body{margin:0;padding:0;}");
            html.Append("* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }");
            html.Append("body { font-family: \"DejaVu Sans Mono\", \"Consolas\", \"Courier New\", monospace; }");
            html.Append(".etiqueta { width: ").Append(Invariant(modelo.LarguraMm)).Append("mm; height: ")
                .Append(Invariant(modelo.AlturaMm)).Append("mm; padding: ").Append(margem).Append("mm; overflow: hidden; display: flex; flex-direction: column; }");
            html.Append(".linha { font-size: ").Append(fonte).Append("mm; line-height: ").Append(alturaLinha).Append("mm; white-space: pre; }");
            html.Append(".titulo { font-weight: 700; text-align: center; }");
            html.Append(".destaque { font-weight: 700; text-align: center; font-size: ").Append(fonte).Append("mm; }");
            html.Append(".codigo { display: block; }");
            html.Append(".sep { border-top: 1px solid #000; height: 0; margin: ").Append(fonte).Append("mm 0; }");
            html.Append(".rodape { margin-top: auto; font-size: ").Append(fonte).Append("mm; text-align: center; }");
            html.Append("</style></head><body>");

            html.Append("<div class=\"etiqueta\">");

            var codigoDesenhado = false;
            foreach (var linha in conteudo.Linhas)
            {
                switch (linha.Papel)
                {
                    case EtiquetaPapel.Titulo:
                        html.Append("<div class=\"linha titulo\">").Append(E(linha.Texto)).Append("</div>");
                        break;

                    case EtiquetaPapel.Destaque:
                        html.Append("<div class=\"linha destaque\">").Append(E(linha.Texto)).Append("</div>");
                        break;

                    case EtiquetaPapel.Separador:
                        html.Append("<div class=\"sep\"></div>");
                        break;

                    case EtiquetaPapel.CodigoBarras:
                        if (codigoDesenhado) break;
                        codigoDesenhado = true;
                        html.Append(SvgCodigoDeBarras(linha.Texto, dimensao, corBarra));
                        break;

                    default:
                        html.Append("<div class=\"linha\">").Append(E(linha.Texto)).Append("</div>");
                        break;
                }
            }

            // Rodapé: de onde saiu. A etiqueta de expedição já é pequena; a de
            // produto é o rolo contínuo, e esta linha é o que identifica a loja
            // quando a etiqueta se solta do pedido no meio da rota.
            if (!string.IsNullOrWhiteSpace(contexto.NomeEmpresa))
                html.Append("<div class=\"rodape\">").Append(E(contexto.NomeEmpresa));
            if (!string.IsNullOrWhiteSpace(contexto.Telefone))
                html.Append(" · ").Append(E(contexto.Telefone));
            if (!string.IsNullOrWhiteSpace(contexto.DataHora))
                html.Append("<br>").Append(E(contexto.DataHora));
            html.Append("</div>");

            html.Append("</div></body></html>");

            return html.ToString();
        }

        /// <summary>
        /// Código de barras em SVG, a partir das larguras calculadas no servidor.
        ///
        /// As barras são desenhadas aqui, mas a matemática fica em
        /// <see cref="CodigoBarras128"/>. Desenhar barras no navegador e
        /// desenhar barras no servidor dariam resultados diferentes, e o errado
        /// seria o do navegador - que é o que a pessoa está olhando quando
        /// confere o pedido.
        /// </summary>
        private static string SvgCodigoDeBarras(string texto, EtiquetaDimensao dimensao, string cor)
        {
            var larguras = CodigoBarras128.Simbolos(texto);
            if (larguras == null || larguras.Length == 0) return string.Empty;

            // Largura de trabalho: a menos as barras de silêncio, que o padrão
            // exige nas duas pontas para o leitor encontrar o início.
            const int silencios = 10;
            var modulos = larguras.Sum();
            var larguraTotal = dimensao.PontosUtilizados;
            var escala = (double)larguraTotal / Math.Max(1, modulos + (silencios * 2));

            // A altura das barras é a mesma altura que o layout reservou para o
            // código, e não um número solto. O layout reserva seis linhas
            // (AlturaDeLinha, papel CodigoBarras); com barra menor sobra papel
            // embaixo, com barra maior as barras invadem a linha seguinte. O
            // ESC/POS mede a mesma coisa em GS v 0, e os dois formatos têm de
            // sair com a mesma barra - quem compara a prévia da tela com o papel
            // nota quando não batem.
            var alturaTotal = dimensao.PontosAlturaLinha * 6;
            var svg = new StringBuilder();
            svg.Append("<svg class=\"codigo\" xmlns=\"http://www.w3.org/2000/svg\" ");
            svg.Append("width=\"").Append(larguraTotal).Append("\" height=\"").Append(alturaTotal).Append("\" ");
            svg.Append("viewBox=\"0 0 ").Append(larguraTotal).Append(' ').Append(alturaTotal).Append("\">");
            svg.Append("<rect width=\"").Append(larguraTotal).Append("\" height=\"").Append(alturaTotal).Append("\" fill=\"#fff\"/>");

            var x = silencios * escala;
            for (var i = 0; i < larguras.Length; i++)
            {
                var largura = larguras[i] * escala;
                if (i % 2 == 0) // par é barra
                    svg.Append("<rect x=\"").Append(Apagar(x)).Append("\" y=\"0\" width=\"").Append(Apagar(largura)).Append("\" height=\"").Append(alturaTotal).Append("\" fill=\"").Append(cor).Append("\"/>");
                x += largura;
            }

            svg.Append("</svg>");
            return svg.ToString();
        }

        private static string Apagar(double valor) => valor.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);

        private static string Invariant(decimal valor) => valor.ToString(System.Globalization.CultureInfo.InvariantCulture);

        private static string E(string? valor) => WebUtility.HtmlEncode(valor ?? string.Empty);
    }

    /// <summary>
    /// Etiqueta em ESC/POS, para impressora térmica de 58 ou 80 mm.
    ///
    /// Todas as medidas saem de <see cref="EtiquetaDimensao"/>: a largura em
    /// colunas vem de <c>CaracteresPorLinha</c>, nunca de "uns 48". O código de
    /// barras, ao contrário, vai como <c>GS k</c> e quem codifica é a
    /// impressora - o que evita trazer a tabela do Code 128 para o caminho
    /// térmico, onde ela não é necessária.
    ///
    /// O texto vai em Latin-1, que é a code page das térmicas. Em UTF-8 um "ç"
    /// viraria dois bytes e a etiqueta sairia com um caractere aleatório no meio
    /// do nome do cliente.
    /// </summary>
    public class EtiquetaEscPosRenderer : IEtiquetaRenderer
    {
        public string Formato => "escpos";

        public object Render(EtiquetaDimensao dimensao, EtiquetaConteudo conteudo, EtiquetaContexto contexto)
        {
            var saida = new List<byte>();

            void Escrever(params byte[] bytes) => saida.AddRange(bytes);
            void Texto(string valor) => saida.AddRange(Encoding.Latin1.GetBytes(valor));

            // ESC @ - inicializa: limpa modo, página e margem. Sem isso, uma
            // etiqueta impressa depois de uma impressão em modo de corte fica
            // desalinhada, e o operador culpa a etiqueta.
            Escrever(0x1B, 0x40);
            // ESC a 0 - margem zero, a que a etiqueta define. As duas margens
            // juntas já tiram tudo que precisa sair da área imprimível.
            Escrever(0x1B, 0x61, 0x00);

            var colunas = dimensao.CaracteresPorLinha;
            var codigoImpresso = false;

            foreach (var linha in conteudo.Linhas)
            {
                switch (linha.Papel)
                {
                    case EtiquetaPapel.Titulo:
                    case EtiquetaPapel.Destaque:
                        // GS ! - fonte B com negrito ligado. O bit de negrito
                        // é o 0x08 do terceiro byte; 0x00 no fim devolve a
                        // fonte normal, senão todas as linhas seguintes saem
                        // em negrito.
                        Escrever(0x1D, 0x21, 0x11);
                        Texto(TextoEtiqueta.Centralizar(linha.Texto, colunas));
                        Escrever(0x0A);
                        Escrever(0x1D, 0x21, 0x00);
                        break;

                    case EtiquetaPapel.Separador:
                        Texto(new string('-', colunas));
                        Escrever(0x0A);
                        break;

                    case EtiquetaPapel.CodigoBarras:
                        if (codigoImpresso) break;
                        codigoImpresso = true;
                        // GS v 0 - altura do código em pontos, medida da
                        // geometria e não um número solto.
                        var alturaCodigo = dimensao.PontosAlturaLinha * 6;
                        var altura = (byte)Math.Clamp(alturaCodigo, 8, 255);
                        Escrever(0x1D, 0x76, 0x30, 0x00, altura);
                        var comando = CodigoBarras128.ComandoEscPos(linha.Texto);
                        if (comando != null) Escrever(comando);
                        Escrever(0x0A);
                        break;

                    default:
                        Texto(TextoEtiqueta.AjustarDireita(linha.Texto, colunas).TrimEnd());
                        Escrever(0x0A);
                        break;
                }
            }

            if (!string.IsNullOrWhiteSpace(contexto.NomeEmpresa))
            {
                Escrever(0x1B, 0x61, 0x01); // centraliza
                Texto(contexto.NomeEmpresa);
                if (!string.IsNullOrWhiteSpace(contexto.Telefone))
                {
                    Escrever(0x0A);
                    Texto(contexto.Telefone);
                }
                Escrever(0x0A);
                Escrever(0x1B, 0x61, 0x00);
            }

            // GS V 0 - avança e corta. Etiqueta contínua não tem de ser
            // recortada a mão no meio da operação.
            Escrever(0x1D, 0x56, 0x00);

            return saida.ToArray();
        }
    }

    /// <summary>
    /// Etiqueta em ZPL, para impressora de rede.
    ///
    /// <c>^PW</c> e <c>^LL</c> recebem as medidas em pontos da
    /// <see cref="EtiquetaDimensao"/>. A largura da etiqueta é o que mais
    /// importa aqui: uma <c>^PW</c> errada imprime a etiqueta pela metade sem
    /// nenhum erro, que é o modo de falha mais caro de uma impressora de rede.
    /// </summary>
    public class EtiquetaZplRenderer : IEtiquetaRenderer
    {
        public string Formato => "zpl";

        public object Render(EtiquetaDimensao dimensao, EtiquetaConteudo conteudo, EtiquetaContexto contexto)
        {
            var m = dimensao.Modelo;
            var zpl = new StringBuilder();

            zpl.Append("^XA\n");
            zpl.Append("^CI28\n"); // UTF-8
            zpl.Append("^LH0,0\n");
            zpl.Append("^PW").Append(dimensao.PontosLargura).Append('\n');
            zpl.Append("^LL").Append(dimensao.PontosAltura).Append('\n');
            zpl.Append("^FO").Append(dimensao.PontosMargem).Append(',').Append(dimensao.PontosMargem).Append('\n');

            var colunas = dimensao.CaracteresPorLinha;
            var y = dimensao.PontosMargem;
            var alturaLinha = dimensao.PontosAlturaLinha;
            var codigoImpresso = false;

            void Campo(string texto, int tamanho, bool negrito, int x)
            {
                // ^A0N - fonte 0. ^FB - quebra por largura, com a largura útil
                // da geometria, para não quebrar antes nem depois da linha
                // térmica. ^FH\ - o dado vai em hexadecimal justamente para o
                // texto poder conter ^ e ~: esses dois são os caracteres que
                // a impressora usa como comando, e ambos cabem no Code 128.
                // Escapar é a diferença entre a impressora ler o dado e a
                // impressora obedecer a ele.
                zpl.Append("^A0N,").Append(tamanho).Append(',').Append(tamanho).Append('\n');
                if (negrito) zpl.Append("^FE\n");
                zpl.Append("^FO").Append(x).Append(',').Append(y).Append('\n');
                zpl.Append("^FB").Append(dimensao.PontosUtilizados).Append(",0,0,L,0\n");
                zpl.Append("^FH\\^FD").Append(DadoZpl(texto)).Append("^FS\n");
            }

            foreach (var linha in conteudo.Linhas)
            {
                switch (linha.Papel)
                {
                    case EtiquetaPapel.Titulo:
                    case EtiquetaPapel.Destaque:
                        Campo(TextoEtiqueta.Centralizar(linha.Texto, colunas), dimensao.PontosFonte, true, dimensao.PontosMargem);
                        y += alturaLinha * EtiquetaDimensao.AlturaDeLinha(linha.Papel);
                        break;

                    case EtiquetaPapel.Separador:
                        zpl.Append("^FO").Append(dimensao.PontosMargem).Append(',').Append(y).Append('\n');
                        zpl.Append("^GB").Append(dimensao.PontosUtilizados).Append(",2,2,B,0^FS\n");
                        y += alturaLinha;
                        break;

                    case EtiquetaPapel.CodigoBarras:
                        if (codigoImpresso) break;
                        codigoImpresso = true;
                        // ^BY2,2,altura - módulo 2, razão 2.0, altura da
                        // geometria. ^BCN - Code 128, com o dado e a legenda.
                        // O dado também vai escapado, e aqui isso é obrigatório
                        // e não apenas cuidadoso: um código com ^ dentro é
                        // aceito pelo Code 128, e solto no ^FD a impressora lê
                        // o que vem depois como comando - a etiqueta sai com o
                        // código de outro produto e nenhum erro aparece.
                        var alturaCodigo = alturaLinha * 6;
                        zpl.Append("^BY2,2,").Append(alturaCodigo).Append('\n');
                        zpl.Append("^FO").Append(dimensao.PontosMargem).Append(',').Append(y).Append('\n');
                        zpl.Append("^BCN,").Append(alturaCodigo).Append(",N,N\n");
                        zpl.Append("^FH\\^FD").Append(DadoZpl(linha.Texto)).Append("^FS\n");
                        y += alturaCodigo + alturaLinha;
                        break;

                    default:
                        Campo(linha.Texto, dimensao.PontosFonte, false, dimensao.PontosMargem);
                        y += alturaLinha;
                        break;
                }
            }

            if (!string.IsNullOrWhiteSpace(contexto.NomeEmpresa))
            {
                zpl.Append("^FO").Append(dimensao.PontosMargem).Append(',').Append(Math.Max(y, dimensao.PontosAltura - (alturaLinha * 2))).Append('\n');
                zpl.Append("^A0N,").Append(dimensao.PontosFonte).Append(',').Append(dimensao.PontosFonte).Append('\n');
                zpl.Append("^FB").Append(dimensao.PontosUtilizados).Append(",0,0,C,0\n");
                zpl.Append("^FH\\^FD").Append(DadoZpl(contexto.NomeEmpresa)).Append("^FS\n");
            }

            zpl.Append("^XZ");
            return zpl.ToString();
        }

        /// <summary>
        /// Prepara um texto para ir dentro de <c>^FD</c>.
        ///
        /// ZPL não tem escape para o próprio delimitador de campo: um <c>^</c>
        /// solto no dado abre um comando, e o <c>~</c> idem. A saída é dizer que
        /// o campo é hexadecimal, com <c>^FH\</c>, e escrever os três caracteres
        /// problemáticos como <c>\hh</c>.
        ///
        /// A ordem importa. A barra invertida é o próprio indicador, então tem
        /// de ser trocada primeiro; trocar depois transformaria as barras que
        /// este método acabou de escrever em <c>\5C</c> de novo.
        ///
        /// Trocar <c>^</c> e <c>~</c> por espaço parece uma saída e não é. Na
        /// etiqueta de expedição apagaria parte do nome em silêncio, e no
        /// código de barras apagaria parte do código - o bip do conferente leria
        /// outra coisa, e o papel declararia um produto que não é o do pedido.
        /// </summary>
        private static string DadoZpl(string texto) => texto
            .Replace("\\", "\\5C")
            .Replace("^", "\\5E")
            .Replace("~", "\\7E");
    }
}
