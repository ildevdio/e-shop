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

/** Avaliações no Pop: adesivos, média em bolha girada e cartões com contorno. */
export function Avaliacoes({ produtoId }: { produtoId: number }) {
  const { resumo, recarregar } = useAvaliacoes(produtoId);
  const form = useFormularioAvaliacao(produtoId, recarregar);
  const fotosRef = useRef<HTMLInputElement>(null);
  const [fotoAberta, setFotoAberta] = useState<string | null>(null);
  const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

  return (
    <section className="mt-14 border-t-2 border-ecom-text pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="relative">
          <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-3xl">Avaliações</h2>
          <span className="absolute -bottom-1.5 left-0 h-1.5 w-20 -rotate-2 rounded-full bg-ecom-secondary" />
        </div>
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 -rotate-6 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-secondary text-sm font-black text-ecom-secondary-foreground">
            {resumo.media.toFixed(1).replace('.', ',')}
          </span>
          <div>
            <Estrelas nota={resumo.media} tamanho={12} />
            <p className="mt-0.5 text-[9px] font-black uppercase text-ecom-muted">{resumo.total} {resumo.total === 1 ? 'avaliação' : 'avaliações'}</p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="space-y-4">
          {resumo.itens.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-ecom-text/30 px-5 py-10 text-center text-[10px] font-black uppercase text-ecom-muted">
              Ninguém avaliou ainda. Seja o primeiro!
            </p>
          ) : (
            resumo.itens.map((a, i) => (
              <article key={a.id} className={`rounded-2xl border-2 border-ecom-text bg-ecom-card p-4 shadow-[3px_3px_0_0_var(--color-ecom-text)] ${i % 2 ? 'rotate-[0.25deg]' : '-rotate-[0.25deg]'}`}>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-xs font-black uppercase text-ecom-text">{a.nome}</p>
                  <span className="shrink-0 text-[8px] font-black uppercase text-ecom-muted">{data(a.criadoEm)}</span>
                </div>
                <div className="mt-1.5"><Estrelas nota={a.nota} tamanho={11} /></div>
                {a.comentario && <p className="mt-2 text-sm font-medium leading-relaxed text-ecom-muted">{a.comentario}</p>}
                {a.fotos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {a.fotos.map((foto, j) => (
                      <button key={j} onClick={() => setFotoAberta(foto)} aria-label={`Ampliar foto ${j + 1}`} className="h-16 w-16 overflow-hidden rounded-xl border-2 border-ecom-text">
                        <img src={imageUrl(foto)} alt={`Foto da avaliação ${j + 1}`} className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>

        <div className="h-fit rounded-2xl border-2 border-ecom-text bg-ecom-card p-5 shadow-[4px_4px_0_0_var(--color-ecom-text)]">
          <h3 className="font-heading text-xl font-black uppercase text-ecom-text">Avalie!</h3>
          <div className="mt-3 flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" onClick={() => form.setNota(n)} aria-label={`Nota ${n}`}>
                <Star size={22} className={n <= form.nota ? 'fill-current text-ecom-secondary' : 'text-ecom-border'} />
              </button>
            ))}
          </div>
          <input
            value={form.nome}
            onChange={(e) => form.setNome(e.target.value)}
            placeholder="Seu nome"
            className="mt-4 w-full rounded-full border-2 border-ecom-text bg-ecom-bg px-4 py-2.5 text-sm font-semibold outline-none placeholder:text-ecom-muted"
          />
          <textarea
            value={form.comentario}
            onChange={(e) => form.setComentario(e.target.value)}
            rows={3}
            placeholder="O que achou? (opcional)"
            className="mt-3 w-full resize-y rounded-2xl border-2 border-ecom-text bg-ecom-bg px-4 py-2.5 text-sm font-semibold outline-none placeholder:text-ecom-muted"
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
              <span key={i} className="relative h-12 w-12 overflow-hidden rounded-lg border-2 border-ecom-text">
                <img src={imageUrl(foto)} alt="" className="h-full w-full object-cover" />
                <button onClick={() => form.removerFoto(i)} className="absolute right-0 top-0 bg-ecom-strong p-0.5 text-ecom-strong-foreground" aria-label="Remover foto"><X size={10} /></button>
              </span>
            ))}
            <button
              type="button"
              onClick={() => fotosRef.current?.click()}
              disabled={form.fotos.length >= 6 || form.enviandoFotos}
              className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-dashed border-ecom-text/40 text-ecom-muted hover:border-ecom-text disabled:opacity-40"
              aria-label="Adicionar foto"
            >
              {form.enviandoFotos ? <Loader2 size={14} className="animate-spin" /> : <Camera size={15} />}
            </button>
          </div>
          {form.erro && <p className="mt-2 text-xs font-bold text-red-600">{form.erro}</p>}
          <button
            onClick={form.enviar}
            disabled={form.enviando || form.enviandoFotos}
            className="mt-4 w-full rounded-full border-2 border-ecom-text bg-ecom-secondary py-3 text-[11px] font-black uppercase tracking-wider text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:opacity-50"
          >
            {form.enviando ? 'Enviando...' : 'Enviar avaliação'}
          </button>
        </div>
      </div>

      {fotoAberta && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-6" onClick={() => setFotoAberta(null)}>
          <img src={fotoAberta} alt="Foto da avaliação" className="max-h-[85vh] max-w-full rounded-xl border-4 border-white object-contain" />
          <button className="absolute right-5 top-5 text-white" aria-label="Fechar foto" onClick={() => setFotoAberta(null)}><X size={22} /></button>
        </div>
      )}
    </section>
  );
}
