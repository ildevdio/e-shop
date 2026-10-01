using System.Text.Json;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Blocos da página de links.
    ///
    /// O que estes testes travam, em ordem de importância:
    ///
    /// <list type="number">
    /// <item><b>O dado antigo continua valendo.</b> A página existia como um
    /// array de <c>{titulo, url}</c> guardado num campo de texto. Se a
    /// validação exigisse o campo <c>tipo</c>, toda loja já configurada
    /// deixaria de salvar sem dar erro nenhum — a falha apareceria como "minha
    /// página sumiu", dias depois, longe da causa.</item>
    /// <item><b>A URL é filtrada no servidor.</b> O destino vai cru para o
    /// <c>href</c> de uma página pública. Sem allowlist, "javascript:" passava
    /// como se fosse um link comum, e a trava não pode depender de o formulário
    /// ter feito a lição de casa.</item>
    /// <item><b>Os erros saem todos de uma vez.</b> Um link por vez obrigaria o
    /// comerciante a salvar, ler o erro, corrigir, salvar de novo.</item>
    /// </list>
    ///
    /// Não entra aqui a aparência: ela é validada só por tamanho, e o
    /// <c>parseLinktreeAparencia</c> do front já cai no padrão quando não
    /// entende um campo. Uma cor errada não fere ninguém, ao contrário de um
    /// endereço.
    /// </summary>
    public class LinktreeBlocosTests
    {
        /// <summary>
        /// Lê o JSON normalizado de volta.
        ///
        /// Existe porque comparar o texto serializado não prova nada sobre o
        /// valor: o "tel:+5511" volta como "tel:\u002B5511" e o emoji volta
        /// como um par de \uD, e os dois são rigorosamente o mesmo endereço. O
        /// que interessa é o que a página pública vai ler depois do
        /// <c>parse</c> — então é isso que o teste compara. Ajustar o
        /// codificador para a string ficar "bonita" seria trocar uma
        /// verificação real por uma comparação de forma.
        /// </summary>
        private static List<BlocoLido> Ler(string? json)
        {
            var blocos = new List<BlocoLido>();
            using var documento = JsonDocument.Parse(json!);

            foreach (var elemento in documento.RootElement.EnumerateArray())
            {
                blocos.Add(new BlocoLido(
                    elemento.GetProperty("tipo").GetString()!,
                    elemento.TryGetProperty("titulo", out var t) ? t.GetString() : null,
                    elemento.TryGetProperty("url", out var u) ? u.GetString() : null,
                    elemento.TryGetProperty("icone", out var i) ? i.GetString() : null));
            }

            return blocos;
        }

        private sealed record BlocoLido(string Tipo, string? Titulo, string? Url, string? Icone);

        // ---- O dado antigo continua valendo ----

        [Fact]
        public void Link_antigo_sem_tipo_e_lido_como_link()
        {
            var resultado = LinktreeBlocos.Validar(
                """[{ "titulo": "Loja", "url": "https://exemplo.com" }]""");

            Assert.True(resultado.Valido);
            Assert.True(resultado.Configurado);

            var bloco = Assert.Single(Ler(resultado.JsonNormalizado));
            Assert.Equal(LinktreeBlocos.TipoLink, bloco.Tipo);
            Assert.Equal("Loja", bloco.Titulo);
            Assert.Equal("https://exemplo.com", bloco.Url);
        }

        [Fact]
        public void Link_antigo_continua_sendo_aceito_por_uma_loja_que_ja_tinha_configurado()
        {
            // O caminho do dia a dia: uma loja que salvou no formato antigo
            // continua salvando no formato antigo, sem perder nenhum link.
            var resultado = LinktreeBlocos.Validar("""
                [
                  { "titulo": "Loja Virtual", "url": "/minha-loja/commerce" },
                  { "titulo": "WhatsApp", "url": "https://wa.me/5511999999999", "icone": "zap" }
                ]
                """);

            Assert.True(resultado.Valido);

            var blocos = Ler(resultado.JsonNormalizado);
            Assert.Equal("/minha-loja/commerce", blocos[0].Url);
            Assert.Equal("https://wa.me/5511999999999", blocos[1].Url);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public void Pagina_nunca_configurada_e_valida_e_continua_nao_configurada(string? bruto)
        {
            // "Nunca configurou" e "configurou vazio" são coisas diferentes,
            // e a página pública trata as duas de jeitos diferentes: a primeira
            // mostra o link padrão para a loja, a segunda diz que a lista está
            // vazia em vez de inventar um link que ninguém pediu.
            var resultado = LinktreeBlocos.Validar(bruto);

            Assert.True(resultado.Valido);
            Assert.False(resultado.Configurado);
            Assert.Null(resultado.JsonNormalizado);
        }

        [Fact]
        public void Lista_vazia_e_uma_escolha_valida()
        {
            var resultado = LinktreeBlocos.Validar("[]");

            Assert.True(resultado.Valido);
            Assert.True(resultado.Configurado);
            Assert.Equal("[]", resultado.JsonNormalizado);
        }

        [Fact]
        public void Propriedade_desconhecida_e_ignorada_e_nao_invalida_a_pagina()
        {
            // O contrário de recusar: um campo novo escrito por uma versão nova
            // do painel não pode apagar a página de quem ainda roda a antiga.
            var resultado = LinktreeBlocos.Validar(
                """[{ "titulo": "Loja", "url": "https://exemplo.com", "cor": "vermelho", "id": 7 }]""");

            Assert.True(resultado.Valido);
            Assert.Equal("Loja", Ler(resultado.JsonNormalizado)[0].Titulo);
        }

        // ---- A URL é filtrada no servidor ----

        [Theory]
        [InlineData("javascript:alert(1)")]
        [InlineData("JavaScript:alert(1)")]
        [InlineData("data:text/html,<script>alert(1)</script>")]
        [InlineData("vbscript:msgbox(1)")]
        [InlineData("file:///C:/Windows/System32/cmd.exe")]
        public void Esquema_fora_da_lista_e_recusado(string url)
        {
            var resultado = LinktreeBlocos.Validar($$"""[{ "titulo": "X", "url": "{{url}}" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("não é permitido"));
        }

        [Theory]
        [InlineData("https://wa.me/5511999999999")]
        [InlineData("http://exemplo.com")]
        [InlineData("mailto:contato@exemplo.com")]
        [InlineData("tel:+5511999999999")]
        [InlineData("/minha-loja/commerce")]
        [InlineData("/minha-loja/c/ofertas")]
        public void Endereco_legitimo_e_aceito(string url)
        {
            var resultado = LinktreeBlocos.Validar($$"""[{ "titulo": "X", "url": "{{url}}" }]""");

            Assert.True(resultado.Valido);
            Assert.Equal(url, Ler(resultado.JsonNormalizado)[0].Url);
        }

        [Fact]
        public void Endereco_sem_https_e_recusado_com_dica_e_nao_com_jargao_de_termos()
        {
            // O caso do comerciante comum: colou "wa.me/5511..." e quer saber o
            // que falta. A mensagem diz o que falta.
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "X", "url": "wa.me/5511999999999" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("https://"));
        }

        [Fact]
        public void Endereco_comecando_com_barra_dupla_e_recusado()
        {
            // "//exemplo.com" parece caminho interno e sai do site. Barra única
            // é o que significa "dentro da minha loja".
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "X", "url": "//exemplo.com" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("//"));
        }

        [Fact]
        public void Espacos_em_torno_do_endereco_nao_burlam_a_filtro()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "X", "url": "  javascript:alert(1)  " }]""");

            Assert.False(resultado.Valido);
        }

        [Fact]
        public void Titulo_e_endereco_sao_apados_antes_de_serem_gravados()
        {
            var resultado = LinktreeBlocos.Validar(
                """[{ "titulo": "  WhatsApp  ", "url": "  https://wa.me/55  " }]""");

            Assert.True(resultado.Valido);

            var bloco = Assert.Single(Ler(resultado.JsonNormalizado));
            Assert.Equal("WhatsApp", bloco.Titulo);
            Assert.Equal("https://wa.me/55", bloco.Url);
        }

        // ---- Forma do conteúdo ----

        [Theory]
        [InlineData("{ isso nao e json", "JSON válido")]
        [InlineData("\"texto\"", "lista entre colchetes")]
        [InlineData("{\"titulo\":\"Loja\"}", "lista entre colchetes")]
        public void Texto_que_nao_e_lista_de_blocos_e_recusado(string bruto, string esperado)
        {
            var resultado = LinktreeBlocos.Validar(bruto);

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains(esperado));
        }

        [Fact]
        public void Item_que_nao_e_objeto_e_recusado_com_o_numero_do_link()
        {
            var resultado = LinktreeBlocos.Validar("""["só um texto"]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("Link 1"));
        }

        [Fact]
        public void Link_sem_titulo_e_recusado()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "url": "https://exemplo.com" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("falta o título"));
        }

        [Fact]
        public void Link_sem_endereco_e_recusado()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "Loja" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("falta o endereço"));
        }

        [Fact]
        public void Titulo_vazio_no_papel_mas_com_espacos_e_recusado()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "   ", "url": "https://exemplo.com" }]""");

            Assert.False(resultado.Valido);
        }

        [Fact]
        public void Titulo_acima_do_limite_e_recusado()
        {
            var longo = new string('a', LinktreeBlocos.MaximoTitulo + 1);
            var resultado = LinktreeBlocos.Validar(
                $$"""[{ "titulo": "{{longo}}", "url": "https://exemplo.com" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("título tem"));
        }

        [Fact]
        public void Titulo_no_limite_exato_e_aceito()
        {
            var noLimite = new string('a', LinktreeBlocos.MaximoTitulo);
            var resultado = LinktreeBlocos.Validar(
                $$"""[{ "titulo": "{{noLimite}}", "url": "https://exemplo.com" }]""");

            Assert.True(resultado.Valido);
        }

        [Fact]
        public void Icone_acima_do_limite_e_recusado()
        {
            var emoji = new string('z', LinktreeBlocos.MaximoIcone + 1);
            var resultado = LinktreeBlocos.Validar(
                $$"""[{ "titulo": "Loja", "url": "https://exemplo.com", "icone": "{{emoji}}" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("ícone tem"));
        }

        [Fact]
        public void Icone_que_cabe_e_aceito()
        {
            var resultado = LinktreeBlocos.Validar(
                """[{ "titulo": "Loja", "url": "https://exemplo.com", "icone": "🛒" }]""");

            Assert.True(resultado.Valido);
            Assert.Equal("🛒", Ler(resultado.JsonNormalizado)[0].Icone);
        }

        [Fact]
        public void Mais_blocos_do_que_o_limite_e_recusado()
        {
            var muitos = string.Join(",", Enumerable.Range(1, LinktreeBlocos.MaximoBlocos + 1)
                .Select(i => $$"""{ "titulo": "Link {{i}}", "url": "https://exemplo.com/{{i}}" }"""));

            var resultado = LinktreeBlocos.Validar($"[{muitos}]");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("no máximo"));
        }

        [Fact]
        public void No_limite_exato_de_blocos_e_aceito()
        {
            var muitos = string.Join(",", Enumerable.Range(1, LinktreeBlocos.MaximoBlocos)
                .Select(i => $$"""{ "titulo": "Link {{i}}", "url": "https://exemplo.com/{{i}}" }"""));

            var resultado = LinktreeBlocos.Validar($"[{muitos}]");

            Assert.True(resultado.Valido);
        }

        // ---- Bloco de filiais ----

        [Fact]
        public void Bloco_de_filial_e_aceito_sem_endereco()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "tipo": "filial" }]""");

            Assert.True(resultado.Valido);

            var bloco = Assert.Single(Ler(resultado.JsonNormalizado));
            Assert.Equal(LinktreeBlocos.TipoFilial, bloco.Tipo);
            Assert.Null(bloco.Url);
        }

        [Fact]
        public void Bloco_de_filial_nao_grava_campo_de_endereco()
        {
            // Gravar "url": "" num bloco que não usa endereço é ruído num texto
            // que é lido em público.
            var resultado = LinktreeBlocos.Validar("""[{ "tipo": "filial", "titulo": "Nossas lojas" }]""");

            var bloco = Assert.Single(Ler(resultado.JsonNormalizado));
            Assert.Null(bloco.Url);
            Assert.Equal("Nossas lojas", bloco.Titulo);
        }

        [Fact]
        public void Dois_blocos_de_filial_e_recusado()
        {
            // Desenhar a mesma lista duas vezes na mesma página não é uma
            // configuração que alguém faça de propósito.
            var resultado = LinktreeBlocos.Validar(
                """[{ "tipo": "filial" }, { "tipo": "filial" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("único bloco de filiais"));
        }

        [Fact]
        public void Bloco_de_filial_com_endereco_ainda_e_ignorado()
        {
            // Quem monta o JSON pode mandar o campo a mais; o tipo manda, e um
            // endereço dentro de um bloco de filiais seria publicado sem uso.
            var resultado = LinktreeBlocos.Validar("""[{ "tipo": "filial", "url": "https://exemplo.com" }]""");

            Assert.True(resultado.Valido);
            Assert.Null(Ler(resultado.JsonNormalizado)[0].Url);
        }

        [Fact]
        public void Tipo_desconhecido_e_recusado_dizendo_quais_existem()
        {
            // A mensagem lista os tipos válidos porque esta é a hora de
            // ensinar a extensão: o próximo bloco novo nasce daqui.
            var resultado = LinktreeBlocos.Validar("""[{ "tipo": "video", "titulo": "X" }]""");

            Assert.False(resultado.Valido);
            Assert.Contains(resultado.Erros, e => e.Contains("\"link\"") && e.Contains("\"filial\""));
        }

        [Fact]
        public void Tipo_em_caixa_alta_e_aceito()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "tipo": "FILIAL" }]""");

            Assert.True(resultado.Valido);
            Assert.Equal(LinktreeBlocos.TipoFilial, Ler(resultado.JsonNormalizado)[0].Tipo);
        }

        // ---- Todos os erros de uma vez ----

        [Fact]
        public void Todos_os_links_ruins_sao_relatados_junto()
        {
            // Salvar-errar-salvar-errar para cada link é o que acontece quando o
            // servidor devolve um erro por vez.
            var resultado = LinktreeBlocos.Validar("""
                [
                  { "titulo": "Bom", "url": "https://exemplo.com" },
                  { "url": "https://sem-titulo.com" },
                  { "titulo": "Ruim", "url": "javascript:alert(1)" }
                ]
                """);

            Assert.False(resultado.Valido);
            Assert.Equal(2, resultado.Erros.Count);
            Assert.Contains(resultado.Erros, e => e.StartsWith("Link 2"));
            Assert.Contains(resultado.Erros, e => e.StartsWith("Link 3"));
        }

        // ---- Normalização ----

        [Fact]
        public void Normalizar_e_validar_de_novo_da_o_mesmo_texto()
        {
            // O JSON que sai daqui é o que fica no banco e é lido em público.
            // Se revalidar mudasse alguma coisa, a página mudaria de aparência
            // sozinha na próxima gravação.
            var primeira = LinktreeBlocos.Validar("""
                [
                  { "titulo": "  Loja  ", "url": " https://exemplo.com " },
                  { "tipo": "filial" }
                ]
                """);

            var segunda = LinktreeBlocos.Validar(primeira.JsonNormalizado);

            Assert.True(segunda.Valido);
            Assert.Equal(primeira.JsonNormalizado, segunda.JsonNormalizado);
        }

        [Fact]
        public void A_ordem_dos_blocos_e_preservada()
        {
            // A ordem do array é a ordem dos botões na página. Ela não é um
            // detalhe: é a primeira coisa que o comerciante organiza.
            var resultado = LinktreeBlocos.Validar("""
                [
                  { "titulo": "Primeiro", "url": "https://a.com" },
                  { "titulo": "Segundo", "url": "https://b.com" },
                  { "titulo": "Terceiro", "url": "https://c.com" }
                ]
                """);

            Assert.True(resultado.Valido);
            Assert.Equal(
                new[] { "Primeiro", "Segundo", "Terceiro" },
                Ler(resultado.JsonNormalizado).Select(b => b.Titulo).ToArray());
        }

        [Fact]
        public void Link_sem_icone_nao_grava_o_campo_icone()
        {
            var resultado = LinktreeBlocos.Validar("""[{ "titulo": "Loja", "url": "https://exemplo.com" }]""");

            Assert.Null(Ler(resultado.JsonNormalizado)[0].Icone);
        }

        [Fact]
        public void UrlPermitida_responde_o_mesmo_que_a_validacao_completa()
        {
            // O método é usado sozinho pelo editor para marcar o campo enquanto
            // a pessoa digita. Se as duas respostas divergissem, o editor
            // ficaria verde num endereço que o servidor vai recusar.
            foreach (var url in new[] { "https://a.com", "/loja/commerce", "mailto:a@b.com", "javascript:alert(1)", "wa.me/55", "//a.com" })
            {
                var peloMetodo = LinktreeBlocos.UrlPermitida(url, out _);
                var pelaValidacao = LinktreeBlocos.Validar($$"""[{ "titulo": "X", "url": "{{url}}" }]""").Valido;

                Assert.Equal(pelaValidacao, peloMetodo);
            }
        }
    }
}
