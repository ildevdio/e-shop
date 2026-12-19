using FocusEshop.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Fumaça dos seeds de demonstração. Eles são longos e cheios de ids
    /// encadeados entre entidades (dicionários de produto/cliente/setor,
    /// índices de pedido, tabelas do Seq), então um nome errado ou um índice
    /// fora da lista só apareceria ao subir um ambiente novo. Aqui cada seed
    /// roda por inteiro num banco em memória, e as entidades novas são
    /// conferidas uma a uma.
    /// </summary>
    public class DemoSeedTests : IDisposable
    {
        private readonly ContextoTeste _ctx = new();

        public void Dispose() => _ctx.Dispose();

        /// <summary>
        /// Os seeds assumem banco virgem (ids explícitos a partir do maior id
        /// existente), mas o contexto de teste nasce com os dados de
        /// OnModelCreating. Limpar tudo pelas entidades do modelo evita
        /// colisão de chave primária no provedor em memória.
        /// </summary>
        private void Limpar()
        {
            var db = _ctx.Db;
            var ignorarFiltros = typeof(EntityFrameworkQueryableExtensions)
                .GetMethods()
                .First(m => m.Name == nameof(EntityFrameworkQueryableExtensions.IgnoreQueryFilters) && m.IsGenericMethod && m.GetParameters().Length == 1);

            foreach (var tipo in db.Model.GetEntityTypes().Select(e => e.ClrType).Distinct().ToList())
            {
                var set = (IQueryable)db.GetType()
                    .GetMethod(nameof(DbContext.Set), Type.EmptyTypes)!
                    .MakeGenericMethod(tipo)
                    .Invoke(db, null)!;
                // Sem IgnoreQueryFilters as linhas de outras empresas ficariam
                // escondidas e colidiriam com os ids explícitos do seed.
                var semFiltro = (IQueryable)ignorarFiltros.MakeGenericMethod(tipo).Invoke(null, new object[] { set })!;
                db.RemoveRange(semFiltro.Cast<object>().ToList());
            }
            db.SaveChanges();
            db.ChangeTracker.Clear();
        }

        private async Task<AppDbContext> Semear(Func<AppDbContext, Task> seed)
        {
            Limpar();
            try
            {
                await seed(_ctx.Db);
            }
            catch
            {
                var duplicados = _ctx.Db.ChangeTracker.Entries()
                    .Where(e => e.State == EntityState.Added)
                    .GroupBy(e => e.Metadata.Name + "|" + string.Join(",", e.Metadata.FindPrimaryKey()!.Properties.Select(p => e.Property(p.Name).CurrentValue)))
                    .Where(g => g.Count() > 1)
                    .Select(g => g.Key)
                    .ToList();
                throw new InvalidOperationException("Ids duplicados no seed: " + string.Join("; ", duplicados));
            }
            _ctx.Db.ChangeTracker.Clear();
            return _ctx.Db;
        }

        [Fact]
        public async Task NaturalStore_preenche_catalogo_e_operacao()
        {
            var db = await Semear(DemoSeedNaturalStore.SeedAsync);

            Assert.True(await db.ConfiguracoesSistema.IgnoreQueryFilters().AnyAsync(c => c.Slug == "naturalstore"));
            Assert.NotEmpty(await db.ProdutoVariacoes.ToListAsync());
            Assert.NotEmpty(await db.AvaliacoesProduto.ToListAsync());
            Assert.NotEmpty(await db.Setores.ToListAsync());
            Assert.NotEmpty(await db.MeiosPagamento.ToListAsync());
            Assert.NotEmpty(await db.RegioesFrete.ToListAsync());
            Assert.NotEmpty(await db.Avisos.ToListAsync());
            Assert.NotEmpty(await db.Enquetes.ToListAsync());
            Assert.NotEmpty(await db.VotosEnquete.ToListAsync());
            Assert.NotEmpty(await db.Notificacoes.ToListAsync());
            Assert.NotEmpty(await db.Titulos.ToListAsync());
            Assert.NotEmpty(await db.Parcelas.ToListAsync());
            Assert.NotEmpty(await db.Carrinhos.ToListAsync());
            Assert.NotEmpty(await db.LembretesCarrinho.ToListAsync());
            Assert.NotEmpty(await db.Consentimentos.ToListAsync());
            Assert.NotEmpty(await db.SolicitacoesTitular.ToListAsync());
            Assert.NotEmpty(await db.SugestoesBloqueioCliente.ToListAsync());
            Assert.NotEmpty(await db.TentativasPagamento.ToListAsync());
            Assert.NotEmpty(await db.TrabalhosImpressao.ToListAsync());
            Assert.NotEmpty(await db.Prospects.ToListAsync());
            Assert.NotEmpty(await db.PromocoesRegra.ToListAsync());
            Assert.NotEmpty(await db.CupomProdutos.ToListAsync());
            Assert.NotEmpty(await db.CupomClientes.ToListAsync());

            // Todo UsuarioSetor precisa apontar para um setor da própria empresa.
            var empresaId = await db.ConfiguracoesSistema.IgnoreQueryFilters()
                .Where(c => c.Slug == "naturalstore").Select(c => c.Id).SingleAsync();
            var setoresDaEmpresa = await db.Setores.Where(s => s.EmpresaId == empresaId).Select(s => s.Id).ToListAsync();
            var setoresUsados = await db.UsuarioSetores.Select(us => us.SetorId).Distinct().ToListAsync();
            Assert.All(setoresUsados, id => Assert.Contains(id, setoresDaEmpresa));
        }

        [Fact]
        public async Task Encanto_preenche_catalogo_e_operacao()
        {
            var db = await Semear(DemoSeedEncantoFeminino.SeedAsync);

            Assert.True(await db.ConfiguracoesSistema.IgnoreQueryFilters().AnyAsync(c => c.Slug == "encanto-feminino"));
            Assert.NotEmpty(await db.ProdutoVariacoes.ToListAsync());
            Assert.NotEmpty(await db.AvaliacoesProduto.ToListAsync());
            Assert.NotEmpty(await db.Titulos.ToListAsync());
            Assert.NotEmpty(await db.TrabalhosImpressao.ToListAsync());
        }
    }
}
