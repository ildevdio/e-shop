using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PrivacidadeController : ControllerBase
    {
        private readonly IPrivacidadeService _service;

        public PrivacidadeController(IPrivacidadeService service)
        {
            _service = service;
        }

        [HttpGet("politica")]
        [AllowAnonymous]
        public async Task<IActionResult> GetPolitica()
        {
            var p = await _service.ObterPoliticaAsync();
            if (p == null) return NotFound(new { message = "Política de privacidade não encontrada." });
            return Ok(p);
        }

        [HttpPut("politica")]
        [Authorize]
        public async Task<IActionResult> SalvarPolitica([FromBody] SalvarPoliticaDto dto)
        {
            try
            {
                var p = await _service.SalvarPoliticaAsync(dto);
                return Ok(p);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpPost("consentimentos")]
        [AllowAnonymous]
        public async Task<IActionResult> RegistrarConsentimento([FromBody] RegistrarConsentimentoDto dto)
        {
            try
            {
                var c = await _service.RegistrarConsentimentoAsync(dto);
                return Ok(c);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpGet("consentimentos/{clienteId}")]
        [Authorize]
        public async Task<IActionResult> ListarConsentimentos(int clienteId)
        {
            var lista = await _service.ListarConsentimentosAsync(clienteId);
            return Ok(lista);
        }

        [HttpDelete("consentimentos/{clienteId}/{finalidade}")]
        [Authorize]
        public async Task<IActionResult> RevogarConsentimento(int clienteId, string finalidade)
        {
            try
            {
                var revogados = await _service.RevogarConsentimentoAsync(clienteId, finalidade);
                return Ok(new { revogados });
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpGet("exportar/{clienteId}")]
        [Authorize]
        public async Task<IActionResult> Exportar(int clienteId)
        {
            try
            {
                var exp = await _service.ExportarAsync(clienteId);
                return Ok(exp);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpPost("solicitacoes")]
        [Authorize]
        public async Task<IActionResult> RegistrarSolicitacao([FromBody] RegistrarSolicitacaoDto dto)
        {
            try
            {
                var s = await _service.RegistrarSolicitacaoAsync(dto);
                return Ok(s);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpGet("solicitacoes")]
        [Authorize]
        public async Task<IActionResult> ListarSolicitacoes([FromQuery] string? situacao = null)
        {
            try
            {
                var lista = await _service.ListarSolicitacoesAsync(situacao);
                return Ok(lista);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpPut("solicitacoes/{id}/atender")]
        [Authorize]
        public async Task<IActionResult> AtenderSolicitacao(int id, [FromBody] AtenderSolicitacaoDto dto)
        {
            try
            {
                var userId = GetUserId();
                if (!userId.HasValue) throw new RegraDeNegocioException(401, "Usuário não autenticado.");
                var s = await _service.AtenderSolicitacaoAsync(id, dto, userId.Value);
                return Ok(s);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        [HttpPost("anonimizar/{clienteId}")]
        [Authorize]
        public async Task<IActionResult> Anonimizar(int clienteId)
        {
            try
            {
                var userId = GetUserId();
                if (!userId.HasValue) throw new RegraDeNegocioException(401, "Usuário não autenticado.");
                var r = await _service.AnonimizarAsync(clienteId, userId.Value);
                return Ok(r);
            }
            catch (RegraDeNegocioException ex)
            {
                return StatusCode(ex.StatusCode, new { message = ex.Message });
            }
        }

        private int? GetUserId()
        {
            var claim = User.Claims.FirstOrDefault(c => c.Type == "usuarioId");
            if (int.TryParse(claim?.Value, out var v)) return v;
            return null;
        }
    }
}