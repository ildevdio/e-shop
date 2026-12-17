using Microsoft.EntityFrameworkCore;

using FocusEshop.Api.Data;
using FocusEshop.Api.Models;

namespace FocusEshop.Api.Services
{
    /// <summary>
    /// Política de privacidade padrão da plataforma (LGPD arts. 9º e 18º).
    /// </summary>
    public static class PoliticaPadrao
    {
        /// <summary>Versão do template — sobe quando o texto base muda.</summary>
        public const string Versao = "2.0";

        /// <summary>
        /// Texto base do aviso de privacidade. Placeholders:
        /// {EmpresaNome}, {EmpresaContato}, {EncarregadoNome}, {EncarregadoEmail}, {EncarregadoTelefone}
        /// </summary>
        public const string TextoBase = @"Aviso de Privacidade — {EmpresaNome}

1. Controlador dos Dados
{EmpresaNome}, inscrita no CNPJ sob o nº {EmpresaCNPJ}, com sede em {EmpresaEndereco}, é a controladora dos seus dados pessoais.
Contato do controlador: {EmpresaContato}.

2. Encarregado pelo Tratamento (DPO) — Art. 41 LGPD
Nome: {EncarregadoNome}
E-mail: {EncarregadoEmail}
Telefone: {EncarregadoTelefone}

3. Quais Dados Coletamos
• Dados de identificação: nome, CPF/CNPJ, telefone, e-mail, endereço.
• Dados de pedido: produtos, quantidades, valores, forma de pagamento, endereço de entrega.
• Dados de navegação: IP, navegador, páginas visitadas, tempo de permanência (cookies analíticos, se autorizados).

4. Finalidades e Bases Legais — Art. 7º LGPD
• Execução de contrato (pedido, entrega, pagamento) — Art. 7º, V.
• Cumprimento de obrigação legal (notas fiscais, registros contábeis) — Art. 7º, II.
• Legítimo interesse (melhoria da loja, prevenção de fraude) — Art. 7º, IX.
• Consentimento (cookies analíticos/marketing, comunicações promocionais) — Art. 7º, I.

5. Compartilhamento
• Transportadoras e Correios (entrega).
• Meios de pagamento (Mercado Pago, bancos) — apenas dados necessários à cobrança.
• Órgãos públicos (notas fiscais, auditoria) — quando exigido por lei.
• Provedores de nuvem e analytics (Google, Meta) — apenas se você autorizar cookies.

6. Retenção — Art. 16 LGPD
• Dados de cadastro e pedidos: 5 anos após última compra (obrigação fiscal/contábil).
• Cookies analíticos/marketing: conforme sua escolha no banner (máx. 1 ano).
• Logs de acesso: 6 meses (segurança e prevenção de fraude).

7. Seus Direitos — Art. 18 LGPD
• Confirmação e acesso aos dados.
• Correção de dados incompletos/inexatos.
• Anonimização, bloqueio ou eliminação de dados desnecessários/excessivos.
• Portabilidade dos dados a outro fornecedor.
• Eliminação dos dados tratados com consentimento (exceto hipóteses do art. 16).
• Informação sobre compartilhamento e possibilidade de não consentir.
• Revogação do consentimento a qualquer momento.

8. Como Exercer Seus Direitos
Abra uma solicitação no painel do cliente ou envie e-mail para {EncarregadoEmail}. Responderemos em até 15 dias (Art. 19º, II LGPD).

9. Segurança
Criptografia em trânsito (TLS 1.2+), acesso restrito por função, logs de auditoria.

10. Alterações neste Aviso
Versão {Versao} — {DataAtualizacao}. Mudanças de finalidade exigem novo consentimento (art. 8º §6º).

— {EmpresaNome}";

        /// <summary>
        /// Preenche o template com os dados da loja.
        /// </summary>
        public static string MontarTexto(ConfiguracaoSistema config)
        {
            var texto = TextoBase
                .Replace("{EmpresaNome}", config.NomeEmpresa ?? "")
                .Replace("{EmpresaCNPJ}", !string.IsNullOrWhiteSpace(config.Cnpj) ? MascararCnpj(config.Cnpj) : "")
                .Replace("{EmpresaEndereco}", MontarEndereco(config))
                .Replace("{EmpresaContato}", config.Telefone ?? config.SmtpEmailRemetente ?? "")
                .Replace("{EncarregadoNome}", config.SmtpNomeRemetente ?? "")
                .Replace("{EncarregadoEmail}", config.SmtpEmailRemetente ?? "")
                .Replace("{EncarregadoTelefone}", config.Telefone ?? "")
                .Replace("{Versao}", Versao)
                .Replace("{DataAtualizacao}", DateTime.UtcNow.ToString("dd/MM/yyyy", System.Globalization.CultureInfo.InvariantCulture));

            return texto;
        }

        private static string MascararCnpj(string cnpj)
        {
            var d = cnpj.Replace("\\D", "").Trim();
            if (d.Length != 14) return cnpj;
            return $"{d.Substring(0, 2)}.{d.Substring(2, 3)}.{d.Substring(5, 3)}/{d.Substring(8, 4)}-{d.Substring(12, 2)}";
        }

        private static string MontarEndereco(ConfiguracaoSistema c)
        {
            var partes = new List<string>();
            if (!string.IsNullOrWhiteSpace(c.Logradouro)) partes.Add($"{c.Logradouro}, {c.Numero}");
            if (!string.IsNullOrWhiteSpace(c.Bairro)) partes.Add(c.Bairro);
            if (!string.IsNullOrWhiteSpace(c.Cidade)) partes.Add(c.Cidade);
            if (!string.IsNullOrWhiteSpace(c.Estado)) partes.Add(c.Estado);
            if (!string.IsNullOrWhiteSpace(c.Cep)) partes.Add($"CEP {c.Cep}");
            return string.Join(" ", partes);
        }
    }
    /// <summary>
    /// Vocabulário controlado de LGPD. O frontend pode exibir esses rótulos,
    /// mas nunca escolher o valor: nome e base legal chega do servidor ou não
    /// chega. Uma base legal escrita em campo livre na tela de cadastro é o
    /// lugar onde o art. 7º costuma ser perdido em silêncio, e um relatório de
    /// operações que diz "finalidade: indefinida" não serve para provar nada.
    /// </summary>
    public static class Lgpd
    {
        /// <summary>
        /// Art. 19º, II: declaração clara e completa em no máximo 15 dias,
        /// contados da data do requerimento do titular. O art. 19º, I ressalva o
        /// formato simplificado, que é imediato - mas o prazo que precisa ser
        /// guardado é o do II, porque é esse que vence.
        /// </summary>
        public const int PrazoRespostaDias = 15;

        public static readonly string[] Finalidades =
        {
            "ExecucaoDePedido",
            "ComunicacaoDePedido",
            "CadastroDeCliente",
            "DivulgacaoEServicos"
        };

        /// <summary>
        /// Art. 7º, I a X. Só as hipóteses que este sistema realmente usa hoje
        /// entram na lista; as demais (administração pública, pesquisa por
        /// órgão público, proteção da vida, tutela da saúde) não descrevem
        /// nenhum tratamento existente aqui, e listá-las seria sugerir uma
        /// cobertura que o produto não tem.
        /// </summary>
        public static readonly string[] BasesLegais =
        {
            "Consentimento",
            "ExecucaoDeContrato",
            "ObrigacaoLegal",
            "LegitimoInteresse"
        };

        public static readonly string[] TiposSolicitacao =
        {
            "Acesso",
            "Portabilidade",
            "Correcao",
            "Eliminacao",
            "Anonimizacao",
            "RevogacaoDeConsentimento",
            "Informacao"
        };

        public static readonly string[] Situacoes = { "Aberta", "EmAndamento", "Atendida", "Recusada" };

        public static bool Contem(string[] lista, string? valor) =>
            valor != null && Array.Exists(lista, x => x == valor);
    }

    // -------------------------------------------------------------------
    // Entradas
    // -------------------------------------------------------------------

    public class RegistrarConsentimentoDto
    {
        public int? ClienteId { get; set; }
        public int? PedidoId { get; set; }
        public string? CpfCnpj { get; set; }
        public string Finalidade { get; set; } = string.Empty;
        public string BaseLegal { get; set; } = "Consentimento";
        public string VersaoPolitica { get; set; } = string.Empty;
        public string Origem { get; set; } = "Loja";
        /// <summary>
        /// Tem de vir verdadeiro. Guardar "não" seria registrar uma recusa como
        /// se fosse aceite, e o ônus da prova é nosso (art. 8º, §2º).
        /// </summary>
        public bool Aceito { get; set; }
    }

    public class RegistrarSolicitacaoDto
    {
        public int ClienteId { get; set; }
        public string Tipo { get; set; } = "Acesso";
        public string? Descricao { get; set; }
        public string Origem { get; set; } = "Loja";
    }

    public class AtenderSolicitacaoDto
    {
        public string Situacao { get; set; } = "Atendida";
        public string? Resposta { get; set; }
    }

    /// <summary>
    /// Fotografia completa do que o sistema tem sobre um titular. Montada por
    /// projeção explícita, e não devolvendo a entidade: o art. 18º, II e V pedem
    /// acesso e portabilidade em formato legível por máquina, e o grafo de
    /// navegação do EF nesse modelo é circular (Cliente -> Pedido -> Cliente).
    /// Devolver entidade daria um arquivo com id's cruzados e sem o endereço de
    /// entrega, que é justamente o que o titular quer ver.
    /// </summary>
    public class ExportacaoTitular
    {
        public DateTime GeradoEm { get; set; } = DateTime.UtcNow;
        public object Cliente { get; set; } = null!;
        public List<object> Contatos { get; set; } = new();
        public List<object> Pedidos { get; set; } = new();
        public List<object> Consentimentos { get; set; } = new();
        public List<object> Solicitacoes { get; set; } = new();
        public List<object> Conversas { get; set; } = new();
    }

    /// <summary>
    /// O que a anonimização conseguiu apagar, e o que ficou. O art. 16º obriga
    /// o controlador a conservar dados em três situações, entre elas o
    /// cumprimento de obrigação legal ou regulatória - e no Brasil, o registro
    /// comercial e fiscal não é o que se apaga. Por isso o desfecho é
    /// anonimização e não <c>Remove</c>: some o endereço, o nome, o telefone e o
    /// CPF, e preserva valores, datas e status que são a prova contábil.
    /// </summary>
    public class ResultadoAnonimizacao
    {
        public int ClienteId { get; set; }
        public int PedidosAnonimizados { get; set; }
        public int ContatosRemovidos { get; set; }
        public int ConsentimentosRevogados { get; set; }
        public int SolicitacaoId { get; set; }
    }

    public interface IPrivacidadeService
    {
        Task<PoliticaPrivacidade> ObterPoliticaAsync();
        Task<Consentimento> RegistrarConsentimentoAsync(RegistrarConsentimentoDto dto);
        Task<int> RevogarConsentimentoAsync(int clienteId, string finalidade);
        Task<List<Consentimento>> ListarConsentimentosAsync(int clienteId);
        Task<ExportacaoTitular> ExportarAsync(int clienteId);
        Task<SolicitacaoTitular> RegistrarSolicitacaoAsync(RegistrarSolicitacaoDto dto);
        Task<List<SolicitacaoTitular>> ListarSolicitacoesAsync(string? situacao);
        Task<SolicitacaoTitular> AtenderSolicitacaoAsync(int id, AtenderSolicitacaoDto dto, int? usuarioId);
        Task<ResultadoAnonimizacao> AnonimizarAsync(int clienteId, int usuarioId);
    }

    public class PrivacidadeService : IPrivacidadeService
    {
        private readonly AppDbContext _context;

        public PrivacidadeService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<PoliticaPrivacidade> ObterPoliticaAsync()
        {
            // Política padrão da plataforma — não editável pelo lojista.
            // O texto vem do template PoliticaPadrao preenchido com dados da ConfiguracaoSistema.
            var config = await _context.ConfiguracoesSistema.FirstOrDefaultAsync();
            if (config == null)
            {
                // Fallback mínimo se não houver configuração
                return new PoliticaPrivacidade
                {
                    Versao = PoliticaPadrao.Versao,
                    Texto = PoliticaPadrao.TextoBase.Replace("""{Versao}""", PoliticaPadrao.Versao),
                    AtualizadoEm = DateTime.UtcNow
                };
            }

            return new PoliticaPrivacidade
            {
                Versao = PoliticaPadrao.Versao,
                Texto = PoliticaPadrao.MontarTexto(config),
                ControladorNome = config.NomeEmpresa,
                ControladorContato = config.Telefone ?? config.SmtpEmailRemetente,
                EncarregadoNome = config.SmtpNomeRemetente,
                EncarregadoEmail = config.SmtpEmailRemetente,
                EncarregadoTelefone = config.Telefone,
                AtualizadoEm = DateTime.UtcNow
            };
        }

        /// <summary>
        /// Salva o aviso de privacidade da filial.
        ///
        /// O texto só pode mudar junto com a versão. Isso não é burocracia de
        /// versionamento: o art. 8º, §4º diz que o consentimento vale para as
        /// finalidades informadas, e o art. 8º, §6º exige novo consentimento
        /// quando o tratamento muda de finalidade. Se o texto mudasse mantendo a
        /// versão, os <c>Consentimento.VersaoPolitica</c> antigos continuariam
        /// apontando para uma versão que nunca existiu - e a prova do aceite
        /// passaria a ser falsa sem que ninguém percebesse.
        ///
        /// Por isso texto diferente com a mesma versão é recusado com 409.
        /// </summary>

        /// <summary>
        /// Registra o aceite (art. 8º). O que é recusado aqui:
        ///
        /// - aceite com <c>Aceito == false</c>: não há manifestação de vontade
        ///   a provar;
        /// - finalidade ou base legal fora do vocabulário controlado;
        /// - versão diferente da política vigente. É o art. 8º, §6º na prática:
        ///   o texto mudou, o aceite anterior morreu, e o titular precisa ler o
        ///   novo antes de aceitar de novo. Devolver 409 força o front a recarregar
        ///   a política em vez de aceitar no escuro;
        /// - pedido de outro cliente, quando os dois ids vêm juntos.
        /// </summary>
        public async Task<Consentimento> RegistrarConsentimentoAsync(RegistrarConsentimentoDto dto)
        {
            if (!dto.Aceito)
                throw new RegraDeNegocioException(400, "O consentimento precisa ser aceito explicitamente para ser registrado.");

            if (!Lgpd.Contem(Lgpd.Finalidades, dto.Finalidade))
                throw new RegraDeNegocioException(400,
                    $"Finalidade inválida. Use uma destas: {string.Join(", ", Lgpd.Finalidades)}.");

            if (!Lgpd.Contem(Lgpd.BasesLegais, dto.BaseLegal))
                throw new RegraDeNegocioException(400,
                    $"Base legal inválida. Use uma destas: {string.Join(", ", Lgpd.BasesLegais)}.");

            var politica = await ObterPoliticaAsync();
            if (politica == null)
                throw new RegraDeNegocioException(409,
                    "A loja ainda não publicou o aviso de privacidade. Não há consentimento a registrar sem o texto que o titular aceitou.");

            if (string.IsNullOrWhiteSpace(dto.VersaoPolitica))
                throw new RegraDeNegocioException(400, "Informe a versão da política que foi aceita.");

            if (dto.VersaoPolitica != politica.Versao)
                throw new RegraDeNegocioException(409,
                    $"A política mudou para a versão {politica.Versao} depois que esta tela foi aberta. Leia a nova versão e aceite novamente.");

            if (dto.ClienteId.HasValue)
            {
                var cliente = await _context.Clientes
                    .FirstOrDefaultAsync(c => c.Id == dto.ClienteId.Value);
                if (cliente == null)
                    throw new RegraDeNegocioException(404, "Cliente não encontrado.");
            }

            if (dto.PedidoId.HasValue)
            {
                var pedido = await _context.Pedidos
                    .FirstOrDefaultAsync(p => p.Id == dto.PedidoId.Value);
                if (pedido == null)
                    throw new RegraDeNegocioException(404, "Pedido não encontrado.");

                if (dto.ClienteId.HasValue && pedido.ClienteId.HasValue && pedido.ClienteId != dto.ClienteId)
                    throw new RegraDeNegocioException(400,
                        "O pedido informado pertence a outro cliente.");
            }

            var consentimento = new Consentimento
            {
                ClienteId = dto.ClienteId,
                PedidoId = dto.PedidoId,
                CpfCnpj = dto.CpfCnpj,
                Finalidade = dto.Finalidade,
                BaseLegal = dto.BaseLegal,
                VersaoPolitica = dto.VersaoPolitica,
                Origem = string.IsNullOrWhiteSpace(dto.Origem) ? "Loja" : dto.Origem,
                Aceito = true,
                AceitoEm = DateTime.UtcNow
            };

            _context.Consentimentos.Add(consentimento);
            await _context.SaveChangesAsync();

            return consentimento;
        }

        /// <summary>
        /// Revoga o consentimento (art. 8º, §5º - revogação a qualquer momento,
        /// por procedimento gratuito e facilitado). A linha continua no banco:
        /// o ônus da prova é do controlador, e um histórico que só guarda os
        /// aceites não mostra quando o titular deixou de autorizar.
        ///
        /// Devolve quantos consentimentos ativos foram revogados. Zero significa
        /// que não havia nada ativo - o estado desejado já valia, e isso não é
        /// erro, é o titular revocando duas vezes o mesmo consentimento.
        /// </summary>
        public async Task<int> RevogarConsentimentoAsync(int clienteId, string finalidade)
        {
            if (!Lgpd.Contem(Lgpd.Finalidades, finalidade))
                throw new RegraDeNegocioException(400,
                    $"Finalidade inválida. Use uma destas: {string.Join(", ", Lgpd.Finalidades)}.");

            var ativos = await _context.Consentimentos
                .Where(c => c.ClienteId == clienteId
                            && c.Finalidade == finalidade
                            && c.Aceito
                            && c.RevogadoEm == null)
                .ToListAsync();

            if (ativos.Count == 0) return 0;

            var agora = DateTime.UtcNow;
            foreach (var c in ativos)
                c.RevogadoEm = agora;

            await _context.SaveChangesAsync();
            return ativos.Count;
        }

        public async Task<List<Consentimento>> ListarConsentimentosAsync(int clienteId)
        {
            return await _context.Consentimentos
                .Where(c => c.ClienteId == clienteId)
                .OrderByDescending(c => c.AceitoEm)
                .ToListAsync();
        }

        /// <summary>
        /// Art. 18º, II (acesso) e V (portabilidade): tudo que o sistema tem
        /// sobre o titular, num objeto só.
        ///
        /// O que entra, e por quê:
        /// - cliente e contatos: cadastro e quem mais fala com ele;
        /// - pedidos com itens: o <c>Pedido</c> guarda cópia própria de nome,
        ///   telefone, CPF e endereço, porque o pedido precisa sobreviver à
        ///   mudança do cadastro. Sem os itens e o endereço, a exportação
        ///   entregaria uma lista de números sem o que foi comprado nem onde;
        /// - consentimentos: o titular tem direito de saber o que autorizou e
        ///   sobre qual versão do texto;
        /// - solicitações: o histórico do próprio canal de direitos;
        /// - conversas e mensagens: <c>Conversa.ClienteId</c> amarra o atendimento
        ///   ao cliente, então conversa é dado pessoal do titular.
        /// </summary>
        public async Task<ExportacaoTitular> ExportarAsync(int clienteId)
        {
            var cliente = await _context.Clientes
                .FirstOrDefaultAsync(c => c.Id == clienteId);
            if (cliente == null)
                throw new RegraDeNegocioException(404, "Cliente não encontrado.");

            var contatos = await _context.Contatos
                .Where(c => c.ClienteId == clienteId)
                .OrderBy(c => c.Id)
                .ToListAsync();

            var pedidos = await _context.Pedidos
                .Where(p => p.ClienteId == clienteId)
                .OrderBy(p => p.Id)
                .ToListAsync();

            var itens = await _context.ItensPedido
                .Where(i => pedidos.Any(p => p.Id == i.PedidoId))
                .OrderBy(i => i.Id)
                .ToListAsync();

            var consentimentos = await ListarConsentimentosAsync(clienteId);

            var solicitacoes = await _context.SolicitacoesTitular
                .Where(s => s.ClienteId == clienteId)
                .OrderBy(s => s.Id)
                .ToListAsync();

            var conversas = await _context.Conversas
                .Where(c => c.ClienteId == clienteId)
                .OrderBy(c => c.Id)
                .ToListAsync();

            var mensagens = await _context.Mensagens
                .Where(m => conversas.Any(c => c.Id == m.ConversaId))
                .OrderBy(m => m.Id)
                .ToListAsync();

            return new ExportacaoTitular
            {
                Cliente = new
                {
                    cliente.Id,
                    cliente.RazaoSocialNome,
                    cliente.NomeFantasia,
                    cliente.CpfCnpj,
                    cliente.TipoPessoa,
                    cliente.InscricaoEstadual,
                    cliente.InscricaoMunicipal,
                    cliente.Cep,
                    cliente.Logradouro,
                    cliente.Numero,
                    cliente.Complemento,
                    cliente.Bairro,
                    cliente.Cidade,
                    cliente.Estado,
                    cliente.Telefone,
                    cliente.Email,
                    cliente.RegimeTributario,
                    cliente.Latitude,
                    cliente.Longitude,
                    cliente.BloqueadoFinanceiro
                },
                Contatos = contatos.Select(c => (object)new
                {
                    c.Id, c.Nome, c.Telefone, c.Email, c.Cargo
                }).ToList(),
                Pedidos = pedidos.Select(p => (object)new
                {
                    p.Id,
                    p.SolicitanteNome,
                    p.SolicitanteTelefone,
                    p.CpfCnpj,
                    p.Cep,
                    p.Logradouro,
                    p.Numero,
                    p.Complemento,
                    p.Bairro,
                    p.Cidade,
                    p.Estado,
                    p.TipoEntrega,
                    p.TipoRota,
                    p.Pagamento,
                    p.PrazoPagamentoDias,
                    p.ValorFrete,
                    p.Desconto,
                    p.Acrescimo,
                    p.ValorTotal,
                    p.ValorFinal,
                    p.ValorRecebido,
                    p.Troco,
                    p.PesoTotal,
                    p.Status,
                    p.DataCriacao,
                    p.Observacao,
                    Itens = itens.Where(i => i.PedidoId == p.Id).Select(i => new
                    {
                        i.Id,
                        i.ProdutoId,
                        i.Quantidade,
                        i.PrecoUnitario,
                        Total = i.PrecoUnitario * i.Quantidade
                    }).ToList()
                }).ToList(),
                Consentimentos = consentimentos.Select(c => (object)new
                {
                    c.Id,
                    c.Finalidade,
                    c.BaseLegal,
                    c.VersaoPolitica,
                    c.Origem,
                    c.Aceito,
                    c.AceitoEm,
                    c.RevogadoEm
                }).ToList(),
                Solicitacoes = solicitacoes.Select(s => (object)new
                {
                    s.Id, s.Tipo, s.Situacao, s.Descricao, s.Resposta, s.Origem, s.AbertaEm, s.PrazoEm, s.AtendidaEm
                }).ToList(),
                Conversas = conversas.Select(c => (object)new
                {
                    c.Id,
                    c.Titulo,
                    c.DataCriacao,
                    Mensagens = mensagens.Where(m => m.ConversaId == c.Id).Select(m => new
                    {
                        m.Id,
                        m.UsuarioRemetenteId,
                        m.Texto,
                        m.UrlAnexo,
                        m.DataEnvio
                    }).ToList()
                }).ToList()
            };
        }

        /// <summary>
        /// Abre um pedido de direito do titular (art. 18º). O prazo do art. 19º,
        /// II é calculado aqui e gravado: um prazo que é recalculado na hora de
        /// exibir nunca vence e nunca denuncia atraso.
        /// </summary>
        public async Task<SolicitacaoTitular> RegistrarSolicitacaoAsync(RegistrarSolicitacaoDto dto)
        {
            if (!Lgpd.Contem(Lgpd.TiposSolicitacao, dto.Tipo))
                throw new RegraDeNegocioException(400,
                    $"Tipo de solicitação inválido. Use um destes: {string.Join(", ", Lgpd.TiposSolicitacao)}.");

            var cliente = await _context.Clientes
                .FirstOrDefaultAsync(c => c.Id == dto.ClienteId);
            if (cliente == null)
                throw new RegraDeNegocioException(404, "Cliente não encontrado.");

            var solicitacao = new SolicitacaoTitular
            {
                ClienteId = dto.ClienteId,
                Tipo = dto.Tipo,
                Descricao = dto.Descricao,
                Origem = string.IsNullOrWhiteSpace(dto.Origem) ? "Loja" : dto.Origem,
                Situacao = "Aberta",
                AbertaEm = DateTime.UtcNow,
                PrazoEm = DateTime.UtcNow.AddDays(Lgpd.PrazoRespostaDias)
            };

            _context.SolicitacoesTitular.Add(solicitacao);
            await _context.SaveChangesAsync();

            return solicitacao;
        }

        public async Task<List<SolicitacaoTitular>> ListarSolicitacoesAsync(string? situacao)
        {
            var consulta = _context.SolicitacoesTitular.AsQueryable();

            if (!string.IsNullOrWhiteSpace(situacao))
            {
                if (!Lgpd.Contem(Lgpd.Situacoes, situacao))
                    throw new RegraDeNegocioException(400,
                        $"Situação inválida. Use uma destas: {string.Join(", ", Lgpd.Situacoes)}.");

                consulta = consulta.Where(s => s.Situacao == situacao);
            }

            return await consulta
                .Include(s => s.Cliente)
                .OrderByDescending(s => s.AbertaEm)
                .ToListAsync();
        }

        /// <summary>
        /// Fecha um pedido. Recusa quem já foi atendido: duas pessoas do balcão
        /// clicando em "atender" ao mesmo tempo é o caso normal, e a segunda
        /// resposta sobrescreveria a primeira em silêncio.
        /// </summary>
        public async Task<SolicitacaoTitular> AtenderSolicitacaoAsync(int id, AtenderSolicitacaoDto dto, int? usuarioId = null)
        {
            if (!Lgpd.Contem(Lgpd.Situacoes, dto.Situacao))
                throw new RegraDeNegocioException(400,
                    $"Situação inválida. Use uma destas: {string.Join(", ", Lgpd.Situacoes)}.");

            if (dto.Situacao is "Atendida" or "Recusada" && string.IsNullOrWhiteSpace(dto.Resposta))
                throw new RegraDeNegocioException(400,
                    "Registre o que foi feito, ou por que não foi possível. Uma solicitação encerrada sem resposta não é um atendimento.");

            var solicitacao = await _context.SolicitacoesTitular
                .FirstOrDefaultAsync(s => s.Id == id);
            if (solicitacao == null)
                throw new RegraDeNegocioException(404, "Solicitação não encontrada.");

            if (solicitacao.Situacao is "Atendida" or "Recusada")
                throw new RegraDeNegocioException(409,
                    $"Esta solicitação já foi encerrada como {solicitacao.Situacao}. Abra uma nova para um novo pedido.");

            solicitacao.Situacao = dto.Situacao;
            solicitacao.Resposta = dto.Resposta;
            solicitacao.AtendidaEm = DateTime.UtcNow;
            solicitacao.AtendidaPorUsuarioId = usuarioId;

            await _context.SaveChangesAsync();
            return solicitacao;
        }

        /// <summary>
        /// Anonimiza um titular: apaga o que identifica e preserva o que prova.
        ///
        /// Não é <c>Remove</c>, e essa diferença é o ponto inteiro. O art. 18º,
        /// IV dá ao titular anonimização, bloqueio ou eliminação - mas o
        /// art. 16º obriga o controlador a conservar dados quando há obrigação
        /// legal ou regulatória, e o registro comercial e fiscal brasileiro é
        /// um deles. Apagar o pedido inteiro destruiria a conciliação do caixa e
        /// a prova de entrega. Apagar a pessoa e manter a compra é a resposta
        /// que as duas normas pedem juntas.
        ///
        /// O que sai: nome, fantasia, CPF/CNPJ, inscrições, endereço completo,
        /// telefone, e-mail, latitude/longitude no cadastro, contatos e o
        /// <c>CpfCnpj</c> guardado no pedido.
        ///
        /// O que fica: id, valores, datas, status, peso, forma de pagamento e
        /// as datas de conferência e recebimento. Nenhum desses identifica uma
        /// pessoa sozinha, e todos são o que o fisco e a contabilidade precisam.
        ///
        /// Os pedidos perdem o vínculo com o cadastro (<c>ClienteId</c> vira nulo)
        /// de propósito: se o vínculo ficasse, a linha anonimizada continuaria
        /// apontando para um cadastro que já não pertence a ninguém, e o
        /// próximo relatório trataria um registro morto como cliente ativo.
        /// </summary>
        public async Task<ResultadoAnonimizacao> AnonimizarAsync(int clienteId, int usuarioId)
        {
            var cliente = await _context.Clientes
                .FirstOrDefaultAsync(c => c.Id == clienteId);
            if (cliente == null)
                throw new RegraDeNegocioException(404, "Cliente não encontrado.");

            var cpfOriginal = cliente.CpfCnpj;

            cliente.RazaoSocialNome = "TITULAR ANONIMIZADO";
            cliente.NomeFantasia = string.Empty;
            cliente.CpfCnpj = string.Empty;
            cliente.TipoPessoa = string.Empty;
            cliente.InscricaoEstadual = string.Empty;
            cliente.InscricaoMunicipal = string.Empty;
            cliente.Cep = string.Empty;
            cliente.Logradouro = string.Empty;
            cliente.Numero = string.Empty;
            cliente.Complemento = string.Empty;
            cliente.Bairro = string.Empty;
            cliente.Cidade = string.Empty;
            cliente.Estado = string.Empty;
            cliente.Telefone = string.Empty;
            cliente.Email = string.Empty;
            cliente.RegimeTributario = string.Empty;
            cliente.Latitude = null;
            cliente.Longitude = null;

            var contatos = await _context.Contatos
                .Where(c => c.ClienteId == clienteId)
                .ToListAsync();
            _context.Contatos.RemoveRange(contatos);

            // Os pedidos do cliente e também os pedidos de convidado que
            // carregam o mesmo CPF. O segundo grupo é o que quase sempre é
            // esquecido: pedido sem ClienteId é a regra do checkout rápido, e
            // anonimizar só pelo vínculo deixaria nome, telefone, CPF e endereço
            // de pé em todo o histórico de quem comprou sem cadastro.
            var pedidos = await _context.Pedidos
                .Where(p => p.ClienteId == clienteId
                            || (p.ClienteId == null && !string.IsNullOrEmpty(cpfOriginal) && p.CpfCnpj == cpfOriginal))
                .ToListAsync();

            foreach (var p in pedidos)
            {
                p.SolicitanteNome = null;
                p.SolicitanteTelefone = null;
                p.CpfCnpj = null;
                p.Cep = null;
                p.Logradouro = null;
                p.Numero = null;
                p.Complemento = null;
                p.Bairro = null;
                p.Cidade = null;
                p.Estado = null;
                p.Observacao = null;
                p.ClienteId = null;
            }

            var consentimentos = await _context.Consentimentos
                .Where(c => c.ClienteId == clienteId && c.Aceito && c.RevogadoEm == null)
                .ToListAsync();
            var agora = DateTime.UtcNow;
            foreach (var c in consentimentos)
            {
                c.RevogadoEm = agora;
                c.CpfCnpj = null;
            }

            var solicitacao = new SolicitacaoTitular
            {
                ClienteId = clienteId,
                Tipo = "Anonimizacao",
                Situacao = "Atendida",
                Descricao = "Anonimização solicitada pelo titular.",
                Resposta = "Dados de identificação apagados do cadastro e dos pedidos. Valores, datas e status preservados por obrigação legal de retenção fiscal e comercial.",
                Origem = "Painel",
                AbertaEm = agora,
                PrazoEm = agora.AddDays(Lgpd.PrazoRespostaDias),
                AtendidaEm = agora,
                AtendidaPorUsuarioId = usuarioId
            };
            _context.SolicitacoesTitular.Add(solicitacao);

            await _context.SaveChangesAsync();

            return new ResultadoAnonimizacao
            {
                ClienteId = clienteId,
                PedidosAnonimizados = pedidos.Count,
                ContatosRemovidos = contatos.Count,
                ConsentimentosRevogados = consentimentos.Count,
                SolicitacaoId = solicitacao.Id
            };
        }
    }
}