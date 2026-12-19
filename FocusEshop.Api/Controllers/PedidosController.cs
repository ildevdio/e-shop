using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Pagamentos;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace FocusEshop.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class PedidosController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly EmailService _emailService;
        private readonly IPrecificacaoService _precificacao;
        private readonly IFreteService _frete;

        public PedidosController(
            AppDbContext context,
            EmailService emailService,
            IPrecificacaoService precificacao,
            IFreteService frete)
        {
            _context = context;
            _emailService = emailService;
            _precificacao = precificacao;
            _frete = frete;
        }

        [HttpGet]
        public async Task<IActionResult> GetPedidos()
        {
            // Sem ThenInclude(Produto) pelo motivo de PreencherProdutos: item sem
            // produto cadastrado sumiria da lista, e é esta lista que a tela de
            // separação usa para mostrar o que separar.
            var pedidos = await _context.Pedidos
                .AsNoTracking()
                .Include(p => p.Cliente)
                    .ThenInclude(c => c!.Vendedor)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.SeparadoPorUsuario)
                .OrderByDescending(p => p.DataCriacao)
                .ToListAsync();

            await PreencherProdutos(pedidos);

            return Ok(pedidos);
        }

        [HttpGet("buscar")]
        public async Task<IActionResult> BuscarPedidos(
            [FromQuery] string? busca,
            [FromQuery] string? status,
            [FromQuery] string? tipoEntrega,
            [FromQuery] string? dataInicio,
            [FromQuery] string? dataFim,
            [FromQuery] int pagina = 1,
            [FromQuery] int tamanhoPagina = 50)
        {
            var query = _context.Pedidos.AsQueryable();

            if (!string.IsNullOrWhiteSpace(busca))
            {
                var termo = busca.ToLower();
                query = query.Where(p =>
                    p.Id.ToString().Contains(termo) ||
                    (p.Cliente != null && p.Cliente.RazaoSocialNome.ToLower().Contains(termo)) ||
                    (p.SolicitanteNome != null && p.SolicitanteNome.ToLower().Contains(termo)) ||
                    (p.CpfCnpj != null && p.CpfCnpj.Contains(termo)) ||
                    (p.Logradouro != null && p.Logradouro.ToLower().Contains(termo)) ||
                    (p.Bairro != null && p.Bairro.ToLower().Contains(termo)) ||
                    (p.Cidade != null && p.Cidade.ToLower().Contains(termo)));
            }

            if (!string.IsNullOrWhiteSpace(status))
            {
                var statuses = status.Split(',', StringSplitOptions.TrimEntries);
                query = query.Where(p => statuses.Contains(p.Status));
            }

            if (!string.IsNullOrWhiteSpace(tipoEntrega) && tipoEntrega != "Todos")
            {
                query = query.Where(p => p.TipoEntrega == tipoEntrega);
            }

            if (DateTime.TryParse(dataInicio, out var di))
            {
                query = query.Where(p => p.DataCriacao >= di);
            }

            if (DateTime.TryParse(dataFim, out var df))
            {
                df = df.AddDays(1).AddTicks(-1);
                query = query.Where(p => p.DataCriacao <= df);
            }

            var total = await query.CountAsync();

            var pedidos = await query
                .Include(p => p.Cliente)
                    .ThenInclude(c => c!.Vendedor)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.Produto)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.SeparadoPorUsuario)
                .OrderByDescending(p => p.DataCriacao)
                .Skip((pagina - 1) * tamanhoPagina)
                .Take(tamanhoPagina)
                .ToListAsync();

            return Ok(new { total, pagina, tamanhoPagina, dados = pedidos });
        }

        [HttpGet("em-conferencia")]
        public async Task<IActionResult> GetPedidosEmConferencia()
        {
            var config = await ObterConfiguracao();

            // Pendente entra na consulta e é filtrado depois pelo valor efetivo
            // de cada pedido: com a etiqueta "sem separação" no pedido, ele já
            // pode ir para conferência mesmo que a empresa exija separação.
            var statuses = new[] { "EmConferencia", "ProntoRetirada", "Pendente" };

            var pedidos = await _context.Pedidos
                .AsNoTracking()
                .Where(p => statuses.Contains(p.Status))
                .Include(p => p.Cliente)
                .Include(p => p.ConferidoPorUsuario)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.SeparadoPorUsuario)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.ConferidoPorUsuario)
                .OrderByDescending(p => p.DataCriacao)
                .ToListAsync();

            pedidos = pedidos
                .Where(p => p.Status != "Pendente" || !SeparacaoDoPedido(p, config))
                .ToList();

            await PreencherProdutos(pedidos);

            return Ok(pedidos);
        }

        private async Task<ConfiguracaoSistema?> ObterConfiguracao()
        {
            return await _context.ConfiguracoesSistema.AsNoTracking().FirstOrDefaultAsync();
        }

        /// <summary>
        /// Separação efetiva de um pedido: a etiqueta do pedido vence a
        /// configuração da empresa; sem etiqueta, vale a empresa.
        /// </summary>
        private static bool SeparacaoDoPedido(Pedido pedido, ConfiguracaoSistema? config)
            => pedido.SeparacaoAtiva ?? config?.SeparacaoAtiva ?? true;

        /// <summary>Conferência efetiva do pedido, com a mesma precedência.</summary>
        private static bool ConferenciaDoPedido(Pedido pedido, ConfiguracaoSistema? config)
            => pedido.ConferenciaAtiva ?? config?.ConferenciaAtiva ?? true;

        [HttpGet("por-cpf")]
        [AllowAnonymous]
        public async Task<IActionResult> GetPedidosPorCpf([FromQuery] string cpfCnpj)
        {
            if (string.IsNullOrWhiteSpace(cpfCnpj))
                return BadRequest(new { message = "CPF/CNPJ é obrigatório." });

            var limpo = new string(cpfCnpj.Where(char.IsDigit).ToArray());
            if (limpo.Length == 0)
                return BadRequest(new { message = "CPF/CNPJ inválido." });

            var pedidos = await _context.Pedidos
                .Where(p => (p.CpfCnpj != null && p.CpfCnpj.Replace(".", "").Replace("/", "").Replace("-", "").Trim() == limpo) ||
                            (p.Cliente != null && p.Cliente.CpfCnpj.Replace(".", "").Replace("/", "").Replace("-", "").Trim() == limpo))
                .Include(p => p.Cliente)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.Produto)
                .OrderByDescending(p => p.DataCriacao)
                .ToListAsync();

            return Ok(pedidos);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetPedido(int id)
        {
            var pedido = await _context.Pedidos
                .AsNoTracking()
                .Include(p => p.Cliente)
                .Include(p => p.Itens)
                    .ThenInclude(i => i.SeparadoPorUsuario)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (pedido == null) return NotFound();

            await PreencherProdutos(new[] { pedido });

            return Ok(pedido);
        }

        private async Task Notificar(string titulo, string mensagem, string tipo, string? setorAlvo = null, int? usuarioDestinoId = null, string? link = null)
        {
            _context.Notificacoes.Add(new Notificacao
            {
                Titulo = titulo,
                Mensagem = mensagem,
                Tipo = tipo,
                SetorAlvo = setorAlvo,
                UsuarioDestinoId = usuarioDestinoId,
                Link = link,
                CriadaEm = DateTime.UtcNow
            });
            await _context.SaveChangesAsync();
        }

        /// <summary>
        /// Totais oficiais do carrinho e do fechamento, calculados no servidor.
        ///
        /// É anônimo de propósito: a vitrine chama isto antes de o cliente ter
        /// conta. O que a vitrine envia é apenas produto, quantidade e contexto de
        /// entrega — nenhum preço. Por isso a resposta é a única verdade sobre o
        /// que será cobrado, e a tela não soma por conta própria.
        ///
        /// Não consome uso de cupom nem mexe em estoque: é simulação.
        /// </summary>
        [HttpPost("cotacao")]
        [AllowAnonymous]
        public async Task<IActionResult> Cotacao([FromBody] CotacaoDto dto)
        {
            var cotacao = await _precificacao.CotarAsync(new RequisicaoCotacao
            {
                Itens = dto.Itens
                    .Select(i => new ItemCotacao { ProdutoId = i.ProdutoId, Quantidade = i.Quantidade })
                    .ToList(),
                TipoEntrega = dto.TipoEntrega ?? "Entrega",
                TipoRota = dto.TipoRota,
                Cep = dto.Cep,
                CodigoCupom = dto.CodigoCupom,
                CpfCnpj = dto.CpfCnpj,
                ClienteId = dto.ClienteId,
                ValorRecebido = dto.ValorRecebido,
                Pagamento = dto.Pagamento
            });

            if (!cotacao.Ok)
                return RespostaDeCotacaoInvalida(cotacao);

            return Ok(cotacao);
        }

        /// <summary>
        /// Resposta de recusa da cotação, com o motivo do bloqueio de frete
        /// separado dos demais erros.
        ///
        /// A tela precisa do sinal estruturado porque um cupom inválido se
        /// resolve tirando o cupom, enquanto frete bloqueado não tem como ser
        /// contornado pelo cliente — o botão de finalizar precisa ficar
        /// desabilitado num caso e continuar ativo no outro.
        /// </summary>
        private ObjectResult RespostaDeCotacaoInvalida(Cotacao cotacao)
            => BadRequest(new
            {
                message = string.Join(" ", cotacao.Erros),
                erros = cotacao.Erros,
                freteBloqueado = cotacao.FreteBloqueado,
                mensagemFrete = cotacao.MensagemFrete
            });

        [HttpPost]
        public async Task<IActionResult> CreatePedido([FromBody] CriarPedidoDto dto)
        {
            var cliente = await _context.Clientes.FindAsync(dto.ClienteId);
            if (cliente == null) return BadRequest(new { message = "Cliente não encontrado." });

            var erroEstoque = await ValidarEstoque(dto.Itens);
            if (erroEstoque != null) return BadRequest(new { message = erroEstoque });

            // Mesmo no atendimento interno os preços vêm do cadastro. O vendedor pode
            // ajustar desconto e frete depois em AtualizarPedido, que é um caminho
            // autenticado e auditado — o que não pode é o preço nascer do formulário.
            var cotacao = await _precificacao.CotarAsync(new RequisicaoCotacao
            {
                Itens = dto.Itens
                    .Select(i => new ItemCotacao { ProdutoId = i.ProdutoId, Quantidade = i.Quantidade })
                    .ToList(),
                TipoEntrega = dto.TipoEntrega,
                TipoRota = dto.TipoRota,
                Cep = cliente.Cep,
                ClienteId = dto.ClienteId
            });

            if (!cotacao.Ok)
                return RespostaDeCotacaoInvalida(cotacao);

            // No atendimento não há CEP digitado pelo cliente: o frete é fechado pelo
            // vendedor, então o valor informado é respeitado, e o calculado fica
            // registrado para conferência.
            var acrescimo = dto.Acrescimo > 0 ? dto.Acrescimo : cotacao.ValorFrete;

            var statusInicial = cliente.BloqueadoFinanceiro ? "BloqueadoFinanceiro" : "Pendente";

            await using var transacao = await _context.Database.BeginTransactionAsync();
            try
            {
                var erroBaixa = await BaixarEstoque(cotacao.Itens);
                if (erroBaixa != null)
                {
                    await transacao.RollbackAsync();
                    return BadRequest(new { message = erroBaixa });
                }

                var (pedido, erroTroco) = await CriarPedido(
                    dto.ClienteId,
                    null,
                    null,
                    cotacao.Subtotal + cotacao.TaxaEmbalagem,
                    cotacao.Itens.Select(i => new CriarItemPedidoDto
                    {
                        ProdutoId = i.ProdutoId,
                        Quantidade = i.Quantidade,
                        PrecoUnitario = i.PrecoUnitario,
                        PesoUnitario = i.PesoUnitario
                    }).ToList(),
                    dto.TipoEntrega,
                    dto.Pagamento,
                    dto.PrazoPagamentoDias,
                    desconto: dto.Desconto,
                    acrescimo: acrescimo,
                    status: statusInicial,
                    observacao: dto.Observacao,
                    tipoRota: cotacao.TipoRota,
                    valorFrete: cotacao.ValorFreteBruto,
                    valorRecebido: dto.ValorRecebido,
                    recebidoPorUsuarioId: UsuarioAutenticadoId());

                if (pedido == null)
                {
                    await transacao.RollbackAsync();
                    return BadRequest(new { message = erroTroco });
                }

                await transacao.CommitAsync();

                if (dto.AtendimentoId.HasValue)
                {
                    var atendimento = await _context.AtendimentoLeads.FindAsync(dto.AtendimentoId.Value);
                    if (atendimento != null)
                    {
                        atendimento.PedidoId = pedido.Id;
                        atendimento.VendaFechada = true;
                        await _context.SaveChangesAsync();
                    }
                }

                if (cliente.BloqueadoFinanceiro)
                    await Notificar("Pedido Bloqueado", $"Pedido #{pedido.Id} criado para cliente bloqueado — aguardando liberação do financeiro.", "pedido", "Financeiro");
                else
                    await Notificar("Novo Pedido", $"Pedido #{pedido.Id} criado no valor de R$ {pedido.ValorFinal:F2}.", "pedido", "Comercial");

                return CreatedAtAction(nameof(GetPedido), new { id = pedido.Id }, pedido);
            }
            catch
            {
                await transacao.RollbackAsync();
                throw;
            }
        }

        [HttpPost("solicitacao-catalogo")]
        [AllowAnonymous]
        public async Task<IActionResult> SolicitacaoCatalogo([FromBody] SolicitacaoCatalogoDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.SolicitanteNome))
                return BadRequest(new { message = "Nome do solicitante é obrigatório." });
            if (string.IsNullOrWhiteSpace(dto.CpfCnpj))
                return BadRequest(new { message = "CPF/CNPJ é obrigatório." });

            // Buscar cliente pelo CPF/CNPJ
            var limpo = new string(dto.CpfCnpj.Where(char.IsDigit).ToArray());
            var cliente = await _context.Clientes
                .FirstOrDefaultAsync(c => c.CpfCnpj.Replace(".", "").Replace("/", "").Replace("-", "").Trim() == limpo);

            int? clienteId = cliente?.Id;
            bool enderecoConfere = false;
            bool clienteBloqueado = cliente?.BloqueadoFinanceiro == true;

            var erroEstoque = await ValidarEstoque(dto.Itens);
            if (erroEstoque != null) return BadRequest(new { message = erroEstoque });

            if (cliente != null)
            {
                enderecoConfere =
                    (cliente.Cep ?? "") == (dto.Cep ?? "") &&
                    (cliente.Logradouro ?? "") == (dto.Logradouro ?? "") &&
                    (cliente.Numero ?? "") == (dto.Numero ?? "") &&
                    (cliente.Bairro ?? "") == (dto.Bairro ?? "") &&
                    (cliente.Cidade ?? "") == (dto.Cidade ?? "") &&
                    (cliente.Estado ?? "") == (dto.Estado ?? "");
            }

            // Preço, promoção, embalagem, frete e cupom saem todos do banco. O que o
            // navegador enviou (ValorTotal, Desconto, Acrescimo, PrecoUnitario) é
            // ignorado de propósito: são apenas exibição, e a vitrine pode ser
            // adulterada por qualquer pessoa.
            var cotacao = await _precificacao.CotarAsync(new RequisicaoCotacao
            {
                Itens = dto.Itens
                    .Select(i => new ItemCotacao { ProdutoId = i.ProdutoId, Quantidade = i.Quantidade })
                    .ToList(),
                TipoEntrega = dto.TipoEntrega,
                TipoRota = dto.TipoRota,
                Cep = dto.Cep,
                CodigoCupom = dto.CodigoCupom,
                CpfCnpj = dto.CpfCnpj,
                ClienteId = clienteId,
                RegistrarUsoCupom = true
            });

            if (!cotacao.Ok)
                return RespostaDeCotacaoInvalida(cotacao);

            var statusInicial = clienteBloqueado ? "BloqueadoFinanceiro" : "AguardandoConfirmacao";

            // Do começo ao fim em uma transação: se a baixa de estoque ou o consumo do
            // uso do cupom falhar, o pedido não pode ficar gravado pela metade.
            await using var transacao = await _context.Database.BeginTransactionAsync();
            try
            {
                var erroBaixa = await BaixarEstoque(cotacao.Itens);
                if (erroBaixa != null)
                {
                    await transacao.RollbackAsync();
                    return BadRequest(new { message = erroBaixa });
                }

                var (pedido, erroTroco) = await CriarPedido(
                    clienteId,
                    dto.SolicitanteNome,
                    dto.SolicitanteTelefone,
                    cotacao.Subtotal + cotacao.TaxaEmbalagem,
                    cotacao.Itens.Select(i => new CriarItemPedidoDto
                    {
                        ProdutoId = i.ProdutoId,
                        Quantidade = i.Quantidade,
                        PrecoUnitario = i.PrecoUnitario,
                        PesoUnitario = i.PesoUnitario
                    }).ToList(),
                    dto.TipoEntrega,
                    dto.Pagamento,
                    dto.PrazoPagamentoDias,
                    desconto: cotacao.Desconto,
                    acrescimo: cotacao.ValorFrete,
                    cpfCnpj: dto.CpfCnpj,
                    cep: dto.Cep,
                    logradouro: dto.Logradouro,
                    numero: dto.Numero,
                    complemento: dto.Complemento,
                    bairro: dto.Bairro,
                    cidade: dto.Cidade,
                    estado: dto.Estado,
                    enderecoConfere: enderecoConfere,
                    status: statusInicial,
                    tipoRota: cotacao.TipoRota,
                    valorFrete: cotacao.ValorFreteBruto,
                    cupomId: cotacao.CupomId,
                    descontoCupom: cotacao.CupomId.HasValue ? cotacao.Desconto : 0m,
                    valorRecebido: dto.ValorRecebido);

                if (pedido == null)
                {
                    await transacao.RollbackAsync();
                    return BadRequest(new { message = erroTroco });
                }

                await transacao.CommitAsync();

                // A equipe precisa saber por que o total está sem frete, senão
                // "AguardandoConfirmacao" é só um status sem explicação e o valor
                // errado passa a parecer o preço certo.
                var pendenciaFrete = cotacao.FreteAplicado ? "" :
                    $" ATENÇÃO: frete não calculado — {cotacao.MensagemFrete} O valor acima NÃO inclui frete.";

                await Notificar(
                    clienteBloqueado ? "Solicitação Bloqueada" : "Solicitação de Catálogo",
                    clienteBloqueado
                        ? $"{dto.SolicitanteNome} solicitou pedido via catálogo (R$ {pedido.ValorFinal:F2}), mas o cliente está bloqueado — aguardando liberação do financeiro.{pendenciaFrete}"
                        : $"{dto.SolicitanteNome} solicitou pedido via catálogo (R$ {pedido.ValorFinal:F2}).{pendenciaFrete}",
                    "pedido",
                    clienteBloqueado ? "Financeiro" : "Compras");

                return CreatedAtAction(nameof(GetPedido), new { id = pedido.Id }, pedido);
            }
            catch
            {
                await transacao.RollbackAsync();
                throw;
            }
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> AtualizarPedido(int id, [FromBody] AtualizarPedidoDto dto)
        {
            var pedido = await _context.Pedidos
                .Include(p => p.Itens)
                    .ThenInclude(i => i.Produto)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();

            if (dto.TipoEntrega != null) pedido.TipoEntrega = dto.TipoEntrega;
            if (dto.TipoRota != null) pedido.TipoRota = TipoRota.Normalizar(dto.TipoRota);
            if (dto.Pagamento != null) pedido.Pagamento = dto.Pagamento;
            if (dto.Pagamento != null && dto.Pagamento != "Boleto") pedido.PrazoPagamentoDias = null;
            if (dto.PrazoPagamentoDias.HasValue) pedido.PrazoPagamentoDias = dto.PrazoPagamentoDias.Value;
            if (dto.Cep != null) pedido.Cep = dto.Cep;
            if (dto.Logradouro != null) pedido.Logradouro = dto.Logradouro;
            if (dto.Numero != null) pedido.Numero = dto.Numero;
            if (dto.Complemento != null) pedido.Complemento = dto.Complemento;
            if (dto.Bairro != null) pedido.Bairro = dto.Bairro;
            if (dto.Cidade != null) pedido.Cidade = dto.Cidade;
            if (dto.Estado != null) pedido.Estado = dto.Estado;

            // Mudou a rota (ou o CEP) num pedido em entrega: refaz a parte da faixa do
            // frete, preservando o acréscimo por produto, que não depende da distância.
            if ((dto.TipoRota != null || dto.Cep != null)
                && pedido.TipoEntrega == "Entrega"
                && !string.IsNullOrWhiteSpace(pedido.Cep))
            {
                var freteFaixa = await CalcularFreteFaixaAsync(pedido.Cep, pedido.TipoRota);
                if (freteFaixa.HasValue)
                {
                    var acrescimoProdutos = pedido.Itens.Sum(i =>
                    {
                        var valorFrete = i.Produto?.ValorFrete ?? 0;
                        return valorFrete * i.Quantidade;
                    });

                    pedido.ValorFrete = freteFaixa.Value;
                    pedido.Acrescimo = freteFaixa.Value + acrescimoProdutos;
                }
            }

            if (pedido.Status == "ProntoRetirada" && pedido.TipoEntrega == "Entrega")
            {
                if (string.IsNullOrWhiteSpace(pedido.Logradouro) || string.IsNullOrWhiteSpace(pedido.Numero) ||
                    string.IsNullOrWhiteSpace(pedido.Bairro) || string.IsNullOrWhiteSpace(pedido.Cidade) ||
                    string.IsNullOrWhiteSpace(pedido.Estado) || string.IsNullOrWhiteSpace(pedido.Cep))
                    return BadRequest(new { message = "Preencha o endereço completo (logradouro, número, bairro, cidade, estado e CEP) antes de alterar para Entrega." });
                pedido.Status = "ProntoEntrega";
            }
            if (pedido.Status == "ProntoEntrega" && pedido.TipoEntrega == "Retirada")
            {
                pedido.Status = "ProntoRetirada";
            }
            if (dto.Desconto.HasValue) pedido.Desconto = dto.Desconto.Value;
            if (dto.Acrescimo.HasValue) pedido.Acrescimo = dto.Acrescimo.Value;
            if (dto.ValorTotal.HasValue) pedido.ValorTotal = dto.ValorTotal.Value;
            if (dto.Observacao != null) pedido.Observacao = dto.Observacao;

            if (dto.Itens != null)
            {
                foreach (var itemDto in dto.Itens)
                {
                    var item = pedido.Itens.FirstOrDefault(i => i.Id == itemDto.Id);
                    if (item != null)
                    {
                        if (itemDto.ProdutoId.HasValue) item.ProdutoId = itemDto.ProdutoId.Value;
                        if (itemDto.Quantidade.HasValue) item.Quantidade = itemDto.Quantidade.Value;
                        if (itemDto.PrecoUnitario.HasValue) item.PrecoUnitario = itemDto.PrecoUnitario.Value;
                        if (itemDto.PesoUnitario.HasValue) item.PesoUnitario = itemDto.PesoUnitario.Value;
                    }
                }
                pedido.PesoTotal = pedido.Itens.Sum(i => i.PesoUnitario * i.Quantidade);
            }

            // Normaliza antes de fechar a conta, para que uma edição nunca gere
            // valor final negativo nem acréscimo negativo.
            pedido.Acrescimo = Math.Max(0, pedido.Acrescimo);
            pedido.Desconto = Math.Max(0, pedido.Desconto);
            pedido.ValorFinal = Math.Max(0, pedido.ValorTotal + pedido.Acrescimo - pedido.Desconto);

            // O valor declarado é reconferido contra o total agora fechado mesmo
            // quando esta edição não mexe nele. É o caso que dói: o pedido foi
            // registrado com R$ 50 entregues sobre um total de R$ 37, o vendedor
            // mexeu no frete e o total virou R$ 55. O troco guardado passaria a
            // ser negativo e a gaveta fecharia com um número que ninguém viu.
            // Recusar a edição obriga a decidir; zerar o valor em silêncio
            // esconderia o problema de quem só confere no fim do mês.
            var troco = PagamentoTroco.Calcular(
                dto.InformarValorRecebido == true ? dto.ValorRecebido : pedido.ValorRecebido,
                pedido.Pagamento,
                pedido.ValorFinal);

            if (!troco.Valido)
                return BadRequest(new { message = troco.Erro });

            pedido.ValorRecebido = troco.ValorRecebido;
            pedido.Troco = troco.Troco;

            if (dto.InformarValorRecebido == true)
            {
                // Hora e usuário saem do token, nunca do corpo. É o que separa a
                // declaração que o cliente fez no site do dinheiro que entrou na
                // gaveta, e é por isso que limpar o valor leva o carimbo junto:
                // um pedido sem valor declarado não pode ficar dizendo que
                // alguém recebeu dinheiro dele.
                if (troco.ValorRecebido.HasValue)
                {
                    pedido.PagamentoRecebidoEm = DateTime.UtcNow;
                    pedido.PagamentoRecebidoPorUsuarioId = UsuarioAutenticadoId();
                }
                else
                {
                    pedido.PagamentoRecebidoEm = null;
                    pedido.PagamentoRecebidoPorUsuarioId = null;
                }
            }

            await _context.SaveChangesAsync();
            return Ok(pedido);
        }

        /// <summary>
        /// Registra o dinheiro que entrou na gaveta, na entrega ou no balcão.
        ///
        /// Fica separado da edição de pedido porque recebimento é fato do
        /// momento, com hora e usuário, e edição não pode valer por isso: o
        /// mesmo pedido é edited o ano inteiro e só uma dessas edições tem
        /// dinheiro na mão. A tela do motorista chama esta rota antes de
        /// concluir a entrega - sem ela, o "Você recebeu o pagamento?" marcava
        /// a entrega como entregue e não deixava registro nenhum do dinheiro.
        /// </summary>
        [HttpPut("{id}/receber-pagamento")]
        public async Task<IActionResult> ReceberPagamento(int id, [FromBody] ReceberPagamentoDto dto)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();

            var troco = PagamentoTroco.Calcular(dto.ValorRecebido, pedido.Pagamento, pedido.ValorFinal);
            if (!troco.Valido) return BadRequest(new { message = troco.Erro });

            pedido.ValorRecebido = troco.ValorRecebido;
            pedido.Troco = troco.Troco;
            pedido.PagamentoRecebidoEm = DateTime.UtcNow;
            pedido.PagamentoRecebidoPorUsuarioId = UsuarioAutenticadoId();

            await _context.SaveChangesAsync();
            return Ok(pedido);
        }

        [HttpPut("{id}/confirmar-pedido")]
        public async Task<IActionResult> ConfirmarPedido(int id)
        {
            var pedido = await _context.Pedidos
                .Include(p => p.Cliente)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();
            if (pedido.Status != "AguardandoConfirmacao")
                return BadRequest("O pedido precisa estar como 'Aguardando Confirmação'.");

            if (await CartaoNaoAprovadoAsync(pedido))
                return Conflict(new
                {
                    message = "Pagamento por cartão ainda não foi aprovado pelo provedor. O pedido não pode seguir para separação.",
                    situacao = "aguardandoPagamento",
                });

            pedido.Status = "Pendente";
            await _context.SaveChangesAsync();
            await Notificar("Pedido Confirmado", $"Pedido #{id} foi confirmado e está pendente.", "pedido", "Separação");
            _ = _emailService.NotificarPedidoConfirmadoAsync(pedido);
            return NoContent();
        }

        /// <summary>
        /// Recalcula apenas a parte da faixa do frete, sem o acréscimo por produto.
        /// Retorna null quando o frete não está ativo ou o destino está fora da área,
        /// para que a edição não apague um valor que a equipe pode ter negociado.
        /// </summary>
        private async Task<decimal?> CalcularFreteFaixaAsync(string cep, string? tipoRota)
        {
            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            if (config == null || !config.FreteAtivo) return null;

            if (!config.Latitude.HasValue || !config.Longitude.HasValue)
            {
                var coords = await _frete.BuscarCoordenadas(_frete.LimparCep(config.Cep));
                if (coords is null) return null;
                config.Latitude = coords.Value.Lat;
                config.Longitude = coords.Value.Lng;
                await _context.SaveChangesAsync();
            }

            var faixas = await _context.FaixasFrete.OrderBy(f => f.AteKm).ToListAsync();

            var resultado = await _frete.CalcularAsync(
                config.FreteAtivo, config.Cep, config.Latitude, config.Longitude, cep, faixas, tipoRota);

            return resultado.Disponivel ? resultado.ValorFrete : null;
        }

        /// <summary>
        /// Confere estoque antes de aceitar o pedido. Antes só verificava se o
        /// produto tinha alguma unidade disponível, o que permitia pedir 999
        /// unidades de um item com 3 em estoque e ainda assim "concluir" a venda.
        /// As quantidades são somadas por produto para que a checagem não seja
        /// contornada dividindo o pedido em várias linhas do mesmo item.
        /// </summary>
        private async Task<string?> ValidarEstoque(List<CriarItemPedidoDto> itensDto)
        {
            var consolidado = new Dictionary<int, decimal>();

            foreach (var item in itensDto)
            {
                if (item.ProdutoId <= 0)
                    return "Item inválido no pedido.";

                if (item.Quantidade <= 0)
                    return "Quantidade inválida no pedido.";

                consolidado[item.ProdutoId] = consolidado.TryGetValue(item.ProdutoId, out var atual)
                    ? atual + item.Quantidade
                    : item.Quantidade;
            }

            if (consolidado.Count == 0) return null;

            var produtos = await _context.Produtos
                .Where(p => consolidado.Keys.Contains(p.Id))
                .Select(p => new { p.Id, p.Nome, p.Estoque, p.Ativo })
                .ToListAsync();

            foreach (var (produtoId, quantidade) in consolidado)
            {
                var produto = produtos.FirstOrDefault(p => p.Id == produtoId);
                if (produto == null)
                    return $"Produto #{produtoId} não encontrado.";
                if (!produto.Ativo)
                    return $"O produto '{produto.Nome}' não está disponível para venda.";
                if (produto.Estoque <= 0)
                    return $"O produto '{produto.Nome}' está sem estoque para venda.";
                if (produto.Estoque < quantidade)
                    return $"O produto '{produto.Nome}' tem apenas {produto.Estoque:0.##} em estoque (solicitado: {quantidade:0.##}).";
            }

            return null;
        }

        /// <summary>
        /// Baixa o estoque dos itens já cotados. Roda dentro da mesma transação da
        /// criação do pedido, e nunca deixa o saldo negativo.
        /// </summary>
        private async Task<string?> BaixarEstoque(IEnumerable<ItemCotado> itens)
        {
            var produtoIds = itens.Select(i => i.ProdutoId).Distinct().ToList();
            if (produtoIds.Count == 0) return null;

            var produtos = await _context.Produtos
                .Where(p => produtoIds.Contains(p.Id))
                .ToListAsync();

            foreach (var item in itens)
            {
                var produto = produtos.FirstOrDefault(p => p.Id == item.ProdutoId);
                if (produto == null)
                    return $"Produto #{item.ProdutoId} não encontrado.";

                // Saldo insuficiente neste instante significa que outra venda foi
                // concluída entre a cotação e agora.
                if (produto.Estoque < item.Quantidade)
                    return $"O produto '{produto.Nome}' ficou sem estoque durante o pedido (restam {produto.Estoque:0.##}). Tente novamente.";

                produto.Estoque -= item.Quantidade;
            }

            await _context.SaveChangesAsync();
            return null;
        }

        private async Task<(Pedido? Pedido, string? Erro)> CriarPedido(
            int? clienteId,
            string? solicitanteNome,
            string? solicitanteTelefone,
            decimal valorTotal,
            List<CriarItemPedidoDto> itensDto,
            string tipoEntrega = "Entrega",
            string? pagamento = null,
            int? prazoPagamentoDias = null,
            decimal desconto = 0,
            decimal acrescimo = 0,
            string? cpfCnpj = null,
            string? cep = null,
            string? logradouro = null,
            string? numero = null,
            string? complemento = null,
            string? bairro = null,
            string? cidade = null,
            string? estado = null,
            bool enderecoConfere = false,
            string status = "Pendente",
            string? observacao = null,
            int? cupomId = null,
            decimal descontoCupom = 0,
            string? tipoRota = null,
            decimal valorFrete = 0,
            decimal? valorRecebido = null,
            int? recebidoPorUsuarioId = null
        )
        {
            var itens = new List<ItemPedido>();
            decimal pesoTotal = 0;

            foreach (var item in itensDto)
            {
                // O peso é sempre o do cadastro do produto. Aceitar o peso do cliente
                // permitiria declarar peso zero e escapar de qualquer cobrança futura
                // baseada em peso.
                var produto = await _context.Produtos.FindAsync(item.ProdutoId);
                var pesoUnitario = produto?.PesoUnidade ?? 0;
                var itemPedido = new ItemPedido
                {
                    ProdutoId = item.ProdutoId,
                    Quantidade = item.Quantidade,
                    PrecoUnitario = item.PrecoUnitario,
                    PesoUnitario = pesoUnitario,
                    // Snapshot do código de barras, como o preço e o peso. Se o
                    // cadastro do produto mudar amanhã, a conferência deste pedido
                    // continua resolvendo o que foi pedido hoje.
                    CodigoBarras = produto?.CodigoERP,
                    Status = "Pendente"
                };

                pesoTotal += pesoUnitario * item.Quantidade;
                itens.Add(itemPedido);
            }

            // ValorTotal é o subtotal dos itens e o frete entra como acréscimo. Somar
            // o frete nos dois campos foi o que produziu o valor final dobrado.
            var acrescimoEfetivo = Math.Max(0, acrescimo);
            var descontoEfetivo = Math.Max(0, desconto);
            var valorFinal = valorTotal + acrescimoEfetivo - descontoEfetivo;

            if (valorFinal < 0)
            {
                descontoEfetivo = valorTotal + acrescimoEfetivo;
                valorFinal = 0;
            }

            // O troco só pode ser conferido aqui, porque só aqui o total está
            // fechado. Um valor recusado sai antes de qualquer gravação: o
            // estoque já foi baixado dentro da transação de quem chama, e um
            // pedido gravado pela metade seria pior do que a recusa.
            var troco = PagamentoTroco.Calcular(valorRecebido, pagamento, valorFinal);
            if (!troco.Valido)
                return (null, troco.Erro);

            // dinheiro na gaveta = valor declarado + usuário que registrou.
            var recebimentoConfirmado = recebidoPorUsuarioId.HasValue && troco.ValorRecebido.HasValue;

            var pedido = new Pedido
            {
                ClienteId = clienteId,
                SolicitanteNome = solicitanteNome,
                SolicitanteTelefone = solicitanteTelefone,
                CpfCnpj = cpfCnpj,
                Cep = cep,
                Logradouro = logradouro,
                Numero = numero,
                Complemento = complemento,
                Bairro = bairro,
                Cidade = cidade,
                Estado = estado,
                EnderecoConfere = enderecoConfere,
                Status = status,
                TipoEntrega = tipoEntrega,
                TipoRota = TipoRota.Normalizar(tipoRota),
                ValorFrete = Math.Max(0, valorFrete),
                Pagamento = pagamento,
                PrazoPagamentoDias = prazoPagamentoDias,
                Desconto = descontoEfetivo,
                Acrescimo = acrescimoEfetivo,
                ValorFinal = valorFinal,
                ValorTotal = valorTotal,
                ValorRecebido = troco.ValorRecebido,
                Troco = troco.Troco,
                // Só carimba quando há valor E há usuário. Os dois "e"s são
                // obrigatórios: a vitrine é rota anônima, e um pedido sem valor
                // declarado não pode sair dizendo que alguém recebeu dinheiro
                // dele - que é o que acontecia antes deste comentário, porque o
                // carimbo olhava só para o usuário e o teste de "criar sem
                // valor" pegou.
                PagamentoRecebidoEm = recebimentoConfirmado ? DateTime.UtcNow : null,
                PagamentoRecebidoPorUsuarioId = recebimentoConfirmado ? recebidoPorUsuarioId : null,
                PesoTotal = pesoTotal,
                DataCriacao = DateTime.UtcNow,
                Observacao = observacao,
                CupomId = cupomId,
                DescontoCupom = descontoCupom,
                Itens = itens
            };

            _context.Pedidos.Add(pedido);
            await _context.SaveChangesAsync();
            return (pedido, null);
        }

        [HttpPut("{id}/iniciar-conferencia")]
        public async Task<IActionResult> IniciarConferencia(int id)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();

            var config = await ObterConfiguracao();
            if (SeparacaoDoPedido(pedido, config))
                return BadRequest(new { message = "O pedido precisa passar pela separação antes da conferência." });

            if (pedido.Status == "EmConferencia")
                return NoContent();

            if (pedido.Status != "Pendente")
                return BadRequest(new { message = "O pedido não está no estado Pendente." });

            if (!ConferenciaDoPedido(pedido, config))
            {
                if (pedido.TipoEntrega == "Retirada")
                {
                    pedido.Status = "ProntoRetirada";
                    await _context.SaveChangesAsync();
                    await Notificar("Pedido Liberado", $"Pedido #{id} liberado — pronto para retirada.", "pedido", "Comercial");
                    _ = _emailService.NotificarProntoParaRetiradaAsync(pedido);
                }
                else
                {
                    pedido.Status = "ProntoEntrega";
                    await _context.SaveChangesAsync();
                    await Notificar("Pedido Liberado", $"Pedido #{id} liberado — pronto para roteirização.", "pedido", "Logística");
                    _ = _emailService.NotificarSaiuParaEntregaAsync(pedido);
                }
                return NoContent();
            }

            pedido.Status = "EmConferencia";
            var erroConferencia = await SalvarAsync();
            if (erroConferencia is not NoContentResult) return erroConferencia;
            await Notificar("Conferência Iniciada", $"Pedido #{id} entrou em conferência.", "pedido", "Conferência");
            return NoContent();
        }

        /// <summary>
        /// Preenche <c>ItemPedido.Produto</c> a partir de uma consulta própria.
        ///
        /// Existe por um motivo concreto, e não por estilo. Com
        /// <c>Include(p =&gt; p.Itens).ThenInclude(i =&gt; i.Produto)</c>, um item
        /// cujo produto não existe é descartado da coleção inteira — e produto
        /// apagado é situação normal depois que o pedido foi fechado. O efeito
        /// aqui era o pior possível numa conferência: o pedido aparecia com zero
        /// itens, a contagem de pendentes dava zero, e o servidor o liberava
        /// para entrega sem ninguém ter conferido uma única unidade. Trazer os
        /// itens sem o <c>ThenInclude</c> e os produtos em separado não depende
        /// desse comportamento do provedor, e produto faltando vira
        /// <c>Produto = null</c> em vez de sumir com o item.
        ///
        /// Só para consultas sem rastreamento: atribuir navegação em entidade
        /// rastreada faz o EF tentar gravar o produto junto.
        /// </summary>
        private async Task PreencherProdutos(IReadOnlyCollection<Pedido> pedidos)
        {
            var ids = pedidos.SelectMany(p => p.Itens)
                .Select(i => i.ProdutoId)
                .Distinct()
                .ToList();

            if (ids.Count == 0) return;

            var produtos = await _context.Produtos
                .AsNoTracking()
                .Where(p => ids.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id);

            foreach (var item in pedidos.SelectMany(p => p.Itens))
                item.Produto = produtos.TryGetValue(item.ProdutoId, out var produto) ? produto : null;
        }

        /// <summary>
        /// Mesma consulta de <see cref="PreencherProdutos"/>, devolvendo o
        /// dicionário em vez de costurar a navegação. Usado nos endpoints que
        /// alteram o pedido: lá a consulta é rastreada e atribuir navegação faria
        /// o EF tentar gravar o produto junto do item.
        /// </summary>
        private async Task<Dictionary<int, Produto>> ProdutosDosItens(IEnumerable<ItemPedido> itens)
        {
            var ids = itens.Select(i => i.ProdutoId).Distinct().ToList();
            if (ids.Count == 0) return new();

            return await _context.Produtos
                .AsNoTracking()
                .Where(p => ids.Contains(p.Id))
                .ToDictionaryAsync(p => p.Id);
        }

        [HttpPut("{id}/concluir-conferencia")]
        public async Task<IActionResult> ConcluirConferencia(int id)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;
            var usuarioId = UsuarioAutenticadoId();

            var pedido = await _context.Pedidos
                .Include(p => p.Cliente)
                .Include(p => p.Itens)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();

            var produtos = await ProdutosDosItens(pedido.Itens);

            var config = await ObterConfiguracao();
            if (pedido.Status == "Pendente" && SeparacaoDoPedido(pedido, config))
                return BadRequest(new { message = "O pedido precisa ser separado antes da conferência.", itensPendentes = pedido.Itens.Count });
            if (pedido.Status != "EmConferencia" && pedido.Status != "Pendente")
                return BadRequest(new { message = "O pedido precisa estar em conferência." });

            // Esta é a regra que faltava. A tela marcava cada item e o servidor
            // acreditava na tela: bastava um clique em "finalizar" para o pedido
            // seguir para entrega sem nenhum item ter sido olhado. Agora a
            // verificação mora aqui, e a lista do que falta volta na resposta para
            // o operador não precisar caçar item por item.
            var pendentes = pedido.Itens.Where(i => !i.Conferido).ToList();
            if (pendentes.Count > 0)
            {
                return BadRequest(new
                {
                    message = $"Faltam {pendentes.Count} item(ns) para conferir.",
                    situacao = "itensPendentes",
                    itensPendentes = pendentes.Count,
                    itens = pendentes.Select(i => new
                    {
                        id = i.Id,
                        nome = produtos.TryGetValue(i.ProdutoId, out var p) && p != null
                            ? p.Nome
                            : $"Item #{i.Id} (produto indisponível)",
                        codigoBarras = i.CodigoBarras,
                        quantidade = i.Quantidade
                    }).ToList()
                });
            }

            var ehRetirada = pedido.TipoEntrega == "Retirada";
            pedido.Status = ehRetirada ? "ProntoRetirada" : "ProntoEntrega";
            pedido.ConferidoEm = DateTime.UtcNow;
            pedido.ConferidoPorUsuarioId = usuarioId;

            // A gravação vem antes da notificação, e o resultado dela é conferido:
            // se outro conferente ganhou a corrida, o 409 precisa voltar para a
            // tela. Notificar antes de saber que o pedido avançou anunciaria uma
            // conferência que não aconteceu.
            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            if (ehRetirada)
            {
                await Notificar("Conferência Concluída", $"Pedido #{id} conferido — pronto para retirada.", "pedido", "Comercial");
                _ = _emailService.NotificarProntoParaRetiradaAsync(pedido);
            }
            else
            {
                await Notificar("Conferência Concluída", $"Pedido #{id} conferido — pronto para roteirização.", "pedido", "Logística");
                _ = _emailService.NotificarSaiuParaEntregaAsync(pedido);
            }

            return NoContent();
        }

        /// <summary>
        /// Usuário autenticado, pelo token. A autoria da conferência vem daqui e
        /// não do corpo da requisição: um <c>UsuarioId</c> enviado pela tela é
        /// escolhido por quem chama, e a trilha de quem conferiu é justamente o
        /// que dá valor à conferência.
        ///
        /// Recusa quando o token não traz id, em vez de gravar nulo. A política
        /// padrão já exige autenticação, então token sem id aqui é token
        /// inválido — e aceitar deixaria a conferência sem autor, que é
        /// exatamente o registro que ela precisa ser.
        /// </summary>
        /// <returns><c>null</c> quando há autor; a resposta 401 a devolver.</returns>
        private IActionResult? ExigirAutor()
        {
            var raw = User?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

            return int.TryParse(raw, out _)
                ? null
                : Unauthorized(new { message = "Não foi possível identificar o usuário do token." });
        }

        /// <summary>
        /// Id do usuário do token, ou <c>null</c> quando não dá para saber quem é.
        ///
        /// Nulo aqui é resposta legítima, não defeito: a vitrine é rota anônima e
        /// grava a promessa do cliente sem carimbo, e um pedido sem dinheiro
        /// recebido não tem mesmo quem registrar. Estourar
        /// <c>NullReferenceException</c> no lugar disso trocaria um nulo honesto
        /// por um 500, num ponto que é acessório do cadastro.
        ///
        /// Onde a autoria é o próprio registro — conferência, reimpressão — use
        /// antes <see cref="ExigirAutor"/>: ali a falta de autor é recusa, e não
        /// dado faltando.
        /// </summary>
        private int? UsuarioAutenticadoId()
        {
            var raw = User?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            return int.TryParse(raw, out var id) ? id : null;
        }

        /// <summary>
        /// Grava o pedido traduzindo a corrida de concorrência. Duas pessoas
        /// concluindo o mesmo pedido ao mesmo tempo é o caso normal do balcão;
        /// a segunda tem que receber 409, e não uma sobrescrita silenciosa nem
        /// um 500.
        /// </summary>
        private async Task<IActionResult> SalvarAsync()
        {
            try
            {
                await _context.SaveChangesAsync();
                return new NoContentResult();
            }
            catch (DbUpdateConcurrencyException)
            {
                _context.ChangeTracker.Clear();
                return Conflict(new
                {
                    message = "Outro usuário alterou este pedido agora. Recarregue e tente de novo."
                });
            }
        }

        /// <summary>
        /// Conferência manual de um item, espelhando <c>itens/{itemId}/separar</c>.
        /// É o caminho do clique na tela; o bip é o caminho do código de barras.
        /// </summary>
        [HttpPut("{id}/itens/{itemId}/conferir")]
        public async Task<IActionResult> ConferirItem(int id, int itemId)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;
            var usuarioId = UsuarioAutenticadoId();

            var item = await _context.ItensPedido
                .Include(i => i.Pedido)
                .FirstOrDefaultAsync(i => i.Id == itemId && i.PedidoId == id);
            if (item?.Pedido == null) return NotFound();

            if (item.Pedido.Status != "EmConferencia" && item.Pedido.Status != "Pendente")
                return BadRequest(new { message = "O pedido precisa estar em conferência." });

            item.Conferido = !item.Conferido;
            item.ConferidoPorUsuarioId = item.Conferido ? usuarioId : null;

            var erro = await SalvarAsync();
            if (erro is not NoContentResult) return erro;

            return Ok(new { conferido = item.Conferido, conferidoPor = item.ConferidoPorUsuarioId });
        }

        /// <summary>
        /// Conferência por código de barras.
        ///
        /// A resolução é toda do servidor, e isso é o ponto: um leitor de código de
        /// barras é só um teclado, mas a decisão de qual item ele representa não
        /// pode ser da tela. Os quatro desfechos são distintos de propósito —
        /// código que não é do pedido, código duplicado, item já conferido e
        /// item conferido — e colapsar os dois primeiros em "não encontrado"
        /// mandaria o operador procurar o produto errado.
        /// </summary>
        [HttpPost("{id}/conferir-codigo")]
        public async Task<IActionResult> ConferirPorCodigo(int id, [FromBody] ConferirPorCodigoDto dto)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;
            var usuarioId = UsuarioAutenticadoId();

            // Leitor de código de barras costuma mandar o código com espaços ou
            // quebras em volta. Comparar o texto cru rejeitaria o bip válido.
            var codigo = (dto.Codigo ?? string.Empty).Trim();

            var pedido = await _context.Pedidos
                .Include(p => p.Itens)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();

            if (codigo.Length == 0)
                return BadRequest(new { message = "Código vazio.", situacao = "codigoVazio", codigo });

            if (pedido.Status != "EmConferencia" && pedido.Status != "Pendente")
                return BadRequest(new { message = "O pedido precisa estar em conferência.", situacao = "statusInvalido" });

            var produtos = await ProdutosDosItens(pedido.Itens);

            // O snapshot do pedido tem precedência; o cadastro do produto é o
            // reserva para itens criados antes do campo existir. Comparação em
            // memória de propósito: ILike não existe no provedor InMemory, e a
            // lista de itens de um pedido é curta o bastante para não justificar
            // uma consulta por código.
            var mesmoCodigo = pedido.Itens
                .Where(i => string.Equals(
                    (i.CodigoBarras
                        ?? (produtos.TryGetValue(i.ProdutoId, out var prod) ? prod.CodigoERP : null)
                        ?? string.Empty).Trim(),
                    codigo,
                    StringComparison.OrdinalIgnoreCase))
                .ToList();

            if (mesmoCodigo.Count == 0)
                return BadRequest(new { message = "Código não pertence a este pedido.", situacao = "foraDoPedido", codigo });

            // CodigoERP não tem índice único, então o mesmo código pode estar em
            // dois itens do mesmo pedido. Bipar os dois não é conferido: é uma
            // pergunta para o operador, não uma resposta.
            if (mesmoCodigo.Count > 1)
                return Conflict(new
                {
                    message = $"Código ambíguo: {mesmoCodigo.Count} itens deste pedido têm o mesmo código.",
                    situacao = "ambiguo",
                    codigo,
                    itens = mesmoCodigo.Select(i => new
                    {
                        id = i.Id,
                        nome = produtos.TryGetValue(i.ProdutoId, out var pa) && pa != null
                            ? pa.Nome
                            : $"Item #{i.Id} (produto indisponível)"
                    }).ToList()
                });

            var item = mesmoCodigo[0];
            if (item.Conferido)
                return Conflict(new
                {
                    message = "Item já conferido.",
                    situacao = "jaConferido",
                    codigo,
                    itemId = item.Id,
                    conferido = true
                });

            item.Conferido = true;
            item.ConferidoPorUsuarioId = usuarioId;

            var erro = await SalvarAsync();
            if (erro is not NoContentResult) return erro;

            return Ok(new
            {
                conferido = true,
                itemId = item.Id,
                nome = produtos.TryGetValue(item.ProdutoId, out var pn) && pn != null
                    ? pn.Nome
                    : $"Item #{item.Id} (produto indisponível)",
                quantidade = item.Quantidade,
                codigoBarras = item.CodigoBarras
            });
        }

        [HttpPut("{id}/confirmar-retirada")]
        public async Task<IActionResult> ConfirmarRetirada(int id)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();
            if (pedido.TipoEntrega != "Retirada")
                return BadRequest("Este pedido não é do tipo Retirada.");
            if (pedido.Status != "ProntoRetirada")
                return BadRequest("O pedido precisa estar como Pronto p/ Retirada.");

            pedido.Status = "Entregue";
            await _context.SaveChangesAsync();
            await Notificar("Retirada Confirmada", $"Pedido #{id} foi retirado pelo cliente.", "sistema", "Comercial");
            return NoContent();
        }

        [HttpPut("{id}/separar")]
        public async Task<IActionResult> IniciarSeparacao(int id)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();

            if (!SeparacaoDoPedido(pedido, await ObterConfiguracao()))
                return BadRequest(new { message = "Separação desativada para este pedido." });

            if (pedido.Status != "Pendente")
                return BadRequest("O pedido não está no estado Pendente.");

            pedido.Status = "EmSeparacao";
            await _context.SaveChangesAsync();
            await Notificar("Separação Iniciada", $"Pedido #{id} entrou em separação.", "pedido", "Logística");
            return NoContent();
        }

        [HttpPut("{id}/concluir-separacao")]
        public async Task<IActionResult> ConcluirSeparacao(int id)
        {
            var pedido = await _context.Pedidos
                .Include(p => p.Itens)
                .FirstOrDefaultAsync(p => p.Id == id);

            if (pedido == null) return NotFound();
            if (pedido.Status != "EmSeparacao")
                return BadRequest("O pedido precisa estar em separação.");

            var todosSeparados = pedido.Itens.All(i => i.Separado);
            if (!todosSeparados)
                return BadRequest("Nem todos os itens foram separados.");

            var config = await ObterConfiguracao();
            if (!ConferenciaDoPedido(pedido, config))
            {
                if (pedido.TipoEntrega == "Retirada")
                {
                    pedido.Status = "ProntoRetirada";
                    await _context.SaveChangesAsync();
                    await Notificar("Separação Concluída", $"Pedido #{id} separado — pronto para retirada.", "pedido", "Comercial");
                    _ = _emailService.NotificarProntoParaRetiradaAsync(pedido);
                }
                else
                {
                    pedido.Status = "ProntoEntrega";
                    await _context.SaveChangesAsync();
                    await Notificar("Separação Concluída", $"Pedido #{id} separado — pronto para roteirização.", "pedido", "Logística");
                    _ = _emailService.NotificarSaiuParaEntregaAsync(pedido);
                }
                return NoContent();
            }

            pedido.Status = "EmConferencia";
            await _context.SaveChangesAsync();
            await Notificar("Separação Concluída", $"Pedido #{id} foi separado e está aguardando conferência.", "pedido", "Conferência");
            return NoContent();
        }

        /// <summary>
        /// Define as etiquetas do fluxo do pedido (separação, conferência e
        /// emissão de etiquetas). Nulo em um campo limpa a sobreposição e o
        /// pedido volta a seguir a configuração da empresa.
        /// </summary>
        [HttpPut("{id}/etiquetas-fluxo")]
        public async Task<IActionResult> AtualizarEtiquetasFluxo(int id, [FromBody] EtiquetasFluxoPedidoDto dto)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();

            pedido.SeparacaoAtiva = dto.SeparacaoAtiva;
            pedido.ConferenciaAtiva = dto.ConferenciaAtiva;
            pedido.EmitirEtiquetas = dto.EmitirEtiquetas;

            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpPut("{id}/vincular-cliente")]
        public async Task<IActionResult> VincularCliente(int id, [FromBody] VincularClienteDto dto)
        {
            var pedido = await _context.Pedidos.FindAsync(id);
            if (pedido == null) return NotFound();

            var cliente = await _context.Clientes.FindAsync(dto.ClienteId);
            if (cliente == null) return BadRequest(new { message = "Cliente não encontrado." });

            pedido.ClienteId = dto.ClienteId;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Cliente vinculado ao pedido." });
        }

        [HttpPut("{id}/liberar-financeiro")]
        public async Task<IActionResult> LiberarPedidoFinanceiro(int id, [FromBody] LiberarFinanceiroDto? dto = null)
        {
            var pedido = await _context.Pedidos
                .Include(p => p.Cliente)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();
            if (pedido.Status != "BloqueadoFinanceiro")
                return BadRequest(new { message = "O pedido não está bloqueado pelo financeiro." });

            if (await CartaoNaoAprovadoAsync(pedido))
                return Conflict(new
                {
                    message = "Pagamento por cartão ainda não foi aprovado pelo provedor. O pedido não pode ser liberado.",
                    situacao = "aguardandoPagamento",
                });

            pedido.Status = "Pendente";
            pedido.LiberadoFinanceiro = true;
            if (!string.IsNullOrWhiteSpace(dto?.Observacao))
                pedido.Observacao = dto.Observacao;
            await _context.SaveChangesAsync();
            await Notificar("Pedido Liberado", $"Pedido #{id} foi liberado pelo setor financeiro.", "pedido", "Comercial");
            _ = _emailService.NotificarPedidoLiberadoAsync(pedido);
            return Ok(pedido);
        }

        /// <summary>
        /// true quando o pedido é de cartão e nenhuma tentativa foi aprovada
        /// pelo provedor.
        ///
        /// É a trava de ouro da ETAPA 10: cartão escolhido e cartão aprovado
        /// são coisas diferentes, e só a segunda deixa o pedido andar. As
        /// demais formas (dinheiro, PIX, boleto) passam direto, como sempre -
        /// quem confirma o recebimento delas continua sendo a entrega.
        /// </summary>
        private async Task<bool> CartaoNaoAprovadoAsync(Pedido pedido)
        {
            if (!PagamentoCartao.EhCartao(pedido.Pagamento)) return false;

            var aprovado = await _context.TentativasPagamento
                .AnyAsync(t => t.PedidoId == pedido.Id
                    && t.Status == PagamentoTentativa.StatusAprovado);
            return !aprovado;
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeletePedido(int id)
        {
            var pedido = await _context.Pedidos
                .Include(p => p.Itens)
                .Include(p => p.EntregaPedidos)
                .FirstOrDefaultAsync(p => p.Id == id);
            if (pedido == null) return NotFound();

            if (pedido.EntregaPedidos.Any())
                _context.EntregasPedidos.RemoveRange(pedido.EntregaPedidos);

            foreach (var item in pedido.Itens)
            {
                var produto = await _context.Produtos.FindAsync(item.ProdutoId);
                if (produto != null)
                    produto.Estoque += item.Quantidade;
            }

            _context.ItensPedido.RemoveRange(pedido.Itens);
            _context.Pedidos.Remove(pedido);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpPut("{id}/itens/{itemId}/separar")]
        public async Task<IActionResult> SepararItem(int id, int itemId, [FromBody] SepararItemDto dto)
        {
            var item = await _context.ItensPedido
                .FirstOrDefaultAsync(i => i.Id == itemId && i.PedidoId == id);

            if (item == null) return NotFound();

            item.Separado = !item.Separado;
            item.SeparadoPorUsuarioId = item.Separado ? dto.UsuarioId : null;
            item.Status = item.Separado ? "Separado" : "Pendente";

            await _context.SaveChangesAsync();
            return Ok(new { separado = item.Separado, separadoPor = item.SeparadoPorUsuarioId });
        }
    }
}
