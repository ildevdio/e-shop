using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Pagamentos;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// O lado de fora do pagamento por cartão: consulta de situação, nova
    /// tentativa e notificação do provedor.
    ///
    /// As três rotas são anônimas de propósito - o checkout é público, e o
    /// provedor não tem login aqui - e por isso cada uma devolve o mínimo:
    /// situação do dinheiro, nunca conteúdo do pedido, nome de cliente ou
    /// endereço. Saber o id do pedido é a única credencial, e a mesma
    /// exposição já existe hoje em <c>GET api/Pedidos/por-cpf</c>.
    ///
    /// Nenhuma delas decide que o pedido pagou. Quem decide é a consulta à
    /// API do provedor, feita no servidor com a nossa credencial.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class PagamentosController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IPagamentosService _pagamentos;
        private readonly ILogger<PagamentosController> _logger;

        public PagamentosController(
            AppDbContext context,
            IPagamentosService pagamentos,
            ILogger<PagamentosController> logger)
        {
            _context = context;
            _pagamentos = pagamentos;
            _logger = logger;
        }

        /// <summary>
        /// Situação do dinheiro de um pedido, para a tela de checkout esperar
        /// ou mostrar a recusa. Não devolve itens, valores ou cliente.
        /// </summary>
        [HttpGet("pedido/{pedidoId:int}")]
        [AllowAnonymous]
        public async Task<IActionResult> SituacaoPedido(int pedidoId, CancellationToken ct)
        {
            var situacao = await _pagamentos.ConsultarSituacaoAsync(pedidoId, ct);
            if (situacao == null) return NotFound(new { message = "Pedido não encontrado." });
            return Ok(situacao);
        }

        /// <summary>
        /// Tenta cobrar de novo um pedido de cartão que ainda não pagou -
        /// cartão recusado, cliente corrigindo o formulário, primeira tentativa
        /// que nem chegou ao provedor.
        ///
        /// O valor cobrado é o do pedido no servidor; daqui só entra o token
        /// do cartão, gerado no navegador. Fora das condições de cobrança o
        /// pedido responde 404, para que a rota não sirva de balcão para
        /// descobrir quais pedidos existem.
        /// </summary>
        [HttpPost("pedido/{pedidoId:int}")]
        [AllowAnonymous]
        public async Task<IActionResult> TentarPagamento(int pedidoId, [FromBody] TentarPagamentoDto dto, CancellationToken ct)
        {
            if (string.IsNullOrWhiteSpace(dto.TokenCartao))
                return BadRequest(new { message = "Token do cartão ausente.", situacao = PagamentosService.SituacaoSemTentativa });

            if (!_pagamentos.CartaoDisponivel)
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new
                {
                    message = "Pagamento por cartão não está disponível no momento.",
                    situacao = PagamentosService.SituacaoNaoConfigurado,
                });

            var pedido = await CarregarParaCobrancaAsync(pedidoId, ct);
            if (pedido == null)
                return NotFound(new { message = "Nada a cobrar para este pedido." });

            var resultado = await _pagamentos.TentarAsync(pedido, dto.TokenCartao, dto.MetodoPagamentoProvedor, ct);

            if (resultado.Situacao == PagamentosService.SituacaoNaoConfigurado)
                return StatusCode(StatusCodes.Status503ServiceUnavailable, new { message = resultado.Motivo, situacao = resultado.Situacao });

            if (resultado.Situacao == PagamentosService.SituacaoSemTentativa)
                return Conflict(new { message = resultado.Motivo, situacao = resultado.Situacao, tentativaId = resultado.TentativaId });

            return Ok(new
            {
                situacao = resultado.Situacao,
                motivo = resultado.Motivo,
                pago = resultado.Aprovado,
                tentativaId = resultado.TentativaId,
            });
        }

        /// <summary>
        /// Notificação do provedor. O corpo serve só para achar a linha: o
        /// status é sempre relido na API do provedor com a nossa credencial,
        /// então um corpo forjado não consegue aprovar pagamento nenhum.
        ///
        /// Responde 200 sempre que entendeu a chamada (para o provedor não
        /// insistir) e deixa o erro de banco subir, que aí o provedor repete.
        /// </summary>
        [HttpPost("webhook")]
        [AllowAnonymous]
        public async Task<IActionResult> Webhook(
            [FromBody(EmptyBodyBehavior = Microsoft.AspNetCore.Mvc.ModelBinding.EmptyBodyBehavior.Allow)] NotificacaoPagamentoDto? notificacao,
            [FromHeader(Name = "x-signature")] string? assinatura,
            [FromHeader(Name = "x-request-id")] string? requestId,
            [FromQuery(Name = "data.id")] string? dataIdQuery,
            CancellationToken ct)
        {
            var idPagamento = ExtrairId(notificacao) ?? dataIdQuery;
            if (string.IsNullOrWhiteSpace(idPagamento))
                return Ok(new { recebido = false });

            if (!AssinaturaValida(assinatura, requestId, idPagamento))
            {
                _logger.LogWarning("Notificação de pagamento com assinatura inválida recusada (id {Id}).", idPagamento);
                return Unauthorized(new { message = "Assinatura inválida." });
            }

            var resultado = await _pagamentos.NotificacaoRecebidaAsync(idPagamento, ct);
            return Ok(new { recebido = true, situacao = resultado?.Situacao });
        }

        private async Task<Pedido?> CarregarParaCobrancaAsync(int pedidoId, CancellationToken ct)
        {
            var pedido = await _context.Pedidos.FirstOrDefaultAsync(p => p.Id == pedidoId, ct);
            if (pedido == null) return null;
            if (!PagamentoCartao.EhCartao(pedido.Pagamento)) return null;
            if (pedido.Status != "AguardandoConfirmacao") return null;
            if (await _pagamentos.PagamentoAprovadoAsync(pedidoId, ct)) return null;
            return pedido;
        }

        private static string? ExtrairId(NotificacaoPagamentoDto? notificacao)
        {
            var id = notificacao?.Data?.Id;
            if (id == null) return null;
            return id.Value.ValueKind switch
            {
                System.Text.Json.JsonValueKind.String => id.Value.GetString(),
                System.Text.Json.JsonValueKind.Number => id.Value.GetRawText(),
                _ => null,
            };
        }

        /// <summary>
        /// Validação de assinatura quando existe <c>MP_WEBHOOK_SECRET</c>. Sem
        /// o segredo configurado não há o que validar, e a chamada segue -
        /// porque, mesmo forjada, ela não muda status: o servidor relê tudo no
        /// provedor. Com o segredo, o corpo que não bater é recusado.
        /// </summary>
        private bool AssinaturaValida(string? assinatura, string? requestId, string? idPagamento)
        {
            var segredo = Environment.GetEnvironmentVariable("MP_WEBHOOK_SECRET");
            if (string.IsNullOrWhiteSpace(segredo)) return true;
            if (string.IsNullOrWhiteSpace(assinatura)) return false;

            string? ts = null;
            string? v1 = null;
            foreach (var parte in assinatura.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                var par = parte.Split('=', 2);
                if (par.Length != 2) continue;
                if (par[0] == "ts") ts = par[1];
                if (par[0] == "v1") v1 = par[1];
            }

            if (ts == null || v1 == null) return false;

            var manifest = $"id:{idPagamento};request-id:{requestId ?? ""};ts:{ts};";
            using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(segredo));
            var esperado = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(manifest))).ToLowerInvariant();

            var recebido = v1.ToLowerInvariant();
            if (esperado.Length != recebido.Length) return false;
            return CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(esperado),
                Encoding.UTF8.GetBytes(recebido));
        }
    }
}
