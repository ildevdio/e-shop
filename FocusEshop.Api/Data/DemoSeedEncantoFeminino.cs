using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Data;

/// <summary>
/// Configuração demonstrativa da loja "Encanto Feminino" (moda feminina,
/// Paulista/Olinda/Recife): identidade visual, catálogo, estoque, clientes,
/// pedidos, atendimentos, frete, financeiro e equipe. Tudo fictício e
/// idempotente: só grava se a loja ainda não tiver catálogo.
/// </summary>
public static class DemoSeedEncantoFeminino
{
    private const string Slug = "encanto-feminino";

    public static async Task SeedAsync(AppDbContext db)
    {
        var empresa = await db.ConfiguracoesSistema.IgnoreQueryFilters().FirstOrDefaultAsync(c => c.Slug == Slug);
        if (empresa != null && await db.Produtos.IgnoreQueryFilters().AnyAsync(p => p.EmpresaId == empresa.Id))
            return;

        var seq = new Seq(db);

        // ── 1. EMPRESA / IDENTIDADE VISUAL ────────────────────────────
        int empresaId;
        if (empresa == null)
        {
            empresaId = seq.Next(nameof(ConfiguracaoSistema));
            empresa = new ConfiguracaoSistema
            {
                Id = empresaId,
                NomeEmpresa = "Encanto Feminino",
                Slug = Slug,
                Cnpj = "00.000.000/0000-02",
                Slogan = "Moda feminina que encanta.",
                Endereco = "Rua Adeilson João Alves da Silva, 102 — Centro — Paulista — PE — CEP 53401-410",
                Cep = "53401-410",
                Logradouro = "Rua Adeilson João Alves da Silva",
                Numero = "102",
                Bairro = "Centro",
                Cidade = "Paulista",
                Estado = "PE",
                Telefone = "(81) 99949-2077",
                CorPrincipal = "#3f1430",
                CorSecundaria = "#e6b4b4",
                CorFonte = "#1A1917",
                Fonte = "classica",
                DesignEcommerce = "pop",
                TituloHero = "Vista o seu encanto.",
                SubtextoHero = "Lingerie, moda praia, vestidos e acessórios para você brilhar todos os dias.",
                ExibirNomeAbaixoLogo = true,
                TipoMenu = "dock",
                TipoCarrinho = "pagina",
                HeroImagemTipo = "produto",
                FreteAtivo = true,
                TipoEmpresa = "distribuidora",
                SeparacaoAtiva = true,
                ConferenciaAtiva = true,
                EntregaTerceirizada = false,
                UsarRotas = true,
                UsarPeso = true,
                Ativo = true
            };
            db.ConfiguracoesSistema.Add(empresa);
        }
        else
        {
            empresaId = empresa.Id;
            // Só completa o que está vazio / genérico - não sobrescreve o
            // cadastro da loja (nome, CNPJ, endereço e cores ficam como estão).
            empresa.LogoUrl = "https://placehold.co/520x180/3f1430/ffffff.png?text=Encanto%20Feminino";
            empresa.Telefone = string.IsNullOrWhiteSpace(empresa.Telefone) ? "(81) 99949-2077" : empresa.Telefone;
            empresa.Slogan = string.IsNullOrWhiteSpace(empresa.Slogan) ? "Moda feminina que encanta." : empresa.Slogan;
            empresa.CorFonte = "#1A1917";
            empresa.ExibirNomeAbaixoLogo = true;
            empresa.FreteAtivo = true;
            empresa.HeroImagemTipo = "produto";
            empresa.TituloHero = "Vista o seu encanto.";
            empresa.SubtextoHero = "Lingerie, moda praia, vestidos e acessórios para você brilhar todos os dias.";
        }

        // Página de links (Linktree) e configuração visual da vitrine.
        empresa.LinksBio = "[{\"tipo\":\"link\",\"titulo\":\"Loja virtual\",\"url\":\"/encanto-feminino/commerce\",\"icone\":\"🛍️\"},{\"tipo\":\"link\",\"titulo\":\"Instagram @useencantofemininomoda\",\"url\":\"https://www.instagram.com/useencantofemininomoda/\",\"icone\":\"📸\"},{\"tipo\":\"link\",\"titulo\":\"WhatsApp (81) 99949-2077\",\"url\":\"https://wa.me/5581999492077\",\"icone\":\"💬\"},{\"tipo\":\"link\",\"titulo\":\"Fale com nossa equipe\",\"url\":\"https://wa.me/5581999492077?text=Ol%C3%A1!%20Vim%20pelo%20site%20da%20Encanto\",\"icone\":\"✨\"}]";
        empresa.LinktreeAparencia = "{\"temaFundo\":\"gradiente\",\"corFundo1\":\"#fdf7f8\",\"corFundo2\":\"#3f1430\",\"imagemFundoUrl\":\"\",\"escurecerImagem\":40,\"formatoBotao\":\"cheio\",\"raioBotao\":14,\"sombraBotao\":true,\"formatoAvatar\":\"circular\",\"mostrarSlogan\":true,\"fonteTitulo\":\"serifada\"}";
        empresa.StorefrontSchemaVersion = 1;
        empresa.StorefrontDraftJson = StorefrontJson;
        empresa.StorefrontPublishedJson = StorefrontJson;

        // ── 2. SETORES DA EQUIPE ─────────────────────────────────────
        var novosSetores = new (string Nome, string Categorias)[]
        {
            ("Comercial", "Vendas;Clientes;Pedidos"),
            ("Separação", "Expedição;Conferência"),
            ("Logística", "Roteirização;Entregas"),
            ("Conferência", "Qualidade;Embarque"),
            ("Entregas", "Fretes;Rastreamento"),
            ("Financeiro", "Títulos;Parcelas;Relatórios"),
            ("Vendedor", "Prospecção;Negociação")
        };
        var setorIds = new Dictionary<string, int>();
        var setoresExistentes = await db.Setores.IgnoreQueryFilters()
            .Where(s => s.EmpresaId == empresaId).ToListAsync();
        foreach (var s in setoresExistentes) setorIds[s.Nome] = s.Id;
        foreach (var (nome, categorias) in novosSetores)
        {
            if (setorIds.ContainsKey(nome)) continue;
            int id = seq.Next(nameof(Setor));
            setorIds[nome] = id;
            db.Setores.Add(new Setor { Id = id, EmpresaId = empresaId, Nome = nome, Categorias = categorias });
        }

        // ── 3. EQUIPE ───────────────────────────────────────────────
        string hashAdmin = BCrypt.Net.BCrypt.HashPassword("admin123");
        string hashUser = BCrypt.Net.BCrypt.HashPassword("123456");

        var admin = await db.Usuarios.IgnoreQueryFilters()
            .FirstOrDefaultAsync(u => u.EmpresaId == empresaId && u.UsuarioLogin == "admin");
        int idAdmin;
        if (admin == null)
        {
            idAdmin = seq.Next(nameof(Usuario));
            db.Usuarios.Add(new Usuario { Id = idAdmin, EmpresaId = empresaId, Nome = "Admin Encanto Feminino", UsuarioLogin = "admin", SenhaHash = hashAdmin, Role = "AdminMaster", Ativo = true });
        }
        else
        {
            idAdmin = admin.Id;
            // Senha de demonstração conhecida para a apresentação.
            admin.SenhaHash = hashAdmin;
        }

        int idCamila = seq.Next(nameof(Usuario));
        int idRita = seq.Next(nameof(Usuario));
        int idSofia = seq.Next(nameof(Usuario));
        int idDiego = seq.Next(nameof(Usuario));
        int idAnderson = seq.Next(nameof(Usuario));

        db.Usuarios.AddRange(
            new Usuario { Id = idCamila, EmpresaId = empresaId, Nome = "Camila Duarte (Vendedora)", UsuarioLogin = "camila", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idRita, EmpresaId = empresaId, Nome = "Rita Barbosa (Separadora)", UsuarioLogin = "rita", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idSofia, EmpresaId = empresaId, Nome = "Sofia Lemos (Conferente)", UsuarioLogin = "sofia", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idDiego, EmpresaId = empresaId, Nome = "Diego Alves (Logística)", UsuarioLogin = "diego", SenhaHash = hashUser, Role = "Comum", Ativo = true },
            new Usuario { Id = idAnderson, EmpresaId = empresaId, Nome = "Anderson Farias (Motoboy)", UsuarioLogin = "anderson", SenhaHash = hashUser, Role = "Comum", Ativo = true }
        );

        void Setor(int usuarioId, string nomeSetor)
        {
            if (setorIds.TryGetValue(nomeSetor, out var setorId))
                db.UsuarioSetores.Add(new UsuarioSetor { UsuarioId = usuarioId, SetorId = setorId, EmpresaId = empresaId });
        }
        foreach (var nome in new[] { "Comercial", "Separação", "Logística", "Conferência", "Entregas", "Financeiro", "Vendedor", "Atendimento" })
            Setor(idAdmin, nome);
        Setor(idCamila, "Comercial");
        Setor(idCamila, "Vendedor");
        Setor(idRita, "Separação");
        Setor(idSofia, "Conferência");
        Setor(idDiego, "Logística");
        Setor(idDiego, "Entregas");
        Setor(idAnderson, "Entregas");

        // ── 4. MEIOS DE PAGAMENTO ────────────────────────────────────
        if (!await db.MeiosPagamento.IgnoreQueryFilters().AnyAsync(m => m.EmpresaId == empresaId && m.Tipo == "Boleto"))
        {
            db.MeiosPagamento.Add(new MeioPagamento
            {
                Id = seq.Next(nameof(MeioPagamento)),
                EmpresaId = empresaId,
                Nome = "Boleto",
                Tipo = "Boleto",
                PermiteParcelamento = false,
                ParcelasMaximas = 0,
                TaxaPercentual = 0,
                TaxaFixa = 0,
                Ativo = true,
                Ordem = 5
            });
        }

        // ── 5. HIERARQUIA: DEPARTAMENTOS → CATEGORIAS → SUBCATEGORIAS ──
        var departamentos = new (string Nome, int Ordem, string Cor, string Descricao)[]
        {
            ("Lingerie & Íntima", 1, "a03c5a", "Conjuntos, camisolas e peças que abraçam o corpo."),
            ("Moda Praia", 2, "f2a65a", "Biquínis, maiôs e saídas de praia para brilhar."),
            ("Roupas Femininas", 3, "3f1430", "Vestidos, blusas, calças e muito mais."),
            ("Acessórios", 4, "c9a227", "Bolsas, bijuterias e óculos para completar o look."),
            ("Calçados", 5, "8d6e63", "Sandálias, sapatilhas e tênis."),
            ("Beleza & Cuidados", 6, "7fb069", "Perfumes, cremes e maquiagem.")
        };
        var depIds = new Dictionary<string, int>();
        var corPorDepto = new Dictionary<string, string>();
        // Fotos reais dos departamentos (Wikimedia Commons, licenças livres).
        var fotoPorDepto = new Dictionary<string, string>
        {
            ["Lingerie & Íntima"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Lingerie_Shop_-_geograph.org.uk_-_939596.jpg/500px-Lingerie_Shop_-_geograph.org.uk_-_939596.jpg",
            ["Moda Praia"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/78/Body-skin_swimsuit_selling_in_the_shopping_mall.jpg/500px-Body-skin_swimsuit_selling_in_the_shopping_mall.jpg",
            ["Roupas Femininas"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/HK_Causeway_Bay_Lee_Garden_Hermes_Shop.JPG/500px-HK_Causeway_Bay_Lee_Garden_Hermes_Shop.JPG",
            ["Acessórios"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/85/African_bags_and_jewelry_aburi_gardens_02.jpg/500px-African_bags_and_jewelry_aburi_gardens_02.jpg",
            ["Calçados"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/54/90s_Style_Silver_Peeptoe_Heels_with_White_Soles_%2821184754478%29.jpg/500px-90s_Style_Silver_Peeptoe_Heels_with_White_Soles_%2821184754478%29.jpg",
            ["Beleza & Cuidados"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bc/Cosmetics.JPG/500px-Cosmetics.JPG",
        };
        foreach (var (nome, ordem, cor, descricao) in departamentos)
        {
            int id = seq.Next(nameof(Departamento));
            depIds[nome] = id;
            corPorDepto[nome] = cor;
            db.Departamentos.Add(new Departamento
            {
                Id = id,
                EmpresaId = empresaId,
                Nome = nome,
                Ordem = ordem,
                FotoUrl = fotoPorDepto.GetValueOrDefault(nome) ?? $"https://placehold.co/560x400/{cor}/ffffff.png?text=" + Uri.EscapeDataString(nome),
                Descricao = descricao,
                Ativo = true
            });
        }

        var hierarquia = new (string Dept, string Cat, string[] Subs)[]
        {
            ("Lingerie & Íntima", "Conjuntos", Array.Empty<string>()),
            ("Lingerie & Íntima", "Sutiãs", Array.Empty<string>()),
            ("Lingerie & Íntima", "Calcinhas", Array.Empty<string>()),
            ("Lingerie & Íntima", "Camisolas & Sleepwear", Array.Empty<string>()),
            ("Moda Praia", "Biquínis", Array.Empty<string>()),
            ("Moda Praia", "Maiôs", Array.Empty<string>()),
            ("Moda Praia", "Saídas de Praia", Array.Empty<string>()),
            ("Roupas Femininas", "Vestidos", new[] { "Midi", "Festa", "Curtos" }),
            ("Roupas Femininas", "Blusas & Camisas", Array.Empty<string>()),
            ("Roupas Femininas", "Calças & Shorts", Array.Empty<string>()),
            ("Roupas Femininas", "Saias", Array.Empty<string>()),
            ("Roupas Femininas", "Peças Únicas", Array.Empty<string>()),
            ("Acessórios", "Bolsas", new[] { "Tote", "Clutch" }),
            ("Acessórios", "Bijuterias", new[] { "Colares", "Brincos" }),
            ("Acessórios", "Óculos", Array.Empty<string>()),
            ("Acessórios", "Cintos", Array.Empty<string>()),
            ("Calçados", "Sandálias", new[] { "Salto", "Rasteira" }),
            ("Calçados", "Sapatilhas", Array.Empty<string>()),
            ("Calçados", "Tênis", Array.Empty<string>()),
            ("Beleza & Cuidados", "Perfumaria", Array.Empty<string>()),
            ("Beleza & Cuidados", "Skincare", Array.Empty<string>()),
            ("Beleza & Cuidados", "Maquiagem", Array.Empty<string>())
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

        // ── 6. MARCAS ────────────────────────────────────────────────
        var marcas = new (string Nome, string Cor)[]
        {
            ("Encanto", "#3f1430"),
            ("Lumière", "#b76e79"),
            ("Bella Íntima", "#a03c5a"),
            ("Solar Praia", "#f2a65a"),
            ("Aurora Acessórios", "#c9a227"),
            ("Pé de Anjo", "#8d6e63"),
            ("Rivière", "#6d597a"),
            ("Nativa Beleza", "#7fb069")
        };
        var marcaIds = new Dictionary<string, int>();
        foreach (var (nome, cor) in marcas)
        {
            int id = seq.Next(nameof(Marca));
            marcaIds[nome] = id;
            db.Marcas.Add(new Marca { Id = id, EmpresaId = empresaId, Nome = nome, Cor = cor });
        }

        // ── 7. PRODUTOS ──────────────────────────────────────────────
        var prodSpecs = new (string Nome, string CodigoERP, string Slot, string Marca,
            decimal Varejo, decimal Custo, decimal Atacado, int MinAtacado, decimal Estoque, bool Destaque,
            string Embalagem, string UnidadeVenda, decimal PesoUnidade)[]
        {
            ("Conjunto de Renda Aurora", "EF-LIN-CONJ-01", "Lingerie & Íntima/Conjuntos", "Bella Íntima", 89.90m, 42.00m, 69.90m, 3, 24, true, "P/M/G", "un", 0.15m),
            ("Sutiã Básico Algodão com Bojo", "EF-LIN-SUTIA-02", "Lingerie & Íntima/Sutiãs", "Bella Íntima", 49.90m, 22.00m, 39.90m, 3, 40, false, "P/M/G", "un", 0.10m),
            ("Calcinha de Renda Kit 3 Peças", "EF-LIN-CALC-03", "Lingerie & Íntima/Calcinhas", "Bella Íntima", 39.90m, 18.00m, 29.90m, 5, 60, true, "P/M/G", "un", 0.08m),
            ("Calcinha Algodão Cós Livre", "EF-LIN-CALC-04", "Lingerie & Íntima/Calcinhas", "Bella Íntima", 14.90m, 6.00m, 9.90m, 6, 80, false, "P/M/G", "un", 0.05m),
            ("Conjunto Cetim Bordado Vinho", "EF-LIN-CONJ-05", "Lingerie & Íntima/Conjuntos", "Lumière", 129.90m, 62.00m, 99.90m, 3, 12, true, "P/M/G", "un", 0.20m),
            ("Camisola de Cetim Longa", "EF-LIN-CAMI-06", "Lingerie & Íntima/Camisolas & Sleepwear", "Lumière", 99.90m, 47.00m, 79.90m, 3, 15, false, "P/M/G", "un", 0.25m),
            ("Baby Doll Renda Preta", "EF-LIN-CAMI-07", "Lingerie & Íntima/Camisolas & Sleepwear", "Lumière", 79.90m, 36.00m, 59.90m, 3, 10, false, "P/M/G", "un", 0.15m),
            ("Robe Curto Felpudo Rosé", "EF-LIN-CAMI-08", "Lingerie & Íntima/Camisolas & Sleepwear", "Bella Íntima", 69.90m, 32.00m, 54.90m, 3, 18, false, "Único", "un", 0.30m),
            ("Body de Renda Vinho", "EF-LIN-CONJ-09", "Lingerie & Íntima/Conjuntos", "Lumière", 119.90m, 55.00m, 94.90m, 3, 9, true, "P/M/G", "un", 0.15m),
            ("Biquíni Cortininha Estampado", "EF-PRA-BIQ-10", "Moda Praia/Biquínis", "Solar Praia", 79.90m, 34.00m, 59.90m, 3, 22, true, "P/M/G", "un", 0.12m),
            ("Biquíni Fio Dourado", "EF-PRA-BIQ-11", "Moda Praia/Biquínis", "Solar Praia", 69.90m, 30.00m, 49.90m, 3, 0, false, "P/M/G", "un", 0.10m),
            ("Maiô Recortes Preto", "EF-PRA-MAIO-12", "Moda Praia/Maiôs", "Solar Praia", 99.90m, 45.00m, 79.90m, 3, 14, true, "P/M/G", "un", 0.15m),
            ("Saída de Praia Crochê", "EF-PRA-SAID-13", "Moda Praia/Saídas de Praia", "Solar Praia", 89.90m, 40.00m, 69.90m, 3, 11, false, "Único", "un", 0.20m),
            ("Kimono Praia Estampado", "EF-PRA-SAID-14", "Moda Praia/Saídas de Praia", "Solar Praia", 74.90m, 33.00m, 59.90m, 3, 13, false, "Único", "un", 0.18m),
            ("Vestido Midi Floral", "EF-ROU-VES-15", "Roupas Femininas/Vestidos/Midi", "Encanto", 139.90m, 65.00m, 109.90m, 3, 16, true, "P/M/G", "un", 0.30m),
            ("Vestido Longo de Festa Bordado", "EF-ROU-VES-16", "Roupas Femininas/Vestidos/Festa", "Encanto", 249.90m, 119.00m, 199.90m, 3, 7, true, "P/M/G", "un", 0.45m),
            ("Vestido Curto Canelado", "EF-ROU-VES-17", "Roupas Femininas/Vestidos/Curtos", "Encanto", 89.90m, 40.00m, 69.90m, 3, 20, false, "P/M/G", "un", 0.20m),
            ("Blusa Cropped Canelada", "EF-ROU-BLU-18", "Roupas Femininas/Blusas & Camisas", "Encanto", 49.90m, 20.00m, 39.90m, 5, 35, false, "P/M/G", "un", 0.12m),
            ("Camisa Oversized Off-White", "EF-ROU-BLU-19", "Roupas Femininas/Blusas & Camisas", "Encanto", 79.90m, 35.00m, 61.90m, 3, 18, false, "P/M/G", "un", 0.20m),
            ("Calça Wide Leg Jeans", "EF-ROU-CAL-20", "Roupas Femininas/Calças & Shorts", "Encanto", 129.90m, 58.00m, 99.90m, 3, 12, true, "36/38/40/42", "un", 0.50m),
            ("Short Jeans Cintura Alta", "EF-ROU-CAL-21", "Roupas Femininas/Calças & Shorts", "Encanto", 79.90m, 34.00m, 59.90m, 3, 25, false, "36/38/40/42", "un", 0.30m),
            ("Saia Plissada Midi", "EF-ROU-SAI-22", "Roupas Femininas/Saias", "Encanto", 99.90m, 44.00m, 79.90m, 3, 0, false, "P/M/G", "un", 0.25m),
            ("Macacão Alfaiataria", "EF-ROU-PEC-23", "Roupas Femininas/Peças Únicas", "Encanto", 169.90m, 76.00m, 129.90m, 3, 6, false, "P/M/G", "un", 0.40m),
            ("Conjunto Alfaiataria Crepe", "EF-ROU-PEC-24", "Roupas Femininas/Peças Únicas", "Encanto", 189.90m, 85.00m, 149.90m, 3, 5, true, "P/M/G", "un", 0.45m),
            ("Bolsa Tote Couro Ecológico", "EF-ACE-BOL-25", "Acessórios/Bolsas/Tote", "Aurora Acessórios", 149.90m, 68.00m, 119.90m, 3, 8, true, "Único", "un", 0.60m),
            ("Clutch Dourada de Festa", "EF-ACE-BOL-26", "Acessórios/Bolsas/Clutch", "Aurora Acessórios", 79.90m, 34.00m, 59.90m, 3, 12, false, "Único", "un", 0.30m),
            ("Colar Dourado Pingente Coração", "EF-ACE-BIJ-27", "Acessórios/Bijuterias/Colares", "Aurora Acessórios", 39.90m, 15.00m, 29.90m, 5, 30, true, "Único", "un", 0.03m),
            ("Brinco Argola Torcida Dourada", "EF-ACE-BIJ-28", "Acessórios/Bijuterias/Brincos", "Aurora Acessórios", 29.90m, 11.00m, 19.90m, 5, 42, false, "Único", "un", 0.02m),
            ("Kit 5 Anéis Ajustáveis", "EF-ACE-BIJ-29", "Acessórios/Bijuterias", "Aurora Acessórios", 34.90m, 13.00m, 24.90m, 5, 26, false, "Único", "un", 0.03m),
            ("Óculos de Sol Gatinho Preto", "EF-ACE-OCU-30", "Acessórios/Óculos", "Rivière", 59.90m, 24.00m, 44.90m, 3, 17, false, "Único", "un", 0.05m),
            ("Cinto Fino Dourado", "EF-ACE-CIN-31", "Acessórios/Cintos", "Aurora Acessórios", 44.90m, 18.00m, 34.90m, 3, 21, false, "P/M/G", "un", 0.08m),
            ("Necessaire Média Rosé", "EF-ACE-BOL-32", "Acessórios/Bolsas", "Aurora Acessórios", 39.90m, 16.00m, 29.90m, 5, 27, false, "Único", "un", 0.20m),
            ("Sandália Salto Bloco Nude", "EF-CAL-SAN-33", "Calçados/Sandálias/Salto", "Pé de Anjo", 119.90m, 54.00m, 94.90m, 3, 10, true, "34/35/36/37/38", "un", 0.40m),
            ("Sandália Rasteira Tiras Dourada", "EF-CAL-SAN-34", "Calçados/Sandálias/Rasteira", "Pé de Anjo", 69.90m, 30.00m, 49.90m, 3, 22, false, "34/35/36/37/38", "un", 0.25m),
            ("Sapatilha Bico Fino Preta", "EF-CAL-SAP-35", "Calçados/Sapatilhas", "Pé de Anjo", 89.90m, 39.00m, 69.90m, 3, 14, false, "34/35/36/37/38", "un", 0.30m),
            ("Mule Salto Médio Vinho", "EF-CAL-SAN-36", "Calçados/Sandálias/Salto", "Pé de Anjo", 109.90m, 48.00m, 84.90m, 3, 8, false, "34/35/36/37/38", "un", 0.35m),
            ("Tênis Branco Casual", "EF-CAL-TEN-37", "Calçados/Tênis", "Rivière", 139.90m, 62.00m, 109.90m, 3, 11, true, "34/35/36/37/38", "un", 0.45m),
            ("Perfume Floral Encanto 100ml", "EF-BEL-PER-38", "Beleza & Cuidados/Perfumaria", "Nativa Beleza", 189.90m, 90.00m, 159.90m, 3, 9, true, "100ml", "un", 0.30m),
            ("Hidratante Corporal Rosé 200ml", "EF-BEL-SKI-39", "Beleza & Cuidados/Skincare", "Nativa Beleza", 39.90m, 16.00m, 29.90m, 5, 33, false, "200ml", "un", 0.22m),
            ("Kit Gloss Hidratante 3 Cores", "EF-BEL-MAQ-40", "Beleza & Cuidados/Maquiagem", "Nativa Beleza", 49.90m, 20.00m, 39.90m, 5, 28, true, "3 un", "un", 0.05m),
            ("Sérum Facial Vitamina C", "EF-BEL-SKI-41", "Beleza & Cuidados/Skincare", "Nativa Beleza", 69.90m, 30.00m, 54.90m, 3, 19, true, "30ml", "un", 0.08m),
            ("Paleta de Sombras Nude", "EF-BEL-MAQ-42", "Beleza & Cuidados/Maquiagem", "Nativa Beleza", 59.90m, 25.00m, 44.90m, 3, 24, false, "12 cores", "un", 0.10m)
        };

        // Fotos reais dos produtos (Wikimedia Commons + Flickr CC, licenças livres), por código ERP.
        var fotos = new Dictionary<string, string>
        {
            ["EF-LIN-CONJ-01"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1e/Model_in_black_lingerie_at_Western_Canada_Fashion_Week_2016_Spring_-_Edmonton.jpg/500px-Model_in_black_lingerie_at_Western_Canada_Fashion_Week_2016_Spring_-_Edmonton.jpg",
            ["EF-LIN-SUTIA-02"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d8/Bandeau_bra_%28AM_2000.93.155-2%29.jpg/500px-Bandeau_bra_%28AM_2000.93.155-2%29.jpg",
            ["EF-LIN-CALC-03"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2b/Calvin_Klein_underwear_and_Kunert_Raffinesse_Net_tights_in_the_colour_powder_and_a_blouse_-_light-footed_pose.jpg/500px-Calvin_Klein_underwear_and_Kunert_Raffinesse_Net_tights_in_the_colour_powder_and_a_blouse_-_light-footed_pose.jpg",
            ["EF-LIN-CALC-04"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/89/Knickers1.jpg/500px-Knickers1.jpg",
            ["EF-LIN-CONJ-05"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/Satincorset.jpg/500px-Satincorset.jpg",
            ["EF-LIN-CAMI-06"] = "https://upload.wikimedia.org/wikipedia/commons/f/f8/Satinnightgownandrobe.jpg",
            ["EF-LIN-CAMI-07"] = "https://upload.wikimedia.org/wikipedia/commons/0/08/Baby_doll_nightie.jpg",
            ["EF-LIN-CAMI-08"] = "https://upload.wikimedia.org/wikipedia/commons/a/a2/Bademantel.JPG",
            ["EF-LIN-CONJ-09"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Lined_lace_bodysuit_as_part_of_a_typical_window_portrait_in_lingerie_-_Joanna_Eva_Photomodel.jpg/500px-Lined_lace_bodysuit_as_part_of_a_typical_window_portrait_in_lingerie_-_Joanna_Eva_Photomodel.jpg",
            ["EF-PRA-BIQ-10"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c4/Brunette_in_bikini_on_beach.jpg/500px-Brunette_in_bikini_on_beach.jpg",
            ["EF-PRA-BIQ-11"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/40/Bikini_beach_volleyball.jpg/500px-Bikini_beach_volleyball.jpg",
            ["EF-PRA-MAIO-12"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/19/Chloe_Sutton_-_USA_Swimsuit_%284661622460%29_%28alternate_version%29.jpg/500px-Chloe_Sutton_-_USA_Swimsuit_%284661622460%29_%28alternate_version%29.jpg",
            ["EF-PRA-SAID-13"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/Tasty_Chinese_model_on_a_boat_at_the_beach._%286772360467%29.jpg/500px-Tasty_Chinese_model_on_a_boat_at_the_beach._%286772360467%29.jpg",
            ["EF-PRA-SAID-14"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/77/Khalili_Collection_Kimono_02.jpg/500px-Khalili_Collection_Kimono_02.jpg",
            ["EF-ROU-VES-15"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c6/Fashion_Study-_Woman_in_a_White_Floral_Dress_MET_DP809410.jpg/500px-Fashion_Study-_Woman_in_a_White_Floral_Dress_MET_DP809410.jpg",
            ["EF-ROU-VES-16"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/1912_evening_dress.jpg/500px-1912_evening_dress.jpg",
            ["EF-ROU-VES-17"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Woman_in_Black_Dress_1986.65.120_1a.jpg/500px-Woman_in_Black_Dress_1986.65.120_1a.jpg",
            ["EF-ROU-BLU-18"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Teen_in_crop_top_with_tight_jeans.jpg/500px-Teen_in_crop_top_with_tight_jeans.jpg",
            ["EF-ROU-BLU-19"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Woman_in_white_shirt_on_August_2009_02.jpg/500px-Woman_in_white_shirt_on_August_2009_02.jpg",
            ["EF-ROU-CAL-20"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Tanning_woman_in_jeans_on_dock.jpg/500px-Tanning_woman_in_jeans_on_dock.jpg",
            ["EF-ROU-CAL-21"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6b/Woman_with_flowered_shirt_shorts_and_red_boots_near_a_river.jpg/500px-Woman_with_flowered_shirt_shorts_and_red_boots_near_a_river.jpg",
            ["EF-ROU-SAI-22"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f9/Pleated_skirt.jpg/500px-Pleated_skirt.jpg",
            ["EF-ROU-PEC-23"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Turquoise_Jumpsuit_%28Unsplash%29.jpg/500px-Turquoise_Jumpsuit_%28Unsplash%29.jpg",
            ["EF-ROU-PEC-24"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/59/Suit_MET_1979.59.13c_F.jpg/500px-Suit_MET_1979.59.13c_F.jpg",
            ["EF-ACE-BOL-25"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Adele_Dejak_Tote_Bag_h014.jpg/500px-Adele_Dejak_Tote_Bag_h014.jpg",
            ["EF-ACE-BOL-26"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Vintage_clutch_%28847652012%29.jpg/500px-Vintage_clutch_%28847652012%29.jpg",
            ["EF-ACE-BIJ-27"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/55/Minoan_gold_necklace_archmus_Heraklion.jpg/500px-Minoan_gold_necklace_archmus_Heraklion.jpg",
            ["EF-ACE-BIJ-28"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Pair_of_gold_hoop_earrings_with_Erotes_riding_doves_MET_262372.jpg/500px-Pair_of_gold_hoop_earrings_with_Erotes_riding_doves_MET_262372.jpg",
            ["EF-ACE-BIJ-29"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Soviet_Gold_Rings_with_Synthetic_Rubies.JPG/500px-Soviet_Gold_Rings_with_Synthetic_Rubies.JPG",
            ["EF-ACE-OCU-30"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9d/2008-07-27_Sunglasses.jpg/500px-2008-07-27_Sunglasses.jpg",
            ["EF-ACE-CIN-31"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Belt_below_Navel.jpg/500px-Belt_below_Navel.jpg",
            ["EF-ACE-BOL-32"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8d/Bag%2C_cosmetic_%28AM_1996.180.17-1%29.jpg/500px-Bag%2C_cosmetic_%28AM_1996.180.17-1%29.jpg",
            ["EF-CAL-SAN-33"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/75/High_Heels_pink.jpg/500px-High_Heels_pink.jpg",
            ["EF-CAL-SAN-34"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Michael_Kors_Molly_Flat_Flache_Sandale_40S5MYFA3L_Kalbsleder_hellbraun_%281%29_%2816808044125%29.jpg/500px-Michael_Kors_Molly_Flat_Flache_Sandale_40S5MYFA3L_Kalbsleder_hellbraun_%281%29_%2816808044125%29.jpg",
            ["EF-CAL-SAP-35"] = "https://upload.wikimedia.org/wikipedia/commons/7/71/Ballerina-schuh.jpg",
            ["EF-CAL-SAN-36"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0b/Mule-shoe-window-b.jpg/500px-Mule-shoe-window-b.jpg",
            ["EF-CAL-TEN-37"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/White_sneakers_on_asphalt_%28Unsplash%29.jpg/500px-White_sneakers_on_asphalt_%28Unsplash%29.jpg",
            ["EF-BEL-PER-38"] = "https://upload.wikimedia.org/wikipedia/commons/9/91/Perfume_set_from_Sovjetunio_cca_1965.jpg",
            ["EF-BEL-SKI-39"] = "https://upload.wikimedia.org/wikipedia/commons/f/f8/Bath_%26_Body_Works_%22The_Perfect_Autumn%22_Apple_lotion_%287009194773%29.jpg",
            ["EF-BEL-MAQ-40"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/Lip_Gloss.JPG/500px-Lip_Gloss.JPG",
            ["EF-BEL-SKI-41"] = "https://live.staticflickr.com/7260/7798556096_75cc0bc890_b.jpg",
            ["EF-BEL-MAQ-42"] = "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Eyeshadow_Brushes_and_Eyeshadow_Palette_%28White_Background%29_-_50922168986.jpg/500px-Eyeshadow_Brushes_and_Eyeshadow_Palette_%28White_Background%29_-_50922168986.jpg",
        };

        // Produto.ImagemUrl é varchar(200): as URLs de thumb do Wikimedia costumam
        // estourar o limite. Usa a imagem original (mais curta) quando possível;
        // se ainda não couber, devolve null e o placeholder gerado abaixo assume.
        static string? FotoCurta(string? url)
        {
            if (string.IsNullOrEmpty(url)) return null;
            var m = System.Text.RegularExpressions.Regex.Match(
                url, @"^https://thumb\.wikimedia\.org/wikipedia/commons/thumb/(.+?)/\d+px-[^/]+$");
            if (m.Success) url = "https://upload.wikimedia.org/wikipedia/commons/" + m.Groups[1].Value;
            return url.Length <= 200 ? url : null;
        }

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
                PrecoCusto = s.Custo,
                PrecoAtacado = s.Atacado,
                QuantidadeMinimaAtacado = s.MinAtacado,
                VendidoAGranel = false,
                Embalagem = s.Embalagem,
                UnidadeVenda = s.UnidadeVenda,
                ImagemUrl = FotoCurta(fotos.GetValueOrDefault(s.CodigoERP)) ?? $"https://placehold.co/560x700/{corPorDepto[partes[0]]}/ffffff.png?text=" + Uri.EscapeDataString(string.Join(" ", s.Nome.Split(' ').Take(2)) + " " + s.Embalagem),
                Ativo = true,
                Destaque = s.Destaque,
                Estoque = s.Estoque,
                ValorFrete = 0m,
                PesoUnidade = s.PesoUnidade,
                DetalhesJson = partes[0] == "Roupas Femininas" || partes[0] == "Calçados"
                    ? "[{\"titulo\":\"Guia de tamanhos\",\"conteudo\":\"Consulte a tabela de medidas no atendimento. Troca em até 7 dias com etiqueta.\",\"exibicao\":\"aba\"},{\"titulo\":\"Troca fácil\",\"conteudo\":\"Até 7 dias\",\"exibicao\":\"chip\"}]"
                    : "[{\"titulo\":\"Troca fácil\",\"conteudo\":\"Até 7 dias com etiqueta\",\"exibicao\":\"chip\"}]"
            };
            db.Produtos.Add(p);
            produtosPorNome[s.Nome] = p;
        }

        Produto P(string nome) => produtosPorNome[nome];

        // ── 8. PROMOÇÕES ────────────────────────────────────────────
        var hoje = DateTime.UtcNow.Date;
        (string Titulo, string Descricao, string Tipo, decimal Valor, string Aplicacao, string[] Produtos, DateTime Inicio, DateTime Fim)[] promos =
        {
            ("Semana do Encanto: 15% OFF em lingerie", "Conjuntos, camisolas e body com 15% de desconto.", "percentual", 15m, "produto",
                new[] { "Conjunto de Renda Aurora", "Conjunto Cetim Bordado Vinho", "Camisola de Cetim Longa", "Baby Doll Renda Preta", "Robe Curto Felpudo Rosé" },
                hoje.AddDays(-4), hoje.AddDays(6)),
            ("Moda Praia 20% OFF", "Biquínis, maiôs e saídas de praia para o verão.", "percentual", 20m, "produto",
                new[] { "Biquíni Cortininha Estampado", "Maiô Recortes Preto", "Saída de Praia Crochê", "Kimono Praia Estampado" },
                hoje.AddDays(-2), hoje.AddDays(9)),
            ("Vestidos com 10% OFF", "Looks prontos para arrasar no fim de semana.", "percentual", 10m, "produto",
                new[] { "Vestido Midi Floral", "Vestido Longo de Festa Bordado", "Vestido Curto Canelado" },
                hoje.AddDays(-1), hoje.AddDays(5)),
            ("Frete grátis acima de R$ 150", "Para Paulista, Olinda e Recife.", "valor", 0m, "frete",
                Array.Empty<string>(), hoje.AddDays(-10), hoje.AddDays(20))
        };

        foreach (var (titulo, descricao, tipo, valor, aplicacao, produtos, inicio, fim) in promos)
        {
            int promoId = seq.Next(nameof(Promocao));
            db.Promocoes.Add(new Promocao
            {
                Id = promoId,
                EmpresaId = empresaId,
                Titulo = titulo,
                Descricao = descricao,
                Tipo = tipo,
                Valor = valor,
                DataInicio = inicio,
                DataFim = fim,
                Ativa = true,
                Aplicacao = aplicacao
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
            if (aplicacao == "produto")
                db.PromocoesRegra.Add(new PromocaoRegra { Id = seq.Next(nameof(PromocaoRegra)), EmpresaId = empresaId, PromocaoId = promoId, Tipo = tipo, Operador = "subtrai", Valor = valor, Ordem = 1 });
            else
            {
                db.PromocoesRegra.Add(new PromocaoRegra { Id = seq.Next(nameof(PromocaoRegra)), EmpresaId = empresaId, PromocaoId = promoId, Tipo = "valor_minimo", Operador = "subtrai", Valor = 150m, Ordem = 1 });
                db.PromocoesRegra.Add(new PromocaoRegra { Id = seq.Next(nameof(PromocaoRegra)), EmpresaId = empresaId, PromocaoId = promoId, Tipo = "frete_gratis", Operador = "subtrai", Valor = 0m, Ordem = 2 });
            }
        }

        // ── 9. CUPONS ───────────────────────────────────────────────
        var cupomIds = new Dictionary<string, int>();
        void AddCupom(string codigo, string descricao, string tipo, decimal valor, string aplicavelEm,
            decimal? minPedido, decimal? maxDesconto, int? usosMaximos, int usosRealizados)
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
                UsosRealizados = usosRealizados,
                DataInicio = hoje.AddDays(-10),
                DataFim = hoje.AddDays(60),
                Ativo = true,
                CriadoEm = DateTime.UtcNow
            });
        }
        AddCupom("ENCANTO10", "10% na primeira compra (pedido mínimo R$ 100).", "percentual", 10m, "pedido", 100m, 30m, 200, 12);
        AddCupom("FRETEGRATIS", "Frete grátis em pedidos acima de R$ 150.", "frete_gratis", 0m, "pedido", 150m, null, 100, 8);
        AddCupom("NATAL15", "15% de desconto em pedidos acima de R$ 200 (máx. R$ 50).", "percentual", 15m, "pedido", 200m, 50m, 80, 3);
        AddCupom("VERAO20", "20% OFF nas peças de moda praia selecionadas.", "percentual", 20m, "produto", 0m, 40m, 60, 5);

        db.CupomProdutos.AddRange(
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["VERAO20"], ProdutoId = P("Biquíni Cortininha Estampado").Id },
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["VERAO20"], ProdutoId = P("Maiô Recortes Preto").Id },
            new CupomProduto { Id = seq.Next(nameof(CupomProduto)), EmpresaId = empresaId, CupomId = cupomIds["VERAO20"], ProdutoId = P("Saída de Praia Crochê").Id }
        );

        // ── 10. FRETE (faixas por distância + regiões) ──────────────
        var faixas = new (decimal AteKm, decimal Valor)[]
        {
            (3m, 8.90m), (6m, 12.90m), (12m, 19.90m), (20m, 27.90m), (40m, 39.90m)
        };
        int ordemFaixa = 0;
        foreach (var (ateKm, valor) in faixas)
        {
            db.FaixasFrete.Add(new FaixaFrete
            {
                Id = seq.Next(nameof(FaixaFrete)),
                EmpresaId = empresaId,
                AteKm = ateKm,
                Valor = valor,
                Ordem = ++ordemFaixa
            });
        }
        var regioes = new (string Uf, decimal Valor)[]
        {
            ("PE", 14.90m), ("PB", 24.90m), ("AL", 19.90m), ("RN", 29.90m)
        };
        int ordemRegiao = 0;
        foreach (var (uf, valor) in regioes)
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

        // ── 11. VEÍCULOS ────────────────────────────────────────────
        int idVan = seq.Next(nameof(Veiculo));
        int idMoto = seq.Next(nameof(Veiculo));
        db.Veiculos.AddRange(
            new Veiculo { Id = idVan, EmpresaId = empresaId, Modelo = "Fiat Fiorino", Placa = "EFI-1A23", PesoMaximo = 650m },
            new Veiculo { Id = idMoto, EmpresaId = empresaId, Modelo = "Honda Biz 125", Placa = "EFM-4B56", PesoMaximo = 30m }
        );

        // ── 12. CLIENTES ────────────────────────────────────────────
        (string Nome, string Fantasia, string CpfCnpj, string Tipo, string Bairro, string Cidade, string Estado,
            string Cep, string Logradouro, string Numero, string Telefone, string Email, int? VendedorId, bool Bloqueado)[]
            clientes =
        {
            ("Mariana Albuquerque", "", "391.452.780-11", "PF", "Janga", "Paulista", "PE", "53437-000", "Rua das Acácias", "215", "(81) 99811-2201", "mariana.albuquerque@email.com.br", null, false),
            ("Juliana Prado", "", "528.347.910-66", "PF", "Casa Caiada", "Olinda", "PE", "53130-010", "Av. Getúlio Vargas", "1042", "(81) 99822-3302", "juliana.prado@email.com.br", idCamila, false),
            ("Renata Alves", "", "446.739.580-00", "PF", "Centro", "Paulista", "PE", "53401-300", "Rua do Comércio", "58", "(81) 99833-4403", "renata.alves@email.com.br", null, false),
            ("Bruna Lima", "", "721.096.340-87", "PF", "Pau Amarelo", "Paulista", "PE", "53433-000", "Rua das Palmeiras", "301", "(81) 99844-5504", "bruna.lima@email.com.br", null, false),
            ("Paula Mendes", "", "830.481.670-22", "PF", "Rio Doce", "Olinda", "PE", "53115-000", "Av. Beira Mar", "87", "(81) 99855-6605", "paula.mendes@email.com.br", idCamila, false),
            ("Luiza Ferraz", "", "157.920.830-45", "PF", "Fragoso", "Olinda", "PE", "53402-510", "Rua das Flores", "190", "(81) 99866-7706", "luiza.ferraz@email.com.br", null, false),
            ("Amanda Costa", "", "604.285.710-93", "PF", "Arthur Lundgren I", "Paulista", "PE", "53410-000", "Rua Central", "44", "(81) 99877-8807", "amanda.costa@email.com.br", null, false),
            ("Sandra Melo", "", "312.574.980-21", "PF", "Bairro Novo", "Olinda", "PE", "53120-000", "Rua do Sol", "260", "(81) 99888-9908", "sandra.melo@email.com.br", null, false),
            ("Carla Menezes", "", "913.671.450-08", "PF", "Jaguaribe", "Olinda", "PE", "53110-000", "Rua da Mariamba", "135", "(81) 99899-0019", "carla.menezes@email.com.br", null, true),
            ("Vitória Nascimento", "", "748.320.510-64", "PF", "Boa Viagem", "Recife", "PE", "51020-140", "Rua Padre Bernardino Pessoa", "78", "(81) 99990-0012", "vitoria.nascimento@email.com.br", null, false),
            ("Isabela Rocha", "", "265.094.310-77", "PF", "Casa Forte", "Recife", "PE", "52061-450", "Rua do Futuro", "307", "(81) 99911-2233", "isabela.rocha@email.com.br", null, false),
            ("Letícia Gomes", "", "582.136.790-04", "PF", "Graças", "Recife", "PE", "52011-210", "Rua Amélia", "44", "(81) 99922-3344", "leticia.gomes@email.com.br", null, false),
            ("Patrícia Wanderley", "", "137.608.240-90", "PF", "Espinheiro", "Recife", "PE", "52020-010", "Rua do Espinheiro", "512", "(81) 99944-5505", "patricia.wanderley@email.com.br", idCamila, false),
            ("Salão Bella Donna LTDA", "Bella Donna", "22.456.789/0001-12", "PJ", "Centro", "Paulista", "PE", "53401-100", "Av. Marechal Costa e Silva", "900", "(81) 3435-1101", "compras@belladonna.com.br", idCamila, false),
            ("Boutique Flor de Liz LTDA", "Flor de Liz", "33.678.910/0001-41", "PJ", "Casa Caiada", "Olinda", "PE", "53130-042", "Rua Comendador Matos", "315", "(81) 3435-2202", "vendas@flordeliz.com.br", null, false),
            ("Bianca Freitas", "", "029.483.760-55", "PF", "Aflitos", "Recife", "PE", "52050-100", "Rua dos Aflitos", "260", "(81) 99955-6677", "bianca.freitas@email.com.br", null, false)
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
                BloqueadoFinanceiro = c.Bloqueado
            };
            db.Clientes.Add(cli);
            clientesPorNome[c.Nome] = cli;
        }
        Cliente C(string nome) => clientesPorNome[nome];

        // ── 13. CONTATOS ───────────────────────────────────────────
        db.Contatos.AddRange(
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Débora Santos", Telefone = "(81) 98211-4455", Email = "debora@belladonna.com.br", Cargo = "Gerente", ClienteId = C("Salão Bella Donna LTDA").Id },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Igor Vasconcelos", Telefone = "(81) 98322-5566", Email = "igor@flordeliz.com.br", Cargo = "Comprador", ClienteId = C("Boutique Flor de Liz LTDA").Id },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Michele Andrade", Telefone = "(81) 98433-6677", Email = "", Cargo = "", ClienteId = null },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Douglas Ferreira", Telefone = "(81) 98544-7788", Email = "", Cargo = "", ClienteId = null },
            new Contato { Id = seq.Next(nameof(Contato)), EmpresaId = empresaId, Nome = "Juliana Prado", Telefone = "(81) 99822-3302", Email = "juliana.prado@email.com.br", Cargo = "Cliente VIP", ClienteId = C("Juliana Prado").Id }
        );

        // ── 14. PEDIDOS ────────────────────────────────────────────
        DateTime H(int daysAgo, int hoursAgo = 0) => DateTime.UtcNow.AddDays(-daysAgo).AddHours(-hoursAgo);

        (Cliente Cliente, string Status, string TipoEntrega, string Pagamento, int Dias, decimal Frete, decimal? PctDesconto,
            (Produto Produto, decimal Qtd, decimal Preco)[] Itens)[] pedidos = new
            (Cliente, string, string, string, int, decimal, decimal?, (Produto, decimal, decimal)[])[]
        {
            (C("Mariana Albuquerque"), "Entregue", "Entrega", "PIX", 40, 8.90m, null,
                new[] { (P("Vestido Midi Floral"), 1m, 139.90m), (P("Colar Dourado Pingente Coração"), 1m, 39.90m) }),
            (C("Juliana Prado"), "Entregue", "Entrega", "Cartao", 36, 12.90m, 0.05m,
                new[] { (P("Conjunto de Renda Aurora"), 1m, 89.90m), (P("Camisola de Cetim Longa"), 1m, 99.90m) }),
            (C("Salão Bella Donna LTDA"), "Entregue", "Entrega", "Boleto", 32, 19.90m, null,
                new[] { (P("Biquíni Cortininha Estampado"), 6m, 59.90m), (P("Maiô Recortes Preto"), 4m, 79.90m) }),
            (C("Renata Alves"), "Entregue", "Entrega", "PIX", 30, 8.90m, null,
                new[] { (P("Sandália Salto Bloco Nude"), 1m, 119.90m), (P("Clutch Dourada de Festa"), 1m, 79.90m) }),
            (C("Bruna Lima"), "Entregue", "Entrega", "Cartao", 27, 12.90m, null,
                new[] { (P("Vestido Longo de Festa Bordado"), 1m, 249.90m) }),
            (C("Paula Mendes"), "Entregue", "Entrega", "PIX", 24, 8.90m, 0.05m,
                new[] { (P("Calcinha de Renda Kit 3 Peças"), 2m, 39.90m), (P("Sutiã Básico Algodão com Bojo"), 1m, 49.90m), (P("Hidratante Corporal Rosé 200ml"), 1m, 39.90m) }),
            (C("Luiza Ferraz"), "Entregue", "Entrega", "Dinheiro", 21, 8.90m, null,
                new[] { (P("Short Jeans Cintura Alta"), 1m, 79.90m), (P("Blusa Cropped Canelada"), 2m, 49.90m) }),
            (C("Amanda Costa"), "Entregue", "Entrega", "PIX", 18, 12.90m, null,
                new[] { (P("Biquíni Cortininha Estampado"), 1m, 79.90m), (P("Saída de Praia Crochê"), 1m, 89.90m) }),
            (C("Sandra Melo"), "Entregue", "Entrega", "Cartao", 15, 8.90m, null,
                new[] { (P("Perfume Floral Encanto 100ml"), 1m, 189.90m) }),
            (C("Boutique Flor de Liz LTDA"), "Entregue", "Entrega", "Boleto", 12, 19.90m, null,
                new[] { (P("Conjunto Cetim Bordado Vinho"), 3m, 99.90m), (P("Robe Curto Felpudo Rosé"), 2m, 54.90m) }),
            (C("Carla Menezes"), "Entregue", "Entrega", "PIX", 10, 8.90m, null,
                new[] { (P("Sapatilha Bico Fino Preta"), 1m, 89.90m), (P("Brinco Argola Torcida Dourada"), 1m, 29.90m) }),
            (C("Vitória Nascimento"), "Entregue", "Entrega", "Cartao", 8, 12.90m, 0.05m,
                new[] { (P("Vestido Midi Floral"), 1m, 139.90m) }),
            (C("Isabela Rocha"), "Entregue", "Entrega", "PIX", 6, 8.90m, null,
                new[] { (P("Necessaire Média Rosé"), 1m, 39.90m), (P("Kit Gloss Hidratante 3 Cores"), 1m, 49.90m) }),
            (C("Letícia Gomes"), "Entregue", "Entrega", "Dinheiro", 5, 8.90m, null,
                new[] { (P("Tênis Branco Casual"), 1m, 139.90m) }),
            (C("Bianca Freitas"), "EmEntrega", "Entrega", "PIX", 1, 8.90m, null,
                new[] { (P("Vestido Curto Canelado"), 1m, 89.90m), (P("Cinto Fino Dourado"), 1m, 44.90m) }),
            (C("Patrícia Wanderley"), "EmEntrega", "Entrega", "Cartao", 1, 12.90m, 0.05m,
                new[] { (P("Conjunto Alfaiataria Crepe"), 1m, 189.90m) }),
            (C("Juliana Prado"), "EmEntrega", "Entrega", "PIX", 0, 8.90m, null,
                new[] { (P("Bolsa Tote Couro Ecológico"), 1m, 149.90m), (P("Óculos de Sol Gatinho Preto"), 1m, 59.90m) }),
            (C("Bruna Lima"), "ProntoEntrega", "Entrega", "Cartao", 0, 12.90m, null,
                new[] { (P("Body de Renda Vinho"), 1m, 119.90m), (P("Mule Salto Médio Vinho"), 1m, 109.90m) }),
            (C("Sandra Melo"), "ProntoEntrega", "Entrega", "PIX", 0, 8.90m, null,
                new[] { (P("Sérum Facial Vitamina C"), 1m, 69.90m), (P("Paleta de Sombras Nude"), 1m, 59.90m) }),
            (C("Paula Mendes"), "ProntoRetirada", "Retirada", "PIX", 0, 0m, 0.05m,
                new[] { (P("Maiô Recortes Preto"), 1m, 99.90m), (P("Hidratante Corporal Rosé 200ml"), 2m, 39.90m) }),
            (C("Amanda Costa"), "Pendente", "Entrega", "PIX", 0, 8.90m, null,
                new[] { (P("Vestido Curto Canelado"), 1m, 89.90m) }),
            (C("Renata Alves"), "Pendente", "Entrega", "Dinheiro", 0, 8.90m, null,
                new[] { (P("Sandália Rasteira Tiras Dourada"), 1m, 69.90m), (P("Kit 5 Anéis Ajustáveis"), 1m, 34.90m) }),
            (C("Salão Bella Donna LTDA"), "EmSeparacao", "Entrega", "Boleto", 0, 19.90m, null,
                new[] { (P("Sutiã Básico Algodão com Bojo"), 10m, 39.90m), (P("Calcinha Algodão Cós Livre"), 20m, 9.90m) }),
            (C("Mariana Albuquerque"), "EmSeparacao", "Entrega", "PIX", 0, 8.90m, null,
                new[] { (P("Vestido Midi Floral"), 1m, 139.90m) }),
            (C("Luiza Ferraz"), "EmConferencia", "Entrega", "PIX", 0, 8.90m, null,
                new[] { (P("Perfume Floral Encanto 100ml"), 1m, 189.90m) }),
            (C("Carla Menezes"), "EmConferencia", "Entrega", "Cartao", 0, 12.90m, null,
                new[] { (P("Conjunto de Renda Aurora"), 1m, 89.90m), (P("Baby Doll Renda Preta"), 1m, 79.90m) }),
            (C("Vitória Nascimento"), "AguardandoConfirmacao", "Entrega", "Cartao", 0, 12.90m, null,
                new[] { (P("Vestido Longo de Festa Bordado"), 1m, 249.90m) }),
            (C("Isabela Rocha"), "Cancelado", "Entrega", "Cartao", 3, 8.90m, null,
                new[] { (P("Conjunto Alfaiataria Crepe"), 1m, 189.90m) })
        };

        var pedidosCriados = new List<Pedido>();
        foreach (var (cliente, status, tipoEntrega, pagamento, dias, frete, pctDesconto, itens) in pedidos)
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
                    CodigoBarras = produto.CodigoERP,
                    Separado = false,
                    Conferido = false,
                    Status = "Pendente"
                });
            }

            decimal desconto = pctDesconto.HasValue ? Math.Round(valorTotal * pctDesconto.Value, 2) : 0;
            decimal valorFinal = valorTotal + frete - desconto;
            bool pagoNaEntrega = pagamento is "Dinheiro" or "PIX" or "Cartao";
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
                Acrescimo = 0,
                ValorFrete = frete,
                ValorFinal = valorFinal,
                ValorTotal = valorTotal,
                PesoTotal = pesoTotal,
                DataCriacao = H(dias),
                LiberadoFinanceiro = status != "Pendente" && status != "AguardandoConfirmacao",
                Itens = itensPedido
            };
            if (status == "Entregue" && pagoNaEntrega)
            {
                pedido.PagamentoRecebidoEm = H(dias);
                pedido.PagamentoRecebidoPorUsuarioId = idAnderson;
                if (pagamento == "Dinheiro")
                {
                    pedido.ValorRecebido = Math.Ceiling(valorFinal / 10m) * 10m;
                    pedido.Troco = pedido.ValorRecebido.Value - valorFinal;
                }
            }
            db.Pedidos.Add(pedido);
            pedidosCriados.Add(pedido);
        }

        // Etapas de separação/conferência dos pedidos em andamento.
        foreach (var pedido in pedidosCriados)
        {
            if (pedido.Status is "EmSeparacao" or "EmConferencia" or "ProntoEntrega" or "ProntoRetirada" or "EmEntrega")
            {
                bool itensSeparados = pedido.Status is "EmConferencia" or "ProntoEntrega" or "ProntoRetirada" or "EmEntrega";
                bool conferidos = pedido.Status is "ProntoEntrega" or "ProntoRetirada" or "EmEntrega";
                foreach (var item in pedido.Itens)
                {
                    item.Separado = itensSeparados;
                    item.SeparadoPorUsuarioId = itensSeparados ? idRita : null;
                    item.Conferido = conferidos;
                    item.ConferidoPorUsuarioId = conferidos ? idSofia : null;
                    item.Status = conferidos ? "Conferido" : itensSeparados ? "Separado" : "Pendente";
                }
                if (conferidos)
                {
                    pedido.ConferidoEm = H(0, 2);
                    pedido.ConferidoPorUsuarioId = idSofia;
                }
            }
        }

        // ── 15. ROTAS / ENTREGAS ────────────────────────────────────
        var rotaHoje = new Rota
        {
            Id = seq.Next(nameof(Rota)),
            EmpresaId = empresaId,
            Data = hoje,
            VeiculoId = idVan,
            MotoristaId = idAnderson,
            Status = "Criada",
            LinkGoogleMaps = ""
        };
        var rotaOntem = new Rota
        {
            Id = seq.Next(nameof(Rota)),
            EmpresaId = empresaId,
            Data = hoje.AddDays(-1),
            VeiculoId = idMoto,
            MotoristaId = idAnderson,
            Status = "Concluida",
            LinkGoogleMaps = ""
        };
        db.Rotas.AddRange(rotaHoje, rotaOntem);

        void AddEntrega(Rota rota, Pedido pedido, int ordem, string status)
        {
            var entrega = new Entrega
            {
                Id = seq.Next(nameof(Entrega)),
                EmpresaId = empresaId,
                RotaId = rota.Id,
                Ordem = ordem,
                Status = status,
                Observacao = "",
                MotivoDevolucao = ""
            };
            db.Entregas.Add(entrega);
            db.EntregasPedidos.Add(new EntregaPedido { EntregaId = entrega.Id, PedidoId = pedido.Id, EmpresaId = empresaId });
        }
        AddEntrega(rotaHoje, pedidosCriados[16], 1, "EmRota");
        AddEntrega(rotaHoje, pedidosCriados[15], 2, "EmRota");
        AddEntrega(rotaHoje, pedidosCriados[17], 3, "PendenteConferencia");
        AddEntrega(rotaOntem, pedidosCriados[13], 1, "Entregue");

        // ── 16. ATENDIMENTOS (WhatsApp / Instagram) ─────────────────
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

        AddAtendimento("Amanda Costa", "(81) 99877-8807", "WhatsApp", "Tamanho do biquíni", "Arthur Lundgren I", true, null, null,
            new[] { ("Oi! O biquíni cortininha tem tamanho G?", "user", H(1, 5)), ("Oi, Amanda! Temos P, M e G em quase todas as peças. Quer que eu confirme a grade do biquíni cortininha? 😊", "bot", H(1, 4)) });
        AddAtendimento("Luiza Ferraz", "(81) 99866-7706", "WhatsApp", "Troca de conjunto", "Fragoso", false, idCamila, null,
            new[] { ("Comprei um conjunto de renda e ficou pequeno. Posso trocar?", "user", H(1, 2)), ("Claro, Luiza! A troca pode ser feita em até 7 dias com etiqueta. Pode trazer na loja?", "agent", H(1, 1)) });
        AddAtendimento("Paula Mendes", "(81) 99855-6605", "WhatsApp", "Vestido de festa", "Rio Doce", true, null, null,
            new[] { ("Vocês têm vestido longo de festa bordado no tamanho M?", "user", H(0, 6)), ("Temos sim! O Vestido Longo de Festa Bordado está disponível em M. Posso reservar para você? ✨", "bot", H(0, 5)) });
        AddAtendimento("Bruna Lima", "(81) 99844-5504", "Instagram", "Pedido pelo direct", "Pau Amarelo", false, idCamila, null,
            new[] { ("Vi o body de renda no Instagram de vocês. Ainda tem?", "user", H(0, 4)), ("Oi, Bruna! Temos sim, em P, M e G. Quer que eu já separe um para você?", "agent", H(0, 3)) });
        AddAtendimento("Renata Alves", "(81) 99833-4403", "WhatsApp", "Prazo de entrega", "Centro", true, null, null,
            new[] { ("Qual o prazo de entrega para o Centro de Paulista?", "user", H(0, 2)), ("Entregamos em 1 a 3 dias úteis dependendo do bairro. Para o Centro de Paulista costuma sair rapidinho. 🛵", "bot", H(0, 1)) });
        AddAtendimento("Sandra Melo", "(81) 99888-9908", "WhatsApp", "Nova compra", "Bairro Novo", false, idCamila, pedidosCriados[18].Id,
            new[] { ("Oi! Quero o sérum de vitamina C e a paleta nude que vi no site.", "user", H(0, 1)), ("Perfeito, Sandra! Já registrei seu pedido e ele está pronto para entrega. 💜", "agent", H(0, 1)) });

        // Chat interno da equipe.
        var chatEquipe = new Conversa
        {
            Id = seq.Next(nameof(Conversa)),
            EmpresaId = empresaId,
            DataCriacao = H(0, 8),
            Titulo = "Equipe Encanto",
            Tipo = TipoConversa.ChatInterno
        };
        db.Conversas.Add(chatEquipe);
        db.Mensagens.AddRange(
            new Mensagem { Id = seq.Next(nameof(Mensagem)), EmpresaId = empresaId, ConversaId = chatEquipe.Id, UsuarioRemetenteId = idAdmin, Texto = "Bom dia, equipe! Chegaram os vestidos novos da coleção. Quem puder, ajuda a montar a vitrine hoje. 💜", UrlAnexo = "", DataEnvio = H(0, 8) },
            new Mensagem { Id = seq.Next(nameof(Mensagem)), EmpresaId = empresaId, ConversaId = chatEquipe.Id, UsuarioRemetenteId = idCamila, Texto = "Bom dia! Já organizei a arara de lingerie, sobrou só a vitrine.", UrlAnexo = "", DataEnvio = H(0, 7) },
            new Mensagem { Id = seq.Next(nameof(Mensagem)), EmpresaId = empresaId, ConversaId = chatEquipe.Id, UsuarioRemetenteId = idRita, Texto = "Os pedidos de hoje já estão separados, menos os dois que entraram agora.", UrlAnexo = "", DataEnvio = H(0, 5) },
            new Mensagem { Id = seq.Next(nameof(Mensagem)), EmpresaId = empresaId, ConversaId = chatEquipe.Id, UsuarioRemetenteId = idAdmin, Texto = "Perfeito! Anderson, a rota de hoje está criada no sistema. 📦", UrlAnexo = "", DataEnvio = H(0, 4) }
        );

        // ── 17. BANNERS DA VITRINE ──────────────────────────────────
        db.Banners.AddRange(
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Coleção Verão 2027", Subtitulo = "Moda praia e vestidos leves para os dias de sol", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/47/ChicagoBikini1973.jpg/1280px-ChicagoBikini1973.jpg", LinkTipo = "departamento", LinkValor = depIds["Moda Praia"].ToString(), Posicao = "carrossel", Ordem = 1, Ativo = true },
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Lingerie que abraça", Subtitulo = "Conjuntos e camisolas com 15% OFF na semana do Encanto", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7b/Lingerie.jpg/1280px-Lingerie.jpg", LinkTipo = "departamento", LinkValor = depIds["Lingerie & Íntima"].ToString(), Posicao = "carrossel", Ordem = 2, Ativo = true },
            new Banner { Id = seq.Next(nameof(Banner)), EmpresaId = empresaId, Titulo = "Acessórios que completam", Subtitulo = "Bolsas, bijuterias e óculos para o seu look", ImagemUrl = "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c3/Gold_necklace_MET_DP122704.jpg/1280px-Gold_necklace_MET_DP122704.jpg", LinkTipo = "departamento", LinkValor = depIds["Acessórios"].ToString(), Posicao = "secao", Ordem = 3, Ativo = true }
        );

        // ── 18. BOT DE ATENDIMENTO AUTOMÁTICO ───────────────────────
        db.BotsConfig.AddRange(
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Saudação", TipoTrigger = "Saudacao", ValorTrigger = "", TipoReacao = "Texto", TextoResposta = "Olá {nome}! ✨ Bem-vinda à {empresa}! Posso ajudar com tamanhos, preços, estoque e status do seu pedido. 😊", AcaoBot = "Responder", Ordem = 1, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Consultar preço", TipoTrigger = "PalavraChave", ValorTrigger = "preço|preco|quanto custa|valor|custa|tabela", TipoReacao = "PrecoProduto", TextoResposta = "", AcaoBot = "Responder", Ordem = 2, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Consultar estoque", TipoTrigger = "PalavraChave", ValorTrigger = "estoque|tem dispon|disponível|disponivel|tem em|tem do|tem de|tem tam", TipoReacao = "EstoqueProduto", TextoResposta = "", AcaoBot = "Responder", Ordem = 3, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Status do pedido", TipoTrigger = "PalavraChave", ValorTrigger = "pedido|rastrear|status do|onde está|onde esta|situação do|situacao do", TipoReacao = "StatusPedido", TextoResposta = "", AcaoBot = "Responder", Ordem = 4, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Formas de pagamento", TipoTrigger = "PalavraChave", ValorTrigger = "pagamento|pagar|boleto|pix|cartão|cartao|parcel", TipoReacao = "Texto", TextoResposta = "💳 Aceitamos PIX, cartão de crédito (até 3x), cartão de débito e dinheiro. Para lojas parceiras, faturamos via boleto. Qual prefere?", AcaoBot = "Responder", Ordem = 5, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Entrega e frete", TipoTrigger = "PalavraChave", ValorTrigger = "entrega|frete|demora|prazo|quanto tempo|chega", TipoReacao = "Texto", TextoResposta = "🛵 Entregamos em Paulista, Olinda e Recife. O frete é calculado pelo CEP e a retirada na loja é gratuita.", AcaoBot = "Responder", Ordem = 6, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Trocas e devoluções", TipoTrigger = "PalavraChave", ValorTrigger = "troca|trocar|devolu|defeito|tamanho errado", TipoReacao = "Texto", TextoResposta = "🔄 Trocas em até 7 dias com etiqueta e comprovante. Me conta o que aconteceu que eu já te ajudo.", AcaoBot = "Responder", Ordem = 7, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Falar com humano", TipoTrigger = "PalavraChave", ValorTrigger = "contato|telefone|whatsapp|falar com|atendente|humano|vendedor", TipoReacao = "Texto", TextoResposta = "📞 Em instantes uma atendente da nossa equipe vai te atender. Aguarde um momento. 😊", AcaoBot = "ResponderEDesativarIA", Ordem = 8, Ativo = true },
            new BotConfig { Id = seq.Next(nameof(BotConfig)), EmpresaId = empresaId, Nome = "Captar interesse", TipoTrigger = "PalavraChave", ValorTrigger = "quero|preciso|vou querer|comprar|gostaria de", TipoReacao = "Texto", TextoResposta = "Ótima escolha! {interesse} é uma das peças mais procuradas. Posso te passar detalhes e condições. 😊", AcaoBot = "SalvarLead", CampoLead = "Interesse", Ordem = 9, Ativo = true }
        );

        // ── 19. AVISOS, ENQUETES E NOTIFICAÇÕES ─────────────────────
        int avisoComercial = seq.Next(nameof(Aviso));
        int avisoAtendimento = seq.Next(nameof(Aviso));
        db.Avisos.AddRange(
            new Aviso { Id = seq.Next(nameof(Aviso)), EmpresaId = empresaId, Titulo = "Novo horário de sábado", Conteudo = "A partir desta semana atendemos aos sábados das 9h às 13h. A equipe de entrega folga no domingo.", DataPublicacao = H(3), AutorId = idAdmin },
            new Aviso { Id = avisoComercial, EmpresaId = empresaId, Titulo = "Meta de dezembro", Conteudo = "Meta da equipe: R$ 25.000 em vendas no mês. As vendedoras que baterem a meta individual recebem bônus na comissão.", DataPublicacao = H(6), SetorAlvoId = setorIds.TryGetValue("Comercial", out var setorComercial) ? setorComercial : null, AutorId = idAdmin },
            // Atendimento não está entre os setores desta loja: sem setor, o aviso é geral.
            new Aviso { Id = avisoAtendimento, EmpresaId = empresaId, Titulo = "Campanha de trocas", Conteudo = "Recall: clientes que compraram o Vestido Curto Canelado podem trocar por tamanho diferente até sexta, sem custo.", DataPublicacao = H(1), SetorAlvoId = setorIds.TryGetValue("Atendimento", out var setorAtendimento) ? setorAtendimento : null, AutorId = idAdmin }
        );

        int enqueteVitrine = seq.Next(nameof(Enquete));
        int enqueteLive = seq.Next(nameof(Enquete));
        db.Enquetes.AddRange(
            new Enquete { Id = enqueteVitrine, EmpresaId = empresaId, Titulo = "Qual peça entra na vitrine de janeiro?", DataCriacao = H(2), DataExpiracao = hoje.AddDays(5), Ativa = true, AutorId = idAdmin },
            new Enquete { Id = enqueteLive, EmpresaId = empresaId, Titulo = "Melhor horário para a live de vendas?", DataCriacao = H(1), DataExpiracao = hoje.AddDays(7), Ativa = true, AutorId = idCamila }
        );

        int opVestido = seq.Next(nameof(OpcaoEnquete));
        int opConjunto = seq.Next(nameof(OpcaoEnquete));
        int opBiquini = seq.Next(nameof(OpcaoEnquete));
        int op19h = seq.Next(nameof(OpcaoEnquete));
        int op20h = seq.Next(nameof(OpcaoEnquete));
        int op21h = seq.Next(nameof(OpcaoEnquete));
        db.OpcoesEnquete.AddRange(
            new OpcaoEnquete { Id = opVestido, EmpresaId = empresaId, EnqueteId = enqueteVitrine, Texto = "Vestido Midi Floral", Ordem = 1 },
            new OpcaoEnquete { Id = opConjunto, EmpresaId = empresaId, EnqueteId = enqueteVitrine, Texto = "Conjunto de Renda Aurora", Ordem = 2 },
            new OpcaoEnquete { Id = opBiquini, EmpresaId = empresaId, EnqueteId = enqueteVitrine, Texto = "Biquíni Verão", Ordem = 3 },
            new OpcaoEnquete { Id = op19h, EmpresaId = empresaId, EnqueteId = enqueteLive, Texto = "19h", Ordem = 1 },
            new OpcaoEnquete { Id = op20h, EmpresaId = empresaId, EnqueteId = enqueteLive, Texto = "20h", Ordem = 2 },
            new OpcaoEnquete { Id = op21h, EmpresaId = empresaId, EnqueteId = enqueteLive, Texto = "21h", Ordem = 3 }
        );
        db.VotosEnquete.AddRange(
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteVitrine, OpcaoEnqueteId = opVestido, UsuarioId = idCamila, DataVoto = H(2, 4) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteVitrine, OpcaoEnqueteId = opConjunto, UsuarioId = idRita, DataVoto = H(2, 2) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteVitrine, OpcaoEnqueteId = opVestido, UsuarioId = idSofia, DataVoto = H(1, 6) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteLive, OpcaoEnqueteId = op20h, UsuarioId = idRita, DataVoto = H(1, 3) },
            new VotoEnquete { Id = seq.Next(nameof(VotoEnquete)), EmpresaId = empresaId, EnqueteId = enqueteLive, OpcaoEnqueteId = op20h, UsuarioId = idSofia, DataVoto = H(1, 2) }
        );

        db.Notificacoes.AddRange(
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, UsuarioDestinoId = idAdmin, Titulo = "Nova venda pelo site", Mensagem = "O pedido da Vitória Nascimento entrou aguardando confirmação de pagamento.", Tipo = "info", Link = "/comercial/pedidos", Lida = false, CriadaEm = H(0, 3) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Financeiro", Titulo = "Parcela vencida", Mensagem = "A parcela 1/3 do título do Salão Bella Donna venceu há 12 dias.", Tipo = "alerta", Link = "/financeiro/titulos", Lida = false, CriadaEm = H(0, 8) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Separação", Titulo = "Estoque baixo", Mensagem = "O Conjunto Cetim Bordado Vinho está com 12 unidades.", Tipo = "info", Link = "/catalogo", Lida = true, CriadaEm = H(1) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, SetorAlvo = "Financeiro", Titulo = "Sugestão de bloqueio pendente", Mensagem = "Há uma sugestão de bloqueio aguardando análise para a cliente Patrícia Wanderley.", Tipo = "alerta", Link = "/financeiro/sugestoes-bloqueio", Lida = false, CriadaEm = H(2) },
            new Notificacao { Id = seq.Next(nameof(Notificacao)), EmpresaId = empresaId, UsuarioDestinoId = idCamila, Titulo = "Meta de vendas", Mensagem = "Você já bateu 80% da sua meta do mês. Faltam 2 vendas!", Tipo = "sucesso", Link = "/dashboard", Lida = true, CriadaEm = H(3) }
        );

        // ── 20. PROSPECÇÃO ─────────────────────────────────────────
        var prospects = new (string Nome, string Fantasia, string Logradouro, string Numero, string Bairro, string Cidade, string Tel, string Email, string Categoria, double Rating, int Avaliacoes, string Status)[]
        {
            ("Studio Bella Hair", "Bella Hair", "Rua das Acácias", "120", "Janga", "Paulista", "(81) 99123-4567", "contato@bellahair.com.br", "Salão de beleza", 4.6, 84, "Novo"),
            ("Clínica Estética Lumina", "Lumina", "Av. Beira Mar", "450", "Casa Caiada", "Olinda", "(81) 99234-5678", "contato@lumina.com.br", "Clínica de estética", 4.8, 152, "Contatado"),
            ("Boutique Rosa Charmosa", "Rosa Charmosa", "Rua da Aurora", "89", "Boa Vista", "Recife", "(81) 99345-6789", "vendas@rosacharmosa.com.br", "Loja de roupas femininas", 4.4, 37, "Qualificado"),
            ("Ateliê Dona Flor", "Dona Flor", "Rua do Sol", "210", "Bairro Novo", "Olinda", "(81) 99456-7890", "atelie@donaflor.com.br", "Costura e noivas", 4.9, 61, "Novo"),
            ("Pérola Moda Praia", "Pérola", "Av. Boa Viagem", "3100", "Boa Viagem", "Recife", "(81) 99567-8901", "contato@perolapraia.com.br", "Moda praia", 4.5, 98, "Contatado"),
            ("Espaço Bem-Estar Serena", "Serena", "Rua do Futuro", "600", "Casa Forte", "Recife", "(81) 99678-9012", "serena@espacoserena.com.br", "Clínica de estética", 4.7, 73, "Novo")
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
                Cep = "53400-000",
                Telefone = p.Tel,
                Email = p.Email,
                Categoria = p.Categoria,
                Rating = p.Rating,
                TotalAvaliacoes = p.Avaliacoes,
                Status = p.Status,
                Observacoes = p.Status == "Qualificado" ? "Interessada em consignação de bijuterias." : "",
                DataCriacao = H(5),
                DataAtualizacao = H(1)
            });
        }

        // ── 21. FINANCEIRO: TÍTULOS E PARCELAS ──────────────────────
        int AddTitulo(string tipo, string descricao, string documento, int? clienteId, string status,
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
            return tituloId;
        }

        AddTitulo("Receber", "Venda a prazo - Boutique Flor de Liz", "NF-2041", C("Boutique Flor de Liz LTDA").Id, "Parcial",
            H(20), hoje.AddDays(25), "Boleto faturado 30/60 dias.",
            new[] { (1, 620m, hoje.AddDays(-5), "Pago", (DateTime?)H(6)), (2, 620m, hoje.AddDays(25), "Pendente", (DateTime?)null) });
        AddTitulo("Receber", "Venda a prazo - Salão Bella Donna", "NF-2038", C("Salão Bella Donna LTDA").Id, "Vencido",
            H(35), hoje.AddDays(-12), "Cliente com parcela vencida.",
            new[] { (1, 296.67m, hoje.AddDays(-12), "Atrasado", (DateTime?)null), (2, 296.67m, hoje.AddDays(18), "Pendente", (DateTime?)null), (3, 296.66m, hoje.AddDays(48), "Pendente", (DateTime?)null) });
        AddTitulo("Receber", "Venda cartão parcelado - Juliana Prado", "CART-3312", C("Juliana Prado").Id, "Quitado",
            H(36), hoje.AddDays(-30), null,
            new[] { (1, 80m, hoje.AddDays(-30), "Pago", (DateTime?)H(30)), (2, 80m, hoje.AddDays(-15), "Pago", (DateTime?)H(15)), (3, 80m, hoje, "Pago", (DateTime?)H(1)) });
        AddTitulo("Receber", "Venda a prazo - Patrícia Wanderley", "NF-2052", C("Patrícia Wanderley").Id, "Vencido",
            H(30), hoje.AddDays(-20), "Cobrança em andamento.",
            new[] { (1, 175m, hoje.AddDays(-20), "Atrasado", (DateTime?)null), (2, 175m, hoje.AddDays(10), "Pendente", (DateTime?)null) });
        AddTitulo("Receber", "Venda a prazo - Mariana Albuquerque", "NF-2055", C("Mariana Albuquerque").Id, "Aberto",
            H(5), hoje.AddDays(15), null,
            new[] { (1, 180m, hoje.AddDays(15), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Fornecedor Lumière - lote lingerie", "F-LUM-992", null, "Aberto",
            H(10), hoje.AddDays(10), "Reposição de conjuntos e camisolas.",
            new[] { (1, 2450m, hoje.AddDays(10), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Aluguel da loja - dezembro", "ALUG-12", null, "Quitado",
            H(15), hoje.AddDays(-5), null,
            new[] { (1, 1800m, hoje.AddDays(-5), "Pago", (DateTime?)H(6)) });
        AddTitulo("Pagar", "Energia elétrica - Neoenergia", "ENERG-8891", null, "Aberto",
            H(8), hoje.AddDays(5), null,
            new[] { (1, 320m, hoje.AddDays(5), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Tráfego pago Instagram", "ADS-11", null, "Quitado",
            H(12), hoje.AddDays(-2), "Campanha da coleção de lingerie.",
            new[] { (1, 250m, hoje.AddDays(-2), "Pago", (DateTime?)H(2)) });
        AddTitulo("Pagar", "Fornecedor Solar Praia - coleção verão", "F-SOL-410", null, "Parcial",
            H(18), hoje.AddDays(15), null,
            new[] { (1, 975m, hoje.AddDays(-15), "Pago", (DateTime?)H(15)), (2, 975m, hoje.AddDays(15), "Pendente", (DateTime?)null) });
        AddTitulo("Pagar", "Salários da equipe - novembro", "FOLHA-11", null, "Quitado",
            H(25), hoje.AddDays(-20), null,
            new[] { (1, 4200m, hoje.AddDays(-20), "Pago", (DateTime?)H(20)) });
        AddTitulo("Pagar", "Simples Nacional - DAS", "DAS-11", null, "Vencido",
            H(25), hoje.AddDays(-3), "Regularizar para não gerar multa.",
            new[] { (1, 480m, hoje.AddDays(-3), "Atrasado", (DateTime?)null) });

        // ── 22. SUGESTÕES DE BLOQUEIO ───────────────────────────────
        db.SugestoesBloqueioCliente.AddRange(
            new SugestaoBloqueioCliente { Id = seq.Next(nameof(SugestaoBloqueioCliente)), EmpresaId = empresaId, ClienteId = C("Patrícia Wanderley").Id, Motivo = "2 parcelas vencidas há mais de 15 dias (R$ 350,00 em aberto).", Status = "Pendente", SugeridoPorUsuarioId = idAdmin, SugeridoEm = H(2) },
            new SugestaoBloqueioCliente { Id = seq.Next(nameof(SugestaoBloqueioCliente)), EmpresaId = empresaId, ClienteId = C("Carla Menezes").Id, Motivo = "Histórico de parcelas em atraso recorrentes.", Status = "Aprovada", SugeridoPorUsuarioId = idCamila, SugeridoEm = H(10), AnalisadoPorUsuarioId = idAdmin, AnalisadoEm = H(8), ObservacaoAnalise = "Bloqueada até a regularização dos débitos." },
            new SugestaoBloqueioCliente { Id = seq.Next(nameof(SugestaoBloqueioCliente)), EmpresaId = empresaId, ClienteId = C("Bianca Freitas").Id, Motivo = "Boleto em atraso há 2 dias.", Status = "Rejeitada", SugeridoPorUsuarioId = idCamila, SugeridoEm = H(6), AnalisadoPorUsuarioId = idAdmin, AnalisadoEm = H(5), ObservacaoAnalise = "Cliente quitou o boleto - mantida ativa." }
        );

        // ── 23. CARRINHOS ABANDONADOS ────────────────────────────────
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
        AddCarrinho("512.347.890-44", DateTime.UtcNow.AddHours(-2),
            new[] { (P("Biquíni Cortininha Estampado"), 2m), (P("Saída de Praia Crochê"), 1m) },
            new[] { ("email", DateTime.UtcNow.AddHours(-1), (string?)null) });
        AddCarrinho("228.906.431-02", DateTime.UtcNow.AddHours(-5),
            new[] { (P("Vestido Midi Floral"), 1m) },
            new[] { ("email", DateTime.UtcNow.AddHours(-4), (string?)"Falha ao enviar e-mail (SMTP não configurado)") });
        AddCarrinho("903.114.582-77", DateTime.UtcNow.AddMinutes(-30),
            new[] { (P("Perfume Floral Encanto 100ml"), 1m), (P("Kit Gloss Hidratante 3 Cores"), 2m) },
            Array.Empty<(string, DateTime, string?)>());

        // ── 24. FILA DE IMPRESSÃO ────────────────────────────────────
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
                SolicitadoPorUsuarioId = idSofia,
                SolicitadoEm = H(0, 2),
                IniciadoEm = status == "Pendente" ? null : H(0, 2),
                ConcluidoEm = status == "Impresso" ? H(0, 1) : null,
                Canal = canal
            });
        }
        AddImpressao(pedidosCriados[17], pedidosCriados[17].Itens.ElementAt(0), 2, "Expedicao", "Pendente", null, null);
        AddImpressao(pedidosCriados[16], pedidosCriados[16].Itens.ElementAt(1), 3, "Produto", "Impresso", null, "Agente");
        AddImpressao(pedidosCriados[18], pedidosCriados[18].Itens.ElementAt(0), 2, "Expedicao", "Pendente", null, null);
        AddImpressao(pedidosCriados[15], pedidosCriados[15].Itens.ElementAt(0), 3, "Produto", "Erro", "Impressora offline (USB não encontrada).", null);
        AddImpressao(pedidosCriados[13], pedidosCriados[13].Itens.ElementAt(0), 3, "Produto", "Impresso", null, "Tela");

        // ── 25. CONSENTIMENTOS E SOLICITAÇÕES LGPD ──────────────────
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
        AddConsentimento(pedidosCriados[15], "ExecucaoDePedido", H(1));
        AddConsentimento(pedidosCriados[15], "ComunicacaoDePedido", H(1));
        AddConsentimento(pedidosCriados[18], "ExecucaoDePedido", H(0, 4));
        AddConsentimento(pedidosCriados[12], "ExecucaoDePedido", H(6));

        db.SolicitacoesTitular.AddRange(
            new SolicitacaoTitular { Id = seq.Next(nameof(SolicitacaoTitular)), EmpresaId = empresaId, ClienteId = C("Mariana Albuquerque").Id, Tipo = "Acesso", Situacao = "Aberta", Descricao = "Quero saber quais dados pessoais a loja guarda sobre mim.", Origem = "Loja", AbertaEm = H(2), PrazoEm = H(2).AddDays(15) },
            new SolicitacaoTitular { Id = seq.Next(nameof(SolicitacaoTitular)), EmpresaId = empresaId, ClienteId = C("Bruna Lima").Id, Tipo = "Eliminacao", Situacao = "Atendida", Descricao = "Gostaria que meus dados de contato fossem eliminados.", Resposta = "Dados de contato anonimizados conforme o art. 18, IV da LGPD.", Origem = "Email", AbertaEm = H(10), PrazoEm = H(10).AddDays(15), AtendidaEm = H(8), AtendidaPorUsuarioId = idAdmin },
            new SolicitacaoTitular { Id = seq.Next(nameof(SolicitacaoTitular)), EmpresaId = empresaId, ClienteId = C("Amanda Costa").Id, Tipo = "Correcao", Situacao = "Aberta", Descricao = "Meu CEP está desatualizado no cadastro.", Origem = "Telefone", AbertaEm = H(1), PrazoEm = H(1).AddDays(15) }
        );

        // ── 26. TENTATIVAS DE PAGAMENTO (cartão) ────────────────────
        var pBruna = pedidosCriados[4];
        db.TentativasPagamento.AddRange(
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pBruna.Id, Provedor = "mercadopago", ExternoId = "mp-demo-1001", Metodo = "credito", Valor = pBruna.ValorFinal, Status = PagamentoTentativa.StatusAprovado, StatusProvedor = "approved", CriadaEm = H(27), ExpiraEm = H(27).AddHours(24), AprovadaEm = H(27), AtualizadaEm = H(27) },
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidosCriados[26].Id, Provedor = "mercadopago", ExternoId = "mp-demo-1002", Metodo = "credito", Valor = pedidosCriados[26].ValorFinal, Status = PagamentoTentativa.StatusRecusado, StatusProvedor = "rejected", Motivo = "Cartão recusado pelo emissor (saldo insuficiente).", CriadaEm = H(0, 5), ExpiraEm = H(0, 5).AddHours(24), AtualizadaEm = H(0, 5) },
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidosCriados[26].Id, Provedor = "mercadopago", ExternoId = "mp-demo-1003", Metodo = "credito", Valor = pedidosCriados[26].ValorFinal, Status = PagamentoTentativa.StatusPendente, StatusProvedor = "in_process", CriadaEm = H(0, 4), ExpiraEm = H(0, 4).AddHours(24), AtualizadaEm = H(0, 3) },
            new PagamentoTentativa { Id = seq.Next(nameof(PagamentoTentativa)), EmpresaId = empresaId, PedidoId = pedidosCriados[10].Id, Provedor = "mercadopago", ExternoId = "mp-demo-1004", Metodo = "credito", Valor = pedidosCriados[10].ValorFinal, Status = PagamentoTentativa.StatusAprovado, StatusProvedor = "approved", CriadaEm = H(10), ExpiraEm = H(10).AddHours(24), AprovadaEm = H(10), AtualizadaEm = H(10) }
        );

        // ── 27. VARIAÇÕES DE PRODUTO ────────────────────────────────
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
        AddVariacoes("Conjunto de Renda Aurora", ("P", 8, null), ("M", 10, null), ("G", 6, null));
        AddVariacoes("Sutiã Básico Algodão com Bojo", ("P", 14, null), ("M", 16, null), ("G", 10, null));
        AddVariacoes("Calcinha de Renda Kit 3 Peças", ("P", 20, null), ("M", 22, null), ("G", 18, null));
        AddVariacoes("Vestido Midi Floral", ("P", 5, null), ("M", 7, null), ("G", 4, null));
        AddVariacoes("Calça Wide Leg Jeans", ("36", 3, null), ("38", 4, null), ("40", 3, null), ("42", 2, null));
        AddVariacoes("Sandália Salto Bloco Nude", ("34", 2, null), ("35", 3, null), ("36", 3, null), ("37", 1, null), ("38", 1, null));
        AddVariacoes("Tênis Branco Casual", ("34", 2, null), ("35", 2, null), ("36", 3, null), ("37", 2, null), ("38", 2, null));
        AddVariacoes("Bolsa Tote Couro Ecológico", ("Caramelo", 4, null), ("Preto", 4, null));
        AddVariacoes("Perfume Floral Encanto 100ml", ("50ml", 4, 109.90m), ("100ml", 5, null));

        // ── 28. AVALIAÇÕES DE PRODUTO ───────────────────────────────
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
        AddAvaliacao("Conjunto de Renda Aurora", "Juliana Prado", 5, "Tecido macio e o caimento é perfeito. Atendimento impecável também.", 12);
        AddAvaliacao("Vestido Midi Floral", "Mariana Albuquerque", 5, "Amei! Usei no casamento de uma amiga e recebi elogios o dia todo.", 8);
        AddAvaliacao("Sandália Salto Bloco Nude", "Renata Alves", 4, "Muito confortável para salto. Só achei a numeração um pouco justa.", 6);
        AddAvaliacao("Perfume Floral Encanto 100ml", "Sandra Melo", 5, "Fixação ótima e o cheiro é delicado. Voltarei a comprar.", 5);
        AddAvaliacao("Bolsa Tote Couro Ecológico", "Patrícia Wanderley", 4, "Espaçosa e bonita. Caberia um bolso interno a mais.", 3);
        AddAvaliacao("Sérum Facial Vitamina C", "Isabela Rocha", 5, "Minha pele melhorou bastante em duas semanas de uso.", 2);
        AddAvaliacao("Biquíni Cortininha Estampado", "Amanda Costa", 2, "A estampa é linda, mas a alça soltou na primeira lavagem.", 4, aprovada: false);

        await db.SaveChangesAsync();
        await seq.ReajustarSequenciasAsync(db);

        Console.WriteLine($"[Seed] Loja demonstrativa 'Encanto Feminino' preenchida (empresa #{empresaId}).");
    }

    /// <summary>
    /// Configuração visual publicada da vitrine (tema luxo vinho/rosé),
    /// compartilhada entre rascunho e versão publicada.
    /// </summary>
    private const string StorefrontJson = """{"schemaVersion":1,"theme":"luxury","identity":{"primaryColor":"#3f1430","secondaryColor":"#e6b4b4","backgroundColor":"#F8F7F4","surfaceColor":"#F2F0EB","textColor":"#1A1917","mutedTextColor":"#7A7770","buttonColor":"#3f1430","buttonTextColor":"#FFFFFF","borderColor":"rgba(26, 25, 23, 0.09)","accentColor":"#e6b4b4","headingFont":"classica","bodyFont":"classica","titleWeight":700,"bodyWeight":400,"titleSize":"md","bodySize":"md","lineHeight":"normal","radius":"md","buttonStyle":"solid","shadow":"soft","spacing":"normal","contentWidth":"normal","cardStyle":"bordered","productImageRatio":"1:1"},"pages":{"home":{"id":"home","sections":[{"id":"header_encanto","type":"header","enabled":true,"settings":{"showLogo":true,"showStoreName":true,"showSearch":true,"showAccount":true,"showCart":true,"sticky":true}},{"id":"hero_encanto","type":"hero","enabled":true,"settings":{"title":"Moda feminina que encanta","subtitle":"Lingerie, moda praia, vestidos e acessórios com aquele toque especial.","ctaLabel":"Ver coleção","ctaLink":"#produtos","imageUrl":"","imageMode":"produto","overlayStrength":"medium","contentAlign":"left","height":"md","showSection":true}},{"id":"ticker_encanto","type":"ticker","enabled":true,"settings":{"enabled":true,"text":"Frete para Paulista, Olinda e Recife • Parcele em até 3x","showPhone":true,"showAddress":true}},{"id":"categories_encanto","type":"categories","enabled":true,"settings":{"title":"Categorias","subtitle":"Encontre o seu estilo","showImages":true,"layout":"pills","columnsDesktop":6,"maxItems":12}},{"id":"featured_encanto","type":"featured_products","enabled":true,"settings":{"title":"Destaques da semana","subtitle":"Peças que estão saindo","source":"featured","maxProducts":8,"columnsDesktop":4,"showPrice":true,"showPromoBadge":true,"layout":"grid"}},{"id":"grid_encanto","type":"product_grid","enabled":true,"settings":{"title":"Nossos produtos","subtitle":"","source":"all","maxProducts":24,"columnsDesktop":4,"showPrice":true,"showPromoBadge":true}},{"id":"benefits_encanto","type":"benefits","enabled":true,"settings":{"title":"Por que comprar com a Encanto","items":[{"icon":"truck","title":"Entrega rápida","text":"Paulista, Olinda e Recife."},{"icon":"card","title":"Parcele em até 3x","text":"PIX, cartão e dinheiro."},{"icon":"leaf","title":"Troca fácil","text":"Até 7 dias com etiqueta."}]}},{"id":"footer_encanto","type":"footer","enabled":true,"settings":{"showAddress":true,"showPhone":true,"showSocial":true,"showWhatsApp":true,"customText":""}}]}}}""";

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
            "ConfiguracoesSistema", "Usuarios", "UsuarioSetores", "Setores", "MeiosPagamento",
            "Clientes", "Contatos", "Produtos", "ProdutoVariacoes", "AvaliacoesProduto", "Departamentos", "Categorias", "SubCategorias",
            "Marcas", "Pedidos", "ItensPedido", "Veiculos", "Rotas", "Entregas", "Conversas",
            "Mensagens", "AtendimentoLeads", "Banners", "BotsConfig", "Promocoes",
            "PromocoesProduto", "PromocoesRegra", "Cupons", "CupomProdutos", "CupomClientes",
            "FaixasFrete", "RegioesFrete", "Titulos", "Parcelas", "SugestoesBloqueioCliente",
            "Prospects", "Avisos", "Enquetes", "OpcoesEnquete", "VotosEnquete",
            "Notificacoes", "Carrinhos", "CarrinhoItens", "LembretesCarrinho",
            "TrabalhosImpressao", "Consentimentos", "SolicitacoesTitular", "TentativasPagamento"
        };

        private static string TabelaDaEntidade(string entidade) => entidade switch
        {
            "ProdutoVariacao" => "ProdutoVariacoes",
            "AvaliacaoProduto" => "AvaliacoesProduto",
            "FaixaFrete" => "FaixasFrete",
            "RegiaoFrete" => "RegioesFrete",
            "MeioPagamento" => "MeiosPagamento",
            "Setor" => "Setores",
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
            "PromocaoRegra" => "PromocoesRegra",
            "CupomProduto" => "CupomProdutos",
            "CupomCliente" => "CupomClientes",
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
            "Titulo" => "Titulos",
            "Parcela" => "Parcelas",
            "SugestaoBloqueioCliente" => "SugestoesBloqueioCliente",
            "Prospect" => "Prospects",
            "Aviso" => "Avisos",
            "Enquete" => "Enquetes",
            "OpcaoEnquete" => "OpcoesEnquete",
            "VotoEnquete" => "VotosEnquete",
            "Notificacao" => "Notificacoes",
            "Carrinho" => "Carrinhos",
            "CarrinhoItem" => "CarrinhoItens",
            "LembreteCarrinho" => "LembretesCarrinho",
            "ImpressaoJob" => "TrabalhosImpressao",
            "Consentimento" => "Consentimentos",
            "SolicitacaoTitular" => "SolicitacoesTitular",
            "PagamentoTentativa" => "TentativasPagamento",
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
