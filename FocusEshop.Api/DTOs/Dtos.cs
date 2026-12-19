using System.ComponentModel.DataAnnotations;

namespace FocusEshop.Api.DTOs
{
    // Auth
    public class LoginRequestDto
    {
        public string Usuario { get; set; } = string.Empty;
        public string Senha { get; set; } = string.Empty;
    }

    public class ValidarSenhaMestreDto
    {
        public string Senha { get; set; } = string.Empty;
    }

    public class LoginEmpresaDto
    {
        public string Cnpj { get; set; } = string.Empty;
        public string Usuario { get; set; } = string.Empty;
        public string Senha { get; set; } = string.Empty;
    }

    public class LoginResponseDto
    {
        public string Token { get; set; } = string.Empty;
        public string Nome { get; set; } = string.Empty;
        public string Role { get; set; } = string.Empty;
        public int UsuarioId { get; set; }
        public List<string> Setores { get; set; } = new();
        public List<EmpresaResumoDto> Empresas { get; set; } = new();
    }

    // Usuários
    public class CriarUsuarioDto
    {
        public string Nome { get; set; } = string.Empty;
        public string UsuarioLogin { get; set; } = string.Empty;
        public string Senha { get; set; } = string.Empty;
        public string Perfil { get; set; } = "Comum";
        public List<int> SetoresIds { get; set; } = new();
        public List<int> EmpresasIds { get; set; } = new();
    }

    public class AtualizarUsuarioDto
    {
        public string Nome { get; set; } = string.Empty;
        public string UsuarioLogin { get; set; } = string.Empty;
        public string? Senha { get; set; }
        public string Perfil { get; set; } = "Comum";
        public bool Ativo { get; set; } = true;
        public List<int> SetoresIds { get; set; } = new();
        public List<int> EmpresasIds { get; set; } = new();
    }

    public class UsuarioResponseDto
    {
        public int Id { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string UsuarioLogin { get; set; } = string.Empty;
        public string Perfil { get; set; } = string.Empty;
        public bool Ativo { get; set; }
        public List<string> Setores { get; set; } = new();
        public List<EmpresaResumoDto> Empresas { get; set; } = new();
    }

    public class EmpresaResumoDto
    {
        public int Id { get; set; }
        public string NomeEmpresa { get; set; } = string.Empty;
        public string Slug { get; set; } = string.Empty;
        public int? EmpresaMatrizId { get; set; }
    }

    // Pedidos
    public class CriarPedidoDto
    {
        public int ClienteId { get; set; }
        public decimal ValorTotal { get; set; }
        public decimal PesoTotal { get; set; }
        public string? Observacao { get; set; }
        public string TipoEntrega { get; set; } = "Entrega";
        public string? TipoRota { get; set; }
        public string? Pagamento { get; set; }
        public int? PrazoPagamentoDias { get; set; }
        public decimal Desconto { get; set; }
        public decimal Acrescimo { get; set; }
        public List<CriarItemPedidoDto> Itens { get; set; } = new();
        public int? AtendimentoId { get; set; }

        /// <summary>
        /// Quanto o cliente entregou em dinheiro, quando o pagamento é
        /// dinheiro. Nulo quando o pagamento não é dinheiro ou quando não há
        /// troco. O troco é calculado pelo servidor e nunca vem no pedido.
        /// </summary>
        public decimal? ValorRecebido { get; set; }
    }

    public class SolicitacaoCatalogoDto
    {
        public string SolicitanteNome { get; set; } = string.Empty;
        public string SolicitanteTelefone { get; set; } = string.Empty;
        public string CpfCnpj { get; set; } = string.Empty;
        public string Cep { get; set; } = string.Empty;
        public string Logradouro { get; set; } = string.Empty;
        public string Numero { get; set; } = string.Empty;
        public string? Complemento { get; set; }
        public string Bairro { get; set; } = string.Empty;
        public string Cidade { get; set; } = string.Empty;
        public string Estado { get; set; } = string.Empty;
        public string TipoEntrega { get; set; } = "Entrega";
        public string? TipoRota { get; set; }
        public string? Pagamento { get; set; }
        public int? PrazoPagamentoDias { get; set; }
        public List<CriarItemPedidoDto> Itens { get; set; } = new();
        public string? CodigoCupom { get; set; }

        /// <summary>
        /// Quanto o cliente pretende entregar em dinheiro, para o pedido sair
        /// avisado de que precisa de troco.
        ///
        /// Entra pela rota anônima, e por isso não é prova de nada: é a
        /// declaração de quem pediu, e o servidor trata como tal - grava o
        /// troco mas não carimba o recebimento. Quem confirma o dinheiro é o
        /// balcão ou o motorista, em rota autenticada. O efeito de um valor
        /// inventado aqui é a empresa se preparar com um troco que o cliente
        /// não pediu; nunca é dinheiro a mais na conciliação.
        /// </summary>
        public decimal? ValorRecebido { get; set; }
    }

    public class CriarItemPedidoDto
    {
        public int ProdutoId { get; set; }
        public decimal Quantidade { get; set; }
        public decimal PrecoUnitario { get; set; }
        public decimal PesoUnitario { get; set; }
    }

    public class AtualizarPedidoDto
    {
        public string? TipoEntrega { get; set; }

        /// <summary>Ao mudar a rota, o frete por faixa é recalculado automaticamente.</summary>
        public string? TipoRota { get; set; }

        public string? Pagamento { get; set; }
        public int? PrazoPagamentoDias { get; set; }
        public string? Cep { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Complemento { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public decimal? Desconto { get; set; }
        public decimal? Acrescimo { get; set; }
        public decimal? ValorTotal { get; set; }
        public string? Observacao { get; set; }
        public List<AtualizarItemPedidoDto>? Itens { get; set; }

        /// <summary>
        /// Ver <see cref="InformarValorRecebido"/>: este campo sozinho não
        /// chega para dizer se o valor deve ser aplicado.
        /// </summary>
        public decimal? ValorRecebido { get; set; }

        /// <summary>
        /// Diz se <see cref="ValorRecebido"/> deve ser aplicado. Sem isto, nulo
        /// significaria duas coisas ao mesmo tempo - "não mexe no valor" e
        /// "limpa o valor" - e o operador não teria como corrigir um valor
        /// digitado errado: toda edição mandaria nulo e o valor antigo
        /// sobreviveria para sempre. Com isto, <c>true</c> aplica o que veio,
        /// inclusive nulo para limpar.
        /// </summary>
        public bool? InformarValorRecebido { get; set; }
    }

    /// <summary>
    /// Etiquetas do fluxo do pedido: separação, conferência e emissão de
    /// etiquetas ligadas/desligadas só para ele. Nulo = herda a configuração
    /// da empresa (etiquetas: nulo = permitido).
    /// </summary>
    public class EtiquetasFluxoPedidoDto
    {
        public bool? SeparacaoAtiva { get; set; }
        public bool? ConferenciaAtiva { get; set; }
        public bool? EmitirEtiquetas { get; set; }
    }

    /// <summary>
    /// Registro do dinheiro recebido na entrega ou no balcão. Vai em rota
    /// autenticada e o servidor carimbo a hora e o usuário, de modo que o
    /// carimbo não depende de quem manda o pedido.
    /// </summary>
    public class ReceberPagamentoDto
    {
        /// <summary>
        /// Quanto o cliente entregou. Tem de ser pelo menos o total do pedido e
        /// a forma de pagamento tem de ser dinheiro; o servidor recusa o resto.
        /// </summary>
        public decimal ValorRecebido { get; set; }
    }

    /// <summary>
    /// Nova tentativa de cartão para um pedido que ainda não pagou. O valor
    /// cobrado não vem daqui: é lido do pedido no servidor.
    /// </summary>
    public class TentarPagamentoDto
    {
        public string TokenCartao { get; set; } = string.Empty;
        public string? MetodoPagamentoProvedor { get; set; }
    }

    /// <summary>
    /// Corpo da notificação do provedor. Nada aqui é usado como verdade -
    /// o id serve só para localizar a linha e o servidor reconsulta a API do
    /// provedor antes de mudar qualquer status. Como o provedor manda o id
    /// ora como texto, ora como número, ele é <see cref="System.Text.Json.JsonElement"/>.
    /// </summary>
    public class NotificacaoPagamentoDto
    {
        public string? Type { get; set; }
        public string? Action { get; set; }
        public NotificacaoPagamentoDados? Data { get; set; }

        public class NotificacaoPagamentoDados
        {
            public System.Text.Json.JsonElement? Id { get; set; }
        }
    }

    public class AtualizarItemPedidoDto
    {
        public int Id { get; set; }
        public int? ProdutoId { get; set; }
        public decimal? Quantidade { get; set; }
        public decimal? PrecoUnitario { get; set; }
        public decimal? PesoUnitario { get; set; }
    }

    public class SepararItemDto
    {
        public int UsuarioId { get; set; }
    }

    /// <summary>
    /// Conferência por código de barras. O leitor é um teclado: bip e Enter. Por
    /// isso o código chega como string e o servidor decide a qual item ele pertence
    /// — a tela não sabe, e não deve supor.
    /// </summary>
    public class ConferirPorCodigoDto
    {
        public string Codigo { get; set; } = string.Empty;
        public int UsuarioId { get; set; }
    }

    // Clientes
    public class CriarClienteDto
    {
        public string RazaoSocialNome { get; set; } = string.Empty;
        public string? NomeFantasia { get; set; }
        public string CpfCnpj { get; set; } = string.Empty;
        public string? TipoPessoa { get; set; }
        public string? InscricaoEstadual { get; set; }
        public string? InscricaoMunicipal { get; set; }
        public string? Cep { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Complemento { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public string? Telefone { get; set; }
        public string? Email { get; set; }
        public string? RegimeTributario { get; set; }
        public int? VendedorId { get; set; }
    }

    // Contatos
    public class CriarContatoDto
    {
        public string Nome { get; set; } = string.Empty;
        public string Telefone { get; set; } = string.Empty;
        public string? Email { get; set; }
        public string? Cargo { get; set; }
        public int? ClienteId { get; set; }
    }

    public class AtualizarContatoDto
    {
        public string? Nome { get; set; }
        public string? Telefone { get; set; }
        public string? Email { get; set; }
        public string? Cargo { get; set; }
        public int? ClienteId { get; set; }
    }

    // Conversas / Chat
    public class CriarConversaDto
    {
        public string Titulo { get; set; } = string.Empty;
        public int? ClienteId { get; set; }
    }

    public class EnviarMensagemInternaDto
    {
        public int? UsuarioRemetenteId { get; set; }
        public string Texto { get; set; } = string.Empty;
        public string? UrlAnexo { get; set; }
    }

    public class VisualizarMensagensDto
    {
        public int UsuarioId { get; set; }
    }

    // Avisos / Mural
    public class CriarAvisoDto
    {
        public string Titulo { get; set; } = string.Empty;
        public string Conteudo { get; set; } = string.Empty;
        public int AutorId { get; set; }
        public int? SetorAlvoId { get; set; }
        public string? Tipo { get; set; }
    }

    // Logística
    public class GerarRotaDto
    {
        public int VeiculoId { get; set; }
        public int MotoristaId { get; set; }
        public List<int> PedidosIds { get; set; } = new();
    }

    public class CriarVeiculoDto
    {
        public string Modelo { get; set; } = string.Empty;
        public string Placa { get; set; } = string.Empty;
        public decimal PesoMaximo { get; set; }
    }

    // Logística terceirizada (sem frota própria)
    public class DespacharTerceirizadaDto
    {
        public List<int> PedidosIds { get; set; } = new();
    }

    // Motorista
    public class RegistroEntregaDto
    {
        public string Acao { get; set; } = string.Empty;
        public string? MotivoDevolucao { get; set; }
        public string? Observacao { get; set; }
    }

    public class EditarEntregaDto
    {
        public int? Ordem { get; set; }
        public string? Observacao { get; set; }
        public string? Status { get; set; }
    }

    public class VincularClienteDto
    {
        public int ClienteId { get; set; }
    }

    public class LiberarFinanceiroDto
    {
        public string? Observacao { get; set; }
    }

    // Atendimento
    public class CriarAtendimentoDto
    {
        public string Nome { get; set; } = string.Empty;
        public string? Telefone { get; set; }
        public string? Interesse { get; set; }
        public string? Origem { get; set; }
        public int? UsuarioId { get; set; }
    }

    public class NovaMensagemDto
    {
        public string Text { get; set; } = string.Empty;
        public string Sender { get; set; } = string.Empty;
        public int? UsuarioId { get; set; }
    }

    public class LeadUpdateDto
    {
        public string? Nome { get; set; }
        public string? Telefone { get; set; }
        public string? Bairro { get; set; }
        public string? Interesse { get; set; }
        public string? Quantidade { get; set; }
        public string? Embalagem { get; set; }
        public string? Pagamento { get; set; }
        public string? TipoCliente { get; set; }
        public bool? IAAtiva { get; set; }
    }

    // Enquetes
    public class CriarEnqueteDto
    {
        public string Titulo { get; set; } = string.Empty;
        public int AutorId { get; set; }
        public List<string> Opcoes { get; set; } = new();
    }

    public class VotarEnqueteDto
    {
        public int OpcaoEnqueteId { get; set; }
        public int UsuarioId { get; set; }
    }

    // Estoque
    public class AjustarEstoqueItemDto
    {
        public int ProdutoId { get; set; }
        public decimal Quantidade { get; set; }
    }

    public class AjustarEstoqueDto
    {
        public List<AjustarEstoqueItemDto> Itens { get; set; } = new();
    }

    // Carrinho do cliente
    public class CarrinhoItemDto
    {
        public int ProdutoId { get; set; }
        public decimal Quantidade { get; set; }
    }

    public class SalvarCarrinhoDto
    {
        public List<CarrinhoItemDto> Itens { get; set; } = new();
    }

    // Configuração do Sistema
    public class ConfiguracaoSistemaDto
    {
        public string NomeEmpresa { get; set; } = "Focus E-shop";
        public string? Cnpj { get; set; }
        public string? Slogan { get; set; }
        public string? Endereco { get; set; }
        public string? Cep { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public string? LogoUrl { get; set; }
        public string? Telefone { get; set; }
        public string? VideoUrl { get; set; }
        public string CorPrincipal { get; set; } = "#5500b2";
        public string Fonte { get; set; } = "classica";
        public string CorSecundaria { get; set; } = "#f97316";
        public string? CorFonte { get; set; }
        public string DesignEcommerce { get; set; } = "claro";
        public string? TituloHero { get; set; }
        public string? SubtextoHero { get; set; }
        public bool? ExibirNomeAbaixoLogo { get; set; }
        public bool? LogoEhLogotipo { get; set; }
        public string? TipoMenu { get; set; }
        public string? TipoCarrinho { get; set; }
        public string? LinksBio { get; set; }
        public string? Redirecionamentos { get; set; }
        public string? LinktreeAparencia { get; set; }
        public string? HeroImagemTipo { get; set; }
        public string? MascoteUrl { get; set; }
        public bool? FreteAtivo { get; set; }
        // Tipo de empresa e fluxo operacional
        public string? TipoEmpresa { get; set; }
        public bool? SeparacaoAtiva { get; set; }
        public bool? ConferenciaAtiva { get; set; }
        public bool? EntregaTerceirizada { get; set; }
        public bool? UsarRotas { get; set; }
        public bool? UsarPeso { get; set; }
        // SMTP E-mail
        public string? SmtpHost { get; set; }
        public int? SmtpPort { get; set; }
        public string? SmtpUsuario { get; set; }
        public string? SmtpSenha { get; set; }
        public string? SmtpNomeRemetente { get; set; }
        public string? SmtpEmailRemetente { get; set; }
        public bool? SmtpUsarSsl { get; set; }
        public bool? EmailNotificacoesAtivo { get; set; }
        // Carrinho Abandonado
        public bool? CarrinhoLembreteAtivo { get; set; }
        public int? CarrinhoLembreteMinutos { get; set; }
        public int? CarrinhoLembreteRepetir { get; set; }
        public int? CarrinhoLembreteIntervaloRepeticao { get; set; }
        public string? CarrinhoLembreteCanal { get; set; }
        // Evolution API (WhatsApp)
        public string? EvolutionApiUrl { get; set; }
        public string? EvolutionApiKey { get; set; }
        public string? EvolutionApiInstance { get; set; }
        public bool? EvolutionApiSsl { get; set; }
        // Google Maps (Prospecção)
        public string? GoogleMapsApiKey { get; set; }

        // Etiquetas e impressão
        // JSON com as flags de campos da etiqueta de expedição. Nulo = não mexer.
        public string? EtiquetaExpedicaoCampos { get; set; }

        // JSON com as flags de campos da etiqueta de produto. Nulo = não mexer.
        public string? EtiquetaProdutoCampos { get; set; }

        // Nome exato da impressora no Windows. Nulo = não mexer.
        public string? ImpressoraExpedicao { get; set; }
        public string? ImpressoraProduto { get; set; }

        // html | escpos | zpl. Nulo = não mexer.
        public string? ImpressaoFormatoPadrao { get; set; }

        // Frete "ida e volta" (entrega + coleta/retorno). true = cobra ida+volta
        // e registra TipoRota = "IdaEVolta" no pedido. Nulo = não mexer.
        public bool? FreteIdaEVoltaAtivo { get; set; }

        // Pagamento por cartão na vitrine. true/false = ligar/desligar a
        // oferta. Nulo = não mexer (mesmo acordo dos campos de etiqueta).
        public bool? PagamentoCartaoAtivo { get; set; }

        // Public Key do provedor, para o navegador montar o formulário.
        // Nulo = não mexer. String vazia = apagar a chave gravada.
        public string? MercadoPagoPublicKey { get; set; }

        // Access Token do Mercado Pago (criptografado no banco).
        // Nulo = não mexer. String vazia = apagar o token gravado.
        public string? MercadoPagoAccessToken { get; set; }

        // Personalização da vitrine (JSON versionado). Edição via endpoints /storefront.
        public string? StorefrontDraftJson { get; set; }
        public string? StorefrontPublishedJson { get; set; }
        public int? StorefrontSchemaVersion { get; set; }
    }

    public class MeioPagamentoDto
    {
        public int Id { get; set; }
        public string Nome { get; set; } = string.Empty;
        public string Tipo { get; set; } = string.Empty;
        public bool PermiteParcelamento { get; set; } = false;
        public int ParcelasMaximas { get; set; } = 0;
        public decimal TaxaPercentual { get; set; } = 0;
        public decimal TaxaFixa { get; set; } = 0;
        public bool Ativo { get; set; } = true;
        public int Ordem { get; set; } = 999;
        public string? ConfigExtras { get; set; }
    }

    public class StorefrontSaveDto
    {
        public string? DraftJson { get; set; }
        public int? SchemaVersion { get; set; }
    }

    /// <summary>
    /// Credenciais digitadas no formulário para um envio de teste, antes de
    /// salvar. A senha viaja só nesta requisição e não é gravada pelo endpoint.
    /// </summary>
    public class TestarEmailDto
    {
        public string? SmtpHost { get; set; }
        public int? SmtpPort { get; set; }
        public string? SmtpUsuario { get; set; }
        public string? SmtpSenha { get; set; }
        public bool SmtpUsarSsl { get; set; } = true;
        public string? SmtpNomeRemetente { get; set; }
        public string? SmtpEmailRemetente { get; set; }
        public string? Destinatario { get; set; }
    }

    public class FaixaFreteDto
    {
        public decimal AteKm { get; set; }
        public decimal Valor { get; set; }

        /// <summary>Preço da rota ida-e-volta. Nulo = o dobro de <see cref="Valor"/>.</summary>
        public decimal? ValorIdaVolta { get; set; }
    }

    /// <summary>
    /// Preço de frete por UF. Manda sobre a <see cref="FaixaFreteDto"/> quando a
    /// região do destino existe, e é o que mantém o frete calculável sem
    /// coordenada — a distância é indispensável para a escada, mas não para a
    /// região.
    /// </summary>
    public class RegiaoFreteDto
    {
        public string Uf { get; set; } = string.Empty;
        public decimal Valor { get; set; }

        /// <summary>Preço da rota ida-e-volta. Nulo = o dobro de <see cref="Valor"/>.</summary>
        public decimal? ValorIdaVolta { get; set; }
    }

    public class SimularFreteDto
    {
        public string? Cep { get; set; }

        /// <summary>"Ida" (padrão) ou "IdaEVolta".</summary>
        public string? TipoRota { get; set; }
    }

    /// <summary>
    /// Itens e contexto para o cálculo de um pedido. O servidor ignora qualquer
    /// valor informado aqui e recalcula tudo a partir do banco.
    /// </summary>
    public class CotacaoDto
    {
        public List<ItemCotacaoDto> Itens { get; set; } = new();
        public string? TipoEntrega { get; set; } = "Entrega";
        public string? TipoRota { get; set; }
        public string? Cep { get; set; }
        public string? CodigoCupom { get; set; }
        public string? CpfCnpj { get; set; }
        public int? ClienteId { get; set; }

        /// <summary>
        /// Quanto o cliente vai entregar, só para a prévia do troco. Não
        /// entra em nenhum cálculo de preço: o que o servidor devolve é
        /// <c>troco</c>, e é esse número que a tela mostra.
        /// </summary>
        public decimal? ValorRecebido { get; set; }

        /// <summary>Forma de pagamento escolhida, pelo mesmo motivo.</summary>
        public string? Pagamento { get; set; }
    }

    public class ItemCotacaoDto
    {
        public int ProdutoId { get; set; }
        public decimal Quantidade { get; set; }
    }

    // Promoções (Comercial)
    public class PromocaoProdutoDto
    {
        public int ProdutoId { get; set; }
        public decimal? PrecoPromocional { get; set; }
    }

    public class CriarPromocaoDto
    {
        public string Titulo { get; set; } = string.Empty;
        public string? Descricao { get; set; }
        public string Tipo { get; set; } = "percentual";
        public decimal Valor { get; set; }
        public DateTime? DataInicio { get; set; }
        public DateTime? DataFim { get; set; }
        public bool Ativa { get; set; } = true;

        /// <summary>"produto" (padrão) ou "frete".</summary>
        public string? Aplicacao { get; set; }

        /// <summary>
        /// Regras de desconto. Vazio = usar <see cref="Tipo"/>/<see cref="Valor"/>
        /// como uma única regra, que é o que o formulário atual envia.
        /// </summary>
        public List<PromocaoRegraDto>? Regras { get; set; }

        public List<PromocaoProdutoDto> Produtos { get; set; } = new();
    }

    public class PromocaoRegraDto
    {
        /// <summary>percentual | valor | frete_gratis | valor_minimo</summary>
        public string Tipo { get; set; } = "percentual";

        /// <summary>subtrai (padrão) | sobreposicao</summary>
        public string? Operador { get; set; }

        public decimal Valor { get; set; }
    }

    // Banners de venda (loja pública)
    public class CriarBannerDto
    {
        public string Titulo { get; set; } = string.Empty;
        public string? Subtitulo { get; set; }
        public string ImagemUrl { get; set; } = string.Empty;
        public string LinkTipo { get; set; } = string.Empty;
        public string? LinkValor { get; set; }
        public string Posicao { get; set; } = "ambos";
        public int Ordem { get; set; }
        public bool Ativo { get; set; } = true;
        public DateTime? DataInicio { get; set; }
        public DateTime? DataFim { get; set; }
    }

    public class CriarEmpresaDto
    {
        public string NomeEmpresa { get; set; } = string.Empty;
        public string? Cnpj { get; set; }
        public string? Slogan { get; set; }
        public string? Endereco { get; set; }
        public string? Cep { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public string? LogoUrl { get; set; }
        public string? Telefone { get; set; }
        public string? VideoUrl { get; set; }
        public string? CorPrincipal { get; set; }
        public string? Fonte { get; set; }
        public string? CorSecundaria { get; set; }
        public string? CorFonte { get; set; }
        public string? DesignEcommerce { get; set; }
        public string? TituloHero { get; set; }
        public string? SubtextoHero { get; set; }
        public bool? ExibirNomeAbaixoLogo { get; set; }
        public string? TipoMenu { get; set; }
        public string? TipoCarrinho { get; set; }
        public string? HeroImagemTipo { get; set; }
        public string? MascoteUrl { get; set; }
        public bool? FreteAtivo { get; set; }
        public int? EmpresaMatrizId { get; set; }
        public string? Login { get; set; }
        public string? Senha { get; set; }
        // Tipo de empresa e fluxo operacional
        public string? TipoEmpresa { get; set; }
        public bool? SeparacaoAtiva { get; set; }
        public bool? ConferenciaAtiva { get; set; }
        public bool? EntregaTerceirizada { get; set; }
        public bool? UsarRotas { get; set; }
        public bool? UsarPeso { get; set; }

        // Módulos opcionais (ligados pela Focus)
        public bool? ModuloFinanceiroAtivo { get; set; }
        public bool? ModuloMercadoPagoAtivo { get; set; }
        public bool? ModuloWhatsappAtivo { get; set; }
        public bool? ModuloIfoodAtivo { get; set; }
        public bool? ModuloBancoExternoAtivo { get; set; }

        // Chaves de API (configuradas pela Focus no perfil da empresa)
        public string? EvolutionApiUrl { get; set; }
        public string? EvolutionApiKey { get; set; }
        public string? EvolutionApiInstance { get; set; }
        public bool? EvolutionApiSsl { get; set; }
        public string? GoogleMapsApiKey { get; set; }
        public string? MercadoPagoPublicKey { get; set; }
        public string? MercadoPagoAccessToken { get; set; }

        // Etiquetas e impressão
        public string? EtiquetaExpedicaoCampos { get; set; }
        public string? EtiquetaProdutoCampos { get; set; }
        public string? ImpressoraExpedicao { get; set; }
        public string? ImpressoraProduto { get; set; }
        public string? ImpressaoFormatoPadrao { get; set; }
    }

    public class AtualizarEmpresaDto
    {
        public string? NomeEmpresa { get; set; }
        public string? Cnpj { get; set; }
        public string? Slogan { get; set; }
        public string? Endereco { get; set; }
        public string? Cep { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public string? LogoUrl { get; set; }
        public string? Telefone { get; set; }
        public string? VideoUrl { get; set; }
        public string? CorPrincipal { get; set; }
        public string? Fonte { get; set; }
        public string? CorSecundaria { get; set; }
        public string? CorFonte { get; set; }
        public string? DesignEcommerce { get; set; }
        public string? TituloHero { get; set; }
        public string? SubtextoHero { get; set; }
        public bool? ExibirNomeAbaixoLogo { get; set; }
        public string? TipoMenu { get; set; }
        public string? TipoCarrinho { get; set; }
        public string? HeroImagemTipo { get; set; }
        public string? MascoteUrl { get; set; }
        public bool? FreteAtivo { get; set; }
        public int? EmpresaMatrizId { get; set; }
        public string? Slug { get; set; }
        public bool? Ativo { get; set; }
        // Tipo de empresa e fluxo operacional
        public string? TipoEmpresa { get; set; }
        public bool? SeparacaoAtiva { get; set; }
        public bool? ConferenciaAtiva { get; set; }
        public bool? EntregaTerceirizada { get; set; }
        public bool? UsarRotas { get; set; }
        public bool? UsarPeso { get; set; }

        // Módulos opcionais (ligados pela Focus)
        public bool? ModuloFinanceiroAtivo { get; set; }
        public bool? ModuloMercadoPagoAtivo { get; set; }
        public bool? ModuloWhatsappAtivo { get; set; }
        public bool? ModuloIfoodAtivo { get; set; }
        public bool? ModuloBancoExternoAtivo { get; set; }

        // Chaves de API (configuradas pela Focus no perfil da empresa)
        public string? EvolutionApiUrl { get; set; }
        public string? EvolutionApiKey { get; set; }
        public string? EvolutionApiInstance { get; set; }
        public bool? EvolutionApiSsl { get; set; }
        public string? GoogleMapsApiKey { get; set; }
        public string? MercadoPagoPublicKey { get; set; }
        public string? MercadoPagoAccessToken { get; set; }
        /// <summary>Senha SMTP / senha de app / API key. Nulo = não mexe; vazio limpa.</summary>
        public string? SmtpSenha { get; set; }

        // Etiquetas e impressão
        public string? EtiquetaExpedicaoCampos { get; set; }
        public string? EtiquetaProdutoCampos { get; set; }
        public string? ImpressoraExpedicao { get; set; }
        public string? ImpressoraProduto { get; set; }
        public string? ImpressaoFormatoPadrao { get; set; }
    }

    public class TrocarEmpresaDto
    {
        public int EmpresaId { get; set; }
    }

    public class ResolverCnpjDto
    {
        public string? Cnpj { get; set; }
    }

    // Cupons
    public class CupomProdutoDto
    {
        public int ProdutoId { get; set; }
    }

    public class CupomClienteDto
    {
        public int ClienteId { get; set; }
    }

    public class CriarCupomDto
    {
        public string Codigo { get; set; } = string.Empty;
        public string? Descricao { get; set; }
        public string Tipo { get; set; } = "percentual";
        public decimal Valor { get; set; }
        public string AplicavelEm { get; set; } = "pedido";
        public decimal? ValorMinimoPedido { get; set; }
        public decimal? ValorMaximoDesconto { get; set; }
        public int? UsosMaximos { get; set; }
        public DateTime? DataInicio { get; set; }
        public DateTime? DataFim { get; set; }
        public bool Ativo { get; set; } = true;
        public List<CupomProdutoDto> Produtos { get; set; } = new();
        public List<CupomClienteDto> Clientes { get; set; } = new();
    }

    public class ValidarCupomDto
    {
        public string Codigo { get; set; } = string.Empty;
        public decimal ValorPedido { get; set; }
        public string? CpfCnpj { get; set; }
        public List<int>? ProdutosIds { get; set; }
    }

    public class AplicarCupomDto
    {
        public string Codigo { get; set; } = string.Empty;

        /// <summary>
        /// Mantido por compatibilidade com o contrato anterior. O cálculo agora é
        /// feito no servidor a partir dos produtos cadastrados, então este valor
        /// não é mais usado para calcular o desconto.
        /// </summary>
        public decimal ValorPedido { get; set; }

        /// <summary>Idem <see cref="ValorPedido"/>: ignorado no cálculo.</summary>
        public decimal ValorFrete { get; set; }

        public string? CpfCnpj { get; set; }
        public int? ClienteId { get; set; }
        public List<int>? ProdutosIds { get; set; }

        /// <summary>Itens com quantidade. Tem precedência sobre <see cref="ProdutosIds"/>.</summary>
        public List<ItemCotacaoDto>? Itens { get; set; }

        public string? TipoEntrega { get; set; }
        public string? TipoRota { get; set; }
        public string? Cep { get; set; }
    }

    // Bots
    public class BotConfigDto
    {
        public string Nome { get; set; } = string.Empty;
        public string TipoTrigger { get; set; } = "PalavraChave";
        public string ValorTrigger { get; set; } = string.Empty;
        public string TipoReacao { get; set; } = "Texto";
        public string TextoResposta { get; set; } = string.Empty;
        public string AcaoBot { get; set; } = "Responder";
        public string? CampoLead { get; set; }
        public int Ordem { get; set; }
        public bool Ativo { get; set; } = true;
    }

    // Prospecção Google Maps
    public class BuscaProspeccaoDto
    {
        public string? EnderecoOuCidade { get; set; }
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public int RaioKm { get; set; } = 5;
        public List<string> Categorias { get; set; } = new();
        public int Limite { get; set; } = 20;
        public string? ProximoToken { get; set; }
    }

    public class EmpresaEncontradaDto
    {
        public string Nome { get; set; } = string.Empty;
        public string Endereco { get; set; } = string.Empty;
        public string? Telefone { get; set; }
        public double? Avaliacao { get; set; }
        public int? TotalAvaliacoes { get; set; }
        public string? Site { get; set; }
        public string? PlaceId { get; set; }
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public string? Categoria { get; set; }
        public bool AbertoAgora { get; set; }
    }

    public class ResultadoBuscaDto
    {
        public List<EmpresaEncontradaDto> Resultados { get; set; } = new();
        public string? ProximoToken { get; set; }
        public int TotalEncontrado { get; set; }
    }

    public class SalvarProspectDto
    {
        public string NomeEmpresa { get; set; } = string.Empty;
        public string? NomeFantasia { get; set; }
        public string? EnderecoCompleto { get; set; }
        public string? Logradouro { get; set; }
        public string? Numero { get; set; }
        public string? Bairro { get; set; }
        public string? Cidade { get; set; }
        public string? Estado { get; set; }
        public string? Cep { get; set; }
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public string? Telefone { get; set; }
        public string? Email { get; set; }
        public string? Site { get; set; }
        public string? Categoria { get; set; }
        public string? PlaceId { get; set; }
        public double? Rating { get; set; }
        public int? TotalAvaliacoes { get; set; }
    }

    public class AtualizarProspectDto
    {
        public string? Status { get; set; }
        public string? Observacoes { get; set; }
    }

    public class ProspectResponseDto
    {
        public int Id { get; set; }
        public string NomeEmpresa { get; set; } = string.Empty;
        public string NomeFantasia { get; set; } = string.Empty;
        public string EnderecoCompleto { get; set; } = string.Empty;
        public string Logradouro { get; set; } = string.Empty;
        public string Numero { get; set; } = string.Empty;
        public string Bairro { get; set; } = string.Empty;
        public string Cidade { get; set; } = string.Empty;
        public string Estado { get; set; } = string.Empty;
        public string Cep { get; set; } = string.Empty;
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public string Telefone { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string? Site { get; set; }
        public string Categoria { get; set; } = string.Empty;
        public string? PlaceId { get; set; }
        public double? Rating { get; set; }
        public int? TotalAvaliacoes { get; set; }
        public string Status { get; set; } = "Novo";
        public string? Observacoes { get; set; }
        public DateTime DataCriacao { get; set; }
        public DateTime DataAtualizacao { get; set; }
    }
    // ---------- Impressao / etiquetas ----------

    /// <summary>
    /// Pedido de emissão de etiquetas.
    ///
    /// Sem <c>ModeloId</c> o servidor escolhe o modelo padrão do tipo. Com ele,
    /// o modelo precisa ser do mesmo tipo - pedir etiqueta de expedição em um
    /// modelo de produto produziria uma etiqueta sem o endereço do cliente.
    /// </summary>
    public class EmitirEtiquetasDto
    {
        public int PedidoId { get; set; }

        /// <summary>Expedicao ou Produto.</summary>
        public string Tipo { get; set; } = "Produto";

        /// <summary>Modelo de etiqueta. Vazio usa o padrão do tipo.</summary>
        public int? ModeloId { get; set; }

        /// <summary>Restringe a um item específico. Vazio emite para todos.</summary>
        public List<int>? ItemIds { get; set; }
    }

    /// <summary>
    /// Modelo de etiqueta (geometria física do rolo). Usado pelo CRUD da aba
    /// Configurações → Etiquetas.
    /// </summary>
    public class EtiquetaModeloDto
    {
        public string Nome { get; set; } = string.Empty;

        /// <summary>Expedicao ou Produto.</summary>
        public string Tipo { get; set; } = "Expedicao";

        public decimal LarguraMm { get; set; } = 100;
        public decimal AlturaMm { get; set; } = 150;
        public decimal MargemMm { get; set; } = 2;
        public decimal AlturaLinhaMm { get; set; } = 4;
        public decimal TamanhoFonteMm { get; set; } = 2.5m;
        public int Dpi { get; set; } = 203;
        public bool Ativo { get; set; } = true;
        public bool Padrao { get; set; }
    }

    public class ReimprimirEtiquetaDto
    {
        /// <summary>
        /// Por que reimprimir. Obrigatório: as duas etiquetas do mesmo item são
        /// indistinguíveis no papel, e sem o motivo ninguém consegue dizer
        /// depois qual delas foi colada na caixa.
        /// </summary>
        public string Motivo { get; set; } = string.Empty;
    }

    /// <summary>
    /// Agente pegando um trabalho da fila.
    ///
    /// <c>Impressora</c> é opcional: sem ela, o servidor grava a impressora
    /// configurada na empresa para o tipo de etiqueta daquele trabalho.
    ///
    /// Este não é o motivo da reimpressão (<see cref="ReimprimirEtiquetaDto.Motivo"/>).
    /// A gravação de reivindicação lia esse outro DTO como se o motivo fosse o
    /// nome da impressora: um motivo de reimpressão teria sido gravado no campo
    /// da impressora, e o nome da impressora enviado pelo agente, descartado.
    /// São campos de intenções diferentes e cada um ficou no seu DTO.
    /// </summary>
    public class ReivindicarTrabalhoDto
    {
        public string? Impressora { get; set; }
    }

    /// <summary>Agente registrando o retorno da impressora.</summary>
    public class ConcluirImpressaoDto
    {
        public string? Impressora { get; set; }
    }

    public class FalharImpressaoDto
    {
        public string Erro { get; set; } = string.Empty;
    }

    /// <summary>
    /// Transferência de estoque entre filiais.
    ///
    /// O par de produtos é explícito porque cada filial tem as suas próprias
    /// linhas de produto, sem identidade compartilhada entre elas - o servidor
    /// não tem como saber que o produto 12 da matriz e o produto 40 da filial
    /// são a mesma mercadoria, e chutear isso move estoque errado.
    /// </summary>
    public class TransferirEstoqueDto
    {
        /// <summary>Filial que recebe a mercadoria.</summary>
        public int EmpresaDestinoId { get; set; }

        /// <summary>Produto debitado, no catálogo da filial atual.</summary>
        public int ProdutoId { get; set; }

        /// <summary>
        /// Produto creditado, no catálogo do destino. Vazio cria a linha lá,
        /// clonando o produto de origem com saldo zero.
        /// </summary>
        public int? ProdutoDestinoId { get; set; }

        public decimal Quantidade { get; set; }

        public string? Observacao { get; set; }
    }

    /// <summary>Transferência de pedido entre filiais.</summary>
    public class TransferirPedidoDto
    {
        /// <summary>Filial que passa a ser responsável pelo pedido.</summary>
        public int EmpresaDestinoId { get; set; }

        public string? Motivo { get; set; }

        /// <summary>
        /// Item do pedido -> produto equivalente na filial de destino.
        ///
        /// O servidor casa por código quando o código é único no destino, mas
        /// duas filiais podem ter "001" para mercadorias diferentes. Nesse caso
        /// é o operador quem aponta, e este mapa é a resposta dele.
        /// </summary>
        public Dictionary<int, int>? ProdutosPorItem { get; set; }
    }

    // =====================================================================
    // Módulo Financeiro — Títulos a pagar / a receber
    // =====================================================================

    public class CriarTituloDto
    {
        [Required]
        [StringLength(20)]
        public string Tipo { get; set; } = "Receber"; // Pagar | Receber

        [Required]
        [StringLength(200)]
        public string Descricao { get; set; } = string.Empty;

        [StringLength(100)]
        public string? NumeroDocumento { get; set; }

        [Required]
        [Range(0.01, double.MaxValue)]
        public decimal ValorTotal { get; set; }

        public int? ClienteId { get; set; }

        public DateTime DataEmissao { get; set; } = DateTime.UtcNow;
        public DateTime? DataVencimento { get; set; }

        [StringLength(500)]
        public string? Observacao { get; set; }

        /// <summary>Parcelas a gerar. Se vazio, cria título sem parcelas (à vista).</summary>
        public List<CriarParcelaDto>? Parcelas { get; set; }
    }

    public class CriarParcelaDto
    {
        public int NumeroParcela { get; set; }

        [Required]
        [Range(0.01, double.MaxValue)]
        public decimal Valor { get; set; }

        public DateTime DataVencimento { get; set; }

        [StringLength(500)]
        public string? Observacao { get; set; }
    }

    public class AtualizarTituloDto
    {
        [StringLength(200)]
        public string? Descricao { get; set; }

        [StringLength(100)]
        public string? NumeroDocumento { get; set; }

        [Range(0.01, double.MaxValue)]
        public decimal? ValorTotal { get; set; }

        public int? ClienteId { get; set; }

        public DateTime? DataVencimento { get; set; }

        [StringLength(500)]
        public string? Observacao { get; set; }
    }

    public class BaixarParcelaDto
    {
        [Required]
        [Range(0.01, double.MaxValue)]
        public decimal ValorPago { get; set; }

        public DateTime? DataPagamento { get; set; }

        [StringLength(500)]
        public string? Observacao { get; set; }
    }

    public class ParcelaResponseDto
    {
        public int Id { get; set; }
        public int NumeroParcela { get; set; }
        public decimal Valor { get; set; }
        public decimal? ValorPago { get; set; }
        public DateTime DataVencimento { get; set; }
        public DateTime? DataPagamento { get; set; }
        public string Status { get; set; } = string.Empty; // Pendente, Pago, Atrasado, Cancelado
        public string? Observacao { get; set; }
    }

    public class TituloResponseDto
    {
        public int Id { get; set; }
        public string Tipo { get; set; } = string.Empty; // Pagar | Receber
        public string Descricao { get; set; } = string.Empty;
        public string? NumeroDocumento { get; set; }
        public decimal ValorTotal { get; set; }
        public decimal ValorPago { get; set; }
        public decimal SaldoDevedor => ValorTotal - ValorPago;
        public string Status { get; set; } = string.Empty; // Aberto, Parcial, Quitado, Vencido, Cancelado
        public int? ClienteId { get; set; }
        public string? ClienteNome { get; set; }
        public DateTime DataEmissao { get; set; }
        public DateTime? DataVencimento { get; set; }
        public string? Observacao { get; set; }
        public List<ParcelaResponseDto> Parcelas { get; set; } = new();
    }

    public class TituloListItemDto
    {
        public int Id { get; set; }
        public string Tipo { get; set; } = string.Empty;
        public string Descricao { get; set; } = string.Empty;
        public string? NumeroDocumento { get; set; }
        public string? ClienteNome { get; set; }
        public decimal ValorTotal { get; set; }
        public decimal SaldoDevedor { get; set; }
        public string Status { get; set; } = string.Empty;
        public DateTime? DataVencimento { get; set; }

        /// <summary>Parcelas em aberto (não pagas nem canceladas) e total válido.</summary>
        public int ParcelasPagas { get; set; }
        public int ParcelasTotal { get; set; }

        /// <summary>Vencimento da próxima parcela em aberto, se houver.</summary>
        public DateTime? ProximoVencimento { get; set; }

        public bool Vencido => (ProximoVencimento ?? DataVencimento) is DateTime v
            && v.Date < DateTime.UtcNow.Date && Status != "Quitado" && Status != "Cancelado";
    }

    public class ListarTitulosQueryDto
    {
        public string? Tipo { get; set; } // Pagar | Receber
        public string? Status { get; set; }
        public int? ClienteId { get; set; }
        public DateTime? VencimentoDe { get; set; }
        public DateTime? VencimentoAte { get; set; }
        public string? Busca { get; set; } // descricao, documento, cliente
        public int Pagina { get; set; } = 1;
        public int TamanhoPagina { get; set; } = 50;
    }

    // =====================================================================
    // Módulo Financeiro — Sugestão de bloqueio de cliente
    // =====================================================================

    public class CriarSugestaoBloqueioClienteDto
    {
        [Required]
        public int ClienteId { get; set; }

        [Required]
        [StringLength(1000)]
        public string Motivo { get; set; } = string.Empty;
    }

    public class AvaliarSugestaoBloqueioClienteDto
    {
        [Required]
        [StringLength(20)]
        public string Status { get; set; } = "Aprovada"; // Aprovada | Rejeitada

        [StringLength(1000)]
        public string? ObservacaoAnalise { get; set; }
    }

    public class SugestaoBloqueioClienteResponseDto
    {
        public int Id { get; set; }
        public int ClienteId { get; set; }
        public string? ClienteNome { get; set; }
        public string? ClienteCpfCnpj { get; set; }
        public string Motivo { get; set; } = string.Empty;
        public string Status { get; set; } = string.Empty; // Pendente, Aprovada, Rejeitada
        public int SugeridoPorUsuarioId { get; set; }
        public string? SugeridoPorNome { get; set; }
        public DateTime SugeridoEm { get; set; }
        public int? AnalisadoPorUsuarioId { get; set; }
        public string? AnalisadoPorNome { get; set; }
        public DateTime? AnalisadoEm { get; set; }
        public string? ObservacaoAnalise { get; set; }
        public bool ClienteBloqueado { get; set; }
    }
}
