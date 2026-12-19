using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Pagamentos;
using FocusEshop.Api.Services.Storefront;
using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ConfiguracoesController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly ITenantContext _tenant;
        private readonly IAuthService _authService;
        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IFreteService _frete;

        public ConfiguracoesController(AppDbContext context, ITenantContext tenant, IAuthService authService, IHttpClientFactory httpClientFactory, IFreteService frete)
        {
            _context = context;
            _tenant = tenant;
            _authService = authService;
            _httpClientFactory = httpClientFactory;
            _frete = frete;
        }

        // Rota pública: a vitrine chama no boot para aplicar o tema. Segredos de
        // integração (SMTP, Evolution API, Google Maps) só saem para sessão autenticada.
        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetConfiguracao()
        {
            // Usa o tenant resolvido pelo middleware (via header X-Tenant-Slug ou query slug)
            // Se não houver tenant resolvido, tenta buscar pela primeira empresa ativa (fallback para compatibilidade)
            var config = _tenant.EmpresaId > 0
                ? await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId && c.Ativo)
                : await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Ativo);

            if (config == null)
                return NotFound(new { message = "Empresa não encontrada." });

            return Ok(await ConfigDto(config, User.Identity?.IsAuthenticated == true));
        }

        [HttpGet("seo/{slug}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetSeo(string slug)
        {
            var config = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Slug == slug.Trim().ToLower());

            if (config == null || !config.Ativo)
                return NotFound(new { message = "Loja não encontrada." });

            return Ok(new
            {
                slug = config.Slug,
                nomeEmpresa = config.NomeEmpresa,
                slogan = config.Slogan,
                logourl = config.LogoUrl,
                corPrincipal = config.CorPrincipal,
                tipoEmpresa = config.TipoEmpresa,
                ativo = config.Ativo
            });
        }

        [HttpGet("seo/sitemap")]
        [AllowAnonymous]
        public async Task<IActionResult> GetSitemap()
        {
            var lojas = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(c => c.Ativo && c.Slug != "focus")
                .OrderBy(c => c.NomeEmpresa)
                .Select(c => new
                {
                    slug = c.Slug,
                    nomeEmpresa = c.NomeEmpresa,
                    slogan = c.Slogan,
                    logourl = c.LogoUrl
                })
                .ToListAsync();

            return Ok(lojas);
        }

        [HttpPut]
        public async Task<IActionResult> AtualizarConfiguracao([FromBody] ConfiguracaoSistemaDto dto)
        {
            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            if (config == null)
                return NotFound(new { message = "Empresa não encontrada." });

            if (!string.IsNullOrWhiteSpace(dto.NomeEmpresa))
                config.NomeEmpresa = dto.NomeEmpresa.Trim();

            if (dto.Cnpj != null)
            {
                var cnpj = FormatarCnpj(dto.Cnpj);
                if (cnpj == null)
                    return BadRequest(new { message = "Informe um CNPJ válido (14 dígitos)." });

                if (await CnpjEmUso(cnpj, config.Id))
                    return BadRequest(new { message = "Este CNPJ já está cadastrado para outra empresa." });

                config.Cnpj = cnpj;
            }

            config.Slogan = dto.Slogan;
            if (dto.Cep != null && !string.Equals(dto.Cep, config.Cep, StringComparison.Ordinal))
            {
                config.Latitude = null;
                config.Longitude = null;
            }
            config.Cep = dto.Cep;
            config.Logradouro = dto.Logradouro;
            config.Numero = dto.Numero;
            config.Bairro = dto.Bairro;
            config.Cidade = dto.Cidade;
            config.Estado = dto.Estado;
            config.Endereco = ComporEndereco(dto.Cep, dto.Logradouro, dto.Numero, dto.Bairro, dto.Cidade, dto.Estado) ?? dto.Endereco;
            if (dto.FreteAtivo.HasValue)
                config.FreteAtivo = dto.FreteAtivo.Value;
            if (dto.LogoUrl != null)
                config.LogoUrl = dto.LogoUrl;
            if (dto.Telefone != null)
                config.Telefone = dto.Telefone;
            if (dto.VideoUrl != null)
                config.VideoUrl = dto.VideoUrl;
            config.CorPrincipal = string.IsNullOrWhiteSpace(dto.CorPrincipal) ? "#5500b2" : dto.CorPrincipal;
            config.Fonte = string.IsNullOrWhiteSpace(dto.Fonte) ? "classica" : dto.Fonte;
            config.CorSecundaria = string.IsNullOrWhiteSpace(dto.CorSecundaria) ? "#f97316" : dto.CorSecundaria;
            config.CorFonte = dto.CorFonte;
            config.DesignEcommerce = string.IsNullOrWhiteSpace(dto.DesignEcommerce) ? "claro" : dto.DesignEcommerce;
            if (dto.TituloHero != null)
                config.TituloHero = dto.TituloHero;
            if (dto.SubtextoHero != null)
                config.SubtextoHero = dto.SubtextoHero;
            if (dto.ExibirNomeAbaixoLogo.HasValue)
                config.ExibirNomeAbaixoLogo = dto.ExibirNomeAbaixoLogo.Value;
            if (dto.LogoEhLogotipo.HasValue)
                config.LogoEhLogotipo = dto.LogoEhLogotipo.Value;
            if (!string.IsNullOrWhiteSpace(dto.TipoMenu))
                config.TipoMenu = dto.TipoMenu;
            if (!string.IsNullOrWhiteSpace(dto.TipoCarrinho))
                config.TipoCarrinho = dto.TipoCarrinho;
            if (dto.LinksBio != null)
            {
                // O texto dos links entra no banco e sai direto para o href de
                // uma página pública. Antes isso era gravado sem regra nenhuma
                // e lido num catch que só escrevia no console, o que deixava a
                // página em branco sem avisar ninguém. A validação morde aqui,
                // no servidor, e não no formulário que produziu o texto.
                var links = LinktreeBlocos.Validar(dto.LinksBio);
                if (!links.Valido)
                    return BadRequest(new { message = "Confira os links da página.", erros = links.Erros });

                config.LinksBio = links.JsonNormalizado;
            }
            if (dto.Redirecionamentos != null)
                config.Redirecionamentos = dto.Redirecionamentos;
            if (dto.LinktreeAparencia != null)
            {
                if (dto.LinktreeAparencia.Length > LinktreeBlocos.MaximoAparencia)
                    return BadRequest(new { message = $"A aparência da página de links passou de {LinktreeBlocos.MaximoAparencia} caracteres." });

                config.LinktreeAparencia = dto.LinktreeAparencia;
            }
            if (!string.IsNullOrWhiteSpace(dto.HeroImagemTipo))
                config.HeroImagemTipo = dto.HeroImagemTipo;
            if (dto.MascoteUrl != null)
                config.MascoteUrl = dto.MascoteUrl;

            // Tipo de empresa e fluxo operacional
            (bool SeparacaoAtiva, bool ConferenciaAtiva, bool EntregaTerceirizada, bool UsarRotas, bool UsarPeso)? preset = string.IsNullOrWhiteSpace(dto.TipoEmpresa) ? null : PresetTipoEmpresa(dto.TipoEmpresa);
            if (!string.IsNullOrWhiteSpace(dto.TipoEmpresa))
                config.TipoEmpresa = dto.TipoEmpresa;
            if (dto.SeparacaoAtiva.HasValue) config.SeparacaoAtiva = dto.SeparacaoAtiva.Value;
            else if (preset != null) config.SeparacaoAtiva = preset.Value.SeparacaoAtiva;
            if (dto.ConferenciaAtiva.HasValue) config.ConferenciaAtiva = dto.ConferenciaAtiva.Value;
            else if (preset != null) config.ConferenciaAtiva = preset.Value.ConferenciaAtiva;
            if (dto.EntregaTerceirizada.HasValue) config.EntregaTerceirizada = dto.EntregaTerceirizada.Value;
            else if (preset != null) config.EntregaTerceirizada = preset.Value.EntregaTerceirizada;
            if (dto.UsarRotas.HasValue) config.UsarRotas = dto.UsarRotas.Value;
            else if (preset != null) config.UsarRotas = preset.Value.UsarRotas;
            if (dto.UsarPeso.HasValue) config.UsarPeso = dto.UsarPeso.Value;
            else if (preset != null) config.UsarPeso = preset.Value.UsarPeso;

            // SMTP E-mail
            if (dto.SmtpHost != null) config.SmtpHost = dto.SmtpHost;
            if (dto.SmtpPort.HasValue) config.SmtpPort = dto.SmtpPort.Value;
            if (dto.SmtpUsuario != null) config.SmtpUsuario = dto.SmtpUsuario;
            if (dto.SmtpSenha != null) config.SmtpSenha = dto.SmtpSenha;
            if (dto.SmtpNomeRemetente != null) config.SmtpNomeRemetente = dto.SmtpNomeRemetente;
            if (dto.SmtpEmailRemetente != null) config.SmtpEmailRemetente = dto.SmtpEmailRemetente;
            if (dto.SmtpUsarSsl.HasValue) config.SmtpUsarSsl = dto.SmtpUsarSsl.Value;
            if (dto.EmailNotificacoesAtivo.HasValue) config.EmailNotificacoesAtivo = dto.EmailNotificacoesAtivo.Value;

            // Carrinho Abandonado
            if (dto.CarrinhoLembreteAtivo.HasValue) config.CarrinhoLembreteAtivo = dto.CarrinhoLembreteAtivo.Value;
            if (dto.CarrinhoLembreteMinutos.HasValue) config.CarrinhoLembreteMinutos = dto.CarrinhoLembreteMinutos.Value;
            if (dto.CarrinhoLembreteRepetir.HasValue) config.CarrinhoLembreteRepetir = dto.CarrinhoLembreteRepetir.Value;
            if (dto.CarrinhoLembreteIntervaloRepeticao.HasValue) config.CarrinhoLembreteIntervaloRepeticao = dto.CarrinhoLembreteIntervaloRepeticao.Value;
            if (dto.CarrinhoLembreteCanal != null) config.CarrinhoLembreteCanal = dto.CarrinhoLembreteCanal;

            // Evolution API, Google Maps e chaves do Mercado Pago são
            // credenciais de integração: a Focus define no perfil da empresa
            // (Configuracoes/empresas). Os campos continuam no DTO por
            // compatibilidade, mas são ignorados aqui.

            // Etiquetas e impressão. Nulo = o campo não veio no corpo, e o que
            // está gravado fica. Esta ação também é chamada por quem mexe só no
            // tema da loja; sem o teste de nulo, salvar a cor principal apagaria
            // a configuração de etiqueta de quem acabou de preencher.
            if (dto.EtiquetaExpedicaoCampos != null) config.EtiquetaExpedicaoCampos = dto.EtiquetaExpedicaoCampos;
            if (dto.EtiquetaProdutoCampos != null) config.EtiquetaProdutoCampos = dto.EtiquetaProdutoCampos;
            if (dto.ImpressoraExpedicao != null) config.ImpressoraExpedicao = dto.ImpressoraExpedicao;
            if (dto.ImpressoraProduto != null) config.ImpressoraProduto = dto.ImpressoraProduto;
            if (dto.ImpressaoFormatoPadrao != null)
            {
                // O formato é lido daqui por nenhum caminho de emissão ainda
                // (cada tela escolhe html, escpos ou zpl ao abrir a etiqueta),
                // mas gravar texto solto transformaria a preferência num valor
                // que nem a própria tela conseguiria reabrir depois.
                var formato = dto.ImpressaoFormatoPadrao.Trim().ToLowerInvariant();
                if (formato.Length > 0 && formato is not ("html" or "escpos" or "zpl"))
                    return BadRequest(new { message = "Formato de impressão inválido. Use html, escpos ou zpl." });

                config.ImpressaoFormatoPadrao = formato.Length > 0 ? formato : config.ImpressaoFormatoPadrao;
            }

            // Frete ida e volta. O interruptor é bool?: nulo não mexe.
            if (dto.FreteIdaEVoltaAtivo.HasValue)
                config.FreteIdaEVoltaAtivo = dto.FreteIdaEVoltaAtivo.Value;

            // Pagamento por cartão. O interruptor é bool?: nulo não mexe, como
            // nos campos de etiqueta, porque esta mesma ação recebe o salvamento
            // do tema e ele não sabe nada sobre cartão.
            if (dto.PagamentoCartaoAtivo.HasValue)
                config.PagamentoCartaoAtivo = dto.PagamentoCartaoAtivo.Value;

            await _context.SaveChangesAsync();

            return Ok(await ConfigDto(config));
        }

        [HttpPost]
        [Authorize]
        public async Task<IActionResult> CriarEmpresa([FromBody] CriarEmpresaDto dto)
        {
            if (_tenant.Slug != "focus")
                return Forbid();

            if (string.IsNullOrWhiteSpace(dto.NomeEmpresa))
                return BadRequest(new { message = "Informe o nome da empresa." });

            var slug = await GerarSlugUnico(dto.NomeEmpresa.Trim());

            var cnpj = FormatarCnpj(dto.Cnpj);
            if (dto.Cnpj != null && cnpj == null)
                return BadRequest(new { message = "Informe um CNPJ válido (14 dígitos)." });

            if (cnpj != null && await CnpjEmUso(cnpj, null))
                return BadRequest(new { message = "Este CNPJ já está cadastrado para outra empresa." });

            var config = new ConfiguracaoSistema
            {
                NomeEmpresa = dto.NomeEmpresa.Trim(),
                Slug = slug,
                Cnpj = cnpj,
                Slogan = dto.Slogan,
                Cep = dto.Cep,
                Logradouro = dto.Logradouro,
                Numero = dto.Numero,
                Bairro = dto.Bairro,
                Cidade = dto.Cidade,
                Estado = dto.Estado,
                LogoUrl = dto.LogoUrl,
                VideoUrl = dto.VideoUrl,
                CorPrincipal = string.IsNullOrWhiteSpace(dto.CorPrincipal) ? "#5500b2" : dto.CorPrincipal,
                Fonte = string.IsNullOrWhiteSpace(dto.Fonte) ? "classica" : dto.Fonte,
                CorSecundaria = string.IsNullOrWhiteSpace(dto.CorSecundaria) ? "#f97316" : dto.CorSecundaria,
                CorFonte = dto.CorFonte,
                DesignEcommerce = string.IsNullOrWhiteSpace(dto.DesignEcommerce) ? "claro" : dto.DesignEcommerce,
                TituloHero = dto.TituloHero,
                SubtextoHero = dto.SubtextoHero,
                ExibirNomeAbaixoLogo = dto.ExibirNomeAbaixoLogo ?? true,
                TipoMenu = string.IsNullOrWhiteSpace(dto.TipoMenu) ? "dock" : dto.TipoMenu,
                TipoCarrinho = string.IsNullOrWhiteSpace(dto.TipoCarrinho) ? "pagina" : dto.TipoCarrinho,
                HeroImagemTipo = string.IsNullOrWhiteSpace(dto.HeroImagemTipo) ? "produto" : dto.HeroImagemTipo,
                MascoteUrl = dto.MascoteUrl,
                FreteAtivo = dto.FreteAtivo ?? false,
                Ativo = true
            };

            // Tipo de empresa e fluxo operacional
            var tipo = string.IsNullOrWhiteSpace(dto.TipoEmpresa) ? "distribuidora" : dto.TipoEmpresa;
            var preset = PresetTipoEmpresa(tipo);
            config.TipoEmpresa = tipo;
            config.SeparacaoAtiva = dto.SeparacaoAtiva ?? preset.SeparacaoAtiva;
            config.ConferenciaAtiva = dto.ConferenciaAtiva ?? preset.ConferenciaAtiva;
            config.EntregaTerceirizada = dto.EntregaTerceirizada ?? preset.EntregaTerceirizada;
            config.UsarRotas = dto.UsarRotas ?? preset.UsarRotas;
            config.UsarPeso = dto.UsarPeso ?? preset.UsarPeso;

            // Módulos opcionais: nascem desligados e só a Focus liga no cadastro.
            config.ModuloFinanceiroAtivo = dto.ModuloFinanceiroAtivo ?? false;
            config.ModuloMercadoPagoAtivo = dto.ModuloMercadoPagoAtivo ?? false;
            config.ModuloWhatsappAtivo = dto.ModuloWhatsappAtivo ?? false;
            config.ModuloIfoodAtivo = dto.ModuloIfoodAtivo ?? false;
            config.ModuloBancoExternoAtivo = dto.ModuloBancoExternoAtivo ?? false;

            // Chaves de API: gerenciadas pela Focus no perfil da empresa.
            config.EvolutionApiUrl = dto.EvolutionApiUrl;
            config.EvolutionApiKey = dto.EvolutionApiKey;
            config.EvolutionApiInstance = dto.EvolutionApiInstance;
            config.EvolutionApiSsl = dto.EvolutionApiSsl ?? true;
            config.GoogleMapsApiKey = dto.GoogleMapsApiKey;
            config.MercadoPagoPublicKey = dto.MercadoPagoPublicKey;
            config.MercadoPagoAccessToken = dto.MercadoPagoAccessToken;

            config.Endereco = ComporEndereco(dto.Cep, dto.Logradouro, dto.Numero, dto.Bairro, dto.Cidade, dto.Estado) ?? dto.Endereco;

            if (dto.EmpresaMatrizId.HasValue && dto.EmpresaMatrizId.Value > 0)
            {
                var erroMatriz = await ValidarMatrizAsync(dto.EmpresaMatrizId, null);
                if (erroMatriz != null)
                    return BadRequest(new { message = erroMatriz });

                config.EmpresaMatrizId = dto.EmpresaMatrizId.Value;
            }

            _context.ConfiguracoesSistema.Add(config);
            await _context.SaveChangesAsync();

            var login = string.IsNullOrWhiteSpace(dto.Login) ? "admin" : dto.Login.Trim();
            var senha = string.IsNullOrWhiteSpace(dto.Senha) ? "admin123" : dto.Senha;

            var usuario = new Usuario
            {
                Nome = $"Admin {config.NomeEmpresa}",
                UsuarioLogin = login,
                SenhaHash = _authService.HashPassword(senha),
                Role = "AdminMaster",
                Ativo = true,
                EmpresaId = config.Id
            };

            _context.Usuarios.Add(usuario);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                id = config.Id,
                slug = config.Slug,
                nomeEmpresa = config.NomeEmpresa,
                cnpj = config.Cnpj,
                empresaMatrizId = config.EmpresaMatrizId,
                moduloFinanceiroAtivo = config.ModuloFinanceiroAtivo,
                moduloMercadoPagoAtivo = config.ModuloMercadoPagoAtivo,
                moduloWhatsappAtivo = config.ModuloWhatsappAtivo,
                moduloIfoodAtivo = config.ModuloIfoodAtivo,
                moduloBancoExternoAtivo = config.ModuloBancoExternoAtivo
            });
        }

        [HttpGet("empresas")]
        [Authorize]
        public async Task<IActionResult> ListarEmpresas()
        {
            if (_tenant.Slug != "focus")
                return Forbid();

            var empresas = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .OrderBy(c => c.NomeEmpresa)
                .Select(c => new
                {
                    id = c.Id,
                    slug = c.Slug,
                    nomeEmpresa = c.NomeEmpresa,
                    cnpj = c.Cnpj,
                    slogan = c.Slogan,
                    endereco = c.Endereco,
                    cep = c.Cep,
                    logradouro = c.Logradouro,
                    numero = c.Numero,
                    bairro = c.Bairro,
                    cidade = c.Cidade,
                    estado = c.Estado,
                    logoUrl = c.LogoUrl,
                    videoUrl = c.VideoUrl,
                    corPrincipal = c.CorPrincipal,
                    fonte = c.Fonte,
                    corSecundaria = c.CorSecundaria,
                    corFonte = c.CorFonte,
                    designEcommerce = c.DesignEcommerce,
                    tituloHero = c.TituloHero,
                    subtextoHero = c.SubtextoHero,
                    exibirNomeAbaixoLogo = c.ExibirNomeAbaixoLogo,
                    tipoMenu = c.TipoMenu,
                    tipoCarrinho = c.TipoCarrinho,
                    heroImagemTipo = c.HeroImagemTipo,
                    mascoteUrl = c.MascoteUrl,
                    freteAtivo = c.FreteAtivo,
                    empresaMatrizId = c.EmpresaMatrizId,
                    nomeMatriz = c.EmpresaMatriz != null ? c.EmpresaMatriz.NomeEmpresa : null,
                    ativo = c.Ativo,
                    // Chaves de API: valores operacionais vão completos; os
                    // segredos só como "configurado", nunca em texto claro.
                    evolutionApiUrl = c.EvolutionApiUrl,
                    evolutionApiInstance = c.EvolutionApiInstance,
                    evolutionApiSsl = c.EvolutionApiSsl,
                    evolutionApiKeyConfigurada = c.EvolutionApiKey != null && c.EvolutionApiKey != "",
                    googleMapsApiKey = c.GoogleMapsApiKey,
                    mercadoPagoPublicKey = c.MercadoPagoPublicKey,
                    mercadoPagoAccessTokenConfigurado = c.MercadoPagoAccessToken != null && c.MercadoPagoAccessToken != "",
                    smtpSenhaConfigurada = c.SmtpSenha != null && c.SmtpSenha != "",
                    moduloFinanceiroAtivo = c.ModuloFinanceiroAtivo,
                    moduloMercadoPagoAtivo = c.ModuloMercadoPagoAtivo,
                    moduloWhatsappAtivo = c.ModuloWhatsappAtivo,
                    moduloIfoodAtivo = c.ModuloIfoodAtivo,
                    moduloBancoExternoAtivo = c.ModuloBancoExternoAtivo
                })
                .ToListAsync();

            return Ok(empresas);
        }

        [HttpGet("grupo")]
        [Authorize]
        public async Task<IActionResult> GetGrupo()
        {
            var atual = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId);

            if (atual == null)
                return NotFound(new { message = "Empresa não encontrada." });

            var matrizId = atual.EmpresaMatrizId ?? atual.Id;

            var grupo = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .Where(c => (c.Id == matrizId || c.EmpresaMatrizId == matrizId) && c.Ativo)
                .OrderBy(c => c.Id != matrizId)
                .ThenBy(c => c.NomeEmpresa)
                .Select(c => new EmpresaResumoDto
                {
                    Id = c.Id,
                    NomeEmpresa = c.NomeEmpresa,
                    Slug = c.Slug,
                    EmpresaMatrizId = c.EmpresaMatrizId
                })
                .ToListAsync();

            return Ok(grupo);
        }

        /// <summary>
        /// Filiais do grupo para a página pública de links.
        ///
        /// Anônimo porque a página de links é pública e o bloco "filiais"
        /// precisa saber o slug de cada loja para montar o endereço. Devolve só
        /// o que um cliente já vê ao navegar por uma rede: nome, cidade, logo
        /// e slug. CNPJ, endereço e telefone ficam de fora de propósito, porque
        /// uma página de bio não é o lugar de expor o cadastro da loja.
        ///
        /// A mesma lista alimenta a prévia do editor no painel, e é por isso
        /// que ela é anônima: se a prévia usasse a versão autenticada, estaria
        /// desenhando outra coisa que não é a página que o cliente vai abrir.
        /// </summary>
        [HttpGet("filiais-publicas")]
        [AllowAnonymous]
        public async Task<IActionResult> GetFiliaisPublicas()
        {
            var atual = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId);

            if (atual == null)
                return NotFound(new { message = "Empresa não encontrada." });

            var matrizId = atual.EmpresaMatrizId ?? atual.Id;

            // Fora a própria loja: o bloco se chama "outras filiais" e listar a
            // própria loja ali seria um link para a página que o cliente já
            // está vendo.
            var filiais = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(c => (c.Id == matrizId || c.EmpresaMatrizId == matrizId) && c.Ativo && c.Id != atual.Id)
                .OrderBy(c => c.NomeEmpresa)
                .Select(c => new
                {
                    nomeEmpresa = c.NomeEmpresa,
                    slug = c.Slug,
                    cidade = c.Cidade,
                    logoUrl = c.LogoUrl
                })
                .ToListAsync();

            return Ok(filiais);
        }

        [HttpPut("empresas/{id:int}")]
        [Authorize]
        public async Task<IActionResult> AtualizarEmpresa(int id, [FromBody] AtualizarEmpresaDto dto)
        {
            if (_tenant.Slug != "focus")
                return Forbid();

            var config = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == id);

            if (config == null)
                return NotFound(new { message = "Empresa não encontrada." });

            if (!string.IsNullOrWhiteSpace(dto.NomeEmpresa))
                config.NomeEmpresa = dto.NomeEmpresa.Trim();

            if (dto.Cnpj != null)
            {
                var cnpj = FormatarCnpj(dto.Cnpj);
                if (cnpj == null)
                    return BadRequest(new { message = "Informe um CNPJ válido (14 dígitos)." });

                if (await CnpjEmUso(cnpj, config.Id))
                    return BadRequest(new { message = "Este CNPJ já está cadastrado para outra empresa." });

                config.Cnpj = cnpj;
            }

            if (dto.Slogan != null)
                config.Slogan = dto.Slogan;

            if (dto.Cep != null || dto.Logradouro != null || dto.Numero != null || dto.Bairro != null || dto.Cidade != null || dto.Estado != null)
            {
                if (dto.Cep != null && !string.Equals(dto.Cep, config.Cep, StringComparison.Ordinal))
                {
                    config.Latitude = null;
                    config.Longitude = null;
                }
                config.Cep = dto.Cep;
                config.Logradouro = dto.Logradouro;
                config.Numero = dto.Numero;
                config.Bairro = dto.Bairro;
                config.Cidade = dto.Cidade;
                config.Estado = dto.Estado;
                config.Endereco = ComporEndereco(dto.Cep, dto.Logradouro, dto.Numero, dto.Bairro, dto.Cidade, dto.Estado) ?? dto.Endereco ?? config.Endereco;
            }
            else if (dto.Endereco != null)
            {
                config.Endereco = dto.Endereco;
            }

            if (dto.FreteAtivo.HasValue)
                config.FreteAtivo = dto.FreteAtivo.Value;

            if (dto.LogoUrl != null)
                config.LogoUrl = dto.LogoUrl;

            if (dto.VideoUrl != null)
                config.VideoUrl = dto.VideoUrl;

            if (!string.IsNullOrWhiteSpace(dto.CorPrincipal))
                config.CorPrincipal = dto.CorPrincipal;

            if (!string.IsNullOrWhiteSpace(dto.Fonte))
                config.Fonte = dto.Fonte;

            if (!string.IsNullOrWhiteSpace(dto.CorSecundaria))
                config.CorSecundaria = dto.CorSecundaria;

            if (dto.CorFonte != null)
                config.CorFonte = dto.CorFonte;

            if (!string.IsNullOrWhiteSpace(dto.DesignEcommerce))
                config.DesignEcommerce = dto.DesignEcommerce;

            if (dto.TituloHero != null)
                config.TituloHero = dto.TituloHero;

            if (dto.SubtextoHero != null)
                config.SubtextoHero = dto.SubtextoHero;

            if (dto.ExibirNomeAbaixoLogo.HasValue)
                config.ExibirNomeAbaixoLogo = dto.ExibirNomeAbaixoLogo.Value;

            if (!string.IsNullOrWhiteSpace(dto.TipoMenu))
                config.TipoMenu = dto.TipoMenu;

            if (!string.IsNullOrWhiteSpace(dto.TipoCarrinho))
                config.TipoCarrinho = dto.TipoCarrinho;

            if (!string.IsNullOrWhiteSpace(dto.HeroImagemTipo))
                config.HeroImagemTipo = dto.HeroImagemTipo;

            if (dto.MascoteUrl != null)
                config.MascoteUrl = dto.MascoteUrl;

            // Tipo de empresa e fluxo operacional
            (bool SeparacaoAtiva, bool ConferenciaAtiva, bool EntregaTerceirizada, bool UsarRotas, bool UsarPeso)? preset = string.IsNullOrWhiteSpace(dto.TipoEmpresa) ? null : PresetTipoEmpresa(dto.TipoEmpresa);
            if (!string.IsNullOrWhiteSpace(dto.TipoEmpresa))
                config.TipoEmpresa = dto.TipoEmpresa;
            if (dto.SeparacaoAtiva.HasValue) config.SeparacaoAtiva = dto.SeparacaoAtiva.Value;
            else if (preset != null) config.SeparacaoAtiva = preset.Value.SeparacaoAtiva;
            if (dto.ConferenciaAtiva.HasValue) config.ConferenciaAtiva = dto.ConferenciaAtiva.Value;
            else if (preset != null) config.ConferenciaAtiva = preset.Value.ConferenciaAtiva;
            if (dto.EntregaTerceirizada.HasValue) config.EntregaTerceirizada = dto.EntregaTerceirizada.Value;
            else if (preset != null) config.EntregaTerceirizada = preset.Value.EntregaTerceirizada;
            if (dto.UsarRotas.HasValue) config.UsarRotas = dto.UsarRotas.Value;
            else if (preset != null) config.UsarRotas = preset.Value.UsarRotas;
            if (dto.UsarPeso.HasValue) config.UsarPeso = dto.UsarPeso.Value;
            else if (preset != null) config.UsarPeso = preset.Value.UsarPeso;

            // Módulos opcionais. Nulo = não mexe, como os demais interruptores.
            if (dto.ModuloFinanceiroAtivo.HasValue) config.ModuloFinanceiroAtivo = dto.ModuloFinanceiroAtivo.Value;
            if (dto.ModuloMercadoPagoAtivo.HasValue) config.ModuloMercadoPagoAtivo = dto.ModuloMercadoPagoAtivo.Value;
            if (dto.ModuloWhatsappAtivo.HasValue) config.ModuloWhatsappAtivo = dto.ModuloWhatsappAtivo.Value;
            if (dto.ModuloIfoodAtivo.HasValue) config.ModuloIfoodAtivo = dto.ModuloIfoodAtivo.Value;
            if (dto.ModuloBancoExternoAtivo.HasValue) config.ModuloBancoExternoAtivo = dto.ModuloBancoExternoAtivo.Value;

            // Chaves de API: gerenciadas pela Focus no perfil da empresa.
            // Nulo = não mexe; string vazia limpa a chave.
            if (dto.EvolutionApiUrl != null) config.EvolutionApiUrl = dto.EvolutionApiUrl;
            if (dto.EvolutionApiKey != null) config.EvolutionApiKey = string.IsNullOrWhiteSpace(dto.EvolutionApiKey) ? null : dto.EvolutionApiKey.Trim();
            if (dto.EvolutionApiInstance != null) config.EvolutionApiInstance = dto.EvolutionApiInstance;
            if (dto.EvolutionApiSsl.HasValue) config.EvolutionApiSsl = dto.EvolutionApiSsl.Value;
            if (dto.GoogleMapsApiKey != null) config.GoogleMapsApiKey = dto.GoogleMapsApiKey;
            if (dto.MercadoPagoPublicKey != null) config.MercadoPagoPublicKey = dto.MercadoPagoPublicKey;
            if (dto.MercadoPagoAccessToken != null) config.MercadoPagoAccessToken = string.IsNullOrWhiteSpace(dto.MercadoPagoAccessToken) ? null : dto.MercadoPagoAccessToken.Trim();
            // Senha SMTP: no Gmail é a senha de app; nos provedores transacionais, a API key.
            if (dto.SmtpSenha != null) config.SmtpSenha = string.IsNullOrWhiteSpace(dto.SmtpSenha) ? null : dto.SmtpSenha.Trim();

            if (dto.Ativo.HasValue)
                config.Ativo = dto.Ativo.Value;

            if (dto.EmpresaMatrizId.HasValue)
            {
                var novaMatriz = dto.EmpresaMatrizId.Value;

                if (novaMatriz <= 0)
                {
                    config.EmpresaMatrizId = null;
                }
                else
                {
                    var erroMatriz = await ValidarMatrizAsync(novaMatriz, id);
                    if (erroMatriz != null)
                        return BadRequest(new { message = erroMatriz });

                    if (await CriariaCicloAsync(id, novaMatriz))
                        return BadRequest(new { message = "Esta associação criaria um ciclo de matriz/filial." });

                    config.EmpresaMatrizId = novaMatriz;
                }
            }

            if (!string.IsNullOrWhiteSpace(dto.Slug))
            {
                var novoSlug = GerarSlug(dto.Slug.Trim());
                if (novoSlug != config.Slug)
                {
                    var slugBase = novoSlug;
                    var slug = novoSlug;
                    var contador = 2;
                    while (await _context.ConfiguracoesSistema.IgnoreQueryFilters().AnyAsync(c => c.Slug == slug && c.Id != id))
                    {
                        slug = $"{slugBase}-{contador}";
                        contador++;
                    }
                    config.Slug = slug;
                }
            }

            // Etiquetas e impressão
            if (dto.EtiquetaExpedicaoCampos != null)
                config.EtiquetaExpedicaoCampos = dto.EtiquetaExpedicaoCampos;
            if (dto.EtiquetaProdutoCampos != null)
                config.EtiquetaProdutoCampos = dto.EtiquetaProdutoCampos;
            if (dto.ImpressoraExpedicao != null)
                config.ImpressoraExpedicao = dto.ImpressoraExpedicao;
            if (dto.ImpressoraProduto != null)
                config.ImpressoraProduto = dto.ImpressoraProduto;
            if (!string.IsNullOrWhiteSpace(dto.ImpressaoFormatoPadrao))
                config.ImpressaoFormatoPadrao = dto.ImpressaoFormatoPadrao;

            await _context.SaveChangesAsync();

            return Ok(new
            {
                id = config.Id,
                slug = config.Slug,
                nomeEmpresa = config.NomeEmpresa,
                cnpj = config.Cnpj,
                slogan = config.Slogan,
                endereco = config.Endereco,
                cep = config.Cep,
                logradouro = config.Logradouro,
                numero = config.Numero,
                bairro = config.Bairro,
                cidade = config.Cidade,
                estado = config.Estado,
                logoUrl = config.LogoUrl,
                videoUrl = config.VideoUrl,
                corPrincipal = config.CorPrincipal,
                fonte = config.Fonte,
                corSecundaria = config.CorSecundaria,
                corFonte = config.CorFonte,
                designEcommerce = config.DesignEcommerce,
                tituloHero = config.TituloHero,
                subtextoHero = config.SubtextoHero,
                exibirNomeAbaixoLogo = config.ExibirNomeAbaixoLogo,
                tipoMenu = config.TipoMenu,
                tipoCarrinho = config.TipoCarrinho,
                heroImagemTipo = config.HeroImagemTipo,
                mascoteUrl = config.MascoteUrl,
                freteAtivo = config.FreteAtivo,
                empresaMatrizId = config.EmpresaMatrizId,
                ativo = config.Ativo,
                moduloFinanceiroAtivo = config.ModuloFinanceiroAtivo,
                moduloMercadoPagoAtivo = config.ModuloMercadoPagoAtivo,
                moduloWhatsappAtivo = config.ModuloWhatsappAtivo,
                moduloIfoodAtivo = config.ModuloIfoodAtivo,
                moduloBancoExternoAtivo = config.ModuloBancoExternoAtivo,
                // Etiquetas e impressão
                etiquetaExpedicaoCampos = config.EtiquetaExpedicaoCampos,
                etiquetaProdutoCampos = config.EtiquetaProdutoCampos,
                impressoraExpedicao = config.ImpressoraExpedicao,
                impressoraProduto = config.ImpressoraProduto,
                impressaoFormatoPadrao = config.ImpressaoFormatoPadrao
            });
        }

        [HttpDelete("empresas/{id:int}")]
        [Authorize]
        public async Task<IActionResult> ExcluirEmpresa(int id)
        {
            if (_tenant.Slug != "focus")
                return Forbid();

            var config = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == id);

            if (config == null)
                return NotFound(new { message = "Empresa não encontrada." });

            if (config.Slug == "focus")
                return BadRequest(new { message = "A plataforma Focus não pode ser excluída." });

            await using var transaction = await _context.Database.BeginTransactionAsync();

            try
            {
                await _context.UsuariosEmpresas.IgnoreQueryFilters().Where(x => x.EmpresaId == id).ExecuteDeleteAsync();
                await _context.ConfiguracoesSistema.IgnoreQueryFilters()
                    .Where(c => c.EmpresaMatrizId == id)
                    .ExecuteUpdateAsync(s => s.SetProperty(c => c.EmpresaMatrizId, (int?)null));

                // Apaga todas as tabelas da empresa na ordem das chaves
                // estrangeiras do próprio modelo EF (filhos antes dos pais).
                // A lista manual que existia aqui ficava para trás a cada
                // entidade nova: uma tabela esquecida - pedido, cliente,
                // carrinho - virava erro 500 de FK na exclusão.
                foreach (var entidade in OrdemExclusaoEmpresa())
                {
                    var tabela = entidade.GetTableName()!;
                    var coluna = entidade.FindProperty("EmpresaId")!.GetColumnName();
                    await _context.Database.ExecuteSqlRawAsync(
                        $"DELETE FROM \"{tabela}\" WHERE \"{coluna}\" = {{0}}", id);
                }

                await _context.ConfiguracoesSistema.IgnoreQueryFilters().Where(c => c.Id == id).ExecuteDeleteAsync();

                await transaction.CommitAsync();
            }
            catch (Exception ex)
            {
                await transaction.RollbackAsync();
                return StatusCode(500, new { message = "Não foi possível excluir a empresa: " + (ex.InnerException?.Message ?? ex.Message) });
            }

            return Ok(new { id = config.Id, slug = config.Slug, nomeEmpresa = config.NomeEmpresa });
        }

        /// <summary>
        /// Entidades com coluna <c>EmpresaId</c> ordenadas para exclusão:
        /// primeiro quem referencia (filho), depois quem é referenciado (pai).
        /// A ordem sai das FKs do modelo EF, então acompanha o schema sozinha.
        /// </summary>
        private List<Microsoft.EntityFrameworkCore.Metadata.IEntityType> OrdemExclusaoEmpresa()
        {
            var tipos = _context.Model.GetEntityTypes()
                .Where(t => t.FindProperty("EmpresaId") != null && t.GetTableName() != null)
                .GroupBy(t => t.GetTableName())
                .Select(g => g.First())
                .ToList();

            var conjunto = tipos.ToHashSet();
            var referenciados = tipos.ToDictionary(
                t => t,
                t => t.GetForeignKeys()
                    .Select(fk => fk.PrincipalEntityType)
                    .Where(p => conjunto.Contains(p) && p != t)
                    .ToHashSet());

            var ordenados = new List<Microsoft.EntityFrameworkCore.Metadata.IEntityType>();
            var restantes = new List<Microsoft.EntityFrameworkCore.Metadata.IEntityType>(tipos);
            while (restantes.Count > 0)
            {
                var candidatos = restantes
                    .Where(t => !restantes.Any(outro => outro != t && referenciados[outro].Contains(t)))
                    .ToList();
                if (candidatos.Count == 0) candidatos = restantes.ToList(); // ciclo: solta o restante
                foreach (var c in candidatos)
                {
                    ordenados.Add(c);
                    restantes.Remove(c);
                }
            }
            return ordenados;
        }

        [HttpPut("faixas-frete")]
        [Authorize]
        public async Task<IActionResult> SalvarFaixasFrete([FromBody] List<FaixaFreteDto> faixas)
        {
            await _context.FaixasFrete.ExecuteDeleteAsync();

            var ordenadas = faixas
                .Where(f => f.AteKm > 0 && f.Valor >= 0)
                .OrderBy(f => f.AteKm)
                .ToList();

            for (int i = 0; i < ordenadas.Count; i++)
            {
                _context.FaixasFrete.Add(new FaixaFrete
                {
                    AteKm = ordenadas[i].AteKm,
                    Valor = ordenadas[i].Valor,
                    ValorIdaVolta = ordenadas[i].ValorIdaVolta,
                    Ordem = i
                });
            }

            await _context.SaveChangesAsync();

            return Ok(await _context.FaixasFrete
                .OrderBy(f => f.AteKm)
                .Select(f => new { id = f.Id, ateKm = f.AteKm, valor = f.Valor, valorIdaVolta = f.ValorIdaVolta })
                .ToListAsync());
        }

        [HttpPut("regioes-frete")]
        [Authorize]
        public async Task<IActionResult> SalvarRegioesFrete([FromBody] List<RegiaoFreteDto> regioes)
        {
            // Uma UF por loja: duas linhas para o mesmo estado fariam o frete
            // depender da ordem de leitura, e o frete é justamente o valor que
            // não pode ser ambíguo. Rejeitar aqui é melhor do que deixar o banco
            // recusar na constraint e o usuário receber um erro de banco.
            var invalidas = regioes
                .Where(r => string.IsNullOrWhiteSpace(r.Uf) || r.Uf.Trim().Length != 2 || r.Valor < 0)
                .ToList();

            if (invalidas.Count > 0)
                return BadRequest(new { message = "Informe a UF com 2 letras e um valor de frete maior ou igual a zero." });

            var repetidas = regioes
                .GroupBy(r => r.Uf.Trim().ToUpperInvariant())
                .Where(g => g.Count() > 1)
                .Select(g => g.Key)
                .ToList();

            if (repetidas.Count > 0)
                return BadRequest(new { message = $"UF repetida: {string.Join(", ", repetidas)}. Cada estado pode ter um preço só." });

            await _context.RegioesFrete.ExecuteDeleteAsync();

            var ordenadas = regioes
                .OrderBy(r => r.Uf.Trim().ToUpperInvariant())
                .ToList();

            for (int i = 0; i < ordenadas.Count; i++)
            {
                _context.RegioesFrete.Add(new RegiaoFrete
                {
                    Uf = ordenadas[i].Uf.Trim().ToUpperInvariant(),
                    Valor = ordenadas[i].Valor,
                    ValorIdaVolta = ordenadas[i].ValorIdaVolta,
                    Ordem = i
                });
            }

            await _context.SaveChangesAsync();

            return Ok(await _context.RegioesFrete
                .OrderBy(r => r.Uf)
                .Select(r => new { id = r.Id, uf = r.Uf, valor = r.Valor, valorIdaVolta = r.ValorIdaVolta })
                .ToListAsync());
        }

        [HttpGet("meios-pagamento")]
        [AllowAnonymous]
        public async Task<IActionResult> GetMeiosPagamento()
        {
            var meios = await _context.MeiosPagamento
                .OrderBy(m => m.Ordem)
                .Select(m => new
                {
                    id = m.Id,
                    nome = m.Nome,
                    tipo = m.Tipo,
                    permiteParcelamento = m.PermiteParcelamento,
                    parcelasMaximas = m.ParcelasMaximas,
                    taxaPercentual = m.TaxaPercentual,
                    taxaFixa = m.TaxaFixa,
                    ativo = m.Ativo,
                    ordem = m.Ordem,
                    configExtras = m.ConfigExtras
                })
                .ToListAsync();

            return Ok(meios);
        }

        [HttpPost("meios-pagamento")]
        [Authorize]
        public async Task<IActionResult> CriarMeioPagamento([FromBody] MeioPagamentoDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Nome))
                return BadRequest(new { message = "Nome é obrigatório." });
            if (string.IsNullOrWhiteSpace(dto.Tipo))
                return BadRequest(new { message = "Tipo é obrigatório." });
            if (dto.TaxaPercentual < 0 || dto.TaxaFixa < 0)
                return BadRequest(new { message = "Taxas não podem ser negativas." });

            var meio = new MeioPagamento
            {
                EmpresaId = _tenant.EmpresaId,
                Nome = dto.Nome.Trim(),
                Tipo = dto.Tipo.Trim(),
                PermiteParcelamento = dto.PermiteParcelamento,
                ParcelasMaximas = dto.ParcelasMaximas,
                TaxaPercentual = dto.TaxaPercentual,
                TaxaFixa = dto.TaxaFixa,
                Ativo = dto.Ativo,
                Ordem = dto.Ordem,
                ConfigExtras = dto.ConfigExtras
            };

            _context.MeiosPagamento.Add(meio);
            await _context.SaveChangesAsync();

            return Ok(new { id = meio.Id, message = "Meio de pagamento criado com sucesso." });
        }

        [HttpPut("meios-pagamento")]
        [Authorize]
        public async Task<IActionResult> AtualizarMeiosPagamento([FromBody] List<MeioPagamentoDto> dtos)
        {
            // Validações
            foreach (var dto in dtos)
            {
                if (string.IsNullOrWhiteSpace(dto.Nome))
                    return BadRequest(new { message = "Nome é obrigatório para todos os meios." });
                if (string.IsNullOrWhiteSpace(dto.Tipo))
                    return BadRequest(new { message = "Tipo é obrigatório para todos os meios." });
                if (dto.TaxaPercentual < 0 || dto.TaxaFixa < 0)
                    return BadRequest(new { message = "Taxas não podem ser negativas." });
            }

            // Remove todos existentes e recria (mais simples e evita problemas de concorrência)
            await _context.MeiosPagamento
                .Where(m => m.EmpresaId == _tenant.EmpresaId)
                .ExecuteDeleteAsync();

            var ordenados = dtos.OrderBy(d => d.Ordem).ToList();
            for (int i = 0; i < ordenados.Count; i++)
            {
                var dto = ordenados[i];
                _context.MeiosPagamento.Add(new MeioPagamento
                {
                    EmpresaId = _tenant.EmpresaId,
                    Nome = dto.Nome.Trim(),
                    Tipo = dto.Tipo.Trim(),
                    PermiteParcelamento = dto.PermiteParcelamento,
                    ParcelasMaximas = dto.ParcelasMaximas,
                    TaxaPercentual = dto.TaxaPercentual,
                    TaxaFixa = dto.TaxaFixa,
                    Ativo = dto.Ativo,
                    Ordem = i,
                    ConfigExtras = dto.ConfigExtras
                });
            }

            await _context.SaveChangesAsync();

            return Ok(await GetMeiosPagamento());
        }

        [HttpDelete("meios-pagamento/{id:int}")]
        [Authorize]
        public async Task<IActionResult> ExcluirMeioPagamento(int id)
        {
            var meio = await _context.MeiosPagamento
                .FirstOrDefaultAsync(m => m.Id == id && m.EmpresaId == _tenant.EmpresaId);

            if (meio == null)
                return NotFound(new { message = "Meio de pagamento não encontrado." });

            _context.MeiosPagamento.Remove(meio);
            await _context.SaveChangesAsync();

            return Ok(new { message = "Meio de pagamento excluído com sucesso." });
        }

        [HttpPost("simular-frete")]
        [AllowAnonymous]
        public async Task<IActionResult> SimularFrete([FromBody] SimularFreteDto dto)
        {
            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            if (config == null)
                return NotFound(new { message = "Empresa não encontrada." });

            // As coordenadas da origem são resolvidas uma única vez e reaproveitadas
            // nas próximas consultas.
            if (config.FreteAtivo && (!config.Latitude.HasValue || !config.Longitude.HasValue))
            {
                var coords = await _frete.BuscarCoordenadas(_frete.LimparCep(config.Cep));
                if (coords is not null)
                {
                    config.Latitude = coords.Value.Lat;
                    config.Longitude = coords.Value.Lng;
                    await _context.SaveChangesAsync();
                }
            }

            var faixas = await _context.FaixasFrete.OrderBy(f => f.AteKm).ToListAsync();
            var regioes = await _context.RegioesFrete.OrderBy(r => r.Uf).ToListAsync();

            var resultado = await _frete.CalcularAsync(
                config.FreteAtivo,
                config.Cep,
                config.Latitude,
                config.Longitude,
                dto.Cep,
                faixas,
                dto.TipoRota,
                regioes);

            var tipoRota = TipoRota.Normalizar(dto.TipoRota);

            if (!resultado.Disponivel)
                return Ok(new
                {
                    disponivel = false,
                    tipoRota,
                    distanciaKm = Math.Round(resultado.DistanciaKm, 1),
                    regiaoFreteNome = resultado.Regiao?.Uf,
                    mensagem = resultado.Mensagem
                });

            return Ok(new
            {
                disponivel = true,
                tipoRota,
                distanciaKm = Math.Round(resultado.DistanciaKm, 1),
                regiaoFreteNome = resultado.Regiao?.Uf,
                valorFrete = resultado.ValorFrete,
                valorIdaVolta = resultado.ValorIdaVolta,
                mensagem = resultado.Mensagem
            });
        }

        private async Task<object> ConfigDto(ConfiguracaoSistema config, bool incluirSegredos = true)
        {
            var faixas = await _context.FaixasFrete
                .OrderBy(f => f.AteKm)
                .Select(f => new { id = f.Id, ateKm = f.AteKm, valor = f.Valor, valorIdaVolta = f.ValorIdaVolta })
                .ToListAsync();

            return new
            {
                slug = config.Slug,
                nomeEmpresa = config.NomeEmpresa,
                cnpj = config.Cnpj,
                slogan = config.Slogan,
                endereco = config.Endereco,
                cep = config.Cep,
                logradouro = config.Logradouro,
                numero = config.Numero,
                bairro = config.Bairro,
                cidade = config.Cidade,
                estado = config.Estado,
                logoUrl = config.LogoUrl,
                telefone = config.Telefone,
                videoUrl = config.VideoUrl,
                corPrincipal = config.CorPrincipal,
                fonte = config.Fonte,
                corSecundaria = config.CorSecundaria,
                corFonte = config.CorFonte,
                designEcommerce = config.DesignEcommerce,
                tituloHero = config.TituloHero,
                subtextoHero = config.SubtextoHero,
                exibirNomeAbaixoLogo = config.ExibirNomeAbaixoLogo,
                logoEhLogotipo = config.LogoEhLogotipo,
                tipoMenu = config.TipoMenu,
                tipoCarrinho = config.TipoCarrinho,
                heroImagemTipo = config.HeroImagemTipo,
                mascoteUrl = config.MascoteUrl,
                freteAtivo = config.FreteAtivo,
                latitude = config.Latitude,
                longitude = config.Longitude,
                faixasFrete = faixas,
                regioesFrete = await _context.RegioesFrete
                    .OrderBy(r => r.Uf)
                    .Select(r => new { id = r.Id, uf = r.Uf, valor = r.Valor, valorIdaVolta = r.ValorIdaVolta })
                    .ToListAsync(),
                linksBio = config.LinksBio,
                redirecionamentos = config.Redirecionamentos,
                linktreeAparencia = config.LinktreeAparencia,
                smtpHost = incluirSegredos ? config.SmtpHost : null,
                smtpPort = config.SmtpPort,
                smtpUsuario = incluirSegredos ? config.SmtpUsuario : null,
                smtpSenha = incluirSegredos ? config.SmtpSenha : null,
                smtpNomeRemetente = config.SmtpNomeRemetente,
                smtpEmailRemetente = config.SmtpEmailRemetente,
                smtpUsarSsl = config.SmtpUsarSsl,
                emailNotificacoesAtivo = config.EmailNotificacoesAtivo,
                carrinhoLembreteAtivo = config.CarrinhoLembreteAtivo,
                carrinhoLembreteMinutos = config.CarrinhoLembreteMinutos,
                carrinhoLembreteRepetir = config.CarrinhoLembreteRepetir,
                carrinhoLembreteIntervaloRepeticao = config.CarrinhoLembreteIntervaloRepeticao,
                carrinhoLembreteCanal = config.CarrinhoLembreteCanal,
                evolutionApiUrl = incluirSegredos ? config.EvolutionApiUrl : null,
                evolutionApiInstance = incluirSegredos ? config.EvolutionApiInstance : null,
                evolutionApiSsl = config.EvolutionApiSsl,
                googleMapsApiKey = incluirSegredos ? config.GoogleMapsApiKey : null,
                tipoEmpresa = config.TipoEmpresa,
                separacaoAtiva = config.SeparacaoAtiva,
                conferenciaAtiva = config.ConferenciaAtiva,
                entregaTerceirizada = config.EntregaTerceirizada,
                usarRotas = config.UsarRotas,
                usarPeso = config.UsarPeso,

                // Módulos opcionais ligados pela Focus. A loja lê para saber o
                // que mostrar, mas não consegue alterar (não há campo no DTO
                // de configuração que ela envia).
                moduloFinanceiroAtivo = config.ModuloFinanceiroAtivo,
                moduloMercadoPagoAtivo = config.ModuloMercadoPagoAtivo,
                moduloWhatsappAtivo = config.ModuloWhatsappAtivo,
                moduloIfoodAtivo = config.ModuloIfoodAtivo,
                moduloBancoExternoAtivo = config.ModuloBancoExternoAtivo,

                // Etiquetas e impressão. Os nomes de impressora e o desenho do
                // papel são assunto de operação interna e saem só para sessão
                // autenticada, junto com SMTP e chave de API: a vitrine que lê
                // o tema no boot não tem o que fazer com isso.
                etiquetaExpedicaoCampos = incluirSegredos ? config.EtiquetaExpedicaoCampos : null,
                etiquetaProdutoCampos = incluirSegredos ? config.EtiquetaProdutoCampos : null,
                impressoraExpedicao = incluirSegredos ? config.ImpressoraExpedicao : null,
                impressoraProduto = incluirSegredos ? config.ImpressoraProduto : null,
                impressaoFormatoPadrao = config.ImpressaoFormatoPadrao,

                // Frete ida e volta - a vitrine precisa saber para calcular o frete
                freteIdaEVoltaAtivo = config.FreteIdaEVoltaAtivo,

                // Pagamento por cartão. Os três saem também sem sessão, porque
                // é a vitrine que precisa saber se pode oferecer cartão e com
                // qual chave montar o formulário. Nenhum é segredo: a chave é
                // pública por definição e a disponibilidade diz se a empresa
                // tem token configurado no banco. O Access Token só sai
                // para sessão autenticada (é segredo, como SMTP).
                pagamentoCartaoAtivo = config.PagamentoCartaoAtivo,
                mercadoPagoPublicKey = config.MercadoPagoPublicKey,
                mercadoPagoAccessToken = incluirSegredos ? config.MercadoPagoAccessToken : null,
                cartaoDisponivel = !string.IsNullOrWhiteSpace(config.MercadoPagoAccessToken),

                // Personalização da vitrine (storefront). Publicado vai para a vitrine; rascunho só para admin.
                storefrontPublishedJson = config.StorefrontPublishedJson,
                storefrontDraftJson = incluirSegredos ? config.StorefrontDraftJson : null,
                storefrontSchemaVersion = config.StorefrontSchemaVersion,

                // Meios de pagamento configurados
                meiosPagamento = config.MeiosPagamento
                    .Where(m => m.Ativo)
                    .OrderBy(m => m.Ordem)
                    .Select(m => new
                    {
                        id = m.Id,
                        nome = m.Nome,
                        tipo = m.Tipo,
                        permiteParcelamento = m.PermiteParcelamento,
                        parcelasMaximas = m.ParcelasMaximas,
                        taxaPercentual = m.TaxaPercentual,
                        taxaFixa = m.TaxaFixa,
                        ativo = m.Ativo,
                        ordem = m.Ordem,
                        configExtras = m.ConfigExtras
                    })
                    .ToList()
            };
        }

        // ===== Storefront (personalização visual) =====

        [HttpGet("storefront")]
        [Authorize]
        public async Task<IActionResult> GetStorefront()
        {
            var config = _tenant.EmpresaId > 0
                ? await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId && c.Ativo)
                : await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Ativo);

            if (config == null) return NotFound(new { message = "Empresa não encontrada." });

            return Ok(new
            {
                storefrontDraftJson = config.StorefrontDraftJson,
                storefrontPublishedJson = config.StorefrontPublishedJson,
                storefrontSchemaVersion = config.StorefrontSchemaVersion,
            });
        }

        [HttpPut("storefront/draft")]
        [Authorize]
        public async Task<IActionResult> SalvarStorefrontDraft([FromBody] StorefrontSaveDto dto)
        {
            var config = _tenant.EmpresaId > 0
                ? await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId && c.Ativo)
                : await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Ativo);

            if (config == null) return NotFound(new { message = "Empresa não encontrada." });

            if (dto.DraftJson != null)
            {
                if (dto.DraftJson.Length > 500_000)
                    return BadRequest(new { message = "A configuração visual é grande demais." });
                var erroValidacao = StorefrontValidator.Validate(dto.DraftJson);
                if (erroValidacao != null)
                    return BadRequest(new { message = erroValidacao });
            }

            config.StorefrontDraftJson = dto.DraftJson;
            if (dto.SchemaVersion.HasValue && dto.SchemaVersion.Value > 0)
                config.StorefrontSchemaVersion = dto.SchemaVersion.Value;

            await _context.SaveChangesAsync();
            return Ok(new { ok = true, storefrontSchemaVersion = config.StorefrontSchemaVersion });
        }

        [HttpPost("storefront/publish")]
        [Authorize]
        public async Task<IActionResult> PublicarStorefront([FromBody] StorefrontSaveDto? dto)
        {
            var config = _tenant.EmpresaId > 0
                ? await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId && c.Ativo)
                : await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Ativo);

            if (config == null) return NotFound(new { message = "Empresa não encontrada." });

            var draft = dto?.DraftJson ?? config.StorefrontDraftJson;
            if (string.IsNullOrWhiteSpace(draft))
                return BadRequest(new { message = "Não há rascunho para publicar." });

            if (draft.Length > 500_000)
                return BadRequest(new { message = "A configuração visual é grande demais." });
            var erroValidacao = StorefrontValidator.Validate(draft);
            if (erroValidacao != null)
                return BadRequest(new { message = erroValidacao });

            config.StorefrontDraftJson = draft;
            config.StorefrontPublishedJson = draft;
            if (dto?.SchemaVersion.HasValue == true && dto.SchemaVersion.Value > 0)
                config.StorefrontSchemaVersion = dto.SchemaVersion.Value;

            // Mantém campos legados básicos em sincronia quando possível (compat)
            try
            {
                using var doc = JsonDocument.Parse(draft);
                var root = doc.RootElement;
                if (root.TryGetProperty("theme", out var themeEl) && themeEl.ValueKind == JsonValueKind.String)
                {
                    var theme = themeEl.GetString();
                    // Ids do themeRegistry atual (types.ts): claro, wild, pop, luxury, natural.
                    if (theme is "claro" or "wild" or "pop" or "luxury" or "natural") config.DesignEcommerce = theme;
                }
                if (root.TryGetProperty("identity", out var ident) && ident.ValueKind == JsonValueKind.Object)
                {
                    if (ident.TryGetProperty("primaryColor", out var pc) && pc.ValueKind == JsonValueKind.String) config.CorPrincipal = pc.GetString() ?? config.CorPrincipal;
                    if (ident.TryGetProperty("secondaryColor", out var sc) && sc.ValueKind == JsonValueKind.String) config.CorSecundaria = sc.GetString() ?? config.CorSecundaria;
                    if (ident.TryGetProperty("textColor", out var tc) && tc.ValueKind == JsonValueKind.String) config.CorFonte = tc.GetString();
                    if (ident.TryGetProperty("headingFont", out var ff) && ff.ValueKind == JsonValueKind.String) config.Fonte = ff.GetString() ?? config.Fonte;
                }
            }
            catch { /* compat best-effort */ }

            await _context.SaveChangesAsync();
            return Ok(new { ok = true, storefrontSchemaVersion = config.StorefrontSchemaVersion });
        }


        [HttpPost("storefront/discard")]
        [Authorize]
        public async Task<IActionResult> DescartarStorefrontDraft()
        {
            var config = _tenant.EmpresaId > 0
                ? await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId && c.Ativo)
                : await _context.ConfiguracoesSistema.FirstOrDefaultAsync(c => c.Ativo);

            if (config == null) return NotFound(new { message = "Empresa não encontrada." });

            config.StorefrontDraftJson = config.StorefrontPublishedJson;
            await _context.SaveChangesAsync();
            return Ok(new { ok = true });
        }

        /// <summary>
        /// Envia um e-mail de teste com as credenciais digitadas no formulário,
        /// sem gravar nada. Serve para o lojista descobrir senha, porta ou SSL
        /// errados antes de salvar uma configuração que só falharia depois.
        /// </summary>
        [HttpPost("testar-email")]
        [Authorize]
        public async Task<IActionResult> TestarEmail(
            [FromBody] TestarEmailDto dto,
            [FromServices] EmailService emailService)
        {
            var host = dto.SmtpHost?.Trim() ?? "";
            if (host.Length == 0 || host.Length > 255 || host.Contains("://"))
                return BadRequest(new { message = "Informe um host SMTP válido (ex.: smtp.gmail.com)." });

            var porta = dto.SmtpPort ?? 587;
            if (porta < 1 || porta > 65535)
                return BadRequest(new { message = "Porta SMTP inválida." });

            if (string.IsNullOrWhiteSpace(dto.SmtpUsuario) || string.IsNullOrEmpty(dto.SmtpSenha))
                return BadRequest(new { message = "Usuário e senha SMTP são obrigatórios para o teste." });

            var remetenteEmail = string.IsNullOrWhiteSpace(dto.SmtpEmailRemetente) ? dto.SmtpUsuario! : dto.SmtpEmailRemetente!;
            var destinatario = string.IsNullOrWhiteSpace(dto.Destinatario) ? remetenteEmail : dto.Destinatario.Trim();

            static bool EmailValido(string valor) =>
                Regex.IsMatch(valor, @"^[^@\s]+@[^@\s]+\.[^@\s]+$");

            if (!EmailValido(remetenteEmail))
                return BadRequest(new { message = "E-mail do remetente inválido." });
            if (!EmailValido(destinatario))
                return BadRequest(new { message = "Destinatário inválido." });

            var (ok, mensagem) = await emailService.TestarSmtpAsync(
                host,
                porta,
                dto.SmtpUsuario!,
                dto.SmtpSenha!,
                dto.SmtpUsarSsl,
                string.IsNullOrWhiteSpace(dto.SmtpNomeRemetente) ? "Focus E-shop" : dto.SmtpNomeRemetente!,
                remetenteEmail,
                destinatario);

            if (!ok)
                return BadRequest(new { message = mensagem ?? "Não foi possível enviar o e-mail de teste." });

            return Ok(new { ok = true, message = $"E-mail de teste enviado para {destinatario}." });
        }

        private async Task<string?> ValidarMatrizAsync(int? matrizId, int? propriaId)
        {
            if (matrizId == null || matrizId <= 0)
                return null;

            if (propriaId.HasValue && matrizId == propriaId.Value)
                return "Uma empresa não pode ser filial dela mesma.";

            var existe = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .AnyAsync(c => c.Id == matrizId.Value);

            return existe ? null : "Empresa matriz não encontrada.";
        }

        private async Task<bool> CriariaCicloAsync(int empresaId, int novaMatrizId)
        {
            var atual = novaMatrizId;
            var visitados = new HashSet<int>();

            while (atual > 0 && visitados.Add(atual))
            {
                if (atual == empresaId)
                    return true;

                atual = await _context.ConfiguracoesSistema
                    .IgnoreQueryFilters()
                    .Where(c => c.Id == atual)
                    .Select(c => c.EmpresaMatrizId ?? 0)
                    .FirstOrDefaultAsync();
            }

            return false;
        }

        private static string? ComporEndereco(string? cep, string? logradouro, string? numero, string? bairro, string? cidade, string? estado)
        {
            var partes = new List<string>();

            var logradouroComNumero = $"{logradouro?.Trim()}{(string.IsNullOrWhiteSpace(numero) ? "" : $", {numero.Trim()}")}".Trim();
            if (logradouroComNumero.Length > 0)
                partes.Add(logradouroComNumero);

            if (!string.IsNullOrWhiteSpace(bairro))
                partes.Add(bairro.Trim());

            var cidadeEstado = string.Join(" — ", new[] { cidade?.Trim(), estado?.Trim() }.Where(s => !string.IsNullOrWhiteSpace(s)));
            if (cidadeEstado.Length > 0)
                partes.Add(cidadeEstado);

            if (!string.IsNullOrWhiteSpace(cep))
                partes.Add($"CEP {cep.Trim()}");

            return partes.Count > 0 ? string.Join(" — ", partes) : null;
        }

        private async Task<string> GerarSlugUnico(string nome)
        {
            var baseSlug = GerarSlug(nome);
            var slug = baseSlug;
            var contador = 2;

            while (await _context.ConfiguracoesSistema.IgnoreQueryFilters().AnyAsync(c => c.Slug == slug))
            {
                slug = $"{baseSlug}-{contador}";
                contador++;
            }

            return slug;
        }

        private static string GerarSlug(string nome)
        {
            var slug = nome.Normalize(NormalizationForm.FormD);
            slug = new string(slug
                .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                .ToArray());
            slug = slug.ToLowerInvariant();
            slug = Regex.Replace(slug, @"[^a-z0-9]+", "-").Trim('-');
            return string.IsNullOrWhiteSpace(slug) ? "empresa" : slug;
        }

        private static string? FormatarCnpj(string? valor)
        {
            if (string.IsNullOrWhiteSpace(valor)) return null;
            var digitos = new string(valor.Where(char.IsDigit).ToArray());
            if (digitos.Length != 14)
                return null;
            return $"{digitos.Substring(0, 2)}.{digitos.Substring(2, 3)}.{digitos.Substring(5, 3)}/{digitos.Substring(8, 4)}-{digitos.Substring(12, 2)}";
        }

        private async Task<bool> CnpjEmUso(string cnpj, int? ignorarId)
        {
            var digitos = new string(cnpj.Where(char.IsDigit).ToArray());
            var empresas = await _context.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(c => c.Cnpj != null)
                .ToListAsync();
            return empresas.Any(c =>
                (ignorarId == null || c.Id != ignorarId) &&
                new string(c.Cnpj!.Where(char.IsDigit).ToArray()) == digitos);
        }

        private static (bool SeparacaoAtiva, bool ConferenciaAtiva, bool EntregaTerceirizada, bool UsarRotas, bool UsarPeso) PresetTipoEmpresa(string tipo)
        {
            switch (tipo?.ToLowerInvariant())
            {
                case "embalados":
                    return (SeparacaoAtiva: true, ConferenciaAtiva: true, EntregaTerceirizada: true, UsarRotas: false, UsarPeso: false);
                case "artesanato":
                    return (SeparacaoAtiva: true, ConferenciaAtiva: false, EntregaTerceirizada: true, UsarRotas: false, UsarPeso: false);
                case "naturais":
                    return (SeparacaoAtiva: true, ConferenciaAtiva: true, EntregaTerceirizada: false, UsarRotas: true, UsarPeso: true);
                case "distribuidora":
                default:
                    return (SeparacaoAtiva: true, ConferenciaAtiva: true, EntregaTerceirizada: false, UsarRotas: true, UsarPeso: true);
            }
        }
    }
}
