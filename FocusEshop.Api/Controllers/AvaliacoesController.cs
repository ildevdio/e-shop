using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using System.Text.Json;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// Avaliações da vitrine: leitura pública por produto e envio pelo cliente.
    /// A empresa vem do slug da requisição, como no restante da loja pública.
    /// </summary>
    [ApiController]
    [Route("api/Produtos/{produtoId:int}/avaliacoes")]
    public class AvaliacoesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public AvaliacoesController(AppDbContext context)
        {
            _context = context;
        }

        public record CriarAvaliacaoDto(string? Nome, int Nota, string? Comentario, List<string>? Fotos);

        [HttpGet]
        [AllowAnonymous]
        public async Task<IActionResult> Listar(int produtoId)
        {
            var avaliacoes = await _context.AvaliacoesProduto
                .Where(a => a.ProdutoId == produtoId && a.Aprovada)
                .OrderByDescending(a => a.CriadoEm)
                .Select(a => new { a.Id, a.Nome, a.Nota, a.Comentario, a.FotosJson, a.CriadoEm })
                .ToListAsync();

            var itens = avaliacoes
                .Select(a => new
                {
                    a.Id,
                    a.Nome,
                    a.Nota,
                    a.Comentario,
                    fotos = LerFotos(a.FotosJson),
                    criadoEm = a.CriadoEm,
                })
                .ToList();

            var total = itens.Count;
            var media = total > 0 ? Math.Round(itens.Average(i => i.Nota), 1) : 0;
            var distribuicao = Enumerable.Range(1, 5).ToDictionary(
                nota => nota,
                nota => itens.Count(i => i.Nota == nota));

            return Ok(new { total, media, distribuicao, itens });
        }

        [HttpPost]
        [AllowAnonymous]
        public async Task<IActionResult> Criar(int produtoId, [FromBody] CriarAvaliacaoDto dto)
        {
            if (dto == null) return BadRequest(new { message = "Dados da avaliação não enviados." });

            var nome = (dto.Nome ?? string.Empty).Trim();
            if (nome.Length < 2) return BadRequest(new { message = "Informe seu nome." });
            if (dto.Nota < 1 || dto.Nota > 5) return BadRequest(new { message = "Escolha uma nota de 1 a 5." });

            var produtoExiste = await _context.Produtos.AnyAsync(p => p.Id == produtoId);
            if (!produtoExiste) return NotFound(new { message = "Produto não encontrado." });

            // Fotos já foram enviadas ao servidor pelo upload de imagens; aqui
            // só guardamos as URLs, com limite para não explodir a linha.
            var fotos = (dto.Fotos ?? new List<string>())
                .Where(f => !string.IsNullOrWhiteSpace(f))
                .Select(f => f.Trim())
                .Take(6)
                .ToList();

            var comentario = string.IsNullOrWhiteSpace(dto.Comentario) ? null : dto.Comentario.Trim();

            var avaliacao = new AvaliacaoProduto
            {
                ProdutoId = produtoId,
                Nome = nome[..Math.Min(nome.Length, 120)],
                Nota = dto.Nota,
                Comentario = comentario != null && comentario.Length > 2000 ? comentario[..2000] : comentario,
                FotosJson = fotos.Count > 0 ? JsonSerializer.Serialize(fotos) : null,
                Aprovada = true,
            };

            _context.AvaliacoesProduto.Add(avaliacao);
            await _context.SaveChangesAsync();

            return Ok(new { id = avaliacao.Id });
        }

        private static List<string> LerFotos(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return new List<string>();
            try
            {
                return JsonSerializer.Deserialize<List<string>>(json) ?? new List<string>();
            }
            catch (JsonException)
            {
                return new List<string>();
            }
        }
    }
}
