using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;
using FocusEshop.Api.Services;

namespace FocusEshop.Api.Data
{
    public class AppDbContextFactory : IDesignTimeDbContextFactory<AppDbContext>
    {
        public AppDbContext CreateDbContext(string[] args)
        {
            var configuration = new ConfigurationBuilder()
                .SetBasePath(Directory.GetCurrentDirectory())
                // optional: true porque a configuração versionada não tem mais
                // connection string — ela é segredo e vive em variável de
                // ambiente. Marcar como obrigatória quebrava o `dotnet ef`
                // justamente nos casos em que o arquivo existe.
                .AddJsonFile("appsettings.json", optional: true)
                .AddJsonFile("appsettings.Development.json", optional: true)
                .AddEnvironmentVariables()
                .Build();

            // Mesma precedência do Program.cs, pela mesma variável. Sem isto, o
            // app lia DB_CONNECTION_STRING e a ferramenta lia
            // ConnectionStrings__DefaultConnection: dois jeitos de configurar a
            // mesma coisa, e o erro só aparecia na hora de gerar migração.
            var connectionString = Environment.GetEnvironmentVariable("DB_CONNECTION_STRING")
                ?? configuration.GetConnectionString("DefaultConnection")
                ?? throw new InvalidOperationException(
                    "DB_CONNECTION_STRING is not configured (needed by the EF design-time tooling).");

            var optionsBuilder = new DbContextOptionsBuilder<AppDbContext>();
            optionsBuilder.UseNpgsql(connectionString);

            return new AppDbContext(optionsBuilder.Options, new TenantContext());
        }
    }
}
