using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Financeiro;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// Títulos a pagar e a receber com parcelas.
    /// Exige <c>ModuloFinanceiroAtivo = true</c> na empresa (tenant).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class TitulosController : ControllerBase
    {
        private readonly TitulosService _titulos;
        private readonly AppDbContext _db;
        private readonly ITenantContext _tenant;

        public TitulosController(TitulosService titulos, AppDbContext db, ITenantContext tenant)
        {
            _titulos = titulos;
            _db = db;
            _tenant = tenant;
        }

        /// <summary>
        /// Retorna Forbid quando o módulo Financeiro não está ativo para o
        /// tenant, null caso contrário.
        /// </summary>
        private async Task<ActionResult?> VerificarModuloAtivoAsync(CancellationToken ct)
        {
            var config = await _db.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == _tenant.EmpresaId, ct);
            if (config == null || !config.ModuloFinanceiroAtivo)
                return StatusCode(403, new { message = "O módulo Financeiro não está ativo para esta empresa." });
            return null;
        }

        [HttpGet]
        public async Task<ActionResult<List<TituloListItemDto>>> Listar(
            [FromQuery] ListarTitulosQueryDto query,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            var titulos = await _titulos.ListarAsync(query, ct);
            var itens = titulos.Select(t =>
            {
                var abertas = t.Parcelas
                    .Where(p => p.Status != "Pago" && p.Status != "Cancelado")
                    .OrderBy(p => p.DataVencimento)
                    .ToList();
                return new TituloListItemDto
                {
                    Id = t.Id,
                    Tipo = t.Tipo,
                    Descricao = t.Descricao,
                    NumeroDocumento = t.NumeroDocumento,
                    ClienteNome = t.Cliente?.RazaoSocialNome,
                    ValorTotal = t.ValorTotal,
                    SaldoDevedor = t.ValorTotal - t.ValorPago,
                    Status = t.Status,
                    DataVencimento = t.DataVencimento,
                    ParcelasTotal = t.Parcelas.Count(p => p.Status != "Cancelado"),
                    ParcelasPagas = t.Parcelas.Count(p => p.Status == "Pago"),
                    ProximoVencimento = abertas.Count > 0 ? abertas[0].DataVencimento : null,
                };
            }).ToList();

            return Ok(itens);
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<TituloResponseDto>> Obter(int id, CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            var t = await _titulos.ObterPorIdAsync(id, ct);
            if (t == null) return NotFound();

            return Ok(Mapear(t));
        }

        [HttpPost]
        public async Task<ActionResult<TituloResponseDto>> Criar(
            [FromBody] CriarTituloDto dto,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var titulo = await _titulos.CriarAsync(dto, ct);
                return CreatedAtAction(nameof(Obter), new { id = titulo.Id }, Mapear(titulo));
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPut("{id:int}")]
        public async Task<ActionResult> Atualizar(int id, [FromBody] AtualizarTituloDto dto, CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var ok = await _titulos.AtualizarAsync(id, dto, ct);
                if (!ok) return NotFound();
                return NoContent();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpDelete("{id:int}")]
        public async Task<ActionResult> Cancelar(int id, CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var ok = await _titulos.CancelarAsync(id, ct);
                if (!ok) return NotFound();
                return NoContent();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("{id:int}/parcelas/{parcelaId:int}/baixar")]
        public async Task<ActionResult> BaixarParcela(int id, int parcelaId,
            [FromBody] BaixarParcelaDto dto,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var ok = await _titulos.BaixarParcelaAsync(parcelaId, dto, ct);
                if (!ok) return NotFound();
                return NoContent();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("{id:int}/parcelas/{parcelaId:int}/estornar")]
        public async Task<ActionResult> EstornarParcela(int id, int parcelaId, CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var ok = await _titulos.EstornarParcelaAsync(parcelaId, ct);
                if (!ok) return NotFound();
                return NoContent();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("atualizar-vencidos")]
        public async Task<ActionResult> AtualizarVencidos(CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            await _titulos.AtualizarVencidosAsync(ct);
            return NoContent();
        }

        private static TituloResponseDto Mapear(Titulo t) => new()
        {
            Id = t.Id,
            Tipo = t.Tipo,
            Descricao = t.Descricao,
            NumeroDocumento = t.NumeroDocumento,
            ValorTotal = t.ValorTotal,
            ValorPago = t.ValorPago,
            Status = t.Status,
            ClienteId = t.ClienteId,
            ClienteNome = t.Cliente?.RazaoSocialNome,
            DataEmissao = t.DataEmissao,
            DataVencimento = t.DataVencimento,
            Observacao = t.Observacao,
            Parcelas = t.Parcelas.Select(p => new ParcelaResponseDto
            {
                Id = p.Id,
                NumeroParcela = p.NumeroParcela,
                Valor = p.Valor,
                ValorPago = p.ValorPago,
                DataVencimento = p.DataVencimento,
                DataPagamento = p.DataPagamento,
                Status = p.Status,
                Observacao = p.Observacao,
            }).ToList(),
        };
    }
}
