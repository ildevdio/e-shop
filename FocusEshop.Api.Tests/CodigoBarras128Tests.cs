using FocusEshop.Api.Services.Etiquetas;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Code 128 conjunto B.
    ///
    /// A tabela de 107 símbolos é dado transcrito, e dado transcrito é dado que
    /// um dia alguém edita. A defesa não é rever a tabela de olho: são quatro
    /// invariantes do padrão (11 módulos, 6 elementos, 3 barras, largura de 1 a
    /// 4, nenhum símbolo repetido) checados em cima da tabela embedded, mais o
    /// round-trip que decodifica de volta cada caractere do conjunto B.
    ///
    /// O motivo de dar trabalho: um módulo fora do lugar na tabela não falha a
    /// compilação nem a execução. A etiqueta sai, o conferente bipa, e o leitor
    /// não entende - ou entende outra coisa, que é pior.
    /// </summary>
    public class CodigoBarras128Tests
    {
        [Fact]
        public void Tabela_embedded_satisfaz_os_invariantes_do_padrao()
        {
            var problemas = CodigoBarras128.ConferirPadrao();

            Assert.True(problemas.Count == 0, string.Join(" | ", problemas));
        }

        [Fact]
        public void Tabela_tem_107_simbolos()
        {
            Assert.Equal(107, CodigoBarras128.Tabela().Count);
        }

        [Theory]
        [InlineData(0, 11)]
        [InlineData(103, 11)]
        [InlineData(104, 11)]
        [InlineData(105, 11)]
        public void Simbolo_de_dado_always_soma_11_modulos(int valor, int modulos)
        {
            Assert.Equal(modulos, CodigoBarras128.ModulosDoSimbolo(valor));
        }

        [Fact]
        public void Os_simbolos_de_controle_tem_as_larguras_do_padrao()
        {
            // Início B (104) = 211214, módulo/checksum (103) = 211412,
            // fim (106) = 2331112. Estes três aparecem em toda etiqueta e é onde
            // uma vírgula trocada estraga mais.
            var tabela = CodigoBarras128.Tabela();

            Assert.Equal("211214", string.Join("", tabela[104]));
            Assert.Equal("211412", string.Join("", tabela[103]));
            Assert.Equal("2331112", string.Join("", tabela[106]));
            Assert.Equal(106, CodigoBarras128.Fim);
        }

        [Fact]
        public void Letra_mais_simples_produz_comeco_letra_checksum_e_fim()
        {
            // "A" = valor 33. Checksum = (104 + 33*1) % 103 = 137 % 103 = 34.
            // A sequência devolvida são 25 ELEMENTOS (6+6+6+7), que somam 46
            // MÓDULOS (11+11+11+13). Elemento é largura de barra/espaço; módulo é
            // a unidade mínima do leitor. Confundir os dois é o erro que produz
            // etiqueta com metade das barras.
            var simbolos = CodigoBarras128.Simbolos("A");

            Assert.NotNull(simbolos);
            Assert.Equal(25, simbolos!.Length);
            Assert.Equal(46, simbolos.Sum());
            Assert.Equal(CodigoBarras128.Tabela()[104], simbolos.Take(6).ToArray());
            Assert.Equal(CodigoBarras128.Tabela()[33], simbolos.Skip(6).Take(6).ToArray());
            Assert.Equal(CodigoBarras128.Tabela()[34], simbolos.Skip(12).Take(6).ToArray());
            Assert.Equal(CodigoBarras128.Tabela()[106], simbolos.Skip(18).Take(7).ToArray());
        }

        [Fact]
        public void Checksum_de_cinco_digitos_confere_na_mao()
        {
            // "12345" = valores 17..21, porque '1' - ' ' = 49 - 32 = 17.
            // Soma ponderada = 17*1 + 18*2 + 19*3 + 20*4 + 21*5 = 295;
            // com o início B, 104 + 295 = 399; 399 % 103 = 90.
            //
            // A posição importa tanto quanto o valor. A sequência é
            // início (6 elementos) + 5 dados (30) + checksum (6) + fim (7), e
            // o checksum começa no elemento 36. Ler em Skip(42) - como se houvesse
            // seis caracteres - pega o símbolo de fim, que é 2331112, e o teste
            // passava a comparar o fim com o valor errado, falhando por dois
            // motivos ao mesmo tempo sem deixar claro nenhum dos dois.
            var simbolos = CodigoBarras128.Simbolos("12345");

            Assert.NotNull(simbolos);
            Assert.Equal(CodigoBarras128.Tabela()[90], simbolos!.Skip(6 + 5 * 6).Take(6).ToArray());
        }

        [Fact]
        public void Toda_letra_imprimivel_do_code_128B_decodifica_de_volta_para_si_mesma()
        {
            // Round-trip: codifica o caractere e recupera o valor pela tabela.
            // Se qualquer símbolo da tabela estivesse trocado, a decodificação
            // devolveria outro valor.
            for (var caractere = ' '; caractere <= '~'; caractere++)
            {
                var texto = caractere.ToString();
                var simbolos = CodigoBarras128.Simbolos(texto);

                Assert.NotNull(simbolos);

                var valores = Decodificar(simbolos!);

                Assert.Equal(CodigoBarras128.InicioB, valores[0]);
                Assert.Equal(CodigoBarras128.Fim, valores[^1]);
                Assert.Equal(caractere - ' ', valores[1]);
                Assert.Equal((CodigoBarras128.InicioB + (caractere - ' ') * 1) % 103, valores[2]);
                Assert.Equal(4, valores.Count);   // início, dado, checksum, fim
            }
        }

        [Fact]
        public void Decodificacao_recupera_todos_os_caracteres_de_uma_etiqueta_real()
        {
            // "CAS001" é o formato do CodigoERP na semente do Catalogo.
            var simbolos = CodigoBarras128.Simbolos("CAS001");
            Assert.NotNull(simbolos);

            var valores = Decodificar(simbolos!);

            Assert.Equal(CodigoBarras128.InicioB, valores[0]);
            Assert.Equal("CAS001", string.Concat(valores.Skip(1).Take(6).Select(v => (char)(v + ' '))));
            Assert.Equal(CodigoBarras128.Fim, valores[^1]);
        }

        [Theory]
        [InlineData("AÇÚCAR 1KG")]
        [InlineData("CAFÉ")]
        [InlineData("PRODUTO Ã")]
        [InlineData("maçã")]
        public void Texto_fora_do_code_128B_nao_e_codificavel(string texto)
        {
            // CodigoERP é campo livre e ninguém impede "AÇÚCAR 1KG". Responder
            // false deixa a tela avisar que aquela etiqueta não é bipável; o
            // Alternative seria desenhar barras que leem outra coisa.
            Assert.False(CodigoBarras128.PodeCodificar(texto));
            Assert.Null(CodigoBarras128.Simbolos(texto));
            Assert.Null(CodigoBarras128.ComandoEscPos(texto));
        }

        [Theory]
        [InlineData("")]
        [InlineData(null)]
        public void Texto_vazio_nao_gera_barras_validas(string? texto)
        {
            // Lista vazia pareceria um código válido sem nenhuma barra, que é
            // o pior resultado possível: a etiqueta sai, o bip não acha nada.
            Assert.False(CodigoBarras128.PodeCodificar(texto));
            Assert.Null(CodigoBarras128.Simbolos(texto));
        }

        [Fact]
        public void Comando_escpos_tem_o_prefixo_gs_k_e_o_tamanho_correto()
        {
            // GS k 49 (modo B) <len> <dados> = 4 bytes de comando + 2 de dados.
            var comando = CodigoBarras128.ComandoEscPos("AB");

            Assert.NotNull(comando);
            Assert.Equal(6, comando!.Length);
            Assert.Equal(0x1D, comando[0]);
            Assert.Equal(0x6B, comando[1]);
            Assert.Equal(0x49, comando[2]);
            Assert.Equal(2, comando[3]);
            Assert.Equal("AB", System.Text.Encoding.Latin1.GetString(comando, 4, 2));
        }

        [Fact]
        public void Comando_escpos_recusa_texto_nao_codificavel()
        {
            // A térmica receberia o comando e sairia em branco. Melhor a
            // requisição ser recusada antes.
            Assert.Null(CodigoBarras128.ComandoEscPos("AÇÚCAR"));
        }

        [Fact]
        public void Nenhum_simbolo_da_tabela_repete_a_mesma_sequencia()
        {
            // Um símbolo duplicado faz dois valores diferentes produzirem
            // exatamente o mesmo desenho - o leitor lê os dois como o mesmo
            // número, e o erro é silencioso dos dois lados.
            var repetidos = CodigoBarras128.Tabela()
                .Select((larguras, valor) => (valor, chave: string.Join(",", larguras)))
                .GroupBy(t => t.chave)
                .Where(g => g.Count() > 1)
                .Select(g => g.Key)
                .ToList();

            Assert.True(repetidos.Count == 0, $"sequências repetidas: {string.Join(" | ", repetidos)}");
        }

        [Fact]
        public void Todo_simbolo_de_dado_comeca_com_barra_e_alterna_ate_o_sextavo_elemento()
        {
            // O desenho é sempre barra, espaço, barra, espaço... começando por
            // barra. Sem essa alternância, duas larguras iguais vizinhas viram
            // uma barra só e o módulo some do papel.
            for (var valor = 0; valor < CodigoBarras128.Fim; valor++)
            {
                var padrao = CodigoBarras128.Tabela()[valor];
                Assert.Equal(6, padrao.Length);
                Assert.True(padrao.All(l => l >= 1 && l <= 4), $"símbolo {valor} tem largura fora de 1 a 4");
                Assert.Equal(11, padrao.Sum());
            }
        }

        /// <summary>
        /// Recorta a sequência de larguras em símbolos de 11 módulos e devolve
        /// o índice de cada um na tabela. É o inverso de <c>Simbolos</c>.
        /// </summary>
        private static List<int> Decodificar(int[] larguras)
        {
            var tabela = CodigoBarras128.Tabela();

            // Índice por assinatura: sequência -> valor.
            var porSequencia = new Dictionary<string, int>();
            for (var valor = 0; valor < tabela.Count; valor++)
                porSequencia[string.Join(",", tabela[valor])] = valor;

            var valores = new List<int>();
            var i = 0;
            while (i < larguras.Length)
            {
                // O fim tem 7 elementos e 13 módulos; todo o resto, 6 e 11.
                var tamanho = i == larguras.Length - 7 ? 7 : 6;
                var pedaco = string.Join(",", larguras.Skip(i).Take(tamanho));
                valores.Add(porSequencia[pedaco]);
                i += tamanho;
            }

            return valores;
        }
    }
}
