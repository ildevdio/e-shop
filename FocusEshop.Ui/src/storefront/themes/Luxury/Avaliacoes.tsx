import { useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { imageUrl } from '../../../utils/imageUrl';
import { useAvaliacoes, useFormularioAvaliacao } from '../comum';

function Estrelas({ nota }: { nota: number }) {
  return (
    <span className="inline-flex items-center gap-[2px] text-[11px] leading-none" aria-label={`${nota} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= Math.round(nota) ? 'text-ecom-text' : 'text-ecom-border'}>★</span>
      ))}
    </span>
  );
}

/** Avaliações no Luxury: índice editorial, fios finos e formulário em coluna. */
export function Avaliacoes({ produtoId }: { produtoId: number }) {
  const { resumo, recarregar } = useAvaliacoes(produtoId);
  const form = useFormularioAvaliacao(produtoId, recarregar);
  const fotosRef = useRef<HTMLInputElement>(null);
  const [fotoAberta, setFotoAberta] = useState<string | null>(null);
  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

  return (
    <section className="mt-16 border-t border-ecom-text/15 pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ecom-text/10 pb-3">
        <h2 className="text-[10px] uppercase tracking-[0.4em] text-ecom-text">Avaliações</h2>
        <span className="text-[8px] uppercase tracking-[0.28em] text-ecom-muted">
          {resumo.total} registros · média {resumo.media.toFixed(1).replace('.', ',')}
        </span>
      </div>

      <div className="mt-8 grid gap-14 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <div className="flex items-end gap-6">
            <p className="font-heading text-6xl font-light leading-none text-ecom-text">{resumo.media.toFixed(1).replace('.', ',')}</p>
            <div className="pb-1.5">
              <Estrelas nota={resumo.media} />
              <p className="mt-1.5 text-[8px] uppercase tracking-[0.26em] text-ecom-muted">{resumo.total} {resumo.total === 1 ? 'avaliação' : 'avaliações'}</p>
            </div>
          </div>

          <div className="mt-6 space-y-1.5">
            {[5, 4, 3, 2, 1].map((n) => {
              const qtd = resumo.distribuicao[String(n)] ?? 0;
              const pct = resumo.total ? Math.round((qtd / resumo.total) * 100) : 0;
              return (
                <div key={n} className="flex items-center gap-3 text-[8px] uppercase tracking-[0.2em] text-ecom-muted">
                  <span className="w-2">{n}</span>
                  <div className="h-px flex-1 bg-ecom-text/10">
                    <div className="h-px bg-ecom-text" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-5 text-right">{qtd}</span>
                </div>
              );
            })}
          </div>

          {resumo.itens.length === 0 ? (
            <p className="mt-10 py-6 text-center text-[9px] uppercase tracking-[0.26em] text-ecom-muted">Nenhuma avaliação ainda</p>
          ) : (
            <ul className="mt-8">
              {resumo.itens.map((a, i) => (
                <li key={a.id} className="border-b border-ecom-text/10 py-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="flex items-baseline gap-3 text-[10px] uppercase tracking-[0.18em] text-ecom-text">
                      <span className="text-[8px] tracking-[0.2em] text-ecom-muted">{String(i + 1).padStart(2, '0')}</span>
                      {a.nome}
                    </p>
                    <span className="shrink-0 text-[8px] uppercase tracking-[0.2em] text-ecom-muted">{data(a.criadoEm)}</span>
                  </div>
                  <div className="mt-1.5 pl-7"><Estrelas nota={a.nota} /></div>
                  {a.comentario && <p className="mt-2 pl-7 text-xs leading-relaxed text-ecom-muted">{a.comentario}</p>}
                  {a.fotos.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 pl-7">
                      {a.fotos.map((foto, j) => (
                        <button key={j} onClick={() => setFotoAberta(foto)} aria-label={`Ampliar foto ${j + 1}`} className="h-16 w-12 overflow-hidden bg-ecom-surface">
                          <img src={imageUrl(foto)} alt={`Foto da avaliação ${j + 1}`} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="h-fit border border-ecom-text/15 p-6">
          <p className="text-[8px] uppercase tracking-[0.32em] text-ecom-muted">Registrar</p>
          <h3 className="mt-2 font-heading text-2xl font-normal text-ecom-text">Deixe sua avaliação</h3>

          <div className="mt-4 flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => form.setNota(n)} aria-label={`Nota ${n}`} className={`text-lg leading-none ${n <= form.nota ? 'text-ecom-text' : 'text-ecom-border'}`}>
                ★
              </button>
            ))}
          </div>

          <input
            value={form.nome}
            onChange={(e) => form.setNome(e.target.value)}
            placeholder="NOME"
            className="mt-5 w-full border-b border-ecom-text/25 bg-transparent py-2 text-[10px] uppercase tracking-[0.2em] outline-none placeholder:text-ecom-muted focus:border-ecom-text"
          />
          <textarea
            value={form.comentario}
            onChange={(e) => form.setComentario(e.target.value)}
            rows={3}
            placeholder="COMENTÁRIO (OPCIONAL)"
            className="mt-3 w-full resize-y border-b border-ecom-text/25 bg-transparent py-2 text-[10px] uppercase tracking-[0.16em] outline-none placeholder:text-ecom-muted focus:border-ecom-text"
          />

          <input
            ref={fotosRef}
            type="file"
            accept=".jpg,.jpeg,.png"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files) void form.adicionarFotos(e.target.files); e.target.value = ''; }}
          />
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {form.fotos.map((foto, i) => (
              <span key={i} className="relative h-14 w-11 overflow-hidden bg-ecom-surface">
                <img src={imageUrl(foto)} alt="" className="h-full w-full object-cover" />
                <button onClick={() => form.removerFoto(i)} className="absolute right-0 top-0 bg-ecom-strong p-0.5 text-ecom-strong-foreground" aria-label="Remover foto"><X size={9} /></button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => fotosRef.current?.click()}
              disabled={form.fotos.length >= 6 || form.enviandoFotos}
              className="flex h-14 w-11 items-center justify-center border border-dashed border-ecom-text/30 text-ecom-muted hover:border-ecom-text disabled:opacity-40"
              aria-label="Adicionar foto"
            >
              {form.enviandoFotos ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
            </button>
          </div>

          {form.erro && <p className="mt-2 text-[9px] uppercase tracking-[0.14em] text-red-600">{form.erro}</p>}
          <button
            onClick={form.enviar}
            disabled={form.enviando || form.enviandoFotos}
            className="mt-5 w-full bg-ecom-strong py-3.5 text-[8px] uppercase tracking-[0.34em] text-ecom-strong-foreground transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {form.enviando ? 'Enviando' : 'Enviar avaliação'}
          </button>
        </div>
      </div>

      {fotoAberta && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-6" onClick={() => setFotoAberta(null)}>
          <img src={fotoAberta} alt="Foto da avaliação" className="max-h-[85vh] max-w-full object-contain" />
          <button className="absolute right-5 top-5 text-white" aria-label="Fechar foto" onClick={() => setFotoAberta(null)}><X size={20} /></button>
        </div>
      )}
    </section>
  );
}
