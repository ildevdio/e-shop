using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using FocusEshop.Api.Data;
using FocusEshop.Api.Hubs;
using FocusEshop.Api.Services;
using System.Net;
using System.Text;
using System.Threading.RateLimiting;
using Npgsql;

var envFilePath = Path.Combine(AppContext.BaseDirectory, ".env");
if (!File.Exists(envFilePath))
    envFilePath = Path.Combine(Directory.GetCurrentDirectory(), ".env");

if (File.Exists(envFilePath))
{
    Console.WriteLine($"[ENV] Carregado .env de: {envFilePath}");
    foreach (var rawLine in File.ReadAllLines(envFilePath))
    {
        var line = rawLine.Trim();
        if (string.IsNullOrEmpty(line) || line.StartsWith('#'))
            continue;

        var eqIndex = line.IndexOf('=');
        if (eqIndex <= 0)
            continue;

        var key = line[..eqIndex].Trim();
        var value = line[(eqIndex + 1)..].Trim();
        if (Environment.GetEnvironmentVariable(key) == null)
            Environment.SetEnvironmentVariable(key, value);
    }
}

else
{
    Console.WriteLine($"[ENV] .env NÃO ENCONTRADO em: {envFilePath}");
}
var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers().AddJsonOptions(options =>
{
    options.JsonSerializerOptions.ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles;
});
builder.Services.AddOpenApi();
builder.Services.AddSignalR();

builder.Services.AddScoped<FocusEshop.Api.Services.IAuthService, FocusEshop.Api.Services.AuthService>();
builder.Services.AddScoped<FocusEshop.Api.Services.ITenantContext, FocusEshop.Api.Services.TenantContext>();
builder.Services.AddScoped<FocusEshop.Api.Services.EmailService>();
builder.Services.AddScoped<FocusEshop.Api.Services.WhatsAppService>();
builder.Services.AddScoped<FocusEshop.Api.Services.ChatbotService>();
builder.Services.AddScoped<FocusEshop.Api.Services.GoogleMapsService>();
builder.Services.AddScoped<FocusEshop.Api.Services.IFreteService, FocusEshop.Api.Services.FreteService>();
builder.Services.AddScoped<FocusEshop.Api.Services.IPrecificacaoService, FocusEshop.Api.Services.PrecificacaoService>();
builder.Services.AddScoped<FocusEshop.Api.Services.ITransferenciasService, FocusEshop.Api.Services.TransferenciasService>();
        builder.Services.AddScoped<FocusEshop.Api.Services.IPrivacidadeService, FocusEshop.Api.Services.PrivacidadeService>();

// Etiquetas: layout por interface, os tres renderizadores como IEnumerable.
//
// Resolver por Formato dentro do controller, e nao por posicao na lista, e
// deliberado. A ordem de registro no container e detalhe de implementacao: se o
// controller dependesse dela, acrescentar um quarto renderer no meio da lista
// trocaria html por zpl silenciosamente - sem erro de compilacao e sem erro em
// tempo de execucao, apenas etiqueta errada saindo na impressora.
builder.Services.AddScoped<FocusEshop.Api.Services.Etiquetas.IEtiquetaLayoutService, FocusEshop.Api.Services.Etiquetas.EtiquetaLayoutService>();
builder.Services.AddScoped<FocusEshop.Api.Services.Etiquetas.IEtiquetaRenderer, FocusEshop.Api.Services.Etiquetas.EtiquetaHtmlRenderer>();
builder.Services.AddScoped<FocusEshop.Api.Services.Etiquetas.IEtiquetaRenderer, FocusEshop.Api.Services.Etiquetas.EtiquetaEscPosRenderer>();
builder.Services.AddScoped<FocusEshop.Api.Services.Etiquetas.IEtiquetaRenderer, FocusEshop.Api.Services.Etiquetas.EtiquetaZplRenderer>();
builder.Services.AddHostedService<FocusEshop.Api.Services.CarrinhoAbandonadoService>();
builder.Services.AddHttpClient();

// Pagamento por cartao (ETAPA 10). A fronteira com o provedor fica atras de
// interface para que pedido, estoque e conferencia nao dependam de como um
// provedor escreve "aprovado"; os testes usam um gateway falso na mesma
// interface. Sem MP_ACCESS_TOKEN o gateway responde indisponivel e nada e
// cobrado - em vez de fingir que saiu.
builder.Services.AddScoped<FocusEshop.Api.Services.Pagamentos.IPagamentoGateway, FocusEshop.Api.Services.Pagamentos.MercadoPagoGateway>();
builder.Services.AddScoped<FocusEshop.Api.Services.Pagamentos.IPagamentosService, FocusEshop.Api.Services.Pagamentos.PagamentosService>();
builder.Services.AddScoped<FocusEshop.Api.Services.Financeiro.TitulosService>();
builder.Services.AddScoped<FocusEshop.Api.Services.Financeiro.SugestoesBloqueioService>();
builder.Services.AddHostedService<FocusEshop.Api.Services.PagamentoExpiracaoService>();
builder.Services.AddHttpClient(FocusEshop.Api.Services.Pagamentos.MercadoPagoGateway.NomeClienteHttp, client =>
{
    client.Timeout = TimeSpan.FromSeconds(20);
});

// Cliente da geocodificação com timeout curto. O default do HttpClient é 100 s:
// uma consulta de CEP travada segurava a requisição de cotação por quase dois
// minutos, e o cliente da loja só via um erro genérico no fim de tudo. Três
// provedores em cadeia, cada um com 5 s, cabem folgadamente numa cotação.
builder.Services.AddHttpClient(FreteService.ClienteGeocodificacao, client =>
{
    client.Timeout = TimeSpan.FromSeconds(5);
    client.DefaultRequestHeaders.UserAgent.ParseAdd("FocusEshop/1.0");
});

var connectionString = NormalizarConnectionString(
    Environment.GetEnvironmentVariable("DB_CONNECTION_STRING")
    ?? builder.Configuration.GetConnectionString("DefaultConnection")
    ?? throw new InvalidOperationException("DB_CONNECTION_STRING is not configured."));

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsql =>
    {
        npgsql.CommandTimeout(90);
    }));

var configuredOrigins = (Environment.GetEnvironmentVariable("CORS_ORIGINS")
    ?? builder.Configuration["Cors:Origins"]
    ?? "http://localhost:5173").Split(',', StringSplitOptions.TrimEntries);

var hardcodedOrigins = new[] { "https://focus-eshop.vercel.app", "https://shop.focus-solutions.tech" };

var corsOrigins = configuredOrigins
    .Concat(hardcodedOrigins)
    .Where(o => !string.IsNullOrWhiteSpace(o))
    .Distinct()
    .ToArray();

Console.WriteLine($"[CORS] Allowed origins: {string.Join(", ", corsOrigins)}");

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        // Em desenvolvimento: origens conhecidas + credentials (cookie LGPD).
        // SetIsOriginAllowed(o => true) NÃO funciona com AllowCredentials().
        // Em produção: lista fechada de origens permitidas.
        if (builder.Environment.IsDevelopment())
        {
            policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173",
                               "http://localhost:3000", "http://127.0.0.1:3000")
                  .AllowAnyMethod()
                  .AllowAnyHeader()
                  .AllowCredentials();
        }
        else
        {
            policy.WithOrigins(corsOrigins)
                  .AllowAnyMethod()
                  .AllowAnyHeader()
                  .AllowCredentials();
        }
    });
});

var jwtKey = Environment.GetEnvironmentVariable("JWT_KEY")
    ?? builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException("JWT_KEY is not configured.");

var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey))
        };

        // O WebSocket do SignalR não consegue enviar o cabeçalho Authorization:
        // o cliente manda o JWT em ?access_token=. Sem isto o negotiate passa
        // (fetch com header) mas o upgrade cai em 401 e o chat/avisos em tempo
        // real nunca conecta.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(accessToken) &&
                    context.HttpContext.Request.Path.StartsWithSegments("/hubs/app"))
                {
                    context.Token = accessToken;
                }
                return Task.CompletedTask;
            }
        };
    });

// Deny-by-default: toda rota exige usuário autenticado, a menos que declare
// explicitamente [AllowAnonymous]. A vitrine pública é liberada ponto a ponto
// nos controllers, de modo que qualquer endpoint novo nasce protegido.
builder.Services.AddAuthorization(options =>
{
    options.FallbackPolicy = new AuthorizationPolicyBuilder()
        .RequireAuthenticatedUser()
        .Build();
});

builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProvider>();
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
});

builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(options =>
{
    options.ValueLengthLimit = 512 * 1024;
    options.MultipartBodyLengthLimit = 20 * 1024 * 1024;
});

builder.Services.AddRateLimiter(options =>
{
    options.AddPolicy("fixed-ip", httpContext =>
    {
        var remoteIp = httpContext.Connection.RemoteIpAddress;

        if (remoteIp == null)
            return RateLimitPartition.GetNoLimiter(IPAddress.None.ToString());

        if (IPAddress.IsLoopback(remoteIp))
            return RateLimitPartition.GetNoLimiter(remoteIp.ToString());

        var partition = $"{remoteIp}";
        return RateLimitPartition.GetFixedWindowLimiter(partition, _ => new FixedWindowRateLimiterOptions
        {
            AutoReplenishment = true,
            PermitLimit = 60,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst
        });
    });

    options.AddPolicy("auth", httpContext =>
    {
        var remoteIp = httpContext.Connection.RemoteIpAddress;
        var key = remoteIp?.ToString() ?? "unknown";

        if (remoteIp != null && IPAddress.IsLoopback(remoteIp))
            return RateLimitPartition.GetNoLimiter(key);

        return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            AutoReplenishment = true,
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst
        });
    });

    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
});

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 20 * 1024 * 1024;
    options.Limits.MaxRequestHeadersTotalSize = 32 * 1024;
    options.Limits.MaxRequestLineSize = 8 * 1024;
    options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(30);
    options.Limits.MinRequestBodyDataRate = new Microsoft.AspNetCore.Server.Kestrel.Core.MinDataRate(100, TimeSpan.FromSeconds(10));
    options.Limits.KeepAliveTimeout = TimeSpan.FromSeconds(60);
});

if (builder.Environment.IsDevelopment())
    builder.WebHost.UseUrls("http://0.0.0.0:5050");

var app = builder.Build();

if (!SenhaMestre.EstaConfigurada(builder.Configuration))
{
    app.Logger.LogWarning(
        "Nenhuma senha mestre configurada: o acesso de suporte " +
        "(POST /api/Auth/validar-senha-mestre) vai recusar toda senha. " +
        "Defina a variável {Variavel} (ou a chave {Chave} em appsettings) para " +
        "habilitá-lo. Não existe senha padrão no código, de propósito.",
        SenhaMestre.VariavelAmbiente, SenhaMestre.ChaveConfiguracao);
}

app.UseResponseCompression();

app.UseHttpsRedirection();

app.UseMiddleware<FocusEshop.Api.Middlewares.SecurityHeadersMiddleware>();

app.UseCors();

app.UseMiddleware<FocusEshop.Api.Middlewares.ExceptionMiddleware>();

if (app.Environment.IsDevelopment())
    app.MapOpenApi();

using var scope = app.Services.CreateScope();
var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
try
{
    // Bounded no tempo para não ficar "carregando infinito" caso o banco esteja
    // inacessível ou uma migração fique bloqueada por lock no PostgreSQL.
    using var migrateCts = new CancellationTokenSource(TimeSpan.FromSeconds(120));
    db.Database.MigrateAsync(migrateCts.Token).GetAwaiter().GetResult();
}
catch (OperationCanceledException)
{
    throw new InvalidOperationException(
        "A migração do banco de dados excedeu o tempo limite (120s) durante a inicialização. " +
        "Verifique se o PostgreSQL está acessível e se não há locks pendentes nas tabelas.", null);
}
catch (Exception ex)
{
    // O caso mais comum é connection string errada no deploy - em especial
    // apontando para localhost, que dentro do container não tem PostgreSQL.
    throw new InvalidOperationException(
        "Não foi possível preparar o banco de dados na inicialização. " +
        "Verifique a variável DB_CONNECTION_STRING (no deploy ela não pode apontar para localhost) " +
        "e se o PostgreSQL está acessível.", ex);
}

// Configurações demonstrativas (dados 100% fictícios, opt-out via env
// DEMO_NATURALSTORE / DEMO_ENCANTO — padrão: habilitado).
var seedNatural = Environment.GetEnvironmentVariable("DEMO_NATURALSTORE");
if (string.IsNullOrEmpty(seedNatural) || seedNatural.Equals("true", StringComparison.OrdinalIgnoreCase))
    await DemoSeedNaturalStore.SeedAsync(db);

var seedEncanto = Environment.GetEnvironmentVariable("DEMO_ENCANTO");
if (string.IsNullOrEmpty(seedEncanto) || seedEncanto.Equals("true", StringComparison.OrdinalIgnoreCase))
    await DemoSeedEncantoFeminino.SeedAsync(db);

app.UseStaticFiles();

app.UseRateLimiter();

app.UseAuthentication();
app.UseMiddleware<FocusEshop.Api.Middlewares.TenantMiddleware>();
app.UseAuthorization();

app.MapControllers().RequireRateLimiting("fixed-ip");

// O hub é interno (avisos/chat), nunca vitrine pública: exige sessão. O cliente
// SignalR envia o JWT via accessTokenFactory, que o dispatcher converte no
// cabeçalho Authorization antes de a autorização ser avaliada.
app.MapHub<FocusEshop.Api.Hubs.AppHub>("/hubs/app")
    .RequireAuthorization()
    .RequireRateLimiting("fixed-ip");

app.Run();

/// <summary>
/// Aceita tanto o formato chave=valor do Npgsql quanto a URI postgres://
/// (o Supabase entrega assim) e força SSL em host remoto - o Supabase só
/// aceita conexão criptografada.
/// </summary>
static string NormalizarConnectionString(string bruta)
{
    // Painel de deploy às vezes recebe a string com aspas ou quebra de linha
    // coladas junto - o Npgsql recusa com "index 0" sem essa limpeza.
    var cs = bruta.Trim().Trim('"', '\'').Trim();

    if (cs.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
        || cs.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        var uri = new Uri(cs);
        var userInfo = uri.UserInfo.Split(':', 2);
        var banco = uri.AbsolutePath.Trim('/');

        var daUri = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = banco.Length > 0 ? banco : "postgres",
            Username = Uri.UnescapeDataString(userInfo[0]),
            Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        };

        // sslmode=require vem na query string da URI do Supabase.
        foreach (var par in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var kv = par.Split('=', 2);
            if (kv.Length != 2 || !kv[0].Equals("sslmode", StringComparison.OrdinalIgnoreCase)) continue;
            daUri.SslMode = kv[1].ToLowerInvariant() switch
            {
                "disable" => SslMode.Disable,
                "prefer" => SslMode.Prefer,
                "verify-ca" => SslMode.VerifyCA,
                "verify-full" => SslMode.VerifyFull,
                _ => SslMode.Require,
            };
        }

        cs = daUri.ConnectionString;
    }

    var conn = new NpgsqlConnectionStringBuilder(cs);
    var local = conn.Host is "localhost" or "127.0.0.1" or "::1" or null;

    if (!local && conn.SslMode == SslMode.Prefer)
    {
        // Host remoto (Supabase incluso): criptografa a conexão.
        conn.SslMode = SslMode.Require;
    }

    if (conn.Port == 6543)
        Console.WriteLine("[DB] Aviso: porta 6543 é o transaction pooler do Supabase - migrações podem falhar. Use a conexão direta (5432) ou o session pooler em DB_CONNECTION_STRING.");

    return conn.ConnectionString;
}
