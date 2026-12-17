using FocusEshop.Api.Data;
using FocusEshop.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Services.Financeiro
{
    /// <summary>
    /// Regras de negócio de sugestões de bloqueio de cliente.
    /// Aprovar uma sugestão seta <c>Cliente.BloqueadoFinanceiro = true</c>;
    /// rejeitar apenas arquiva a sugestão.
    /// </summary>
    public class SugestoesBloqueioService
    {
        private readonly AppDbContext _db;
        private readonly ITenantContext _tenant;

        public SugestoesBloqueioService(AppDbContext db, ITenantContext tenant)
        {
            _db = db;
            _tenant = tenant;
        }

        public async Task<List<SugestaoBloqueioCliente>> ListarAsync(string? status = null, CancellationToken ct = default)
        {
            var q = _db.SugestoesBloqueioCliente
                .Include(s => s.Cliente)
                .Include(s => s.SugeridoPorUsuario)
                .Include(s => s.AnalisadoPorUsuario)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(status))
                q = q.Where(s => s.Status == status);

            return await q.OrderByDescending(s => s.SugeridoEm).ToListAsync(ct);
        }

        public async Task<SugestaoBloqueioCliente?> ObterPorIdAsync(int id, CancellationToken ct = default)
        {
            return await _db.SugestoesBloqueioCliente
                .Include(s => s.Cliente)
                .Include(s => s.SugeridoPorUsuario)
                .Include(s => s.AnalisadoPorUsuario)
                .FirstOrDefaultAsync(s => s.Id == id, ct);
        }

        public async Task<SugestaoBloqueioCliente> CriarAsync(int clienteId, string motivo, int sugeridoPorUsuarioId, CancellationToken ct = default)
        {
            var cliente = await _db.Clientes.FirstOrDefaultAsync(c => c.Id == clienteId, ct);
            if (cliente == null) throw new ArgumentException("Cliente não encontrado.");

            var sugestao = new SugestaoBloqueioCliente
            {
                EmpresaId = _tenant.EmpresaId,
                ClienteId = clienteId,
                Motivo = motivo,
                Status = "Pendente",
                SugeridoPorUsuarioId = sugeridoPorUsuarioId,
                SugeridoEm = DateTime.UtcNow,
            };

            _db.SugestoesBloqueioCliente.Add(sugestao);
            await _db.SaveChangesAsync(ct);

            return await ObterPorIdAsync(sugestao.Id, ct)!;
        }

        /// <summary>
        /// Aprova ou rejeita a sugestão. Quando aprovada, bloqueia o cliente
        /// financeiramente (<c>BloqueadoFinanceiro = true</c>).
        /// </summary>
        public async Task<bool> AvaliarAsync(int id, string novoStatus, int analisadoPorUsuarioId, string? observacaoAnalise, CancellationToken ct = default)
        {
            if (novoStatus != "Aprovada" && novoStatus != "Rejeitada")
                throw new ArgumentException("Status deve ser 'Aprovada' ou 'Rejeitada'.");

            var sugestao = await _db.SugestoesBloqueioCliente
                .Include(s => s.Cliente)
                .FirstOrDefaultAsync(s => s.Id == id, ct);
            if (sugestao == null) return false;
            if (sugestao.Status != "Pendente")
                throw new InvalidOperationException("Sugestão já foi avaliada.");

            sugestao.Status = novoStatus;
            sugestao.AnalisadoPorUsuarioId = analisadoPorUsuarioId;
            sugestao.AnalisadoEm = DateTime.UtcNow;
            sugestao.ObservacaoAnalise = observacaoAnalise;

            if (novoStatus == "Aprovada" && sugestao.Cliente != null)
                sugestao.Cliente.BloqueadoFinanceiro = true;

            await _db.SaveChangesAsync(ct);
            return true;
        }

        /// <summary>
        /// Gera sugestões automáticas de bloqueio para clientes que possuem
        /// títulos vencidos há mais de <paramref name="diasVencimento"/> dias
        /// (padrão: 60 dias = 2 meses) e que ainda não tenham uma sugestão
        /// pendente.
        /// </summary>
        public async Task<List<SugestaoBloqueioCliente>> GerarSugestoesVencidasAsync(
            int diasVencimento = 60,
            int sugeridoPorUsuarioId = 0,
            CancellationToken ct = default)
        {
            var limite = DateTime.UtcNow.AddDays(-diasVencimento).Date;

            // Títulos vencidos (status "Vencido") com data de vencimento antiga,
            #nullable disable
            var titulosVencidos = await _db.Titulos
                .Include(t => t.Cliente)
                .Where(t => t.Status == "Vencido"
                         && t.DataVencimento.HasValue
                         && t.DataVencimento.Value.Date <= limite
                         && t.ClienteId.HasValue
                         && t.Cliente!.BloqueadoFinanceiro == false)
                .ToListAsync(ct);

            // Agrupa por cliente para criar uma sugestão por cliente
            var porCliente = titulosVencidos
                .GroupBy(t => t.ClienteId!.Value)
                .Select(g => new
                {
                    ClienteId = g.Key,
                    Cliente = g.First().Cliente!,
                    TotalVencido = g.Sum(t => t.ValorTotal - t.ValorPago),
                    QtdTitulos = g.Count(),
                    VencimentoMaisAntigo = g.Min(t => t.DataVencimento!.Value),
                })
                .ToList();

            var criadas = new List<SugestaoBloqueioCliente>();

            foreach (var item in porCliente)
            {
                // Não duplica sugestão pendente para o mesmo cliente
                var jaTemPendente = await _db.SugestoesBloqueioCliente
                    .AnyAsync(s => s.ClienteId == item.ClienteId && s.Status == "Pendente", ct);
                if (jaTemPendente) continue;

                var diasAtraso = (DateTime.UtcNow.Date - item.VencimentoMaisAntigo.Date).Days;
                var motivo = $"Cliente com {item.QtdTitulos} título(s) vencido(s) há {diasAtraso} dias, total atrasado de R$ {item.TotalVencido:F2}. Sugestão automática por vencimento superior a {diasVencimento} dias.";

                var sugestao = new SugestaoBloqueioCliente
                {
                    EmpresaId = _tenant.EmpresaId,
                    ClienteId = item.ClienteId,
                    Motivo = motivo,
                    Status = "Pendente",
                    SugeridoPorUsuarioId = sugeridoPorUsuarioId,
                    SugeridoEm = DateTime.UtcNow,
                };

                _db.SugestoesBloqueioCliente.Add(sugestao);
                criadas.Add(sugestao);
            }

            if (criadas.Count > 0)
                await _db.SaveChangesAsync(ct);

            // Retorna as criadas com navegação carregada
            var resultado = new List<SugestaoBloqueioCliente>();
            foreach (var c in criadas)
                resultado.Add(await ObterPorIdAsync(c.Id, ct)!);

            return resultado;
        }
    }
}
