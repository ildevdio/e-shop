using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Logging.Abstractions;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// Tenant fixo. O <see cref="AppDbContext"/> aplica filtro global por
    /// <see cref="ITenantContext.EmpresaId"/> em quase todas as entidades, então um
    /// tenant de mentira quebraria silenciosamente todas as consultas dos testes.
    /// </summary>
    internal sealed class TenantFake : ITenantContext
    {
        public int EmpresaId { get; set; } = 1;
        public string? Slug { get; set; } = "focus-eshop";
    }

    /// <summary>
    /// Contexto em memória, mas o <c>AppDbContext</c> de verdade — inclusive os
    /// filtros globais de multi-tenancy e os seeds de <c>OnModelCreating</c>.
    ///
    /// O provedor em memória não implementa transações e o
    /// <c>PedidosController</c> abre uma ao criar o pedido; a exceção é silenciada
    /// para o fluxo ser exercitado por inteiro. O que o teste passa a garantir é a
    /// atomicidade do código (nada é gravado fora do bloco transacional, o erro
    /// aborta antes do commit). O rollback em disco continua sendo responsabilidade
    /// do PostgreSQL em produção e não é coberto aqui.
    /// </summary>
    internal sealed class ContextoTeste : IDisposable
    {
        public AppDbContext Db { get; }
        public ITenantContext Tenant { get; } = new TenantFake();

        /// <summary>
        /// Nome do banco em memória. Fica disponível porque um segundo contexto
        /// sobre o mesmo nome é a única forma de simular duas requisições
        /// simultâneas — que é como se prova o token de concorrência.
        /// </summary>
        public string NomeBase { get; }

        public ContextoTeste(string? nomeBase = null)
        {
            NomeBase = nomeBase ?? $"teste-{Guid.NewGuid()}";

            Db = new AppDbContext(
                new DbContextOptionsBuilder<AppDbContext>()
                    .UseInMemoryDatabase(NomeBase)
                    .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
                    .Options,
                Tenant);

            Db.Database.EnsureCreated();
        }

        /// <summary>
        /// E-mail nunca sai daqui: o seed da configuração nasce com o e-mail
        /// desligado, então o <c>EmailService</c> retorna logo no primeiro if.
        /// </summary>
        public EmailService Emails => new(Db, NullLogger<EmailService>.Instance);

        public void Seed(params object[] entidades)
        {
            Db.AddRange(entidades);
            Db.SaveChanges();
            Db.ChangeTracker.Clear();
        }

        public void Dispose() => Db.Dispose();
    }

    /// <summary>
    /// Cenário pronto: contexto, serviço de frete com CEPs falsos e o motor de
    /// precificação. Todo teste de valor começa por aqui — a autoridade de cálculo
    /// passou a ser o servidor, e o que interessa é prová-la com dados de verdade.
    /// </summary>
    internal sealed class Cenario : IDisposable
    {
        public ContextoTeste Ctx { get; } = new();
        public IFreteService Frete { get; }
        public IPrecificacaoService Precificacao { get; }

        /// <summary>Os provedores de CEP falsos, para conferir cache e cadeia.</summary>
        public FakeCepHandler Cep { get; }

        public Cenario(
            Dictionary<string, (double Lat, double Lng)>? ceps = null,
            Dictionary<string, (string Uf, string CodigoIbge)>? municipios = null,
            Dictionary<string, (double Lat, double Lng)>? centroidesIbge = null,
            string[]? provedoresForaDoAr = null)
        {
            Cep = new FakeCepHandler(
                ceps ?? CepsConhecidos.MapaPadrao(),
                municipios ?? CepsConhecidos.MunicipiosPadrao(),
                centroidesIbge ?? CepsConhecidos.CentroidesPadrao(),
                provedoresForaDoAr);

            // O contexto entra no serviço de propósito: sem ele o cache de
            // geocodificação ficaria desligado e os testes passariam sem exercitar
            // justamente o mecanismo que evita a chamada externa por cotação.
            Frete = new FreteService(new FakeHttpClientFactory(Cep), Ctx.Db);
            Precificacao = new PrecificacaoService(Ctx.Db, Frete);
        }

        /// <summary>
        /// Liga o frete e fixa a origem em São Paulo. A origem vem com lat/long já
        /// preenchidos de propósito: assim o BrasilAPI é chamado só uma vez (para o
        /// destino), e o teste não depende da rede.
        /// </summary>
        public Cenario ComFrete(
            decimal ateKm = 200m,
            decimal valor = 10m,
            decimal? valorIdaVolta = null,
            bool freteAtivo = true)
        {
            var config = Ctx.Db.ConfiguracoesSistema.First();
            config.FreteAtivo = freteAtivo;
            config.Cep = CepsConhecidos.SaoPaulo;
            config.Latitude = -23.5505;
            config.Longitude = -46.6333;
            Ctx.Db.SaveChanges();

            Ctx.Seed(Fabrica.Faixa(ateKm, valor, valorIdaVolta));
            return this;
        }

        public Cenario Com(params object[] entidades)
        {
            Ctx.Seed(entidades);
            return this;
        }

        public Task<Cotacao> Cotar(
            params (int ProdutoId, decimal Quantidade)[] itens) => Cotar(new RequisicaoCotacao
            {
                Itens = itens.Select(i => new ItemCotacao { ProdutoId = i.ProdutoId, Quantidade = i.Quantidade }).ToList()
            });

        public Task<Cotacao> Cotar(RequisicaoCotacao req) => Precificacao.CotarAsync(req);

        /// <summary>
        /// Cotação padrão: entrega, rota só-ida, saindo de São Paulo.
        /// </summary>
        public RequisicaoCotacao Entrega(
            string? tipoRota = null,
            string cep = CepsConhecidos.Campinas) => new()
        {
            Itens = { new ItemCotacao { ProdutoId = 100, Quantidade = 2 } },
            TipoEntrega = "Entrega",
            TipoRota = tipoRota,
            Cep = cep
        };

        public void Dispose() => Ctx.Dispose();
    }

    internal static class Fabrica
    {
        public static Produto Produto(
            int id,
            string nome = "Produto",
            decimal varejo = 100m,
            decimal atacado = 0m,
            decimal minAtacado = 5,
            decimal estoque = 100m,
            string? unidadeVenda = null,
            decimal peso = 0.5m,
            decimal valorFrete = 0m,
            bool ativo = true,
            int empresaId = 1,
            string codigoErp = "") => new()
            {
                Id = id,
                EmpresaId = empresaId,
                Nome = nome,
                PrecoVarejo = varejo,
                PrecoAtacado = atacado,
                QuantidadeMinimaAtacado = minAtacado,
                Estoque = estoque,
                UnidadeVenda = unidadeVenda,
                PesoUnidade = peso,
                ValorFrete = valorFrete,
                Ativo = ativo,
                CodigoERP = codigoErp
            };

        public static PromocaoRegra Regra(string tipo, decimal valor, string operador = "subtrai")
            => new() { Tipo = tipo, Operador = operador, Valor = valor };

        public static Promocao Promocao(
            int id,
            string titulo = "Promoção",
            string aplicacao = "produto",
            string tipo = "percentual",
            decimal valor = 10m,
            bool ativa = true,
            DateTime? dataInicio = null,
            DateTime? dataFim = null,
            PromocaoRegra[]? regras = null,
            (int ProdutoId, decimal? Preco)[]? produtos = null,
            int empresaId = 1)
        {
            var promo = new Promocao
            {
                Id = id,
                EmpresaId = empresaId,
                Titulo = titulo,
                Aplicacao = aplicacao,
                Tipo = tipo,
                Valor = valor,
                Ativa = ativa,
                DataInicio = dataInicio,
                DataFim = dataFim
            };

            if (regras != null)
            {
                var ordem = 0;
                foreach (var r in regras)
                {
                    promo.Regras.Add(new PromocaoRegra
                    {
                        Id = id * 1000 + ordem,
                        EmpresaId = empresaId,
                        PromocaoId = id,
                        Tipo = r.Tipo,
                        Operador = r.Operador,
                        Valor = r.Valor,
                        Ordem = ordem++
                    });
                }
            }

            if (produtos != null)
            {
                var i = 0;
                foreach (var (produtoId, preco) in produtos)
                {
                    promo.Produtos.Add(new PromocaoProduto
                    {
                        Id = id * 100 + i++,
                        EmpresaId = empresaId,
                        PromocaoId = id,
                        ProdutoId = produtoId,
                        PrecoPromocional = preco
                    });
                }
            }

            return promo;
        }

        public static Cupom Cupom(
            string codigo,
            string tipo = "percentual",
            decimal valor = 10m,
            string aplicavelEm = "pedido",
            bool ativo = true,
            int? usosMaximos = null,
            int usosRealizados = 0,
            decimal? valorMinimo = null,
            decimal? valorMaximoDesconto = null,
            DateTime? dataInicio = null,
            DateTime? dataFim = null,
            int empresaId = 1) => new()
        {
            Codigo = codigo,
            EmpresaId = empresaId,
            Tipo = tipo,
            Valor = valor,
            AplicavelEm = aplicavelEm,
            Ativo = ativo,
            UsosMaximos = usosMaximos,
            UsosRealizados = usosRealizados,
            ValorMinimoPedido = valorMinimo,
            ValorMaximoDesconto = valorMaximoDesconto,
            DataInicio = dataInicio,
            DataFim = dataFim
        };

        public static Cliente Cliente(
            int id,
            string cpfCnpj,
            bool bloqueadoFinanceiro = false,
            int empresaId = 1) => new()
        {
            Id = id,
            EmpresaId = empresaId,
            RazaoSocialNome = $"Cliente {id}",
            CpfCnpj = cpfCnpj,
            TipoPessoa = "PJ",
            BloqueadoFinanceiro = bloqueadoFinanceiro
        };

        /// <summary>
        /// CNPJ que não colide com nenhum cliente do seed. O
        /// <c>OnModelCreating</c> semeia os clientes 1 a 3, e as buscas por CPF/CNPJ
        /// devolvem o primeiro que casar — um CNPJ repetido faria o teste passar pela
        /// linha errada.
        /// </summary>
        public const string CpfTeste = "55.444.333/0001-22";

        /// <summary>CNPJ de um cliente que existe, mas não está na lista do cupom.</summary>
        public const string CpfForaDaLista = "66.555.444/0001-33";

        public static FaixaFrete Faixa(decimal ateKm, decimal valor, decimal? valorIdaVolta = null)
            => new() { AteKm = ateKm, Valor = valor, ValorIdaVolta = valorIdaVolta };

        public static RegiaoFrete Regiao(
            string uf,
            decimal valor,
            decimal? valorIdaVolta = null,
            int ordem = 0,
            int empresaId = 1)
            => new()
            {
                Uf = uf,
                Valor = valor,
                ValorIdaVolta = valorIdaVolta,
                Ordem = ordem,
                EmpresaId = empresaId
            };
    }
}
