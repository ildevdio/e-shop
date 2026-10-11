using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using FocusEshop.Api.Data;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// Fala com o Mercado Pago pela API Orders (nova), sem SDK adicional.
    ///
    /// Fluxo Orders API:
    /// 1. POST /v1/orders           -> cria ordem (retorna order_id)
    /// 2. POST /v1/orders/{id}/payments -> cria pagamento na ordem (usa token do Bricks)
    /// 3. GET  /v1/orders/{id}      -> consulta status da ordem (inclui pagamentos)
    ///
    /// Credencial: cada empresa pode ter seu Access Token em ConfiguracaoSistema.MercadoPagoAccessToken.
    /// Fallback: variável de ambiente MP_ACCESS_TOKEN (para a empresa Focus/demo).
    /// </summary>
    public class MercadoPagoGateway : IPagamentoGateway
    {
        public const string NomeClienteHttp = "mercadopago";

        /// <summary>
        /// Endereço base da API Mercado Pago.
        /// </summary>
        private static readonly Uri Origem = new("https://api.mercadopago.com/");

        private readonly IHttpClientFactory _http;
        private readonly ILogger<MercadoPagoGateway> _logger;
        private readonly AppDbContext _db;
        private readonly ITenantContext _tenant;

        public MercadoPagoGateway(IHttpClientFactory http, ILogger<MercadoPagoGateway> logger, AppDbContext db, ITenantContext tenant)
        {
            _http = http;
            _logger = logger;
            _db = db;
            _tenant = tenant;
        }

        public string Provedor => "mercadopago";

        public bool Configurado => !string.IsNullOrWhiteSpace(ObterAccessToken());

        private string? ObterAccessToken()
        {
            // 1) Tenta buscar token da empresa atual (tenant resolvido)
            if (_tenant.EmpresaId > 0)
            {
                var config = _db.ConfiguracoesSistema
                    .AsNoTracking()
                    .IgnoreQueryFilters()
                    .FirstOrDefault(c => c.Id == _tenant.EmpresaId);

                if (config != null && !string.IsNullOrWhiteSpace(config.MercadoPagoAccessToken))
                    return config.MercadoPagoAccessToken;
            }

            // 2) Fallback: variável de ambiente (empresa Focus / demo)
            return CredencialPagamento.AccessToken;
        }

        public async Task<RespostaGateway> CriarPagamentoAsync(ComandoPagamento comando, CancellationToken ct = default)
        {
            var accessToken = ObterAccessToken();
            if (!Configurado)
                return RespostaGateway.Falha("Access Token do Mercado Pago não configurado para esta empresa.");

            if (string.IsNullOrWhiteSpace(comando.TokenCartao))
                return RespostaGateway.Falha("Token do cartão ausente.");

            var idempotencyKey = $"pedido-{comando.PedidoId}/tentativa-{comando.TentativaId}";

            try
            {
                var cliente = _http.CreateClient(NomeClienteHttp);

                // --- 1) Cria a Order ---
                var orderBody = new
                {
                    type = "online",
                    processing_mode = "automatic",
                    external_reference = idempotencyKey,
                    total_amount = comando.Valor,
                    description = $"Pedido #{comando.PedidoId}",
                    payer = MontarPagadorJson(comando),
                };

                using var orderReq = new HttpRequestMessage(HttpMethod.Post, new Uri(Origem, "v1/orders"));
                orderReq.Headers.Add("X-Idempotency-Key", idempotencyKey);
                orderReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
                orderReq.Content = JsonContent.Create(orderBody, options: Opcoes);

                using var orderResp = await cliente.SendAsync(orderReq, ct);
                var orderTexto = await orderResp.Content.ReadAsStringAsync(ct);

                if (!orderResp.IsSuccessStatusCode)
                {
                    var descricao = ExtrairErro(orderTexto) ?? $"HTTP {(int)orderResp.StatusCode} ao criar ordem.";
                    _logger.LogWarning("Mercado Pago recusou criação de ordem do pedido {PedidoId}: {Erro}",
                        comando.PedidoId, descricao);
                    return RespostaGateway.Falha(descricao);
                }

                var ordem = JsonSerializer.Deserialize<RespostaOrdem>(orderTexto, Opcoes);
                if (ordem?.Id == null)
                    return RespostaGateway.Falha("Resposta inesperada ao criar ordem no Mercado Pago.");

                var orderId = ordem.Id.Value.ToString();

                // --- 2) Cria o Payment na Order ---
                var paymentBody = new
                {
                    payment_method = new
                    {
                        id = "credit_card",
                        token = comando.TokenCartao,
                        installments = 1,
                        payment_method_id = string.IsNullOrWhiteSpace(comando.MetodoProvedor) ? null : comando.MetodoProvedor,
                    },
                };

                using var payReq = new HttpRequestMessage(HttpMethod.Post,
                    new Uri(Origem, $"v1/orders/{Uri.EscapeDataString(orderId)}/payments"));
                payReq.Headers.Add("X-Idempotency-Key", idempotencyKey + "-payment");
                payReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
                payReq.Content = JsonContent.Create(paymentBody, options: Opcoes);

                using var payResp = await cliente.SendAsync(payReq, ct);
                var payTexto = await payResp.Content.ReadAsStringAsync(ct);

                if (!payResp.IsSuccessStatusCode)
                {
                    var descricao = ExtrairErro(payTexto) ?? $"HTTP {(int)payResp.StatusCode} ao criar pagamento.";
                    _logger.LogWarning("Mercado Pago recusou pagamento da ordem {OrderId} (pedido {PedidoId}): {Erro}",
                        orderId, comando.PedidoId, descricao);
                    return RespostaGateway.Falha(descricao);
                }

                var pagamento = LerRespostaPagamento(payTexto);
                if (pagamento == null)
                    return RespostaGateway.Falha("Resposta inesperada do Mercado Pago ao criar pagamento.");

                // O ExternoId guardado é o order_id (para consultas futuras via GET /v1/orders/{id})
                return new RespostaGateway
                {
                    Sucesso = true,
                    ExternoId = orderId,
                    StatusProvedor = pagamento.Status,
                    Motivo = pagamento.Status == "rejected"
                        ? PagamentoCartao.MotivoLegivel(pagamento.StatusDetail, pagamento.Mensagem)
                        : null,
                };
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (HttpRequestException ex)
            {
                _logger.LogError(ex, "Falha de rede ao criar pagamento no Mercado Pago (pedido {PedidoId}).", comando.PedidoId);
                return RespostaGateway.Falha("Sem resposta do provedor de pagamento.");
            }
            catch (JsonException ex)
            {
                _logger.LogError(ex, "Resposta ilegível do Mercado Pago (pedido {PedidoId}).", comando.PedidoId);
                return RespostaGateway.Falha("Resposta ilegível do provedor de pagamento.");
            }
        }

        public async Task<RespostaGateway?> ConsultarPagamentoAsync(string externoId, CancellationToken ct = default)
        {
            var accessToken = ObterAccessToken();
            if (!Configurado) return null;

            try
            {
                var cliente = _http.CreateClient(NomeClienteHttp);
                using var req = new HttpRequestMessage(HttpMethod.Get,
                    new Uri(Origem, $"v1/orders/{Uri.EscapeDataString(externoId)}"));
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
                using var resp = await cliente.SendAsync(req, ct);

                if (resp.StatusCode == System.Net.HttpStatusCode.NotFound) return null;
                if (!resp.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Consulta de ordem {Id} respondeu {Status}.", externoId, (int)resp.StatusCode);
                    return null;
                }

                var texto = await resp.Content.ReadAsStringAsync(ct);
                var ordem = JsonSerializer.Deserialize<RespostaOrdem>(texto, Opcoes);
                if (ordem == null) return null;

                // A ordem pode ter vários pagamentos; pega o último/principal
                var pagamento = ordem.Payments?.FirstOrDefault();
                if (pagamento == null)
                {
                    // Ordem criada mas sem pagamento ainda
                    return new RespostaGateway
                    {
                        Sucesso = true,
                        ExternoId = externoId,
                        StatusProvedor = ordem.Status ?? "pending",
                        Motivo = null,
                    };
                }

                return new RespostaGateway
                {
                    Sucesso = true,
                    ExternoId = externoId,
                    StatusProvedor = pagamento.Status,
                    Motivo = pagamento.Status == "rejected"
                        ? PagamentoCartao.MotivoLegivel(pagamento.StatusDetail, pagamento.Mensagem)
                        : null,
                };
            }
            catch (OperationCanceledException)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Falha ao consultar ordem {Id} no Mercado Pago.", externoId);
                return null;
            }
        }

        private static object? MontarPagadorJson(ComandoPagamento comando)
        {
            var documento = LimparDigitos(comando.DocumentoPagador);
            object? identificacao = documento.Length switch
            {
                11 => new { type = "CPF", number = documento },
                14 => new { type = "CNPJ", number = documento },
                _ => null,
            };

            if (identificacao == null && string.IsNullOrWhiteSpace(comando.EmailPagador))
                return null;

            return new
            {
                email = string.IsNullOrWhiteSpace(comando.EmailPagador) ? null : comando.EmailPagador,
                identification = identificacao,
            };
        }

        private static string LimparDigitos(string? documento)
            => new string((documento ?? "").Where(char.IsDigit).ToArray());

        private static RespostaPagamento? LerRespostaPagamento(string texto)
            => JsonSerializer.Deserialize<RespostaPagamento>(texto, Opcoes);

        private static string? ExtrairErro(string texto)
        {
            try
            {
                var erro = JsonSerializer.Deserialize<RespostaErro>(texto, Opcoes);
                var causa = erro?.Cause?.FirstOrDefault()?.Description ?? erro?.Message;
                return string.IsNullOrWhiteSpace(causa) ? null : causa;
            }
            catch (JsonException)
            {
                return null;
            }
        }

        private static readonly JsonSerializerOptions Opcoes = new()
        {
            DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        };

        // --- DTOs para Orders API ---

        private sealed class RespostaOrdem
        {
            [JsonPropertyName("id")] public long? Id { get; init; }
            [JsonPropertyName("status")] public string? Status { get; init; }
            [JsonPropertyName("payments")] public List<RespostaPagamento>? Payments { get; init; }
        }

        private sealed class RespostaPagamento
        {
            [JsonPropertyName("id")] public long? Id { get; init; }
            [JsonPropertyName("status")] public string? Status { get; init; }
            [JsonPropertyName("status_detail")] public string? StatusDetail { get; init; }
            [JsonPropertyName("message")] public string? Mensagem { get; init; }
        }

        private sealed class RespostaErro
        {
            [JsonPropertyName("message")] public string? Message { get; init; }
            [JsonPropertyName("cause")] public List<CausaErro>? Cause { get; init; }
        }

        private sealed class CausaErro
        {
            [JsonPropertyName("description")] public string? Description { get; init; }
        }
    }
}