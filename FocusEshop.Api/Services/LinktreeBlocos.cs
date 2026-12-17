using System.Text.Json;
using System.Text.RegularExpressions;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Blocos da página de links (Linktree).
    ///
    /// A página de links já existia como uma coluna de texto com JSON dentro
    /// (<c>ConfiguracaoSistema.LinksBio</c>) e nada validava esse texto: o
    /// <c>PUT</c> gravava qualquer string e a página pública fazia
    /// <c>JSON.parse</c> num <c>catch</c> que só escrevia no console. Um JSON
    /// inválido deixava a página em branco sem avisar ninguém. Esta classe é o
    /// lugar onde esse texto passa a ter regras, e as regras valem para o
    /// servidor inteiro, não só para o formulário que as produziu.
    ///
    /// <para><b>Formato.</b> Um array JSON de objetos, cada um com
    /// <c>tipo</c> ("link" ou "filial"). A ausência de <c>tipo</c> significa
    /// "link": foi assim que o sistema nasceu, e o formato antigo continua
    /// válido sem migração e sem backfill. A propriedade desconhecida é
    /// ignorada em vez de recusada, para que um campo novo adicionado no
    /// futuro não invalide a página de ninguém que ainda roda a versão
    /// anterior.</para>
    ///
    /// <para><b>Por que não uma tabela.</b> Uma tabela de blocos seria um
    /// sistema paralelo ao que já funciona, exigiria migração e backfill, e
    /// trocaria reordenação por coluna <c>Ordem</c> uma coisa que o array já
    /// resolve. A extensão continua aberta pelo <c>tipo</c>: um tipo novo é
    /// uma linha nesta classe e um caso no renderizador.</para>
    /// </summary>
    public static class LinktreeBlocos
    {
        /// <summary>Link comum: título, URL e ícone opcional.</summary>
        public const string TipoLink = "link";

        /// <summary>
        /// Lista as outras filiais do grupo. Não leva URL: o destino é
        /// resolvido pela página pública, que é a única que sabe o slug de
        /// cada loja.
        /// </summary>
        public const string TipoFilial = "filial";

        public const int MaximoBlocos = 30;
        public const int MaximoTitulo = 80;
        public const int MaximoUrl = 300;

        /// <summary>
        /// 12 unidades de código, não bytes: um emoji de família é uma
        /// sequência de 7 code points unidos por ZWJ e passaria de 4 bytes sem
        /// chegar perto de 12.
        /// </summary>
        public const int MaximoIcone = 12;

        /// <summary>
        /// Teto só de tamanho para a aparência. A forma não é validada aqui de
        /// propósito: o <c>parseLinktreeAparencia</c> do front já cai no padrão
        /// quando não entende um campo, e uma cor errada não faz mal a ninguém
        /// — ao contrário de um <c>href</c>, que é por isso que os links são
        /// validados campo a campo.
        /// </summary>
        public const int MaximoAparencia = 4000;

        /// <summary>
        /// Esquemas aceitos numa URL de link. A lista é explícita porque o
        /// destino vai cru para o <c>href</c> de uma página pública: sem
        /// allowlist, "javascript:" e "data:" passariam como se fossem um link
        /// comum. Não é o navegador que segura isso aqui.
        /// </summary>
        private static readonly string[] EsquemasAceitos = { "http", "https", "mailto", "tel" };

        private static readonly Regex ComecaComEsquema =
            new(@"^[a-zA-Z][a-zA-Z0-9+.\-]*:", RegexOptions.Compiled);

        private static readonly Regex SomenteEspacos = new(@"^\s*$", RegexOptions.Compiled);

        public sealed class Bloco
        {
            public string Tipo { get; set; } = TipoLink;
            public string Titulo { get; set; } = string.Empty;
            public string Url { get; set; } = string.Empty;
            public string? Icone { get; set; }
        }

        public sealed class Resultado
        {
            public bool Valido { get; set; }

            /// <summary>
            /// <c>false</c> quando a loja nunca configurou a página. Isso é
            /// diferente de ter configurado vazio, e a diferença aparece para o
            /// cliente: sem configuração a página mostra o link padrão para a
            /// loja; com uma lista vazia mostra que a lista está vazia, em vez
            /// de inventar um link que o comerciante não pediu.
            /// </summary>
            public bool Configurado { get; set; }

            /// <summary>JSON normalizado para gravar. <c>null</c> quando não configurado.</summary>
            public string? JsonNormalizado { get; set; }

            public List<string> Erros { get; set; } = new();
        }

        /// <summary>
        /// Valida e normaliza o texto gravado na configuração.
        /// </summary>
        public static Resultado Validar(string? bruto)
        {
            var resultado = new Resultado();

            if (bruto == null || SomenteEspacos.IsMatch(bruto))
            {
                // Nunca configurado. Não é erro: a loja pode não usar a página.
                resultado.Valido = true;
                return resultado;
            }

            JsonDocument documento;
            try
            {
                documento = JsonDocument.Parse(bruto);
            }
            catch (JsonException)
            {
                resultado.Erros.Add("A configuração dos links não é um JSON válido. Isso costuma acontecer quando um texto colado ocupa a lugar de aspas ou vírgulas.");
                return resultado;
            }

            using (documento)
            {
                if (documento.RootElement.ValueKind != JsonValueKind.Array)
                {
                    resultado.Erros.Add("A configuração dos links precisa ser uma lista entre colchetes [ ].");
                    return resultado;
                }

                var blocos = new List<Bloco>();
                var indice = 0;

                foreach (var elemento in documento.RootElement.EnumerateArray())
                {
                    indice++;
                    ValidarElemento(elemento, indice, blocos, resultado);
                }

                if (resultado.Erros.Count > 0)
                    return resultado;

                if (blocos.Count > MaximoBlocos)
                {
                    resultado.Erros.Add($"A página aceita no máximo {MaximoBlocos} links. Foram enviados {blocos.Count}.");
                    return resultado;
                }

                // No máximo um bloco de filiais. Dois blocos desenhariam a
                // mesma lista duas vezes na mesma página, e ninguém configura
                // isso de propósito.
                var filiais = blocos.FindAll(b => b.Tipo == TipoFilial).Count;
                if (filiais > 1)
                {
                    resultado.Erros.Add("A página pode ter um único bloco de filiais.");
                    return resultado;
                }

                resultado.Valido = true;
                resultado.Configurado = true;
                resultado.JsonNormalizado = Serializar(blocos);
                return resultado;
            }
        }

        private static void ValidarElemento(
            JsonElement elemento,
            int indice,
            List<Bloco> blocos,
            Resultado resultado)
        {
            var quem = $"Link {indice}";

            if (elemento.ValueKind != JsonValueKind.Object)
            {
                resultado.Erros.Add($"{quem}: cada item precisa ser um objeto com título e endereço.");
                return;
            }

            var tipo = elemento.TryGetProperty("tipo", out var elementoTipo) && elementoTipo.ValueKind == JsonValueKind.String
                ? (elementoTipo.GetString() ?? string.Empty).Trim().ToLowerInvariant()
                : TipoLink;

            if (tipo != TipoLink && tipo != TipoFilial)
            {
                resultado.Erros.Add($"{quem}: tipo \"{tipo}\" desconhecido. Use \"{TipoLink}\" ou \"{TipoFilial}\".");
                return;
            }

            var bloco = new Bloco { Tipo = tipo };

            if (elemento.TryGetProperty("icone", out var elementoIcone) && elementoIcone.ValueKind == JsonValueKind.String)
            {
                var icone = elementoIcone.GetString()!.Trim();
                if (icone.Length > MaximoIcone)
                {
                    resultado.Erros.Add($"{quem}: o ícone tem {icone.Length} caracteres e o limite é {MaximoIcone}.");
                    return;
                }

                bloco.Icone = icone.Length == 0 ? null : icone;
            }

            if (tipo == TipoFilial)
            {
                // Título opcional: a lista de filiais já se explica sozinha.
                bloco.Titulo = elemento.TryGetProperty("titulo", out var elementoTituloFilial) && elementoTituloFilial.ValueKind == JsonValueKind.String
                    ? elementoTituloFilial.GetString()!.Trim()
                    : string.Empty;

                if (bloco.Titulo.Length > MaximoTitulo)
                {
                    resultado.Erros.Add($"{quem}: o título tem {bloco.Titulo.Length} caracteres e o limite é {MaximoTitulo}.");
                    return;
                }

                blocos.Add(bloco);
                return;
            }

            bloco.Titulo = elemento.TryGetProperty("titulo", out var elementoTitulo) && elementoTitulo.ValueKind == JsonValueKind.String
                ? elementoTitulo.GetString()!.Trim()
                : string.Empty;

            if (bloco.Titulo.Length == 0)
            {
                resultado.Erros.Add($"{quem}: falta o título, que é o texto que o cliente vê no botão.");
                return;
            }

            if (bloco.Titulo.Length > MaximoTitulo)
            {
                resultado.Erros.Add($"{quem}: o título tem {bloco.Titulo.Length} caracteres e o limite é {MaximoTitulo}.");
                return;
            }

            var url = elemento.TryGetProperty("url", out var elementoUrl) && elementoUrl.ValueKind == JsonValueKind.String
                ? elementoUrl.GetString()!.Trim()
                : string.Empty;

            if (url.Length == 0)
            {
                resultado.Erros.Add($"{quem}: falta o endereço.");
                return;
            }

            if (url.Length > MaximoUrl)
            {
                resultado.Erros.Add($"{quem}: o endereço tem {url.Length} caracteres e o limite é {MaximoUrl}.");
                return;
            }

            if (!UrlPermitida(url, out var erroUrl))
            {
                resultado.Erros.Add($"{quem}: {erroUrl}");
                return;
            }

            bloco.Url = url;
            blocos.Add(bloco);
        }

        /// <summary>
        /// Decide se uma URL pode virar <c>href</c>. Caminho relativo e
        /// esquemas de allowlist passam; o resto é recusado com um motivo
        /// escrito para quem não é da área.
        /// </summary>
        public static bool UrlPermitida(string url, out string? erro)
        {
            erro = null;

            if (string.IsNullOrWhiteSpace(url))
            {
                erro = "falta o endereço.";
                return false;
            }

            var valor = url.Trim();

            // "//exemplo.com" é caminho relativo na aparência, mas o navegador
            // lê como protocolo relativo e sai do site. O "/" inicial exige
            // barra única para continuar significando "dentro da minha loja".
            if (valor.StartsWith("/", StringComparison.Ordinal))
            {
                if (valor.StartsWith("//", StringComparison.Ordinal))
                {
                    erro = "endereço começando com \"//\" sai do site. Use \"https://\" na frente.";
                    return false;
                }

                return true;
            }

            var correspondencia = ComecaComEsquema.Match(valor);
            if (!correspondencia.Success)
            {
                erro = "endereço sem \"https://\". Escreva o endereço completo, como em \"https://wa.me/5511999999999\".";
                return false;
            }

            var esquema = correspondencia.Groups[0].Value[..^1].ToLowerInvariant();
            if (Array.IndexOf(EsquemasAceitos, esquema) >= 0)
                return true;

            erro = $"endereço começando com \"{esquema}:\" não é permitido. Use http, https, mailto, tel ou um caminho interno como \"/minha-loja/commerce\".";
            return false;
        }

        /// <summary>
        /// Grava só o que cada tipo usa. Um bloco "filial" não leva "url" e um
        /// "link" sem ícone não leva "icone": o JSON normalizado é o que vai
        /// ficar no banco e ser lido em público, e campo vazio ali é ruído.
        /// </summary>
        private static string Serializar(List<Bloco> blocos)
        {
            var buffer = new System.IO.MemoryStream();
            using (var writer = new Utf8JsonWriter(buffer))
            {
                writer.WriteStartArray();
                foreach (var bloco in blocos)
                {
                    writer.WriteStartObject();
                    writer.WriteString("tipo", bloco.Tipo);
                    if (bloco.Titulo.Length > 0)
                        writer.WriteString("titulo", bloco.Titulo);
                    if (bloco.Tipo == TipoLink)
                        writer.WriteString("url", bloco.Url);
                    if (!string.IsNullOrEmpty(bloco.Icone))
                        writer.WriteString("icone", bloco.Icone);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            }

            return System.Text.Encoding.UTF8.GetString(buffer.ToArray());
        }
    }
}
