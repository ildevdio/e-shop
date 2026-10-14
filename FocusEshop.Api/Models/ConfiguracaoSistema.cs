namespace FocusEshop.Api.Models
{
    public class ConfiguracaoSistema
    {
        public int Id { get; set; }
        public string NomeEmpresa { get; set; } = "Focus E-shop";
        public string Slug { get; set; } = "focus-eshop";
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
        public string CorPrincipal { get; set; } = "#0a0a0a";
        public string Fonte { get; set; } = "classica";
        public string CorSecundaria { get; set; } = "#f97316";
        public string? CorFonte { get; set; }
        public string DesignEcommerce { get; set; } = "claro";
        public string? TituloHero { get; set; }
        public string? SubtextoHero { get; set; }
        public bool ExibirNomeAbaixoLogo { get; set; } = true;
        public bool LogoEhLogotipo { get; set; }
        public string TipoMenu { get; set; } = "dock";
        public string TipoCarrinho { get; set; } = "pagina";
        public string? LinksBio { get; set; }
        public string? Redirecionamentos { get; set; }

        // Aparência da página de Links (Linktree)
        public string? LinktreeAparencia { get; set; }
        public string HeroImagemTipo { get; set; } = "produto";
        public string? MascoteUrl { get; set; }
        public bool FreteAtivo { get; set; }
        public double? Latitude { get; set; }
        public double? Longitude { get; set; }
        public bool Ativo { get; set; } = true;

        // Hierarquia matriz/filial
        public int? EmpresaMatrizId { get; set; }
        public ConfiguracaoSistema? EmpresaMatriz { get; set; }
        public ICollection<ConfiguracaoSistema> Filiais { get; set; } = new List<ConfiguracaoSistema>();

        // SMTP E-mail
        public string? SmtpHost { get; set; }
        public int? SmtpPort { get; set; }
        public string? SmtpUsuario { get; set; }
        public string? SmtpSenha { get; set; }
        public string? SmtpNomeRemetente { get; set; }
        public string? SmtpEmailRemetente { get; set; }
        public bool SmtpUsarSsl { get; set; } = true;
        public bool EmailNotificacoesAtivo { get; set; }

        // Carrinho Abandonado
        public bool CarrinhoLembreteAtivo { get; set; }
        public int CarrinhoLembreteMinutos { get; set; } = 30;
        public int CarrinhoLembreteRepetir { get; set; } = 1;
        public int CarrinhoLembreteIntervaloRepeticao { get; set; } = 120;
        public string CarrinhoLembreteCanal { get; set; } = "email";

        // Evolution API (WhatsApp)
        public string? EvolutionApiUrl { get; set; }
        public string? EvolutionApiKey { get; set; }
        public string? EvolutionApiInstance { get; set; }
        public bool EvolutionApiSsl { get; set; } = true;

        // Tipo de empresa e fluxo operacional
        public string TipoEmpresa { get; set; } = "distribuidora";
        public bool SeparacaoAtiva { get; set; } = true;
        public bool ConferenciaAtiva { get; set; } = true;
        public bool EntregaTerceirizada { get; set; }
        public bool UsarRotas { get; set; } = true;
        public bool UsarPeso { get; set; } = true;

        // Google Maps (Prospecção)
        public string? GoogleMapsApiKey { get; set; }

        // Etiquetas - campos a imprimir (JSON com flags por tipo)
        /// <summary>
        /// JSON com flags de quais campos imprimir na etiqueta de Expedição.
        /// Ex.: {"mostrarLogo":true,"mostrarEndereco":true,"mostrarTelefone":true,"mostrarPeso":true,"mostrarValor":true,"mostrarCodigoBarras":true}
        /// </summary>
        public string? EtiquetaExpedicaoCampos { get; set; }

        /// <summary>
        /// JSON com flags de quais campos imprimir na etiqueta de Produto.
        /// Ex.: {"mostrarNome":true,"mostrarCodigo":true,"mostrarCodigoBarras":true,"mostrarPreco":true,"mostrarPedido":true,"mostrarMarca":true}
        /// </summary>
        public string? EtiquetaProdutoCampos { get; set; }

        // Impressoras (nome do Windows / agente)
        /// <summary>Nome da impressora Windows para etiquetas de Expedição.</summary>
        public string? ImpressoraExpedicao { get; set; }

        /// <summary>Nome da impressora Windows para etiquetas de Produto.</summary>
        public string? ImpressoraProduto { get; set; }

        /// <summary>
        /// Formato de saída padrão: "html", "escpos" ou "zpl".
        ///
        /// Pendente: gravado e validado, mas ainda não lido por nenhum caminho
        /// de emissão - a tela de impressão abre HTML e o agente ainda não
        /// existe, então hoje cada destino escolhe o formato por conta própria.
        /// A preferência fica guardada para quando a emissão passar a respeitá-la.
        /// </summary>
        public string? ImpressaoFormatoPadrao { get; set; } = "html";

        /// <summary>
        /// Se a loja oferece frete "ida e volta" (entrega + coleta/retorno).
        /// Quando ativo, o frete é cobrado em dobro (ida + volta) e o pedido
        /// registra TipoRota = "IdaEVolta". É decisão da operação, não do cliente.
        /// </summary>
        public bool FreteIdaEVoltaAtivo { get; set; } = false;

        /// <summary>
        /// Oferece cartão de crédito/débito no checkout da vitrine.
        ///
        /// A chave é o desejo da loja; a capacidade é outra coisa e vem de
        /// <c>cartaoDisponivel</c> (existe Access Token no servidor). Só o
        /// primeiro é lido pelo comprador, e o cartão só aparece quando os
        /// dois forem verdade - um interruptor ligado sem credencial
        /// mostraria um formulário que não pode ser cobrado.
        /// </summary>
        public bool PagamentoCartaoAtivo { get; set; } = false;

        /// <summary>
        /// Public Key do Mercado Pago, para o formulário de cartão montar no
        /// navegador.
        ///
        /// É chave pública mesmo e vai para a vitrine de propósito: identifica
        /// a aplicação, não autentica, não cobra.
        /// </summary>
        public string? MercadoPagoPublicKey { get; set; }

        /// <summary>
        /// Access Token do Mercado Pago (criptografado no banco).
        /// Cada empresa tem o seu. Null = usa fallback do .env (MP_ACCESS_TOKEN).
        /// </summary>
        public string? MercadoPagoAccessToken { get; set; }
    }
}
