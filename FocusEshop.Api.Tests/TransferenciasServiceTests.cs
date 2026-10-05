using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Tests
{
    /// <summary>
    /// ETAPA 7 - transferência entre filiais.
    ///
    /// O que estes testes seguram é a premissa de que a transferência entre
    /// filiais não é um detalhe de tela: ela mexe em saldo de mercadoria e na
    /// responsabilidade por um pedido, e as duas coisas são caras de desfazer.
    ///
    /// Um detalhe do cenário merece destaque, porque é o que motivou metade
    /// destes casos. O filtro global de <c>Produto</c> é "EmpresaId == tenant",
    /// não "0 ou tenant". Ou seja: cada filial tem as SUAS linhas de produto,
    /// e uma filial nova nasce com catálogo vazio. Não existe identidade de
    /// produto entre filiais a ser deduzida pelo servidor - ela é informada. Por
    /// isso os testes de ambiguidade de <c>CodigoERP</c> não são teoria: duas
    /// filiais podem muito bem ter "001" para mercadorias diferentes, e um
    /// servidor que casasse por conta própria moveria a mercadoria errada sem
    /// ninguém ver.
    /// </summary>
    public class TransferenciasServiceTests : IDisposable
    {
        private const int Origem = 1;      // tenant em uso
        private const int Filial = 2;      // mesma matriz, filial de destino
        private const int ForaDoGrupo = 3; // matriz própria, nunca alcançável
        private const int Usuario = 7;

        private readonly ContextoTeste _ctx = new();

        public void Dispose() => _ctx.Dispose();

        // ---------------- cenário ----------------

        private TransferenciasService Servico() => new(_ctx.Db, _ctx.Tenant);

        private static UsuarioAtor AtorAdmin() => new(Usuario, "Maria", "AdminMaster");

        private static UsuarioAtor Ator(string role) => new(Usuario, "Maria", role);

        /// <summary>
        /// Monta um grupo de duas filiais e um usuário administrador. As duas
        /// configurações já vêm semeadas (Ids 1 e 2) e sem matriz definida - sem
        /// isto cada uma seria a própria matriz e nenhuma transferência entre
        /// elas seria permitida, que é exatamente o cenário de "hoje".
        /// </summary>
        private TransferenciasService GrupoComAdmin()
        {
            _ctx.Tenant.EmpresaId = Origem;

            var matriz = _ctx.Db.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .First(c => c.Id == Origem);
            var filial = _ctx.Db.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .First(c => c.Id == Filial);

            matriz.EmpresaMatrizId = null;   // a matriz do grupo
            filial.EmpresaMatrizId = Origem; // filial dela
            filial.NomeEmpresa = "Filial Boa Viagem";

            _ctx.Db.SaveChanges();
            _ctx.Seed(UsuarioAdmin());

            return Servico();
        }

        private static Usuario UsuarioAdmin() => new()
        {
            Id = Usuario,
            EmpresaId = Origem,
            Nome = "Maria",
            UsuarioLogin = "maria",
            Role = "AdminMaster",
            Ativo = true
        };

        private ConfiguracaoSistema ForcaGrupo(int id, int? matrizId, bool ativo, string nome)
        {
            // As configurações 1 e 2 já vêm semeadas em OnModelCreating, e inserir
            // de novo o mesmo Id estoura o dicionário de chaves do InMemory. Por
            // isso as linhas existentes são atualizadas e só as ausentes são
            // inseridas.
            var c = _ctx.Db.ConfiguracoesSistema
                .IgnoreQueryFilters()
                .FirstOrDefault(x => x.Id == id);

            if (c == null)
            {
                c = new ConfiguracaoSistema { Id = id, Slug = $"slug-{id}" };
                _ctx.Db.ConfiguracoesSistema.Add(c);
            }

            c.EmpresaMatrizId = matrizId;
            c.Ativo = ativo;
            c.NomeEmpresa = nome;
            return c;
        }

        private void SalvarConfig() => _ctx.Db.SaveChanges();

        private Pedido Pedido(int id, string status = "Pendente") => new()
        {
            Id = id,
            EmpresaId = Origem,
            Status = status,
            TipoEntrega = "Entrega",
            TipoRota = "Ida",
            ValorTotal = 100m,
            ValorFinal = 100m
        };

        private ItemPedido Item(int id, int pedidoId, int produtoId, decimal quantidade = 2m) => new()
        {
            Id = id,
            EmpresaId = Origem,
            PedidoId = pedidoId,
            ProdutoId = produtoId,
            Quantidade = quantidade,
            PrecoUnitario = 50m,
            PesoUnitario = 1m,
            Status = "Pendente"
        };

        private static RequisicaoTransferenciaEstoque Estoque(
            int destino = Filial,
            int produto = 100,
            int? produtoDestino = null,
            decimal quantidade = 5m,
            string? observacao = null) =>
            new(destino, produto, produtoDestino, quantidade, observacao);

        private static RequisicaoTransferenciaPedido PedidoPara(
            int destino = Filial,
            string? motivo = null,
            IReadOnlyDictionary<int, int>? mapa = null) =>
            new(destino, motivo, mapa ?? new Dictionary<int, int>());

        private static async Task<RegraDeNegocioException> Recusa(Func<Task> acao)
        {
            var excecao = await Assert.ThrowsAsync<RegraDeNegocioException>(acao);
            return excecao;
        }

        private decimal EstoqueDe(int produtoId, int empresaId) =>
            _ctx.Db.Produtos
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(p => p.Id == produtoId && p.EmpresaId == empresaId)
                .Select(p => p.Estoque)
                .FirstOrDefault();

        // ================= 7.1 ESTOQUE =================

        [Fact]
        public async Task Estoque_movido_desconta_origem_credita_destino_e_grava_historico()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial));

            var resultado = await servico.TransferirEstoqueAsync(
                Estoque(produto: 100, produtoDestino: 200, quantidade: 5m),
                AtorAdmin());

            Assert.Equal(15m, EstoqueDe(100, Origem));
            Assert.Equal(7m, EstoqueDe(200, Filial));

            var registro = resultado.Registro;
            Assert.Equal(Origem, registro.EmpresaId);
            Assert.Equal(Filial, registro.EmpresaDestinoId);
            Assert.Equal(100, registro.ProdutoId);
            Assert.Equal(200, registro.ProdutoDestinoId);
            Assert.Equal(5m, registro.Quantidade);
            Assert.Equal(Usuario, registro.UsuarioId);
            Assert.Equal("Maria", registro.UsuarioNome);
            Assert.NotEqual(default, registro.DataHora);

            // O histórico é consultável pela origem, que é quem tirou a mercadoria.
            var visivel = await _ctx.Db.TransferenciasEstoque
                .Where(t => t.ProdutoId == 100)
                .ToListAsync();
            Assert.Single(visivel);
        }

        [Fact]
        public async Task Destino_sem_o_produto_recebe_a_linha_criada_e_creditada()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var resultado = await servico.TransferirEstoqueAsync(
                Estoque(produto: 100, produtoDestino: null, quantidade: 5m),
                AtorAdmin());

            var criado = _ctx.Db.Produtos
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(p => p.EmpresaId == Filial)
                .ToList();

            var linha = Assert.Single(criado);
            Assert.Equal("Cafe", linha.Nome);
            Assert.Equal(5m, linha.Estoque);
            Assert.Equal(resultado.Registro.ProdutoDestinoId, linha.Id);
        }

        [Fact]
        public async Task Saldo_insuficiente_recusa_e_nao_move_nada()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 3m, empresaId: Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: 5m), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains("insuficiente", erro.Message, StringComparison.OrdinalIgnoreCase);

            // Nada pode ter mudado: nem o saldo, nem o histórico, nem um produto
            // novo na filial de destino.
            Assert.Equal(3m, EstoqueDe(100, Origem));
            Assert.Empty(_ctx.Db.TransferenciasEstoque);
            Assert.Empty(_ctx.Db.Produtos.IgnoreQueryFilters().Where(p => p.EmpresaId == Filial));
        }

        [Fact]
        public async Task Transferencia_segunda_relê_o_saldo_e_recusa_ao_faltar_mercadoria()
        {
            // Esta é a defesa que o teste consegue provar de verdade: o saldo usado
            // na escrita é relido, e não o que ficou na memória de uma leitura
            // anterior. Duas transferências em sequência que, juntas, estouriam o
            // estoque, têm a segunda barrada.
            //
            // O que NÃO é provado aqui é a corrida de verdade - duas transações
            // ao mesmo tempo. Veja Saldo_e_token_de_concorrencia.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 10m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 0m, empresaId: Filial));

            await servico.TransferirEstoqueAsync(
                Estoque(produto: 100, produtoDestino: 200, quantidade: 6m), AtorAdmin());
            Assert.Equal(4m, EstoqueDe(100, Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, produtoDestino: 200, quantidade: 5m), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Equal(4m, EstoqueDe(100, Origem));
            Assert.Equal(6m, EstoqueDe(200, Filial));
        }

        [Fact]
        public void Saldo_e_token_de_concorrencia()
        {
            // O token é o que faz duas escritas simultâneas no mesmo saldo não se
            // sobresolverem em silêncio: a segunda escrita falha em vez de
            // mentir. O ExceptionMiddleware transforma a falha em 409.
            //
            // Limite honesto deste teste: ele prova que o token está no MODELO,
            // não que o PostgreSQL o honra. O provedor em memória dos testes não
            // serve para provar a corrida - medido nesta etapa: sem token ele
            // sobrescreve calado, e com token ele estoura um ArgumentException de
            // chave duplicada em vez de DbUpdateConcurrencyException. A prova
            // comportamental da corrida precisa de um banco relacional de verdade.
            using var ctx = new ContextoTeste();
            var tipo = ctx.Db.Model.FindEntityType(typeof(Produto))!;

            Assert.Contains(tipo.GetProperties(),
                p => p.Name == nameof(Produto.Estoque) && p.IsConcurrencyToken);
        }

        [Theory]
        [InlineData(0)]
        [InlineData(-3)]
        public async Task Quantidade_zerada_ou_negativa_recusa(decimal quantidade)
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: quantidade), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
            Assert.Empty(_ctx.Db.TransferenciasEstoque);
        }

        [Fact]
        public async Task Destino_igual_a_origem_recusa()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(destino: Origem, produto: 100, quantidade: 1m), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
        }

        [Fact]
        public async Task Filial_fora_do_grupo_recusa()
        {
            // A filtragem por tenant já impede o acesso direto ao catálogo de outra
            // loja. A transferência é a exceção deliberada a essa regra, e por
            // isso ela não pode atravessar grupo: sem esta checagem, o endpoint
            // viraria o caminho mais fácil para mover saldo entre empresas sem
            // relação - que é exatamente o vazamento que o multi-tenant existe para
            // impedir.
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));
            ForcaGrupo(ForaDoGrupo, matrizId: ForaDoGrupo, ativo: true, "Outra Loja");
            SalvarConfig();

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(destino: ForaDoGrupo, produto: 100, quantidade: 1m), AtorAdmin()));

            Assert.Equal(404, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
            Assert.Empty(_ctx.Db.TransferenciasEstoque);
        }

        [Fact]
        public async Task Filial_inativa_recusa()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));
            ForcaGrupo(Filial, matrizId: Origem, ativo: false, "Filial Fechada");
            SalvarConfig();

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: 1m), AtorAdmin()));

            Assert.Equal(404, erro.StatusCode);
        }

        [Fact]
        public async Task Produto_inexistente_na_origem_recusa()
        {
            var servico = GrupoComAdmin();

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 999, quantidade: 1m), AtorAdmin()));

            Assert.Equal(404, erro.StatusCode);
            Assert.Empty(_ctx.Db.TransferenciasEstoque);
        }

        [Fact]
        public async Task Produto_de_destino_que_nao_pertence_ao_destino_recusa()
        {
            // Escolher como destino um produto que é da ORIGEM é o erro que
            // transformaria a transferência em cópia de saldo dentro da mesma
            // loja. Sem esta checagem o serviço aceitaria, debitaria a origem e
            // creditaria a origem de novo.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(150, "Outro", estoque: 3m, empresaId: Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, produtoDestino: 150, quantidade: 1m), AtorAdmin()));

            Assert.Equal(404, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
            Assert.Equal(3m, EstoqueDe(150, Origem));
        }

        [Fact]
        public async Task Perfil_comum_recusa_transferencia()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: 1m), Ator("Comum")));

            Assert.Equal(403, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
        }

        [Fact]
        public async Task Token_como_admin_mas_cadastro_como_comum_recusa()
        {
            // O papel chega em duas lugares: na claim do token e na tabela de
            // usuários. Confiar só na claim faria um token antigo continuar
            // valendo depois de o perfil ser rebaixado - e rebaixar perfil é
            // justamente o recurso de emergência do dono da loja. O serviço
            // relê o cadastro e recusa.
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var usuario = _ctx.Db.Usuarios.IgnoreQueryFilters().First(u => u.Id == Usuario);
            usuario.Role = "Comum";
            _ctx.Db.SaveChanges();

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: 1m), AtorAdmin()));

            Assert.Equal(403, erro.StatusCode);
            Assert.Equal(20m, EstoqueDe(100, Origem));
        }

        [Fact]
        public async Task Usuario_inativo_recusa()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem));

            var usuario = _ctx.Db.Usuarios.IgnoreQueryFilters().First(u => u.Id == Usuario);
            usuario.Ativo = false;
            _ctx.Db.SaveChanges();

            var erro = await Recusa(() => servico.TransferirEstoqueAsync(
                Estoque(produto: 100, quantidade: 1m), AtorAdmin()));

            Assert.Equal(403, erro.StatusCode);
        }

        // ================= 7.2 PEDIDO =================

        [Fact]
        public async Task Pedido_transferido_muda_responsabilidade_e_reaponta_os_itens()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial, codigoErp: "CAF-01"),
                Pedido(500),
                Item(600, 500, 100));
            _ctx.Db.Produtos.IgnoreQueryFilters().First(p => p.Id == 100).CodigoERP = "CAF-01";
            SalvarConfig();

            var resultado = await servico.TransferirPedidoAsync(500, PedidoPara(motivo: "Cliente perto da filial 2"), AtorAdmin());

            var pedido = _ctx.Db.Pedidos.IgnoreQueryFilters().AsNoTracking().First(p => p.Id == 500);
            Assert.Equal(Filial, pedido.EmpresaId);

            var item = _ctx.Db.ItensPedido.IgnoreQueryFilters().AsNoTracking().First(i => i.Id == 600);
            Assert.Equal(Filial, item.EmpresaId);
            // O item precisa apontar para um produto do DESTINO. Sem isto o filtro
            // global de Produto esconde o produto da origem e a etiqueta sai sem
            // nome - que é a recusa que a ETAPA 3 passou a dar.
            Assert.Equal(200, item.ProdutoId);

            var registro = resultado.Registro;
            Assert.Equal(Origem, registro.EmpresaId);
            Assert.Equal(Filial, registro.EmpresaDestinoId);
            Assert.Equal(500, registro.PedidoId);
            Assert.Equal("Cliente perto da filial 2", registro.Motivo);
            Assert.Equal("Maria", registro.UsuarioNome);
        }

        [Fact]
        public async Task Codigo_unico_no_destino_casa_sozinho_sem_o_operador_mapear()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem, codigoErp: "CAF-01"),
                Fabrica.Produto(200, "Cafe torra", estoque: 2m, empresaId: Filial, codigoErp: "CAF-01"),
                Pedido(500),
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin());

            var item = _ctx.Db.ItensPedido.IgnoreQueryFilters().AsNoTracking().First(i => i.Id == 600);
            Assert.Equal(200, item.ProdutoId);
        }

        [Fact]
        public async Task Codigo_ambiguo_no_destino_recusa_e_pede_o_operador()
        {
            // Duas linhas do catálogo de destino com o MESMO código. Escolher uma
            // delas por conta própria seria adivinhar qual das duas é a mercadoria
            // certa, e adivinhar saldo significa vender a coisa errada.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem, codigoErp: "001"),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial, codigoErp: "001"),
                Fabrica.Produto(201, "Cafe orgânico", estoque: 2m, empresaId: Filial, codigoErp: "001"),
                Pedido(500),
                Item(600, 500, 100));

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains("001", erro.Message);

            var pedido = _ctx.Db.Pedidos.IgnoreQueryFilters().AsNoTracking().First(p => p.Id == 500);
            Assert.Equal(Origem, pedido.EmpresaId);
        }

        [Fact]
        public async Task Mapa_do_operador_resolve_a_ambiguidade()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem, codigoErp: "001"),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial, codigoErp: "001"),
                Fabrica.Produto(201, "Cafe organico", estoque: 2m, empresaId: Filial, codigoErp: "001"),
                Pedido(500),
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(
                500,
                PedidoPara(mapa: new Dictionary<int, int> { [600] = 201 }),
                AtorAdmin());

            var item = _ctx.Db.ItensPedido.IgnoreQueryFilters().AsNoTracking().First(i => i.Id == 600);
            Assert.Equal(201, item.ProdutoId);
        }

        [Fact]
        public async Task Codigo_vazio_no_destino_cria_a_linha_sem_perder_o_item()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem, codigoErp: ""),
                Pedido(500),
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin());

            var criado = _ctx.Db.Produtos
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(p => p.EmpresaId == Filial)
                .Single();

            Assert.Equal("Cafe", criado.Nome);
            Assert.Equal(100m, criado.PrecoVarejo);
            // Saldo zerado: a cópia serve para o item do pedido existir no destino,
            // não para fabricar mercadoria que ninguém mandou.
            Assert.Equal(0m, criado.Estoque);

            var item = _ctx.Db.ItensPedido.IgnoreQueryFilters().AsNoTracking().First(i => i.Id == 600);
            Assert.Equal(criado.Id, item.ProdutoId);
        }

        [Fact]
        public async Task Produto_do_item_apagado_do_cadastro_recusa_a_transferencia()
        {
            // Reforço da ETAPA 3: item cujo produto não existe mais não pode
            // virar transferência, porque o destino receberia um pedido que não
            // sabe dizer o que é.
            var servico = GrupoComAdmin();
            _ctx.Seed(Pedido(500), Item(600, 500, 999));

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains("999", erro.Message);
        }

        [Fact]
        public async Task Pedido_com_entrega_vinculada_recusa()
        {
            // A logística já pegou o pedido. Trocar de filial agora faria a
            // entrega sair de um lugar e o pedido ser separado em outro.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Pedido(500),
                Item(600, 500, 100),
                new Entrega { Id = 70, EmpresaId = Origem, Status = "Pendente" },
                new EntregaPedido { EntregaId = 70, PedidoId = 500 });

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains("entrega", erro.Message, StringComparison.OrdinalIgnoreCase);
        }

        [Fact]
        public async Task Pedido_com_etiqueta_impressa_recusa()
        {
            // A etiqueta já saiu. Ela está colada na mercadoria física, e
            // ninguém na filial de destino tem como saber qual pedido daquela caixa.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Pedido(500),
                Item(600, 500, 100),
                new ImpressaoJob
                {
                    Id = 800,
                    EmpresaId = Origem,
                    PedidoId = 500,
                    Tipo = "Produto",
                    Status = "Pendente",
                    SolicitadoEm = DateTime.UtcNow,
                    SolicitadoPorUsuarioId = Usuario
                });

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains("etiqueta", erro.Message, StringComparison.OrdinalIgnoreCase);
        }

        [Fact]
        public async Task Pedido_com_item_ja_conferido_recusa()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Pedido(500, status: "EmConferencia"),
                new ItemPedido
                {
                    Id = 600,
                    EmpresaId = Origem,
                    PedidoId = 500,
                    ProdutoId = 100,
                    Quantidade = 2m,
                    PrecoUnitario = 50m,
                    Status = "Pendente",
                    Conferido = true
                });

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
        }

        [Theory]
        [InlineData("ProntoEntrega")]
        [InlineData("Entregue")]
        [InlineData("Cancelado")]
        public async Task Pedido_ja_avancado_no_fluxo_recusa(string status)
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Pedido(500, status: status),
                Item(600, 500, 100));

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(400, erro.StatusCode);
            Assert.Contains(status, erro.Message);
        }

        [Fact]
        public async Task Pedido_de_outra_filial_nao_e_encontrado()
        {
            // O filtro global cuida disto: um pedido da filial 3 não aparece para
            // quem está na filial 1. Sem o filtro, o operador poderia puxar para
            // a sua um pedido de outra loja só pelo número.
            var servico = GrupoComAdmin();
            var alheio = Pedido(500);
            alheio.EmpresaId = ForaDoGrupo;
            _ctx.Seed(alheio);

            var erro = await Recusa(() => servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin()));

            Assert.Equal(404, erro.StatusCode);
        }

        [Fact]
        public async Task Cliente_sem_equivalente_no_destino_solta_o_vinculo_e_mantem_o_pedido()
        {
            // O cliente é dado da filial de origem. Sem par no destino, o serviço
            // solta o vínculo em vez de deixar o pedido apontando para um cliente
            // de outra loja. O pedido continua identificável porque nome, telefone
            // e documento são gravados nos próprios campos do pedido.
            var servico = GrupoComAdmin();
            var pedido = Pedido(500);
            var cliente = Fabrica.Cliente(300, Fabrica.CpfTeste, empresaId: Origem);
            pedido.ClienteId = 300;

            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                cliente,
                pedido,
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin());

            var movido = _ctx.Db.Pedidos.IgnoreQueryFilters().AsNoTracking().First(p => p.Id == 500);
            Assert.Equal(Filial, movido.EmpresaId);
            Assert.Null(movido.ClienteId);
        }

        [Fact]
        public async Task Cliente_equivalente_no_destino_e_aproveitado()
        {
            var servico = GrupoComAdmin();
            var pedido = Pedido(500);
            pedido.ClienteId = 300;

            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Fabrica.Cliente(300, Fabrica.CpfTeste, empresaId: Origem),
                Fabrica.Cliente(400, Fabrica.CpfTeste, empresaId: Filial),
                pedido,
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(500, PedidoPara(), AtorAdmin());

            var movido = _ctx.Db.Pedidos.IgnoreQueryFilters().AsNoTracking().First(p => p.Id == 500);
            Assert.Equal(400, movido.ClienteId);
        }

        [Fact]
        public async Task Historico_registra_origem_destino_usuario_e_motivo()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe", estoque: 2m, empresaId: Filial),
                Pedido(500),
                Item(600, 500, 100));

            await servico.TransferirPedidoAsync(500, PedidoPara(motivo: "Frete da matriz estava alto"), AtorAdmin());

            var historico = await servico.HistoricoPedidoAsync(500);
            var linha = Assert.Single(historico);

            Assert.Equal(Origem, linha.EmpresaId);
            Assert.Equal(Filial, linha.EmpresaDestinoId);
            Assert.Equal("Frete da matriz estava alto", linha.Motivo);
            Assert.Equal("Maria", linha.UsuarioNome);

            // Os nomes das duas pontas vêm resolvidos, e não o número cru: um
            // histórico que mostra "#1" e "#2" não ajuda ninguém a entender o que
            // aconteceu.
            Assert.Equal("Focus E-shop", linha.EmpresaNome);
            Assert.Equal("Filial Boa Viagem", linha.EmpresaDestinoNome);
        }

        // ---------------- leitura do catálogo da irmã ----------------

        [Fact]
        public async Task Catalogo_da_filial_irma_e_legivel_pelo_operador()
        {
            // A tela de transferência precisa oferecer a escolha de qual linha do
            // catálogo de destino corresponde ao produto que está saindo. Sem
            // esta leitura a escolha seria às cegas, porque o filtro global - com
            // razão - esconde o catálogo das outras filiais.
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe Torra", estoque: 7m, empresaId: Filial, codigoErp: "CAF-01"));

            var linhas = await servico.ProdutosDaFilialAsync(Filial, null);

            var linha = Assert.Single(linhas);
            Assert.Equal(200, linha.Id);
            Assert.Equal("Cafe Torra", linha.Nome);
            Assert.Equal("CAF-01", linha.CodigoErp);
            Assert.Equal(7m, linha.Estoque);
        }

        [Fact]
        public async Task Catalogo_da_irma_nao_devolve_produto_da_filial_em_uso()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(100, "Cafe", estoque: 20m, empresaId: Origem),
                Fabrica.Produto(200, "Cafe Torra", estoque: 7m, empresaId: Filial));

            var linhas = await servico.ProdutosDaFilialAsync(Filial, null);

            Assert.DoesNotContain(linhas, c => c.Id == 100);
        }

        [Fact]
        public async Task Busca_no_catalogo_da_irma_casa_nome_ou_codigo()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(
                Fabrica.Produto(200, "Cafe Torra", estoque: 7m, empresaId: Filial, codigoErp: "CAF-01"),
                Fabrica.Produto(201, "Acucar Cristal", estoque: 3m, empresaId: Filial, codigoErp: "ACU-09"));

            Assert.Equal(200, Assert.Single(await servico.ProdutosDaFilialAsync(Filial, "torra")).Id);
            Assert.Equal(201, Assert.Single(await servico.ProdutosDaFilialAsync(Filial, "acu-09")).Id);
        }

        [Fact]
        public async Task Catalogo_de_filial_fora_do_grupo_recusa()
        {
            var servico = GrupoComAdmin();
            _ctx.Seed(Fabrica.Produto(400, "Segredo", estoque: 1m, empresaId: ForaDoGrupo));
            ForcaGrupo(ForaDoGrupo, matrizId: ForaDoGrupo, ativo: true, "Outra Loja");
            SalvarConfig();

            var erro = await Recusa(() => servico.ProdutosDaFilialAsync(ForaDoGrupo, null));

            Assert.Equal(404, erro.StatusCode);
        }

        [Fact]
        public async Task Grupo_lista_a_matriz_e_a_filial_menos_a_propria()
        {
            var servico = GrupoComAdmin();

            var grupo = await servico.GrupoAsync();

            Assert.Equal(Origem, grupo.Atual.Id);
            var filial = Assert.Single(grupo.Filiais);
            Assert.Equal(Filial, filial.Id);
        }
    }
}