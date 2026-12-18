import { useEffect, useRef } from 'react';

interface HalftoneInterativoProps {
  className?: string;
  /** Cor dos pontos e da grade em "r,g,b". */
  cor?: string;
  /** Opacidade dos pontos fora do foco. */
  base?: number;
  /** Opacidade dos pontos sob o cursor. */
  destaque?: number;
  /** Raio do foco que segue o mouse, em px. */
  raio?: number;
  /** Espaçamento da malha de pontos. */
  passo?: number;
  /** Espaçamento da grade ortogonal. 0 desliga a grade. */
  grade?: number;
}

/**
 * Fundo assinatura da marca: trama de pontos (Halftone) + grade ortogonal,
 * reagindo ao mouse.
 *
 * A camada base deriva lentamente (classe halftone-deriva, animação em
 * index.css); uma segunda camada mais forte é mascarada por um radial que
 * acompanha o cursor (CSS vars --mx/--my atualizadas num listener passivo de
 * pointermove na janela - o componente é pointer-events-none, então o mouse
 * precisa ser ouvido fora dele).
 */
export default function HalftoneInterativo({
  className,
  cor = '255,255,255',
  base = 0.08,
  destaque = 0.32,
  raio = 190,
  passo = 16,
  grade = 72,
}: HalftoneInterativoProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mover = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    window.addEventListener('pointermove', mover, { passive: true });
    return () => window.removeEventListener('pointermove', mover);
  }, []);

  const mascara = `radial-gradient(circle ${raio}px at var(--mx, 50%) var(--my, 30%), #000 0%, transparent 100%)`;

  return (
    <div ref={ref} aria-hidden="true" className={`pointer-events-none absolute overflow-hidden ${className ?? ''}`}>
      {/* Pontos em deriva lenta */}
      <div
        className="halftone-deriva absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(rgba(${cor},${base}) 1.5px, transparent 1.5px)`,
          backgroundSize: `${passo}px ${passo}px`,
        }}
      />
      {/* Foco que segue o cursor */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(rgba(${cor},${destaque}) 1.8px, transparent 1.8px)`,
          backgroundSize: `${passo}px ${passo}px`,
          maskImage: mascara,
          WebkitMaskImage: mascara,
        }}
      />
      {/* Grade ortogonal */}
      {grade > 0 && (
        <div
          className="absolute inset-0"
          style={{
            backgroundImage:
              `linear-gradient(rgba(${cor},0.07) 1px, transparent 1px), ` +
              `linear-gradient(90deg, rgba(${cor},0.07) 1px, transparent 1px)`,
            backgroundSize: `${grade}px ${grade}px`,
          }}
        />
      )}
    </div>
  );
}
