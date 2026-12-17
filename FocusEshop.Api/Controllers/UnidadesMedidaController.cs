using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// Cadastro global de unidades de medida (kg, g, un, cx...), usado pela
    /// aba Cadastros. É global como Setores - não pertence a uma empresa.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class UnidadesMedidaController : ControllerBase
    {
        private readonly AppDbContext _context;

        public UnidadesMedidaController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetUnidades()
        {
            return Ok(await _context.UnidadesMedida
                .OrderBy(u => u.Ordem).ThenBy(u => u.Nome)
                .ToListAsync());
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetUnidade(int id)
        {
            var unidade = await _context.UnidadesMedida.FindAsync(id);
            if (unidade == null) return NotFound();
            return Ok(unidade);
        }

        [HttpPost]
        public async Task<IActionResult> CreateUnidade([FromBody] UnidadeMedidaDto dto)
        {
            var (nome, sigla, erro) = await ValidarAsync(dto, null);
            if (erro != null) return BadRequest(new { message = erro });

            var unidade = new UnidadeMedida
            {
                Nome = nome!,
                Sigla = sigla!,
                Ativo = dto.Ativo,
                Ordem = dto.Ordem,
            };
            _context.UnidadesMedida.Add(unidade);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetUnidade), new { id = unidade.Id }, unidade);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateUnidade(int id, [FromBody] UnidadeMedidaDto dto)
        {
            var unidade = await _context.UnidadesMedida.FindAsync(id);
            if (unidade == null) return NotFound();

            var (nome, sigla, erro) = await ValidarAsync(dto, id);
            if (erro != null) return BadRequest(new { message = erro });

            unidade.Nome = nome!;
            unidade.Sigla = sigla!;
            unidade.Ativo = dto.Ativo;
            unidade.Ordem = dto.Ordem;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteUnidade(int id)
        {
            var unidade = await _context.UnidadesMedida.FindAsync(id);
            if (unidade == null) return NotFound();
            _context.UnidadesMedida.Remove(unidade);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        /// <summary>
        /// Normaliza e valida nome/sigla. A sigla é a chave visual do cadastro
        /// (é ela que aparece junto ao produto), então não pode repetir.
        /// </summary>
        private async Task<(string? nome, string? sigla, string? erro)> ValidarAsync(UnidadeMedidaDto dto, int? idAtual)
        {
            var nome = dto.Nome?.Trim() ?? string.Empty;
            var sigla = dto.Sigla?.Trim() ?? string.Empty;

            if (nome.Length == 0) return (null, null, "O nome da unidade é obrigatório.");
            if (nome.Length > 60) return (null, null, "O nome da unidade deve ter no máximo 60 caracteres.");
            if (sigla.Length == 0) return (null, null, "A sigla da unidade é obrigatória.");
            if (sigla.Length > 10) return (null, null, "A sigla deve ter no máximo 10 caracteres.");

            var siglaEmUso = await _context.UnidadesMedida
                .AnyAsync(u => u.Sigla.ToLower() == sigla.ToLower() && (!idAtual.HasValue || u.Id != idAtual.Value));
            if (siglaEmUso) return (null, null, $"Já existe uma unidade com a sigla \"{sigla}\".");

            return (nome, sigla, null);
        }
    }

    public class UnidadeMedidaDto
    {
        public string Nome { get; set; } = string.Empty;
        public string Sigla { get; set; } = string.Empty;
        public bool Ativo { get; set; } = true;
        public int Ordem { get; set; }
    }
}
