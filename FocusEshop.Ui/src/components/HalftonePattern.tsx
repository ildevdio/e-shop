/**
 * Trama de pontos (Halftone) - textura assinatura da Focus V4.
 *
 * Pontos em grade regular com máscara de degradê: densos na base, sumindo no
 * topo. Puramente decorativa (aria-hidden) e sem capturar o ponteiro - o
 * conteúdo fica por cima.
 */
export default function HalftonePattern({
  className,
  cor = '255,255,255',
  opacidade = 0.18,
  passo = 18,
}: {
  /** Posicionamento (ex.: "inset-0"). */
  className?: string;
  /** Cor dos pontos em "r,g,b". Padrão: branco. */
  cor?: string;
  /** Opacidade máxima dos pontos (0 a 1). */
  opacidade?: number;
  /** Espaçamento da grade em px. */
  passo?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${className ?? ''}`}
      style={{
        backgroundImage: `radial-gradient(rgba(${cor},${opacidade}) 1.5px, transparent 1.5px)`,
        backgroundSize: `${passo}px ${passo}px`,
        maskImage: 'linear-gradient(to bottom, transparent 0%, black 60%, black 100%)',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 60%, black 100%)',
      }}
    />
  );
}
