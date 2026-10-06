using FocusEshop.Api.Models;
using System.Text.Json;

namespace FocusEshop.Api.Services.Etiquetas
{
    /// <summary>
    /// Flags de campos para etiqueta (JSON -> objeto tipado).
    ///
    /// Só aparecem aqui os campos que alguma montagem lê. Duas chaves existem
    /// no contrato (a tela grava, o banco guarda) mas não têm efeito no papel
    /// ainda; elas estão marcadas como pendentes embaixo, e por isso não viram
    /// checkbox na tela: um interruptor que não liga nada é mentira de
    /// interface.
    /// </summary>
    public sealed class EtiquetaCampoConfig
    {
        // Comuns às duas etiquetas
        /// <summary>Cabeçalho: "PRODUTO"/"EXPEDIÇÃO" e "PEDIDO #".</summary>
        public bool MostrarPedido { get; set; } = true;

        /// <summary>"PESO: ...", nos dois layouts.</summary>
        public bool MostrarPeso { get; set; } = true;

        // Expedição
        public bool MostrarEndereco { get; set; } = true;
        public bool MostrarTelefone { get; set; } = true;
        public bool MostrarValor { get; set; } = true;

        /// <summary>
        /// Pendente: nenhuma montagem lê este campo. A etiqueta de expedição
        /// ainda não tem cabeçalho com o logotipo, então não há o que ligar ou
        /// desligar - a chave fica guardada para quando o layout ganhar a marca.
        /// </summary>
        public bool MostrarLogo { get; set; } = true;

        /// <summary>
        /// Pendente: <c>MontarExpedicao</c> não preenche <c>CodigoBarras</c>, e
        /// sem barras montadas não existe o que esta flag desligar. A chave é
        /// lida porque "mostrarCodigoBarras" é também o nome do campo do código
        /// de barras da etiqueta de produto, e o JSON de cada etiqueta é um só.
        /// </summary>
        public bool MostrarCodigoBarras { get; set; } = true;

        // Produto
        public bool MostrarNome { get; set; } = true;
        public bool MostrarCodigo { get; set; } = true;
        public bool MostrarCodigoBarrasProduto { get; set; } = true;
        public bool MostrarPreco { get; set; } = true;
        public bool MostrarMarca { get; set; } = true;

        public static EtiquetaCampoConfig FromJson(string? json, bool isExpedicao)
        {
            var config = new EtiquetaCampoConfig();
            if (string.IsNullOrWhiteSpace(json)) return config;

            try
            {
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;

                // Campos comuns às duas etiquetas. <c>mostrarPedido</c> mora
                // aqui porque os dois layouts imprimem o cabeçalho com o número
                // do pedido: lido só no ramo de produto, a etiqueta de expedição
                // sairia sempre com o cabeçalho ligado, e o checkbox da tela
                // não teria efeito nenhum nela.
                if (root.TryGetProperty("mostrarLogo", out var v)) config.MostrarLogo = v.GetBoolean();
                if (root.TryGetProperty("mostrarPedido", out v)) config.MostrarPedido = v.GetBoolean();
                if (root.TryGetProperty("mostrarTelefone", out v)) config.MostrarTelefone = v.GetBoolean();
                if (root.TryGetProperty("mostrarPeso", out v)) config.MostrarPeso = v.GetBoolean();
                if (root.TryGetProperty("mostrarValor", out v)) config.MostrarValor = v.GetBoolean();
                if (root.TryGetProperty("mostrarCodigoBarras", out v)) config.MostrarCodigoBarras = v.GetBoolean();

                if (isExpedicao)
                {
                    if (root.TryGetProperty("mostrarEndereco", out v)) config.MostrarEndereco = v.GetBoolean();
                }
                else
                {
                    if (root.TryGetProperty("mostrarNome", out v)) config.MostrarNome = v.GetBoolean();
                    if (root.TryGetProperty("mostrarCodigo", out v)) config.MostrarCodigo = v.GetBoolean();
                    if (root.TryGetProperty("mostrarCodigoBarras", out v)) config.MostrarCodigoBarrasProduto = v.GetBoolean();
                    if (root.TryGetProperty("mostrarPreco", out v)) config.MostrarPreco = v.GetBoolean();
                    if (root.TryGetProperty("mostrarMarca", out v)) config.MostrarMarca = v.GetBoolean();
                }
            }
            catch
            {
                // JSON inválido -> usa defaults
            }
            return config;
        }
    }

    public interface IEtiquetaLayoutService
    {
        /// <summary>Etiqueta do item: o que o operador bipa e o que vai na caixa.</summary>
        EtiquetaConteudo MontarProduto(Pedido pedido, ItemPedido item, Produto? produto, EtiquetaDimensao dimensao, EtiquetaContexto contexto);

        /// <summary>Etiqueta de expedição: para onde vai, e o que vai junto.</summary>
        EtiquetaConteudo MontarExpedicao(Pedido pedido, int quantidadeItens, decimal pesoTotal, EtiquetaDimensao dimensao, EtiquetaContexto contexto);
    }

    public class EtiquetaLayoutService : IEtiquetaLayoutService
    {
        /// <summary>
        /// Altura reservada ao código de barras, em linhas. Vem da geometria e
        /// não do renderizador: as três saídas precisam de faixas iguais, ou o
        /// HTML mostraria o código ocupando meia etiqueta e a térmica um quinto.
        /// </summary>
        private const int LinhasDoCodigoDeBarras = 6;

        public EtiquetaConteudo MontarProduto(Pedido pedido, ItemPedido item, Produto? produto, EtiquetaDimensao dimensao, EtiquetaContexto contexto)
        {
            var config = EtiquetaCampoConfig.FromJson(contexto?.EtiquetaProdutoCampos, isExpedicao: false);
            var colunas = dimensao.CaracteresPorLinha;
            var linhas = new List<EtiquetaLinha>();
            var avisos = new List<string>();
            var problemas = 0;

            void Corpo(string? texto, bool obrigatorio = false)
            {
                if (string.IsNullOrWhiteSpace(texto)) return;
                foreach (var linha in TextoEtiqueta.Envolver(texto, colunas))
                    linhas.Add(EtiquetaLinha.Corpo(linha));
            }

            void CorpoCortado(string? texto, string rotulo)
            {
                if (string.IsNullOrWhiteSpace(texto)) return;
                var inteiro = new string((texto ?? string.Empty).Where(c => !char.IsWhiteSpace(c)).ToArray());
                if (inteiro.Length <= colunas)
                {
                    Corpo(texto);
                    return;
                }

                // Nome e código de produto são as duas coisas que o conferente
                // bipa. Cortados, o bip não acha o item e a conferência volta
                // ao modo manual - então o corte é avisado, não silencioso.
                linhas.Add(EtiquetaLinha.Corpo(TextoEtiqueta.Cortar(texto, colunas) ?? string.Empty));
                avisos.Add($"{rotulo} não coube em {colunas} caracteres e foi cortado na etiqueta.");
                problemas++;
            }

            // Cabeçalho: o tipo de etiqueta e o pedido. Uma etiqueta solta no
            // balcão precisa se defender sozinha - sem isso, uma etiqueta de
            // produto e uma de expedição viram o mesmo retângulo na mão do
            // conferente.
            if (config.MostrarPedido)
            {
                linhas.Add(EtiquetaLinha.Titulo("PRODUTO"));
                linhas.Add(EtiquetaLinha.Destaque(TextoEtiqueta.Centralizar($"PEDIDO #{pedido.Id}", colunas)));
            }

            var nome = produto?.Nome;
            if (string.IsNullOrWhiteSpace(nome))
            {
                nome = $"Item #{item.Id}";
                avisos.Add($"O produto do item #{item.Id} não existe mais no cadastro; a etiqueta saiu sem o nome.");
                problemas++;
            }

            if (config.MostrarNome)
                CorpoCortado(nome, "Nome do produto");

            // O código exibido é o do snapshot do item, nunca o atual do
            // produto. Ver ItemPedido.CodigoBarras.
            var codigo = item.CodigoBarras;
            if (string.IsNullOrWhiteSpace(codigo) && !string.IsNullOrWhiteSpace(produto?.CodigoERP))
            {
                // Item criado antes do campo existir: cai no código atual, como
                // a conferência faz.
                codigo = produto!.CodigoERP;
            }

            var codificavel = CodigoBarras128.PodeCodificar(codigo);
            if (!codificavel && !string.IsNullOrWhiteSpace(codigo))
                avisos.Add($"O código \"{codigo}\" tem caractere fora do Code 128-B e a etiqueta não é bipável.");

            // O número legível e as barras são dois campos diferentes, e cada
            // um tem o seu interruptor: dá para imprimir só o número (quem não
            // tem leitor conferi no olho) ou as barras sem o número embaixo.
            // Antes o número vinha dentro do bloco das barras e este
            // <c>MostrarCodigo</c> ligava apenas o separador - o checkbox
            // "Código" da tela teria desligado uma linha divisória e deixado o
            // número impresso. Com os dois juntos e o separador vindo depois do
            // bloco, o resultado com tudo ligado é o mesmo de sempre.
            var imprimiuBlocoDeCodigo = false;

            if (config.MostrarCodigo && !string.IsNullOrWhiteSpace(codigo))
            {
                linhas.Add(EtiquetaLinha.Corpo(TextoEtiqueta.Centralizar(codigo, colunas)));
                imprimiuBlocoDeCodigo = true;
            }

            if (config.MostrarCodigoBarrasProduto && !string.IsNullOrWhiteSpace(codigo) && codificavel)
            {
                linhas.Add(EtiquetaLinha.Codigo(codigo!));
                imprimiuBlocoDeCodigo = true;
            }

            // O separador pertence ao bloco de código e some com ele: uma linha
            // divisória entre o cabeçalho e a quantidade não separa nada.
            if (imprimiuBlocoDeCodigo)
                linhas.Add(EtiquetaLinha.Separador());

            // Quantidade e preço: o conferente compara o que está na caixa com
            // estes dois números, e o preço é o do item no momento do pedido.
            if (config.MostrarPreco)
            {
                var esquerda = $"QTD: {TextoEtiqueta.Quantidade(item.Quantidade)}";
                var direita = TextoEtiqueta.Dinheiro(item.PrecoUnitario * item.Quantidade);
                var larguraEsq = Math.Max(esquerda.Length, colunas - direita.Length - 1);
                linhas.Add(EtiquetaLinha.Corpo(TextoEtiqueta.Lado(esquerda, direita, larguraEsq, direita.Length)));
            }

            var unidade = produto?.UnidadeVenda ?? produto?.Embalagem;
            if (!string.IsNullOrWhiteSpace(unidade))
                linhas.Add(EtiquetaLinha.Corpo($"UN: {unidade}"));

            if (config.MostrarPeso)
            {
                var peso = TextoEtiqueta.Quilos(item.PesoUnitario * item.Quantidade);
                if (!string.IsNullOrWhiteSpace(peso))
                    linhas.Add(EtiquetaLinha.Corpo($"PESO: {peso}"));
            }

            if (config.MostrarMarca)
            {
                var marca = produto?.Marca?.Nome;
                if (!string.IsNullOrWhiteSpace(marca))
                    linhas.Add(EtiquetaLinha.Corpo($"MARCA: {marca}"));
            }

            return new EtiquetaConteudo
            {
                Tipo = "Produto",
                PedidoId = pedido.Id,
                ItemPedidoId = item.Id,
                CodigoBarras = string.IsNullOrWhiteSpace(codigo) ? null : codigo,
                CodigoBarrasCodificavel = codificavel,
                Linhas = linhas,
                Problemas = problemas,
                AlturaEmLinhas = SomarAltura(linhas),
                Avisos = avisos
            };
        }

        public EtiquetaConteudo MontarExpedicao(Pedido pedido, int quantidadeItens, decimal pesoTotal, EtiquetaDimensao dimensao, EtiquetaContexto contexto)
        {
            var config = EtiquetaCampoConfig.FromJson(contexto?.EtiquetaExpedicaoCampos, isExpedicao: true);
            var colunas = dimensao.CaracteresPorLinha;
            var linhas = new List<EtiquetaLinha>();
            var avisos = new List<string>();
            var problemas = 0;

            void Corpo(string? texto)
            {
                if (string.IsNullOrWhiteSpace(texto)) return;
                foreach (var linha in TextoEtiqueta.Envolver(texto, colunas))
                    linhas.Add(EtiquetaLinha.Corpo(linha));
            }

            if (config.MostrarPedido)
            {
                linhas.Add(EtiquetaLinha.Titulo("EXPEDIÇÃO"));
                linhas.Add(EtiquetaLinha.Destaque(TextoEtiqueta.Centralizar($"PEDIDO #{pedido.Id}", colunas)));
            }

            if (pedido.TipoEntrega == "Retirada")
            {
                // Retirada no balcão não tem endereço de entrega. Imprimir o
                // endereço do cliente numa etiqueta de retirada manda o
                // motoboy a um lugar onde ninguém está.
                linhas.Add(EtiquetaLinha.Corpo("RETIRADA NO LOCAL"));
            }
            else
            {
                if (config.MostrarEndereco)
                {
                    linhas.Add(EtiquetaLinha.Corpo("DESTINATÁRIO"));
                    // O NOME também é snapshot, e não cadastro. O endereço abaixo
                    // vem do pedido; se o nome viesse do cliente, a etiqueta sairia
                    // montada de duas peças: para onde foi pedido, com o nome de
                    // hoje. Cliente que mudou de nome - ou de razão social, depois
                    // de virar MEI - passaria a receber a etiqueta com o nome novo,
                    // e o conferente não teria como casar o papel com o pedido.
                    //
                    // O cadastro só entra quando o pedido é anterior ao campo, ou
                    // quando o pedido foi feito sem nome nenhum. Nesses casos não há
                    // snapshot, e nome nenhum é melhor do que linha em branco.
                    var nome = pedido.SolicitanteNome ?? pedido.Cliente?.RazaoSocialNome;
                    if (string.IsNullOrWhiteSpace(nome))
                    {
                        avisos.Add("O pedido não tem destinatário preenchido.");
                        problemas++;
                    }
                    else
                    {
                        foreach (var linha in TextoEtiqueta.Envolver(nome!, colunas))
                            linhas.Add(EtiquetaLinha.Corpo(linha));
                    }

                    // Endereço do PEDIDO, nunca o do cadastro do cliente. Se o
                    // cliente mudou de endereço depois do pedido, a etiqueta tem que
                    // mandar para onde ele pediu, não para onde ele mora hoje.
                    var logradouro = string.Join(", ", new[]
                    {
                        pedido.Logradouro,
                        string.Join(" ", new[] { pedido.Numero, pedido.Complemento }.Where(p => !string.IsNullOrWhiteSpace(p)))
                    }.Where(p => !string.IsNullOrWhiteSpace(p)));

                    var cidade = string.Join(" / ", new[]
                    {
                        pedido.Cidade,
                        pedido.Estado
                    }.Where(p => !string.IsNullOrWhiteSpace(p)));

                    if (string.IsNullOrWhiteSpace(logradouro) || string.IsNullOrWhiteSpace(cidade))
                    {
                        avisos.Add("O endereço do pedido está incompleto; confirme antes de despachar.");
                        problemas++;
                    }

                    Corpo(logradouro);
                    Corpo(pedido.Bairro);
                    Corpo(cidade);

                    var cep = TextoEtiqueta.Cep(pedido.Cep);
                    if (string.IsNullOrWhiteSpace(cep))
                    {
                        avisos.Add("O pedido está sem CEP, que é o que o transportador usa para roteirizar.");
                        problemas++;
                    }
                    else
                    {
                        linhas.Add(EtiquetaLinha.Corpo($"CEP {cep}"));
                    }

                    if (!pedido.EnderecoConfere)
                    {
                        // O endereço ainda não foi confirmado por telefone. Isso vai
                        // impresso porque é a informação que o conferente precisa ter
                        // na mão antes de colar a etiqueta, e enterrar isso numa
                        // lista de exceções seria o jeito mais rápido de a etiqueta
                        // ser colada sem conferir.
                        linhas.Add(EtiquetaLinha.Destaque("ENDERECO NAO CONFERIDO"));
                        avisos.Add("O endereço ainda não foi conferido com o cliente.");
                    }
                }
            }

            if (config.MostrarPeso || config.MostrarValor)
            {
                linhas.Add(EtiquetaLinha.Separador());
            }

            if (config.MostrarValor)
            {
                var esquerda = $"ITENS: {quantidadeItens}";
                var direita = TextoEtiqueta.Dinheiro(pedido.ValorFinal);
                var larguraEsq = Math.Max(esquerda.Length, colunas - direita.Length - 1);
                linhas.Add(EtiquetaLinha.Corpo(TextoEtiqueta.Lado(esquerda, direita, larguraEsq, direita.Length)));
            }

            if (config.MostrarPeso)
            {
                var peso = TextoEtiqueta.Quilos(pesoTotal);
                if (!string.IsNullOrWhiteSpace(peso))
                    linhas.Add(EtiquetaLinha.Corpo($"PESO: {peso}"));
            }

            if (config.MostrarTelefone && !string.IsNullOrWhiteSpace(pedido.SolicitanteTelefone))
            {
                linhas.Add(EtiquetaLinha.Corpo($"TEL: {pedido.SolicitanteTelefone}"));
            }

            if (!string.IsNullOrWhiteSpace(pedido.Observacao))
            {
                linhas.Add(EtiquetaLinha.Corpo("OBS:"));
                // Observação é o lugar onde entra "entregar após as 14h" e
                // "portaria recebe até as 18h". Cortar isso é o tipo de perda
                // que o cliente cobra.
                foreach (var linha in TextoEtiqueta.Envolver(pedido.Observacao, colunas))
                    linhas.Add(EtiquetaLinha.Corpo(linha));
            }

            return new EtiquetaConteudo
            {
                Tipo = "Expedicao",
                PedidoId = pedido.Id,
                ItemPedidoId = 0,
                Linhas = linhas,
                Problemas = problemas,
                AlturaEmLinhas = SomarAltura(linhas),
                Avisos = avisos
            };
        }

        private static int SomarAltura(IEnumerable<EtiquetaLinha> linhas)
            => linhas.Sum(l => l.Papel == EtiquetaPapel.CodigoBarras ? LinhasDoCodigoDeBarras : EtiquetaDimensao.AlturaDeLinha(l.Papel));
    }
}
