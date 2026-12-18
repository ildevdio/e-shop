using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class SetoresController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly ITenantContext _tenant;

        public SetoresController(AppDbContext context, ITenantContext tenant)
        {
            _context = context;
            _tenant = tenant;
        }

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> GetSetores()
        {
            return Ok(await _context.Setores.ToListAsync());
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetSetor(int id)
        {
            var setor = await _context.Setores.FindAsync(id);
            if (setor == null) return NotFound();
            return Ok(setor);
        }

        [HttpPost]
        public async Task<IActionResult> CreateSetor([FromBody] SetorDto dto)
        {
            var nome = dto.Nome?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(nome))
                return BadRequest(new { message = "O nome do setor é obrigatório." });
            if (nome.Length > 100)
                return BadRequest(new { message = "O nome do setor deve ter no máximo 100 caracteres." });
            if (await _context.Setores.AnyAsync(s => s.Nome.ToLower() == nome.ToLower()))
                return BadRequest(new { message = $"Já existe um setor chamado \"{nome}\"." });

            var setor = new Setor
            {
                EmpresaId = _tenant.EmpresaId,
                Nome = nome,
                Categorias = NormalizarCategorias(dto.Categorias)
            };
            _context.Setores.Add(setor);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetSetor), new { id = setor.Id }, setor);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateSetor(int id, [FromBody] SetorDto dto)
        {
            // FirstOrDefault (e não FindAsync) para o filtro global de empresa valer:
            // FindAsync ignora query filters e permitiria editar setor de outro tenant.
            var setor = await _context.Setores.FirstOrDefaultAsync(s => s.Id == id);
            if (setor == null) return NotFound();

            var nome = dto.Nome?.Trim() ?? string.Empty;
            if (string.IsNullOrWhiteSpace(nome))
                return BadRequest(new { message = "O nome do setor é obrigatório." });
            if (nome.Length > 100)
                return BadRequest(new { message = "O nome do setor deve ter no máximo 100 caracteres." });
            if (await _context.Setores.AnyAsync(s => s.Id != id && s.Nome.ToLower() == nome.ToLower()))
                return BadRequest(new { message = $"Já existe um setor chamado \"{nome}\"." });

            setor.Nome = nome;
            setor.Categorias = NormalizarCategorias(dto.Categorias);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        /// <summary>
        /// Categorias separadas por ";" - remove vazios, espaços sobrando e
        /// repetidas (sem diferenciar maiúsculas), para o chip exibido na tela
        /// ser exatamente o que está gravado.
        /// </summary>
        private static string? NormalizarCategorias(string? categorias)
        {
            if (string.IsNullOrWhiteSpace(categorias)) return null;
            var itens = categorias
                .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(c => c.Length > 0)
                .Distinct(StringComparer.OrdinalIgnoreCase);
            var texto = string.Join(";", itens);
            return texto.Length == 0 ? null : texto;
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteSetor(int id)
        {
            var setor = await _context.Setores.FirstOrDefaultAsync(s => s.Id == id);
            if (setor == null) return NotFound();
            // Verificar se há usuários associados a este setor
            if (_context.UsuarioSetores.Any(us => us.SetorId == id))
                return BadRequest(new { message = "Não é possível excluir este setor porque há usuários associados a ele." });
            _context.Setores.Remove(setor);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }

    public class SetorDto
    {
        public string Nome { get; set; } = string.Empty;
        public string? Categorias { get; set; }
    }
}