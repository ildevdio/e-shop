using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Data;

/// <summary>
/// Configuração demonstrativa da loja "NaturalStore":
/// empresa, identidade visual, catálogo, estoque, clientes, pedidos,
/// atendimentos, frete e logística. Tudo fictício e idempotente
/// (só é gravado se a loja ainda não existir).
/// </summary>
public static class DemoSeedNaturalStore
{
    private const string Slug = "naturalstore";

    /// <summary>Slug usado antes da loja ser renomeada de "Mundo Verde" para "NaturalStore".</summary>
    private const string SlugAntigo = "mundo-verde-boa-viagem";

    public static async Task SeedAsync(AppDbContext db)
    {
        var existente = await db.ConfiguracoesSistema.IgnoreQueryFilters()
            .FirstOrDefaultAsync(c => c.Slug == Slug || c.Slug == SlugAntigo);
        if (existente != null)
        {
            // Loja criada com o nome antigo: renomeia em vez de duplicar.
            if (existente.Slug == SlugAntigo)
            {
                existente.Slug = Slug;
                existente.NomeEmpresa = "NaturalStore";
                existente.Cnpj = "00.000.000/0000-03";
                await db.SaveChangesAsync();
            }
            return;
        }

        var seq = new Seq(db);

        // ── 1. EMPRESA ────────────────────────────────────────────────
        int empresaId = seq.Next(nameof(ConfiguracaoSistema));

        string logoUrl = "https://placehold.co/520x180/1f7a4d/ffffff.png?text=NaturalStore";
        db.ConfiguracoesSistema.Add(new ConfiguracaoSistema
        {
            Id = empresaId,
            NomeEmpresa = "NaturalStore",
            Slug = Slug,
            Cnpj = "00.000.000/0000-03",
            Slogan = "Saúde, bem-estar e alimentação saudável perto de você.",
            Endereco = "Av. Conselheiro Aguiar, 1234 — Boa Viagem — Recife — PE",
            Cep = "51021-040",
            Logradouro = "Av. Conselheiro Aguiar",
            Numero = "1234",
            Bairro = "Boa Viagem",
            Cidade = "Recife",
            Estado = "PE",
            LogoUrl = logoUrl,
            Telefone = "(81) 3456-7890",
            CorPrincipal = "#1f7a4d",
            Fonte = "moderna",
            CorSecundaria = "#f97316",
            CorFonte = "#2c3a2b",
            DesignEcommerce = "wild",
            TituloHero = "Cuide da sua rotina. Cuide de você.",
            SubtextoHero = "Produtos naturais, suplementos e alimentação saudável perto de você.",
            ExibirNomeAbaixoLogo = true,
            TipoMenu = "dock",
            TipoCarrinho = "pagina",
            HeroImagemTipo = "produto",
            LinksBio = "[{\"tipo\":\"link\",\"titulo\":\"Loja virtual\",\"url\":\"/naturalstore/commerce\",\"icone\":\"🛍️\"},{\"tipo\":\"link\",\"titulo\":\"Instagram @naturalstore\",\"url\":\"https://www.instagram.com/naturalstore/\",\"icone\":\"📸\"},{\"tipo\":\"link\",\"titulo\":\"WhatsApp (81) 3456-7890\",\"url\":\"https://wa.me/558134567890\",\"icone\":\"💬\"}]",
            LinktreeAparencia = "{\"temaFundo\":\"gradiente\",\"corFundo1\":\"#eef6ee\",\"corFundo2\":\"#1f7a4d\",\"imagemFundoUrl\":\"\",\"escurecerImagem\":40,\"formatoBotao\":\"cheio\",\"raioBotao\":14,\"sombraBotao\":true,\"formatoAvatar\":\"circular\",\"mostrarSlogan\":true,\"fonteTitulo\":\"serifada\"}",
            FreteAtivo = true,
            TipoEmpresa = "naturais",
            SeparacaoAtiva = true,
            ConferenciaAtiva = true,
            EntregaTerceirizada = false,
            UsarRotas = true,
            UsarPeso = true,
            Ativo = true
        });

        // ── 2. FAIXAS DE FRETE (por distância) ────────────────────────
        var faixas = new (decimal AteKm, decimal Valor)[]
        {
            (3m, 12.90m), (6m, 18.90m), (12m, 28.90m), (20m, 39.90m), (40m, 55.00m)
        };
        int ordfaixa = 0;
        foreach (var (ateKm, valor) in faixas)
        {
            var f = new FaixaFrete
            {
                Id = seq.Next(nameof(FaixaFrete)),
                EmpresaId = empresaId,
                AteKm = ateKm,
                Valor = valor,
                Ordem = ++ordfaixa
            };
            db.FaixasFrete.Add(f);
        }

        // ── 3. USUÁRIOS (equipe da unidade) ───────────────────────────
        int idAdmin = seq.Next(nameof(Usuario));
        int idRenata = seq.Next(nameof(Usuario));
        int idJoao = seq.Next(nameof(Usuario));
        int idLia = seq.Next(nameof(Usuario));
        int idMarcos = seq.Next(nameof(Usuario));
        int idPedro = seq.Next(nameof(Usuario));

        string hashAdmin = BCrypt.Net.BCrypt.HashPassword("admin123");
        string hashUser = BCrypt.Net.BCrypt.HashPassword("123456");

        db.Usuarios.AddRange(
            new Usuario { Id = idAdmin, EmpresaId = empresaId, Nome = "Carla Mendes (Gerente)", UsuarioLogin = "mvbadmin", SenhaHash = hashAdmin, Role = "AdminMaster", Ativo = true },
            new Usuario { Id = idRenata, EmpresaId = empresaId, Nome = "Renata Sales", UsuarioLogin = "renata", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idJoao, EmpresaId = empresaId, Nome = "João Paiva (Separador)", UsuarioLogin = "separador", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idLia, EmpresaId = empresaId, Nome = "Lia Torres (Conferente)", UsuarioLogin = "conferente", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idMarcos, EmpresaId = empresaId, Nome = "Marcos Rota (Logística)", UsuarioLogin = "logistica", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idPedro, EmpresaId = empresaId, Nome = "Pedro Silva (Motorista)", UsuarioLogin = "motorista", SenhaHash = hashUser, Role = "Comum", Ativo = true }
        );

        // Setores da própria empresa: UsuarioSetor precisa apontar para um
        // setor do mesmo tenant (antes apontava para os setores da empresa 1).
        var nomesSetores = new[] { "Comercial", "Separação", "Logística", "Conferência", "Entregas", "Compras", "Vendedor", "Financeiro" };
        var setorIds = new Dictionary<string, int>();
        foreach (var nome in nomesSetores)
        {
            int setorId = seq.Next(nameof(Setor));
            setorIds[nome] = setorId;
            db.Setores.Add(new Setor { Id = setorId, EmpresaId = empresaId, Nome = nome });
        }
        void SetorUsuario(int usuarioId, params string[] nomes)
        {
            foreach (var nome in nomes)
                db.UsuarioSetores.Add(new UsuarioSetor { UsuarioId = usuarioId, SetorId = setorIds[nome] });
        }
        SetorUsuario(idAdmin, nomesSetores);
        SetorUsuario(idRenata, "Comercial", "Vendedor");
        SetorUsuario(idJoao, "Separação");
        SetorUsuario(idLia, "Conferência");
        SetorUsuario(idMarcos, "Logística", "Entregas");
        SetorUsuario(idPedro, "Logística", "Entregas");

        // ── 4. HIERARQUIA: DEPARTAMENTOS → CATEGORIAS → SUBCATEGORIAS ──
        // Fotos reais do Wikimedia Commons (licenças livres), no lugar dos placeholders.
        var departamentos = new (string Nome, int Ordem, string FotoUrl, string Descricao)[]
        {
            ("Suplementos", 1, "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Osaka_protein_shaker.jpg/500px-Osaka_protein_shaker.jpg", "Proteínas, creatinas, pré-treinos e aminoácidos para o seu treino."),
            ("Vitaminas e Minerais", 2, "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/B_vitamin_supplement_tablets.jpg/500px-B_vitamin_supplement_tablets.jpg", "Multivitamínicos, vitaminas e minerais essenciais para o dia a dia."),
            ("Alimentos Saudáveis", 3, "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c0/Healthy_Food_-_Colourful_Fruit_and_Veg_-_50191699151.jpg/500px-Healthy_Food_-_Colourful_Fruit_and_Veg_-_50191699151.jpg", "Granolas, aveias, pastas de amendoim, méis e adoçantes naturais."),
            ("Snacks", 4, "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/SnackfoodRackDF.JPG/500px-SnackfoodRackDF.JPG", "Barras, salgadinhos e frutas para qualquer hora do dia."),
            ("Produtos Naturais", 5, "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Nuts_and_seeds_%28996x563%29.PNG/500px-Nuts_and_seeds_%28996x563%29.PNG", "Castanhas, chás, cacau e sementes selecionadas."),
            ("Veganos", 6, "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/53/Berlin_-_Vegan_Burger_%285017444258%29.jpg/500px-Berlin_-_Vegan_Burger_%285017444258%29.jpg", "Opções 100% vegetais para a sua rotina."),
            ("Sem Açúcar", 7, "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4b/Vegan_Chocolate_Sugar_Cookies_with_Chocolate_Ganache.jpg/500px-Vegan_Chocolate_Sugar_Cookies_with_Chocolate_Ganache.jpg", "Doces e chocolates sem adição de açúcar."),
            ("Sem Glúten", 8, "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Pains_biologiques_sans_gluten_quinoa_sarrasin_teff.JPG/500px-Pains_biologiques_sans_gluten_quinoa_sarrasin_teff.JPG", "Alimentos sem glúten para dietas restritivas.")
        };
        var depIds = new Dictionary<string, int>();
        foreach (var (nome, ordem, foto, descricao) in departamentos)
        {
            int id = seq.Next(nameof(Departamento));
            depIds[nome] = id;
            db.Departamentos.Add(new Departamento
            {
                Id = id,
                EmpresaId = empresaId,
                Nome = nome,
                Ordem = ordem,
                FotoUrl = foto,
                Descricao = descricao,
                Ativo = true
            });
        }

        var hierarquia = new (string Dept, string Cat, string[] Subs)[]
        {
            ("Suplementos", "Proteínas", new[] { "Whey", "Hipercalóricos" }),
            ("Suplementos", "Performance", new[] { "Creatinas", "Pré-treinos", "Aminoácidos" }),
            ("Vitaminas e Minerais", "Multivitamínicos", Array.Empty<string>()),
            ("Vitaminas e Minerais", "Minerais", Array.Empty<string>()),
            ("Vitaminas e Minerais", "Vitaminas", new[] { "Vitamina D", "Vitamina C" }),
            ("Vitaminas e Minerais", "Ômega 3 e Óleos", Array.Empty<string>()),
            ("Alimentos Saudáveis", "Grãos e Cereais", new[] { "Granolas", "Aveias" }),
            ("Alimentos Saudáveis", "Pastas e Méis", new[] { "Pastas de Amendoim", "Méis Naturais" }),
            ("Alimentos Saudáveis", "Adoçantes Naturais", Array.Empty<string>()),
            ("Snacks", "Barras", Array.Empty<string>()),
            ("Snacks", "Salgadinhos", Array.Empty<string>()),
            ("Snacks", "Frutas", Array.Empty<string>()),
            ("Produtos Naturais", "Castanhas e Mixes", new[] { "Castanhas", "Frutas Secas" }),
            ("Produtos Naturais", "Chás", new[] { "Camomila e Relax", "Verdes e Ervas" }),
            ("Produtos Naturais", "Cacau em Pó", Array.Empty<string>()),
            ("Produtos Naturais", "Farinhas e Sementes", new[] { "Sementes" }),
            ("Veganos", "Proteínas Vegetais", Array.Empty<string>()),
            ("Veganos", "Bebidas Vegetais", Array.Empty<string>()),
            ("Veganos", "Alternativas Lácteas", Array.Empty<string>()),
            ("Sem Açúcar", "Chocolates e Doces", Array.Empty<string>()),
            ("Sem Açúcar", "Adoçantes", Array.Empty<string>()),
            ("Sem Glúten", "Farinhas", Array.Empty<string>()),
            ("Sem Glúten", "Cereais", Array.Empty<string>())
        };
        var catIds = new Dictionary<string, int>();
        var subCatIds = new Dictionary<string, int>();
        int ordemCat = 0, ordemSub = 0;
        foreach (var (dept, cat, subs) in hierarquia)
        {
            int catId = seq.Next(nameof(Categoria));
            catIds[dept + "/" + cat] = catId;
            db.Categorias.Add(new Categoria { Id = catId, EmpresaId = empresaId, Nome = cat, Ordem = ++ordemCat, DepartamentoId = depIds[dept], Ativo = true });
            foreach (var sub in subs)
            {
                int subId = seq.Next(nameof(SubCategoria));
                subCatIds[dept + "/" + cat + "/" + sub] = subId;
                db.SubCategorias.Add(new SubCategoria { Id = subId, EmpresaId = empresaId, Nome = sub, Ordem = ++ordemSub, CategoriaId = catId, Ativo = true });
            }
        }

        // ── 5. MARCAS (fictícias) ─────────────────────────────────────
        var marcas = new (string Nome, string? Cor)[]
        {
            ("VerdeLife", "#1f7a4d"),
            ("PuraVida", "#2e9e6b"),
            ("FitNova", "#7c3aed"),
            ("GranCereal", "#d97706"),
            ("Natureza Fresca", "#65a30d"),
            ("OmegaPure", "#2563eb"),
            ("Cacau Puro", "#78350f"),
            ("SemAçúcar", "#b45309")
        };
        var marcaIds = new Dictionary<string, int>();
        foreach (var (nome, cor) in marcas)
        {
            int id = seq.Next(nameof(Marca));
            marcaIds[nome] = id;
            db.Marcas.Add(new Marca { Id = id, EmpresaId = empresaId, Nome = nome, Cor = cor });
        }

        // ── 6. PRODUTOS (38 itens, estoques variados) ─────────────────
        var prodSpecs = new (string Nome, string CodigoERP, string Slot, string Marca,
            decimal Varejo, decimal Atacado, int MinAtacado, decimal Estoque, bool Destaque,
            bool Granel, string Embalagem, string UnidadeVenda, decimal PesoUnidade)[]
        {
            ("Proteína Whey Premium Chocolate 900g", "NS-WHEY-CHOC", "Suplementos/Proteínas/Whey", "VerdeLife", 149.90m, 129.90m, 3, 42, true, false, "900g", "un", 0.9m),
            ("Proteína Whey Isolada Baunilha 900g", "NS-WHEY-ISO-BAU", "Suplementos/Proteínas/Whey", "FitNova", 189.90m, 169.90m, 3, 15, false, false, "900g", "un", 0.9m),
            ("Creatina Monohidratada 300g", "NS-CREA-300", "Suplementos/Performance/Creatinas", "VerdeLife", 89.90m, 79.90m, 3, 5, true, false, "300g", "un", 0.3m),
            ("Pré-treino Energia Cítrica 300g", "NS-PRETREINO", "Suplementos/Performance/Pré-treinos", "FitNova", 79.90m, 69.90m, 3, 0, false, false, "300g", "un", 0.3m),
            ("Hipercalórico Massa Max Chocolate 3kg", "NS-HIPER-3KG", "Suplementos/Proteínas/Hipercalóricos", "FitNova", 119.90m, 99.90m, 3, 18, false, false, "3kg", "un", 3.0m),
            ("BCAA 2:1:1 Cápsulas 120", "NS-BCAA-120", "Suplementos/Performance/Aminoácidos", "PuraVida", 59.90m, 49.90m, 3, 25, false, false, "120 cáps", "fr", 0.12m),
            ("Multivitamínico Diário 60 Cápsulas", "NS-VITA-MULTI", "Vitaminas e Minerais/Multivitamínicos", "PuraVida", 49.90m, 41.90m, 3, 60, true, false, "60 cáps", "fr", 0.1m),
            ("Vitamina D3 2000UI 60 Cápsulas", "NS-VITA-D3", "Vitaminas e Minerais/Vitaminas/Vitamina D", "PuraVida", 39.90m, 33.90m, 3, 8, false, false, "60 cáps", "fr", 0.1m),
            ("Magnésio Quelato 60 Cápsulas", "NS-MAG-60", "Vitaminas e Minerais/Minerais", "OmegaPure", 54.90m, 46.90m, 3, 30, true, false, "60 cáps", "fr", 0.1m),
            ("Ômega 3 1000mg 60 Cápsulas", "NS-OMEGA3-60", "Vitaminas e Minerais/Ômega 3 e Óleos", "OmegaPure", 69.90m, 59.90m, 3, 35, true, false, "60 cáps", "fr", 0.15m),
            ("Vitamina C 1g Efervescente 20 Comprimidos", "NS-VITA-C-20", "Vitaminas e Minerais/Vitaminas/Vitamina C", "PuraVida", 29.90m, 24.90m, 3, 22, false, false, "20 comp", "un", 0.35m),
            ("Granola Crocante com Castanhas 300g", "NS-GRAN-CAST", "Alimentos Saudáveis/Grãos e Cereais/Granolas", "GranCereal", 24.90m, 19.90m, 4, 55, true, false, "300g", "un", 0.3m),
            ("Granola Integral Frutas Vermelhas 300g", "NS-GRAN-FRUT", "Alimentos Saudáveis/Grãos e Cereais/Granolas", "GranCereal", 22.90m, 18.90m, 4, 40, false, false, "300g", "un", 0.3m),
            ("Aveia em Flocos 500g", "NS-AVEIA-500", "Alimentos Saudáveis/Grãos e Cereais/Aveias", "GranCereal", 12.90m, 9.90m, 5, 120, false, true, "500g", "kg", 0.5m),
            ("Farinha de Amêndoas 500g", "NS-FAR-AMENDOA", "Sem Glúten/Farinhas", "Natureza Fresca", 34.90m, 28.90m, 3, 14, false, false, "500g", "un", 0.5m),
            ("Pasta de Amendoim Integral Sem Açúcar 500g", "NS-PASTA-500", "Alimentos Saudáveis/Pastas e Méis/Pastas de Amendoim", "PuraVida", 26.90m, 21.90m, 5, 80, true, false, "500g", "un", 0.52m),
            ("Pasta de Amendoim com Cacau 500g", "NS-PASTA-CACAU", "Alimentos Saudáveis/Pastas e Méis/Pastas de Amendoim", "VerdeLife", 29.90m, 24.90m, 5, 45, false, false, "500g", "un", 0.52m),
            ("Mel Orgânico Silvestre 500g", "NS-MEL-500", "Alimentos Saudáveis/Pastas e Méis/Méis Naturais", "Natureza Fresca", 32.90m, 27.90m, 3, 20, false, false, "500g", "un", 0.55m),
            ("Açúcar de Coco Orgânico 500g", "NS-ACUCAR-COCO", "Alimentos Saudáveis/Adoçantes Naturais", "Natureza Fresca", 21.90m, 17.90m, 3, 30, false, false, "500g", "un", 0.5m),
            ("Barra Proteica Chocolate 60g", "NS-BARRA-PROT", "Snacks/Barras", "FitNova", 12.90m, 9.90m, 10, 90, true, false, "60g", "un", 0.06m),
            ("Barra de Cereal Castanhas 30g", "NS-BARRA-CER", "Snacks/Barras", "GranCereal", 6.90m, 4.90m, 12, 70, false, false, "30g", "un", 0.03m),
            ("Cookies Proteicos de Cacau 120g", "NS-COOKIE-PROT", "Sem Açúcar/Chocolates e Doces", "FitNova", 16.90m, 12.90m, 6, 25, false, false, "120g", "un", 0.12m),
            ("Chocolate 80% Cacau Sem Açúcar 90g", "NS-CHOC-80", "Sem Açúcar/Chocolates e Doces", "Cacau Puro", 14.90m, 11.90m, 6, 4, false, false, "90g", "un", 0.09m),
            ("Chips de Banana Integral 100g", "NS-CHIPS-BANANA", "Snacks/Frutas", "Natureza Fresca", 13.90m, 10.90m, 6, 8, false, false, "100g", "un", 0.1m),
            ("Mix de Castanhas Premium 200g", "NS-MIX-CAST", "Produtos Naturais/Castanhas e Mixes/Castanhas", "Natureza Fresca", 39.90m, 32.90m, 4, 18, true, false, "200g", "un", 0.2m),
            ("Castanha do Pará 200g", "NS-CAST-PARA", "Produtos Naturais/Castanhas e Mixes/Castanhas", "Natureza Fresca", 29.90m, 24.90m, 4, 60, false, false, "200g", "un", 0.2m),
            ("Mix de Frutas Secas 300g", "NS-MIX-FRUTAS", "Produtos Naturais/Castanhas e Mixes/Frutas Secas", "Natureza Fresca", 27.90m, 22.90m, 4, 35, false, false, "300g", "un", 0.3m),
            ("Chá Verde com Limão 20 Sachês", "NS-CHA-VERDE", "Produtos Naturais/Chás/Verdes e Ervas", "Cacau Puro", 15.90m, 12.90m, 6, 65, true, false, "20 sachês", "un", 0.04m),
            ("Chá de Camomila Relax 20 Sachês", "NS-CHA-CAMOMILA", "Produtos Naturais/Chás/Camomila e Relax", "Cacau Puro", 12.90m, 9.90m, 6, 44, false, false, "20 sachês", "un", 0.04m),
            ("Farinha de Linhaça Dourada 300g", "NS-LINHACA-300", "Produtos Naturais/Farinhas e Sementes/Sementes", "GranCereal", 15.90m, 12.90m, 5, 48, false, true, "300g", "kg", 0.3m),
            ("Quinoa Real em Grãos 500g", "NS-QUINOA-500", "Sem Glúten/Cereais", "Natureza Fresca", 28.90m, 23.90m, 4, 0, false, false, "500g", "un", 0.5m),
            ("Cacau em Pó 100% Orgânico 300g", "NS-CACAU-PO", "Produtos Naturais/Cacau em Pó", "Cacau Puro", 24.90m, 19.90m, 4, 18, false, false, "300g", "un", 0.3m),
            ("Semente de Chia 500g", "NS-CHIA-500", "Produtos Naturais/Farinhas e Sementes/Sementes", "GranCereal", 19.90m, 15.90m, 5, 55, false, true, "500g", "kg", 0.5m),
            ("Whey Vegano Proteína de Ervilha 500g", "NS-WHEY-VEGANO", "Veganos/Proteínas Vegetais", "VerdeLife", 139.90m, 119.90m, 3, 12, true, false, "500g", "un", 0.5m),
            ("Leite Vegetal de Aveia 1L", "NS-LEITE-AVEIA", "Veganos/Bebidas Vegetais", "Natureza Fresca", 12.90m, 9.90m, 8, 55, false, false, "1L", "un", 1.0m),
            ("Iogurte de Soja Natural 170g", "NS-IOGURTE-SOJA", "Veganos/Alternativas Lácteas", "PuraVida", 8.90m, 6.90m, 10, 30, false, false, "170g", "un", 0.17m),
            ("Adoçante Stevia Líquida 100ml", "NS-STEVIA", "Sem Açúcar/Adoçantes", "Cacau Puro", 19.90m, 14.90m, 5, 50, false, false, "100ml", "un", 0.12m),
            ("Snack de Grão-de-Bico Curry 80g", "NS-GRAO-BICO", "Snacks/Salgadinhos", "PuraVida", 9.90m, 7.90m, 8, 40, false, false, "80g", "un", 0.08m)
        };

        // Fotos reais dos produtos (Wikimedia Commons, licenças livres), por código ERP.
        var fotos = new Dictionary<string, string>
        {
            ["NS-WHEY-CHOC"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Bodybuilding_supplement_high_protein_drink_mix_700g.jpg/500px-Bodybuilding_supplement_high_protein_drink_mix_700g.jpg",
            ["NS-WHEY-ISO-BAU"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Whey_Protein_Scoop_%2849935767168%29.jpg/500px-Whey_Protein_Scoop_%2849935767168%29.jpg",
            ["NS-CREA-300"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/Hydrolyzed_Whey_Protein_Isolate.jpg/500px-Hydrolyzed_Whey_Protein_Isolate.jpg",
            ["NS-PRETREINO"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Adonis_Men%27s_Pre-workout.jpg/500px-Adonis_Men%27s_Pre-workout.jpg",
            ["NS-HIPER-3KG"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/65/Protein_Powder_Mix_%2844547187900%29.jpg/500px-Protein_Powder_Mix_%2844547187900%29.jpg",
            ["NS-BCAA-120"] = "https://upload.wikimedia.org/wikipedia/commons/b/b3/Sea_buckthorn_seed_oil_gel.JPEG",
            ["NS-VITA-MULTI"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/Multivitamins_complete_a_to_z_250_tablets.jpg/500px-Multivitamins_complete_a_to_z_250_tablets.jpg",
            ["NS-VITA-D3"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bd/Pill_Organizer_With_Vitamins_And_Medicines.jpg/500px-Pill_Organizer_With_Vitamins_And_Medicines.jpg",
            // URL original (238 chars) estourava Produto.ImagemUrl varchar(200).
            ["NS-MAG-60"] = "https://upload.wikimedia.org/wikipedia/commons/0/07/Bottle_of_Super-D_oil_capsules%2C_London%2C_England%2C_1940-1945_Wellcome_L0057855.jpg",
            ["NS-OMEGA3-60"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Omega-3-Fetts%C3%A4uren_als_Softgel.jpg/500px-Omega-3-Fetts%C3%A4uren_als_Softgel.jpg",
            ["NS-VITA-C-20"] = "https://upload.wikimedia.org/wikipedia/commons/1/18/Vitamin_C_tablets_and_paprikas.png",
            ["NS-GRAN-CAST"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7d/Granola03242006.JPG/500px-Granola03242006.JPG",
            ["NS-GRAN-FRUT"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/37/Granola_and_yogurt_-_Bubbles_%2B_Brunch_2018_-_Sarah_Stierch_02.jpg/500px-Granola_and_yogurt_-_Bubbles_%2B_Brunch_2018_-_Sarah_Stierch_02.jpg",
            ["NS-AVEIA-500"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Rolled_oats.jpg/500px-Rolled_oats.jpg",
            ["NS-FAR-AMENDOA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Almond_meal_by_hand.jpg/500px-Almond_meal_by_hand.jpg",
            ["NS-PASTA-500"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Peanut_butter_14juni09_001.jpg/500px-Peanut_butter_14juni09_001.jpg",
            ["NS-PASTA-CACAU"] = "https://upload.wikimedia.org/wikipedia/commons/9/9b/Nutella_ak.jpg",
            ["NS-MEL-500"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Honey_jar_%28411317929%29.jpg/500px-Honey_jar_%28411317929%29.jpg",
            ["NS-ACUCAR-COCO"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4d/Gula_kelapa.jpg/500px-Gula_kelapa.jpg",
            ["NS-BARRA-PROT"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Three_protein_bars.jpg/500px-Three_protein_bars.jpg",
            ["NS-BARRA-CER"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/74/Flapjacks.jpg/500px-Flapjacks.jpg",
            ["NS-COOKIE-PROT"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/41/6cookies.JPG/500px-6cookies.JPG",
            ["NS-CHOC-80"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5f/Green_and_Black%27s_dark_chocolate_bar_1.jpg/500px-Green_and_Black%27s_dark_chocolate_bar_1.jpg",
            ["NS-CHIPS-BANANA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c9/Banana_chips_packets.jpg/500px-Banana_chips_packets.jpg",
            ["NS-MIX-CAST"] = "https://upload.wikimedia.org/wikipedia/commons/1/1c/Mixed_nuts_column.jpg",
            ["NS-CAST-PARA"] = "https://upload.wikimedia.org/wikipedia/commons/f/ff/Brazilnut1.jpg",
            ["NS-MIX-FRUTAS"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/57/Dried_berries.jpg/500px-Dried_berries.jpg",
            ["NS-CHA-VERDE"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Zhu-Ye-Qing-Tea-03.jpg/500px-Zhu-Ye-Qing-Tea-03.jpg",
            ["NS-CHA-CAMOMILA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Chamomile%40original_size.jpg/500px-Chamomile%40original_size.jpg",
            ["NS-LINHACA-300"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/15/Flax_seeds.jpg/500px-Flax_seeds.jpg",
            ["NS-QUINOA-500"] = "https://upload.wikimedia.org/wikipedia/commons/f/f4/Chenopodium_quinoa0.jpg",
            ["NS-CACAU-PO"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Chocolate_powder_on_saucer.jpg/500px-Chocolate_powder_on_saucer.jpg",
            ["NS-CHIA-500"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/83/Semillas_de_Ch%C3%ADa.jpg/500px-Semillas_de_Ch%C3%ADa.jpg",
            ["NS-WHEY-VEGANO"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/Chocolate_Pea_Protein_Powder.jpg/500px-Chocolate_Pea_Protein_Powder.jpg",
            ["NS-LEITE-AVEIA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0c/Oatly_Salty_Caramel_Hazelnut.jpg/500px-Oatly_Salty_Caramel_Hazelnut.jpg",
            ["NS-IOGURTE-SOJA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0d/Soy_yogurt_image2.jpg/500px-Soy_yogurt_image2.jpg",
            ["NS-STEVIA"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/05/Stevia_rebaudiana_leaves_dry.JPG/500px-Stevia_rebaudiana_leaves_dry.JPG",
            ["NS-GRAO-BICO"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Sa-whitegreen-chickpea.jpg/500px-Sa-whitegreen-chickpea.jpg",
        };

        var produtosPorNome = new Dictionary<string, Produto>();
        foreach (var s in prodSpecs)
        {
            var partes = s.Slot.Split('/');
            var subCategoriaId = partes.Length > 2 ? subCatIds[s.Slot] : (int?)null;
            var p = new Produto
            {
                Id = seq.Next(nameof(Produto)),
                EmpresaId = empresaId,
                Nome = s.Nome,
                CodigoERP = s.CodigoERP,
                DepartamentoId = depIds[partes[0]],
                CategoriaId = catIds[partes[0] + "/" + partes[1]],
                SubCategoriaId = subCategoriaId,
                MarcaId = marcaIds[s.Marca],
                PrecoVarejo = s.Varejo,
                PrecoAtacado = s.Atacado,
                QuantidadeMinimaAtacado = s.MinAtacado,
                VendidoAGranel = s.Granel,
                Embalagem = s.Embalagem,
                UnidadeVenda = s.UnidadeVenda,
                ImagemUrl = fotos.GetValueOrDefault(s.CodigoERP) ?? $"https://placehold.co/560x700/e9f2e6/1f7a4d.png?text=" + Uri.EscapeDataString(s.Nome.Split(" ")[0] + "+" + s.Embalagem),
                Ativo = true,
                Destaque = s.Destaque,
                Estoque = s.Estoque,
                ValorFrete = 1m,
                PesoUnidade = s.PesoUnidade
            };
            db.Produtos.Add(p);
            produtosPorNome[s.Nome] = p;
        }

        Produto P(string nome) => produtosPorNome[nome];

        // ── 7. PROMOÇÕES ──────────────────────────────────────────────
        var hoje = DateTime.UtcNow.Date;
        (string Titulo, string Descricao, decimal Valor, string[] Produtos, DateTime Inicio, DateTime Fim)[] promos =
        {
            ("Ofertas da Semana — Suplementos", "Creatina, whey, multivitamínico e ômega 3 com 12% de desconto.", 12m,
                new[] { "Proteína Whey Premium Chocolate 900g", "Creatina Monohidratada 300g", "Multivitamínico Diário 60 Cápsulas", "Ômega 3 1000mg 60 Cápsulas" },
                hoje.AddDays(-6), hoje.AddDays(7)),
            ("Snacks Saudáveis com 10% OFF", "Barras, cookies e chips para a sua rotina.", 10m,
                new[] { "Barra Proteica Chocolate 60g", "Cookies Proteicos de Cacau 120g", "Chips de Banana Integral 100g" },
                hoje.AddDays(-4), hoje.AddDays(10)),
            ("Granolas em Promoção", "Granolas e aveia com 15% de desconto.", 15m,
                new[] { "Granola Crocante com Castanhas 300g", "Granola Integral Frutas Vermelhas 300g", "Aveia em Flocos 500g" },
                hoje.AddDays(-3), hoje.AddDays(8)),
            ("Quinta do Bem-Estar", "Pasta de amendoim por um preço especial.", 10m,
                new[] { "Pasta de Amendoim Integral Sem Açúcar 500g", "Pasta de Amendoim com Cacau 500g" },
                hoje.AddDays(-2), hoje.AddDays(5))
        };

        foreach (var (titulo, descricao, valor, produtos, inicio, fim) in promos)
        {
            int promoId = seq.Next(nameof(Promocao));
            db.Promocoes.Add(new Promocao
            {
                Id = promoId,
                EmpresaId = empresaId,
                Titulo = titulo,
                Descricao = descricao,
                Tipo = "percentual",
                Valor = valor,
                DataInicio = inicio,
                DataFim = fim,
                Ativa = true
            });
            foreach (var nome in produtos)
            {
                db.PromocoesProduto.Add(new PromocaoProduto
                {
                    Id = seq.Next(nameof(PromocaoProduto)),
                    EmpresaId = empresaId,
                    PromocaoId = promoId,
                    ProdutoId = P(nome).Id
                });
            }
            db.PromocoesRegra.Add(new PromocaoRegra { Id = seq.Next(nameof(PromocaoRegra)), EmpresaId = empresaId, PromocaoId = promoId, Tipo = "percentual", Operador = "subtrai", Valor = valor, Ordem = 1 });
        }

        // ── 8. CUPONS ─────────────────────────────────────────────────
        var cupomIds = new Dictionary<string, int>();
        void AddCupom(string codigo, string descricao, string tipo, decimal valor, string aplicavelEm,
            decimal? minPedido, decimal? maxDesconto, int? usosMaximos)
        {
            int id = seq.Next(nameof(Cupom));
            cupomIds[codigo] = id;
            db.Cupons.Add(new Cupom
            {
                Id = id,
                EmpresaId = empresaId,
                Codigo = codigo,
                Descricao = descricao,
                Tipo = tipo,
                Valor = valor,
                AplicavelEm = aplicavelEm,
                ValorMinimoPedido = minPedido,
                ValorMaximoDesconto = maxDesconto,
                UsosMaximos = usosMaximos,
                DataInicio = hoje.AddDays(-5),
                DataFim = hoje.AddDays(60),
                Ativo = true,
                CriadoEm = DateTime.UtcNow
            });
        }
        AddCupom("BEM-VINDO10", "10% de desconto na primeira compra (pedido mínimo R$ 80).", "percentual", 10m, "pedido", 80m, 25m, 100);
        AddCupom("FRETEGRATIS", "Frete grátis em pedidos acima de R$ 150.", "frete_gratis", 0m, "pedido", 150m, null, 80);
        AddCupom("NATURAL15", "15% de desconto em pedidos acima de R$ 200 (máx. R$ 60).", "percentual", 15m, "pedido", 200m, 60m, 50);
        AddCupom("SUPLEMENTOS12", "12% OFF em suplementos selecionados.", "percentual", 12m, "produto", 0m, 40m, 40);

        db.CupomProdutos.AddRange(
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["SUPLEMENTOS12"], ProdutoId = P("Proteína Whey Premium Chocolate 900g").Id },
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["SUPLEMENTOS12"], ProdutoId = P("Creatina Monohidratada 300g").Id },
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["SUPLEMENTOS12"], ProdutoId = P("Multivitamínico Diário 60 Cápsulas").Id }
        );

        // ── 9. VEÍCULOS ───────────────────────────────────────────────
        int idVan = seq.Next(nameof(Veiculo));
        int idMoto = seq.Next(nameof(Veiculo));
        db.Veiculos.AddRange(
            new Veiculo { Id = idVan, EmpresaId = empresaId, Modelo = "Renault Kangoo Express", Placa = "MVR-2B34", PesoMaximo = 800m },
            new Veiculo { Id = idMoto, EmpresaId = empresaId, Modelo = "Scooter Elétrica", Placa = "MVR-3C45", PesoMaximo = 40m }
        );

        // ── 10. CLIENTES (fictícios) ──────────────────────────────────
        (string Nome, string Fantasia, string CpfCnpj, string Tipo, string Bairro, string Cidade, string Estado,
            string Cep, string Logradouro, string Numero, string Telefone, string Email, int? VendedorId)[]
            clientes = new (string, string, string, string, string, string, string, string, string, string, string, string, int?)[]
        {
            ("Mariana Oliveira", "", "391.452.780-11", "PF", "Boa Viagem", "Recife", "PE", "51021-040", "Rua dos Navegantes", "521", "(81) 99900-1101", "mariana.oliveira@email.com.br", idRenata),
            ("Lucas Almeida", "", "528.347.910-66", "PF", "Parnamirim", "Recife", "PE", "52060-190", "Av. Rui Barbosa", "1080", "(81) 99911-2202", "lucas.almeida@email.com.br", null),
            ("Fernanda Sousa", "", "446.739.580-00", "PF", "Casa Forte", "Recife", "PE", "52061-450", "Rua do Futuro", "307", "(81) 99922-3303", "fernanda.sousa@email.com.br", null),
            ("Carlos Henrique", "", "721.096.340-87", "PF", "Graças", "Recife", "PE", "52011-210", "Rua Amélia", "44", "(81) 99933-4404", "carlos.henrique@email.com.br", idRenata),
            ("Juliana Ribeiro", "", "830.481.670-22", "PF", "Espinheiro", "Recife", "PE", "52020-010", "Rua do Espinheiro", "512", "(81) 99944-5505", "juliana.ribeiro@email.com.br", null),
            ("Roberto Marques", "", "157.920.830-45", "PF", "Setúbal", "Recife", "PE", "51110-050", "Av. Eng. Domingos Ferreira", "2121", "(81) 99955-6606", "roberto.marques@email.com.br", null),
            ("Patrícia Nunes", "", "604.285.710-93", "PF", "Boa Viagem", "Recife", "PE", "51020-140", "Rua Padre Bernardo Pessoa", "78", "(81) 99966-7707", "patricia.nunes@email.com.br", idRenata),
            ("André Vieira", "", "312.574.980-21", "PF", "Derby", "Recife", "PE", "52010-050", "Rua do Príncipe", "190", "(81) 99977-8808", "andre.vieira@email.com.br", null),
            ("Beatriz Campos", "", "913.671.450-08", "PF", "Aflitos", "Recife", "PE", "52050-100", "Rua dos Aflitos", "260", "(81) 99988-9909", "beatriz.campos@email.com.br", null),
            ("Academia Corpo & Vida LTDA", "Corpo & Vida", "22.456.789/0001-12", "PJ", "Madalena", "Recife", "PE", "50610-000", "Rua Real da Torre", "900", "(81) 3456-1101", "compras@corporovida.com.br", null),
            ("NutriFit Alimentos LTDA", "NutriFit", "33.678.910/0001-41", "PJ", "Imbiribeira", "Recife", "PE", "51170-040", "Av. Eng. Abdias de Carvalho", "1550", "(81) 3456-2202", "vendas@nutrifit.com.br", null),
            ("Sofia Martins", "", "748.320.510-64", "PF", "Imbiribeira", "Recife", "PE", "51170-042", "Rua Comendador Matos", "315", "(81) 99990-0012", "sofia.martins@email.com.br", null)
        };

        var clientesPorNome = new Dictionary<string, Cliente>();
        foreach (var c in clientes)
        {
            var cli = new Cliente
            {
                Id = seq.Next(nameof(Cliente)),
                EmpresaId = empresaId,
                RazaoSocialNome = c.Nome,
                NomeFantasia = c.Fantasia,
                CpfCnpj = c.CpfCnpj,
                TipoPessoa = c.Tipo,
                Cep = c.Cep,
                Logradouro = c.Logradouro,
                Numero = c.Numero,
                Bairro = c.Bairro,
                Cidade = c.Cidade,
                Estado = c.Estado,
                Telefone = c.Telefone,
                Email = c.Email,
                RegimeTributario = c.Tipo == "PJ" ? "Simples Nacional" : "",
                VendedorId = c.VendedorId,
                BloqueadoFinanceiro = false
            };
            db.Clientes.Add(cli);
            clientesPorNome[c.Nome] = cli;
        }
        Cliente C(string nome) => clientesPorNome[nome];

        // ── 11. CONTATOS ──────────────────────────────────────────────
        db.Contatos.AddRange(
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Carlos Eduardo", Telefone = "(81) 98123-4455", Email = "carlos@corporovida.com.br", Cargo = "Gerente de Compras", ClienteId = C("Academia Corpo & Vida LTDA").Id },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Dra. Fernanda Lima", Telefone = "(81) 98234-5566", Email = "nutri@nutrifit.com.br", Cargo = "Nutricionista", ClienteId = C("NutriFit Alimentos LTDA").Id },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Jorge Santos", Telefone = "(81) 98345-6677", Email = "jorge@corporovida.com.br", Cargo = "Sócio", ClienteId = C("Academia Corpo & Vida LTDA").Id },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Michelle Andrade", Telefone = "(81) 98456-7788", Email = "", Cargo = "", ClienteId = null },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Douglas Ferreira", Telefone = "(81) 98567-8899", Email = "", Cargo = "", ClienteId = null }
        );

        // ── 12. PEDIDOS ───────────────────────────────────────────────
        int idSeparador = idJoao;
        int idConferente = idLia;
        int idMotorista = idPedro;

        DateTime H(int daysAgo, int hoursAgo = 0) => DateTime.UtcNow.AddDays(-daysAgo).AddHours(-hoursAgo);

        (Cliente Cliente, string Titulo, string Status, string TipoEntrega, string Pagamento, int Dias, decimal Acrescimo, decimal? PctDesconto,
            (Produto Produto, decimal Qtd, decimal Preco)[] Itens)[] pedidos = new
            (Cliente, string, string, string, string, int, decimal, decimal?, (Produto, decimal, decimal)[])[]
        {
            (C("Lucas Almeida"), "Lucas Almeida", "Entregue", "Entrega", "Cartao", 35, 18.90m, null,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 149.90m), (P("Creatina Monohidratada 300g"), 2m, 89.90m) }),
            (C("Mariana Oliveira"), "Mariana Oliveira", "Entregue", "Entrega", "PIX", 28, 12.90m, 0.05m,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 149.90m), (P("Pasta de Amendoim Integral Sem Açúcar 500g"), 2m, 26.90m) }),
            (C("Academia Corpo & Vida LTDA"), "Academia Corpo & Vida", "Entregue", "Entrega", "Boleto", 21, 28.90m, null,
                new[] { (P("Hipercalórico Massa Max Chocolate 3kg"), 10m, 99.90m), (P("Creatina Monohidratada 300g"), 10m, 79.90m), (P("Multivitamínico Diário 60 Cápsulas"), 8m, 41.90m) }),
            (C("Patrícia Nunes"), "Patrícia Nunes", "Entregue", "Entrega", "PIX", 18, 12.90m, 0.05m,
                new[] { (P("Granola Crocante com Castanhas 300g"), 2m, 21.90m), (P("Aveia em Flocos 500g"), 2m, 12.90m), (P("Chá Verde com Limão 20 Sachês"), 2m, 15.90m) }),
            (C("Lucas Almeida"), "Lucas Almeida", "Entregue", "Entrega", "Cartao", 14, 18.90m, null,
                new[] { (P("Multivitamínico Diário 60 Cápsulas"), 2m, 49.90m), (P("Ômega 3 1000mg 60 Cápsulas"), 2m, 69.90m), (P("Barra Proteica Chocolate 60g"), 6m, 12.90m) }),
            (C("NutriFit Alimentos LTDA"), "NutriFit Alimentos", "Entregue", "Entrega", "Boleto", 12, 28.90m, null,
                new[] { (P("Leite Vegetal de Aveia 1L"), 24m, 9.90m), (P("Granola Crocante com Castanhas 300g"), 12m, 19.90m), (P("Semente de Chia 500g"), 10m, 15.90m) }),
            (C("Juliana Ribeiro"), "Juliana Ribeiro", "Entregue", "Entrega", "PIX", 10, 12.90m, null,
                new[] { (P("Barra Proteica Chocolate 60g"), 12m, 12.90m), (P("Cookies Proteicos de Cacau 120g"), 2m, 16.90m), (P("Chocolate 80% Cacau Sem Açúcar 90g"), 2m, 14.90m) }),
            (C("Sofia Martins"), "Sofia Martins", "Entregue", "Entrega", "PIX", 7, 12.90m, null,
                new[] { (P("Chá de Camomila Relax 20 Sachês"), 2m, 12.90m), (P("Mel Orgânico Silvestre 500g"), 1m, 32.90m) }),
            (C("André Vieira"), "André Vieira", "Entregue", "Entrega", "Cartao", 5, 18.90m, null,
                new[] { (P("Proteína Whey Isolada Baunilha 900g"), 1m, 189.90m) }),
            (C("Mariana Oliveira"), "Mariana Oliveira", "Entregue", "Entrega", "PIX", 3, 12.90m, null,
                new[] { (P("Creatina Monohidratada 300g"), 1m, 89.90m), (P("Mix de Castanhas Premium 200g"), 1m, 39.90m) }),
            (C("Fernanda Sousa"), "Fernanda Sousa", "Entregue", "Entrega", "Cartao", 2, 12.90m, null,
                new[] { (P("Granola Integral Frutas Vermelhas 300g"), 3m, 22.90m), (P("Semente de Chia 500g"), 1m, 19.90m) }),
            (C("Lucas Almeida"), "Lucas Almeida", "EmEntrega", "Entrega", "PIX", 1, 18.90m, 0.05m,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 131.90m), (P("Creatina Monohidratada 300g"), 2m, 79.10m), (P("Ômega 3 1000mg 60 Cápsulas"), 1m, 61.50m) }),
            (C("Mariana Oliveira"), "Mariana Oliveira", "EmEntrega", "Entrega", "Cartao", 1, 12.90m, null,
                new[] { (P("Pasta de Amendoim Integral Sem Açúcar 500g"), 2m, 26.90m), (P("Barra Proteica Chocolate 60g"), 5m, 12.90m) }),
            (C("Juliana Ribeiro"), "Juliana Ribeiro", "ProntoEntrega", "Entrega", "PIX", 0, 12.90m, null,
                new[] { (P("Chips de Banana Integral 100g"), 2m, 13.90m), (P("Snack de Grão-de-Bico Curry 80g"), 3m, 9.90m), (P("Chocolate 80% Cacau Sem Açúcar 90g"), 2m, 13.40m) }),
            (C("Carlos Henrique"), "Carlos Henrique", "Pendente", "Entrega", "PIX", 0, 18.90m, 0.05m,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 131.90m), (P("Vitamina C 1g Efervescente 20 Comprimidos"), 2m, 29.90m) }),
            (C("Sofia Martins"), "Sofia Martins", "Pendente", "Entrega", "Cartao", 0, 12.90m, null,
                new[] { (P("Magnésio Quelato 60 Cápsulas"), 1m, 54.90m), (P("Ômega 3 1000mg 60 Cápsulas"), 1m, 69.90m) }),
            (C("Academia Corpo & Vida LTDA"), "Academia Corpo & Vida", "EmSeparacao", "Entrega", "Boleto", 0, 28.90m, null,
                new[] { (P("Creatina Monohidratada 300g"), 25m, 79.90m), (P("BCAA 2:1:1 Cápsulas 120"), 10m, 49.90m) }),
            (C("Fernanda Sousa"), "Fernanda Sousa", "EmConferencia", "Entrega", "PIX", 0, 12.90m, null,
                new[] { (P("Aveia em Flocos 500g"), 4m, 12.90m), (P("Granola Crocante com Castanhas 300g"), 2m, 24.90m), (P("Farinha de Linhaça Dourada 300g"), 1m, 15.90m) }),
            (C("Roberto Marques"), "Roberto Marques", "EmConferencia", "Entrega", "Cartao", 0, 18.90m, null,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 149.90m), (P("Multivitamínico Diário 60 Cápsulas"), 1m, 49.90m) }),
            (C("Patrícia Nunes"), "Patrícia Nunes", "ProntoRetirada", "Retirada", "PIX", 0, 0m, 0.05m,
                new[] { (P("Whey Vegano Proteína de Ervilha 500g"), 1m, 139.90m), (P("Leite Vegetal de Aveia 1L"), 2m, 12.90m) }),
            (C("Beatriz Campos"), "Beatriz Campos", "AguardandoConfirmacao", "Entrega", "Boleto", 0, 18.90m, null,
                new[] { (P("Whey Vegano Proteína de Ervilha 500g"), 2m, 119.90m), (P("Iogurte de Soja Natural 170g"), 6m, 6.90m) }),
            (C("Roberto Marques"), "Roberto Marques", "EmEntrega", "Entrega", "PIX", 0, 12.90m, null,
                new[] { (P("Leite Vegetal de Aveia 1L"), 6m, 9.90m) }),
            (C("Mariana Oliveira"), "Mariana Oliveira", "Cancelado", "Entrega", "Cartao", 2, 12.90m, null,
                new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m, 149.90m) })
        };

        var pedidosCriados = new List<(Pedido Pedido, (Produto Produto, decimal Qtd)[] Itens, string Status, int? SeparadorId, int? ConferenteId)>();
        foreach (var (cliente, titulo, status, tipoEntrega, pagamento, dias, acrescimo, pctDesconto, itens) in pedidos)
        {
            decimal valorTotal = 0, pesoTotal = 0;
            var itensPedido = new List<ItemPedido>();
            foreach (var (produto, qtd, preco) in itens)
            {
                valorTotal += preco * qtd;
                pesoTotal += produto.PesoUnidade * qtd;
                itensPedido.Add(new ItemPedido
                {
                    Id = seq.Next(nameof(ItemPedido)),
                    EmpresaId = empresaId,
                    ProdutoId = produto.Id,
                    Quantidade = qtd,
                    PrecoUnitario = preco,
                    PesoUnitario = produto.PesoUnidade,
                    Separado = false,
                    Status = "Pendente"
                });
            }

            decimal desconto = pctDesconto.HasValue ? Math.Round(valorTotal * pctDesconto.Value, 2) : 0;
            decimal valorFinal = valorTotal + acrescimo - desconto;

            var pedido = new Pedido
            {
                Id = seq.Next(nameof(Pedido)),
                EmpresaId = empresaId,
                ClienteId = cliente.Id,
                SolicitanteNome = cliente.RazaoSocialNome,
                SolicitanteTelefone = cliente.Telefone,
                CpfCnpj = cliente.CpfCnpj,
                Cep = cliente.Cep,
                Logradouro = cliente.Logradouro,
                Numero = cliente.Numero,
                Bairro = cliente.Bairro,
                Cidade = cliente.Cidade,
                Estado = cliente.Estado,
                EnderecoConfere = true,
                Status = status,
                TipoEntrega = tipoEntrega,
                Pagamento = pagamento,
                Desconto = desconto,
                Acrescimo = acrescimo,
                ValorFinal = valorFinal,
                ValorTotal = valorTotal,
                PesoTotal = pesoTotal,
                DataCriacao = H(dias),
                LiberadoFinanceiro = status != "Pendente" && status != "AguardandoConfirmacao",
                Itens = itensPedido
            };
            db.Pedidos.Add(pedido);
            pedidosCriados.Add((pedido, itens.Select(i => (i.Produto, i.Qtd)).ToArray(), status, null, null));
        }

        // Itens das etapas de separação/conferência
        foreach (var (pedido, _, status, _, _) in pedidosCriados)
        {
            if (status is "EmSeparacao" or "EmConferencia" or "ProntoEntrega" or "ProntoRetirada" or "EmEntrega")
            {
                bool itensSeparados = status is "EmConferencia" or "ProntoEntrega" or "ProntoRetirada" or "EmEntrega";
                foreach (var item in pedido.Itens)
                {
                    item.Separado = itensSeparados;
                    item.SeparadoPorUsuarioId = itensSeparados ? idSeparador : null;
                    item.Status = itensSeparados ? "Separado" : "Pendente";
                }
            }
        }

        // ── 13. ROTA / ENTREGAS (demonstra Em Rota e Conferência de rota) ──
        var rotaHoje = new Rota
        {
            Id = seq.Next(nameof(Rota)),
            EmpresaId = empresaId,
            Data = hoje,
            VeiculoId = idVan,
            MotoristaId = idMotorista,
            Status = "Criada",
            LinkGoogleMaps = ""
        };
        db.Rotas.Add(rotaHoje);

        int ordemRota = 1;
        foreach (var (pedido, emRota) in new[] { (pedidosCriados[11].Pedido, true), (pedidosCriados[12].Pedido, true), (pedidosCriados[21].Pedido, false) })
        {
            var entrega = new Entrega
            {
                Id = seq.Next(nameof(Entrega)),
                EmpresaId = empresaId,
                RotaId = rotaHoje.Id,
                Ordem = ordemRota++,
                Status = emRota ? "EmRota" : "PendenteConferencia",
                Observacao = "",
                MotivoDevolucao = ""
            };
            db.Entregas.Add(entrega);
            db.EntregasPedidos.Add(new EntregaPedido { EntregaId = entrega.Id, PedidoId = pedido.Id });
        }

        // ── 14. ATENDIMENTOS (conversas de demonstração) ──────────────
        void AddAtendimento(string nome, string telefone, string origem, string interesse, string bairro,
            bool iaAtiva, int? atendenteId, int? pedidoId, (string Texto, string Sender, DateTime Quando)[] msgs)
        {
            int convId = seq.Next(nameof(Conversa));
            int leadId = seq.Next(nameof(AtendimentoLead));
            var conv = new Conversa
            {
                Id = convId,
                EmpresaId = empresaId,
                DataCriacao = msgs[0].Quando,
                Titulo = nome,
                Tipo = TipoConversa.Atendimento
            };
            db.Conversas.Add(conv);
            db.AtendimentoLeads.Add(new AtendimentoLead
            {
                Id = leadId,
                EmpresaId = empresaId,
                ConversaId = conv.Id,
                Nome = nome,
                Telefone = telefone,
                Origem = origem,
                Interesse = interesse,
                Bairro = bairro,
                IAAtiva = iaAtiva,
                UsuarioAtendenteId = atendenteId,
                PedidoId = pedidoId
            });
            foreach (var (texto, sender, quando) in msgs)
            {
                db.Mensagens.Add(new Mensagem
                {
                    Id = seq.Next(nameof(Mensagem)),
                    EmpresaId = empresaId,
                    ConversaId = conv.Id,
                    UsuarioRemetenteId = sender == "agent" ? atendenteId : null,
                    Texto = texto,
                    UrlAnexo = sender == "bot" ? "bot" : sender == "user" ? "user" : "",
                    DataEnvio = quando
                });
            }
        }

        AddAtendimento("Fernanda Sousa", "(81) 99922-3303", "WhatsApp", "Prazo de entrega", "Casa Forte", true, null, null,
            new[] { ("Olá! Queria saber qual o prazo de entrega para o bairro de Casa Forte.", "user", H(1, 5)), ("Nossas entregas na região levam de 1 a 3 dias úteis, dependendo do bairro e do valor do pedido.", "bot", H(1, 4)) });
        AddAtendimento("Roberto Marques", "(81) 99955-6606", "WhatsApp", "Creatina Monohidratada", "Setúbal", true, null, null,
            new[] { ("Boa tarde! Quando haverá reposição da Creatina Monohidratada 300g?", "user", H(1, 2)), ("Assim que o produto voltar ao estoque, avisamos você por aqui. Quer deixar uma reserva?", "bot", H(1, 1)) });
        AddAtendimento("Juliana Ribeiro", "(81) 99944-5505", "WhatsApp", "Alterar endereço", "Espinheiro", false, idRenata, null,
            new[] { ("Preciso alterar o endereço de entrega do meu último pedido.", "user", H(0, 6)), ("Claro! Vou registrar aqui a alteração. O endereço fica no Espinheiro, certo?", "agent", H(0, 5)) });
        AddAtendimento("Beatriz Campos", "(81) 99988-9909", "WhatsApp", "Produtos sem açúcar", "Aflitos", true, null, null,
            new[] { ("Vocês têm opções sem açúcar para o meu plano alimentar?", "user", H(0, 4)), ("Temos! Chocolate 80% cacau, cookies proteicos e adoçante stevia são algumas das opções. Posso separar para você?", "bot", H(0, 3)) });
        AddAtendimento("Mariana Oliveira", "(81) 99900-1101", "WhatsApp", "Nova compra", "Boa Viagem", false, idRenata, P13Id(),
            new[] { ("Oi! Quero repetir a compra que fiz semana passada: pasta de amendoim e barras de proteína.", "user", H(0, 2)), ("Perfeito, Mariana! Vou montar o pedido igual ao anterior e te enviar para confirmar.", "agent", H(0, 1)) });

        // atalho: P13 é o pedido 'EmEntrega' da Mariana
        int P13Id()
        {
            var p = pedidosCriados[12].Pedido;
            return p.Id;
        }

        // ── 15. BANNERS DE VENDA ──────────────────────────────────────
        db.Banners.AddRange(
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Cuide da sua rotina. Cuide de você.", Subtitulo = "Produtos naturais, suplementos e alimentação saudável", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Food-healthy-vegetables-dinner_%2824326948265%29.jpg/1280px-Food-healthy-vegetables-dinner_%2824326948265%29.jpg", LinkTipo = "", LinkValor = null, Posicao = "carrossel", Ordem = 1, Ativo = true },
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Suplementos com ofertas da semana", Subtitulo = "Whey, creatina e vitaminas com desconto", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9b/Fitness_enthusiast_lifts_vibrant_dumbbell_during_home_workout.jpg/1280px-Fitness_enthusiast_lifts_vibrant_dumbbell_during_home_workout.jpg", LinkTipo = "departamento", LinkValor = depIds["Suplementos"].ToString(), Posicao = "carrossel", Ordem = 2, Ativo = true },
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Cereais e castanhas para sua rotina", Subtitulo = "Granolas, aveia, pasta de amendoim e castanhas selecionadas", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/M%C3%BCsliriegel_Nuesse.jpg/1280px-M%C3%BCsliriegel_Nuesse.jpg", LinkTipo = "departamento", LinkValor = depIds["Alimentos Saudáveis"].ToString(), Posicao = "secao", Ordem = 3, Ativo = true }
        );

        // ── 16. CONFIGURAÇÕES DE BOT (atendimento automático) ─────────
        db.BotsConfig.AddRange(
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Saudação", TipoTrigger = "Saudacao", ValorTrigger = "", TipoReacao = "Texto", TextoResposta = "Olá {nome}! 👋 Seja bem-vindo(a) à {empresa}. Posso ajudar com preços, produtos, estoque e status do pedido. 😊", AcaoBot = "Responder", Ordem = 1, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Consultar preço", TipoTrigger = "PalavraChave", ValorTrigger = "preço|preco|quanto custa|valor|custa|tabela", TipoReacao = "PrecoProduto", TextoResposta = "", AcaoBot = "Responder", Ordem = 2, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Consultar estoque", TipoTrigger = "PalavraChave", ValorTrigger = "estoque|tem dispon|disponível|disponivel|tem em|tem do|tem de", TipoReacao = "EstoqueProduto", TextoResposta = "", AcaoBot = "Responder", Ordem = 3, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Status do pedido", TipoTrigger = "PalavraChave", ValorTrigger = "pedido|rastrear|status do|onde está|onde esta|situação do|situacao do", TipoReacao = "StatusPedido", TextoResposta = "", AcaoBot = "Responder", Ordem = 4, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Formas de pagamento", TipoTrigger = "PalavraChave", ValorTrigger = "pagamento|pagar|boleto|pix|cartão|cartao|parcel", TipoReacao = "Texto", TextoResposta = "💳 Trabalhamos com PIX (à vista com desconto), boleto e cartão de crédito. Para empresas, os pedidos a partir de R$ 200 podem ser faturados.", AcaoBot = "Responder", Ordem = 5, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Entrega e frete", TipoTrigger = "PalavraChave", ValorTrigger = "entrega|frete|demora|prazo|quanto tempo|chega", TipoReacao = "Texto", TextoResposta = "🛵 Entregamos em Boa Viagem e região do Recife. O frete é calculado pelo CEP; retirada na loja é gratuita.", AcaoBot = "Responder", Ordem = 6, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Falar com humano", TipoTrigger = "PalavraChave", ValorTrigger = "contato|telefone|whatsapp|falar com|atendente|humano|vendedor", TipoReacao = "Texto", TextoResposta = "📞 Em instantes um(a) atendente da nossa equipe vai te atender. Aguarde um momento. 😊", AcaoBot = "ResponderEDesativarIA", Ordem = 7, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Captar interesse", TipoTrigger = "PalavraChave", ValorTrigger = "quero|preciso|vou querer|comprar|gostaria de", TipoReacao = "Texto", TextoResposta = "Ótima escolha! {interesse} é um dos nossos produtos mais procurados. Posso te passar detalhes e condições. 😊", AcaoBot = "SalvarLead", CampoLead = "Interesse", Ordem = 8, Ativo = true }
        );

        // ── 17. MEIOS DE PAGAMENTO ────────────────────────────────────
        db.MeiosPagamento.AddRange(
            new MeioPagamento { Id = seq.Next(nameof(MeioPagamento)), EmpresaId = empresaId, Nome = "PIX", Tipo = "Pix", Ativo = true, Ordem = 1 },
            new MeioPagamento { Id = seq.Next(nameof(MeioPagamento)), EmpresaId = empresaId, Nome = "Cartão de Crédito", Tipo = "Cartao", PermiteParcelamento = true, ParcelasMaximas = 3, TaxaPercentual = 3.99m, Ativo = true, Ordem = 2 },
            new MeioPagamento { Id = seq.Next(nameof(MeioPagamento)), EmpresaId = empresaId, Nome = "Cartão de Débito", Tipo = "Cartao", Ativo = true, Ordem = 3 },
            new MeioPagamento { Id = seq.Next(nameof(MeioPagamento)), EmpresaId = empresaId, Nome = "Dinheiro", Tipo = "Dinheiro", Ativo = true, Ordem = 4 },
            new MeioPagamento { Id = seq.Next(nameof(MeioPagamento)), EmpresaId = empresaId, Nome = "Boleto", Tipo = "Boleto", Ativo = true, Ordem = 5 }
        );

        // ── 18. VARIAÇÕES DE PRODUTO ──────────────────────────────────
        void AddVariacoes(string produto, params (string Nome, decimal Estoque, decimal? Preco)[] itens)
        {
            var pai = P(produto);
            int ordem = 0;
            foreach (var (nome, estoque, preco) in itens)
            {
                ordem++;
                db.ProdutoVariacoes.Add(new ProdutoVariacao
                {
                    Id = seq.Next(nameof(ProdutoVariacao)),
                    EmpresaId = empresaId,
                    ProdutoId = pai.Id,
                    Nome = nome,
                    CodigoERP = pai.CodigoERP + "-" + ordem,
                    PrecoVarejo = preco,
                    Estoque = estoque,
                    Ordem = ordem,
                    Ativo = true
                });
            }
        }
        AddVariacoes("Proteína Whey Premium Chocolate 900g", ("Chocolate 900g", 20, null), ("Baunilha 900g", 12, null), ("Chocolate 1,8kg", 10, 289.90m));
        AddVariacoes("Creatina Monohidratada 300g", ("150g", 8, 49.90m), ("300g", 5, null));
        AddVariacoes("Granola Crocante com Castanhas 300g", ("300g", 30, null), ("500g", 25, 39.90m));
        AddVariacoes("Pasta de Amendoim Integral Sem Açúcar 500g", ("Crocante", 40, null), ("Lisa", 40, null));
        AddVariacoes("Barra Proteica Chocolate 60g", ("Chocolate", 50, null), ("Coco", 40, null));
        AddVariacoes("Chá Verde com Limão 20 Sachês", ("20 sachês", 40, null), ("40 sachês", 25, 27.90m));
        AddVariacoes("Mix de Castanhas Premium 200g", ("200g", 10, null), ("500g", 8, 89.90m));

        // ── 19. AVALIAÇÕES DE PRODUTO ─────────────────────────────────
        void AddAvaliacao(string produto, string cliente, int nota, string comentario, int diasAtras, bool aprovada = true)
        {
            db.AvaliacoesProduto.Add(new AvaliacaoProduto
            {
                Id = seq.Next(nameof(AvaliacaoProduto)),
                EmpresaId = empresaId,
                ProdutoId = P(produto).Id,
                ClienteId = clientesPorNome.TryGetValue(cliente, out var cli) ? cli.Id : null,
                Nome = cliente,
                Nota = nota,
                Comentario = comentario,
                Aprovada = aprovada,
                CriadoEm = H(diasAtras)
            });
        }
        AddAvaliacao("Proteína Whey Premium Chocolate 900g", "Mariana Oliveira", 5, "Dissolve bem e o sabor de chocolate é ótimo. Já é minha terceira compra.", 6);
        AddAvaliacao("Proteína Whey Premium Chocolate 900g", "Lucas Almeida", 4, "Bom custo-benefício. Só achei o pote um pouco grande para o pó.", 11);
        AddAvaliacao("Creatina Monohidratada 300g", "André Vieira", 5, "Chegou rápido e o estoque estava certinho.", 4);
        AddAvaliacao("Granola Crocante com Castanhas 300g", "Patrícia Nunes", 5, "Crocante de verdade e com bastantes castanhas.", 9);
        AddAvaliacao("Pasta de Amendoim Integral Sem Açúcar 500g", "Juliana Ribeiro", 5, "Pura, sem açúcar e muito cremosa.", 3);
        AddAvaliacao("Mel Orgânico Silvestre 500g", "Sofia Martins", 4, "Sabor excelente, só veio com um pouco de cristalização.", 7);
        AddAvaliacao("Barra Proteica Chocolate 60g", "Beatriz Campos", 3, "O sabor é bom, mas achei pequena para o preço.", 2, aprovada: false);

        // ── 20. CUPONS POR CLIENTE ────────────────────────────────────
        db.CupomClientes.AddRange(
            new CupomCliente { Id = seq.Next(nameof(CupomCliente)), EmpresaId = empresaId, CupomId = cupomIds["BEM-VINDO10"], ClienteId = C("Sofia Martins").Id },
            new CupomCliente { Id = seq.Next(nameof(CupomCliente)), EmpresaId = empresaId, CupomId = cupomIds["BEM-VINDO10"], ClienteId = C("André Vieira").Id }
        );

        // ── 21. FRETE POR ESTADO ──────────────────────────────────────
        var regioesFrete = new (string Uf, decimal Valor)[]
        {
            ("PE", 12.90m), ("PB", 22.90m), ("AL", 17.90m), ("RN", 27.90m)
        };
        int ordemRegiao = 0;
        foreach (var (uf, valor) in regioesFrete)
        {
            db.RegioesFrete.Add(new RegiaoFrete
            {
                Id = seq.Next(nameof(RegiaoFrete)),
                EmpresaId = empresaId,
                Uf = uf,
                Valor = valor,
                Ordem = ++ordemRegiao
            });
        }

        // ── 22. AVISOS DA EQUIPE ──────────────────────────────────────
        db.Avisos.AddRange(
            new Aviso { Id = seq.Next(nameof(Aviso)), EmpresaId = empresaId, Titulo = "Estoque de suplementos", Conteudo = "Chegou a reposição de whey e creatina. Priorizem atender os pedidos que estavam pendentes por falta de estoque.", DataPublicacao = H(2), SetorAlvoId = setorIds["Comercial"], AutorId = idAdmin },
            new Aviso { Id = seq.Next(nameof(Aviso)), EmpresaId = empresaId, Titulo = "Horário de sábado", Conteudo = "Neste sábado atendemos das 9h às 13h. As entregas saem até 11h.", DataPublicacao = H(4), AutorId = idAdmin },
            new Aviso { Id = seq.Next(nameof(Aviso)), EmpresaId = empresaId, Titulo = "Treinamento de atendimento", Conteudo = "Quinta-feira, 17h, treinamento rápido sobre o bot de atendimento. Presença da equipe de vendas.", DataPublicacao = H(1), SetorAlvoId = setorIds["Vendedor"], AutorId = idAdmin }
        );

        // ── 23. ENQUETES ─────────────────────────────────────────────
        int enqueteProdutos = seq.Next(nameof(Enquete));
        int enqueteHorario = seq.Next(nameof(Enquete));
        db.Enquetes.AddRange(
            new Enquete { Id = enqueteProdutos, EmpresaId = empresaId, Titulo = "Qual categoria ganha destaque na vitrine?", DataCriacao = H(2), DataExpiracao = hoje.AddDays(5), Ativa = true, AutorId = idAdmin },
            new Enquete { Id = enqueteHorario, EmpresaId = empresaId, Titulo = "Melhor horário para a promoção relâmpago?", DataCriacao = H(1), DataExpiracao = hoje.AddDays(3), Ativa = true, AutorId = idRenata }
        );
        int opSupl = seq.Next(nameof(OpcaoEnquete));
        int opAlim = seq.Next(nameof(OpcaoEnquete));
        int opSnack = seq.Next(nameof(OpcaoEnquete));
        int op10h = seq.Next(nameof(OpcaoEnquete));
        int op15h = seq.Next(nameof(OpcaoEnquete));
        int op19h = seq.Next(nameof(OpcaoEnquete));
        db.OpcoesEnquete.AddRange(
            new OpcaoEnquete { Id = opSupl, EmpresaId = empresaId, EnqueteId = enqueteProdutos, Texto = "Suplementos", Ordem = 1 },
            new OpcaoEnquete { Id = opAlim, EmpresaId = empresaId, EnqueteId = enqueteProdutos, Texto = "Alimentos Saudáveis", Ordem = 2 },
            new OpcaoEnquete { Id = opSnack, EmpresaId = empresaId, EnqueteId = enqueteProdutos, Texto = "Snacks", Ordem = 3 },
            new OpcaoEnquete { Id = op10h, EmpresaId = empresaId, EnqueteId = enqueteHorario, Texto = "10h", Ordem = 1 },
            new OpcaoEnquete { Id = op15h, EmpresaId = empresaId, EnqueteId = enqueteHorario, Texto = "15h", Ordem = 2 },
            new OpcaoEnquete { Id = op19h, EmpresaId = empresaId, EnqueteId = enqueteHorario, Texto = "19h", Ordem = 3 }
        );
        db.VotosEnquete.AddRange(
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteProdutos, OpcaoEnqueteId = opSupl, UsuarioId = idRenata, DataVoto = H(2, 3) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteProdutos, OpcaoEnqueteId = opAlim, UsuarioId = idJoao, DataVoto = H(2, 1) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteProdutos, OpcaoEnqueteId = opSupl, UsuarioId = idLia, DataVoto = H(1, 5) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteHorario, OpcaoEnqueteId = op15h, UsuarioId = idMarcos, DataVoto = H(1, 2) }
        );

        // ── 24. NOTIFICAÇÕES ────────────────────────────────────────
        db.Notificacoes.AddRange(
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, UsuarioDestinoId = idAdmin, Titulo = "Nova venda pelo site", Mensagem = "O pedido da Sofia Martins está pendente de confirmação.", Tipo = "info", Link = "/comercial/pedidos", Lida = false, CriadaEm = H(0, 2) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Financeiro", Titulo = "Parcela vencida", Mensagem = "A parcela do título da NutriFit venceu há 3 dias.", Tipo = "alerta", Link = "/financeiro/titulos", Lida = false, CriadaEm = H(0, 6) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Separação", Titulo = "Pedido aguardando separação", Mensagem = "Há 1 pedido em separação com 25 itens de creatina.", Tipo = "info", Link = "/separacao", Lida = true, CriadaEm = H(1) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Entregas", Titulo = "Rota do dia criada", Mensagem = "A rota de hoje saiu com 3 entregas.", Tipo = "sucesso", Link = "/logistica", Lida = true, CriadaEm = H(0, 5) }
        );

        // ── 25. FINANCEIRO: TÍTULOS E PARCELAS ───────────────────────
        void AddTitulo(string tipo, string descricao, string documento, int? clienteId, string status,
            DateTime emissao, DateTime? vencimento, string? observacao, (int Numero, decimal Valor, DateTime Venc, string Status, DateTime? Pagamento)[] parcelas)
        {
            int tituloId = seq.Next(nameof(Titulo));
            decimal pago = parcelas.Where(p => p.Pagamento != null).Sum(p => p.Valor);
            db.Titulos.Add(new Titulo
            {
                Id = tituloId,
                EmpresaId = empresaId,
                Tipo = tipo,
                Descricao = descricao,
                NumeroDocumento = documento,
                ValorTotal = parcelas.Sum(p => p.Valor),
                ValorPago = pago,
                Status = status,
                ClienteId = clienteId,
                DataEmissao = emissao,
                DataVencimento = vencimento,
                Observacao = observacao
            });
            foreach (var (numero, valor, venc, st, pag) in parcelas)
            {
                db.Parcelas.Add(new Parcela
                {
                    Id = seq.Next(nameof(Parcela)),
                    EmpresaId = empresaId,
                    TituloId = tituloId,
                    NumeroParcela = numero,
                    Valor = valor,
                    DataVencimento = venc,
                    DataPagamento = pag,
                    ValorPago = pag != null ? valor : null,
                    Status = st
                });
            }
        }
        AddTitulo("Receber", "Venda a prazo - Academia Corpo & Vida", "NF-3011", C("Academia Corpo & Vida LTDA").Id, "Parcial",
            H(18), hoje.AddDays(20), "Boleto faturado 30/60 dias.",
            new[] { (1, 890m, hoje.AddDays(-3), "Pago", (DateTime?)H(4)), (2, 890m, hoje.AddDays(20), "Pendente", (DateTime?)null) });
        AddTitulo("Receber", "Venda a prazo - NutriFit Alimentos", "NF-3014", C("NutriFit Alimentos LTDA").Id, "Vencido",
            H(40), hoje.AddDays(-9), "Cliente com parcela em atraso.",
            new[] { (1, 420m, hoje.AddDays(-9), "Atrasado", (DateTime?)null), (2, 420m, hoje.AddDays(21), "Pendente", (DateTime?)null) });
        AddTitulo("Receber", "Venda cartão - Mariana Oliveira", "CART-8841", C("Mariana Oliveira").Id, "Quitado",
            H(30), hoje.AddDays(-20), null,
            new[] { (1, 95m, hoje.AddDays(-20), "Pago", (DateTime?)H(20)), (2, 95m, hoje.AddDays(-10), "Pago", (DateTime?)H(10)) });
        AddTitulo("Receber", "Venda a prazo - Juliana Ribeiro", "NF-3018", C("Juliana Ribeiro").Id, "Aberto",
            H(4), hoje.AddDays(16), null,
            new[] { (1, 210m, hoje.AddDays(16), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Fornecedor VerdeLife - suplementos", "F-VL-771", null, "Aberto",
            H(8), hoje.AddDays(12), "Reposição de whey e creatina.",
            new[] { (1, 3150m, hoje.AddDays(12), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Aluguel da loja", "ALUG-12", null, "Quitado",
            H(14), hoje.AddDays(-4), null,
            new[] { (1, 2200m, hoje.AddDays(-4), "Pago", (DateTime?)H(4)) });
        AddTitulo("Pagar", "Energia elétrica - Neoenergia", "ENERG-2210", null, "Vencido",
            H(20), hoje.AddDays(-2), "Regularizar para não gerar multa.",
            new[] { (1, 410m, hoje.AddDays(-2), "Atrasado", (DateTime?)null) });
        AddTitulo("Pagar", "Folha de pagamento", "FOLHA-11", null, "Quitado",
            H(26), hoje.AddDays(-21), null,
            new[] { (1, 7800m, hoje.AddDays(-21), "Pago", (DateTime?)H(21)) });

        // ── 26. CARRINHOS ABANDONADOS ────────────────────────────────
        void AddCarrinho(string cpf, DateTime atualizadoEm, (Produto Produto, decimal Qtd)[] itens,
            (string Tipo, DateTime EnviadoEm, string? Erro)[] lembretes)
        {
            int carrinhoId = seq.Next(nameof(Carrinho));
            db.Carrinhos.Add(new Carrinho { Id = carrinhoId, EmpresaId = empresaId, CpfCnpj = cpf, AtualizadoEm = atualizadoEm });
            foreach (var (produto, qtd) in itens)
                db.CarrinhoItens.Add(new CarrinhoItem { Id = seq.Next(nameof(CarrinhoItem)), EmpresaId = empresaId, CarrinhoId = carrinhoId, ProdutoId = produto.Id, Quantidade = qtd });
            foreach (var (tipo, enviadoEm, erro) in lembretes)
                db.LembretesCarrinho.Add(new LembreteCarrinho { Id = seq.Next(nameof(LembreteCarrinho)), EmpresaId = empresaId, CarrinhoId = carrinhoId, Tipo = tipo, EnviadoEm = enviadoEm, Erro = erro });
        }
        AddCarrinho(C("Juliana Ribeiro").CpfCnpj, DateTime.UtcNow.AddHours(-2),
            new[] { (P("Barra Proteica Chocolate 60g"), 3m), (P("Pasta de Amendoim Integral Sem Açúcar 500g"), 1m) },
            new[] { ("email", DateTime.UtcNow.AddHours(-1), (string?)null) });
        AddCarrinho(C("Roberto Marques").CpfCnpj, DateTime.UtcNow.AddHours(-6),
            new[] { (P("Proteína Whey Premium Chocolate 900g"), 1m) },
            new[] { ("email", DateTime.UtcNow.AddHours(-4), (string?)"Falha ao enviar e-mail (SMTP não configurado)") });
        AddCarrinho(C("Beatriz Campos").CpfCnpj, DateTime.UtcNow.AddMinutes(-40),
            new[] { (P("Chocolate 80% Cacau Sem Açúcar 90g"), 2m), (P("Adoçante Stevia Líquida 100ml"), 1m) },
            Array.Empty<(string, DateTime, string?)>());

        // ── 27. CONSENTIMENTOS E LGPD ────────────────────────────────
        void AddConsentimento(Pedido pedido, string finalidade, DateTime quando)
        {
            db.Consentimentos.Add(new Consentimento
            {
                Id = seq.Next(nameof(Consentimento)),
                EmpresaId = empresaId,
                ClienteId = pedido.ClienteId,
                PedidoId = pedido.Id,
                CpfCnpj = pedido.CpfCnpj,
                Finalidade = finalidade,
                BaseLegal = "Consentimento",
                VersaoPolitica = "1.0",
                Origem = "Loja",
                Aceito = true,
                AceitoEm = quando,
                IpAddress = "189.45.120.10",
                UserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"
            });
        }
        AddConsentimento(pedidosCriados[13].Pedido, "ExecucaoDePedido", H(1));
        AddConsentimento(pedidosCriados[13].Pedido, "ComunicacaoDePedido", H(1));
        AddConsentimento(pedidosCriados[19].Pedido, "ExecucaoDePedido", H(0, 3));

        db.SolicitacoesTitular.AddRange(
            new SolicitacaoTitular { Id = seq.Next(nameof(SolicitacaoTitular)), EmpresaId = empresaId, ClienteId = C("Sofia Martins").Id, Tipo = "Acesso", Situacao = "Aberta", Descricao = "Quero saber quais dados pessoais a loja guarda sobre mim.", Origem = "Loja", AbertaEm = H(2), PrazoEm = H(2).AddDays(15) },
            new SolicitacaoTitular { Id = seq.Next(nameof(SolicitacaoTitular)), EmpresaId = empresaId, ClienteId = C("André Vieira").Id, Tipo = "Eliminacao", Situacao = "Atendida", Descricao = "Gostaria que meus dados de contato fossem eliminados.", Resposta = "Dados de contato anonimizados conforme o art. 18, IV da LGPD.", Origem = "Email", AbertaEm = H(9), PrazoEm = H(9).AddDays(15), AtendidaEm = H(7), AtendidaPorUsuarioId = idAdmin }
        );

        db.SugestoesBloqueioCliente.AddRange(
            new SugestaoBloqueioCliente { Id = seq.Next(nameof(SugestaoBloqueioCliente)), EmpresaId = empresaId, ClienteId = C("NutriFit Alimentos LTDA").Id, Motivo = "Parcela vencida há mais de 9 dias (R$ 420,00 em aberto).", Status = "Pendente", SugeridoPorUsuarioId = idAdmin, SugeridoEm = H(1) },
            new SugestaoBloqueioCliente { Id = seq.Next(nameof(SugestaoBloqueioCliente)), EmpresaId = empresaId, ClienteId = C("Sofia Martins").Id, Motivo = "Boleto em atraso.", Status = "Rejeitada", SugeridoPorUsuarioId = idRenata, SugeridoEm = H(5), AnalisadoPorUsuarioId = idAdmin, AnalisadoEm = H(4), ObservacaoAnalise = "Cliente quitou a parcela - mantida ativa." }
        );

        // ── 28. TENTATIVAS DE PAGAMENTO ──────────────────────────────
        var pedidoCartao = pedidosCriados[15].Pedido; // Pendente, pagamento em cartão
        var pedidoEmEntrega = pedidosCriados[12].Pedido;
        db.TentativasPagamento.AddRange(
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidoEmEntrega.Id, Provedor = "mercadopago", ExternoId = "mp-textil-2001", Metodo = "credito", Valor = pedidoEmEntrega.ValorFinal, Status = PagamentoTentativa.StatusAprovado, StatusProvedor = "approved", CriadaEm = H(1), ExpiraEm = H(1).AddHours(24), AprovadaEm = H(1), AtualizadaEm = H(1) },
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidoCartao.Id, Provedor = "mercadopago", ExternoId = "mp-textil-2002", Metodo = "credito", Valor = pedidoCartao.ValorFinal, Status = PagamentoTentativa.StatusRecusado, StatusProvedor = "rejected", Motivo = "Cartão recusado pelo emissor (saldo insuficiente).", CriadaEm = H(0, 5), ExpiraEm = H(0, 5).AddHours(24), AtualizadaEm = H(0, 5) },
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidoCartao.Id, Provedor = "mercadopago", ExternoId = "mp-textil-2003", Metodo = "credito", Valor = pedidoCartao.ValorFinal, Status = PagamentoTentativa.StatusPendente, StatusProvedor = "in_process", CriadaEm = H(0, 4), ExpiraEm = H(0, 4).AddHours(24), AtualizadaEm = H(0, 3) }
        );

        // ── 29. FILA DE IMPRESSÃO ────────────────────────────────────
        void AddImpressao(Pedido pedido, ItemPedido item, int modeloId, string tipo, string status, string? erro, string? canal)
        {
            db.TrabalhosImpressao.Add(new ImpressaoJob
            {
                Id = seq.Next(nameof(ImpressaoJob)),
                EmpresaId = empresaId,
                Tipo = tipo,
                PedidoId = pedido.Id,
                ItemPedidoId = item.Id,
                EtiquetaModeloId = modeloId,
                Status = status,
                Tentativas = status == "Pendente" ? 0 : 1,
                Impressora = "Térmica 58mm",
                ErroMensagem = erro,
                SolicitadoPorUsuarioId = idLia,
                SolicitadoEm = H(0, 2),
                IniciadoEm = status == "Pendente" ? null : H(0, 2),
                ConcluidoEm = status == "Impresso" ? H(0, 1) : null,
                Canal = canal
            });
        }
        AddImpressao(pedidosCriados[13].Pedido, pedidosCriados[13].Pedido.Itens.ElementAt(0), 2, "Expedicao", "Pendente", null, null);
        AddImpressao(pedidosCriados[19].Pedido, pedidosCriados[19].Pedido.Itens.ElementAt(0), 3, "Produto", "Impresso", null, "Agente");
        AddImpressao(pedidosCriados[17].Pedido, pedidosCriados[17].Pedido.Itens.ElementAt(0), 3, "Produto", "Erro", "Impressora offline (USB não encontrada).", null);

        // ── 30. PROSPECÇÃO ─────────────────────────────────────────
        var prospects = new (string Nome, string Fantasia, string Logradouro, string Numero, string Bairro, string Cidade, string Tel, string Email, string Categoria, double Rating, int Avaliacoes, string Status)[]
        {
            ("Studio Fit Academia", "Studio Fit", "Rua dos Navegantes", "150", "Boa Viagem", "Recife", "(81) 99111-2233", "contato@studiofit.com.br", "Academia", 4.7, 120, "Novo"),
            ("Clínica NutriVida", "NutriVida", "Av. Conselheiro Aguiar", "980", "Boa Viagem", "Recife", "(81) 99222-3344", "contato@nutrivida.com.br", "Clínica de nutrição", 4.9, 210, "Qualificado"),
            ("Empório do Grão", "Empório do Grão", "Rua da Aurora", "45", "Boa Vista", "Recife", "(81) 99333-4455", "vendas@emporiodograo.com.br", "Loja de produtos naturais", 4.5, 64, "Contatado"),
            ("Espaço Yoga Leve", "Yoga Leve", "Rua do Futuro", "320", "Graças", "Recife", "(81) 99444-5566", "oi@yogaleve.com.br", "Estúdio de yoga", 4.8, 51, "Novo"),
            ("Mercearia Sem Açúcar", "Sem Açúcar", "Av. Eng. Domingos Ferreira", "800", "Pina", "Recife", "(81) 99555-6677", "contato@merceariasemacucar.com.br", "Loja de alimentos saudáveis", 4.6, 88, "Contatado")
        };
        foreach (var p in prospects)
        {
            db.Prospects.Add(new Prospect
            {
                Id = seq.Next(nameof(Prospect)),
                EmpresaId = empresaId,
                NomeEmpresa = p.Nome,
                NomeFantasia = p.Fantasia,
                EnderecoCompleto = $"{p.Logradouro}, {p.Numero} — {p.Bairro} — {p.Cidade} — PE",
                Logradouro = p.Logradouro,
                Numero = p.Numero,
                Bairro = p.Bairro,
                Cidade = p.Cidade,
                Estado = "PE",
                Cep = "51000-000",
                Telefone = p.Tel,
                Email = p.Email,
                Categoria = p.Categoria,
                Rating = p.Rating,
                TotalAvaliacoes = p.Avaliacoes,
                Status = p.Status,
                Observacoes = p.Status == "Qualificado" ? "Interessada em parceria para revenda de suplementos." : "",
                DataCriacao = H(6),
                DataAtualizacao = H(2)
            });
        }

        await db.SaveChangesAsync();
        await seq.ReajustarSequenciasAsync(db);

        Console.WriteLine($"[Seed] Loja demonstrativa 'NaturalStore' criada (empresa #{empresaId}).");
    }

    /// <summary>
    /// Gera ids sequenciais acima do maior id existente nas tabelas.
    /// Usa SQL direto (sem query filters), pois o id é global (PK) mesmo
    /// com multi-tenancy — garante que ids explícitos nunca colidam com
    /// registros já existentes de outras empresas.
    /// </summary>
    private sealed class Seq
    {
        private static readonly string[] Tabelas =
        {
            "ConfiguracoesSistema", "Usuarios", "UsuarioSetores", "Setores", "MeiosPagamento", "Clientes", "Contatos", "Produtos",
            "ProdutoVariacoes", "AvaliacoesProduto", "Departamentos",
            "Categorias", "SubCategorias", "Marcas", "Pedidos", "ItensPedido", "Veiculos", "Rotas",
            "Entregas", "Conversas", "Mensagens", "AtendimentoLeads", "Banners", "BotsConfig",
            "Promocoes", "PromocoesProduto", "PromocoesRegra", "Cupons", "CupomProdutos", "CupomClientes", "FaixasFrete",
            "RegioesFrete", "Avisos", "Enquetes", "OpcoesEnquete", "VotosEnquete", "Notificacoes",
            "Titulos", "Parcelas", "Carrinhos", "CarrinhoItens", "LembretesCarrinho", "Consentimentos",
            "SolicitacoesTitular", "SugestoesBloqueioCliente", "TentativasPagamento", "TrabalhosImpressao", "Prospects"
        };

        private static string TabelaDaEntidade(string entidade) => entidade switch
        {
            "Setor" => "Setores",
            "MeioPagamento" => "MeiosPagamento",
            "ProdutoVariacao" => "ProdutoVariacoes",
            "AvaliacaoProduto" => "AvaliacoesProduto",
            "CupomProduto" => "CupomProdutos",
            "CupomCliente" => "CupomClientes",
            "RegiaoFrete" => "RegioesFrete",
            "Aviso" => "Avisos",
            "Enquete" => "Enquetes",
            "OpcaoEnquete" => "OpcoesEnquete",
            "VotoEnquete" => "VotosEnquete",
            "Notificacao" => "Notificacoes",
            "Titulo" => "Titulos",
            "Parcela" => "Parcelas",
            "Carrinho" => "Carrinhos",
            "CarrinhoItem" => "CarrinhoItens",
            "LembreteCarrinho" => "LembretesCarrinho",
            "Consentimento" => "Consentimentos",
            "SolicitacaoTitular" => "SolicitacoesTitular",
            "SugestaoBloqueioCliente" => "SugestoesBloqueioCliente",
            "PagamentoTentativa" => "TentativasPagamento",
            "ImpressaoJob" => "TrabalhosImpressao",
            "Prospect" => "Prospects",
            "PromocaoRegra" => "PromocoesRegra",
            "FaixaFrete" => "FaixasFrete",
            "Contato" => "Contatos",
            "Departamento" => "Departamentos",
            "Categoria" => "Categorias",
            "SubCategoria" => "SubCategorias",
            "Marca" => "Marcas",
            "Mensagem" => "Mensagens",
            "Conversa" => "Conversas",
            "Pedido" => "Pedidos",
            "Produto" => "Produtos",
            "ItemPedido" => "ItensPedido",
            "PromocaoProduto" => "PromocoesProduto",
            "Cliente" => "Clientes",
            "Usuario" => "Usuarios",
            "Veiculo" => "Veiculos",
            "Rota" => "Rotas",
            "Entrega" => "Entregas",
            "Promocao" => "Promocoes",
            "Cupom" => "Cupons",
            "AtendimentoLead" => "AtendimentoLeads",
            "Banner" => "Banners",
            "BotConfig" => "BotsConfig",
            "ConfiguracaoSistema" => "ConfiguracoesSistema",
            _ => entidade
        };

        private readonly Dictionary<string, long> _contadores = new();

        public Seq(AppDbContext db)
        {
            foreach (var nome in Tabelas)
                _contadores[nome] = MaxIdAsync(db, nome).GetAwaiter().GetResult();
        }

        public int Next(string entidade) => (int)++_contadores[TabelaDaEntidade(entidade)];

        private static async Task<int> MaxIdAsync(AppDbContext db, string tabela)
        {
            try
            {
                var sql = $@"SELECT COALESCE(MAX(""Id""), 0) AS ""Value"" FROM ""{tabela}""";
                return await db.Database.SqlQueryRaw<int>(sql, Array.Empty<object>()).SingleOrDefaultAsync();
            }
            catch
            {
                return 0;
            }
        }

        /// <summary>
        /// Realinha as sequences de identidade do PostgreSQL após inserir
        /// com ids explícitos, para não conflitar com a criação futura de
        /// registros via API.
        /// </summary>
        public async Task ReajustarSequenciasAsync(AppDbContext db)
        {
            foreach (var t in Tabelas)
            {
                try
                {
                    var sql =
                        $@"SELECT setval(pg_get_serial_sequence('""{t}""', 'Id'),
                                GREATEST((SELECT COALESCE(MAX(""Id""),1) FROM ""{t}""), 1), true);";
                    await db.Database.ExecuteSqlRawAsync(sql);
                }
                catch
                {
                    // tabela sem sequence de identidade — ignora
                }
            }
        }
    }
}