using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class RelatoriosController : ControllerBase
    {
        private readonly AppDbContext _context;

        public RelatoriosController(AppDbContext context)
        {
            _context = context;
        }

        /// <summary>
        /// Datas vindas da query string chegam como <c>DateTimeKind.Unspecified</c>,
        /// que o Npgsql recusa gravar/comparar em <c>timestamp with time zone</c>.
        /// Força UTC antes de usar na consulta.
        /// </summary>
        private static DateTime ToUtc(DateTime value) =>
            DateTime.SpecifyKind(value, DateTimeKind.Utc);

        [HttpGet("vendas-periodo")]
        public async Task<IActionResult> VendasPeriodo(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] string? agrupamento = "diario")
        {
            var query = _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(p => p.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(p => p.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var pedidos = await query
                .Select(p => new { p.DataCriacao, p.ValorTotal, p.ValorFinal, p.Id })
                .ToListAsync();

            // Faturamento é ValorFinal, não ValorTotal. ValorTotal é a soma de itens e
            // embalagem; o frete vive em ValorFrete/Acrescimo e os descontos em
            // Desconto. Somar ValorTotal como se fosse receita subdeclara todo
            // relatório por exatamente o valor do frete.
            IEnumerable<dynamic> resultado;

            if (agrupamento == "semanal")
            {
                resultado = pedidos
                    .GroupBy(p => System.Globalization.CultureInfo.CurrentCulture.Calendar.GetWeekOfYear(
                        p.DataCriacao, System.Globalization.CalendarWeekRule.FirstDay, DayOfWeek.Monday))
                    .Select(g => new
                    {
                        Periodo = $"Semana {g.Key}",
                        TotalPedidos = g.Count(),
                        ValorTotal = g.Sum(p => p.ValorFinal),
                        ValorFinal = g.Sum(p => p.ValorFinal),
                        TicketMedio = g.Average(p => p.ValorFinal)
                    });
            }
            else if (agrupamento == "mensal")
            {
                resultado = pedidos
                    .GroupBy(p => new { p.DataCriacao.Year, p.DataCriacao.Month })
                    .Select(g => new
                    {
                        Periodo = $"{g.Key.Month:D2}/{g.Key.Year}",
                        TotalPedidos = g.Count(),
                        ValorTotal = g.Sum(p => p.ValorFinal),
                        ValorFinal = g.Sum(p => p.ValorFinal),
                        TicketMedio = g.Average(p => p.ValorFinal)
                    });
            }
            else
            {
                resultado = pedidos
                    .GroupBy(p => p.DataCriacao.Date)
                    .Select(g => new
                    {
                        Periodo = g.Key.ToString("dd/MM/yyyy"),
                        TotalPedidos = g.Count(),
                        ValorTotal = g.Sum(p => p.ValorFinal),
                        ValorFinal = g.Sum(p => p.ValorFinal),
                        TicketMedio = g.Average(p => p.ValorFinal)
                    });
            }

            return Ok(new
            {
                agrupamento,
                totalPedidos = pedidos.Count,
                valorTotalGeral = pedidos.Sum(p => p.ValorFinal),
                ticketMedioGeral = pedidos.Any() ? pedidos.Average(p => p.ValorFinal) : 0,
                dados = resultado
            });
        }

        /// <summary>
        /// DRE simplificado do período: receita, descontos, frete, CMV
        /// (custo dos produtos vendidos) e lucro bruto.
        /// </summary>
        [HttpGet("dre")]
        public async Task<IActionResult> Dre(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim)
        {
            return Ok(await CalcularDreAsync(dataInicio, dataFim));
        }

        private sealed record DreCalculado(
            int TotalPedidos,
            decimal ReceitaBruta,
            decimal Descontos,
            decimal Acrescimos,
            decimal Frete,
            decimal ReceitaLiquida,
            decimal Cmv,
            decimal LucroBruto)
        {
            public decimal MargemPercentual => ReceitaLiquida > 0
                ? Math.Round(LucroBruto / ReceitaLiquida * 100, 1)
                : 0;
        }

        private async Task<DreCalculado> CalcularDreAsync(string? dataInicio, string? dataFim)
        {
            var query = _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(p => p.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(p => p.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var pedidos = await query
                .Select(p => new { p.ValorTotal, p.ValorFinal, p.Desconto, p.DescontoCupom, p.Acrescimo, p.ValorFrete })
                .ToListAsync();

            var itensQuery = _context.ItensPedido
                .Where(i => i.Pedido!.Status != "Cancelado" && i.Pedido!.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di2))
                itensQuery = itensQuery.Where(i => i.Pedido!.DataCriacao >= ToUtc(di2));
            if (DateTime.TryParse(dataFim, out var df2))
                itensQuery = itensQuery.Where(i => i.Pedido!.DataCriacao <= ToUtc(df2).AddDays(1).AddTicks(-1));

            var itens = await itensQuery
                .Select(i => new { i.ProdutoId, i.Quantidade })
                .ToListAsync();

            var custos = await _context.Produtos
                .Select(p => new { p.Id, p.PrecoCusto })
                .ToDictionaryAsync(p => p.Id, p => p.PrecoCusto);

            var receitaBruta = pedidos.Sum(p => p.ValorTotal);
            var descontos = pedidos.Sum(p => p.Desconto) + pedidos.Sum(p => p.DescontoCupom);
            var acrescimos = pedidos.Sum(p => p.Acrescimo);
            var frete = pedidos.Sum(p => p.ValorFrete);
            var receitaLiquida = pedidos.Sum(p => p.ValorFinal);
            var cmv = itens.Sum(i => i.Quantidade * custos.GetValueOrDefault(i.ProdutoId));
            var lucroBruto = receitaLiquida - cmv;

            return new DreCalculado(
                pedidos.Count, receitaBruta, descontos, acrescimos, frete, receitaLiquida, cmv, lucroBruto);
        }

        [HttpGet("top-produtos")]
        public async Task<IActionResult> TopProdutos(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] int limite = 20)
        {
            var query = _context.ItensPedido
                .Where(i => i.Pedido!.Status != "Cancelado" && i.Pedido!.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(i => i.Pedido!.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(i => i.Pedido!.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            // O percentual é sobre o total vendido no período, não sobre o
            // Top-N: somar depois do Take() faria cada produto parecer
            // maior do que é e a soma dos % passar de 100.
            var valorTotalGeral = await query.SumAsync(i => i.PrecoUnitario * i.Quantidade);

            var resultado = await query
                .GroupBy(i => new { i.ProdutoId, i.Produto!.Nome })
                .Select(g => new
                {
                    ProdutoId = g.Key.ProdutoId,
                    ProdutoNome = g.Key.Nome,
                    QuantidadeVendida = g.Sum(i => i.Quantidade),
                    ValorTotal = g.Sum(i => i.PrecoUnitario * i.Quantidade),
                    NumPedidos = g.Select(i => i.PedidoId).Distinct().Count()
                })
                .OrderByDescending(x => x.ValorTotal)
                .Take(limite)
                .ToListAsync();

            return Ok(new
            {
                totalProdutos = resultado.Count,
                dados = resultado.Select(r => new
                {
                    r.ProdutoId,
                    r.ProdutoNome,
                    r.QuantidadeVendida,
                    r.ValorTotal,
                    r.NumPedidos,
                    Percentual = valorTotalGeral > 0 ? Math.Round(r.ValorTotal / valorTotalGeral * 100, 1) : 0
                })
            });
        }

        [HttpGet("clientes-top")]
        public async Task<IActionResult> ClientesTop(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] int limite = 20)
        {
            var query = _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido" && p.ClienteId != null);

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(p => p.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(p => p.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var resultado = await query
                .GroupBy(p => new { p.ClienteId, p.Cliente!.RazaoSocialNome, p.Cliente.CpfCnpj })
                .Select(g => new
                {
                    ClienteId = g.Key.ClienteId!.Value,
                    ClienteNome = g.Key.RazaoSocialNome,
                    CpfCnpj = g.Key.CpfCnpj,
                    TotalPedidos = g.Count(),
                    // Ordenar e somar por ValorFinal: "top cliente" é quem mais gastou,
                    // e o gasto inclui frete menos descontos.
                    ValorTotal = g.Sum(p => p.ValorFinal),
                    TicketMedio = g.Average(p => p.ValorFinal),
                    UltimoPedido = g.Max(p => p.DataCriacao)
                })
                .OrderByDescending(x => x.ValorTotal)
                .Take(limite)
                .ToListAsync();

            return Ok(new
            {
                totalClientes = resultado.Count,
                dados = resultado
            });
        }

        [HttpGet("desempenho-vendedor")]
        public async Task<IActionResult> DesempenhoVendedor(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim)
        {
            var query = _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido" && p.Cliente != null && p.Cliente.VendedorId != null);

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(p => p.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(p => p.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var resultado = await query
                .GroupBy(p => new { p.Cliente!.Vendedor!.Id, p.Cliente!.Vendedor!.Nome })
                .Select(g => new
                {
                    VendedorId = g.Key.Id,
                    VendedorNome = g.Key.Nome,
                    TotalPedidos = g.Count(),
                    ValorTotal = g.Sum(p => p.ValorFinal),
                    TicketMedio = g.Average(p => p.ValorFinal),
                    NumClientes = g.Select(p => p.ClienteId).Distinct().Count()
                })
                .OrderByDescending(x => x.ValorTotal)
                .ToListAsync();

            return Ok(new
            {
                totalVendedores = resultado.Count,
                dados = resultado
            });
        }

        [HttpGet("estoque-margem")]
        public async Task<IActionResult> EstoqueMargem(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] int limite = 50)
        {
            var query = _context.ItensPedido
                .Where(i => i.Pedido!.Status != "Cancelado" && i.Pedido!.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(i => i.Pedido!.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(i => i.Pedido!.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var vendas = await query
                .GroupBy(i => i.ProdutoId)
                .Select(g => new
                {
                    ProdutoId = g.Key,
                    QuantidadeVendida = g.Sum(i => i.Quantidade),
                    ReceitaTotal = g.Sum(i => i.PrecoUnitario * i.Quantidade)
                })
                .ToDictionaryAsync(x => x.ProdutoId);

            var produtos = await _context.Produtos
                .Where(p => p.Ativo)
                .Select(p => new { p.Id, p.Nome, p.Estoque, p.PrecoVarejo, p.PrecoCusto, CategoriaNome = p.Categoria!.Nome, MarcaNome = p.Marca!.Nome })
                .ToListAsync();

            var resultado = produtos
                .Select(p =>
                {
                    var v = vendas.GetValueOrDefault(p.Id);
                    return new
                    {
                        ProdutoId = p.Id,
                        ProdutoNome = p.Nome,
                        Categoria = p.CategoriaNome,
                        Marca = p.MarcaNome,
                        EstoqueAtual = p.Estoque,
                        QuantidadeVendida = v?.QuantidadeVendida ?? 0,
                        ReceitaTotal = v?.ReceitaTotal ?? 0,
                        PrecoVarejo = p.PrecoVarejo,
                        PrecoCusto = p.PrecoCusto,
                        // Margem unitária sobre o preço de varejo. Sem custo
                        // cadastrado a margem é igual ao preço - a tela marca
                        // esses produtos como "sem custo" para não mentir.
                        MargemValor = p.PrecoVarejo - p.PrecoCusto,
                        MargemPercentual = p.PrecoVarejo > 0
                            ? Math.Round((p.PrecoVarejo - p.PrecoCusto) / p.PrecoVarejo * 100, 1)
                            : 0,
                        GiroEstoque = p.Estoque > 0 && (v?.QuantidadeVendida ?? 0) > 0
                            ? Math.Round((v!.QuantidadeVendida / p.Estoque), 2)
                            : 0
                    };
                })
                .OrderByDescending(x => x.QuantidadeVendida)
                .Take(limite)
                .ToList();

            return Ok(new
            {
                totalProdutos = resultado.Count,
                dados = resultado
            });
        }

        [HttpGet("vendas-por-pagamento")]
        public async Task<IActionResult> VendasPorPagamento(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim)
        {
            var query = _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido");

            if (DateTime.TryParse(dataInicio, out var di))
                query = query.Where(p => p.DataCriacao >= ToUtc(di));
            if (DateTime.TryParse(dataFim, out var df))
                query = query.Where(p => p.DataCriacao <= ToUtc(df).AddDays(1).AddTicks(-1));

            var resultado = await query
                .GroupBy(p => p.Pagamento ?? "Não informado")
                .Select(g => new
                {
                    MeioPagamento = g.Key,
                    TotalPedidos = g.Count(),
                    ValorTotal = g.Sum(p => p.ValorFinal),
                    TicketMedio = g.Average(p => p.ValorFinal)
                })
                .OrderByDescending(x => x.ValorTotal)
                .ToListAsync();

            var valorTotalGeral = resultado.Sum(r => r.ValorTotal);

            return Ok(new
            {
                valorTotalGeral,
                totalPedidos = resultado.Sum(r => r.TotalPedidos),
                dados = resultado.Select(r => new
                {
                    r.MeioPagamento,
                    r.TotalPedidos,
                    r.ValorTotal,
                    Percentual = valorTotalGeral > 0 ? Math.Round(r.ValorTotal / valorTotalGeral * 100, 1) : 0,
                    r.TicketMedio
                })
            });
        }

        /// <summary>
        /// Resultado líquido do período: lucro bruto do DRE menos as despesas
        /// efetivamente pagas (títulos a pagar). Recebimentos de títulos são
        /// devolvidos só como informação - a receita das vendas já está no DRE
        /// e somá-los contaria a mesma venda duas vezes.
        /// </summary>
        [HttpGet("resultado-liquido")]
        public async Task<IActionResult> ResultadoLiquido(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim)
        {
            var dre = await CalcularDreAsync(dataInicio, dataFim);

            var di = DateTime.TryParse(dataInicio, out var inicio) ? ToUtc(inicio) : (DateTime?)null;
            var df = DateTime.TryParse(dataFim, out var fim) ? ToUtc(fim).AddDays(1).AddTicks(-1) : (DateTime?)null;

            var parcelasPagar = _context.Parcelas
                .Where(p => p.Titulo!.Tipo == "Pagar"
                    && p.Status == "Pago"
                    && p.DataPagamento != null
                    && p.Titulo!.Status != "Cancelado");
            if (di.HasValue) parcelasPagar = parcelasPagar.Where(p => p.DataPagamento >= di);
            if (df.HasValue) parcelasPagar = parcelasPagar.Where(p => p.DataPagamento <= df);

            var despesas = await parcelasPagar
                .Select(p => new
                {
                    TituloId = p.TituloId,
                    Descricao = p.Titulo!.Descricao,
                    Cliente = p.Titulo!.Cliente != null ? p.Titulo!.Cliente.RazaoSocialNome : null,
                    Valor = p.ValorPago ?? p.Valor,
                    DataPagamento = p.DataPagamento,
                })
                .ToListAsync();

            var despesasOrdenadas = despesas.OrderByDescending(d => d.DataPagamento).ToList();
            var despesasPagas = despesasOrdenadas.Sum(d => d.Valor);

            var recebimentosQuery = _context.Parcelas
                .Where(p => p.Titulo!.Tipo == "Receber"
                    && p.Status == "Pago"
                    && p.DataPagamento != null
                    && p.Titulo!.Status != "Cancelado");
            if (di.HasValue) recebimentosQuery = recebimentosQuery.Where(p => p.DataPagamento >= di);
            if (df.HasValue) recebimentosQuery = recebimentosQuery.Where(p => p.DataPagamento <= df);
            var recebimentos = await recebimentosQuery.SumAsync(p => p.ValorPago ?? p.Valor);

            var resultadoLiquido = dre.LucroBruto - despesasPagas;

            return Ok(new
            {
                dataInicio = di?.Date,
                dataFim = df?.Date,
                dre.TotalPedidos,
                dre.ReceitaLiquida,
                dre.Cmv,
                dre.LucroBruto,
                margemBruta = dre.MargemPercentual,
                despesasPagas,
                resultadoLiquido,
                margemLiquida = dre.ReceitaLiquida > 0
                    ? Math.Round(resultadoLiquido / dre.ReceitaLiquida * 100, 1)
                    : 0,
                recebimentosTitulos = recebimentos,
                despesas = despesasOrdenadas,
            });
        }

        /// <summary>
        /// Aging dos recebíveis em aberto por faixa de atraso. Usa as parcelas,
        /// não o título: cada parcela vence numa data própria e o título pode
        /// estar parcialmente pago.
        /// </summary>
        [HttpGet("aging-recebiveis")]
        public async Task<IActionResult> AgingRecebiveis([FromQuery] string? dataReferencia)
        {
            var referencia = DateTime.TryParse(dataReferencia, out var d) ? ToUtc(d) : DateTime.UtcNow;

            var parcelas = await _context.Parcelas
                .Where(p => p.Titulo!.Tipo == "Receber"
                    && p.Titulo!.Status != "Cancelado"
                    && p.Status != "Pago"
                    && p.Status != "Cancelado")
                .Select(p => new
                {
                    ParcelaId = p.Id,
                    TituloId = p.TituloId,
                    ClienteId = p.Titulo!.ClienteId,
                    ClienteNome = p.Titulo!.Cliente != null ? p.Titulo!.Cliente.RazaoSocialNome : "Sem cliente",
                    CpfCnpj = p.Titulo!.Cliente != null ? p.Titulo!.Cliente.CpfCnpj : null,
                    Telefone = p.Titulo!.Cliente != null ? p.Titulo!.Cliente.Telefone : null,
                    BloqueadoFinanceiro = p.Titulo!.Cliente != null && p.Titulo!.Cliente.BloqueadoFinanceiro,
                    Descricao = p.Titulo!.Descricao,
                    p.Valor,
                    p.ValorPago,
                    p.DataVencimento,
                })
                .ToListAsync();

            string Faixa(int diasAtraso) => diasAtraso <= 0 ? "A vencer"
                : diasAtraso <= 30 ? "1-30"
                : diasAtraso <= 60 ? "31-60"
                : diasAtraso <= 90 ? "61-90"
                : "90+";

            var abertos = parcelas
                .Select(p =>
                {
                    var dias = (referencia.Date - p.DataVencimento.Date).Days;
                    return new
                    {
                        p.ParcelaId,
                        p.TituloId,
                        p.ClienteId,
                        p.ClienteNome,
                        p.CpfCnpj,
                        p.Telefone,
                        p.BloqueadoFinanceiro,
                        p.Descricao,
                        ValorAberto = p.Valor - (p.ValorPago ?? 0),
                        p.DataVencimento,
                        DiasAtraso = Math.Max(0, dias),
                        Faixa = Faixa(dias),
                    };
                })
                .Where(p => p.ValorAberto > 0)
                .OrderByDescending(p => p.DiasAtraso)
                .ThenByDescending(p => p.ValorAberto)
                .ToList();

            var ordemFaixas = new[] { "A vencer", "1-30", "31-60", "61-90", "90+" };
            var faixas = ordemFaixas.Select(f => new
            {
                Faixa = f,
                Valor = abertos.Where(a => a.Faixa == f).Sum(a => a.ValorAberto),
                Quantidade = abertos.Count(a => a.Faixa == f),
            }).ToList();

            var clientes = abertos
                .GroupBy(a => new { a.ClienteId, a.ClienteNome, a.CpfCnpj, a.Telefone, a.BloqueadoFinanceiro })
                .Select(g => new
                {
                    g.Key.ClienteId,
                    g.Key.ClienteNome,
                    g.Key.CpfCnpj,
                    g.Key.Telefone,
                    g.Key.BloqueadoFinanceiro,
                    ValorAberto = g.Sum(a => a.ValorAberto),
                    ValorVencido = g.Where(a => a.DiasAtraso > 0).Sum(a => a.ValorAberto),
                    Titulos = g.Select(a => a.TituloId).Distinct().Count(),
                    MaiorAtraso = g.Max(a => a.DiasAtraso),
                })
                .OrderByDescending(c => c.ValorVencido)
                .ThenByDescending(c => c.ValorAberto)
                .ToList();

            return Ok(new
            {
                dataReferencia = referencia.Date,
                totalAberto = abertos.Sum(a => a.ValorAberto),
                totalVencido = abertos.Where(a => a.DiasAtraso > 0).Sum(a => a.ValorAberto),
                titulosEmAberto = abertos.Select(a => a.TituloId).Distinct().Count(),
                clientesEmAberto = clientes.Count,
                faixas,
                clientes,
                dados = abertos,
            });
        }

        /// <summary>
        /// Retenção de clientes: novos, recorrentes, reativados e inativos, com
        /// taxa de retenção em relação ao período anterior de mesmo tamanho.
        /// Considera só pedidos não cancelados nem devolvidos.
        /// </summary>
        [HttpGet("retencao-clientes")]
        public async Task<IActionResult> RetencaoClientes(
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] int diasInatividade = 90)
        {
            var inicio = DateTime.TryParse(dataInicio, out var a)
                ? ToUtc(a)
                : DateTime.UtcNow.Date.AddDays(-30);
            var fim = DateTime.TryParse(dataFim, out var b)
                ? ToUtc(b).AddDays(1).AddTicks(-1)
                : DateTime.UtcNow;

            var diasPeriodo = Math.Max(1, (fim.Date - inicio.Date).Days + 1);
            var inicioAnterior = inicio.AddDays(-diasPeriodo);
            var fimAnterior = inicio.AddTicks(-1);
            var limiteInatividade = fim.Date.AddDays(-Math.Max(1, diasInatividade));

            var pedidos = await _context.Pedidos
                .Where(p => p.Status != "Cancelado" && p.Status != "Devolvido" && p.ClienteId != null)
                .Select(p => new
                {
                    ClienteId = p.ClienteId!.Value,
                    p.DataCriacao,
                    p.ValorFinal,
                    ClienteNome = p.Cliente!.RazaoSocialNome,
                    CpfCnpj = p.Cliente!.CpfCnpj,
                })
                .ToListAsync();

            var clientes = pedidos
                .GroupBy(p => p.ClienteId)
                .Select(g =>
                {
                    var ordenados = g.OrderBy(p => p.DataCriacao).ToList();
                    var primeira = ordenados[0].DataCriacao;
                    var ultima = ordenados[^1].DataCriacao;
                    var noPeriodo = ordenados.Where(p => p.DataCriacao >= inicio && p.DataCriacao <= fim).ToList();
                    var noAnterior = ordenados.Where(p => p.DataCriacao >= inicioAnterior && p.DataCriacao <= fimAnterior).ToList();
                    var comprouAntes = ordenados.Any(p => p.DataCriacao < inicio);
                    var valorTotal = ordenados.Sum(p => p.ValorFinal);
                    var totalPedidos = ordenados.Count;
                    var situacao = noPeriodo.Count == 0
                        ? "Inativo"
                        : !comprouAntes ? "Novo"
                        : noAnterior.Count > 0 ? "Recorrente"
                        : "Reativado";
                    return new
                    {
                        ClienteId = g.Key,
                        ClienteNome = ordenados[0].ClienteNome,
                        CpfCnpj = ordenados[0].CpfCnpj,
                        PrimeiraCompra = primeira,
                        UltimaCompra = ultima,
                        TotalPedidos = totalPedidos,
                        ValorTotal = valorTotal,
                        TicketMedio = totalPedidos > 0 ? Math.Round(valorTotal / totalPedidos, 2) : 0,
                        DiasSemComprar = Math.Max(0, (fim.Date - ultima.Date).Days),
                        Situacao = situacao,
                        ComprouNoPeriodo = noPeriodo.Count > 0,
                        ComprouNoPeriodoAnterior = noAnterior.Count > 0,
                        ValorNoPeriodo = noPeriodo.Sum(p => p.ValorFinal),
                    };
                })
                .ToList();

            var ativos = clientes.Where(c => c.ComprouNoPeriodo).ToList();
            var doAnterior = clientes.Where(c => c.ComprouNoPeriodoAnterior).ToList();
            var retidos = doAnterior.Count(c => c.ComprouNoPeriodo);
            var pedidosNoPeriodo = pedidos.Count(p => p.DataCriacao >= inicio && p.DataCriacao <= fim);

            return Ok(new
            {
                dataInicio = inicio.Date,
                dataFim = fim.Date,
                diasInatividade = Math.Max(1, diasInatividade),
                clientesComCompra = clientes.Count,
                clientesAtivos = ativos.Count,
                novos = ativos.Count(c => c.Situacao == "Novo"),
                recorrentes = ativos.Count(c => c.Situacao == "Recorrente"),
                reativados = ativos.Count(c => c.Situacao == "Reativado"),
                inativos = clientes.Count(c => c.DiasSemComprar > Math.Max(1, diasInatividade)),
                taxaRetencao = doAnterior.Count > 0
                    ? Math.Round((double)retidos / doAnterior.Count * 100, 1)
                    : 0,
                ltvMedio = clientes.Count > 0 ? Math.Round(clientes.Average(c => c.ValorTotal), 2) : 0,
                ticketMedio = pedidosNoPeriodo > 0
                    ? Math.Round(pedidos.Where(p => p.DataCriacao >= inicio && p.DataCriacao <= fim).Average(p => p.ValorFinal), 2)
                    : 0,
                frequenciaMedia = ativos.Count > 0
                    ? Math.Round(ativos.Average(c => c.TotalPedidos), 2)
                    : 0,
                dados = clientes.OrderByDescending(c => c.ValorTotal).ToList(),
            });
        }
    }
}
