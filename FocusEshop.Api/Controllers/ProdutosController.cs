using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using System.Text;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ProdutosController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ProdutosController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<IActionResult> GetProdutos()
        {
            var produtos = await _context.Produtos
                .Include(p => p.Departamento)
                .Include(p => p.Categoria)
                .Include(p => p.SubCategoria)
                .Include(p => p.Marca)
                .Include(p => p.Variacoes.OrderBy(v => v.Ordem))
                .OrderBy(p => p.Nome)
                .ToListAsync();

            return Ok(produtos);
        }

        [HttpGet("catalogo")]
        [AllowAnonymous]
        public async Task<IActionResult> GetCatalogo()
        {
            var produtos = await _context.Produtos
                .Include(p => p.Departamento)
                .Include(p => p.Categoria)
                .Include(p => p.SubCategoria)
                .Include(p => p.Marca)
                .Include(p => p.Variacoes.Where(v => v.Ativo).OrderBy(v => v.Ordem))
                .Where(p => p.Ativo)
                .ToListAsync();

            var ordenados = produtos
                .OrderBy(p => p.SubCategoria != null ? p.SubCategoria.Ordem : 999)
                .ThenBy(p => p.Departamento != null ? p.Departamento.Ordem : 999)
                .ThenBy(p => p.Categoria != null ? p.Categoria.Ordem : 999)
                .ThenBy(p => p.Marca?.Nome ?? "")
                .ThenBy(p => p.Nome)
                .ToList();

            return Ok(ordenados);
        }

        [HttpPut("estoque")]
        public async Task<IActionResult> AjustarEstoque([FromBody] AjustarEstoqueDto dto)
        {
            if (dto.Itens == null || dto.Itens.Count == 0)
                return BadRequest(new { message = "Nenhum produto informado." });

            var ids = dto.Itens.Select(i => i.ProdutoId).Distinct().ToList();
            var produtos = await _context.Produtos
                .Where(p => ids.Contains(p.Id))
                .ToListAsync();

            var naoEncontrados = ids.Where(id => !produtos.Any(p => p.Id == id)).ToList();
            if (naoEncontrados.Any())
                return BadRequest(new { message = $"Produtos não encontrados: {string.Join(", ", naoEncontrados)}" });

            foreach (var item in dto.Itens)
            {
                var produto = produtos.First(p => p.Id == item.ProdutoId);
                if (item.Quantidade < 0)
                    return BadRequest(new { message = $"Quantidade inválida para o produto '{produto.Nome}'." });
                produto.Estoque = item.Quantidade;
            }

            await _context.SaveChangesAsync();
            return Ok(new { message = "Estoque atualizado com sucesso." });
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetProduto(int id)
        {
            var produto = await _context.Produtos
                .Include(p => p.Departamento)
                .Include(p => p.Categoria)
                .Include(p => p.SubCategoria)
                .Include(p => p.Marca)
                .Include(p => p.Variacoes.OrderBy(v => v.Ordem))
                .FirstOrDefaultAsync(p => p.Id == id);
            if (produto == null) return NotFound();
            return Ok(produto);
        }

        [HttpGet("{id}/imagem")]
        [AllowAnonymous]
        [ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
        public async Task<IActionResult> GetProdutoImagem(int id)
        {
            var produto = await _context.Produtos.FindAsync(id);
            if (produto == null) return NotFound();
            if (produto.ImagemBytes == null || produto.ImagemContentType == null) return NotFound();

            return File(produto.ImagemBytes, produto.ImagemContentType);
        }

        [HttpPost("{id}/imagem")]
        public async Task<IActionResult> UploadProdutoImagem(int id, IFormFile file)
        {
            var produto = await _context.Produtos.FindAsync(id);
            if (produto == null) return NotFound();

            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Arquivo não enviado." });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (ext != ".jpg" && ext != ".jpeg" && ext != ".png")
                return BadRequest(new { message = "Apenas arquivos JPG e PNG são permitidos." });

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);

            produto.ImagemBytes = ms.ToArray();
            produto.ImagemContentType = ext switch
            {
                ".jpg" or ".jpeg" => "image/jpeg",
                ".png" => "image/png",
                _ => "application/octet-stream"
            };
            produto.ImagemUrl = null;

            await _context.SaveChangesAsync();
            return Ok(new { message = "Imagem salva com sucesso." });
        }

        [HttpPost]
        public async Task<IActionResult> CreateProduto([FromBody] Produto dto)
        {
            var produto = new Produto
            {
                Nome = dto.Nome,
                PesoUnidade = dto.PesoUnidade,
                CodigoERP = dto.CodigoERP,
                DepartamentoId = dto.DepartamentoId,
                CategoriaId = dto.CategoriaId,
                SubCategoriaId = dto.SubCategoriaId,
                MarcaId = dto.MarcaId,
                PrecoVarejo = dto.PrecoVarejo,
                PrecoCusto = dto.PrecoCusto,
                PrecoAtacado = dto.PrecoAtacado,
                QuantidadeMinimaAtacado = dto.QuantidadeMinimaAtacado <= 0 ? 5 : dto.QuantidadeMinimaAtacado,
                VendidoAGranel = dto.VendidoAGranel,
                Embalagem = dto.Embalagem,
                UnidadeVenda = dto.UnidadeVenda,
                DetalhesJson = dto.DetalhesJson,
                Descricao = dto.Descricao,
                ImagensJson = dto.ImagensJson,
                ImagemUrl = dto.ImagemUrl,
                Ativo = dto.Ativo,
                Destaque = dto.Destaque,
                ValorFrete = dto.ValorFrete
            };

            produto.Variacoes = NormalizarVariacoes(dto.Variacoes);

            _context.Produtos.Add(produto);
            await _context.SaveChangesAsync();

            return CreatedAtAction(nameof(GetProduto), new { id = produto.Id }, produto);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateProduto(int id, [FromBody] Produto dto)
        {
            var produto = await _context.Produtos.FindAsync(id);
            if (produto == null) return NotFound();

            produto.Nome = dto.Nome;
            produto.PesoUnidade = dto.PesoUnidade;
            produto.CodigoERP = dto.CodigoERP;
            produto.DepartamentoId = dto.DepartamentoId;
            produto.CategoriaId = dto.CategoriaId;
            produto.SubCategoriaId = dto.SubCategoriaId;
            produto.MarcaId = dto.MarcaId;
            produto.PrecoVarejo = dto.PrecoVarejo;
            produto.PrecoCusto = dto.PrecoCusto;
            produto.PrecoAtacado = dto.PrecoAtacado;
            produto.QuantidadeMinimaAtacado = dto.QuantidadeMinimaAtacado <= 0 ? 5 : dto.QuantidadeMinimaAtacado;
            produto.VendidoAGranel = dto.VendidoAGranel;
            produto.Embalagem = dto.Embalagem;
            produto.UnidadeVenda = dto.UnidadeVenda;
            produto.DetalhesJson = dto.DetalhesJson;
            produto.Descricao = dto.Descricao;
            produto.ImagensJson = dto.ImagensJson;
            produto.ImagemUrl = dto.ImagemUrl;
            produto.Ativo = dto.Ativo;
            produto.Destaque = dto.Destaque;
            produto.ValorFrete = dto.ValorFrete;

            if (dto.Variacoes != null)
                await SincronizarVariacoesAsync(produto.Id, dto.Variacoes);

            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpPost("importar")]
        public async Task<IActionResult> Importar(IFormFile arquivo)
        {
            if (arquivo == null || arquivo.Length == 0)
                return BadRequest(new { message = "Selecione um arquivo .sql para importar." });

            if (!arquivo.FileName.EndsWith(".sql", StringComparison.OrdinalIgnoreCase))
                return BadRequest(new { message = "O arquivo deve ter extensão .sql." });

            if (arquivo.Length > 50 * 1024 * 1024)
                return BadRequest(new { message = "Arquivo muito grande (máximo 50 MB)." });

            string conteudo;
            using (var reader = new StreamReader(arquivo.OpenReadStream(), Encoding.UTF8, true))
                conteudo = await reader.ReadToEndAsync();

            var registros = ProdutosImportacaoParser.Parse(conteudo);

            if (registros.Count == 0)
                return BadRequest(new { message = "Nenhum registro INSERT INTO tb_produtos_crm encontrado no arquivo. Exporte a tabela tb_produtos_crm com os dados (formato INSERT SQL)." });

            var codigos = registros
                .Select(r => r.CodigoErp?.Trim())
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Distinct()
                .ToList();

            var existentes = await _context.Produtos
                .Where(p => p.CodigoERP != "" && codigos.Contains(p.CodigoERP))
                .ToListAsync();

            var porCodigo = existentes
                .GroupBy(p => p.CodigoERP)
                .ToDictionary(g => g.Key, g => g.First());

            int importados = 0, atualizados = 0, erros = 0;

            foreach (var r in registros)
            {
                var codigo = r.CodigoErp?.Trim();
                if (string.IsNullOrWhiteSpace(codigo))
                {
                    erros++;
                    continue;
                }

                var nome = string.IsNullOrWhiteSpace(r.Nome) ? codigo : r.Nome.Trim();
                if (nome.Length > 150) nome = nome[..150];

                var embalagem = r.UnidadesPorCaixa > 0 ? $"{r.UnidadesPorCaixa:0.##} un/caixa" : null;

                if (porCodigo.TryGetValue(codigo, out var produto))
                {
                    produto.Nome = nome;
                    produto.PesoUnidade = r.PesoUnidade;
                    produto.PrecoVarejo = r.PrecoVarejo;
                    produto.PrecoAtacado = r.PrecoAtacado;
                    produto.Estoque = r.EstoqueFiscalSefaz;
                    produto.Embalagem = embalagem;
                    produto.UnidadeVenda = r.UnidadeVenda;
                    produto.Ativo = r.Ativo;
                    produto.ValorFrete = r.ValorFrete;
                    produto.VendidoAGranel = r.VendidoAGranel;
                    atualizados++;
                }
                else
                {
                    _context.Produtos.Add(new Produto
                    {
                        Nome = nome,
                        CodigoERP = codigo,
                        PesoUnidade = r.PesoUnidade,
                        PrecoVarejo = r.PrecoVarejo,
                        PrecoAtacado = r.PrecoAtacado,
                        Estoque = r.EstoqueFiscalSefaz,
                        Embalagem = embalagem,
                        UnidadeVenda = r.UnidadeVenda,
                        Ativo = r.Ativo,
                        ValorFrete = r.ValorFrete,
                        VendidoAGranel = r.VendidoAGranel
                    });
                    importados++;
                }
            }

            await _context.SaveChangesAsync();

            return Ok(new
            {
                message = $"{importados} produto(s) importado(s) e {atualizados} atualizado(s).",
                importados,
                atualizados,
                erros
            });
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteProduto(int id)
        {
            var produto = await _context.Produtos.FindAsync(id);
            if (produto == null) return NotFound();

            _context.Produtos.Remove(produto);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        /// <summary>
        /// Converte as variações enviadas no cadastro para entidades novas,
        /// descartando linhas sem nome e fixando a ordem pela posição na lista.
        /// </summary>
        private static List<ProdutoVariacao> NormalizarVariacoes(IEnumerable<ProdutoVariacao>? variacoes)
        {
            return (variacoes ?? Enumerable.Empty<ProdutoVariacao>())
                .Where(v => !string.IsNullOrWhiteSpace(v.Nome))
                .Select((v, i) => new ProdutoVariacao
                {
                    Nome = v.Nome.Trim(),
                    CodigoERP = v.CodigoERP?.Trim() ?? string.Empty,
                    PrecoVarejo = v.PrecoVarejo,
                    PrecoAtacado = v.PrecoAtacado,
                    Estoque = v.Estoque,
                    Ordem = i,
                    Ativo = v.Ativo
                })
                .ToList();
        }

        /// <summary>
        /// Espelha no banco a lista de variações que veio da tela: atualiza as
        /// existentes, cria as novas e remove as que sumiram. A lista enviada é
        /// a fonte da verdade - sem isso, remover uma variação na tela não
        /// apagaria nada e ela voltaria no próximo carregamento.
        /// </summary>
        private async Task SincronizarVariacoesAsync(int produtoId, IEnumerable<ProdutoVariacao> variacoes)
        {
            var existentes = await _context.ProdutoVariacoes
                .Where(v => v.ProdutoId == produtoId)
                .ToListAsync();

            var mantidas = new HashSet<int>();
            var posicao = 0;

            foreach (var v in variacoes.Where(v => !string.IsNullOrWhiteSpace(v.Nome)))
            {
                ProdutoVariacao alvo;
                if (v.Id > 0)
                {
                    var existente = existentes.FirstOrDefault(e => e.Id == v.Id);
                    if (existente == null) continue;
                    alvo = existente;
                    mantidas.Add(existente.Id);
                }
                else
                {
                    alvo = new ProdutoVariacao { ProdutoId = produtoId };
                    _context.ProdutoVariacoes.Add(alvo);
                }

                alvo.Nome = v.Nome.Trim();
                alvo.CodigoERP = v.CodigoERP?.Trim() ?? string.Empty;
                alvo.PrecoVarejo = v.PrecoVarejo;
                alvo.PrecoAtacado = v.PrecoAtacado;
                alvo.Estoque = v.Estoque;
                alvo.Ordem = posicao++;
                alvo.Ativo = v.Ativo;
            }

            var removidas = existentes.Where(e => !mantidas.Contains(e.Id)).ToList();
            _context.ProdutoVariacoes.RemoveRange(removidas);
        }
    }
}
