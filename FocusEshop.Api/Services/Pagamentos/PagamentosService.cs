using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Services.Pagamentos
{
    /// <summary>
    /// O que uma tentativa de pagamento responde a quem perguntou.
    /// <see cref="Situacao"/> é o status do nosso registro, ou uma das
    /// situações fora dele: <see cref="PagamentosService.SituacaoNaoConfigurado"/>
    /// e <see cref="PagamentosService.SituacaoSemTentativa"/>.
    /// </summary>
    public sealed record ResultadoTentativa(string Situacao, string? Motivo, int TentativaId = 0)
    {
        public bool Aprovado => Situacao == PagamentoTentativa.StatusAprovado;
    }

    /// <summary>Estado do dinheiro de um pedido, para a tela de checkout.</summary>
    public sealed record SituacaoPagamento(
        string Situacao,
        string? Motivo,
        bool Pago,
        int Tentativas,
        DateTime? ExpiraEm);

    public interface IPagamentosService
    {
        /// <summary>false quando o servidor não tem credencial de cartão.</summary>
        bool CartaoDisponivel { get; }

        Task<ResultadoTentativa> TentarAsync(Pedido pedido, string? tokenCartao, string? metodoProvedor = null, CancellationToken ct = default);

        Task<ResultadoTentativa?> NotificacaoRecebidaAsync(string? idPagamentoExterno, CancellationToken ct = default);

        Task<SituacaoPagamento?> ConsultarSituacaoAsync(int pedidoId, CancellationToken ct = default);

        Task<bool> PagamentoAprovadoAsync(int pedidoId, CancellationToken ct = default);

        Task<int> RevalidarPendentesAsync(CancellationToken ct = default);

        Task<int> CancelarNaoPagosAsync(CancellationToken ct = default);
    }

    /// <summary>
    /// Dono do ciclo de vida do pagamento por cartão: cria a tentativa,
    /// aplica o que o provedor diz, responde o estado ao checkout e cancela
    /// sozinho o pedido que ninguém pagou.
    ///
    /// Duas regras atravessam o arquivo inteiro:
    ///
    /// 1. O valor cobrado vem sempre de <see cref="Pedido.ValorFinal"/>, lido
    ///    do banco. O navegador manda produto e quantidade, como já faz hoje -
    ///    mandar preço por aqui seria abrir uma porta para cobrar o que
    ///    quiser.
    /// 2. Só "aprovado" libera. Sem resposta, rede fora, status novo,
    ///    qualquer coisa que não seja aprovação, o pedido continua parado.
    /// </summary>
    public class PagamentosService : IPagamentosService
    {
        /// <summary>Resposta do servidor quando não há credencial configurada.</summary>
        public const string SituacaoNaoConfigurado = "NaoConfigurado";

        /// <summary>Não existe tentativa para este pedido.</summary>
        public const string SituacaoSemTentativa = "SemTentativa";

        /// <summary>
        /// Teto de tentativas por pedido. Evita que uma página travada ou um
        /// script enfileire chamadas ao provedor sem parar.
        /// </summary>
        public const int MaximoTentativas = 5;

        private readonly AppDbContext _db;
        private readonly IPagamentoGateway _gateway;
        private readonly ITenantContext _tenant;
        private readonly ILogger<PagamentosService> _logger;

        public PagamentosService(
            AppDbContext db,
            IPagamentoGateway gateway,
            ITenantContext tenant,
            ILogger<PagamentosService> logger)
        {
            _db = db;
            _gateway = gateway;
            _tenant = tenant;
            _logger = logger;
        }

        public bool CartaoDisponivel => _gateway.Configurado;

        public async Task<ResultadoTentativa> TentarAsync(
            Pedido pedido,
            string? tokenCartao,
            string? metodoProvedor = null,
            CancellationToken ct = default)
        {
            if (!_gateway.Configurado)
                return new ResultadoTentativa(SituacaoNaoConfigurado,
                    "Pagamento por cartão não está configurado no servidor.");

            if (string.IsNullOrWhiteSpace(tokenCartao))
                return new ResultadoTentativa(SituacaoSemTentativa, "Token do cartão ausente.");

            var tentativas = await _db.TentativasPagamento
                .CountAsync(t => t.PedidoId == pedido.Id, ct);
            if (tentativas >= MaximoTentativas)
                return new ResultadoTentativa(SituacaoSemTentativa,
                    $"Este pedido atingiu o limite de {MaximoTentativas} tentativas de pagamento.");

            var tentativa = new PagamentoTentativa
            {
                PedidoId = pedido.Id,
                Provedor = _gateway.Provedor,
                Metodo = PagamentoCartao.Metodo(pedido.Pagamento),
                Valor = pedido.ValorFinal,
                ExpiraEm = DateTime.UtcNow.Add(PrazoExpiracao()),
            };

            _db.TentativasPagamento.Add(tentativa);
            // Grava antes de falar com o provedor: se a rede cair no meio, a
            // tentativa continua registrada e o webhook tem o que encontrar.
            await _db.SaveChangesAsync(ct);

            var resposta = await _gateway.CriarPagamentoAsync(
                new ComandoPagamento(
                    pedido.Id,
                    tentativa.Id,
                    tentativa.Valor,
                    tentativa.Metodo,
                    tokenCartao,
                    metodoProvedor,
                    pedido.SolicitanteNome,
                    pedido.CpfCnpj,
                    await BuscarEmailPagadorAsync(pedido, ct)),
                ct);

            tentativa.AtualizadaEm = DateTime.UtcNow;
            if (resposta.Sucesso)
            {
                tentativa.ExternoId = resposta.ExternoId;
                tentativa.StatusProvedor = resposta.StatusProvedor;
                tentativa.Motivo = resposta.Motivo;
                AplicarStatus(tentativa, resposta.StatusProvedor, resposta.Motivo);
            }
            else
            {
                // A chamada falhou, não o cartão. Dizer "recusado" seria
                // mentir sobre um pagamento que pode ter sido feito; fica
                // pendente, que é a única verdade, e o prazo resolve.
                tentativa.Motivo = resposta.Erro;
                _logger.LogWarning(
                    "Tentativa {TentativaId} do pedido {PedidoId} sem resposta do provedor: {Erro}",
                    tentativa.Id, pedido.Id, resposta.Erro);
            }

            await _db.SaveChangesAsync(ct);
            return new ResultadoTentativa(tentativa.Status, tentativa.Motivo, tentativa.Id);
        }

        public async Task<ResultadoTentativa?> NotificacaoRecebidaAsync(string? idPagamentoExterno, CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(idPagamentoExterno)) return null;

            // A notificação do provedor não traz cabeçalho de loja, então a
            // busca não pode passar pelo filtro de tenant. O id do pagamento é
            // do provedor e é único - ele é que diz de quem é a linha. Sabido
            // isso, o contexto volta ao dono e o resto da operação é tenant
            // normal.
            var tentativa = await _db.TentativasPagamento
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(t => t.ExternoId == idPagamentoExterno, ct);
            if (tentativa == null)
            {
                _logger.LogInformation("Notificação de pagamento desconhecido: {Id}.", idPagamentoExterno);
                return null;
            }

            _tenant.EmpresaId = tentativa.EmpresaId;

            // Nunca se confia no corpo da notificação: o provedor só avisa que
            // algo mudou, e quem diz o que aconteceu é a consulta à API.
            var resposta = await _gateway.ConsultarPagamentoAsync(tentativa.ExternoId!, ct);
            if (resposta?.Sucesso != true)
            {
                _logger.LogWarning("Não foi possível consultar o pagamento {Id} no provedor.", tentativa.ExternoId);
                return null;
            }

            return await AtualizarAsync(tentativa, resposta, ct);
        }

        public async Task<SituacaoPagamento?> ConsultarSituacaoAsync(int pedidoId, CancellationToken ct = default)
        {
            var pedido = await _db.Pedidos.AsNoTracking().FirstOrDefaultAsync(p => p.Id == pedidoId, ct);
            if (pedido == null) return null;

            var tentativas = await _db.TentativasPagamento
                .AsNoTracking()
                .Where(t => t.PedidoId == pedidoId)
                .OrderBy(t => t.Id)
                .ToListAsync(ct);

            var ultima = tentativas.LastOrDefault();
            return new SituacaoPagamento(
                ultima?.Status ?? SituacaoSemTentativa,
                ultima?.Motivo,
                tentativas.Any(t => t.Status == PagamentoTentativa.StatusAprovado),
                tentativas.Count,
                ultima?.ExpiraEm);
        }

        public Task<bool> PagamentoAprovadoAsync(int pedidoId, CancellationToken ct = default)
            => _db.TentativasPagamento.AnyAsync(
                t => t.PedidoId == pedidoId && t.Status == PagamentoTentativa.StatusAprovado, ct);

        /// <summary>
        /// Rede de segurança do webhook: consulta de novo no provedor as
        /// tentativas pendentes que já têm id lá fora. Notificação que não
        /// chegou, assinatura rejeitada ou provedor fora do ar não podem
        /// deixar um pedido pago parado esperando.
        ///
        /// Roda sem cabeçalho de loja, então a busca ignora o filtro de tenant
        /// e cada linha devolve o contexto ao dono antes de qualquer escrita.
        /// Teto de 20 por rodada e só depois de 2 minutos da criação, para não
        /// bater no provedor logo após a cobrança.
        /// </summary>
        public async Task<int> RevalidarPendentesAsync(CancellationToken ct = default)
        {
            var corte = DateTime.UtcNow.AddMinutes(-2);
            var pendentes = await _db.TentativasPagamento
                .IgnoreQueryFilters()
                .Where(t => t.Status == PagamentoTentativa.StatusPendente
                    && t.ExternoId != null
                    && t.CriadaEm <= corte)
                .OrderBy(t => t.Id)
                .Take(20)
                .ToListAsync(ct);

            var atualizadas = 0;
            foreach (var tentativa in pendentes)
            {
                try
                {
                    _tenant.EmpresaId = tentativa.EmpresaId;
                    var resposta = await _gateway.ConsultarPagamentoAsync(tentativa.ExternoId!, ct);
                    if (resposta?.Sucesso != true) continue;

                    var statusAnterior = tentativa.Status;
                    var resultado = await AtualizarAsync(tentativa, resposta, ct);
                    if (resultado != null && resultado.Situacao != statusAnterior) atualizadas++;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Falha ao revalidar a tentativa {TentativaId} no provedor.", tentativa.Id);
                }
            }

            if (atualizadas > 0)
                _logger.LogInformation("{Atualizadas} tentativa(s) de pagamento atualizada(s) por consulta direta.", atualizadas);

            return atualizadas;
        }

        /// <summary>
        /// Cancela os pedidos de cartão que passaram do prazo sem aprovação,
        /// devolvendo o estoque que a criação reservou.
        ///
        /// Antes de cancelar, pergunta de novo ao provedor às tentativas que
        /// têm id lá fora: webhook que não chegou não pode custar um pedido
        /// que na verdade estava pago.
        ///
        /// Roda em escopo de fundo, sem cabeçalho de loja: a leitura dos
        /// candidatos ignora o filtro de tenant e o contexto é apontado para a
        /// empresa de cada pedido antes de mexer em estoque ou status.
        /// </summary>
        public async Task<int> CancelarNaoPagosAsync(CancellationToken ct = default)
        {
            var limite = DateTime.UtcNow.Subtract(PrazoExpiracao());

            var candidatos = await _db.Pedidos
                .IgnoreQueryFilters()
                .Where(p => p.Status == "AguardandoConfirmacao" && p.DataCriacao <= limite)
                .OrderBy(p => p.Id)
                .ToListAsync(ct);

            var cancelados = 0;
            foreach (var pedido in candidatos.Where(p => PagamentoCartao.EhCartao(p.Pagamento)))
            {
                try
                {
                    _tenant.EmpresaId = pedido.EmpresaId;

                    if (await PagamentoAprovadoAsync(pedido.Id, ct)) continue;
                    if (await RevalidarNoProvedorAsync(pedido, ct)) continue;

                    if (await CancelarPedidoAsync(pedido, ct)) cancelados++;
                }
                catch (Exception ex)
                {
                    // Um pedido não pode derrubar a rodada: os outros seguem,
                    // e este volta a ser candidato na próxima verificação.
                    _logger.LogError(ex, "Falha ao cancelar pedido {PedidoId} por pagamento não aprovado.", pedido.Id);
                }
            }

            if (cancelados > 0)
                _logger.LogInformation("{Cancelados} pedido(s) de cartão cancelado(s) por falta de aprovação.", cancelados);

            return cancelados;
        }

        private async Task<bool> RevalidarNoProvedorAsync(Pedido pedido, CancellationToken ct)
        {
            var pendentes = await _db.TentativasPagamento
                .Where(t => t.PedidoId == pedido.Id
                    && t.Status != PagamentoTentativa.StatusAprovado
                    && t.ExternoId != null)
                .OrderByDescending(t => t.Id)
                .ToListAsync(ct);

            foreach (var tentativa in pendentes)
            {
                var resposta = await _gateway.ConsultarPagamentoAsync(tentativa.ExternoId!, ct);
                if (resposta?.Sucesso != true) continue;

                var atualizada = await AtualizarAsync(tentativa, resposta, ct);
                if (atualizada?.Aprovado == true)
                {
                    _logger.LogInformation(
                        "Pedido {PedidoId} estava pago no provedor sem notificação chegar; cancelamento abortado.",
                        pedido.Id);
                    return true;
                }
            }

            return false;
        }

        private async Task<bool> CancelarPedidoAsync(Pedido pedido, CancellationToken ct)
        {
            try
            {
                await using var transacao = await _db.Database.BeginTransactionAsync(ct);

                var itens = await _db.ItensPedido
                    .Where(i => i.PedidoId == pedido.Id)
                    .ToListAsync(ct);

                foreach (var item in itens)
                {
                    var produto = await _db.Produtos.FirstOrDefaultAsync(p => p.Id == item.ProdutoId, ct);
                    if (produto != null)
                        produto.Estoque += item.Quantidade;
                }

                pedido.Observacao = AnotarMotivo(pedido.Observacao,
                    $"Cancelado automaticamente: pagamento por cartão não aprovado em {PrazoExpiracao().TotalHours:0.#}h.");
                pedido.Status = "Cancelado";

                foreach (var tentativa in await _db.TentativasPagamento
                             .Where(t => t.PedidoId == pedido.Id
                                 && t.Status == PagamentoTentativa.StatusPendente
                                 && t.ExternoId == null)
                             .ToListAsync(ct))
                {
                    // Tentativa que nunca chegou ao provedor não há o que
                    // esperar; as que têm id lá fora continuam como estão,
                    // porque ainda podem virar aprovadas.
                    tentativa.Status = PagamentoTentativa.StatusCancelado;
                    tentativa.AtualizadaEm = DateTime.UtcNow;
                }

                await _db.SaveChangesAsync(ct);
                await transacao.CommitAsync(ct);
                return true;
            }
            catch (DbUpdateConcurrencyException)
            {
                // Outra corrente mexeu no mesmo pedido - provavelmente o
                // pagamento aprovou ou alguém cancelou na mão. Desprende e
                // deixa a próxima rodada reavaliar com dado novo.
                _db.Entry(pedido).State = EntityState.Detached;
                _logger.LogInformation("Pedido {PedidoId} mudou durante o cancelamento automático; será reavaliado.", pedido.Id);
                return false;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Falha ao cancelar o pedido {PedidoId}.", pedido.Id);
                return false;
            }
        }

        private async Task<ResultadoTentativa?> AtualizarAsync(PagamentoTentativa tentativa, RespostaGateway resposta, CancellationToken ct)
        {
            var statusAnterior = tentativa.Status;
            AplicarStatus(tentativa, resposta.StatusProvedor, resposta.Motivo);
            tentativa.AtualizadaEm = DateTime.UtcNow;

            if (tentativa.Status == statusAnterior)
                return new ResultadoTentativa(tentativa.Status, tentativa.Motivo, tentativa.Id);

            var pedido = await _db.Pedidos.FirstOrDefaultAsync(p => p.Id == tentativa.PedidoId, ct);
            if (tentativa.Status == PagamentoTentativa.StatusAprovado && pedido?.Status == "Cancelado")
            {
                // Dinheiro tomado num pedido que já foi cancelado: a loja tem
                // de estornar. O registro fica (é prova), a bandeja de
                // decisão sobre estorno é pendência da própria loja.
                _logger.LogError(
                    "Pagamento {PagamentoId} aprovado depois do pedido {PedidoId} ser cancelado. Estorno manual necessário.",
                    tentativa.Id, tentativa.PedidoId);
                tentativa.Motivo = "Aprovado após o cancelamento do pedido — estorno manual necessário.";
            }

            await _db.SaveChangesAsync(ct);
            return new ResultadoTentativa(tentativa.Status, tentativa.Motivo, tentativa.Id);
        }

        private void AplicarStatus(PagamentoTentativa tentativa, string? statusProvedor, string? motivo)
        {
            var novo = PagamentoCartao.ParaNossoStatus(statusProvedor);
            tentativa.StatusProvedor = statusProvedor;
            if (!string.IsNullOrWhiteSpace(motivo)) tentativa.Motivo = motivo;
            if (novo == PagamentoTentativa.StatusAprovado && tentativa.AprovadaEm == null)
                tentativa.AprovadaEm = DateTime.UtcNow;
            tentativa.Status = novo;
        }

        private async Task<string?> BuscarEmailPagadorAsync(Pedido pedido, CancellationToken ct)
        {
            if (!pedido.ClienteId.HasValue) return null;
            var cliente = await _db.Clientes.AsNoTracking()
                .FirstOrDefaultAsync(c => c.Id == pedido.ClienteId.Value, ct);
            return string.IsNullOrWhiteSpace(cliente?.Email) ? null : cliente.Email;
        }

        private static string AnotarMotivo(string? observacao, string anotacao)
        {
            if (string.IsNullOrWhiteSpace(observacao)) return anotacao;
            if (observacao.Contains(anotacao)) return observacao;
            return observacao.TrimEnd() + Environment.NewLine + anotacao;
        }

        /// <summary>
        /// Prazo até o pedido de cartão ser cancelado sozinho. Configurável
        /// por <c>PAGAMENTO_CARTAO_HORAS</c> no ambiente (o mesmo <c>.env</c>
        /// de sempre); padrão de 24 horas.
        /// </summary>
        public static TimeSpan PrazoExpiracao()
        {
            const int padraoHoras = 24;
            var horas = padraoHoras;
            if (int.TryParse(Environment.GetEnvironmentVariable("PAGAMENTO_CARTAO_HORAS"), out var lido) && lido > 0)
                horas = lido;
            return TimeSpan.FromHours(horas);
        }
    }
}
