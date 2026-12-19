using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using FocusEshop.Api.Services.Etiquetas;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace FocusEshop.Api.Controllers
{
    /// <summary>
    /// Fila de impressão de etiquetas.
    ///
    /// A ordem do arquivo é proposital: pedido, item, modelo, ficha, e só então
    /// a fila. Uma etiqueta é a representação física de um pedido, e montá-la a
    /// partir de campos que a tela mandou produziria uma etiqueta de um pedido
    /// que não existe. Por isso o conteúdo vem inteiramente do banco, e o
    /// chamador escolhe <em>o que</em> imprimir, nunca <em>o que escrever</em>.
    ///
    /// Sobre a autorização: a política padrão já exige autenticação, e a
    /// autoria sai do token pelo mesmo motivo da conferência - um
    /// <c>UsuarioId</c> do corpo da requisição é escolhido por quem chama, e a
    /// pergunta "quem mandou imprimir esta etiqueta" é justamente a que precisa
    /// de resposta confiável. Não há aqui cobrança de setor como em
    /// <c>Configuracoes</c>: este código segue a convenção que já existe no
    /// resto da API, e a limitação está anotada em vez de escondida.
    /// </summary>
    [ApiController]
    [Route("api/[controller]")]
    public class ImpressaoController : ControllerBase
    {
        private const string StatusPendente = "Pendente";
        private const string StatusProcessando = "Processando";
        private const string StatusImpresso = "Impresso";
        private const string StatusErro = "Erro";
        private const string StatusCancelado = "Cancelado";

        private const string TipoExpedicao = "Expedicao";
        private const string TipoProduto = "Produto";

        private readonly AppDbContext _context;
        private readonly IEtiquetaLayoutService _layout;
        private readonly ITenantContext _tenant;
        private readonly Dictionary<string, IEtiquetaRenderer> _renderers;

        public ImpressaoController(
            AppDbContext context,
            IEtiquetaLayoutService layout,
            ITenantContext tenant,
            IEnumerable<IEtiquetaRenderer> renderers)
        {
            _context = context;
            _layout = layout;
            _tenant = tenant;

            // Resolvidos por Formato, e não por posição na lista. A ordem de
            // registro no container é detalhe de implementação, e um controller
            // que dependesse dela trocaria html por zpl no dia em que alguém
            // acrescentasse um quarto renderer — sem erro de compilação e sem
            // erro em execução, apenas etiqueta errada na impressora.
            _renderers = renderers.ToDictionary(r => r.Formato, StringComparer.OrdinalIgnoreCase);
        }

        private IEtiquetaRenderer Renderer(string formato)
            => _renderers.TryGetValue(formato, out var renderer)
                ? renderer
                : throw new InvalidOperationException($"Nenhum renderizador de etiqueta para o formato \"{formato}\".");

        // ---------------- modelos ----------------

        /// <summary>
        /// Geometrias disponíveis, com a geometria já calculada.
        ///
        /// A tela mostra colunas de caracteres e linhas por etiqueta justamente
        /// para o operador conferir se o rolo que ele tem na mão é o que o
        /// sistema acha que é. Uma lista de "100×150" sem dizer quantas linhas
        /// aquilo comporta não ajuda ninguém a escolher.
        /// </summary>
        [HttpGet("modelos")]
        public async Task<IActionResult> GetModelos()
        {
            var modelos = await _context.ModelosEtiqueta.AsNoTracking().ToListAsync();

            return Ok(modelos
                .OrderBy(m => m.Tipo)
                .ThenByDescending(m => m.EmpresaId == _tenant.EmpresaId)
                .ThenByDescending(m => m.Padrao)
                .ThenBy(m => m.Id)
                .Select(m => new
                {
                    id = m.Id,
                    nome = m.Nome,
                    tipo = m.Tipo,
                    empresaId = m.EmpresaId,
                    doCatalogoComum = m.EmpresaId == 0,
                    ativo = m.Ativo,
                    padrao = m.Padrao,
                    // Geometria crua: a aba Configurações → Etiquetas edita o modelo.
                    larguraMm = m.LarguraMm,
                    alturaMm = m.AlturaMm,
                    margemMm = m.MargemMm,
                    alturaLinhaMm = m.AlturaLinhaMm,
                    tamanhoFonteMm = m.TamanhoFonteMm,
                    dpi = m.Dpi,
                    dimensao = new EtiquetaDimensao(m).Resumir()
                })
                .ToList());
        }

        /// <summary>
        /// Cria um modelo de etiqueta para a empresa do tenant, validando a
        /// geometria (o rolo físico é em milímetros, e dimensão zero não
        /// imprime nada).
        /// </summary>
        [HttpPost("modelos")]
        public async Task<IActionResult> CriarModelo([FromBody] EtiquetaModeloDto dto)
        {
            var erro = ValidarModelo(dto);
            if (erro != null) return BadRequest(new { message = erro });

            var modelo = new EtiquetaModelo { EmpresaId = _tenant.EmpresaId };
            AplicarModelo(modelo, dto);

            if (dto.Padrao) await DesmarcarPadraoDoTipoAsync(dto.Tipo, null);

            _context.ModelosEtiqueta.Add(modelo);
            await _context.SaveChangesAsync();
            return Ok(modelo);
        }

        [HttpPut("modelos/{id:int}")]
        public async Task<IActionResult> AtualizarModelo(int id, [FromBody] EtiquetaModeloDto dto)
        {
            var erro = ValidarModelo(dto);
            if (erro != null) return BadRequest(new { message = erro });

            var modelo = await _context.ModelosEtiqueta
                .FirstOrDefaultAsync(m => m.Id == id && m.EmpresaId == _tenant.EmpresaId);
            if (modelo == null)
                return NotFound(new { message = "Modelo de etiqueta não encontrado." });

            AplicarModelo(modelo, dto);
            if (dto.Padrao) await DesmarcarPadraoDoTipoAsync(dto.Tipo, id);

            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("modelos/{id:int}")]
        public async Task<IActionResult> ExcluirModelo(int id)
        {
            var modelo = await _context.ModelosEtiqueta
                .FirstOrDefaultAsync(m => m.Id == id && m.EmpresaId == _tenant.EmpresaId);
            if (modelo == null)
                return NotFound(new { message = "Modelo de etiqueta não encontrado." });

            _context.ModelosEtiqueta.Remove(modelo);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        private static string? ValidarModelo(EtiquetaModeloDto dto)
        {
            if (string.IsNullOrWhiteSpace(dto.Nome)) return "Informe o nome do modelo.";
            if (dto.Tipo is not ("Expedicao" or "Produto")) return "Tipo de etiqueta inválido. Use Expedicao ou Produto.";
            if (dto.LarguraMm <= 0 || dto.AlturaMm <= 0) return "Largura e altura devem ser maiores que zero (mm).";
            if (dto.MargemMm < 0) return "A margem não pode ser negativa.";
            if (dto.TamanhoFonteMm <= 0 || dto.AlturaLinhaMm <= 0) return "Tamanho da fonte e altura da linha devem ser maiores que zero.";
            if (dto.Dpi is not (203 or 300)) return "DPI deve ser 203 ou 300.";
            return null;
        }

        private static void AplicarModelo(EtiquetaModelo modelo, EtiquetaModeloDto dto)
        {
            modelo.Nome = dto.Nome.Trim();
            modelo.Tipo = dto.Tipo;
            modelo.LarguraMm = dto.LarguraMm;
            modelo.AlturaMm = dto.AlturaMm;
            modelo.MargemMm = dto.MargemMm;
            modelo.AlturaLinhaMm = dto.AlturaLinhaMm;
            modelo.TamanhoFonteMm = dto.TamanhoFonteMm;
            modelo.Dpi = dto.Dpi;
            modelo.Ativo = dto.Ativo;
            modelo.Padrao = dto.Padrao;
        }

        /// <summary>Só pode existir um modelo padrão por tipo em cada empresa.</summary>
        private async Task DesmarcarPadraoDoTipoAsync(string tipo, int? excetoId)
        {
            var outros = await _context.ModelosEtiqueta
                .Where(m => m.EmpresaId == _tenant.EmpresaId && m.Tipo == tipo && m.Padrao
                    && (!excetoId.HasValue || m.Id != excetoId.Value))
                .ToListAsync();
            foreach (var outro in outros) outro.Padrao = false;
        }

        // ---------------- emissão ----------------

        /// <summary>
        /// Emite etiquetas: uma por item, ou uma de expedição por pedido.
        ///
        /// Idempotente por desenho. Emitir de novo devolve os mesmos trabalhos em
        /// vez de duplicar, porque o custo de duplicar aqui não é um registro a
        /// mais: é uma etiqueta a mais colada na caixa, e o cliente recebe o
        /// item duas vezes sem ninguém ter pedido isso. A tela que chama duas
        /// vezes por clique duplo não pode custar um erro de expedição.
        ///
        /// Reimpressão é outro caminho, com motivo obrigatório - ver
        /// <see cref="Reimprimir"/>.
        /// </summary>
        [HttpPost("etiquetas")]
        public async Task<IActionResult> Emitir([FromBody] EmitirEtiquetasDto dto)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;
            var usuarioId = UsuarioAutenticadoId();

            var tipo = (dto.Tipo ?? string.Empty).Trim();
            if (tipo != TipoExpedicao && tipo != TipoProduto)
                return BadRequest(new { message = "Tipo de etiqueta inválido.", situacao = "tipoInvalido" });

            // Include sem ThenInclude, de propósito. ThenInclude em item de
            // pedido descarta em silêncio o item cujo produto não existe mais, e
            // aqui o efeito seria pior que na conferência: a etiqueta sairia sem
            // a linha do item, e papel já impresso não se corrige recarregando
            // a tela. Os produtos vêm em consulta separada, logo abaixo.
            var pedido = await _context.Pedidos
                .Include(p => p.Cliente)
                .FirstOrDefaultAsync(p => p.Id == dto.PedidoId);
            if (pedido == null) return NotFound();

            if (pedido.EmitirEtiquetas == false)
                return BadRequest(new
                {
                    message = "A emissão de etiquetas está desativada para este pedido.",
                    situacao = "etiquetasDesativadas"
                });

            var modelo = await ResolverModelo(dto.ModeloId, tipo);
            if (modelo == null)
                return BadRequest(new
                {
                    message = dto.ModeloId == null
                        ? $"Nenhum modelo de etiqueta do tipo {tipo} cadastrado."
                        : $"O modelo de etiqueta {dto.ModeloId} não existe, está inativo ou não é do tipo {tipo}.",
                    situacao = "modeloInvalido"
                });

            var dimensao = new EtiquetaDimensao(modelo);
            if (!dimensao.EhUtilizavel)
                return BadRequest(new
                {
                    message = $"O modelo \"{modelo.Nome}\" tem geometria inutilizável (largura, altura, fonte ou DPI zerados).",
                    situacao = "geometriaInvalida",
                    dimensao = dimensao.Resumir()
                });

            if (tipo == TipoExpedicao)
            {
                var itens = await _context.ItensPedido
                    .AsNoTracking()
                    .Where(i => i.PedidoId == pedido.Id)
                    .ToListAsync();

                if (itens.Count == 0)
                    return BadRequest(new { message = "O pedido não tem itens para etiquetar.", situacao = "pedidoSemItens" });

                // Uma etiqueta de expedição não tem nome de produto na linha,
                // então produto ausente não a impede de sair. O que não pode é
                // faltar o endereço - por isso a conferência acontece aqui.
                var enderecoIncompleto =
                    pedido.TipoEntrega != "Retirada"
                    && (string.IsNullOrWhiteSpace(pedido.Logradouro) || string.IsNullOrWhiteSpace(pedido.Cidade));

                if (enderecoIncompleto)
                    return BadRequest(new
                    {
                        message = "O pedido está sem endereço completo. A etiqueta de expedição sairia sem destino.",
                        situacao = "enderecoIncompleto"
                    });

                var peso = itens.Sum(i => i.PesoUnitario * i.Quantidade);

                var job = await CriarOuRecuperar(pedido, itens[0].Id, modelo, tipo, usuarioId);
                if (job == null) return Conflict(new { message = "Já existe uma emissão para este item.", situacao = "duplicado" });

                var contexto = await MontarContexto();
                return RespostaDeEmissao(pedido, new List<ImpressaoJob> { job }, dimensao, _layout.MontarExpedicao(pedido, itens.Count, peso, dimensao, contexto));
            }

            var selecionados = await _context.ItensPedido
                .AsNoTracking()
                .Where(i => i.PedidoId == pedido.Id && (dto.ItemIds == null || dto.ItemIds.Count == 0 || dto.ItemIds.Contains(i.Id)))
                .OrderBy(i => i.Id)
                .ToListAsync();

            if (selecionados.Count == 0)
                return BadRequest(new { message = "Nenhum item do pedido foi encontrado para etiquetar.", situacao = "semItens" });

            var produtos = await ProdutosDosItens(selecionados);

            // Produto ausente é recusa, e a recusa vem antes de qualquer
            // gravação. A alternativa - emitir assim mesmo - produz uma etiqueta
            // com código, preço e peso e sem nome, que é uma etiqueta que o
            // conferente não consegue casar com nada. Melhor não ter etiqueta do
            // que ter etiqueta errada em papel.
            var semProduto = selecionados
                .Where(i => !produtos.ContainsKey(i.ProdutoId))
                .Select(i => new { id = i.Id, produtoId = i.ProdutoId })
                .ToList();

            if (semProduto.Count > 0)
                return BadRequest(new
                {
                    message = $"{semProduto.Count} item(ns) do pedido estão sem produto no cadastro. Corrija o cadastro antes de emitir a etiqueta.",
                    situacao = "produtoInexistente",
                    itens = semProduto
                });

            var novos = new List<ImpressaoJob>();
            foreach (var item in selecionados)
            {
                var job = await CriarOuRecuperar(pedido, item.Id, modelo, tipo, usuarioId);
                if (job != null) novos.Add(job);
            }

            // A resposta carrega uma etiqueta de exemplo - a do primeiro item -
            // para a tela abrir a visualização sem uma segunda ida ao servidor.
            // A emissão de fato são N trabalhos, um por item.
            var referencia = selecionados.First(i => i.Id == novos[0].ItemPedidoId);
            var contextoProduto = await MontarContexto();
            var conteudo = _layout.MontarProduto(pedido, referencia, produtos[referencia.ProdutoId], dimensao, contextoProduto);

            return RespostaDeEmissao(pedido, novos, dimensao, conteudo);
        }

        /// <summary>
        /// Devolve o trabalho novo, ou o já existente quando é repetição.
        /// <c>null</c> quando a corrida de dois cliques perdeu - o índice único
        /// do banco decide, e o teste de integridade é a resposta 409.
        /// </summary>
        private async Task<ImpressaoJob?> CriarOuRecuperar(Pedido pedido, int itemId, EtiquetaModelo modelo, string tipo, int? usuarioId)
        {
            var existente = await _context.TrabalhosImpressao
                .AsNoTracking()
                .FirstOrDefaultAsync(j => j.ItemPedidoId == itemId
                    && j.EtiquetaModeloId == modelo.Id
                    && j.ReimpressaoDeJobId == null
                    && j.Status != StatusCancelado);

            if (existente != null) return existente;

            var job = new ImpressaoJob
            {
                Tipo = tipo,
                PedidoId = pedido.Id,
                ItemPedidoId = itemId,
                EtiquetaModeloId = modelo.Id,
                Status = StatusPendente,
                SolicitadoPorUsuarioId = usuarioId,
                SolicitadoEm = DateTime.UtcNow
            };

            _context.TrabalhosImpressao.Add(job);

            try
            {
                await _context.SaveChangesAsync();
                return job;
            }
            catch (DbUpdateException)
            {
                // Duas telas pedindo a mesma etiqueta ao mesmo tempo. O índice
                // único resolveu; o que sobra é devolver a etiqueta que o outro
                // pedido gravou, e não um erro que a tela leria como "não
                // imprimiu".
                _context.ChangeTracker.Clear();

                var vencedor = await _context.TrabalhosImpressao
                    .AsNoTracking()
                    .FirstOrDefaultAsync(j => j.ItemPedidoId == itemId
                        && j.EtiquetaModeloId == modelo.Id
                        && j.ReimpressaoDeJobId == null
                        && j.Status != StatusCancelado);

                return vencedor;
            }
        }

        private IActionResult RespostaDeEmissao(Pedido pedido, List<ImpressaoJob> jobs, EtiquetaDimensao dimensao, EtiquetaConteudo conteudo)
        {
            return Ok(new
            {
                pedidoId = pedido.Id,
                tipo = jobs[0].Tipo,
                modelo = dimensao.Resumir(),
                conteudo = new
                {
                    codigoBarras = conteudo.CodigoBarras,
                    codigoBarrasCodificavel = conteudo.CodigoBarrasCodificavel,
                    simbolosCodigoBarras = conteudo.CodigoBarrasCodificavel ? CodigoBarras128.Simbolos(conteudo.CodigoBarras) : null,
                    problemas = conteudo.Problemas,
                    alturaEmLinhas = conteudo.AlturaEmLinhas,
                    linhasPorEtiqueta = dimensao.LinhasPorEtiqueta,
                    avisos = conteudo.Avisos,
                    linhas = conteudo.Linhas.Select(l => new { papel = l.Papel.ToString(), texto = l.Texto })
                },
                trabalhos = jobs.Select(ResumirJob)
            });
        }

        /// <summary>
        /// Reimpressão. Sempre com motivo, sempre criando um trabalho novo, e
        /// sempre apontando para o original.
        /// </summary>
        [HttpPost("{id}/reimprimir")]
        public async Task<IActionResult> Reimprimir(int id, [FromBody] ReimprimirEtiquetaDto dto)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;
            var usuarioId = UsuarioAutenticadoId();

            var motivo = (dto.Motivo ?? string.Empty).Trim();
            if (motivo.Length < 3)
                return BadRequest(new
                {
                    message = "Reimpressão exige motivo.",
                    situacao = "motivoObrigatorio"
                });

            var original = await _context.TrabalhosImpressao.FirstOrDefaultAsync(j => j.Id == id);
            if (original == null) return NotFound();

            // Rastreado de propósito, e não AsNoTracking. A reimpressão nasce
            // como trabalho novo, e o trabalho novo precisa da navegação para o
            // modelo preenchida - senão a resposta sai com "modeloNome" vazio e
            // a fila mostra "modelo 2" no lugar do nome escolhido. Mas um objeto
            // de modelo solto (fora do rastreamento) ligado a uma entidade nova e
            // interpretado pelo EF como "grave este modelo também", e o
            // SaveChanges tenta inserir um segundo modelo de etiqueta.
            var modelo = await _context.ModelosEtiqueta.FirstOrDefaultAsync(m => m.Id == original.EtiquetaModeloId);
            if (modelo == null) return BadRequest(new { message = "O modelo de etiqueta desta etiqueta não existe mais.", situacao = "modeloInvalido" });

            var job = new ImpressaoJob
            {
                Tipo = original.Tipo,
                PedidoId = original.PedidoId,
                ItemPedidoId = original.ItemPedidoId,
                EtiquetaModeloId = original.EtiquetaModeloId,
                EtiquetaModelo = modelo,
                Status = StatusPendente,
                ReimpressaoDeJobId = original.Id,
                ReimpressaoMotivo = motivo,
                SolicitadoPorUsuarioId = usuarioId,
                SolicitadoEm = DateTime.UtcNow
            };

            _context.TrabalhosImpressao.Add(job);
            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        // ---------------- fila ----------------

        [HttpGet]
        public async Task<IActionResult> Listar(
            [FromQuery] string? status = null,
            [FromQuery] int? pedidoId = null,
            [FromQuery] int? modeloId = null,
            [FromQuery] int take = 100)
        {
            // O Include é o que faz "modeloNome" existir em ResumirJob. Sem ele a
            // fila sai com o nome vazio, e a busca da tela - que filtra por esse
            // nome - deixa de encontrar qualquer trabalho.
            var consulta = _context.TrabalhosImpressao
                .AsNoTracking()
                .Include(j => j.EtiquetaModelo)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(status))
                consulta = consulta.Where(j => j.Status == status);
            if (pedidoId.HasValue)
                consulta = consulta.Where(j => j.PedidoId == pedidoId.Value);
            if (modeloId.HasValue)
                consulta = consulta.Where(j => j.EtiquetaModeloId == modeloId.Value);

            var jobs = await consulta
                .OrderByDescending(j => j.Id)
                .Take(Math.Clamp(take, 1, 500))
                .ToListAsync();

            var totais = await _context.TrabalhosImpressao
                .AsNoTracking()
                .GroupBy(j => j.Status)
                .Select(g => new { status = g.Key, quantidade = g.Count() })
                .ToListAsync();

            return Ok(new
            {
                totais = totais.ToDictionary(t => t.status, t => t.quantidade),
                trabalhos = jobs.Select(ResumirJob)
            });
        }

        /// <summary>
        /// O que já saiu para este pedido.
        ///
        /// É o que a conferência consulta antes de fechar: um pedido com item
        /// conferido e sem etiqueta emitida é um pedido pronto para despachar
        /// sem etiqueta, e isso precisa aparecer, não ficar em um relatório que
        /// ninguém abre.
        /// </summary>
        [HttpGet("pedido/{pedidoId}")]
        public async Task<IActionResult> DoPedido(int pedidoId)
        {
            var jobs = await _context.TrabalhosImpressao
                .AsNoTracking()
                .Include(j => j.EtiquetaModelo)
                .Where(j => j.PedidoId == pedidoId)
                .OrderBy(j => j.Id)
                .ToListAsync();

            return Ok(jobs.Select(ResumirJob));
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> Obter(int id)
        {
            var job = await _context.TrabalhosImpressao
                .AsNoTracking()
                .Include(j => j.EtiquetaModelo)
                .FirstOrDefaultAsync(j => j.Id == id);
            if (job == null) return NotFound();
            return Ok(ResumirJob(job));
        }

        // ---------------- conteúdo ----------------

        /// <summary>
        /// Conteúdo e geometria da etiqueta, com o código de barras já medido.
        ///
        /// O <c>simbolosCodigoBarras</c> é a sequência de larguras em módulos.
        /// O desenho no navegador é trabalho da interface; a conta é do
        /// servidor. Se a interface desenhasse as barras, haveria duas
        /// implementações do Code 128 no projeto e a errada seria a que o
        /// conferente está olhando na hora de bipar.
        /// </summary>
        [HttpGet("{id}/conteudo")]
        public async Task<IActionResult> Conteudo(int id)
        {
            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            var modelo = job.EtiquetaModelo;
            if (modelo == null) return BadRequest(new { message = "O modelo de etiqueta não existe mais.", situacao = "modeloInvalido" });

            var dimensao = new EtiquetaDimensao(modelo);
            if (!dimensao.EhUtilizavel)
                return BadRequest(new { message = "O modelo de etiqueta tem geometria inutilizável.", situacao = "geometriaInvalida" });

            var conteudo = await MontarConteudo(job, dimensao);
            if (conteudo == null) return StatusCode(500, new { message = "O item desta etiqueta não existe mais.", situacao = "itemInexistente" });

            return Ok(new
            {
                trabalho = ResumirJob(job),
                modelo = dimensao.Resumir(),
                contexto = await MontarContexto(),
                conteudo = new
                {
                    tipo = conteudo.Tipo,
                    codigoBarras = conteudo.CodigoBarras,
                    codigoBarrasCodificavel = conteudo.CodigoBarrasCodificavel,
                    simbolosCodigoBarras = conteudo.CodigoBarrasCodificavel ? CodigoBarras128.Simbolos(conteudo.CodigoBarras) : null,
                    problemas = conteudo.Problemas,
                    alturaEmLinhas = conteudo.AlturaEmLinhas,
                    linhasPorEtiqueta = dimensao.LinhasPorEtiqueta,
                    estouraFolga = conteudo.AlturaEmLinhas > dimensao.LinhasPorEtiqueta,
                    avisos = conteudo.Avisos,
                    linhas = conteudo.Linhas.Select(l => new { papel = l.Papel.ToString(), texto = l.Texto })
                }
            });
        }

        /// <summary>
        /// HTML da etiqueta, para a tela de impressão.
        ///
        /// Autenticado como qualquer rota: a etiqueta tem o endereço do cliente
        /// e o telefone da loja, e colocar isso numa URL sem autenticação
        /// transformaria a impressão em vazamento. A tela busca este HTML com o
        /// cabeçalho de autenticação e o entrega ao <c>iframe</c> por
        /// <c>srcdoc</c> - que é o que funciona com cabeçalho, já que a
        /// requisição do iframe não carregaria token nenhum.
        /// </summary>
        [HttpGet("{id}/html")]
        public async Task<IActionResult> Html(int id)
        {
            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            var modelo = job.EtiquetaModelo;
            if (modelo == null) return BadRequest(new { message = "O modelo de etiqueta não existe mais.", situacao = "modeloInvalido" });

            var dimensao = new EtiquetaDimensao(modelo);
            if (!dimensao.EhUtilizavel)
                return BadRequest(new { message = "O modelo de etiqueta tem geometria inutilizável.", situacao = "geometriaInvalida" });

            var conteudo = await MontarConteudo(job, dimensao);
            if (conteudo == null) return StatusCode(500, new { message = "O item desta etiqueta não existe mais.", situacao = "itemInexistente" });

            var html = (string)Renderer("html").Render(dimensao, conteudo, await MontarContexto());
            return Content(html, "text/html; charset=utf-8");
        }

        /// <summary>
        /// Payload ESC/POS em Base64, para o agente escrever na térmica.
        ///
        /// O agente manda o byte cru, e Base64 é o transporte: JSON não carrega
        /// byte, e a alternativa de mandar array de números dobra o tamanho de
        /// toda etiqueta da fila.
        /// </summary>
        [HttpGet("{id}/escpos")]
        public async Task<IActionResult> EscPos(int id)
        {
            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            var modelo = job.EtiquetaModelo;
            if (modelo == null) return BadRequest(new { message = "O modelo de etiqueta não existe mais.", situacao = "modeloInvalido" });

            var dimensao = new EtiquetaDimensao(modelo);
            var conteudo = await MontarConteudo(job, dimensao);
            if (conteudo == null) return StatusCode(500, new { message = "O item desta etiqueta não existe mais.", situacao = "itemInexistente" });

            var bytes = (byte[])Renderer("escpos").Render(dimensao, conteudo, await MontarContexto());
            return Ok(new { formato = "escpos", base64 = Convert.ToBase64String(bytes), bytes = bytes.Length });
        }

        [HttpGet("{id}/zpl")]
        public async Task<IActionResult> Zpl(int id)
        {
            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            var modelo = job.EtiquetaModelo;
            if (modelo == null) return BadRequest(new { message = "O modelo de etiqueta não existe mais.", situacao = "modeloInvalido" });

            var dimensao = new EtiquetaDimensao(modelo);
            var conteudo = await MontarConteudo(job, dimensao);
            if (conteudo == null) return StatusCode(500, new { message = "O item desta etiqueta não existe mais.", situacao = "itemInexistente" });

            return Content((string)Renderer("zpl").Render(dimensao, conteudo, await MontarContexto()), "text/plain; charset=utf-8");
        }

        // ---------------- transições ----------------

        /// <summary>
        /// Confirmação do operador de que a etiqueta saiu.
        ///
        /// Isto é uma declaração, não uma leitura da impressora: o sistema não
        /// tem como saber se o papel saiu do rolo. Por isso o registro guarda o
        /// canal - "Tela" - e a tela deixa isso explícito. O que o sistema
        /// garante é o resto: que ninguém mais imprima a mesma etiqueta sem
        /// querer, e que a fila não a reenvie depois de marcada.
        /// </summary>
        [HttpPost("{id}/confirmar-impressao")]
        public async Task<IActionResult> ConfirmarImpressao(int id)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;

            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            if (job.Status == StatusImpresso)
                return Ok(ResumirJob(job));

            if (job.Status == StatusCancelado)
                return BadRequest(new { message = "Este trabalho foi cancelado.", situacao = "cancelado" });

            job.Status = StatusImpresso;
            job.Canal = "Tela";
            job.ConcluidoEm = DateTime.UtcNow;
            job.ErroMensagem = null;

            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        [HttpPost("{id}/cancelar")]
        public async Task<IActionResult> Cancelar(int id)
        {
            var semAutor = ExigirAutor();
            if (semAutor != null) return semAutor;

            var job = await CarregarTrabalho(id);
            if (job == null) return NotFound();

            if (job.Status == StatusImpresso)
                return BadRequest(new
                {
                    message = "Esta etiqueta já foi impressa e não pode ser cancelada - a saída já aconteceu.",
                    situacao = "jaImpresso"
                });

            job.Status = StatusCancelado;
            job.ConcluidoEm = DateTime.UtcNow;
            job.Canal = "Tela";

            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        // ---------------- agente ----------------

        /// <summary>
        /// O agente puxa o próximo trabalho. Transição Pendente → Processando,
        /// protegida pelo token de concorrência.
        ///
        /// "Achar um pendente e marcar" em dois passos tem janela: dois agentes
        /// leem o mesmo pendente e os dois imprimem. Aqui a leitura e a marcação
        /// são o mesmo <c>SaveChanges</c>, e o perdedor da corrida recebe 409 em
        /// vez de uma segunda etiqueta.
        /// </summary>
        [HttpPost("{id}/reivindicar")]
        public async Task<IActionResult> Reivindicar(int id, [FromBody] ReivindicarTrabalhoDto? dto = null)
        {
            var job = await CarregarTrabalho(id);

            if (job == null) return NotFound();

            if (job.Status == StatusProcessando)
                return Conflict(new { message = "Outro agente já pegou este trabalho.", situacao = "jaProcessando" });

            if (job.Status != StatusPendente)
                return BadRequest(new { message = $"Este trabalho está {job.Status} e não pode ser pego.", situacao = "statusInvalido" });

            job.Status = StatusProcessando;
            job.IniciadoEm = DateTime.UtcNow;
            job.Tentativas++;

            // Se o agente não disse qual impressora, grava a configurada na
            // empresa para o tipo de etiqueta deste trabalho.
            if (!string.IsNullOrWhiteSpace(dto?.Impressora))
            {
                job.Impressora = dto!.Impressora!.Trim();
            }
            else
            {
                var config = await _context.ConfiguracoesSistema.AsNoTracking().FirstOrDefaultAsync();
                job.Impressora = job.Tipo == TipoExpedicao
                    ? (config?.ImpressoraExpedicao ?? string.Empty)
                    : (config?.ImpressoraProduto ?? string.Empty);
            }

            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        /// <summary>
        /// O agente registra o resultado: saiu da impressora.
        ///
        /// Grava <c>Canal = "Agente"</c>, que é diferente do
        /// <c>"Tela"</c> de <c>ConfirmarImpressao</c> porque a origem da
        /// informação é diferente. O agente viu o papel sair; o operador está
        /// declarando que saiu. No registro do pedido, a diferença entre os dois
        /// é a diferença entre uma confirmação e uma declaração.
        ///
        /// Repetir a chamada não erra: quem já está impresso recebe o mesmo
        /// resumo, e não 400. Um agente que reconecta depois de imprimir não
        /// pode transformar um sucesso já registrado em erro de fila.
        /// </summary>
        [HttpPost("{id}/concluir")]
        public async Task<IActionResult> Concluir(int id, [FromBody] ConcluirImpressaoDto? dto = null)
        {
            var job = await CarregarTrabalho(id);

            if (job == null) return NotFound();

            if (job.Status == StatusImpresso)
                return Ok(ResumirJob(job));

            if (job.Status != StatusProcessando)
                return BadRequest(new { message = $"Este trabalho está {job.Status} e não está em impressão.", situacao = "statusInvalido" });

            job.Status = StatusImpresso;
            job.ConcluidoEm = DateTime.UtcNow;
            job.Canal = "Agente";
            job.ErroMensagem = null;

            // Se não veio impressora no body, mantém a que foi definida ao reivindicar
            // (ou preenche com a configurada se ainda não houver)
            if (!string.IsNullOrWhiteSpace(dto?.Impressora))
            {
                job.Impressora = dto!.Impressora!.Trim();
            }
            else if (string.IsNullOrWhiteSpace(job.Impressora))
            {
                var config = await _context.ConfiguracoesSistema.AsNoTracking().FirstOrDefaultAsync();
                job.Impressora = job.Tipo == TipoExpedicao
                    ? (config?.ImpressoraExpedicao ?? string.Empty)
                    : (config?.ImpressoraProduto ?? string.Empty);
            }

            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        /// <summary>
        /// O agente registra a falha, com o texto que a impressora devolveu.
        ///
        /// A mensagem vai para o trabalho porque a fila precisa responder "por
        /// que este papel não saiu" sem depender de log. O trabalho não volta
        /// para <c>Pendente</c>: reprocessar automático reentraria em laço com
        /// uma impressora fora do papel, e quem tenta de novo é o operador.
        ///
        /// <c>Reimprimir</c> aceita um trabalho com este status e cria um novo,
        /// então o caminho de recuperação existe no servidor. Na interface
        /// ele ainda não aparece para <c>Erro</c> - o formulário de
        /// reimpressão é só para <c>Impresso</c>. Hoje isso não trava ninguém,
        /// porque nenhum caminho da tela produz <c>Erro</c>: este estado só o
        /// agente escreve, e o agente ainda não existe. Vai aparecer junto com
        /// ele.
        ///
        /// Aceita <c>Pendente</c> além de <c>Processando</c> porque a falha pode
        /// vir antes de a impressão começar: é o que o agente faz quando nem
        /// chegou a abrir o arquivo de etiqueta.
        /// </summary>
        [HttpPost("{id}/falhar")]
        public async Task<IActionResult> Falhar(int id, [FromBody] FalharImpressaoDto dto)
        {
            var job = await CarregarTrabalho(id);

            if (job == null) return NotFound();

            if (job.Status != StatusProcessando && job.Status != StatusPendente)
                return BadRequest(new { message = $"Este trabalho está {job.Status}.", situacao = "statusInvalido" });

            job.Status = StatusErro;
            job.ConcluidoEm = DateTime.UtcNow;
            job.Canal = "Agente";
            job.ErroMensagem = (dto.Erro ?? string.Empty).Trim();

            var gravacao = await SalvarAsync();
            if (gravacao is not NoContentResult) return gravacao;

            return Ok(ResumirJob(job));
        }

        // ---------------- apoio ----------------

        private async Task<ImpressaoJob?> CarregarTrabalho(int id)
            => await _context.TrabalhosImpressao
                .Include(j => j.EtiquetaModelo)
                .FirstOrDefaultAsync(j => j.Id == id);

        /// <summary>
        /// Monta o conteúdo do trabalho.
        ///
        /// <c>null</c> quando o item não existe mais - a etiqueta não tem como
        /// ser montada, e devolver 500 com <c>itemInexistente</c> é melhor do
        /// que devolver uma etiqueta em branco que sai do mesmo jeito.
        /// </summary>
        private async Task<EtiquetaConteudo?> MontarConteudo(ImpressaoJob job, EtiquetaDimensao dimensao)
        {
            var pedido = await _context.Pedidos
                .AsNoTracking()
                .Include(p => p.Cliente)
                .FirstOrDefaultAsync(p => p.Id == job.PedidoId);
            if (pedido == null) return null;

            if (job.Tipo == TipoExpedicao)
            {
                var itens = await _context.ItensPedido
                    .AsNoTracking()
                    .Where(i => i.PedidoId == pedido.Id)
                    .ToListAsync();
                if (itens.Count == 0) return null;

                var contextoExpedicao = await MontarContexto();
                return _layout.MontarExpedicao(pedido, itens.Count, itens.Sum(i => i.PesoUnitario * i.Quantidade), dimensao, contextoExpedicao);
            }

            var item = await _context.ItensPedido
                .AsNoTracking()
                .FirstOrDefaultAsync(i => i.Id == job.ItemPedidoId && i.PedidoId == pedido.Id);
            if (item == null) return null;

            var produto = await _context.Produtos
                .AsNoTracking()
                .Include(p => p.Marca)
                .FirstOrDefaultAsync(p => p.Id == item.ProdutoId);

            var contextoProduto = await MontarContexto();
            return _layout.MontarProduto(pedido, item, produto, dimensao, contextoProduto);
        }

        private async Task<EtiquetaContexto> MontarContexto()
        {
            var config = await _context.ConfiguracoesSistema.AsNoTracking().FirstOrDefaultAsync();
            return new EtiquetaContexto
            {
                NomeEmpresa = config?.NomeEmpresa ?? string.Empty,
                Telefone = config?.Telefone ?? string.Empty,
                CorPrincipal = config?.CorPrincipal,
                CorCodigoBarras = "#000000",
                DataHora = DateTime.Now.ToString("dd/MM/yyyy HH:mm"),
                EtiquetaExpedicaoCampos = config?.EtiquetaExpedicaoCampos,
                EtiquetaProdutoCampos = config?.EtiquetaProdutoCampos
            };
        }

        /// <summary>
        /// Modelo pedido, ou o padrão do tipo. O da loja tem precedência sobre o
        /// catálogo comum, e o tipo precisa casar.
        /// </summary>
        private async Task<EtiquetaModelo?> ResolverModelo(int? modeloId, string tipo)
        {
            if (modeloId.HasValue)
            {
                return await _context.ModelosEtiqueta
                    .AsNoTracking()
                    .FirstOrDefaultAsync(m => m.Id == modeloId.Value && m.Ativo && m.Tipo == tipo);
            }

            return await _context.ModelosEtiqueta
                    .AsNoTracking()
                    .Where(m => m.Ativo && m.Tipo == tipo)
                    .OrderByDescending(m => m.EmpresaId == _tenant.EmpresaId)
                    .ThenByDescending(m => m.Padrao)
                    .FirstOrDefaultAsync();
        }

        /// <summary>
        /// Produtos dos itens, em consulta separada.
        ///
        /// Mesmo motivo do <see cref="PedidosController"/>: incluir o produto
        /// aninhado faz o EF descartar o item cujo produto sumiu, em silêncio.
        /// </summary>
        private async Task<Dictionary<int, Produto>> ProdutosDosItens(IEnumerable<ItemPedido> itens)
        {
            var ids = itens.Select(i => i.ProdutoId).Distinct().ToList();
            if (ids.Count == 0) return new();

            var produtos = await _context.Produtos
                .AsNoTracking()
                .Include(p => p.Marca)
                .Where(p => ids.Contains(p.Id))
                .ToListAsync();

            return produtos.ToDictionary(p => p.Id);
        }

        private IActionResult? ExigirAutor()
        {
            var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

            return int.TryParse(raw, out _)
                ? null
                : Unauthorized(new { message = "Não foi possível identificar o usuário do token." });
        }

        private int? UsuarioAutenticadoId()
        {
            var raw = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                ?? User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
            return int.TryParse(raw, out var id) ? id : null;
        }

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
                    message = "Outro trabalho de impressão alterou este registro agora. Recarregue a fila."
                });
            }
        }

        private object ResumirJob(ImpressaoJob job) => new
        {
            id = job.Id,
            tipo = job.Tipo,
            status = job.Status,
            pedidoId = job.PedidoId,
            itemPedidoId = job.ItemPedidoId,
            etiquetaModeloId = job.EtiquetaModeloId,
            modeloNome = job.EtiquetaModelo?.Nome,
            tentativas = job.Tentativas,
            impressora = job.Impressora,
            erro = job.ErroMensagem,
            reimpressao = job.ReimpressaoDeJobId.HasValue,
            reimpressaoDeJobId = job.ReimpressaoDeJobId,
            reimpressaoMotivo = job.ReimpressaoMotivo,
            solicitadoPorUsuarioId = job.SolicitadoPorUsuarioId,
            solicitadoEm = job.SolicitadoEm,
            iniciadoEm = job.IniciadoEm,
            concluidoEm = job.ConcluidoEm,
            canal = job.Canal
        };
    }
}
