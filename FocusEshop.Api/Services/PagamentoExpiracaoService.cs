using FocusEshop.Api.Services.Pagamentos;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Cancela sozinho os pedidos de cartão que passaram do prazo sem
    /// aprovação. Mesmo formato do <see cref="CarrinhoAbandonadoService"/>:
    /// um ciclo a cada 5 minutos, com escopo novo a cada rodada, e uma falha
    /// de um pedido não derrubando os outros.
    ///
    /// O trabalho de verdade é em <see cref="IPagamentosService.CancelarNaoPagosAsync"/>;
    /// este arquivo só é o relógio, para que a regra seja testável sem relógio.
    /// </summary>
    public class PagamentoExpiracaoService : BackgroundService
    {
        private readonly IServiceProvider _serviceProvider;
        private readonly ILogger<PagamentoExpiracaoService> _logger;
        private readonly TimeSpan _intervalo = TimeSpan.FromMinutes(5);

        public PagamentoExpiracaoService(IServiceProvider serviceProvider, ILogger<PagamentoExpiracaoService> logger)
        {
            _serviceProvider = serviceProvider;
            _logger = logger;
        }

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            _logger.LogInformation("PagamentoExpiracaoService iniciado. Prazo de cancelamento: {Prazo}h.",
                PagamentosService.PrazoExpiracao().TotalHours);

            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _serviceProvider.CreateScope();
                    var pagamentos = scope.ServiceProvider.GetRequiredService<IPagamentosService>();
                    // Primeiro a rede de segurança: pendente que tem id no
                    // provedor é consultada de novo, para não deixar pedido
                    // pago esperando webhook que não chegou.
                    await pagamentos.RevalidarPendentesAsync(stoppingToken);
                    await pagamentos.CancelarNaoPagosAsync(stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "Erro ao verificar pedidos de cartão sem aprovação.");
                }

                try
                {
                    await Task.Delay(_intervalo, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    break;
                }
            }
        }
    }
}
