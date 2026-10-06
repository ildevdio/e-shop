using System.Security.Claims;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Pagamentos;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

using static FocusEshop.Api.Tests.Leitor;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Pagamento por cartão (ETAPA 10) — do reconhecimento da forma de
    /// pagamento até a trava que impede um pedido não pago de entrar na
    /// separação.
    ///
    /// O que estes testes seguram, em ordem de importância:
    ///
    /// 1. <b>Só aprovação libera.</b> Recusa, rede fora, status que o
    ///    provedor inventou, tentativa nenhuma — tudo isso mantém o pedido
    ///    parado. O caminho feliz é o único que passa.
    /// 2. <b>O valor cobrado vem do banco.</b> O comando enviado ao provedor
    ///    carrega o <c>ValorFinal</c> do pedido, não nada que o cliente tenha
    ///    mandado.
    /// 3. <b>O pedido não pago some sozinho</b>, com o estoque devolvido, e a
    ///    segunda rodada não devolve duas vezes.
    ///
    /// O provedor é um duplo de interface. O que o provedor de verdade
    /// responde ao HTTP está coberto em <see cref="MercadoPagoGatewayTests"/>,
    /// que monta a resposta crua e deixa a tradução por conta da mesma
    /// função pura testada aqui.
    /// </summary>
    public class PagamentosTests : IDisposable
    {
        private const int ProdutoId = 91001;

        private readonly ContextoTeste _ctx = new();
        private readonly GatewayPagamentoFalso _gateway = new();
        private readonly PagamentosService _pagamentos;
        private readonly PagamentosController _controller;
        private readonly PedidosController _pedidos;

        public PagamentosTests()
        {
            _pagamentos = new PagamentosService(
                _ctx.Db, _gateway, _ctx.Tenant, NullLogger<PagamentosService>.Instance);
            _controller = new PagamentosController(
                _ctx.Db, _pagamentos, NullLogger<PagamentosController>.Instance);

            var frete = new FreteService(
                new FakeHttpClientFactory(new FakeCepHandler(CepsConhecidos.MapaPadrao())), _ctx.Db);
            _pedidos = new PedidosController(_ctx.Db, _ctx.Emails, new PrecificacaoService(_ctx.Db, frete), frete);

            _ctx.Seed(Fabrica.Produto(ProdutoId, nome: "Café torrado 1kg", estoque: 10m));
        }

        public void Dispose() => _ctx.Dispose();

        // ------------------------------------------------------------------
        // O vocabulário: o que conta como cartão e o que o provedor quis dizer
        // ------------------------------------------------------------------

        [Theory]
        [InlineData("Cartão de Crédito")]
        [InlineData("Cartão de Débito")]
        [InlineData("Cartao")]
        [InlineData("CARTÃO")]
        public void Formas_que_a_vitrine_e_o_seed_escrevem_contam_como_cartao(string forma)
            => Assert.True(PagamentoCartao.EhCartao(forma));

        [Theory]
        [InlineData("Dinheiro")]
        [InlineData("PIX")]
        [InlineData("Boleto")]
        [InlineData("")]
        [InlineData(null)]
        public void Formas_que_nao_sao_cartao_passam_direto(string? forma)
            => Assert.False(PagamentoCartao.EhCartao(forma));

        [Theory]
        [InlineData("Cartão de Débito", "debito")]
        [InlineData("Cartao", "credito")]
        [InlineData("Cartão de Crédito", "credito")]
        public void Credito_e_debito_se_pela_palavra(string forma, string esperado)
            => Assert.Equal(esperado, PagamentoCartao.Metodo(forma));

        [Theory]
        [InlineData("approved", PagamentoTentativa.StatusAprovado)]
        [InlineData("rejected", PagamentoTentativa.StatusRecusado)]
        [InlineData("cancelled", PagamentoTentativa.StatusCancelado)]
        [InlineData("refunded", PagamentoTentativa.StatusEstornado)]
        [InlineData("charged_back", PagamentoTentativa.StatusEstornado)]
        [InlineData("pending", PagamentoTentativa.StatusPendente)]
        [InlineData("in_process", PagamentoTentativa.StatusPendente)]
        [InlineData("authorized", PagamentoTentativa.StatusPendente)]
        [InlineData("status_que_o_provedor_inventou_amanha", PagamentoTentativa.StatusPendente)]
        public void Status_desconhecido_nunca_vira_aprovado(string provedor, string esperado)
            => Assert.Equal(esperado, PagamentoCartao.ParaNossoStatus(provedor));

        [Theory]
        [InlineData("cc_rejected_insufficient_funds", null, "Saldo insuficiente no cartão.")]
        [InlineData("cc_rejected_expired_card", null, "Cartão vencido.")]
        [InlineData("cc_rejected_bad_filled_security_code", null, "Código de segurança (CVV) inválido.")]
        [InlineData("cc_rejected_algum_dia_novo", null, "cc_rejected_algum_dia_novo")]
        [InlineData(null, "Recusado pelo emissor", "Recusado pelo emissor")]
        [InlineData(null, null, null)]
        public void Recusa_vira_mensagem_que_o_cliente_consegue_ler(string? detalhe, string? mensagem, string? esperado)
            => Assert.Equal(esperado, PagamentoCartao.MotivoLegivel(detalhe, mensagem));

        // ------------------------------------------------------------------
        // A cobrança
        // ------------------------------------------------------------------

        [Fact]
        public async Task Cobranca_aprovada_guarda_o_valor_lido_do_pedido()
        {
            var pedido = await NovoPedidoAsync(valor: 123.45m);

            var resultado = await _pagamentos.TentarAsync(pedido, "token-abc");

            Assert.Equal(PagamentoTentativa.StatusAprovado, resultado.Situacao);
            Assert.True(resultado.Aprovado);

            var tentativa = await _ctx.Db.TentativasPagamento.AsNoTracking().SingleAsync();
            Assert.Equal(123.45m, tentativa.Valor);
            Assert.Equal("credito", tentativa.Metodo);
            Assert.Equal("mercadopago", tentativa.Provedor);
            Assert.NotNull(tentativa.AprovadaEm);

            var cobranca = _gateway.Cobrancas.Single();
            Assert.Equal(123.45m, cobranca.Valor);
            Assert.Equal("token-abc", cobranca.TokenCartao);
            Assert.Equal(pedido.Id, cobranca.PedidoId);
        }

        [Fact]
        public async Task Sem_credencial_nada_e_cobrado_e_nenhuma_tentativa_nasce()
        {
            _gateway.Configuravel = false;
            var pedido = await NovoPedidoAsync();

            var resultado = await _pagamentos.TentarAsync(pedido, "token-abc");

            Assert.Equal(PagamentosService.SituacaoNaoConfigurado, resultado.Situacao);
            Assert.Empty(_gateway.Cobrancas);
            Assert.Empty(await _ctx.Db.TentativasPagamento.ToListAsync());
        }

        [Fact]
        public async Task Falha_de_rede_fica_pendente_e_nao_vira_recusa()
        {
            _gateway.SemResposta = true;
            var pedido = await NovoPedidoAsync();

            var resultado = await _pagamentos.TentarAsync(pedido, "token-abc");

            // Dizer "recusado" aqui seria mentir sobre um pagamento que pode
            // ter sido feito: a chamada falhou, não o cartão.
            Assert.Equal(PagamentoTentativa.StatusPendente, resultado.Situacao);
            Assert.False(resultado.Aprovado);
            Assert.NotNull(resultado.Motivo);

            var tentativa = await _ctx.Db.TentativasPagamento.AsNoTracking().SingleAsync();
            Assert.Equal(PagamentoTentativa.StatusPendente, tentativa.Status);
            Assert.Null(tentativa.ExternoId);
        }

        [Fact]
        public async Task Recusa_do_provedor_vira_recusa_com_o_motivo()
        {
            _gateway.StatusRetornado = "rejected";
            _gateway.MotivoRetornado = "Saldo insuficiente no cartão.";
            var pedido = await NovoPedidoAsync();

            var resultado = await _pagamentos.TentarAsync(pedido, "token-abc");

            Assert.Equal(PagamentoTentativa.StatusRecusado, resultado.Situacao);
            Assert.Equal("Saldo insuficiente no cartão.", resultado.Motivo);
            Assert.False(resultado.Aprovado);
        }

        [Fact]
        public async Task Limite_de_tentativas_para_um_mesmo_pedido()
        {
            _gateway.SemResposta = true;
            var pedido = await NovoPedidoAsync();

            for (var i = 0; i < PagamentosService.MaximoTentativas; i++)
                await _pagamentos.TentarAsync(pedido, "token");

            var excedida = await _pagamentos.TentarAsync(pedido, "token");

            Assert.Equal(PagamentosService.SituacaoSemTentativa, excedida.Situacao);
            Assert.Equal(PagamentosService.MaximoTentativas, await _ctx.Db.TentativasPagamento.CountAsync());
            Assert.Equal(PagamentosService.MaximoTentativas, _gateway.Cobrancas.Count);
        }

        [Fact]
        public async Task Consulta_de_situacao_diz_o_que_a_tela_precisa_saber()
        {
            var pedido = await NovoPedidoAsync();

            var antes = await _pagamentos.ConsultarSituacaoAsync(pedido.Id);
            Assert.NotNull(antes);
            Assert.Equal(PagamentosService.SituacaoSemTentativa, antes!.Situacao);
            Assert.False(antes.Pago);
            Assert.Equal(0, antes.Tentativas);

            await _pagamentos.TentarAsync(pedido, "token");

            var depois = await _pagamentos.ConsultarSituacaoAsync(pedido.Id);
            Assert.Equal(PagamentoTentativa.StatusAprovado, depois!.Situacao);
            Assert.True(depois.Pago);
            Assert.Equal(1, depois.Tentativas);

            Assert.Null(await _pagamentos.ConsultarSituacaoAsync(999999));
        }

        // ------------------------------------------------------------------
        // A trava: pedido de cartão não aprovado não anda
        // ------------------------------------------------------------------

        [Fact]
        public async Task ConfirmarPedido_bloqueia_cartao_sem_aprovacao()
        {
            var pedido = await NovoPedidoAsync();
            await TentativaAsync(pedido.Id, PagamentoTentativa.StatusRecusado);

            var resultado = await _pedidos.ConfirmarPedido(pedido.Id);

            var corpo = Assert.IsAssignableFrom<ObjectResult>(resultado);
            Assert.Equal(StatusCodes.Status409Conflict, corpo.StatusCode);
            Assert.Equal("aguardandoPagamento", Situacao(resultado));

            // Nada foi gravado: o pedido continua esperando.
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("AguardandoConfirmacao", estado.Status);
        }

        [Fact]
        public async Task ConfirmarPedido_passa_assim_que_o_cartao_aprova()
        {
            var pedido = await NovoPedidoAsync();
            await _pagamentos.TentarAsync(pedido, "token");

            var resultado = await _pedidos.ConfirmarPedido(pedido.Id);

            Assert.IsType<NoContentResult>(resultado);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("Pendente", estado.Status);
        }

        [Fact]
        public async Task ConfirmarPedido_continua_passando_para_quem_nao_paga_com_cartao()
        {
            var pedido = await NovoPedidoAsync(pagamento: "Dinheiro");

            var resultado = await _pedidos.ConfirmarPedido(pedido.Id);

            Assert.IsType<NoContentResult>(resultado);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("Pendente", estado.Status);
        }

        [Fact]
        public async Task LiberarFinanceiro_tambem_bloqueia_cartao_sem_aprovacao()
        {
            var pedido = await NovoPedidoAsync(pagamento: "Cartão de Crédito", status: "BloqueadoFinanceiro");

            var resultado = await _pedidos.LiberarPedidoFinanceiro(pedido.Id);

            var corpo = Assert.IsAssignableFrom<ObjectResult>(resultado);
            Assert.Equal(StatusCodes.Status409Conflict, corpo.StatusCode);

            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("BloqueadoFinanceiro", estado.Status);
            Assert.False(estado.LiberadoFinanceiro);
        }

        [Fact]
        public async Task LiberarFinanceiro_continua_liberando_credito_sem_cartao()
        {
            var pedido = await NovoPedidoAsync(pagamento: "Boleto", status: "BloqueadoFinanceiro");

            var resultado = await _pedidos.LiberarPedidoFinanceiro(pedido.Id);

            Assert.IsType<OkObjectResult>(resultado);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("Pendente", estado.Status);
            Assert.True(estado.LiberadoFinanceiro);
        }

        // ------------------------------------------------------------------
        // Notificação e consulta de segurança
        // ------------------------------------------------------------------

        [Fact]
        public async Task Notificacao_de_pagamento_desconhecido_nao_mexe_em_nada()
        {
            await NovoPedidoAsync();

            var resultado = await _pagamentos.NotificacaoRecebidaAsync("mp-que-nao-existe");

            Assert.Null(resultado);
            Assert.Empty(_gateway.Consultas);
            Assert.Empty(await _ctx.Db.TentativasPagamento.ToListAsync());
        }

        [Fact]
        public async Task Notificacao_reconsulta_no_provedor_antes_de_mudar_status()
        {
            var pedido = await NovoPedidoAsync();
            await TentativaAsync(pedido.Id, PagamentoTentativa.StatusPendente, externoId: "mp-7");
            _gateway.Registrar("mp-7", "approved");

            var resultado = await _pagamentos.NotificacaoRecebidaAsync("mp-7");

            // O corpo da notificação nunca é a verdade: quem decide é a consulta.
            Assert.Equal(PagamentoTentativa.StatusAprovado, resultado!.Situacao);
            Assert.Equal(new[] { "mp-7" }, _gateway.Consultas);

            var tentativa = await _ctx.Db.TentativasPagamento.AsNoTracking().SingleAsync();
            Assert.Equal(PagamentoTentativa.StatusAprovado, tentativa.Status);
            Assert.NotNull(tentativa.AprovadaEm);
        }

        [Fact]
        public async Task Consulta_de_seguranca_aprova_pagamento_que_ficou_orfao()
        {
            var pedido = await NovoPedidoAsync();
            // Criada há dez minutos: já passou do corte de dois minutos da
            // revalidação, e o webhook nunca chegou.
            await TentativaAsync(pedido.Id, PagamentoTentativa.StatusPendente,
                externoId: "mp-8", criadaEm: DateTime.UtcNow.AddMinutes(-10));
            _gateway.Registrar("mp-8", "approved");

            var atualizadas = await _pagamentos.RevalidarPendentesAsync();

            Assert.Equal(1, atualizadas);
            Assert.True(await _pagamentos.PagamentoAprovadoAsync(pedido.Id));
        }

        [Fact]
        public async Task Consulta_de_seguranca_ignora_tentativa_criada_agora()
        {
            var pedido = await NovoPedidoAsync();
            await TentativaAsync(pedido.Id, PagamentoTentativa.StatusPendente, externoId: "mp-9");
            _gateway.Registrar("mp-9", "approved");

            var atualizadas = await _pagamentos.RevalidarPendentesAsync();

            // Recém-criada: ainda pode ser o provedor processando, não é
            // órfã. Bater no provedor toda vez seria ruído.
            Assert.Equal(0, atualizadas);
            Assert.Empty(_gateway.Consultas);
        }

        // ------------------------------------------------------------------
        // O cancelamento automático
        // ------------------------------------------------------------------

        [Fact]
        public async Task Pedido_de_cartao_antigo_e_cancelado_e_o_estoque_volta()
        {
            await SimularEstoqueBaixadoAsync(8m);
            var pedido = await NovoPedidoAsync(criadoEm: DateTime.UtcNow.AddHours(-25));

            var cancelados = await _pagamentos.CancelarNaoPagosAsync();

            Assert.Equal(1, cancelados);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("Cancelado", estado.Status);
            Assert.Contains("Cancelado automaticamente", estado.Observacao);

            var produto = await _ctx.Db.Produtos.AsNoTracking().SingleAsync(p => p.Id == ProdutoId);
            Assert.Equal(10m, produto.Estoque);
        }

        [Fact]
        public async Task Segunda_rodada_nao_cancela_nem_devolve_estoque_de_novo()
        {
            await SimularEstoqueBaixadoAsync(8m);
            var pedido = await NovoPedidoAsync(criadoEm: DateTime.UtcNow.AddHours(-25));

            Assert.Equal(1, await _pagamentos.CancelarNaoPagosAsync());
            var segunda = await _pagamentos.CancelarNaoPagosAsync();

            Assert.Equal(0, segunda);
            var produto = await _ctx.Db.Produtos.AsNoTracking().SingleAsync(p => p.Id == ProdutoId);
            Assert.Equal(10m, produto.Estoque);

            // A anotação de motivo aparece uma vez só.
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            var ocorrencias = estado.Observacao!.Split("Cancelado automaticamente").Length - 1;
            Assert.Equal(1, ocorrencias);
        }

        [Fact]
        public async Task Pedido_pago_nao_e_cancelado_mesmo_antigo()
        {
            await SimularEstoqueBaixadoAsync(8m);
            var pedido = await NovoPedidoAsync(criadoEm: DateTime.UtcNow.AddHours(-25));
            await _pagamentos.TentarAsync(pedido, "token");

            var cancelados = await _pagamentos.CancelarNaoPagosAsync();

            Assert.Equal(0, cancelados);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("AguardandoConfirmacao", estado.Status);
            var produto = await _ctx.Db.Produtos.AsNoTracking().SingleAsync(p => p.Id == ProdutoId);
            Assert.Equal(8m, produto.Estoque);
        }

        [Fact]
        public async Task Pedido_que_pagou_no_provedor_sem_notificacao_nao_e_cancelado()
        {
            await SimularEstoqueBaixadoAsync(8m);
            var pedido = await NovoPedidoAsync(criadoEm: DateTime.UtcNow.AddHours(-25));
            await TentativaAsync(pedido.Id, PagamentoTentativa.StatusPendente, externoId: "mp-77");
            _gateway.Registrar("mp-77", "approved");

            var cancelados = await _pagamentos.CancelarNaoPagosAsync();

            Assert.Equal(0, cancelados);
            Assert.True(await _pagamentos.PagamentoAprovadoAsync(pedido.Id));
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("AguardandoConfirmacao", estado.Status);
        }

        [Fact]
        public async Task Pedido_antigo_que_nao_e_cartao_continua_igual()
        {
            await SimularEstoqueBaixadoAsync(8m);
            var pedido = await NovoPedidoAsync(pagamento: "Dinheiro", criadoEm: DateTime.UtcNow.AddHours(-25));

            var cancelados = await _pagamentos.CancelarNaoPagosAsync();

            Assert.Equal(0, cancelados);
            var estado = await _ctx.Db.Pedidos.AsNoTracking().SingleAsync(p => p.Id == pedido.Id);
            Assert.Equal("AguardandoConfirmacao", estado.Status);
            var produto = await _ctx.Db.Produtos.AsNoTracking().SingleAsync(p => p.Id == ProdutoId);
            Assert.Equal(8m, produto.Estoque);
        }

        // ------------------------------------------------------------------
        // A rota pública
        // ------------------------------------------------------------------

        [Fact]
        public async Task Tentar_pagamento_sem_token_e_recusado_antes_de_qualquer_chamada()
        {
            var pedido = await NovoPedidoAsync();

            var resultado = await _controller.TentarPagamento(
                pedido.Id, new TentarPagamentoDto { TokenCartao = "  " }, default);

            Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Empty(_gateway.Cobrancas);
            Assert.Empty(await _ctx.Db.TentativasPagamento.ToListAsync());
        }

        [Fact]
        public async Task Tentar_pagamento_em_pedido_que_nao_e_cartao_responde_404()
        {
            var pedido = await NovoPedidoAsync(pagamento: "PIX");

            var resultado = await _controller.TentarPagamento(
                pedido.Id, new TentarPagamentoDto { TokenCartao = "token" }, default);

            Assert.IsType<NotFoundObjectResult>(resultado);
            Assert.Empty(_gateway.Cobrancas);
        }

        [Fact]
        public async Task Tentar_pagamento_com_servidor_sem_credencial_e_503()
        {
            _gateway.Configuravel = false;
            var pedido = await NovoPedidoAsync();
            var semCredencial = new PagamentosController(
                _ctx.Db,
                new PagamentosService(_ctx.Db, _gateway, _ctx.Tenant, NullLogger<PagamentosService>.Instance),
                NullLogger<PagamentosController>.Instance);

            var resultado = await semCredencial.TentarPagamento(
                pedido.Id, new TentarPagamentoDto { TokenCartao = "token" }, default);

            var corpo = Assert.IsAssignableFrom<ObjectResult>(resultado);
            Assert.Equal(StatusCodes.Status503ServiceUnavailable, corpo.StatusCode);
            Assert.Equal(PagamentosService.SituacaoNaoConfigurado, Situacao(resultado));
        }

        [Fact]
        public async Task Consultar_situacao_de_pedido_inexistente_e_404()
        {
            var resultado = await _controller.SituacaoPedido(999999, default);
            Assert.IsType<NotFoundObjectResult>(resultado);
        }

        // ------------------------------------------------------------------
        // Assinatura da notificação
        // ------------------------------------------------------------------

        /// <summary>
        /// Manifesto do provedor conforme a documentação de assinatura:
        /// <c>id:[data.id];request-id:[x-request-id];ts:[ts];</c> assinado com
        /// HMAC-SHA256. O valor esperado foi calculado fora do teste — se o
        /// formato do manifesto mudar dos dois lados ao mesmo tempo, isto
        /// aqui continua acusando.
        /// </summary>
        private const string AssinaturaEsperada = "8083c8e33e2a7d0002e84204927aa953526ee7509c0ecfb91d8489ef4ab7bf76";
        private const string SegredoWebhook = "webhook-secredo-teste";

        [Fact]
        public async Task Notificacao_e_aceita_quando_nao_ha_segredo_configurado()
        {
            DefinirSegredo(null);
            try
            {
                var resultado = await _controller.Webhook(
                    null, "ts=1700000000,v1=assinatura_errada", "req-1", "mp-77", default);

                Assert.IsType<OkObjectResult>(resultado);
            }
            finally
            {
                DefinirSegredo(null);
            }
        }

        [Fact]
        public async Task Notificacao_com_assinatura_errada_e_recusada_quando_ha_segredo()
        {
            DefinirSegredo(SegredoWebhook);
            try
            {
                var resultado = await _controller.Webhook(
                    null, "ts=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000",
                    "req-1", "mp-77", default);

                Assert.IsType<UnauthorizedObjectResult>(resultado);
            }
            finally
            {
                DefinirSegredo(null);
            }
        }

        [Fact]
        public async Task Notificacao_com_assinatura_correta_e_aceita_e_chega_no_provedor()
        {
            DefinirSegredo(SegredoWebhook);
            try
            {
                var pedido = await NovoPedidoAsync();
                await TentativaAsync(pedido.Id, PagamentoTentativa.StatusPendente, externoId: "mp-77");
                _gateway.Registrar("mp-77", "approved");

                var assinatura = $"ts=1700000000,v1={AssinaturaEsperada}";
                var resultado = await _controller.Webhook(
                    null, assinatura, "req-1", "mp-77", default);

                Assert.IsType<OkObjectResult>(resultado);
                Assert.True(await _pagamentos.PagamentoAprovadoAsync(pedido.Id));
            }
            finally
            {
                DefinirSegredo(null);
            }
        }

        private static void DefinirSegredo(string? segredo)
            => Environment.SetEnvironmentVariable("MP_WEBHOOK_SECRET", segredo);

        // ------------------------------------------------------------------
        // Apoio
        // ------------------------------------------------------------------

        private async Task<Pedido> NovoPedidoAsync(
            string pagamento = "Cartão de Crédito",
            string status = "AguardandoConfirmacao",
            DateTime? criadoEm = null,
            decimal valor = 100m)
        {
            var pedido = new Pedido
            {
                EmpresaId = 1,
                Status = status,
                Pagamento = pagamento,
                ValorFinal = valor,
                DataCriacao = criadoEm ?? DateTime.UtcNow,
                Itens =
                {
                    new ItemPedido
                    {
                        ProdutoId = ProdutoId,
                        Quantidade = 2,
                        PrecoUnitario = valor / 2,
                        PesoUnitario = 1m,
                        Status = "Pendente",
                        CodigoBarras = "7891234567895",
                    }
                },
            };

            _ctx.Db.Pedidos.Add(pedido);
            await _ctx.Db.SaveChangesAsync();
            var id = pedido.Id;
            _ctx.Db.ChangeTracker.Clear();
            return await _ctx.Db.Pedidos.AsNoTracking().FirstAsync(p => p.Id == id);
        }

        private async Task<PagamentoTentativa> TentativaAsync(
            int pedidoId,
            string status,
            string? externoId = null,
            DateTime? criadaEm = null)
        {
            var tentativa = new PagamentoTentativa
            {
                PedidoId = pedidoId,
                Status = status,
                ExternoId = externoId,
                CriadaEm = criadaEm ?? DateTime.UtcNow,
                Valor = 100m,
            };
            _ctx.Db.TentativasPagamento.Add(tentativa);
            await _ctx.Db.SaveChangesAsync();
            var id = tentativa.Id;
            _ctx.Db.ChangeTracker.Clear();
            return await _ctx.Db.TentativasPagamento.AsNoTracking().FirstAsync(t => t.Id == id);
        }

        /// <summary>
        /// Estoque como fica depois que a criação do pedido reservou: o
        /// cancelamento é o que tem de devolver.
        /// </summary>
        private async Task SimularEstoqueBaixadoAsync(decimal estoque)
        {
            var produto = await _ctx.Db.Produtos.SingleAsync(p => p.Id == ProdutoId);
            produto.Estoque = estoque;
            await _ctx.Db.SaveChangesAsync();
            _ctx.Db.ChangeTracker.Clear();
        }
    }
}
