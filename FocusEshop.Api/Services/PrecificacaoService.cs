using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Services
{
    #region Contratos

    public sealed class ItemCotacao
    {
        public int ProdutoId { get; set; }
        public decimal Quantidade { get; set; }
    }

    public sealed class RequisicaoCotacao
    {
        public List<ItemCotacao> Itens { get; set; } = new();
        public string TipoEntrega { get; set; } = "Entrega";
        public string? TipoRota { get; set; }
        public string? Cep { get; set; }
        public string? CodigoCupom { get; set; }
        public string? CpfCnpj { get; set; }
        public int? ClienteId { get; set; }

        /// <summary>
        /// Quanto o cliente disse que vai entregar em dinheiro. Entra para que a
        /// cotação devolva o troco, e não para que a tela calcule por conta
        /// própria: a prévia do troco e o troco gravado no pedido têm de sair
        /// do mesmo cálculo, senão o cliente vê uma nota e o motorista leva
        /// outra.
        /// </summary>
        public decimal? ValorRecebido { get; set; }

        /// <summary>
        /// Forma de pagamento escolhida. Vem porque o troco só existe para
        /// dinheiro - sem isso a prévia mostraria troco num pedido pago no
        /// cartão, que é um número que não significa nada.
        /// </summary>
        public string? Pagamento { get; set; }

        /// <summary>
        /// Consome um uso do cupom. Só a criação do pedido faz isso; a prévia e a
        /// cotação apenas simulam, para não queimar um uso a cada carregamento da tela.
        /// </summary>
        public bool RegistrarUsoCupom { get; set; }
    }

    public sealed class ItemCotado
    {
        public int ProdutoId { get; set; }
        public string ProdutoNome { get; set; } = string.Empty;
        public decimal Quantidade { get; set; }

        /// <summary>Preço de tabela que se aplicaria a esta quantidade (varejo ou atacado).</summary>
        public decimal PrecoUnitarioBase { get; set; }

        /// <summary>Preço efetivamente cobrado por unidade, já com a promoção aplicada.</summary>
        public decimal PrecoUnitario { get; set; }

        public decimal DescontoItem { get; set; }
        public decimal TotalItem { get; set; }
        public decimal TaxaEmbalagem { get; set; }
        public decimal ValorFreteProduto { get; set; }
        public decimal PesoUnitario { get; set; }
        public int? PromocaoId { get; set; }
        public string? PromocaoTitulo { get; set; }
    }

    public sealed class Cotacao
    {
        public List<ItemCotado> Itens { get; set; } = new();

        /// <summary>Soma dos itens já promocionados. Não inclui embalagem nem frete.</summary>
        public decimal Subtotal { get; set; }

        public decimal TaxaEmbalagem { get; set; }

        /// <summary>Frete total: faixa por distância + acréscimo por produto. Já líquido de promoção de frete.</summary>
        public decimal ValorFrete { get; set; }

        /// <summary>Frete antes de qualquer promoção de frete, para conferência.</summary>
        public decimal ValorFreteBruto { get; set; }

        public bool FreteAplicado { get; set; }
        public string? MensagemFrete { get; set; }

        /// <summary>
        /// Verdadeiro quando a recusa veio do frete e não de outro item do pedido.
        ///
        /// A tela precisa distinguir as duas coisas: um cupom inválido se resolve
        /// tirando o cupom e seguindo, enquanto frete bloqueado significa que a
        /// compra não fecha de jeito nenhum. Inferir isso comparando o texto da
        /// mensagem seria frágil — bastaria o provedor de CEP mudar uma palavra e
        /// o botão de finalizar sumiria do carrinho.
        /// </summary>
        public bool FreteBloqueado { get; set; }

        /// <summary>UF do destino, quando a geocodificação conseguiu determiná-la.</summary>
        public string? UfDestino { get; set; }

        /// <summary>
        /// Região que definiu o frete, quando o preço veio da tabela por UF em vez da
        /// escada por distância. A tela mostra isso porque "R$ 25,00 para SP" e
        /// "R$ 25,00 até 200 km" são promessas diferentes.
        /// </summary>
        public int? RegiaoFreteId { get; set; }

        public string? RegiaoFreteNome { get; set; }
        public double DistanciaKm { get; set; }

        /// <summary>
        /// Promoção de frete que abatou <see cref="ValorFrete"/>, para a tela
        /// explicar o "R$ 0,00". Sem isso o cliente vê o frete zerado sem motivo
        /// aparente e a dúvida chega no WhatsApp.
        /// </summary>
        public int? PromocaoFreteId { get; set; }
        public string? PromocaoFreteTitulo { get; set; }

        // Nome qualificado: a propriedade abaixo se chamaria TipoRota e ocultaria o tipo.
        public string TipoRota { get; set; } = FocusEshop.Api.Services.TipoRota.Ida;

        /// <summary>
        /// Desconto do cupom. Descontos de promoção NÃO entram aqui: o de produto já
        /// está no <see cref="ItemCotado.PrecoUnitario"/> e o de frete já está no
        /// <see cref="ValorFrete"/>. Somar aqui descontaria o mesmo valor duas vezes.
        /// </summary>
        public decimal Desconto { get; set; }
        public int? CupomId { get; set; }
        public string? MensagemCupom { get; set; }

        public decimal ValorFinal { get; set; }
        public decimal PesoTotal { get; set; }

        /// <summary>
        /// Troco para o valor informado em dinheiro, ou nulo quando não há valor
        /// informado ou quando ele é inválido. Vem sempre do
        /// <see cref="PagamentoTroco"/>, nunca de conta feita na tela.
        /// </summary>
        public decimal? Troco { get; set; }

        /// <summary>
        /// Motivo de o troco não ter sido calculado. Fica separado de
        /// <see cref="Erros"/> de propósito: um valor digitado pela metade não
        /// invalida a cotação, e se entrasse em <c>Erros</c> o carrinho
        /// inteiro apareceria como inválido no meio da digitação. A criação do
        /// pedido recusa sim, com 400.
        /// </summary>
        public string? TrocoErro { get; set; }

        /// <summary>Recalculos o valor final. Chamado depois de qualquer ajuste manual.</summary>
        public void Recalcular() => ValorFinal = Subtotal + TaxaEmbalagem + ValorFrete - Desconto;

        public List<string> Erros { get; set; } = new();
        public List<string> Avisos { get; set; } = new();
        public bool Ok => Erros.Count == 0;
    }

    public interface IPrecificacaoService
    {
        /// <summary>
        /// Calcula preço, promoção, embalagem, frete e cupom a partir do banco.
        /// É a única fonte de verdade de valores do pedido: nenhum valor enviado
        /// pelo cliente é considerado.
        /// </summary>
        Task<Cotacao> CotarAsync(RequisicaoCotacao requisicao, CancellationToken ct = default);

        /// <summary>Preço de tabela (varejo ou atacado) para a quantidade informada.</summary>
        decimal PrecoBase(Produto produto, decimal quantidade);
    }

    #endregion

    /// <summary>
    /// Motor de precificação do pedido. Reproduz, no servidor, as mesmas regras que a
    /// vitrine aplicava no navegador — e passa a ser a autoridade: o preço enviado pelo
    /// cliente é ignorado na criação do pedido.
    /// </summary>
    public class PrecificacaoService : IPrecificacaoService
    {
        /// <summary>Taxa fixa de embalagem (1 kg) cobrada quando a quantidade é exatamente 1.</summary>
        public const decimal TaxaEmbalagemUnitaria = 2m;

        private readonly AppDbContext _context;
        private readonly IFreteService _frete;

        public PrecificacaoService(AppDbContext context, IFreteService frete)
        {
            _context = context;
            _frete = frete;
        }

        public decimal PrecoBase(Produto produto, decimal quantidade)
            => produto.PrecoAtacado > 0 && quantidade >= produto.QuantidadeMinimaAtacado
                ? produto.PrecoAtacado
                : produto.PrecoVarejo;

        public async Task<Cotacao> CotarAsync(RequisicaoCotacao requisicao, CancellationToken ct = default)
        {
            var cotacao = new Cotacao { TipoRota = TipoRota.Normalizar(requisicao.TipoRota) };

            // Junta linhas repetidas do mesmo produto antes de validar estoque, para que
            // o cliente não escape da checagem dividindo a quantidade em vários itens.
            var consolidado = ConsolidarItens(requisicao.Itens, cotacao);
            if (!cotacao.Ok) return cotacao;

            if (consolidado.Count == 0)
            {
                cotacao.Erros.Add("Adicione ao menos um produto ao pedido.");
                return cotacao;
            }

            var ids = consolidado.Keys.ToList();
            var produtos = await _context.Produtos
                .Where(p => ids.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id, ct);

            var faltando = ids.Where(id => !produtos.ContainsKey(id)).ToList();
            if (faltando.Count > 0)
            {
                cotacao.Erros.Add($"Produto não encontrado: {string.Join(", ", faltando.Select(id => $"#{id}"))}.");
                return cotacao;
            }

            var inativos = ids.Where(id => !produtos[id].Ativo).ToList();
            if (inativos.Count > 0)
            {
                cotacao.Erros.Add($"Produto indisponível: {string.Join(", ", inativos.Select(id => produtos[id].Nome))}.");
                return cotacao;
            }

            var promocoes = await CarregarPromocoesAtivas(ct);

            // ---- 1. Preço dos itens ----
            foreach (var (produtoId, quantidade) in consolidado)
            {
                var produto = produtos[produtoId];
                var precoBase = PrecoBase(produto, quantidade);
                var (precoFinal, promocao) = MelhorPromocaoProduto(promocoes, produtoId, precoBase);

                var totalItem = precoFinal * quantidade;

                cotacao.Itens.Add(new ItemCotado
                {
                    ProdutoId = produtoId,
                    ProdutoNome = produto.Nome,
                    Quantidade = quantidade,
                    PrecoUnitarioBase = precoBase,
                    PrecoUnitario = precoFinal,
                    DescontoItem = (precoBase - precoFinal) * quantidade,
                    TotalItem = totalItem,
                    TaxaEmbalagem = TemTaxaEmbalagem(produto, quantidade) ? TaxaEmbalagemUnitaria : 0m,
                    ValorFreteProduto = produto.ValorFrete * quantidade,
                    PesoUnitario = produto.PesoUnidade,
                    PromocaoId = promocao?.Id,
                    PromocaoTitulo = promocao?.Titulo
                });

                cotacao.Subtotal += totalItem;
                cotacao.TaxaEmbalagem += TemTaxaEmbalagem(produto, quantidade) ? TaxaEmbalagemUnitaria : 0m;
                cotacao.PesoTotal += produto.PesoUnidade * quantidade;
            }

            // ---- 2. Frete ----
            await CalcularFrete(cotacao, requisicao, consolidado, produtos);

            // Frete indisponível reprova a cotação, e cotação reprovada não
            // origina pedido. A saída tem de ser aqui: seguir adiante consumiria
            // o uso do cupom (é o que "RegistrarUsoCupom" significa) para um
            // pedido que nunca vai existir — o cliente perderia um cupom de uso
            // único por um motivo que não é dele.
            if (cotacao.FreteBloqueado)
            {
                cotacao.Recalcular();
                return cotacao;
            }

            // ---- 3. Promoção de frete ----
            var descontoFrete = AplicarPromocoesFrete(promocoes, cotacao);
            if (descontoFrete > 0)
            {
                // O desconto fica embutido no próprio ValorFrete e NÃO vai para
                // Desconto. Somar nos dois descontaria o mesmo valor duas vezes em
                // Recalcular() (Subtotal + Taxa + ValorFrete − Desconto), e uma
                // promoção de frete grátis tiraria R$ 10 a mais do total.
                // ValorFreteBruto preserva o valor original para conferência.
                cotacao.ValorFrete = Math.Max(0, cotacao.ValorFrete - descontoFrete);
            }

            // ---- 4. Cupom ----
            if (!string.IsNullOrWhiteSpace(requisicao.CodigoCupom))
                await AplicarCupom(cotacao, requisicao, consolidado, produtos);

            cotacao.Recalcular();

            if (cotacao.ValorFinal < 0)
            {
                cotacao.Desconto = cotacao.Subtotal + cotacao.TaxaEmbalagem + cotacao.ValorFrete;
                cotacao.Recalcular();
            }

            // Depois do fechamento, porque o troco é a diferença para o total e o
            // total só está fechado aqui. Falha de troco não entra em Erros: a
            // cotação continua valendo e a tela mostra o motivo no campo, senão
            // digitar "5" num total de 26,99 derrubaria o carrinho inteiro.
            var troco = PagamentoTroco.Calcular(requisicao.ValorRecebido, requisicao.Pagamento, cotacao.ValorFinal);
            cotacao.Troco = troco.Valido && troco.ValorRecebido.HasValue ? troco.Troco : null;
            cotacao.TrocoErro = troco.Erro;

            return cotacao;
        }

        #region Itens e embalagem

        private static Dictionary<int, decimal> ConsolidarItens(List<ItemCotacao> itens, Cotacao cotacao)
        {
            var mapa = new Dictionary<int, decimal>();

            foreach (var item in itens)
            {
                if (item.ProdutoId <= 0) continue;

                if (item.Quantidade <= 0)
                {
                    cotacao.Erros.Add($"Quantidade inválida para o produto #{item.ProdutoId}.");
                    continue;
                }

                mapa[item.ProdutoId] = mapa.TryGetValue(item.ProdutoId, out var atual)
                    ? atual + item.Quantidade
                    : item.Quantidade;
            }

            return mapa;
        }

        /// <summary>
        /// Embalagem de 1 kg: só quando o produto é vendido por quilo e a
        /// quantidade é exatamente 1. Espelha a regra da vitrine.
        /// </summary>
        private static bool TemTaxaEmbalagem(Produto produto, decimal quantidade)
            => string.Equals(produto.UnidadeVenda, "KG", StringComparison.OrdinalIgnoreCase)
               && quantidade == 1m;

        #endregion

        #region Frete

        private async Task CalcularFrete(
            Cotacao cotacao,
            RequisicaoCotacao requisicao,
            Dictionary<int, decimal> consolidado,
            IReadOnlyDictionary<int, Produto> produtos)
        {
            if (!string.Equals(requisicao.TipoEntrega, "Entrega", StringComparison.OrdinalIgnoreCase))
            {
                cotacao.FreteAplicado = false;
                cotacao.MensagemFrete = "Retirada no local: sem frete.";
                return;
            }

            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            if (config == null || !config.FreteAtivo)
            {
                cotacao.FreteAplicado = false;
                cotacao.MensagemFrete = "Entrega sem taxa de frete.";
                return;
            }

            // Resolve a origem uma vez e guarda, evitando uma chamada ao BrasilAPI por pedido.
            if (!config.Latitude.HasValue || !config.Longitude.HasValue)
            {
                var coords = await _frete.BuscarCoordenadas(_frete.LimparCep(config.Cep));
                if (coords is not null)
                {
                    config.Latitude = coords.Value.Lat;
                    config.Longitude = coords.Value.Lng;
                    await _context.SaveChangesAsync();
                }
            }

            var faixas = await _context.FaixasFrete.OrderBy(f => f.AteKm).ToListAsync();
            var regioes = await _context.RegioesFrete.OrderBy(r => r.Ordem).ToListAsync();

            var resultado = await _frete.CalcularAsync(
                config.FreteAtivo,
                config.Cep,
                config.Latitude,
                config.Longitude,
                requisicao.Cep,
                faixas,
                cotacao.TipoRota,
                regioes);

            cotacao.DistanciaKm = resultado.DistanciaKm;
            cotacao.FreteAplicado = resultado.Disponivel;
            cotacao.MensagemFrete = resultado.Mensagem;
            cotacao.UfDestino = resultado.Uf;
            cotacao.RegiaoFreteId = resultado.Regiao?.Id;
            cotacao.RegiaoFreteNome = resultado.Regiao is null
                ? null
                : resultado.Regiao.Uf.ToUpperInvariant();

            if (!resultado.Disponivel)
            {
                // Frete não calculado é um valor desconhecido, e valor desconhecido
                // nunca pode virar R$ 0,00: o pedido sairia com entrega grátis sem
                // ninguém ter visto o número. Não há canal que feche a venda
                // assim — a vitrine, o balcão e o catálogo param juntos, e o motivo
                // vai para o cliente ler (é distância/área sem cobertura, ou o
                // serviço de CEP fora do ar; em ambos os casos a região por UF
                // configurada é o que mantém a venda aberta).
                cotacao.FreteBloqueado = true;
                cotacao.Erros.Add(resultado.Mensagem);
                return;
            }

            var acrescimoProdutos = consolidado.Sum(par => produtos[par.Key].ValorFrete * par.Value);
            cotacao.ValorFreteBruto = resultado.ValorFrete + acrescimoProdutos;
            cotacao.ValorFrete = cotacao.ValorFreteBruto;
        }

        #endregion

        #region Promoções

        private async Task<List<Promocao>> CarregarPromocoesAtivas(CancellationToken ct)
        {
            var agora = DateTime.UtcNow;

            return await _context.Promocoes
                .Include(p => p.Produtos)
                .Include(p => p.Regras)
                .Where(p => p.Ativa
                    && (p.DataInicio == null || p.DataInicio <= agora)
                    && (p.DataFim == null || p.DataFim >= agora))
                .OrderBy(p => p.Id)
                .ToListAsync(ct);
        }

        /// <summary>
        /// Escolhe a promoção que deixa o produto mais barato. Empate vai para a
        /// promoção de menor Id, para o resultado ser estável entre requisições.
        /// </summary>
        private static (decimal Preco, Promocao? Promocao) MelhorPromocaoProduto(
            List<Promocao> promocoes, int produtoId, decimal precoBase)
        {
            decimal? melhor = null;
            Promocao? escolhida = null;

            foreach (var promo in promocoes)
            {
                if (!string.Equals(promo.Aplicacao, "produto", StringComparison.OrdinalIgnoreCase))
                    continue;

                // Uma promoção sem produtos vale para o pedido inteiro; com produtos,
                // vale só para os listados — como já funcionava na vitrine.
                if (promo.Produtos.Any() && promo.Produtos.All(pp => pp.ProdutoId != produtoId))
                    continue;

                if (!CumpreValorMinimo(promo, precoBase))
                    continue;

                var preco = precoBase;

                // Preço fixo por produto tem precedência sobre as regras gerais,
                // preservando o que o time de vendas já cadastrou no formulário.
                var precoFixo = promo.Produtos.FirstOrDefault(pp => pp.ProdutoId == produtoId)?.PrecoPromocional;
                if (precoFixo.HasValue)
                {
                    preco = precoFixo.Value;
                }
                else
                {
                    preco = AplicarRegrasProduto(preco, precoBase, RegrasDe(promo));
                }

                preco = Math.Max(0, preco);

                if (melhor is null || preco < melhor.Value)
                {
                    melhor = preco;
                    escolhida = promo;
                }
            }

            // Promoção nunca encarece o produto: o teto é o preço de tabela.
            if (melhor is null) return (precoBase, null);
            return (Math.Min(melhor.Value, precoBase), escolhida);
        }

        /// <summary>
        /// Regras da promoção. Quando a lista está vazia (promoção criada antes das
        /// regras existirem e ainda não regravada), cai nos campos legados
        /// Tipo/Valor, que são equivalentes a uma regra "subtrai".
        /// </summary>
        private static List<PromocaoRegra> RegrasDe(Promocao promo)
        {
            if (promo.Regras.Count > 0)
                return promo.Regras.OrderBy(r => r.Ordem).ToList();

            return new List<PromocaoRegra>
            {
                new() { Tipo = string.IsNullOrWhiteSpace(promo.Tipo) ? "percentual" : promo.Tipo, Operador = "subtrai", Valor = promo.Valor }
            };
        }

        private static bool CumpreValorMinimo(Promocao promo, decimal valorPedido)
        {
            var minimo = RegrasDe(promo)
                .Where(r => r.Tipo == "valor_minimo")
                .Select(r => (decimal?)r.Valor)
                .FirstOrDefault(v => v.HasValue);

            return minimo is null || valorPedido >= minimo.Value;
        }

        private static decimal AplicarRegrasProduto(decimal preco, decimal precoBase, List<PromocaoRegra> regras)
        {
            foreach (var regra in regras)
            {
                var sobreposicao = string.Equals(regra.Operador, "sobreposicao", StringComparison.OrdinalIgnoreCase);

                switch (regra.Tipo)
                {
                    case "percentual":
                        var pct = Math.Clamp(regra.Valor, 0m, 100m) / 100m;
                        preco = sobreposicao ? precoBase * (1 - pct) : preco * (1 - pct);
                        break;
                    case "valor":
                        preco = sobreposicao ? regra.Valor : preco - regra.Valor;
                        break;
                    case "frete_gratis":
                    case "valor_minimo":
                        // Não afetam o preço do item: uma condicional e a outra acts
                        // sobre o frete. Mantidas aqui para que a regra seja lida
                        // uma única vez e não precise ser filtrada antes.
                        break;
                }

                if (preco < 0) preco = 0;
            }

            return preco;
        }

        private static decimal AplicarPromocoesFrete(List<Promocao> promocoes, Cotacao cotacao)
        {
            if (!cotacao.FreteAplicado || cotacao.ValorFreteBruto <= 0)
                return 0;

            decimal desconto = 0;

            foreach (var promo in promocoes)
            {
                if (!string.Equals(promo.Aplicacao, "frete", StringComparison.OrdinalIgnoreCase))
                    continue;

                var frete = cotacao.ValorFreteBruto;
                var d = 0m;

                // Verifica limite de distância para frete grátis (apenas uma vez por promoção)
                var distanciaLimite = RegrasDe(promo)
                    .FirstOrDefault(r => r.Tipo == "distancia_maxima");
                var distanciaAplicavel = (distanciaLimite == null) || ((decimal)cotacao.DistanciaKm <= distanciaLimite.Valor);

                foreach (var regra in RegrasDe(promo))
                {
                    var sobreposicao = string.Equals(regra.Operador, "sobreposicao", StringComparison.OrdinalIgnoreCase);

                    switch (regra.Tipo)
                    {
                        case "frete_gratis":
                            // Aplica frete grátis apenas se a distância estiver dentro do limite
                            if (distanciaAplicavel)
                                d = frete;
                            else
                                d = 0;
                            break;
                        case "percentual":
                            var pct = Math.Clamp(regra.Valor, 0m, 100m) / 100m;
                            d = sobreposicao ? frete * (1 - pct) : frete * pct;
                            break;
                        case "valor":
                            d = sobreposicao ? Math.Max(0, frete - regra.Valor) : Math.Min(regra.Valor, frete);
                            break;
                    }

                    if (d > frete) d = frete;
                }

                // Melhor preço vence; empate vai para a de menor Id, para o
                // resultado ser estável entre duas cotações do mesmo pedido.
                if (d > desconto)
                {
                    desconto = d;
                    cotacao.PromocaoFreteId = promo.Id;
                    cotacao.PromocaoFreteTitulo = promo.Titulo;
                }
            }

            return desconto;
        }

        #endregion

        #region Cupom

        private async Task AplicarCupom(
            Cotacao cotacao,
            RequisicaoCotacao requisicao,
            Dictionary<int, decimal> consolidado,
            IReadOnlyDictionary<int, Produto> produtos)
        {
            var codigo = requisicao.CodigoCupom!.Trim().ToUpper();

            var cupom = await _context.Cupons
                .Include(c => c.Produtos)
                .Include(c => c.Clientes)
                .FirstOrDefaultAsync(c => c.Codigo == codigo);

            if (cupom == null)
            {
                cotacao.Erros.Add("Cupom não encontrado.");
                return;
            }

            if (!await ValidarCupomAsync(cupom, requisicao, cotacao, consolidado)) return;

            // Cupom de frete grátis abate a linha do frete. Não entra em "Desconto":
            // a redução já está no ValorFrete, e somar nos dois descontaria o mesmo
            // valor duas vezes em Recalcular(). Evita também mostrar ao cliente
            // "frete R$ 20 / desconto −R$ 20", que é o oposto de frete grátis.
            if (cupom.Tipo == "frete_gratis")
            {
                // Respeita o teto de desconto antes de zerar, senão um cupom de frete
                // grátis com teto viraria desconto no preço dos produtos.
                var abatimento = cupom.ValorMaximoDesconto.HasValue
                    ? Math.Min(cotacao.ValorFrete, cupom.ValorMaximoDesconto.Value)
                    : cotacao.ValorFrete;

                if (abatimento <= 0)
                {
                    cotacao.Erros.Add("Este cupom não gera desconto para o pedido atual.");
                    return;
                }

                cotacao.ValorFrete -= abatimento;

                if (requisicao.RegistrarUsoCupom)
                    cupom.UsosRealizados++;

                cotacao.CupomId = cupom.Id;
                cotacao.MensagemCupom = cotacao.ValorFrete > 0
                    ? $"Cupom {cupom.Codigo} aplicado: -{abatimento.ToString("F2", System.Globalization.CultureInfo.InvariantCulture)} no frete."
                    : $"Cupom {cupom.Codigo} aplicado: frete grátis.";
                return;
            }

            var desconto = CalcularDescontoCupom(cupom, cotacao);

            if (desconto <= 0)
            {
                cotacao.Erros.Add("Este cupom não gera desconto para o pedido atual.");
                return;
            }

            if (cupom.ValorMaximoDesconto.HasValue && desconto > cupom.ValorMaximoDesconto.Value)
                desconto = cupom.ValorMaximoDesconto.Value;

            // O desconto nunca pode passar do total do pedido.
            var total = cotacao.Subtotal + cotacao.TaxaEmbalagem + cotacao.ValorFrete;
            desconto = Math.Min(desconto, total);
            if (desconto < 0) desconto = 0;

            if (requisicao.RegistrarUsoCupom)
                cupom.UsosRealizados++;

            cotacao.CupomId = cupom.Id;
            cotacao.Desconto += desconto;
            cotacao.MensagemCupom = $"Cupom {cupom.Codigo} aplicado: -{desconto.ToString("F2", System.Globalization.CultureInfo.InvariantCulture)}.";
        }

        private async Task<bool> ValidarCupomAsync(
            Cupom cupom,
            RequisicaoCotacao requisicao,
            Cotacao cotacao,
            Dictionary<int, decimal> consolidado)
        {
            if (!cupom.Ativo)
            {
                cotacao.Erros.Add("Este cupom está inativo.");
                return false;
            }

            var agora = DateTime.UtcNow;
            if (cupom.DataInicio.HasValue && agora < cupom.DataInicio.Value)
            {
                cotacao.Erros.Add("Este cupom ainda não está ativo.");
                return false;
            }
            if (cupom.DataFim.HasValue && agora > cupom.DataFim.Value)
            {
                cotacao.Erros.Add("Este cupom expirou.");
                return false;
            }
            if (cupom.UsosMaximos.HasValue && cupom.UsosRealizados >= cupom.UsosMaximos.Value)
            {
                cotacao.Erros.Add("Este cupom atingiu o limite de uso.");
                return false;
            }

            var valorPedido = cotacao.Subtotal + cotacao.TaxaEmbalagem;
            if (cupom.ValorMinimoPedido.HasValue && valorPedido < cupom.ValorMinimoPedido.Value)
            {
                cotacao.Erros.Add($"Valor mínimo do pedido: R$ {cupom.ValorMinimoPedido.Value:F2}.");
                return false;
            }

            // Restrição por cliente. Antes a lista era carregada e nunca consultada,
            // então um cupom restrito valia para qualquer comprador.
            if (cupom.Clientes.Count > 0)
            {
                var clienteId = await ResolverClienteId(requisicao);
                if (clienteId is null)
                {
                    // Duas situações bem diferentes com a mesma resposta hoje: quem
                    // não informou CPF/CNPJ e quem informou um que não existe na base.
                    // A segunda é quase sempre alguém já cadastrado em outra loja, e
                    // mandar "entre com seu CPF" só faria o cliente tentar de novo.
                    cotacao.Erros.Add(string.IsNullOrWhiteSpace(requisicao.CpfCnpj) && !requisicao.ClienteId.HasValue
                        ? "Este cupom é restrito a clientes cadastrados. Entre com seu CPF/CNPJ para usá-lo."
                        : "Este cupom não está disponível para o seu CPF/CNPJ.");
                    return false;
                }

                if (!cupom.Clientes.Any(c => c.ClienteId == clienteId.Value))
                {
                    cotacao.Erros.Add("Este cupom não está disponível para o seu CPF/CNPJ.");
                    return false;
                }
            }

            if (cupom.AplicavelEm == "produtos" && cupom.Produtos.Any())
            {
                var permitidos = cupom.Produtos.Select(cp => cp.ProdutoId).ToHashSet();
                if (!consolidado.Keys.Any(permitidos.Contains))
                {
                    cotacao.Erros.Add("Nenhum produto do pedido é elegível para este cupom.");
                    return false;
                }
            }

            return true;
        }

        private async Task<int?> ResolverClienteId(RequisicaoCotacao requisicao)
        {
            if (requisicao.ClienteId.HasValue)
            {
                var existe = await _context.Clientes.AnyAsync(c => c.Id == requisicao.ClienteId.Value);
                return existe ? requisicao.ClienteId : null;
            }

            if (string.IsNullOrWhiteSpace(requisicao.CpfCnpj)) return null;

            var limpo = new string(requisicao.CpfCnpj.Where(char.IsDigit).ToArray());
            if (limpo.Length is not (11 or 14)) return null;

            var cliente = await _context.Clientes
                .Where(c => c.CpfCnpj != null)
                .FirstOrDefaultAsync(c =>
                    c.CpfCnpj!.Replace(".", "").Replace("/", "").Replace("-", "").Trim() == limpo);

            return cliente?.Id;
        }

        /// <summary>
        /// Percentual incide sobre o subtotal apenas dos itens elegíveis. "Valor"
        /// continua valendo por produto elegível distinto, como já era.
        ///
        /// O tipo <c>frete_gratis</c> é tratado antes, em <see cref="AplicarCupom"/>.
        /// </summary>
        private static decimal CalcularDescontoCupom(Cupom cupom, Cotacao cotacao)
        {
            var elegiveis = cotacao.Itens
                .Where(i => cupom.AplicavelEm != "produtos"
                            || !cupom.Produtos.Any()
                            || cupom.Produtos.Any(pp => pp.ProdutoId == i.ProdutoId))
                .ToList();

            if (elegiveis.Count == 0) return 0;

            if (cupom.Tipo == "percentual")
            {
                var baseElegivel = elegiveis.Sum(i => i.TotalItem);
                return baseElegivel * Math.Clamp(cupom.Valor, 0m, 100m) / 100m;
            }

            var distintos = elegiveis.Select(i => i.ProdutoId).Distinct().Count();
            return cupom.Valor * distintos;
        }

        #endregion
    }
}
