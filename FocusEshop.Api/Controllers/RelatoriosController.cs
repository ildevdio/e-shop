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

            return Ok(new
            {
                totalPedidos = pedidos.Count,
                receitaBruta,
                descontos,
                acrescimos,
                frete,
                receitaLiquida,
                cmv,
                lucroBruto,
                margemPercentual = receitaLiquida > 0
                    ? Math.Round(lucroBruto / receitaLiquida * 100, 1)
                    : 0,
            });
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
    }
}
