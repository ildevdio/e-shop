import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';

export interface ColunaRelatorio<T> {
  chave: string;
  rotulo: string;
  alinhamento?: 'left' | 'right';
  /** Valor bruto usado na ordenação e na busca. */
  valor: (item: T) => string | number;
  /** Conteúdo da célula; por padrão mostra o `valor`. */
  render?: (item: T, indice: number) => ReactNode;
  /** Desliga a ordenação por esta coluna. */
  semOrdenacao?: boolean;
}

interface TabelaRelatorioProps<T> {
  colunas: ColunaRelatorio<T>[];
  dados: T[];
  chave: (item: T, indice: number) => string | number;
  /** Linhas por página (0 desliga a paginação). */
  porPagina?: number;
  placeholderBusca?: string;
  vazio?: string;
}

/**
 * Tabela dos relatórios: busca, ordenação por coluna (clique no cabeçalho) e
 * paginação. As colunas declaram o valor bruto (para ordenar/buscar) e,
 * opcionalmente, como renderizar a célula - assim badges e barras continuam
 * possíveis sem duplicar a lógica em cada aba.
 */
export default function TabelaRelatorio<T>({
  colunas,
  dados,
  chave,
  porPagina = 10,
  placeholderBusca = 'Buscar...',
  vazio = 'Nenhum dado encontrado.',
}: TabelaRelatorioProps<T>) {
  const [busca, setBusca] = useState('');
  const [ordem, setOrdem] = useState<{ chave: string; dir: 'asc' | 'desc' } | null>(null);
  const [pagina, setPagina] = useState(1);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    const lista = termo
      ? dados.filter(item => colunas.some(c => String(c.valor(item)).toLowerCase().includes(termo)))
      : dados;
    if (!ordem) return lista;
    const coluna = colunas.find(c => c.chave === ordem.chave);
    if (!coluna) return lista;
    const fator = ordem.dir === 'asc' ? 1 : -1;
    return [...lista].sort((a, b) => {
      const va = coluna.valor(a);
      const vb = coluna.valor(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * fator;
      return String(va).localeCompare(String(vb), 'pt-BR') * fator;
    });
  }, [dados, busca, ordem, colunas]);

  const totalPaginas = porPagina > 0 ? Math.max(1, Math.ceil(filtrados.length / porPagina)) : 1;
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = porPagina > 0
    ? filtrados.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina)
    : filtrados;

  const ordenarPor = (c: ColunaRelatorio<T>) => {
    if (c.semOrdenacao) return;
    setOrdem(o => o?.chave === c.chave
      ? { chave: c.chave, dir: o.dir === 'asc' ? 'desc' : 'asc' }
      : { chave: c.chave, dir: 'asc' });
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative min-w-48 max-w-xs flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={busca}
            onChange={e => { setBusca(e.target.value); setPagina(1); }}
            placeholder={placeholderBusca}
            className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-primary"
          />
        </div>
        <span className="text-xs text-gray-400">{filtrados.length} registro(s)</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200">
              {colunas.map(c => (
                <th key={c.chave} className={`pb-2 font-semibold text-gray-600 ${c.alinhamento === 'right' ? 'text-right' : ''}`}>
                  <button
                    type="button"
                    onClick={() => ordenarPor(c)}
                    disabled={c.semOrdenacao}
                    className={`inline-flex items-center gap-1 ${c.semOrdenacao ? '' : 'hover:text-gray-900'}`}
                  >
                    {c.rotulo}
                    {!c.semOrdenacao && (ordem?.chave === c.chave
                      ? (ordem.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)
                      : <ArrowUpDown size={12} className="opacity-40" />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiveis.length === 0 ? (
              <tr><td colSpan={colunas.length} className="py-8 text-center text-gray-400">{vazio}</td></tr>
            ) : visiveis.map((item, i) => (
              <tr key={chave(item, i)} className="border-b border-gray-100">
                {colunas.map(c => (
                  <td key={c.chave} className={`py-3 ${c.alinhamento === 'right' ? 'text-right' : ''}`}>
                    {c.render ? c.render(item, (paginaAtual - 1) * porPagina + i) : c.valor(item)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {porPagina > 0 && totalPaginas > 1 && (
        <div className="mt-3 flex items-center justify-between text-xs text-gray-500">
          <span>Página {paginaAtual} de {totalPaginas}</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={paginaAtual <= 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 disabled:opacity-40">
              <ChevronLeft size={14} />
            </button>
            <button type="button" onClick={() => setPagina(p => Math.min(totalPaginas, p + 1))} disabled={paginaAtual >= totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 disabled:opacity-40">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
