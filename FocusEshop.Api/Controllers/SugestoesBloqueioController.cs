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
    /// Sugestões de bloqueio de cliente (setor Financeiro aprova/rejeita).
    /// Exige <c>ModuloFinanceiroAtivo = true</c> na empresa (tenant).
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class SugestoesBloqueioController : ControllerBase
    {
        private readonly SugestoesBloqueioService _sugestoes;
        private readonly AppDbContext _db;
        private readonly ITenantContext _tenant;

        public SugestoesBloqueioController(SugestoesBloqueioService sugestoes, AppDbContext db, ITenantContext tenant)
        {
            _sugestoes = sugestoes;
            _db = db;
            _tenant = tenant;
        }

        /// <summary>
        /// Usuário da sessão, lido do token. O cliente não escolhe quem é:
        /// antes esse id vinha da query string e podia ser qualquer um.
        /// </summary>
        private int UsuarioAutenticadoId()
        {
            var raw = User?.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value
                ?? User?.FindFirst("sub")?.Value;
            return int.TryParse(raw, out var id) ? id : 0;
        }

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
        public async Task<ActionResult<List<SugestaoBloqueioClienteResponseDto>>> Listar(
            [FromQuery] string? status,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            var lista = await _sugestoes.ListarAsync(status, ct);
            return Ok(lista.Select(s => new SugestaoBloqueioClienteResponseDto
            {
                Id = s.Id,
                ClienteId = s.ClienteId,
                ClienteNome = s.Cliente?.RazaoSocialNome,
                ClienteCpfCnpj = s.Cliente?.CpfCnpj,
                Motivo = s.Motivo,
                Status = s.Status,
                SugeridoPorUsuarioId = s.SugeridoPorUsuarioId,
                SugeridoPorNome = s.SugeridoPorUsuario?.Nome,
                SugeridoEm = s.SugeridoEm,
                AnalisadoPorUsuarioId = s.AnalisadoPorUsuarioId,
                AnalisadoPorNome = s.AnalisadoPorUsuario?.Nome,
                AnalisadoEm = s.AnalisadoEm,
                ObservacaoAnalise = s.ObservacaoAnalise,
                ClienteBloqueado = s.Cliente?.BloqueadoFinanceiro ?? false,
            }).ToList());
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<SugestaoBloqueioClienteResponseDto>> Obter(int id, CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            var s = await _sugestoes.ObterPorIdAsync(id, ct);
            if (s == null) return NotFound();

            return Ok(new SugestaoBloqueioClienteResponseDto
            {
                Id = s.Id,
                ClienteId = s.ClienteId,
                ClienteNome = s.Cliente?.RazaoSocialNome,
                ClienteCpfCnpj = s.Cliente?.CpfCnpj,
                Motivo = s.Motivo,
                Status = s.Status,
                SugeridoPorUsuarioId = s.SugeridoPorUsuarioId,
                SugeridoPorNome = s.SugeridoPorUsuario?.Nome,
                SugeridoEm = s.SugeridoEm,
                AnalisadoPorUsuarioId = s.AnalisadoPorUsuarioId,
                AnalisadoPorNome = s.AnalisadoPorUsuario?.Nome,
                AnalisadoEm = s.AnalisadoEm,
                ObservacaoAnalise = s.ObservacaoAnalise,
                ClienteBloqueado = s.Cliente?.BloqueadoFinanceiro ?? false,
            });
        }

        [HttpPost]
        public async Task<ActionResult<SugestaoBloqueioClienteResponseDto>> Criar(
            [FromBody] CriarSugestaoBloqueioClienteDto dto,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var s = await _sugestoes.CriarAsync(dto.ClienteId, dto.Motivo, UsuarioAutenticadoId(), ct);
                return CreatedAtAction(nameof(Obter), new { id = s.Id }, new SugestaoBloqueioClienteResponseDto
                {
                    Id = s.Id,
                    ClienteId = s.ClienteId,
                    ClienteNome = s.Cliente?.RazaoSocialNome,
                    ClienteCpfCnpj = s.Cliente?.CpfCnpj,
                    Motivo = s.Motivo,
                    Status = s.Status,
                    SugeridoPorUsuarioId = s.SugeridoPorUsuarioId,
                    SugeridoPorNome = s.SugeridoPorUsuario?.Nome,
                    SugeridoEm = s.SugeridoEm,
                    ClienteBloqueado = s.Cliente?.BloqueadoFinanceiro ?? false,
                });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("{id:int}/avaliar")]
        public async Task<ActionResult> Avaliar(
            int id,
            [FromBody] AvaliarSugestaoBloqueioClienteDto dto,
            CancellationToken ct)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            try
            {
                var ok = await _sugestoes.AvaliarAsync(id, dto.Status, UsuarioAutenticadoId(), dto.ObservacaoAnalise, ct);
                if (!ok) return NotFound();
                return NoContent();
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        /// <summary>
        /// Gera sugestões automáticas de bloqueio para clientes com títulos
        /// vencidos há mais de 60 dias (2 meses).
        /// </summary>
        [HttpPost("gerar-automaticas")]
        public async Task<ActionResult<List<SugestaoBloqueioClienteResponseDto>>> GerarAutomaticas(
            [FromQuery] int diasVencimento = 60,
            CancellationToken ct = default)
        {
            var bloqueio = await VerificarModuloAtivoAsync(ct);
            if (bloqueio != null) return bloqueio;

            var criadas = await _sugestoes.GerarSugestoesVencidasAsync(diasVencimento, UsuarioAutenticadoId(), ct);

            return Ok(criadas.Select(s => new SugestaoBloqueioClienteResponseDto
            {
                Id = s.Id,
                ClienteId = s.ClienteId,
                ClienteNome = s.Cliente?.RazaoSocialNome,
                ClienteCpfCnpj = s.Cliente?.CpfCnpj,
                Motivo = s.Motivo,
                Status = s.Status,
                SugeridoPorUsuarioId = s.SugeridoPorUsuarioId,
                SugeridoPorNome = s.SugeridoPorUsuario?.Nome,
                SugeridoEm = s.SugeridoEm,
                AnalisadoPorUsuarioId = s.AnalisadoPorUsuarioId,
                AnalisadoPorNome = s.AnalisadoPorUsuario?.Nome,
                AnalisadoEm = s.AnalisadoEm,
                ObservacaoAnalise = s.ObservacaoAnalise,
                ClienteBloqueado = s.Cliente?.BloqueadoFinanceiro ?? false,
            }).ToList());
        }
    }
}
