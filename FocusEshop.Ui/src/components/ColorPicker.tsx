import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Seletor de cor do sistema.
 *
 * Substitui o `<input type="color">` nativo, que abre o diálogo do sistema
 * operacional e ignora o visual da aplicação. A escolha acontece num popover
 * com o quadro de cores de editor de desenho - roda de matiz com triângulo de
 * saturação/valor -, mais paleta rápida, HEX e canais RGB.
 */
const PALETA = [
  '#5500b2', '#000000', '#ffffff', '#71717a', '#e5e7eb', '#f97316',
  '#dc2626', '#f87171', '#fb923c', '#fbbf24', '#a3e635', '#16a34a',
  '#4ade80', '#2dd4bf', '#38bdf8', '#2563eb', '#60a5fa', '#a78bfa',
  '#7c3aed', '#f472b6',
];

const HEX_VALIDO = /^#[0-9a-fA-F]{6}$/;

function paraRgb(hex: string): [number, number, number] {
  if (!HEX_VALIDO.test(hex)) return [0, 0, 0];
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function deRgb(r: number, g: number, b: number): string {
  const canal = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${canal(r)}${canal(g)}${canal(b)}`;
}

function hexParaHsv(hex: string): { h: number; s: number; v: number } {
  const [r, g, b] = paraRgb(hex).map(n => n / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function hsvParaHex(h: number, s: number, v: number): string {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return deRgb((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

// Triângulo SV no viewBox 0..100: A = matiz pura, B = branco, C = preto.
const A = { x: 50, y: 12 };
const B = { x: 14, y: 82 };
const C = { x: 86, y: 82 };

interface ColorPickerProps {
  valor: string;
  onChange: (cor: string) => void;
  titulo?: string;
  /** Botão largo (formulários) em vez do quadradinho compacto. */
  largo?: boolean;
}

export default function ColorPicker({ valor, onChange, titulo = 'Escolher cor', largo = false }: ColorPickerProps) {
  const [aberto, setAberto] = useState(false);
  const [hex, setHex] = useState(valor);
  const [hsv, setHsv] = useState(() => hexParaHsv(valor));
  const rodaRef = useRef<HTMLDivElement>(null);
  const arrastando = useRef<'anel' | 'sv' | null>(null);

  // Sincroniza quando a cor muda por fora (paleta, HEX, RGB digitado).
  useEffect(() => {
    setHex(valor);
    if (hsvParaHex(hsv.h, hsv.s, hsv.v) !== valor.toLowerCase()) {
      setHsv(hexParaHsv(valor));
    }
  }, [valor]);

  // Enquanto o modal está aberto, a página atrás não rola - o quadro de
  // cores captura o ponteiro e o scroll não pode "escapar" para o fundo.
  useEffect(() => {
    if (!aberto) return;
    const overflowOriginal = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflowOriginal; };
  }, [aberto]);

  const aplicarHex = (v: string) => {
    setHex(v);
    if (HEX_VALIDO.test(v)) onChange(v.toLowerCase());
  };

  const aplicarRgb = (nr: number, ng: number, nb: number) => {
    const v = deRgb(nr, ng, nb);
    setHex(v);
    onChange(v);
  };

  const aplicarHsv = (h: number, s: number, v: number) => {
    setHsv({ h, s, v });
    const cor = hsvParaHex(h, s, v);
    setHex(cor);
    onChange(cor);
  };

  /** Arrasto no anel de matiz. */
  const moverAnel = (e: React.PointerEvent) => {
    const el = rodaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const raio = rect.width / 2;
    const dist = Math.hypot(dx, dy);
    if (arrastando.current !== 'anel' && dist < raio * 0.76) return;
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    ang = (ang + 360) % 360;
    aplicarHsv((ang + 90) % 360, hsv.s, hsv.v);
  };

  /** Arrasto no triângulo SV, via coordenadas baricêntricas. */
  const moverTriangulo = (e: React.PointerEvent<SVGElement>) => {
    const svg = e.currentTarget.ownerSVGElement ?? (e.currentTarget as unknown as SVGSVGElement);
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;

    const det = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
    let wA = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / det;
    let wB = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / det;
    let wC = 1 - wA - wB;

    // Fora do triângulo: projeta na borda (zera o negativo e renormaliza).
    wA = Math.max(0, wA);
    wB = Math.max(0, wB);
    wC = Math.max(0, wC);
    const soma = wA + wB + wC;
    if (soma <= 0) return;
    wA /= soma; wB /= soma; wC /= soma;

    const v = wA + wB;
    const s = v > 0 ? wA / v : 0;
    aplicarHsv(hsv.h, s, v);
  };

  const [r, g, b] = paraRgb(HEX_VALIDO.test(hex) ? hex : valor);
  // Posições dos marcadores.
  const angRad = ((hsv.h - 90) * Math.PI) / 180;
  const marcadorAnel = { left: `${50 + 44.5 * Math.cos(angRad)}%`, top: `${50 + 44.5 * Math.sin(angRad)}%` };
  const marcadorSv = {
    x: A.x * (hsv.s * hsv.v) + B.x * (hsv.v * (1 - hsv.s)) + C.x * (1 - hsv.v),
    y: A.y * (hsv.s * hsv.v) + B.y * (hsv.v * (1 - hsv.s)) + C.y * (1 - hsv.v),
  };

  return (
    <div className="relative">
      {largo ? (
        <button
          type="button"
          onClick={() => setAberto(a => !a)}
          className="w-full h-[42px] flex items-center gap-2.5 px-2 rounded-xl border border-gray-200 bg-white hover:border-gray-300 transition-colors"
          title={titulo}
        >
          <span className="h-7 w-7 shrink-0 rounded-lg border border-black/10" style={{ backgroundColor: valor }} />
          <span className="font-mono text-xs uppercase text-gray-600">{valor}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setAberto(a => !a)}
          className="w-9 h-9 rounded-xl border border-gray-200 shadow-sm hover:scale-110 transition-transform"
          style={{ backgroundColor: valor }}
          title={titulo}
        />
      )}

      {aberto && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          onMouseDown={() => setAberto(false)}
        >
        <div className="w-64 rounded-2xl border border-gray-200 bg-white p-3 shadow-xl" onMouseDown={e => e.stopPropagation()}>
          {/* Quadro de cores: roda de matiz + triângulo saturação/valor */}
          <div
            ref={rodaRef}
            className="relative mx-auto h-40 w-40 touch-none select-none"
            onPointerDown={e => { arrastando.current = 'anel'; e.currentTarget.setPointerCapture(e.pointerId); moverAnel(e); }}
            onPointerMove={e => { if (arrastando.current === 'anel') moverAnel(e); }}
            onPointerUp={() => { arrastando.current = null; }}
            onPointerCancel={() => { arrastando.current = null; }}
          >
            <div
              className="pointer-events-none absolute inset-0 rounded-full"
              style={{
                background: 'conic-gradient(#ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                WebkitMask: 'radial-gradient(circle, transparent 0 76%, #000 77% 100%)',
                mask: 'radial-gradient(circle, transparent 0 76%, #000 77% 100%)',
              }}
            />
            {/* Marcador da matiz */}
            <span
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ring-1 ring-black/30"
              style={{ ...marcadorAnel, backgroundColor: `hsl(${hsv.h}, 100%, 50%)` }}
            />
            <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full touch-none">
              <defs>
                <linearGradient id="cp-branco" gradientUnits="userSpaceOnUse" x1={B.x} y1={B.y} x2={(A.x + C.x) / 2} y2={(A.y + C.y) / 2}>
                  <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="cp-preto" gradientUnits="userSpaceOnUse" x1={C.x} y1={C.y} x2={(A.x + B.x) / 2} y2={(A.y + B.y) / 2}>
                  <stop offset="0" stopColor="#000000" stopOpacity="1" />
                  <stop offset="1" stopColor="#000000" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon
                points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`}
                fill={`hsl(${hsv.h}, 100%, 50%)`}
                className="cursor-crosshair"
                onPointerDown={e => { e.stopPropagation(); arrastando.current = 'sv'; e.currentTarget.setPointerCapture(e.pointerId); moverTriangulo(e); }}
                onPointerMove={e => { if (arrastando.current === 'sv') moverTriangulo(e); }}
                onPointerUp={() => { arrastando.current = null; }}
                onPointerCancel={() => { arrastando.current = null; }}
              />
              <polygon points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`} fill="url(#cp-branco)" className="pointer-events-none" />
              <polygon points={`${A.x},${A.y} ${B.x},${B.y} ${C.x},${C.y}`} fill="url(#cp-preto)" className="pointer-events-none" />
              <circle cx={marcadorSv.x} cy={marcadorSv.y} r={3.5} fill="none" stroke="#ffffff" strokeWidth={1.5} className="pointer-events-none" />
              <circle cx={marcadorSv.x} cy={marcadorSv.y} r={4.75} fill="none" stroke="#000000" strokeOpacity={0.5} strokeWidth={0.75} className="pointer-events-none" />
            </svg>
          </div>

          {/* Paleta rápida */}
          <div className="mt-3 grid grid-cols-10 gap-1">
            {PALETA.map(cor => (
              <button
                key={cor}
                type="button"
                onClick={() => { setHex(cor); onChange(cor); }}
                className={`h-5 w-5 rounded-md border border-black/10 transition-transform hover:scale-110 ${valor.toLowerCase() === cor ? 'ring-2 ring-offset-1 ring-gray-400' : ''}`}
                style={{ backgroundColor: cor }}
                title={cor}
              />
            ))}
          </div>

          <div className="mt-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">HEX</label>
            <input
              value={hex}
              onChange={e => aplicarHex(e.target.value)}
              onBlur={() => { if (!HEX_VALIDO.test(hex)) setHex(valor); }}
              className="w-full border border-gray-200 rounded-lg px-2 py-1.5 font-mono text-xs uppercase outline-none focus:border-primary"
              placeholder="#000000"
              maxLength={7}
            />
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {([['R', r, (v: number) => aplicarRgb(v, g, b)], ['G', g, (v: number) => aplicarRgb(r, v, b)], ['B', b, (v: number) => aplicarRgb(r, g, v)]] as const).map(([rotulo, canal, setCanal]) => (
              <div key={rotulo}>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">{rotulo}</label>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={canal}
                  onChange={e => setCanal(parseInt(e.target.value) || 0)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-primary"
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <span className="flex-1 h-8 rounded-lg border border-black/10" style={{ backgroundColor: HEX_VALIDO.test(hex) ? hex : valor }} />
            <button type="button" onClick={() => setAberto(false)} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-semibold">OK</button>
          </div>
        </div>
        </div>,
        document.body
      )}
    </div>
  );
}
