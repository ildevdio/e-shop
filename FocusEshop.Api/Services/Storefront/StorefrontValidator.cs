using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace FocusEshop.Api.Services.Storefront
{
    /// <summary>
    /// Valida o JSON do editor de loja no servidor.
    ///
    /// O cliente já valida, mas o endpoint aceita qualquer sessão autenticada:
    /// não pode gravar estrutura arbitrária, tipos de seção inventados nem
    /// valores fora dos limites que o editor oferece. O JSON é tratado como
    /// dado opaco - nada aqui é executado.
    /// </summary>
    public static class StorefrontValidator
    {
        /// <summary>Versão mais nova de schema que este servidor entende aceitar.</summary>
        public const int VersaoMaximaSuportada = 100;

        /// <summary>Tipos de seção aceitos - espelha StorefrontSectionType do front.</summary>
        private static readonly string[] TiposSecao =
        {
            "header", "hero", "ticker", "categories", "featured_products", "product_grid",
            "promo_banner", "benefits", "brands", "footer"
        };

        /// <summary>Ids de tema aceitos - espelha StorefrontThemeId do front.</summary>
        private static readonly string[] Temas = { "claro", "wild", "pop", "luxury", "natural" };

        /// <summary>Fontes conhecidas - espelha FONTES_ECOMMERCE do front.</summary>
        private static readonly string[] Fontes =
        {
            "classica", "moderna", "redonda", "serifa", "condensada", "minimalista"
        };

        /// <summary>Opções fechadas da identidade visual.</summary>
        private static readonly Dictionary<string, string[]> OpcoesIdentidade = new()
        {
            ["titleSize"] = new[] { "sm", "md", "lg" },
            ["bodySize"] = new[] { "sm", "md", "lg" },
            ["lineHeight"] = new[] { "tight", "normal", "relaxed" },
            ["radius"] = new[] { "none", "sm", "md", "lg", "full" },
            ["buttonStyle"] = new[] { "solid", "outline", "soft" },
            ["shadow"] = new[] { "none", "soft", "strong" },
            ["spacing"] = new[] { "compact", "normal", "comfortable" },
            ["contentWidth"] = new[] { "narrow", "normal", "wide" },
            ["cardStyle"] = new[] { "flat", "bordered", "elevated" },
            ["productImageRatio"] = new[] { "1:1", "4:5", "3:4" },
        };

        private const int MaxPaginas = 10;
        private const int MaxSecoesPorPagina = 50;
        private const int MaxAjustesPorSecao = 40;
        private const int MaxItensEmLista = 50;
        private const int MaxTexto = 2000;

        public static string? Validate(string json)
        {
            JsonDocument doc;
            try
            {
                doc = JsonDocument.Parse(json);
            }
            catch (JsonException)
            {
                return "Configuração visual inválida (JSON malformado).";
            }

            using (doc)
            {
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object)
                    return "Configuração visual inválida.";

                if (root.TryGetProperty("schemaVersion", out var versao))
                {
                    if (versao.ValueKind != JsonValueKind.Number ||
                        !versao.TryGetInt32(out var numero) ||
                        numero <= 0 ||
                        numero > VersaoMaximaSuportada)
                        return "Versão de configuração visual inválida.";
                }

                if (root.TryGetProperty("theme", out var tema))
                {
                    if (tema.ValueKind != JsonValueKind.String || !Temas.Contains(tema.GetString()))
                        return "Tema inválido. Use claro, wild, pop, luxury ou natural.";
                }

                if (root.TryGetProperty("identity", out var ident))
                {
                    if (ident.ValueKind != JsonValueKind.Object)
                        return "Identidade visual inválida.";

                    var erroIdentidade = ValidarIdentidade(ident);
                    if (erroIdentidade != null) return erroIdentidade;
                }

                if (root.TryGetProperty("pages", out var pages))
                {
                    if (pages.ValueKind != JsonValueKind.Object)
                        return "Páginas inválidas.";

                    if (pages.EnumerateObject().Count() > MaxPaginas)
                        return "Número de páginas acima do limite.";

                    foreach (var page in pages.EnumerateObject())
                    {
                        if (page.Value.ValueKind != JsonValueKind.Object ||
                            !page.Value.TryGetProperty("sections", out var secoesPagina) ||
                            secoesPagina.ValueKind != JsonValueKind.Array)
                            return $"Página '{page.Name}' inválida.";

                        if (secoesPagina.GetArrayLength() > MaxSecoesPorPagina)
                            return $"Página '{page.Name}' tem seções demais.";

                        foreach (var secao in secoesPagina.EnumerateArray())
                        {
                            if (secao.ValueKind != JsonValueKind.Object ||
                                !secao.TryGetProperty("type", out var tipo) ||
                                tipo.ValueKind != JsonValueKind.String ||
                                !TiposSecao.Contains(tipo.GetString()))
                                return "Seção inválida na configuração visual.";

                            if (secao.TryGetProperty("id", out var id) &&
                                (id.ValueKind != JsonValueKind.String || (id.GetString()?.Length ?? 0) > 100))
                                return "Identificador de seção inválido.";

                            if (secao.TryGetProperty("enabled", out var ativa) &&
                                ativa.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
                                return "Estado da seção inválido.";

                            if (!secao.TryGetProperty("settings", out var cfg)) continue;
                            if (cfg.ValueKind != JsonValueKind.Object)
                                return "Configuração de seção inválida.";

                            if (cfg.EnumerateObject().Count() > MaxAjustesPorSecao)
                                return "Configuração de seção grande demais.";

                            foreach (var item in cfg.EnumerateObject())
                            {
                                if (!PrimitivoOuListaSimples(item.Value))
                                    return $"Valor inválido em settings.{item.Name}.";
                                if (item.Value.ValueKind == JsonValueKind.String &&
                                    (item.Value.GetString()?.Length ?? 0) > MaxTexto)
                                    return $"Texto longo demais em settings.{item.Name}.";
                                if (item.Value.ValueKind == JsonValueKind.Array &&
                                    item.Value.GetArrayLength() > MaxItensEmLista)
                                    return $"Lista longa demais em settings.{item.Name}.";
                            }
                        }
                    }
                }
            }

            return null;
        }

        private static string? ValidarIdentidade(JsonElement ident)
        {
            foreach (var prop in ident.EnumerateObject())
            {
                if (prop.Name.EndsWith("Color", StringComparison.OrdinalIgnoreCase))
                {
                    if (prop.Value.ValueKind != JsonValueKind.String || !CorValida(prop.Value.GetString() ?? ""))
                        return $"Cor inválida em identity.{prop.Name}.";
                    continue;
                }

                if (OpcoesIdentidade.TryGetValue(prop.Name, out var opcoes))
                {
                    if (prop.Value.ValueKind != JsonValueKind.String || !opcoes.Contains(prop.Value.GetString()))
                        return $"Valor inválido em identity.{prop.Name}.";
                    continue;
                }

                if (prop.Name is "headingFont" or "bodyFont")
                {
                    if (prop.Value.ValueKind != JsonValueKind.String || !Fontes.Contains(prop.Value.GetString()))
                        return $"Fonte desconhecida em identity.{prop.Name}.";
                    continue;
                }

                if (prop.Name is "titleWeight" or "bodyWeight")
                {
                    if (prop.Value.ValueKind != JsonValueKind.Number ||
                        !prop.Value.TryGetInt32(out var peso) ||
                        peso < 100 || peso > 900)
                        return $"Peso tipográfico inválido em identity.{prop.Name}.";
                }
            }

            return null;
        }

        /// <summary>
        /// Aceita hex (#rgb/#rrggbb/#rrggbbaa) ou rgb()/rgba() com canais 0-255
        /// e alfa 0-1. A borda translúcida da vitrine usa rgba por padrão, então
        /// restringir a hex recusaria a própria configuração que o sistema gera.
        /// </summary>
        private static bool CorValida(string valor)
        {
            if (Regex.IsMatch(valor, @"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")) return true;

            var m = Regex.Match(valor, @"^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\d(?:\.\d+)?)\s*)?\)$");
            if (!m.Success) return false;
            for (var i = 1; i <= 3; i++)
                if (int.Parse(m.Groups[i].Value, CultureInfo.InvariantCulture) > 255) return false;
            return !m.Groups[4].Success ||
                   double.Parse(m.Groups[4].Value, CultureInfo.InvariantCulture) <= 1;
        }

        /// <summary>
        /// Aceita primitivos, listas de primitivos e listas de objetos rasos.
        ///
        /// A segunda forma existe porque alguns ajustes tipados são listas de
        /// itens (ex.: diferenciais da seção de benefícios: ícone, título e
        /// texto). O objeto do item só pode conter primitivos - nada de
        /// aninhamento livre -, então continua sendo um formato fechado.
        /// </summary>
        private static bool PrimitivoOuListaSimples(JsonElement el) => el.ValueKind switch
        {
            JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False or JsonValueKind.Null => true,
            JsonValueKind.Array => el.GetArrayLength() <= MaxItensEmLista && el.EnumerateArray().All(ItemDeLista),
            _ => false,
        };

        private static bool ItemDeLista(JsonElement el) => el.ValueKind switch
        {
            JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False or JsonValueKind.Null => true,
            JsonValueKind.Object => el.EnumerateObject().Count() <= MaxAjustesPorSecao
                && el.EnumerateObject().All(p => p.Value.ValueKind
                    is JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False or JsonValueKind.Null),
            _ => false,
        };
    }
}
