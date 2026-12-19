using System.Text.Json;
using FocusEshop.Api.Controllers;
using FocusEshop.Api.Models;
using Microsoft.AspNetCore.Mvc;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Relatórios gerenciais: resultado líquido, aging de recebíveis e retenção.
    /// O que estes testes seguram é a matemática que a tela mostra: faixa de
    /// atraso pelo vencimento da parcela, despesa paga entrando no resultado e
    /// novo/recorrente/reativado pela data da primeira compra.
    /// </summary>
    public class RelatoriosControllerTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly RelatoriosController _controller;

        public RelatoriosControllerTests()
        {
            _controller = new RelatoriosController(_ctx.Db);
        }

        public void Dispose() => _ctx.Dispose();

        /// <summary>Serializa o retorno anônimo do controller como a API faria (camelCase).</summary>
        private static JsonElement Json(object? value)
        {
            var json = JsonSerializer.Serialize(value, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.Clone();
        }

        private Pedido Pedido(int id, int clienteId, DateTime data, decimal valor = 100m) => new()
        {
            Id = id,
            EmpresaId = 1,
            ClienteId = clienteId,
            Status = "Entregue",
            TipoEntrega = "Retirada",
            DataCriacao = DateTime.SpecifyKind(data, DateTimeKind.Utc),
            ValorTotal = valor,
            ValorFinal = valor,
        };

        private Titulo Titulo(int id, int? clienteId, string tipo) => new()
        {
            Id = id,
            EmpresaId = 1,
            Tipo = tipo,
            Descricao = tipo == "Pagar" ? "Energia" : "Venda a prazo",
            ClienteId = clienteId,
            Status = "Aberto",
            ValorTotal = 0,
        };

        private Parcela Parcela(int id, int tituloId, decimal valor, DateTime vencimento,
            string status = "Pendente", DateTime? pagamento = null, decimal? valorPago = null) => new()
        {
            Id = id,
            EmpresaId = 1,
            TituloId = tituloId,
            NumeroParcela = 1,
            Valor = valor,
            DataVencimento = DateTime.SpecifyKind(vencimento, DateTimeKind.Utc),
            Status = status,
            DataPagamento = pagamento == null ? null : DateTime.SpecifyKind(pagamento.Value, DateTimeKind.Utc),
            ValorPago = valorPago,
        };

        // ---------- Aging de recebíveis ----------

        [Fact]
        public async Task Aging_separa_parcelas_em_aberto_por_faixa_de_atraso()
        {
            var refe = new DateTime(2026, 11, 30);
            _ctx.Seed(Fabrica.Cliente(50, "11.222.333/0001-44"));

            var titulo = Titulo(1, 50, "Receber");
            _ctx.Seed(
                titulo,
                Parcela(1, 1, 100m, refe.AddDays(-10)),
                Parcela(2, 1, 200m, refe.AddDays(5)),
                Parcela(3, 1, 300m, refe.AddDays(-45)),
                // Paga: não entra no aging.
                Parcela(4, 1, 999m, refe.AddDays(-20), status: "Pago", pagamento: refe, valorPago: 999m));

            var resultado = await _controller.AgingRecebiveis("2026-11-30");
            var raiz = Json(Assert.IsType<OkObjectResult>(resultado).Value);

            Assert.Equal(600m, raiz.GetProperty("totalAberto").GetDecimal());
            Assert.Equal(400m, raiz.GetProperty("totalVencido").GetDecimal());

            var faixas = raiz.GetProperty("faixas").EnumerateArray()
                .ToDictionary(f => f.GetProperty("faixa").GetString()!, f => f.GetProperty("valor").GetDecimal());
            Assert.Equal(200m, faixas["A vencer"]);
            Assert.Equal(100m, faixas["1-30"]);
            Assert.Equal(300m, faixas["31-60"]);
            Assert.Equal(0m, faixas["61-90"]);
            Assert.Equal(0m, faixas["90+"]);
        }

        // ---------- Retenção ----------

        [Fact]
        public async Task Retencao_classifica_novo_recorrente_reativado_e_taxa()
        {
            _ctx.Seed(
                Fabrica.Cliente(10, "10.000.000/0001-10"),
                Fabrica.Cliente(11, "10.000.000/0001-11"),
                Fabrica.Cliente(12, "10.000.000/0001-12"),
                Fabrica.Cliente(13, "10.000.000/0001-13"));

            _ctx.Seed(
                // A: comprou no período anterior e voltou no atual -> recorrente.
                Pedido(1, 10, new DateTime(2026, 10, 5)),
                Pedido(2, 10, new DateTime(2026, 11, 10)),
                // B: primeira compra no período -> novo.
                Pedido(3, 11, new DateTime(2026, 11, 12)),
                // C: comprou antes do período anterior, sumiu e voltou -> reativado.
                Pedido(4, 12, new DateTime(2026, 9, 1)),
                Pedido(5, 12, new DateTime(2026, 11, 15)),
                // D: só no período anterior -> não retornou.
                Pedido(6, 13, new DateTime(2026, 10, 10)));

            var resultado = await _controller.RetencaoClientes("2026-11-01", "2026-11-30");
            var raiz = Json(Assert.IsType<OkObjectResult>(resultado).Value);

            Assert.Equal(3, raiz.GetProperty("clientesAtivos").GetInt32());
            Assert.Equal(1, raiz.GetProperty("novos").GetInt32());
            Assert.Equal(1, raiz.GetProperty("recorrentes").GetInt32());
            Assert.Equal(1, raiz.GetProperty("reativados").GetInt32());
            // Clientes do período anterior: A e D. Só A voltou -> 50%.
            Assert.Equal(50m, raiz.GetProperty("taxaRetencao").GetDecimal());
        }

        // ---------- Resultado líquido ----------

        [Fact]
        public async Task Resultado_liquido_subtrai_despesa_paga_do_lucro_bruto()
        {
            _ctx.Seed(
                new Produto { Id = 900, EmpresaId = 1, Nome = "Produto", PrecoVarejo = 50m, PrecoCusto = 10m, Estoque = 10m },
                new Pedido
                {
                    Id = 1, EmpresaId = 1, ClienteId = null, Status = "Entregue", TipoEntrega = "Retirada",
                    DataCriacao = new DateTime(2026, 11, 10, 12, 0, 0, DateTimeKind.Utc),
                    ValorTotal = 100m, ValorFinal = 100m,
                    Itens = { new ItemPedido { EmpresaId = 1, ProdutoId = 900, Quantidade = 2, PrecoUnitario = 50m } },
                },
                Titulo(5, null, "Pagar"),
                Parcela(50, 5, 30m, new DateTime(2026, 11, 20), status: "Pago",
                    pagamento: new DateTime(2026, 11, 20), valorPago: 30m));

            var resultado = await _controller.ResultadoLiquido("2026-11-01", "2026-11-30");
            var raiz = Json(Assert.IsType<OkObjectResult>(resultado).Value);

            Assert.Equal(100m, raiz.GetProperty("receitaLiquida").GetDecimal());
            Assert.Equal(20m, raiz.GetProperty("cmv").GetDecimal());
            Assert.Equal(80m, raiz.GetProperty("lucroBruto").GetDecimal());
            Assert.Equal(30m, raiz.GetProperty("despesasPagas").GetDecimal());
            Assert.Equal(50m, raiz.GetProperty("resultadoLiquido").GetDecimal());
        }
    }
}
