using FocusEshop.Api.DTOs;
using FocusEshop.Api.Services.Financeiro;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Regras de títulos a pagar/receber. O que estes testes seguram é o que o
    /// servidor não pode aceitar cegamente do cliente: soma de parcelas que não
    /// fecha com o total, número de parcela repetido, cliente de outra empresa
    /// e datas sem UTC (o Npgsql recusa gravar em timestamptz).
    ///
    /// O provedor em memória não impõe índices únicos nem tipos de data, então
    /// cada caso aqui é uma regra do serviço, não do banco.
    /// </summary>
    public class TitulosServiceTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();

        public void Dispose() => _ctx.Dispose();

        private TitulosService Servico() => new(_ctx.Db, _ctx.Tenant);

        private static CriarTituloDto Titulo(decimal total = 100m, DateTime? vencimento = null, params CriarParcelaDto[] parcelas) => new()
        {
            Tipo = "Receber",
            Descricao = "Venda de balcão",
            ValorTotal = total,
            DataEmissao = new DateTime(2026, 12, 18, 9, 0, 0, DateTimeKind.Unspecified),
            DataVencimento = vencimento,
            Parcelas = parcelas.ToList(),
        };

        private static CriarParcelaDto Parcela(int numero, decimal valor, DateTime? vencimento = null) => new()
        {
            NumeroParcela = numero,
            Valor = valor,
            DataVencimento = vencimento ?? new DateTime(2027, 1, 10),
        };

        [Fact]
        public async Task Cria_titulo_com_parcelas_e_grava_datas_em_utc()
        {
            _ctx.Seed(Fabrica.Cliente(10, "11.222.333/0001-44"));

            var titulo = await Servico().CriarAsync(Titulo(100m, parcelas: new[]
            {
                Parcela(1, 60m, new DateTime(2027, 1, 10)),
                Parcela(2, 40m, new DateTime(2027, 2, 10)),
            }));

            Assert.Equal(100m, titulo.ValorTotal);
            Assert.Equal("Aberto", titulo.Status);
            Assert.Equal(2, titulo.Parcelas.Count);
            // O PostgreSQL grava em timestamptz e recusa Kind Unspecified.
            Assert.All(titulo.Parcelas, p => Assert.Equal(DateTimeKind.Utc, p.DataVencimento.Kind));
        }

        [Fact]
        public async Task Recusa_soma_de_parcelas_diferente_do_total()
        {
            var ex = await Assert.ThrowsAsync<ArgumentException>(() =>
                Servico().CriarAsync(Titulo(100m, parcelas: new[] { Parcela(1, 60m) })));
            Assert.Contains("soma das parcelas", ex.Message);
        }

        [Fact]
        public async Task Recusa_numero_de_parcela_repetido()
        {
            var ex = await Assert.ThrowsAsync<ArgumentException>(() =>
                Servico().CriarAsync(Titulo(100m, parcelas: new[] { Parcela(1, 50m), Parcela(1, 50m) })));
            Assert.Contains("repetidos", ex.Message);
        }

        [Fact]
        public async Task Recusa_cliente_de_outra_empresa()
        {
            // O filtro global de tenant esconde o cliente da empresa 2: para o
            // servidor ele simplesmente não existe.
            _ctx.Seed(Fabrica.Cliente(10, "22.333.444/0001-55", empresaId: 2));
            var dto = Titulo(100m);
            dto.ClienteId = 10;

            var ex = await Assert.ThrowsAsync<ArgumentException>(() => Servico().CriarAsync(dto));
            Assert.Contains("Cliente", ex.Message);
        }

        [Fact]
        public async Task Baixa_de_parcelas_calcula_valor_pago_e_quita_o_titulo()
        {
            _ctx.Seed(Fabrica.Cliente(10, "11.222.333/0001-44"));
            var svc = Servico();
            var titulo = await svc.CriarAsync(Titulo(100m, parcelas: new[] { Parcela(1, 50m), Parcela(2, 50m) }));

            await svc.BaixarParcelaAsync(titulo.Parcelas.First().Id, new BaixarParcelaDto { ValorPago = 50m });
            var parcial = await svc.ObterPorIdAsync(titulo.Id);
            Assert.Equal("Parcial", parcial!.Status);
            Assert.Equal(50m, parcial.ValorPago);

            await svc.BaixarParcelaAsync(titulo.Parcelas.Last().Id, new BaixarParcelaDto { ValorPago = 50m });
            var quitado = await svc.ObterPorIdAsync(titulo.Id);
            Assert.Equal("Quitado", quitado!.Status);
            Assert.Equal(100m, quitado.ValorPago);

            // Não se baixa duas vezes a mesma parcela.
            await Assert.ThrowsAsync<InvalidOperationException>(() =>
                svc.BaixarParcelaAsync(titulo.Parcelas.First().Id, new BaixarParcelaDto { ValorPago = 50m }));
        }

        [Fact]
        public async Task Estorno_devolve_parcela_e_recalcula_o_titulo()
        {
            _ctx.Seed(Fabrica.Cliente(10, "11.222.333/0001-44"));
            var svc = Servico();
            var titulo = await svc.CriarAsync(Titulo(100m, parcelas: new[] { Parcela(1, 100m) }));

            var parcelaId = titulo.Parcelas.First().Id;
            await svc.BaixarParcelaAsync(parcelaId, new BaixarParcelaDto { ValorPago = 100m });
            Assert.Equal("Quitado", (await svc.ObterPorIdAsync(titulo.Id))!.Status);

            await svc.EstornarParcelaAsync(parcelaId);
            var depois = await svc.ObterPorIdAsync(titulo.Id);
            Assert.Equal("Aberto", depois!.Status);
            Assert.Equal(0m, depois.ValorPago);
            Assert.Null(depois.Parcelas.First().DataPagamento);
        }

        [Fact]
        public async Task Cancelar_encerra_tambem_parcelas_atrasadas()
        {
            _ctx.Seed(Fabrica.Cliente(10, "11.222.333/0001-44"));
            var svc = Servico();
            var titulo = await svc.CriarAsync(Titulo(100m, parcelas: new[] { Parcela(1, 100m, new DateTime(2020, 1, 1)) }));

            var parcela = titulo.Parcelas.First();
            parcela.Status = "Atrasado";
            await _ctx.Db.SaveChangesAsync();

            await svc.CancelarAsync(titulo.Id);
            var depois = await svc.ObterPorIdAsync(titulo.Id);
            Assert.Equal("Cancelado", depois!.Status);
            Assert.All(depois.Parcelas, p => Assert.Equal("Cancelado", p.Status));
        }

        [Fact]
        public async Task Atualizar_vencidos_nao_sobrescreve_titulo_parcial()
        {
            _ctx.Seed(Fabrica.Cliente(10, "11.222.333/0001-44"));
            var svc = Servico();
            var titulo = await svc.CriarAsync(Titulo(100m, new DateTime(2020, 1, 1), Parcela(1, 50m), Parcela(2, 50m)));

            await svc.BaixarParcelaAsync(titulo.Parcelas.First().Id, new BaixarParcelaDto { ValorPago = 50m });
            await svc.AtualizarVencidosAsync();

            var depois = await svc.ObterPorIdAsync(titulo.Id);
            // "Vencido" apagaria a informação de que metade já foi paga.
            Assert.Equal("Parcial", depois!.Status);
        }

        [Fact]
        public async Task Atualizar_vencidos_marca_titulo_aberto()
        {
            var svc = Servico();
            var titulo = await svc.CriarAsync(Titulo(100m, new DateTime(2020, 1, 1)));

            await svc.AtualizarVencidosAsync();

            Assert.Equal("Vencido", (await svc.ObterPorIdAsync(titulo.Id))!.Status);
        }
    }
}
