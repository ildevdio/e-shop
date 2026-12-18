/**
 * Gráficos leves dos relatórios - SVG puro, sem biblioteca externa.
 */

const formatarBrl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

interface PontoGrafico {
  rotulo: string;
  valor: number;
}

/**
 * Linha/área de tendência. Cada ponto tem <title>, que vira o tooltip
 * nativo do navegador ao passar o mouse.
 */
export function GraficoLinha({ dados, altura = 180 }: { dados: PontoGrafico[]; altura?: number }) {
  if (dados.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">Nenhum dado no período.</p>;
  }

  const largura = 600;
  const margem = 10;
  const max = Math.max(...dados.map(d => d.valor), 1);
  const passoX = dados.length > 1 ? largura / (dados.length - 1) : 0;
  const pontos = dados.map((d, i) => ({
    x: dados.length > 1 ? i * passoX : largura / 2,
    y: altura - margem - (d.valor / max) * (altura - margem * 2),
  }));

  const linha = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const area = `${linha} L${largura} ${altura} L0 ${altura} Z`;
  const pico = Math.max(...dados.map(d => d.valor));

  return (
    <div>
      <svg viewBox={`0 0 ${largura} ${altura}`} className="w-full" role="img" aria-label="Gráfico de tendência do período">
        <defs>
          <linearGradient id="grafico-linha-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5500b2" stopOpacity="0.25" />
            <stop offset="1" stopColor="#5500b2" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(f => (
          <line key={f} x1="0" x2={largura} y1={altura * f} y2={altura * f} stroke="#e5e7eb" strokeDasharray="4 4" />
        ))}
        <path d={area} fill="url(#grafico-linha-area)" />
        <path d={linha} fill="none" stroke="#5500b2" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pontos.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="4" fill="#ffffff" stroke="#5500b2" strokeWidth="2">
            <title>{`${dados[i].rotulo}: ${formatarBrl(dados[i].valor)}`}</title>
          </circle>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-gray-400">
        <span>{dados[0].rotulo}</span>
        <span className="font-medium text-gray-500">pico: {formatarBrl(pico)}</span>
        <span>{dados[dados.length - 1].rotulo}</span>
      </div>
    </div>
  );
}

const CORES_ROSCA = ['#5500b2', '#9f88f0', '#23024f', '#a78bfa', '#7c3aed', '#c4b5fd', '#4c1d95', '#e9d5ff'];

/** Rosca de participação (ex.: vendas por meio de pagamento), com legenda. */
export function GraficoRosca({ dados, centro }: { dados: PontoGrafico[]; centro?: string }) {
  const total = dados.reduce((s, d) => s + d.valor, 0);
  if (total <= 0) {
    return <p className="py-8 text-center text-sm text-gray-400">Nenhum dado no período.</p>;
  }

  const raio = 70;
  const circ = 2 * Math.PI * raio;
  let acumulado = 0;

  return (
    <div className="flex flex-wrap items-center justify-center gap-6 py-2">
      <svg viewBox="0 0 180 180" className="h-44 w-44 shrink-0" role="img" aria-label="Gráfico de participação">
        <g transform="rotate(-90 90 90)">
          {dados.map((d, i) => {
            const fracao = d.valor / total;
            const traco = fracao * circ;
            const el = (
              <circle
                key={i}
                cx="90"
                cy="90"
                r={raio}
                fill="none"
                stroke={CORES_ROSCA[i % CORES_ROSCA.length]}
                strokeWidth="26"
                strokeDasharray={`${traco} ${circ - traco}`}
                strokeDashoffset={-acumulado * circ}
              >
                <title>{`${d.rotulo}: ${formatarBrl(d.valor)} (${(fracao * 100).toFixed(1)}%)`}</title>
              </circle>
            );
            acumulado += fracao;
            return el;
          })}
        </g>
        <text x="90" y="88" textAnchor="middle" className="fill-gray-900 text-xl font-bold">{dados.length}</text>
        <text x="90" y="103" textAnchor="middle" className="fill-gray-400 text-[9px] uppercase tracking-wider">{centro ?? 'meios'}</text>
      </svg>
      <ul className="min-w-40 space-y-1.5 text-sm">
        {dados.map((d, i) => (
          <li key={i} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: CORES_ROSCA[i % CORES_ROSCA.length] }} />
            <span className="min-w-0 truncate text-gray-700">{d.rotulo}</span>
            <span className="ml-auto shrink-0 text-xs font-semibold text-gray-500">{((d.valor / total) * 100).toFixed(1)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
