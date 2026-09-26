using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PromocoesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PromocoesController(AppDbContext context)
        {
            _context = context;
        }

        private static IQueryable<Promocao> ComProdutos(IQueryable<Promocao> query)
        {
            return query
                .Include(p => p.Produtos)
                    .ThenInclude(pp => pp.Produto)
                .Include(p => p.Regras);
        }

        private static readonly HashSet<string> TiposDeRegraValidos =
            new(StringComparer.OrdinalIgnoreCase) { "percentual", "valor", "frete_gratis", "valor_minimo" };

        private static readonly HashSet<string> OperadoresValidos =
            new(StringComparer.OrdinalIgnoreCase) { "subtrai", "sobreposicao" };

        /// <summary>
        /// Só "produto" e "frete" são aplicações conhecidas. Qualquer outra coisa
        /// (inclusive vazio, vindo de formulários antigos) cai para "produto", que é
        /// o comportamento de antes desta coluna existir.
        /// </summary>
        private static string NormalizarAplicacao(string? aplicacao)
            => string.Equals(aplicacao, "frete", StringComparison.OrdinalIgnoreCase) ? "frete" : "produto";

        /// <summary>
        /// Normaliza as regras vindas do formulário. Quando o cliente envia apenas
        /// Tipo/Valor — como o formulário atual faz — a lista fica vazia e é gerada
        /// uma regra equivalente aqui. Sem isso, editar uma promoção pelo formulário
        /// deixaria as regras antigas valendo e a alteração não teria efeito.
        /// Em caso de erro, <paramref name="Regras"/> volta vazia e o motivo vem em
        /// <paramref name="Erro"/>.
        /// </summary>
        private static (List<PromocaoRegra> Regras, string? Erro) ResolverRegras(CriarPromocaoDto dto)
        {
            if (dto.Regras is null || dto.Regras.Count == 0)
            {
                return (new List<PromocaoRegra>
                {
                    new() { Tipo = dto.Tipo, Operador = "subtrai", Valor = dto.Valor, Ordem = 0 }
                }, null);
            }

            var regras = new List<PromocaoRegra>();
            var ordem = 0;

            foreach (var r in dto.Regras)
            {
                var tipo = (r.Tipo ?? string.Empty).Trim().ToLowerInvariant();
                var operador = string.IsNullOrWhiteSpace(r.Operador) ? "subtrai" : r.Operador.Trim().ToLowerInvariant();

                if (!TiposDeRegraValidos.Contains(tipo))
                    return (new List<PromocaoRegra>(),
                        $"Tipo de regra inválido: '{r.Tipo}'. Use: {string.Join(", ", TiposDeRegraValidos)}.");

                if (!OperadoresValidos.Contains(operador))
                    return (new List<PromocaoRegra>(),
                        $"Operador de regra inválido: '{r.Operador}'. Use 'subtrai' ou 'sobreposicao'.");

                if (r.Valor < 0)
                    return (new List<PromocaoRegra>(), "O valor da regra não pode ser negativo.");

                if (tipo == "percentual" && r.Valor > 100)
                    return (new List<PromocaoRegra>(), "O percentual de uma regra não pode passar de 100%.");

                if (tipo == "frete_gratis" && !string.Equals(dto.Aplicacao, "frete", StringComparison.OrdinalIgnoreCase))
                    return (new List<PromocaoRegra>(),
                        "A regra 'frete_gratis' só pode ser usada em promoções aplicadas ao frete.");

                regras.Add(new PromocaoRegra
                {
                    Tipo = tipo,
                    Operador = operador,
                    Valor = r.Valor,
                    Ordem = ordem++
                });
            }

            if (regras.Count == 0)
                return (new List<PromocaoRegra>(), "Informe ao menos uma regra de desconto.");

            return (regras, null);
        }

        [HttpGet]
        public async Task<IActionResult> GetPromocoes()
        {
            var promocoes = await ComProdutos(_context.Promocoes)
                .OrderByDescending(p => p.DataFim ?? DateTime.MaxValue)
                .ThenByDescending(p => p.Id)
                .ToListAsync();

            return Ok(promocoes);
        }

        [HttpGet("ativas")]
        [AllowAnonymous]
        public async Task<IActionResult> GetPromocoesAtivas()
        {
            var agora = DateTime.UtcNow;
            var promocoes = await ComProdutos(_context.Promocoes)
                .Where(p => p.Ativa
                    && (p.DataInicio == null || p.DataInicio <= agora)
                    && (p.DataFim == null || p.DataFim >= agora))
                .OrderBy(p => p.Id)
                .ToListAsync();

            var resultado = promocoes.Select(p => new
            {
                p.Id,
                p.Titulo,
                p.Descricao,
                p.Tipo,
                p.Valor,
                p.DataInicio,
                p.DataFim,
                // A vitrine precisa distinguir desconto de preço de desconto de frete.
                // Sem este campo, uma promoção de frete grátis apareceria como
                // desconto no preço do produto.
                p.Aplicacao,
                Produtos = p.Produtos
                    // Promoção de frete não tem preço de produto a aplicar.
                    .Where(pp => string.Equals(p.Aplicacao, "produto", StringComparison.OrdinalIgnoreCase))
                    .Select(pp => new { pp.ProdutoId, pp.PrecoPromocional })
                    .ToList()
            });

            return Ok(resultado);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetPromocao(int id)
        {
            var promocao = await ComProdutos(_context.Promocoes)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (promocao == null) return NotFound();
            return Ok(promocao);
        }

        [HttpPost]
        public async Task<IActionResult> CreatePromocao([FromBody] CriarPromocaoDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Titulo))
                return BadRequest(new { message = "Informe o título da promoção." });

            var aplicacao = NormalizarAplicacao(dto.Aplicacao);

            // Frete grátis é uma promoção de frete, e uma promoção de frete não
            // depende de "desconto maior que zero" no preço do produto.
            var temRegrasInformadas = dto.Regras is { Count: > 0 };

            if (!temRegrasInformadas)
            {
                if (dto.Valor <= 0)
                    return BadRequest(new { message = "O valor do desconto deve ser maior que zero." });

                if (dto.Tipo != "percentual" && dto.Tipo != "valor")
                    return BadRequest(new { message = "Tipo de desconto inválido. Use 'percentual' ou 'valor'." });
            }

            var (regras, erroRegra) = ResolverRegras(dto);
            if (erroRegra != null) return BadRequest(new { message = erroRegra });

            var valorPrincipal = regras.FirstOrDefault(r => r.Tipo is "percentual" or "valor")?.Valor ?? dto.Valor;

            var promocao = new Promocao
            {
                Titulo = dto.Titulo.Trim(),
                Descricao = dto.Descricao?.Trim(),
                Tipo = dto.Tipo,
                Valor = dto.Tipo == "percentual" ? Math.Min(valorPrincipal, 100) : valorPrincipal,
                DataInicio = dto.DataInicio,
                DataFim = dto.DataFim,
                Ativa = dto.Ativa,
                Aplicacao = aplicacao
            };

            foreach (var regra in regras)
                promocao.Regras.Add(regra);

            foreach (var item in dto.Produtos
                .Where(x => x.ProdutoId > 0)
                .GroupBy(x => x.ProdutoId)
                .Select(g => g.First()))
            {
                promocao.Produtos.Add(new PromocaoProduto
                {
                    ProdutoId = item.ProdutoId,
                    PrecoPromocional = item.PrecoPromocional
                });
            }

            _context.Promocoes.Add(promocao);
            await _context.SaveChangesAsync();

            var resultado = await ComProdutos(_context.Promocoes)
                .FirstOrDefaultAsync(p => p.Id == promocao.Id);

            return CreatedAtAction(nameof(GetPromocao), new { id = promocao.Id }, resultado);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdatePromocao(int id, [FromBody] CriarPromocaoDto dto)
        {
            var promocao = await ComProdutos(_context.Promocoes)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (promocao == null) return NotFound();

            if (string.IsNullOrWhiteSpace(dto.Titulo))
                return BadRequest(new { message = "Informe o título da promoção." });

            var aplicacao = NormalizarAplicacao(dto.Aplicacao);
            var temRegrasInformadas = dto.Regras is { Count: > 0 };

            if (!temRegrasInformadas)
            {
                if (dto.Valor <= 0)
                    return BadRequest(new { message = "O valor do desconto deve ser maior que zero." });

                if (dto.Tipo != "percentual" && dto.Tipo != "valor")
                    return BadRequest(new { message = "Tipo de desconto inválido. Use 'percentual' ou 'valor'." });
            }

            var (regras, erroRegra) = ResolverRegras(dto);
            if (erroRegra != null) return BadRequest(new { message = erroRegra });

            var valorPrincipal = regras.FirstOrDefault(r => r.Tipo is "percentual" or "valor")?.Valor ?? dto.Valor;

            promocao.Titulo = dto.Titulo.Trim();
            promocao.Descricao = dto.Descricao?.Trim();
            promocao.Tipo = dto.Tipo;
            promocao.Valor = dto.Tipo == "percentual" ? Math.Min(valorPrincipal, 100) : valorPrincipal;
            promocao.DataInicio = dto.DataInicio;
            promocao.DataFim = dto.DataFim;
            promocao.Ativa = dto.Ativa;
            promocao.Aplicacao = aplicacao;

            // Substitui as regras em vez de somar: sem isto, editar a promoção uma
            // segunda vez deixaria a regra antiga valendo junto com a nova.
            _context.PromocoesRegra.RemoveRange(promocao.Regras);
            promocao.Regras.Clear();
            foreach (var regra in regras)
                promocao.Regras.Add(regra);

            var items = dto.Produtos
                .Where(x => x.ProdutoId > 0)
                .GroupBy(x => x.ProdutoId)
                .Select(g => g.First())
                .ToList();
            _context.PromocoesProduto.RemoveRange(promocao.Produtos);
            foreach (var item in items)
            {
                promocao.Produtos.Add(new PromocaoProduto
                {
                    ProdutoId = item.ProdutoId,
                    PrecoPromocional = item.PrecoPromocional
                });
            }

            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePromocao(int id)
        {
            var promocao = await _context.Promocoes.FindAsync(id);
            if (promocao == null) return NotFound();

            _context.Promocoes.Remove(promocao);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
