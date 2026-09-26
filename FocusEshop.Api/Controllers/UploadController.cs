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
        /// Vídeo da página de vendas (banner em vídeo).
        ///
        /// A lista é fechada de propósito. Este endpoint não valida autorização
        /// por arquivo: o que entra aqui é lido por qualquer pessoa que tenha a
        /// URL, sem sessão e sem checar a loja. Aceitar "qualquer arquivo" faria
        /// dele um caminho para publicar documento por link — e documento vaza
        /// justamente por link. Cada novo tipo de arquivo que precise ser aceito
        /// ganha um endpoint com a sua própria lista, e aí sim com checagem de
        /// sessão e de tenant na leitura.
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
