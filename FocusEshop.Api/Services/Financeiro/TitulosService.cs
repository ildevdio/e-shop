using FocusEshop.Api.Data;
using FocusEshop.Api.DTOs;
using FocusEshop.Api.Models;
using FocusEshop.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace FocusEshop.Api.Services.Financeiro
{
    /// <summary>
    /// Regras de negócio de títulos a pagar/receber e parcelas.
    ///
    /// O servidor é a fonte da verdade: valor pago, saldo e status são
    /// recalculados a partir das parcelas, nunca aceitos cegamente do cliente.
    /// </summary>
    public class TitulosService
    {
        private readonly AppDbContext _db;
        private readonly ITenantContext _tenant;

        public TitulosService(AppDbContext db, ITenantContext tenant)
        {
            _db = db;
            _tenant = tenant;
        }

        /// <summary>Cria título e, opcionalmente, suas parcelas.</summary>
        public async Task<Titulo> CriarAsync(CriarTituloDto dto, CancellationToken ct = default)
        {
            if (dto.Tipo != "Pagar" && dto.Tipo != "Receber")
                throw new ArgumentException("Tipo deve ser 'Pagar' ou 'Receber'.");

            if (dto.ClienteId.HasValue)
            {
                // O filtro de tenant entra aqui: cliente de outra empresa
                // simplesmente não existe para esta consulta.
                var clienteExiste = await _db.Clientes.AnyAsync(c => c.Id == dto.ClienteId.Value, ct);
                if (!clienteExiste)
                    throw new ArgumentException("Cliente não encontrado nesta empresa.");
            }

            var parcelasDto = dto.Parcelas ?? new List<CriarParcelaDto>();
            if (parcelasDto.Count > 0)
            {
                if (parcelasDto.Any(p => p.NumeroParcela <= 0))
                    throw new ArgumentException("O número da parcela deve ser maior que zero.");
                if (parcelasDto.Select(p => p.NumeroParcela).Distinct().Count() != parcelasDto.Count)
                    throw new ArgumentException("Há números de parcela repetidos.");

                var soma = parcelasDto.Sum(p => p.Valor);
                if (Math.Round(soma, 2) != Math.Round(dto.ValorTotal, 2))
                    throw new ArgumentException(
                        $"A soma das parcelas (R$ {soma:N2}) deve ser igual ao valor total do título (R$ {dto.ValorTotal:N2}).");
            }

            // Datas vindas do JSON do cliente chegam como DateTimeKind.Unspecified,
            // que o Npgsql recusa gravar em timestamp with time zone. Força UTC.
            var emissaoUtc = DateTime.SpecifyKind(dto.DataEmissao, DateTimeKind.Utc);
            var vencimentoUtc = dto.DataVencimento.HasValue
                ? DateTime.SpecifyKind(dto.DataVencimento.Value, DateTimeKind.Utc)
                : (DateTime?)null;

            // Título e parcelas entram juntos ou não entram: antes, uma falha
            // nas parcelas deixava um título órfão no banco.
            await using var transacao = await _db.Database.BeginTransactionAsync(ct);

            var titulo = new Titulo
            {
                EmpresaId = _tenant.EmpresaId,
                Tipo = dto.Tipo,
                Descricao = dto.Descricao,
                NumeroDocumento = dto.NumeroDocumento,
                ValorTotal = dto.ValorTotal,
                ValorPago = 0,
                Status = "Aberto",
                ClienteId = dto.ClienteId,
                DataEmissao = emissaoUtc,
                DataVencimento = vencimentoUtc,
                Observacao = dto.Observacao,
            };

            _db.Titulos.Add(titulo);
            await _db.SaveChangesAsync(ct);

            foreach (var p in parcelasDto.OrderBy(p => p.NumeroParcela))
            {
                _db.Parcelas.Add(new Parcela
                {
                    EmpresaId = _tenant.EmpresaId,
                    TituloId = titulo.Id,
                    NumeroParcela = p.NumeroParcela,
                    Valor = p.Valor,
                    DataVencimento = DateTime.SpecifyKind(p.DataVencimento, DateTimeKind.Utc),
                    Status = "Pendente",
                    Observacao = p.Observacao,
                });
            }

            await _db.SaveChangesAsync(ct);
            await transacao.CommitAsync(ct);

            return await ObterPorIdAsync(titulo.Id, ct);
        }

        /// <summary>Lista títulos com filtros opcionais.</summary>
        public async Task<List<Titulo>> ListarAsync(ListarTitulosQueryDto query, CancellationToken ct = default)
        {
            var q = _db.Titulos
                .Include(t => t.Cliente)
                .Include(t => t.Parcelas)
                .AsQueryable();

            if (!string.IsNullOrWhiteSpace(query.Tipo))
                q = q.Where(t => t.Tipo == query.Tipo);
            if (!string.IsNullOrWhiteSpace(query.Status))
                q = q.Where(t => t.Status == query.Status);
            if (query.ClienteId.HasValue)
                q = q.Where(t => t.ClienteId == query.ClienteId);
            // Datas da query string chegam com Kind=Unspecified, que o Npgsql
            // recusa em timestamptz. O "até" inclui o dia inteiro.
            if (query.VencimentoDe.HasValue)
            {
                var de = DateTime.SpecifyKind(query.VencimentoDe.Value.Date, DateTimeKind.Utc);
                q = q.Where(t => t.DataVencimento >= de);
            }
            if (query.VencimentoAte.HasValue)
            {
                var ateExclusivo = DateTime.SpecifyKind(query.VencimentoAte.Value.Date.AddDays(1), DateTimeKind.Utc);
                q = q.Where(t => t.DataVencimento < ateExclusivo);
            }
            if (!string.IsNullOrWhiteSpace(query.Busca))
            {
                var b = "%" + query.Busca + "%";
                q = q.Where(t => EF.Functions.ILike(t.Descricao, b)
                              || EF.Functions.ILike(t.NumeroDocumento!, b)
                              || (t.Cliente != null && EF.Functions.ILike(t.Cliente.RazaoSocialNome, b)));
            }

            // Ordem de cobrança: o que vence primeiro aparece primeiro.
            // Título sem vencimento fica no fim.
            return await q.OrderBy(t => t.DataVencimento == null)
                .ThenBy(t => t.DataVencimento)
                .ThenByDescending(t => t.Id)
                .Skip((query.Pagina - 1) * query.TamanhoPagina)
                .Take(query.TamanhoPagina)
                .ToListAsync(ct);
        }

        /// <summary>Obtém um título pelo ID com parcelas.</summary>
        public async Task<Titulo?> ObterPorIdAsync(int id, CancellationToken ct = default)
        {
            return await _db.Titulos
                .Include(t => t.Cliente)
                .Include(t => t.Parcelas)
                .FirstOrDefaultAsync(t => t.Id == id, ct);
        }

        /// <summary>Atualiza campos de um título aberto/parcial.</summary>
        public async Task<bool> AtualizarAsync(int id, AtualizarTituloDto dto, CancellationToken ct = default)
        {
            var titulo = await _db.Titulos.FirstOrDefaultAsync(t => t.Id == id, ct);
            if (titulo == null) return false;
            if (titulo.Status == "Quitado" || titulo.Status == "Cancelado")
                throw new InvalidOperationException("Não é possível alterar título quitado ou cancelado.");

            if (!string.IsNullOrWhiteSpace(dto.Descricao)) titulo.Descricao = dto.Descricao;
            if (dto.NumeroDocumento != null) titulo.NumeroDocumento = dto.NumeroDocumento;
            if (dto.ValorTotal.HasValue) titulo.ValorTotal = dto.ValorTotal.Value;
            if (dto.ClienteId.HasValue) titulo.ClienteId = dto.ClienteId;
            if (dto.DataVencimento.HasValue)
                titulo.DataVencimento = DateTime.SpecifyKind(dto.DataVencimento.Value, DateTimeKind.Utc);
            if (dto.Observacao != null) titulo.Observacao = dto.Observacao;

            await _db.SaveChangesAsync(ct);
            return true;
        }

        /// <summary>Cancela um título (e suas parcelas pendentes).</summary>
        public async Task<bool> CancelarAsync(int id, CancellationToken ct = default)
        {
            var titulo = await _db.Titulos.Include(t => t.Parcelas).FirstOrDefaultAsync(t => t.Id == id, ct);
            if (titulo == null) return false;
            if (titulo.Status == "Quitado")
                throw new InvalidOperationException("Não é possível cancelar título quitado.");

            titulo.Status = "Cancelado";
            // Atrasado também é uma parcela em aberto: cancelar o título
            // precisa encerrar todas as não pagas, não só as pendentes.
            foreach (var p in titulo.Parcelas.Where(p => p.Status != "Pago" && p.Status != "Cancelado"))
                p.Status = "Cancelado";

            await _db.SaveChangesAsync(ct);
            return true;
        }

        /// <summary>
        /// Baixa uma parcela: quita ou registra pagamento parcial. Recalcula
        /// o status do título a partir das parcelas.
        /// </summary>
        public async Task<bool> BaixarParcelaAsync(int parcelaId, BaixarParcelaDto dto, CancellationToken ct = default)
        {
            var parcela = await _db.Parcelas
                .Include(p => p.Titulo)
                .FirstOrDefaultAsync(p => p.Id == parcelaId, ct);
            if (parcela == null) return false;
            if (parcela.Status == "Pago" || parcela.Status == "Cancelado")
                throw new InvalidOperationException("Parcela já paga ou cancelada.");

            parcela.DataPagamento = dto.DataPagamento.HasValue
                ? DateTime.SpecifyKind(dto.DataPagamento.Value, DateTimeKind.Utc)
                : DateTime.UtcNow;
            parcela.ValorPago = dto.ValorPago;
            parcela.Status = "Pago";
            parcela.Observacao = dto.Observacao ?? parcela.Observacao;

            await RecalcularTituloAsync(parcela.TituloId, ct);
            await _db.SaveChangesAsync(ct);
            return true;
        }

        /// <summary>Estorna uma parcela paga de volta para pendente.</summary>
        public async Task<bool> EstornarParcelaAsync(int parcelaId, CancellationToken ct = default)
        {
            var parcela = await _db.Parcelas
                .Include(p => p.Titulo)
                .FirstOrDefaultAsync(p => p.Id == parcelaId, ct);
            if (parcela == null) return false;
            if (parcela.Status != "Pago")
                throw new InvalidOperationException("Somente parcelas pagas podem ser estornadas.");

            parcela.Status = "Pendente";
            parcela.DataPagamento = null;
            parcela.ValorPago = null;

            await RecalcularTituloAsync(parcela.TituloId, ct);
            await _db.SaveChangesAsync(ct);
            return true;
        }

        private async Task RecalcularTituloAsync(int tituloId, CancellationToken ct)
        {
            var titulo = await _db.Titulos
                .Include(t => t.Parcelas)
                .FirstOrDefaultAsync(t => t.Id == tituloId, ct);
            if (titulo == null) return;

            var parcelas = titulo.Parcelas.Where(p => p.Status != "Cancelado").ToList();
            if (parcelas.Count == 0)
            {
                titulo.Status = "Cancelado";
                return;
            }

            var totalPago = parcelas.Where(p => p.Status == "Pago").Sum(p => p.ValorPago ?? p.Valor);
            titulo.ValorPago = totalPago;

            if (parcelas.All(p => p.Status == "Pago"))
                titulo.Status = "Quitado";
            else if (parcelas.Any(p => p.Status == "Pago"))
                titulo.Status = "Parcial";
            else
                titulo.Status = "Aberto";

            // Atrasado acompanha o vencimento nos dois sentidos: se a data
            // foi prorrogada, a parcela volta a ser Pendente.
            var hoje = DateTime.UtcNow.Date;
            foreach (var p in parcelas.Where(p => p.Status == "Pendente" || p.Status == "Atrasado"))
                p.Status = p.DataVencimento.Date < hoje ? "Atrasado" : "Pendente";
        }

        /// <summary>Marca títulos vencidos como Vencido (chamado periodicamente ou na leitura).</summary>
        public async Task AtualizarVencidosAsync(CancellationToken ct = default)
        {
            var hoje = DateTime.UtcNow.Date;
            // Só "Aberto" vira "Vencido": sobrescrever um título "Parcial"
            // apagaria a informação de que já houve pagamento.
            var vencidos = await _db.Titulos
                .Where(t => t.Status == "Aberto"
                         && t.DataVencimento.HasValue && t.DataVencimento.Value.Date < hoje)
                .ToListAsync(ct);

            foreach (var t in vencidos)
                t.Status = "Vencido";

            if (vencidos.Count > 0)
                await _db.SaveChangesAsync(ct);
        }
    }
}
