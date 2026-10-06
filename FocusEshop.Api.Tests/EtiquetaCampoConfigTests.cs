using FocusEshop.Api.Models;
using FocusEshop.Api.Services.Etiquetas;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Os interruptores de campo da etiqueta: o que a tela de Configurações
    /// grava e o que a montagem obedece.
    ///
    /// São dois contratos encostados um no outro. O JSON nasce num formulário,
    /// passa pelo banco e volta como objeto tipado; se a chave que a tela
    /// escreve não for a que a montagem lê, o que aparece na tela é um
    /// checkbox que não desliga nada - e o defeito só se vê no papel, que não
    /// se conserta recarregando a página. Por isso o que se confere aqui é o
    /// texto que sai na etiqueta, e não a flag depois do parse.
    ///
    /// O caso que dá nome à fase é
    /// <see cref="Numero_do_codigo_e_das_barras_tem_interruptores_separados"/>:
    /// o número do código vinha dentro do bloco das barras, e o interruptor do
    /// "código" ligava apenas a linha divisória. Um checkbox de nome "Código"
    /// que não tira o código de papel é mentira de interface.
    /// </summary>
    public class EtiquetaCampoConfigTests
    {
        private readonly EtiquetaLayoutService _layout = new();

        private static EtiquetaDimensao Dimensao => new(new EtiquetaModelo
        {
            Id = 1,
            // O modelo não tem filtro de tenant (catálogo comum entre filiais),
            // e esta geometria só existe dentro do teste.
            EmpresaId = 0,
            Nome = "Rolo de teste",
            Tipo = "Produto",
            LarguraMm = 80m,
            AlturaMm = 50m,
            MargemMm = 2m,
            AlturaLinhaMm = 3.5m,
            TamanhoFonteMm = 2.5m,
            Dpi = 203,
            Ativo = true
        });

        private static EtiquetaContexto Contexto(string? expedicao = null, string? produto = null) => new()
        {
            NomeEmpresa = "Focus E-shop",
            EtiquetaExpedicaoCampos = expedicao,
            EtiquetaProdutoCampos = produto
        };

        private static Pedido NovoPedido() => new()
        {
            Id = 42,
            EmpresaId = 1,
            ClienteId = 10,
            SolicitanteNome = "Padaria Teste",
            SolicitanteTelefone = "1932223344",
            Status = "EmConferencia",
            TipoEntrega = "Entrega",
            Logradouro = "Rua das Flores",
            Numero = "120",
            Bairro = "Centro",
            Cidade = "Campinas",
            Estado = "SP",
            Cep = "13010000",
            EnderecoConfere = true,
            ValorTotal = 50m,
            ValorFinal = 50m,
            DataCriacao = DateTime.UtcNow
        };

        private static ItemPedido NovoItem() => new()
        {
            ProdutoId = 100,
            Quantidade = 2,
            PrecoUnitario = 25m,
            PesoUnitario = 0.5m,
            CodigoBarras = "CAS001",
            Status = "Pendente"
        };

        private static Produto NovoProduto() => new()
        {
            Id = 100,
            EmpresaId = 1,
            Nome = "Castanha do Pará",
            CodigoERP = "CAS001",
            PrecoVarejo = 25m,
            UnidadeVenda = "KG",
            Ativo = true
        };

        // ---------- leitura do JSON ----------

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        [InlineData("{isto nao e json")]
        public void Sem_configuracao_valida_tudo_sai_ligado(string? json)
        {
            // Nada gravado ainda, ou gravado corrompido: a etiqueta tem de sair
            // completa. O defaults é "mostrar", nunca "esconder" - o pior
            // resultado possível é etiqueta em branco que ninguém pediu.
            var expedicao = EtiquetaCampoConfig.FromJson(json, isExpedicao: true);
            var produto = EtiquetaCampoConfig.FromJson(json, isExpedicao: false);

            Assert.True(expedicao.MostrarPedido);
            Assert.True(expedicao.MostrarEndereco);
            Assert.True(expedicao.MostrarPeso);
            Assert.True(expedicao.MostrarValor);
            Assert.True(produto.MostrarNome);
            Assert.True(produto.MostrarCodigo);
            Assert.True(produto.MostrarCodigoBarrasProduto);
            Assert.True(produto.MostrarPreco);
        }

        [Fact]
        public void A_expedicao_nao_lee_os_campos_do_produto()
        {
            // As duas etiquetas são montadas pela mesma classe e o JSON de cada
            // uma é guardado numa chave própria. Se o ramo de expedição lesse
            // "mostrarNome", o nome do produto viraria interruptor de uma
            // etiqueta que nunca imprime nome de produto, e a tela mostraria um
            // campo sem efeito nenhum no papel.
            var expedicao = EtiquetaCampoConfig.FromJson(
                """{"mostrarNome":false,"mostrarCodigo":false,"mostrarMarca":false,"mostrarPreco":false}""",
                isExpedicao: true);

            Assert.True(expedicao.MostrarNome);
            Assert.True(expedicao.MostrarCodigo);
            Assert.True(expedicao.MostrarMarca);
            Assert.True(expedicao.MostrarPreco);
        }

        // ---------- etiqueta de expedição ----------

        [Fact]
        public void Cabecalho_da_expedicao_obedece_o_interruptor()
        {
            // "mostrarPedido" é o cabeçalho das duas etiquetas. Ele era lido só
            // no ramo de produto, e a expedição sairia sempre com o título e o
            // número do pedido - o checkbox da tela não teria efeito nela.
            var semCabecalho = _layout.MontarExpedicao(
                NovoPedido(), 3, 1.5m, Dimensao, Contexto(expedicao: """{"mostrarPedido":false}"""));

            Assert.DoesNotContain(semCabecalho.Linhas, l => l.Texto.Contains("EXPEDIÇÃO"));
            Assert.DoesNotContain(semCabecalho.Linhas, l => l.Texto.Contains("PEDIDO #"));

            var comCabecalho = _layout.MontarExpedicao(NovoPedido(), 3, 1.5m, Dimensao, Contexto());

            Assert.Contains(comCabecalho.Linhas, l => l.Texto.Contains("EXPEDIÇÃO"));
            Assert.Contains(comCabecalho.Linhas, l => l.Texto.Contains("PEDIDO #"));
        }

        [Fact]
        public void Expedicao_obedece_endereco_peso_valor_e_telefone()
        {
            var tudo = _layout.MontarExpedicao(NovoPedido(), 3, 1.5m, Dimensao, Contexto());

            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("DESTINATÁRIO"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("Rua das Flores"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("CEP"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("ITENS:"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("PESO:"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("TEL:"));
            Assert.Contains(tudo.Linhas, l => l.Papel == EtiquetaPapel.Separador);

            var sem = _layout.MontarExpedicao(
                NovoPedido(), 3, 1.5m, Dimensao,
                Contexto(expedicao: """{"mostrarEndereco":false,"mostrarPeso":false,"mostrarValor":false,"mostrarTelefone":false}"""));

            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("DESTINATÁRIO"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("Rua das Flores"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("CEP"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("ITENS:"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("PESO:"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("TEL:"));

            // Sem peso e sem valor não existe bloco de totais, e o separador que
            // os precedia some junto: uma linha divisória entre o endereço e a
            // observação não separa nada.
            Assert.DoesNotContain(sem.Linhas, l => l.Papel == EtiquetaPapel.Separador);
        }

        // ---------- etiqueta de produto ----------

        [Fact]
        public void Produto_obedece_o_cabecalho()
        {
            var semCabecalho = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao,
                Contexto(produto: """{"mostrarPedido":false}"""));

            Assert.DoesNotContain(semCabecalho.Linhas, l => l.Texto.Contains("PRODUTO"));
            Assert.DoesNotContain(semCabecalho.Linhas, l => l.Texto.Contains("PEDIDO #"));

            var comCabecalho = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao, Contexto());

            Assert.Contains(comCabecalho.Linhas, l => l.Texto.Contains("PRODUTO"));
            Assert.Contains(comCabecalho.Linhas, l => l.Texto.Contains("PEDIDO #"));
        }

        [Fact]
        public void Produto_obedece_o_nome()
        {
            var comNome = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao, Contexto());

            Assert.Contains(comNome.Linhas, l => l.Texto.Contains("Castanha do Pará"));

            var semNome = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao,
                Contexto(produto: """{"mostrarNome":false}"""));

            Assert.DoesNotContain(semNome.Linhas, l => l.Texto.Contains("Castanha do Pará"));
        }

        [Fact]
        public void Numero_do_codigo_e_das_barras_tem_interruptores_separados()
        {
            // Só as barras desligadas: o número continua impresso, porque é ele
            // que o conferente lê quando não tem leitor de código na mão.
            var semBarras = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao,
                Contexto(produto: """{"mostrarCodigoBarras":false}"""));

            Assert.Contains(semBarras.Linhas, l => l.Papel == EtiquetaPapel.Corpo && l.Texto.Contains("CAS001"));
            Assert.DoesNotContain(semBarras.Linhas, l => l.Papel == EtiquetaPapel.CodigoBarras);

            // Só o número desligado: as barras saem sozinhas e continuam
            // bipáveis - o leitor não precisa do texto embaixo da imagem.
            var semNumero = _layout.MontarProduto(
                NovoPedido(), NovoItem(), NovoProduto(), Dimensao,
                Contexto(produto: """{"mostrarCodigo":false}"""));

            Assert.DoesNotContain(semNumero.Linhas, l => l.Papel == EtiquetaPapel.Corpo && l.Texto.Contains("CAS001"));
            Assert.Contains(semNumero.Linhas, l => l.Papel == EtiquetaPapel.CodigoBarras && l.Texto.Contains("CAS001"));

            // Com os dois ligados (estado padrão) saem as duas coisas.
            var tudo = _layout.MontarProduto(NovoPedido(), NovoItem(), NovoProduto(), Dimensao, Contexto());

            Assert.Contains(tudo.Linhas, l => l.Papel == EtiquetaPapel.Corpo && l.Texto.Contains("CAS001"));
            Assert.Contains(tudo.Linhas, l => l.Papel == EtiquetaPapel.CodigoBarras && l.Texto.Contains("CAS001"));
        }

        [Fact]
        public void Produto_obedece_preco_peso_e_marca()
        {
            var produto = NovoProduto();
            produto.Marca = new Marca { Id = 1, EmpresaId = 1, Nome = "Kerala" };

            var tudo = _layout.MontarProduto(NovoPedido(), NovoItem(), produto, Dimensao, Contexto());

            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("QTD:"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("PESO:"));
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("MARCA: Kerala"));

            var sem = _layout.MontarProduto(
                NovoPedido(), NovoItem(), produto, Dimensao,
                Contexto(produto: """{"mostrarPreco":false,"mostrarPeso":false,"mostrarMarca":false}"""));

            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("QTD:"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("PESO:"));
            Assert.DoesNotContain(sem.Linhas, l => l.Texto.Contains("MARCA:"));

            // A unidade de venda não é um campo configurável: sai sempre, e o
            // teste a segura aqui para que "sem unidade" não seja confundido
            // com "sem preço".
            Assert.Contains(tudo.Linhas, l => l.Texto.Contains("UN: KG"));
        }
    }
}
