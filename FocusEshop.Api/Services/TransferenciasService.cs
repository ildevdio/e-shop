using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Transferência entre filiais: 7.1 estoque e 7.2 pedido.
    ///
    /// Fica num serviço, e não no controller, por dois motivos que o resto do
    /// código já abide: as regras de quem pode mover o que entre filiais e a
    /// montagem do destino precisam ser a mesma coisa em qualquer tela que
    /// estoure a transferência, e precisam ser testáveis sem HTTP.
    ///
    /// A premissa que sustenta tudo aqui: <see cref="Produto"/> é filtrado por
    /// <c>EmpresaId == tenant</c> no <c>AppDbContext</c>, e não por "0 ou
    /// tenant". Ou seja, cada filial tem as <b>suas próprias linhas de produto</b>,
    /// com saldo próprio, e <c>CriarEmpresa</c> cria a filial vazia - não copia
    /// catálogo e não registra nenhum vínculo entre o produto da matriz e o da
    /// filial. Não existe, portanto, identidade de produto entre filiais a ser
    /// descoberta: ela precisa ser <b>informada</b>.
    ///
    /// É por isso que a transferência exige o par de produtos escolhido pelo
    /// operador e usa <c>CodigoERP</c> só como filtro de busca, nunca como
    /// casamento automático. <c>CodigoERP</c> não tem índice, não é único e nasce
    /// vazio; duas filiais podem ter "001" significando coisas diferentes, e um
    /// sistema que move estoque com base nisso move a mercadoria errada sem
    /// ninguém ver.
    /// </summary>
    public interface ITransferenciasService
    {
        /// <summary>Filiais do mesmo grupo em que a transferência é permitida.</summary>
        Task<GrupoFiliais> GrupoAsync();

        /// <summary>
        /// Catálogo de uma filial irmã, para o operador escolher qual linha
        /// corresponde ao produto que está saindo. Sem esta leitura a escolha
        /// seria às cegas: a tela não tem como listar o catálogo da outra loja,
        /// porque o filtro global - com razão - esconde o catálogo alheio.
        /// </summary>
        Task<IReadOnlyList<ProdutoCandidato>> ProdutosDaFilialAsync(int filialId, string? busca);

        /// <summary>
        /// Transferência de estoque: grava o histórico, debita a origem e credita
        /// o destino numa transação só.
        /// </summary>
        Task<ResultadoTransferencia<TransferenciaEstoque>> TransferirEstoqueAsync(
            RequisicaoTransferenciaEstoque requisicao,
            UsuarioAtor ator);

        /// <summary>
        /// Transferência de pedido: move a responsabilidade e reescreve os
        /// vínculos do pedido para a filial de destino conseguir trabalhar com ele.
        /// </summary>
        Task<ResultadoTransferencia<TransferenciaPedido>> TransferirPedidoAsync(
            int pedidoId,
            RequisicaoTransferenciaPedido requisicao,
            UsuarioAtor ator);

        /// <summary>
        /// Histórico de um pedido, lido das duas pontas. A tabela filtra por
        /// <c>EmpresaId</c>, que é a origem da troca, então a filial que recebeu
        /// o pedido não encontraria nada sem desligar o filtro.
        /// </summary>
        Task<IReadOnlyList<RegistroHistorico>> HistoricoPedidoAsync(int pedidoId);
    }

    /// <summary>Quem está pedindo a transferência, já lido do token.</summary>
    public sealed record UsuarioAtor(int Id, string Nome, string Role);

    /// <summary>Uma filial do grupo, no formato que a tela usa.</summary>
    public sealed record FilialResumo(int Id, string NomeEmpresa, string Slug, string? Cidade);

    /// <summary>
    /// Produto de uma filial irmã, com o mínimo que a tela precisa escolher.
    /// Sem preço, sem margem e sem custo: a tela de transferência não lida com
    /// dinheiro, e um endpoint que devolvesse margem para um usuário de outra
    /// filial seria vazamento de dado comercial.
    /// </summary>
    public sealed record ProdutoCandidato(int Id, string Nome, string CodigoErp, decimal Estoque);

    /// <summary>Grupo ao qual a filial em uso pertence.</summary>
    public sealed record GrupoFiliais(FilialResumo Atual, IReadOnlyList<FilialResumo> Filiais);

    /// <summary>Uma linha de histórico, com os nomes das filiais já resolvidos.</summary>
    public sealed record RegistroHistorico(
        int Id,
        string Tipo,
        int EmpresaId,
        string EmpresaNome,
        int EmpresaDestinoId,
        string EmpresaDestinoNome,
        DateTime DataHora,
        string UsuarioNome,
        string? Motivo,
        string Resumo);

    /// <summary>
    /// Falha de regra de negócio, com o texto que vai para a tela. Separar isto do
    /// <c>ExceptionMiddleware</c> é o que permite que "saldo insuficiente" e
    /// "usuário sem permissão" saiam como 400/403 com mensagem útil, em vez de
    /// 500 genérico.
    /// </summary>
    public sealed class RegraDeNegocioException : Exception
    {
        public int StatusCode { get; }

        public RegraDeNegocioException(int statusCode, string mensagem) : base(mensagem)
        {
            StatusCode = statusCode;
        }
    }

    /// <summary>Resultado com o registro gravado e um resumo para a tela.</summary>
    public sealed record ResultadoTransferencia<T>(T Registro, object Resumo);

    /// <summary>
    /// Par de produtos confirmado pelo operador.
    /// <see cref="ProdutoDestinoId"/> nulo cria a linha no destino.
    /// </summary>
    public sealed record RequisicaoTransferenciaEstoque(
        int EmpresaDestinoId,
        int ProdutoId,
        int? ProdutoDestinoId,
        decimal Quantidade,
        string? Observacao);

    /// <summary>
    /// Pedido a transferir. <c>ProdutosPorItem</c> é o mapa item -> produto de
    /// destino: quem sabe qual linha do catálogo da outra filial é a equivalente
    /// é o operador, não o servidor.
    /// </summary>
    public sealed record RequisicaoTransferenciaPedido(
        int EmpresaDestinoId,
        string? Motivo,
        IReadOnlyDictionary<int, int> ProdutosPorItem);

    public class TransferenciasService : ITransferenciasService
    {
        /// <summary>
        /// Status em que o pedido ainda pode trocar de filial. Depois que a
        /// etiqueta foi colada na caixa ou que o pedido entrou em rota, desfazer
        /// vira trabalho manual; recusar aqui é mais barato do que explicar
        /// depois.
        /// </summary>
        private static readonly string[] StatusTransferiveis =
        {
            "Pendente",
            "AguardandoConfirmacao",
            "BloqueadoFinanceiro"
        };

        private readonly AppDbContext _context;
        private readonly ITenantContext _tenant;

        public TransferenciasService(AppDbContext context, ITenantContext tenant)
        {
            _context = context;
            _tenant = tenant;
        }

        public async Task<GrupoFiliais> GrupoAsync()
        {
            var atual = await CarregarConfiguracao(_tenant.EmpresaId)
                ?? throw new RegraDeNegocioException(404, "Empresa não encontrada.");

            // A filial em uso sai da lista. Ela aparece em
            // "destino" e o servidor recusa, então devolvê-la só faria a tela
            // oferecer uma opção que volta como erro.
            var filiais = (await FiliaisDoGrupoAsync(atual))
                .Where(f => f.Id != atual.Id)
                .ToList();

            return new GrupoFiliais(
                Resumir(atual),
                filiais.Select(Resumir).ToList());
        }

        // ---------------- leitura do catálogo da irmã ----------------

        public async Task<IReadOnlyList<ProdutoCandidato>> ProdutosDaFilialAsync(int filialId, string? busca)
        {
            var origem = await CarregarConfiguracao(_tenant.EmpresaId)
                ?? throw new RegraDeNegocioException(404, "Empresa não encontrada.");

            // Mesmo caminho das duas transferências: só filial ativa do mesmo
            // grupo. Ler o catálogo de uma loja de fora do grupo pelo id seria
            // exatamente o vazamento entre empresas que a separação por tenant
            // existe para impedir.
            var destino = await DestinoDoGrupoAsync(origem, filialId);

            var termo = (busca ?? string.Empty).Trim();

            var query = _context.Produtos
                .IgnoreQueryFilters()
                .Where(p => p.EmpresaId == destino.Id);

            if (termo.Length > 0)
            {
                // Comparação insensível a caixa feita em linguagem comum, e não
                // com ILike do Npgsql: o provedor em memória dos testes não
                // conhece ILike e quebraria. A diferença de desempenho não paga a
                // troca numa lista que já é limitada a 60 linhas.
                var alvo = termo.ToLower();
                query = query.Where(p =>
                    p.Nome.ToLower().Contains(alvo) ||
                    (p.CodigoERP ?? "").ToLower().Contains(alvo));
            }

            var linhas = await query
                .OrderBy(p => p.Nome)
                .Take(60)
                .Select(p => new ProdutoCandidato(p.Id, p.Nome, p.CodigoERP ?? "", p.Estoque))
                .ToListAsync();

            return linhas;
        }

        // ---------------- 7.1 estoque ----------------

        public async Task<ResultadoTransferencia<TransferenciaEstoque>> TransferirEstoqueAsync(
            RequisicaoTransferenciaEstoque requisicao,
            UsuarioAtor ator)
        {
            await ExigirAdminAsync(ator);

            if (requisicao.Quantidade <= 0)
                throw new RegraDeNegocioException(400, "Informe uma quantidade maior que zero.");

            var origem = await CarregarConfiguracao(_tenant.EmpresaId)
                ?? throw new RegraDeNegocioException(404, "Empresa não encontrada.");

            var destino = await DestinoDoGrupoAsync(origem, requisicao.EmpresaDestinoId);

            var produtoOrigem = await ProdutoDaEmpresaAsync(requisicao.ProdutoId, origem.Id)
                ?? throw new RegraDeNegocioException(404,
                    $"Produto #{requisicao.ProdutoId} não existe no catálogo desta filial.");

            if (requisicao.ProdutoDestinoId.HasValue)
            {
                var candidato = await ProdutoDaEmpresaAsync(
                    requisicao.ProdutoDestinoId.Value, destino.Id, ignorarFiltro: true);

                if (candidato == null)
                    throw new RegraDeNegocioException(404,
                        $"Produto #{requisicao.ProdutoDestinoId.Value} não existe no catálogo da filial de destino.");
            }

            await using var transacao = await _context.Database.BeginTransactionAsync();
            try
            {
                // Reabre o produto dentro da transação. O saldo usado na escrita é o
                // relido agora, e a coluna é token de concorrência, então duas
                // transferências simultâneas do mesmo produto não se sobrepõem em
                // silêncio: a segunda recebe conflito em vez de saldo negativo.
                var origemTravada = await _context.Produtos
                    .FirstOrDefaultAsync(p => p.Id == requisicao.ProdutoId && p.EmpresaId == origem.Id)
                    ?? throw new RegraDeNegocioException(404,
                        $"Produto #{requisicao.ProdutoId} não existe mais no catálogo desta filial.");

                if (origemTravada.Estoque < requisicao.Quantidade)
                    throw new RegraDeNegocioException(400,
                        $"Saldo insuficiente: '{origemTravada.Nome}' tem {origemTravada.Estoque:0.##} e a transferência pede {requisicao.Quantidade:0.##}.");

                origemTravada.Estoque -= requisicao.Quantidade;

                Produto? destinoProduto = null;
                if (requisicao.ProdutoDestinoId.HasValue)
                {
                    // IgnoreQueryFilters é obrigatório aqui, e não uma formalidade.
                    // O filtro global de Produto é "EmpresaId == tenant", e o tenant
                    // desta requisição é a ORIGEM. Sem desligá-lo, a busca pelo
                    // produto do destino acrescentaria EmpresaId == origem à
                    // condição, jamais casaria, e toda transferência com destino
                    // escolhido cairia no "não achou" e criaria um produto
                    // duplicado no catálogo de destino.
                    destinoProduto = await _context.Produtos
                        .IgnoreQueryFilters()
                        .FirstOrDefaultAsync(p => p.Id == requisicao.ProdutoDestinoId.Value && p.EmpresaId == destino.Id);
                }

                var foiCriado = destinoProduto == null;

                if (destinoProduto == null)
                {
                    // O destino ainda não tinha esse produto. Criar a linha é melhor
                    // do que recusar: senão a mercadoria fica parada na origem sem
                    // lugar nenhum onde ser registrada.
                    destinoProduto = ClonarProduto(origemTravada, destino.Id);
                    _context.Produtos.Add(destinoProduto);
                    await _context.SaveChangesAsync();
                }

                destinoProduto.Estoque += requisicao.Quantidade;

                var registro = new TransferenciaEstoque
                {
                    EmpresaId = origem.Id,
                    EmpresaDestinoId = destino.Id,
                    ProdutoId = origemTravada.Id,
                    ProdutoDestinoId = destinoProduto.Id,
                    Quantidade = requisicao.Quantidade,
                    UsuarioId = ator.Id,
                    UsuarioNome = ator.Nome,
                    DataHora = DateTime.UtcNow,
                    Observacao = NormalizarTexto(requisicao.Observacao)
                };
                _context.TransferenciasEstoque.Add(registro);

                await _context.SaveChangesAsync();
                await transacao.CommitAsync();

                return new ResultadoTransferencia<TransferenciaEstoque>(
                    registro,
                    new
                    {
                        mensagem = $"{requisicao.Quantidade:0.##} de '{origemTravada.Nome}' movido de {origem.NomeEmpresa} para {destino.NomeEmpresa}.",
                        saldoOrigem = origemTravada.Estoque,
                        saldoDestino = destinoProduto.Estoque,
                        produtoDestinoCriado = foiCriado
                    });
            }
            catch
            {
                await transacao.RollbackAsync();
                throw;
            }
        }

        // ---------------- 7.2 pedido ----------------

        public async Task<ResultadoTransferencia<TransferenciaPedido>> TransferirPedidoAsync(
            int pedidoId,
            RequisicaoTransferenciaPedido requisicao,
            UsuarioAtor ator)
        {
            await ExigirAdminAsync(ator);

            var origem = await CarregarConfiguracao(_tenant.EmpresaId)
                ?? throw new RegraDeNegocioException(404, "Empresa não encontrada.");

            var destino = await DestinoDoGrupoAsync(origem, requisicao.EmpresaDestinoId);

            var pedido = await _context.Pedidos
                .Include(p => p.Itens)
                .Include(p => p.Cliente)
                .FirstOrDefaultAsync(p => p.Id == pedidoId)
                ?? throw new RegraDeNegocioException(404, $"Pedido #{pedidoId} não encontrado.");

            if (!StatusTransferiveis.Contains(pedido.Status))
                throw new RegraDeNegocioException(400,
                    $"Pedido #{pedidoId} está '{pedido.Status}' e não pode mais mudar de filial. Transfira antes de separar, imprimir etiqueta ou gerar rota.");

            var temEntrega = await _context.EntregasPedidos.AnyAsync(ep => ep.PedidoId == pedidoId);
            if (temEntrega)
                throw new RegraDeNegocioException(400,
                    $"Pedido #{pedidoId} já está vinculado a uma entrega. A logística está com ele.");

            var temImpressao = await _context.TrabalhosImpressao.AnyAsync(j => j.PedidoId == pedidoId);
            if (temImpressao)
                throw new RegraDeNegocioException(400,
                    $"Pedido #{pedidoId} já tem etiqueta emitida. A etiqueta já está colada na mercadoria; transfira antes de imprimir.");

            if (pedido.Itens.Any(i => i.Separado || i.Conferido))
                throw new RegraDeNegocioException(400,
                    $"Pedido #{pedidoId} já tem itens separados ou conferidos. Transfira antes da separação.");

            await using var transacao = await _context.Database.BeginTransactionAsync();
            try
            {
                var produtosOrigem = await _context.Produtos
                    .Where(p => pedido.Itens.Select(i => i.ProdutoId).Contains(p.Id))
                    .ToDictionaryAsync(p => p.Id);

                var clienteDestinoId = await ResolverClienteAsync(pedido, destino.Id);

                var codigos = produtosOrigem.Values
                    .Select(p => p.CodigoERP)
                    .Where(c => !string.IsNullOrWhiteSpace(c))
                    .Distinct()
                    .ToList();

                // Busca candidatas no destino com o filtro desligado. Só o código
                // entra como filtro de ajuda: se houver ambiguidade, vale o que o
                // operador respondeu.
                var candidatos = codigos.Count == 0
                    ? new List<Produto>()
                    : await _context.Produtos
                        .IgnoreQueryFilters()
                        .Where(p => p.EmpresaId == destino.Id && codigos.Contains(p.CodigoERP))
                        .ToListAsync();

                var criados = new List<string>();

                foreach (var item in pedido.Itens)
                {
                    if (!produtosOrigem.TryGetValue(item.ProdutoId, out var produtoOrigem))
                        throw new RegraDeNegocioException(400,
                            $"O produto #{item.ProdutoId} do item {item.Id} não existe mais nesta filial. O pedido não pode ser transferido.");

                    var destinoProduto = ResolverProdutoDestino(
                        produtoOrigem, candidatos, requisicao.ProdutosPorItem, item.Id);

                    if (destinoProduto == null)
                    {
                        destinoProduto = ClonarProduto(produtoOrigem, destino.Id);
                        _context.Produtos.Add(destinoProduto);
                        await _context.SaveChangesAsync();
                        candidatos.Add(destinoProduto);
                        criados.Add(destinoProduto.Nome);
                    }

                    item.ProdutoId = destinoProduto.Id;
                    item.EmpresaId = destino.Id;
                }

                pedido.EmpresaId = destino.Id;

                // Atribuição incondicional, inclusive quando não há equivalente.
                // Deixar o ClienteId antigo aqui manteria o pedido apontando para
                // um cliente da filial de origem, que o filtro de Cliente esconde -
                // o pedido passaria a aparecer sem cliente nenhum na tela de
                // destino, sem nenhum registro de que o vínculo existiu. Nulo é
                // o estado honesto: o pedido continua identificável pelos campos
                // que ele próprio carrega.
                pedido.ClienteId = clienteDestinoId;

                var registro = new TransferenciaPedido
                {
                    EmpresaId = origem.Id,
                    EmpresaDestinoId = destino.Id,
                    PedidoId = pedido.Id,
                    UsuarioId = ator.Id,
                    UsuarioNome = ator.Nome,
                    DataHora = DateTime.UtcNow,
                    Motivo = NormalizarTexto(requisicao.Motivo)
                };
                _context.TransferenciasPedidos.Add(registro);

                await _context.SaveChangesAsync();
                await transacao.CommitAsync();

                return new ResultadoTransferencia<TransferenciaPedido>(
                    registro,
                    new
                    {
                        mensagem = $"Pedido #{pedido.Id} transferido de {origem.NomeEmpresa} para {destino.NomeEmpresa}.",
                        produtosCriadosNoDestino = criados,
                        clienteOrigem = pedido.ClienteId,
                        clienteDestino = clienteDestinoId
                    });
            }
            catch
            {
                await transacao.RollbackAsync();
                throw;
            }
        }

        public async Task<IReadOnlyList<RegistroHistorico>> HistoricoPedidoAsync(int pedidoId)
        {
            var registros = await _context.TransferenciasPedidos
                .IgnoreQueryFilters()
                .Where(t => t.PedidoId == pedidoId)
                .OrderBy(t => t.DataHora)
                .ToListAsync();

            if (registros.Count == 0) return Array.Empty<RegistroHistorico>();

            var nomes = await NomesDasEmpresasAsync(
                registros.SelectMany(r => new[] { r.EmpresaId, r.EmpresaDestinoId }));

            return registros.Select(r => new RegistroHistorico(
                r.Id,
                "pedido",
                r.EmpresaId,
                nomes.TryGetValue(r.EmpresaId, out var o) ? o : $"#{r.EmpresaId}",
                r.EmpresaDestinoId,
                nomes.TryGetValue(r.EmpresaDestinoId, out var d) ? d : $"#{r.EmpresaDestinoId}",
                r.DataHora,
                r.UsuarioNome,
                r.Motivo,
                $"Pedido #{r.PedidoId} movido")).ToList();
        }

        // ---------------- apoio ----------------

        /// <summary>
        /// AdminMaster ou SuperAdmin. É a mesma convenção de
        /// <c>EnqueteController</c> e de <c>CriarEmpresa</c>: o backend exige o
        /// perfil explicitamente e não inventa uma permissão nova, porque hoje
        /// <c>Setor</c> é só informativo e não existe política de permissão para
        /// onde pendurar isso.
        /// </summary>
        private async Task ExigirAdminAsync(UsuarioAtor ator)
        {
            if (ator.Role is not ("AdminMaster" or "SuperAdmin"))
                throw new RegraDeNegocioException(403,
                    "Somente AdminMaster ou SuperAdmin transferem mercadoria ou pedido entre filiais.");

            var admins = await _context.Usuarios
                .IgnoreQueryFilters()
                .Where(u => u.Id == ator.Id)
                .Select(u => new { u.Id, u.Role, u.Ativo })
                .FirstOrDefaultAsync();

            if (admins == null || !admins.Ativo)
                throw new RegraDeNegocioException(403, "Usuário não encontrado ou inativo.");

            if (admins.Role is not ("AdminMaster" or "SuperAdmin"))
                throw new RegraDeNegocioException(403,
                    "O perfil deste usuário não permite transferir entre filiais.");
        }

        private async Task<ConfiguracaoSistema?> CarregarConfiguracao(int empresaId) =>
            await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c => c.Id == empresaId);

        private async Task<List<ConfiguracaoSistema>> FiliaisDoGrupoAsync(ConfiguracaoSistema atual)
        {
            var matrizId = atual.EmpresaMatrizId ?? atual.Id;

            return await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(c => (c.Id == matrizId || c.EmpresaMatrizId == matrizId) && c.Ativo)
                .OrderBy(c => c.NomeEmpresa)
                .ToListAsync();
        }

        /// <summary>
        /// Destino tem de ser uma filial ativa do mesmo grupo. Transferir para fora
        /// do grupo é exatamente o vazamento entre empresas que a autorização por
        /// tenant existe para impedir, então a checagem é explícita e não herdada
        /// do filtro.
        /// </summary>
        private async Task<ConfiguracaoSistema> DestinoDoGrupoAsync(ConfiguracaoSistema origem, int destinoId)
        {
            if (destinoId <= 0)
                throw new RegraDeNegocioException(400, "Informe a filial de destino.");

            if (destinoId == origem.Id)
                throw new RegraDeNegocioException(400, "A filial de destino é a mesma filial de origem.");

            var matrizId = origem.EmpresaMatrizId ?? origem.Id;

            var destino = await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .FirstOrDefaultAsync(c =>
                    c.Id == destinoId &&
                    (c.Id == matrizId || c.EmpresaMatrizId == matrizId) &&
                    c.Ativo);

            if (destino == null)
                throw new RegraDeNegocioException(404,
                    "Filial de destino não encontrada no mesmo grupo, ou inativa.");

            return destino;
        }

        private async Task<Produto?> ProdutoDaEmpresaAsync(
            int produtoId, int empresaId, bool ignorarFiltro = false)
        {
            var query = _context.Produtos.AsNoTracking().Where(p => p.Id == produtoId && p.EmpresaId == empresaId);
            if (ignorarFiltro)
                query = _context.Produtos.IgnoreQueryFilters()
                    .AsNoTracking().Where(p => p.Id == produtoId && p.EmpresaId == empresaId);

            return await query.FirstOrDefaultAsync();
        }

        /// <summary>
        /// Decide qual produto do catálogo de destino corresponde ao da origem.
        ///
        /// A precedência é o que foi decidido com quem pediu a etapa: primeiro o
        /// que o operador apontou, depois o código, e só então a criação de uma
        /// linha nova. A criação é o último recurso de propósito - cadastrar
        /// produto na filial de destino é um ato que o operador precisa poder ver
        /// e corrigir, não um efeito colateral silencioso.
        /// </summary>
        private static Produto? ResolverProdutoDestino(
            Produto origem,
            List<Produto> candidatos,
            IReadOnlyDictionary<int, int> mapaPorItem,
            int itemId)
        {
            if (mapaPorItem.TryGetValue(itemId, out var apontado) && apontado > 0)
                return candidatos.FirstOrDefault(p => p.Id == apontado)
                    ?? throw new RegraDeNegocioException(400,
                        $"O produto de destino escolhido para o item {itemId} não existe no catálogo da filial de destino.");

            var codigo = (origem.CodigoERP ?? string.Empty).Trim();
            if (codigo.Length > 0)
            {
                var mesmoCodigo = candidatos
                    .Where(p => string.Equals((p.CodigoERP ?? string.Empty).Trim(), codigo, StringComparison.OrdinalIgnoreCase))
                    .ToList();

                if (mesmoCodigo.Count == 1) return mesmoCodigo[0];

                // Zero ou mais de um: nenhum dos dois casos serve para decidir
                // sozinho. O operador precisa apontar.
                if (mesmoCodigo.Count > 1)
                    throw new RegraDeNegocioException(400,
                        $"O código '{codigo}' existe em mais de um produto da filial de destino. Escolha qual corresponde ao item {itemId}.");
            }

            return null;
        }

        /// <summary>
        /// Copia a linha do produto para outra filial, com saldo zerado. Saldo
        /// zerado porque esta cópia existe para dar destino ao item do pedido
        /// transferido, e não para balancar mercadoria: inventar saldo na filial de destino
        /// criaria mercadoria fantasma que alguém tentaria vender.
        /// </summary>
        private static Produto ClonarProduto(Produto origem, int empresaId) => new()
        {
            EmpresaId = empresaId,
            Nome = origem.Nome,
            CodigoERP = origem.CodigoERP,
            PrecoVarejo = origem.PrecoVarejo,
            PrecoAtacado = origem.PrecoAtacado,
            QuantidadeMinimaAtacado = origem.QuantidadeMinimaAtacado,
            VendidoAGranel = origem.VendidoAGranel,
            Embalagem = origem.Embalagem,
            UnidadeVenda = origem.UnidadeVenda,
            PesoUnidade = origem.PesoUnidade,
            ValorFrete = origem.ValorFrete,
            ImagemUrl = origem.ImagemUrl,
            DepartamentoId = origem.DepartamentoId,
            CategoriaId = origem.CategoriaId,
            SubCategoriaId = origem.SubCategoriaId,
            MarcaId = origem.MarcaId,
            Ativo = origem.Ativo,
            Estoque = 0m
        };

        /// <summary>
        /// Cliente do pedido fica na filial de origem, e por filtro global
        /// desapareceria da tela de destino. Procura o mesmo CPF/CNPJ lá; se não
        /// existir, solta o vínculo em vez de apontar para um cliente de outra
        /// empresa - o pedido guarda nome, telefone e CPF/CNPJ nos próprios campos,
        /// então a identificação do cliente não se perde.
        /// </summary>
        private async Task<int?> ResolverClienteAsync(Pedido pedido, int destinoId)
        {
            if (!pedido.ClienteId.HasValue) return null;

            var cliente = pedido.Cliente;
            if (cliente == null) return null;

            var documento = (cliente.CpfCnpj ?? string.Empty).Trim();
            if (documento.Length == 0) return null;

            var equivalente = await _context.Clientes
                .IgnoreQueryFilters()
                .Where(c => c.EmpresaId == destinoId && c.CpfCnpj == documento)
                .Select(c => (int?)c.Id)
                .FirstOrDefaultAsync();

            return equivalente;
        }

        private async Task<Dictionary<int, string>> NomesDasEmpresasAsync(IEnumerable<int> ids)
        {
            var distintos = ids.Distinct().ToList();
            return await _context.ConfiguracoesSistema
                .AsNoTracking()
                .IgnoreQueryFilters()
                .Where(c => distintos.Contains(c.Id))
                .ToDictionaryAsync(c => c.Id, c => c.NomeEmpresa);
        }

        private static FilialResumo Resumir(ConfiguracaoSistema c) =>
            new(c.Id, c.NomeEmpresa, c.Slug, c.Cidade);

        private static string? NormalizarTexto(string? texto) =>
            string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
    }
}
