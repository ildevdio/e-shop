using FocusEshop.Api.Services.Storefront;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// O endpoint do editor de loja aceita qualquer sessão autenticada, então o
    /// servidor não pode confiar no formato do cliente. Estes testes fixam o que
    /// pode entrar no JSON publicado: tipos conhecidos, valores dentro das opções
    /// do editor e nada aninhado que vire estrutura arbitrária no banco.
    /// </summary>
    public class StorefrontValidatorTests
    {
        private static string Config(
            string tema = "claro",
            int? versao = 1,
            string identidade = "{}",
            string secoes = "")
        {
            var versaoJson = versao.HasValue ? $",\"schemaVersion\":{versao}" : "";
            return $"{{\"theme\":\"{tema}\"{versaoJson},\"identity\":{identidade},\"pages\":{{\"home\":{{\"id\":\"home\",\"sections\":[{secoes}]}}}}}}";
        }

        [Fact]
        public void Aceita_configuracao_valida()
        {
            var json = Config(
                identidade: "{\"primaryColor\":\"#5500b2\",\"titleSize\":\"md\",\"headingFont\":\"classica\",\"titleWeight\":700}",
                secoes: "{\"id\":\"h\",\"type\":\"header\",\"enabled\":true,\"settings\":{\"showCart\":true}}");
            Assert.Null(StorefrontValidator.Validate(json));
        }

        [Theory]
        [InlineData("claro")]
        [InlineData("wild")]
        [InlineData("pop")]
        [InlineData("luxury")]
        [InlineData("natural")]
        public void Aceita_os_temas_conhecidos(string tema)
        {
            Assert.Null(StorefrontValidator.Validate(Config(tema: tema)));
        }

        [Fact]
        public void Aceita_cor_em_rgba()
        {
            // A borda padrão da vitrine é rgba, não hex.
            Assert.Null(StorefrontValidator.Validate(Config(identidade: "{\"borderColor\":\"rgba(26, 25, 23, 0.09)\"}")));
        }

        [Fact]
        public void Recusa_json_malformado()
        {
            Assert.NotNull(StorefrontValidator.Validate("{"));
        }

        [Fact]
        public void Recusa_raiz_que_nao_e_objeto()
        {
            Assert.NotNull(StorefrontValidator.Validate("[]"));
        }

        [Fact]
        public void Recusa_tema_desconhecido()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(tema: "tema-inventado")));
        }

        [Fact]
        public void Recusa_versao_de_schema_invalida()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(versao: 0)));
            Assert.NotNull(StorefrontValidator.Validate(Config(versao: 101)));
        }

        [Fact]
        public void Recusa_cor_invalida()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"primaryColor\":\"verde\"}")));
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"primaryColor\":\"rgb(999, 0, 0)\"}")));
        }

        [Fact]
        public void Recusa_opcao_de_identidade_fora_da_lista()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"titleSize\":\"gigante\"}")));
        }

        [Fact]
        public void Recusa_fonte_desconhecida()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"headingFont\":\"comic-sans\"}")));
        }

        [Fact]
        public void Recusa_peso_tipografico_fora_da_faixa()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"titleWeight\":50}")));
            Assert.NotNull(StorefrontValidator.Validate(Config(identidade: "{\"bodyWeight\":1000}")));
        }

        [Fact]
        public void Recusa_tipo_de_secao_inventado()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(secoes: "{\"type\":\"secao_inventada\",\"settings\":{}}")));
        }

        [Fact]
        public void Recusa_settings_com_objeto_aninhado()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(secoes: "{\"type\":\"hero\",\"settings\":{\"extra\":{\"a\":1}}}")));
        }

        [Fact]
        public void Recusa_texto_longo_demais()
        {
            var texto = new string('a', 2001);
            Assert.NotNull(StorefrontValidator.Validate(Config(secoes: $"{{\"type\":\"hero\",\"settings\":{{\"title\":\"{texto}\"}}}}")));
        }

        [Fact]
        public void Aceita_lista_de_objetos_rasos()
        {
            // Formato dos campos `list` do editor: diferenciais e links do rodapé.
            var json = Config(secoes: "{\"type\":\"benefits\",\"settings\":{\"items\":[{\"icon\":\"leaf\",\"title\":\"Qualidade\",\"text\":\"Produtos selecionados.\"}]}}");
            Assert.Null(StorefrontValidator.Validate(json));
        }

        [Fact]
        public void Recusa_objeto_dentro_de_item_de_lista()
        {
            var json = Config(secoes: "{\"type\":\"benefits\",\"settings\":{\"items\":[{\"title\":\"x\",\"extra\":{\"a\":1}}]}}");
            Assert.NotNull(StorefrontValidator.Validate(json));
        }

        [Fact]
        public void Recusa_lista_longa_demais()
        {
            var lista = "[" + string.Join(",", Enumerable.Range(0, 51)) + "]";
            Assert.NotNull(StorefrontValidator.Validate(Config(secoes: $"{{\"type\":\"benefits\",\"settings\":{{\"items\":{lista}}}}}")));
        }

        [Fact]
        public void Recusa_pagina_sem_lista_de_secoes()
        {
            Assert.NotNull(StorefrontValidator.Validate("{\"pages\":{\"home\":{\"id\":\"home\"}}}"));
        }

        [Fact]
        public void Recusa_secao_sem_settings_quando_eles_existem()
        {
            Assert.NotNull(StorefrontValidator.Validate(Config(secoes: "{\"type\":\"hero\",\"settings\":\"texto\"}")));
        }

        [Fact]
        public void Aceita_secao_sem_settings()
        {
            Assert.Null(StorefrontValidator.Validate(Config(secoes: "{\"type\":\"hero\"}")));
        }
    }
}
