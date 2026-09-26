using FocusEshop.Api.Controllers;
using FocusEshop.Api.Models;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Ambiente com raiz temporária, para o fallback em disco do
    /// <c>UploadController</c> ter um diretório de verdade para procurar.
    /// </summary>
    internal sealed class AmbienteFake : IWebHostEnvironment
    {
        public AmbienteFake(string? raiz = null)
        {
            ContentRootPath = raiz ?? Path.Combine(Path.GetTempPath(), "focus-upload");
            WebRootPath = Path.Combine(ContentRootPath, "wwwroot");
        }

        public string WebRootPath { get; set; }
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "FocusEshop.Api.Tests";
        public string ContentRootPath { get; set; }
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    /// <summary>
    /// Leitura de arquivo enviado por GET /api/Upload/{fileName}.
    ///
    /// A leitura é anônima por necessidade — a vitrine mostra produto e vídeo sem
    /// sessão — mas o nome do arquivo vem da rota, e a rota é controlada pelo
    /// cliente. O teste trava a garantia de que um nome de arquivo não escapa de
    /// wwwroot/uploads no fallback em disco.
    /// </summary>
    public class UploadControllerLeituraTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly string _raiz;
        private readonly UploadController _controller;

        public UploadControllerLeituraTests()
        {
            _raiz = Path.Combine(Path.GetTempPath(), "focus-upload-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(Path.Combine(_raiz, "wwwroot", "uploads"));

            // Um "segredo" ao lado de uploads/: é o que o traversal tentaria alcançar.
            File.WriteAllText(Path.Combine(_raiz, "wwwroot", "appsettings.json"), "{ \"segredo\": true }");
            File.WriteAllText(Path.Combine(_raiz, "wwwroot", "uploads", "legado.png"), "imagem");

            _controller = new UploadController(_ctx.Db, _ctx.Tenant, new AmbienteFake(_raiz));
        }

        private void SeedNoBanco(string fileName, string conteudo) => _ctx.Seed(
            new ArquivoUpload
            {
                EmpresaId = 1,
                FileName = fileName,
                ContentType = "image/png",
                Conteudo = System.Text.Encoding.UTF8.GetBytes(conteudo)
            });

        [Fact]
        public async Task Arquivo_No_Banco_E_Devolvido_Com_Os_Bytes()
        {
            SeedNoBanco("abc-123.png", "conteudo-do-banco");

            var resultado = await _controller.GetImagem("abc-123.png");

            var arquivo = Assert.IsType<FileContentResult>(resultado);
            Assert.Equal("image/png", arquivo.ContentType);
            Assert.Equal("conteudo-do-banco", System.Text.Encoding.UTF8.GetString(arquivo.FileContents));
        }

        [Fact]
        public async Task Arquivo_Legado_Em_Disco_Ainda_E_Servido()
        {
            // O fallback em disco existe para os arquivos gravados antes da
            // migração para o banco; remover o caminho quebraria esses arquivos.
            var resultado = await _controller.GetImagem("legado.png");

            var arquivo = Assert.IsType<PhysicalFileResult>(resultado);
            Assert.Equal("image/png", arquivo.ContentType);
            Assert.Equal(
                Path.GetFullPath(Path.Combine(_raiz, "wwwroot", "uploads", "legado.png")),
                Path.GetFullPath(arquivo.FileName));
        }

        [Theory]
        [InlineData("../appsettings.json")]
        [InlineData("..\\appsettings.json")]
        [InlineData("../../FocusEshop.Api/appsettings.json")]
        [InlineData("sub/../appsettings.json")]
        [InlineData("..")]
        [InlineData(".")]
        public async Task Nome_De_Arquivo_Nao_Escapa_Da_Pasta_Uploads(string malicioso)
        {
            // Sem a contenção, estes nomes serviam appsettings.json — que carrega
            // JWT_KEY, a connection string do banco e a senha mestre.
            var resultado = await _controller.GetImagem(malicioso);

            Assert.IsType<NotFoundResult>(resultado);
        }

        [Fact]
        public async Task Arquivo_Inexistente_Retorna_404()
        {
            var resultado = await _controller.GetImagem("nao-existe.png");

            Assert.IsType<NotFoundResult>(resultado);
        }

        public void Dispose()
        {
            _ctx.Dispose();
            try { Directory.Delete(_raiz, recursive: true); } catch { /* best effort */ }
        }
    }

    /// <summary>
    /// Lista de extensões aceitas no envio.
    ///
    /// A razão de o teste existir: <c>GET /api/Upload/{fileName}</c> é anônimo e
    /// não checa tenant — o que entra ali é público para quem tiver o link. Um
    /// endpoint que aceita "qualquer arquivo" transformaria isso em publicação de
    /// documento por link.
    /// </summary>
    public class UploadControllerEnvioTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();
        private readonly UploadController _controller;

        public UploadControllerEnvioTests()
            => _controller = new UploadController(_ctx.Db, _ctx.Tenant, new AmbienteFake());

        private static IFormFile Arquivo(string nome)
            => new FormFile(new MemoryStream(new byte[] { 1, 2, 3 }), 0, 3, "file", nome);

        private List<ArquivoUpload> Salvos => _ctx.Db.ArquivosUpload.IgnoreQueryFilters().ToList();

        [Theory]
        [InlineData("banner.mp4")]
        [InlineData("banner.webm")]
        [InlineData("banner.mov")]
        [InlineData("BANNER.MP4")] // a checagem é sobre a extensão, não sobre o nome
        public async Task Video_E_Aceito_Pelo_Endpoint_De_Arquivo(string nome)
        {
            var resultado = await _controller.UploadArquivo(Arquivo(nome));

            Assert.IsType<OkObjectResult>(resultado);
            var salvo = Assert.Single(Salvos);
            Assert.EndsWith(nome[(nome.LastIndexOf('.') + 1)..].ToLowerInvariant(), salvo.FileName);
        }

        [Theory]
        [InlineData("contrato.pdf")]
        [InlineData("nota-fiscal.xml")]
        [InlineData("planilha.xlsx")]
        [InlineData("malware.exe")]
        [InlineData("foto.png")] // imagem tem endpoint próprio
        [InlineData("sem-extensao")]
        public async Task Arquivo_Que_Nao_E_Video_E_Recusado(string nome)
        {
            var resultado = await _controller.UploadArquivo(Arquivo(nome));

            var bad = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("vídeos", bad.Value!.ToString());
            Assert.Empty(Salvos);
        }

        [Fact]
        public async Task Imagem_Continua_Indo_Pelo_Endpoint_De_Imagem()
        {
            var resultado = await _controller.UploadImagem(Arquivo("logo.png"));

            Assert.IsType<OkObjectResult>(resultado);
            Assert.Single(Salvos);
        }

        [Theory]
        [InlineData("malware.exe")]
        [InlineData("script.sh")]
        [InlineData("pagina.php")]
        public async Task Imagem_De_Nao_Imagem_E_Recusada(string nome)
        {
            var resultado = await _controller.UploadImagem(Arquivo(nome));

            var bad = Assert.IsType<BadRequestObjectResult>(resultado);
            Assert.Contains("JPG", bad.Value!.ToString());
            Assert.Empty(Salvos);
        }

        [Fact]
        public async Task Envio_Vazio_E_Recusado_Em_Ambos_Os_Endpoints()
        {
            var vazio = new FormFile(new MemoryStream(), 0, 0, "file", "vazio.mp4");

            Assert.IsType<BadRequestObjectResult>(await _controller.UploadArquivo(vazio));
            Assert.IsType<BadRequestObjectResult>(await _controller.UploadImagem(vazio));
            Assert.Empty(Salvos);
        }

        public void Dispose() => _ctx.Dispose();
    }
}
