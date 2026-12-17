using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Middlewares
{
    public class TenantMiddleware
    {
        private readonly RequestDelegate _next;

        // Endpoints públicos da vitrine que devem ser acessíveis por slug
        // independentemente da sessão do usuário autenticado
        private static readonly string[] PublicStorefrontPaths = new[]
        {
            "/api/Configuracoes",
            "/api/Produtos/catalogo",
            "/api/Produtos/", // para /api/Produtos/{id}/imagem
            "/api/Categorias",
            "/api/Departamentos",
            "/api/Marcas",
            "/api/Promocoes",
            "/api/Banners",
            "/api/Upload/", // para imagens
            "/api/Configuracoes/seo",
            "/api/Configuracoes/filiais-publicas",
            "/api/Configuracoes/simular-frete",
            "/api/Pedidos/solicitacao-catalogo", // checkout público da vitrine
            "/api/Pedidos/cotacao", // cotação de frete/total no checkout
            "/api/Pagamentos", // pagamento com cartão (AllowAnonymous)
        };

        public TenantMiddleware(RequestDelegate next)
        {
            _next = next;
        }

        public async Task InvokeAsync(HttpContext context, AppDbContext db, ITenantContext tenant)
        {
            var slug = context.Request.Headers["X-Tenant-Slug"].FirstOrDefault();

            if (string.IsNullOrWhiteSpace(slug))
                slug = context.Request.Query["slug"].FirstOrDefault();

            if (!string.IsNullOrWhiteSpace(slug))
            {
                var empresa = await db.ConfiguracoesSistema
                    .AsNoTracking()
                    .IgnoreQueryFilters()
                    .FirstOrDefaultAsync(e => e.Slug == slug.Trim().ToLower() && e.Ativo);

                if (empresa != null)
                {
                    tenant.EmpresaId = empresa.Id;
                    tenant.Slug = empresa.Slug;
                }
            }
            else
            {
                var claim = context.User.FindFirst("EmpresaId")?.Value;
                if (int.TryParse(claim, out var empresaId) && empresaId > 0)
                    tenant.EmpresaId = empresaId;
            }

            // Validação de cross-tenant: só bloqueia se NÃO for endpoint público da vitrine
            // Endpoints [AllowAnonymous] da vitrine devem ser acessíveis por slug sempre
            var path = context.Request.Path.Value ?? "";
            var isPublicStorefront = PublicStorefrontPaths.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase));

            if (context.User.Identity?.IsAuthenticated == true && !isPublicStorefront)
            {
                var claim = context.User.FindFirst("EmpresaId")?.Value;
                if (int.TryParse(claim, out var tokenEmpresaId) && tokenEmpresaId != tenant.EmpresaId)
                {
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    await context.Response.WriteAsJsonAsync(new { message = "Sessão não autorizada para esta empresa." });
                    return;
                }
            }

            await _next(context);
        }
    }
}
