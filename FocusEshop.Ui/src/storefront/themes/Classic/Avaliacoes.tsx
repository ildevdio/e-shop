import { useRef, useState } from 'react';
import { Camera, Loader2, Star, X } from 'lucide-react';
import { imageUrl } from '../../../utils/imageUrl';
import { useAvaliacoes, useFormularioAvaliacao } from '../comum';

function Estrelas({ nota, tamanho = 13 }: { nota: number; tamanho?: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${nota} de 5 estrelas`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={tamanho} className={n <= Math.round(nota) ? 'fill-current text-ecom-text' : 'text-ecom-border'} />
      ))}
    </span>
  );
}

/** Avaliações no Classic: ficha editorial com distribuição em fios e formulário discreto. */
export function Avaliacoes({ produtoId }: { produtoId: number }) {
  const { resumo, carregando, recarregar } = useAvaliacoes(produtoId);
  const form = useFormularioAvaliacao(produtoId, recarregar);
  const fotosRef = useRef<HTMLInputElement>(null);
  const [fotoAberta, setFotoAberta] = useState<string | null>(null);
  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

  return (
    <section className="mt-16 border-t border-ecom-border pt-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ecom-border pb-5">
        <div>
          <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">Experiências</p>
          <h2 className="mt-2 font-heading text-3xl text-ecom-text">Avaliações</h2>
        </div>
        <div className="flex items-center gap-3">
          <Estrelas nota={resumo.media} tamanho={14} />
          <span className="text-sm text-ecom-text">{resumo.media.toFixed(1).replace('.', ',')}</span>
          <span className="text-[10px] uppercase tracking-[0.2em] text-ecom-muted">({resumo.total})</span>
        </div>
      </div>

      <div className="mt-8 grid gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          {carregando && resumo.total === 0 ? (
            <p className="text-xs uppercase tracking-[0.24em] text-ecom-muted">Carregando avaliações...</p>
          ) : resumo.itens.length === 0 ? (
            <p className="border border-dashed border-ecom-border px-5 py-10 text-center text-xs uppercase tracking-[0.2em] text-ecom-muted">
              Ainda não há avaliações deste produto.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {[5, 4, 3, 2, 1].map((n) => {
                  const qtd = resumo.distribuicao[String(n)] ?? 0;
                  const pct = resumo.total ? Math.round((qtd / resumo.total) * 100) : 0;
                  return (
                    <div key={n} className="flex items-center gap-3 text-[10px] text-ecom-muted">
                      <span className="w-3">{n}</span>
                      <Star size={10} className="fill-current" />
                      <div className="h-px flex-1 bg-ecom-border">
                        <div className="h-px bg-ecom-text" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-6 text-right">{qtd}</span>
                    </div>
                  );
                })}
              </div>

              <ul className="mt-8 divide-y divide-ecom-border">
                {resumo.itens.map((a) => (
                  <li key={a.id} className="py-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-heading text-base text-ecom-text">{a.nome}</p>
                      <span className="text-[8px] uppercase tracking-[0.2em] text-ecom-muted">{data(a.criadoEm)}</span>
                    </div>
                    <div className="mt-1.5"><Estrelas nota={a.nota} /></div>
                    {a.comentario && <p className="mt-2 text-sm leading-relaxed text-ecom-muted">{a.comentario}</p>}
                    {a.fotos.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {a.fotos.map((foto, i) => (
                          <button key={i} onClick={() => setFotoAberta(foto)} className="h-16 w-16 overflow-hidden border border-ecom-border" aria-label={`Ampliar foto ${i + 1}`}>
                            <img src={imageUrl(foto)} alt={`Foto da avaliação ${i + 1}`} className="h-full w-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="h-fit border border-ecom-border p-6">
          <h3 className="font-heading text-xl text-ecom-text">Avalie este produto</h3>
          <p className="mt-1 text-[9px] uppercase tracking-[0.22em] text-ecom-muted">Conte como foi sua experiência</p>
          <div className="mt-4 flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => form.setNota(n)} aria-label={`Nota ${n}`}>
                <Star size={20} className={n <= form.nota ? 'fill-current text-ecom-text' : 'text-ecom-border'} />
              </button>
            ))}
          </div>
          <input
            value={form.nome}
            onChange={(e) => form.setNome(e.target.value)}
            placeholder="Seu nome"
            className="mt-4 w-full border-b border-ecom-border bg-transparent py-2 text-sm outline-none focus:border-ecom-text"
          />
          <textarea
            value={form.comentario}
            onChange={(e) => form.setComentario(e.target.value)}
            rows={3}
            placeholder="Seu comentário (opcional)"
            className="mt-3 w-full resize-y border-b border-ecom-border bg-transparent py-2 text-sm outline-none focus:border-ecom-text"
          />
          <input
            ref={fotosRef}
            type="file"
            accept=".jpg,.jpeg,.png"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files) void form.adicionarFotos(e.target.files); e.target.value = ''; }}
          />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {form.fotos.map((foto, i) => (
              <span key={i} className="relative h-12 w-12 overflow-hidden border border-ecom-border">
                <img src={imageUrl(foto)} alt="" className="h-full w-full object-cover" />
                <button onClick={() => form.removerFoto(i)} className="absolute right-0 top-0 bg-black/60 p-0.5 text-white" aria-label="Remover foto"><X size={10} /></button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => fotosRef.current?.click()}
              disabled={form.fotos.length >= 6 || form.enviandoFotos}
              className="flex h-12 w-12 items-center justify-center border border-dashed border-ecom-border text-ecom-muted transition-colors hover:border-ecom-text disabled:opacity-40"
              aria-label="Adicionar foto"
            >
              {form.enviandoFotos ? <Loader2 size={14} className="animate-spin" /> : <Camera size={15} />}
            </button>
          </div>
          {form.erro && <p className="mt-2 text-xs text-red-600">{form.erro}</p>}
          <button
            onClick={form.enviar}
            disabled={form.enviando || form.enviandoFotos}
            className="mt-4 w-full bg-ecom-strong py-3 text-[9px] uppercase tracking-[0.28em] text-ecom-strong-foreground transition-opacity hover:opacity-85 disabled:opacity-50"
          >
            {form.enviando ? 'Enviando...' : 'Enviar avaliação'}
          </button>
        </div>
      </div>

      {fotoAberta && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-6" onClick={() => setFotoAberta(null)}>
          <img src={fotoAberta} alt="Foto da avaliação" className="max-h-[85vh] max-w-full object-contain" />
          <button className="absolute right-5 top-5 text-white" aria-label="Fechar foto" onClick={() => setFotoAberta(null)}><X size={22} /></button>
        </div>
      )}
    </section>
  );
}
