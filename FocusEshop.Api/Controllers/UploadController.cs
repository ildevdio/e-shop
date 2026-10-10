using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using System.IO.Compression;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class UploadController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly ITenantContext _tenant;
        private readonly IWebHostEnvironment _env;

        public UploadController(AppDbContext context, ITenantContext tenant, IWebHostEnvironment env)
        {
            _context = context;
            _tenant = tenant;
            _env = env;
        }

        [HttpPost("imagem")]
        public async Task<IActionResult> UploadImagem(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Arquivo não enviado." });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (ext != ".jpg" && ext != ".jpeg" && ext != ".png")
                return BadRequest(new { message = "Apenas arquivos JPG e PNG são permitidos." });

            var contentType = ext switch
            {
                ".jpg" or ".jpeg" => "image/jpeg",
                ".png" => "image/png",
                _ => "application/octet-stream"
            };

            var nomeArquivo = await SalvarNoBanco(file, ext, contentType);
            var url = $"/api/Upload/{nomeArquivo}";
            return Ok(new { url });
        }

        /// <summary>
        /// Upload em massa de fotos via arquivo ZIP.
        ///
        /// Estrutura esperada dentro do ZIP:
        /// - Produtos/  -> arquivos nomeados com o CodigoERP do produto (ex: 12345.jpg)
        /// - Marcas/    -> arquivos nomeados com o Nome da marca (ex: Minha Marca.png)
        /// - Departamentos/ -> arquivos nomeados com o Nome do departamento (ex: Hortifruti.jpg)
        ///
        /// Extensões permitidas: .jpg, .jpeg, .png
        /// </summary>
        [HttpPost("massa")]
        [RequestSizeLimit(200_000_000)] // 200 MB
        public async Task<IActionResult> UploadMassa(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Arquivo ZIP não enviado." });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (ext != ".zip")
                return BadRequest(new { message = "Apenas arquivos ZIP são permitidos." });

            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);
            ms.Position = 0;

            using var archive = new ZipArchive(ms, ZipArchiveMode.Read);

            // Carrega todas as entidades do tenant atual para matching em memória
            var produtos = await _context.Produtos
                .Where(p => p.EmpresaId == _tenant.EmpresaId && p.CodigoERP != null)
                .ToDictionaryAsync(p => p.CodigoERP!.Trim().ToLowerInvariant());

            var marcas = await _context.Marcas
                .Where(m => m.EmpresaId == _tenant.EmpresaId)
                .ToDictionaryAsync(m => m.Nome.Trim().ToLowerInvariant());

            var departamentos = await _context.Departamentos
                .Where(d => d.EmpresaId == _tenant.EmpresaId)
                .ToDictionaryAsync(d => d.Nome.Trim().ToLowerInvariant());

            int processados = 0, produtosAtualizados = 0, marcasAtualizadas = 0, deptosAtualizados = 0;
            var erros = new List<string>();

            foreach (var entry in archive.Entries)
            {
                if (entry.Length == 0 || string.IsNullOrWhiteSpace(entry.Name))
                    continue;

                var nomeArquivo = Path.GetFileName(entry.Name);
                var extArquivo = Path.GetExtension(nomeArquivo).ToLowerInvariant();

                if (extArquivo != ".jpg" && extArquivo != ".jpeg" && extArquivo != ".png")
                {
                    erros.Add($"{entry.Name}: extensão não permitida (apenas JPG/PNG)");
                    continue;
                }

                var contentType = extArquivo switch
                {
                    ".jpg" or ".jpeg" => "image/jpeg",
                    ".png" => "image/png",
                    _ => "application/octet-stream"
                };

                using var entryStream = entry.Open();
                using var imgMs = new MemoryStream();
                await entryStream.CopyToAsync(imgMs);
                var bytes = imgMs.ToArray();

                if (bytes.Length == 0)
                {
                    erros.Add($"{entry.Name}: arquivo vazio");
                    continue;
                }

                // Determina a pasta (primeiro segmento do caminho)
                var partes = entry.FullName.Split(['/', '\\'], StringSplitOptions.RemoveEmptyEntries);
                if (partes.Length < 2)
                {
                    erros.Add($"{entry.Name}: arquivo deve estar dentro de uma pasta (Produtos/, Marcas/ ou Departamentos/)");
                    continue;
                }

                var pasta = partes[0].ToLowerInvariant();
                var nomeSemExt = Path.GetFileNameWithoutExtension(nomeArquivo).Trim();

                try
                {
                    if (pasta == "produtos")
                    {
                        var chave = nomeSemExt.ToLowerInvariant();
                        if (produtos.TryGetValue(chave, out var produto))
                        {
                            produto.ImagemBytes = bytes;
                            produto.ImagemContentType = contentType;
                            produto.ImagemUrl = null;
                            produtosAtualizados++;
                            processados++;
                        }
                        else
                        {
                            erros.Add($"{entry.Name}: produto com CodigoERP '{nomeSemExt}' não encontrado");
                        }
                    }
                    else if (pasta == "marcas")
                    {
                        var chave = nomeSemExt.ToLowerInvariant();
                        if (marcas.TryGetValue(chave, out var marca))
                        {
                            marca.ImagemBytes = bytes;
                            marca.ImagemContentType = contentType;
                            marca.ImagemUrl = null;
                            marcasAtualizadas++;
                            processados++;
                        }
                        else
                        {
                            erros.Add($"{entry.Name}: marca com nome '{nomeSemExt}' não encontrada");
                        }
                    }
                    else if (pasta == "departamentos")
                    {
                        var chave = nomeSemExt.ToLowerInvariant();
                        if (departamentos.TryGetValue(chave, out var depto))
                        {
                            depto.FotoBytes = bytes;
                            depto.FotoContentType = contentType;
                            depto.FotoUrl = null;
                            deptosAtualizados++;
                            processados++;
                        }
                        else
                        {
                            erros.Add($"{entry.Name}: departamento com nome '{nomeSemExt}' não encontrado");
                        }
                    }
                    else
                    {
                        erros.Add($"{entry.Name}: pasta '{partes[0]}' não reconhecida (use Produtos, Marcas ou Departamentos)");
                    }
                }
                catch (Exception ex)
                {
                    erros.Add($"{entry.Name}: {ex.Message}");
                }
            }

            if (processados > 0)
            {
                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                message = $"Upload em massa concluído. {processados} arquivo(s) processado(s).",
                processados,
                produtosAtualizados,
                marcasAtualizadas,
                deptosAtualizados,
                erros
            });
        }

        /// <summary>
        /// Vídeo da página de vendas (banner em vídeo).
        /// ...
        /// </summary>
        [HttpPost("arquivo")]
        public async Task<IActionResult> UploadArquivo(IFormFile file)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Arquivo não enviado." });

            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (ext != ".mp4" && ext != ".webm" && ext != ".mov")
                return BadRequest(new { message = "Apenas vídeos MP4, WEBM ou MOV são permitidos aqui." });

            var contentType = ext switch
            {
                ".mp4" => "video/mp4",
                ".webm" => "video/webm",
                ".mov" => "video/quicktime",
                _ => "application/octet-stream"
            };

            var nomeArquivo = await SalvarNoBanco(file, ext, contentType);
            var url = $"/api/Upload/{nomeArquivo}";
            return Ok(new { url, nomeOriginal = file.FileName, tamanho = file.Length });
        }

        private async Task<string> SalvarNoBanco(IFormFile file, string ext, string contentType)
        {
            using var ms = new MemoryStream();
            await file.CopyToAsync(ms);

            var nomeArquivo = $"{Guid.NewGuid()}{ext}";
            var upload = new ArquivoUpload
            {
                EmpresaId = _tenant.EmpresaId,
                FileName = nomeArquivo,
                ContentType = contentType,
                Conteudo = ms.ToArray()
            };

            _context.ArquivosUpload.Add(upload);
            await _context.SaveChangesAsync();

            // Remove arquivo legado em disco (se existir) para não acumular no container
            var caminhoLegado = Path.Combine(GetUploadsDir(), nomeArquivo);
            if (System.IO.File.Exists(caminhoLegado))
                System.IO.File.Delete(caminhoLegado);

            return nomeArquivo;
        }

        [HttpGet("{fileName}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetImagem(string fileName)
        {
            var arquivo = await _context.ArquivosUpload
                .IgnoreQueryFilters()
                .AsNoTracking()
                .FirstOrDefaultAsync(a => a.FileName == fileName);

            if (arquivo != null && arquivo.Conteudo.Length > 0)
            {
                var contentType = arquivo.ContentType ?? ContentTypePorExtensao(fileName);
                return File(arquivo.Conteudo, contentType);
            }

            // Fallback: arquivos legados gravados em disco antes do armazenamento em banco
            var uploadsDir = GetUploadsDir();
            var caminho = Path.GetFullPath(Path.Combine(uploadsDir, fileName));

            // O nome vem da rota — ou seja, do cliente. Sem esta checagem, um ".."
            // no nome faz o Path.Combine escapar de wwwroot/uploads e o File
            // servir qualquer arquivo do container, incluindo appsettings.json
            // (JWT_KEY, connection string, MASTER_PASSWORD).
            if (!EstaDentroDe(uploadsDir, caminho) || !System.IO.File.Exists(caminho))
                return NotFound();

            return PhysicalFile(caminho, ContentTypePorExtensao(fileName));
        }

        /// <summary>
        /// Confere que o caminho resolvido continua dentro de <paramref name="raiz"/>.
        /// <see cref="Path.GetFullPath(string)"/> já resolve ".." e segmentos
        /// redundantes, então comparar os prefixos absolutos basta.
        /// </summary>
        private static bool EstaDentroDe(string raiz, string caminho)
        {
            var baseAbsoluta = Path.GetFullPath(raiz);
            return caminho.StartsWith(
                baseAbsoluta.TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar,
                StringComparison.OrdinalIgnoreCase);
        }

        private string GetUploadsDir()
        {
            return Path.Combine(
                _env.WebRootPath ?? Path.Combine(_env.ContentRootPath, "wwwroot"),
                "uploads"
            );
        }

        private static string ContentTypePorExtensao(string fileName)
        {
            return Path.GetExtension(fileName).ToLowerInvariant() switch
            {
                ".jpg" or ".jpeg" => "image/jpeg",
                ".png" => "image/png",
                ".mp4" => "video/mp4",
                ".webm" => "video/webm",
                ".mov" => "video/quicktime",
                _ => "application/octet-stream",
            };
        }
    }
}
