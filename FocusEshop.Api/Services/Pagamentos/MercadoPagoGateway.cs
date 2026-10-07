using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;

namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// Fala com o Mercado Pago pela API REST, sem SDK adicional: o projeto já
    /// usa <c>IHttpClientFactory</c> para o CEP e para o Google Maps, e mais
    /// uma dependência de pagamento não compraria nada aqui.
    ///
    /// Credencial em <c>MP_ACCESS_TOKEN</c> (o mesmo <c>.env</c> que já traz
    /// JWT_KEY e MASTER_PASSWORD), lida por <see cref="CredencialPagamento"/>. Sem ela, <see cref="Configurado"/> é false,
    /// nada é cobrado e a vitrine avisa que cartão não está disponível.
    ///
    /// O corpo da requisição contém o token do cartão - por isso este arquivo
    /// não loga corpo de requisição em lugar nenhum.
    /// </summary>
    public class MercadoPagoGateway : IPagamentoGateway
    {
        public const string NomeClienteHttp = "mercadopago";

        /// <summary>
        /// Endereço completo de propósito: o gateway não depende de o client
        /// registrado no contêiner ter BaseAddress - se alguém trocar o
        /// registro por acidente, o pior que acontece é timeout, não uma
        /// requisição para lugar errado.
        /// </summary>
        private static readonly Uri Origem = new("https://api.mercadopago.com/");

        private readonly IHttpClientFactory _http;
        private readonly ILogger<MercadoPagoGateway> _logger;
        private readonly string? _accessToken;

        public MercadoPagoGateway(IHttpClientFactory http, ILogger<MercadoPagoGateway> logger)
        {
            _http = http;
            _logger = logger;
            // Captura na construção: o token não pode mudar no meio de uma
            // chamada. A leitura da variável é uma só no projeto
            // (CredencialPagamento), a mesma que responde cartaoDisponivel
            // para a vitrine.
            _accessToken = CredencialPagamento.AccessToken;
        }

        public string Provedor => "mercadopago";

        public bool Configurado => !string.IsNullOrWhiteSpace(_accessToken);

        public async Task<RespostaGateway> CriarPagamentoAsync(ComandoPagamento comando, CancellationToken ct = default)
        {
            if (!Configurado)
                return RespostaGateway.Falha("MP_ACCESS_TOKEN não configurado no servidor.");

            if (string.IsNullOrWhiteSpace(comando.TokenCartao))
                return RespostaGateway.Falha("Token do cartão ausente.");

            var corpo = new CorpoPagamento
            {
                Valor = comando.Valor,
                Token = comando.TokenCartao,
                // Mesma referência em toda tentativa do mesmo pedido: o provedor
                // usa isso para detectar cobrança duplicada.
                Referencia = $"pedido-{comando.PedidoId}/tentativa-{comando.TentativaId}",
                Descricao = $"Pedido #{comando.PedidoId}",
                Parcelas = 1,
                MetodoProvedor = comando.MetodoProvedor,
                Pagador = MontarPagador(comando),
            };

            using var req = new HttpRequestMessage(HttpMethod.Post, new Uri(Origem, "v1/payments"));
            // Repetição do mesmo clique não vira segunda cobrança: o provedor
            // responde a mesma tentativa em vez de criar outra.
            req.Headers.Add("X-Idempotency-Key", $"pedido-{comando.PedidoId}/tentativa-{comando.TentativaId}");
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _accessToken);
            req.Content = JsonContent.Create(corpo, options: Opcoes);

            try
            {
                var cliente = _http.CreateClient(NomeClienteHttp);
                using var resp = await cliente.SendAsync(req, ct);
                var texto = await resp.Content.ReadAsStringAsync(ct);

                if (!resp.IsSuccessStatusCode)
                {
                    // HTTP 4xx/5xx aqui não é recusa de cartão: recusa vem 201 com
                    // status "rejected". É erro nosso ou do provedor, então a
                    // tentativa fica pendente - não dá para afirmar que não cobrou.
                    var descricao = ExtrairErro(texto) ?? $"HTTP {(int)resp.StatusCode} na criação do pagamento.";
                    _logger.LogWarning("Mercado Pago recusou a requisição de pagamento do pedido {PedidoId}: {Erro}",
                        comando.PedidoId, descricao);
                    return RespostaGateway.Falha(descricao);
                }

                var pagamento = LerResposta(texto);
                if (pagamento == null)
                    return RespostaGateway.Falha("Resposta inesperada do Mercado Pago.");

                return new RespostaGateway
                {
                    Sucesso = true,
                    ExternoId = pagamento.Id?.ToString(),
                    StatusProvedor = pagamento.Status,
                    // "Motivo" é o porquê de não ter passado. Aprovado não tem
                    // porquê - gravar o detail do provedor aqui encheria a tela
                    // do cliente com texto de sistema ("accredited").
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
            if (!Configurado) return null;

            try
            {
                var cliente = _http.CreateClient(NomeClienteHttp);
                using var req = new HttpRequestMessage(HttpMethod.Get,
                    new Uri(Origem, $"v1/payments/{Uri.EscapeDataString(externoId)}"));
                req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _accessToken);
                using var resp = await cliente.SendAsync(req, ct);

                if (resp.StatusCode == System.Net.HttpStatusCode.NotFound) return null;
                if (!resp.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Consulta de pagamento {Id} respondeu {Status}.", externoId, (int)resp.StatusCode);
                    return null;
                }

                var texto = await resp.Content.ReadAsStringAsync(ct);
                var pagamento = LerResposta(texto);
                if (pagamento == null) return null;

                return new RespostaGateway
                {
                    Sucesso = true,
                    ExternoId = pagamento.Id?.ToString() ?? externoId,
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
                _logger.LogError(ex, "Falha ao consultar pagamento {Id} no Mercado Pago.", externoId);
                return null;
            }
        }

        private static Pagador? MontarPagador(ComandoPagamento comando)
        {
            var documento = LimparDigitos(comando.DocumentoPagador);
            Identificacao? identificacao = documento.Length switch
            {
                11 => new Identificacao { Tipo = "CPF", Numero = documento },
                14 => new Identificacao { Tipo = "CNPJ", Numero = documento },
                _ => null,
            };

            if (identificacao == null && string.IsNullOrWhiteSpace(comando.EmailPagador))
                return null;

            return new Pagador
            {
                Email = string.IsNullOrWhiteSpace(comando.EmailPagador) ? null : comando.EmailPagador,
                Identificacao = identificacao,
            };
        }

        private static string LimparDigitos(string? documento)
            => new string((documento ?? "").Where(char.IsDigit).ToArray());

        private static RespostaPagamento? LerResposta(string texto)
            => JsonSerializer.Deserialize<RespostaPagamento>(texto, Opcoes);

        private static string? ExtrairErro(string texto)
        {
            try
            {
                var erro = JsonSerializer.Deserialize<RespostaErro>(texto, Opcoes);
                var causa = erro?.Causa?.FirstOrDefault()?.Description ?? erro?.Mensagem;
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

        private sealed class CorpoPagamento
        {
            [JsonPropertyName("transaction_amount")] public decimal Valor { get; init; }
            [JsonPropertyName("token")] public string Token { get; init; } = string.Empty;
            [JsonPropertyName("external_reference")] public string Referencia { get; init; } = string.Empty;
            [JsonPropertyName("description")] public string Descricao { get; init; } = string.Empty;
            [JsonPropertyName("installments")] public int Parcelas { get; init; }
            [JsonPropertyName("payment_method_id")] public string? MetodoProvedor { get; init; }
            [JsonPropertyName("payer")] public Pagador? Pagador { get; init; }
        }

        private sealed class Pagador
        {
            [JsonPropertyName("email")] public string? Email { get; init; }
            [JsonPropertyName("identification")] public Identificacao? Identificacao { get; init; }
        }

        private sealed class Identificacao
        {
            [JsonPropertyName("type")] public string Tipo { get; init; } = string.Empty;
            [JsonPropertyName("number")] public string Numero { get; init; } = string.Empty;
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
            [JsonPropertyName("message")] public string? Mensagem { get; init; }
            [JsonPropertyName("cause")] public List<CausaErro>? Causa { get; init; }
        }

        private sealed class CausaErro
        {
            [JsonPropertyName("description")] public string? Description { get; init; }
        }
    }
}
