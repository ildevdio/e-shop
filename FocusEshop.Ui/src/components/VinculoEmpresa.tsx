import { useMemo, useState } from 'react';
import { Building2, Check, Loader2, Search, X } from 'lucide-react';

export type ModoVinculo = 'matriz' | 'filial';

export interface EmpresaBusca {
  id: number;
  nomeEmpresa: string;
  slug?: string;
  empresaMatrizId?: number | null;
}

export interface VinculoValor {
  /** Desligado = empresa independente (sem matriz e sem filiais). */
  ehFilial: boolean;
  /** Com o vínculo ligado, a empresa é a matriz do grupo ou uma filial. */
  modo: ModoVinculo;
  /** Usado no modo filial: a matriz escolhida. */
  matrizId: number;
  /** Usado no modo matriz: as empresas que passam a ser filiais desta. */
  filiaisIds: number[];
}

export const VINCULO_PADRAO: VinculoValor = {
  ehFilial: false,
  modo: 'filial',
  matrizId: 0,
  filiaisIds: [],
};

interface VinculoEmpresaProps {
  empresas: EmpresaBusca[];
  valor: VinculoValor;
  onChange: (valor: VinculoValor) => void;
  /** Empresa em edição. Ausente no cadastro de uma empresa nova. */
  empresaAtualId?: number;
  /** Chamado ao alternar o vínculo/modo para recarregar a base consultada. */
  onRecarregar?: () => void | Promise<void>;
  carregando?: boolean;
}

/** Todas as filiais (diretas e indiretas) de uma empresa. */
function descendentesDe(id: number, empresas: EmpresaBusca[]): Set<number> {
  const encontrados = new Set<number>();
  const fila = [id];
  while (fila.length > 0) {
    const atual = fila.shift() as number;
    for (const empresa of empresas) {
      if (empresa.empresaMatrizId === atual && !encontrados.has(empresa.id)) {
        encontrados.add(empresa.id);
        fila.push(empresa.id);
      }
    }
  }
  return encontrados;
}

/** Cadeia de matrizes acima de uma empresa. */
function ancestraisDe(id: number, empresas: EmpresaBusca[]): Set<number> {
  const encontrados = new Set<number>();
  let atual = empresas.find((e) => e.id === id)?.empresaMatrizId ?? null;
  while (atual != null && !encontrados.has(atual)) {
    encontrados.add(atual);
    atual = empresas.find((e) => e.id === atual)?.empresaMatrizId ?? null;
  }
  return encontrados;
}

export default function VinculoEmpresa({
  empresas,
  valor,
  onChange,
  empresaAtualId,
  onRecarregar,
  carregando = false,
}: VinculoEmpresaProps) {
  const [busca, setBusca] = useState('');

  // Empresas que não podem ser escolhidas porque criariam um ciclo
  // (matriz virando filial da própria filial, ou filial virando matriz da
  // própria matriz). O servidor também valida; aqui é só para não oferecer
  // uma opção que vai ser recusada depois.
  const bloqueadas = useMemo(() => {
    if (empresaAtualId == null) return new Set<number>();
    return valor.modo === 'filial'
      ? descendentesDe(empresaAtualId, empresas)
      : ancestraisDe(empresaAtualId, empresas);
  }, [empresas, empresaAtualId, valor.modo]);

  const disponiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return empresas.filter((empresa) => {
      if (empresa.id === empresaAtualId) return false;
      if (bloqueadas.has(empresa.id)) return false;
      if (!termo) return true;
      return empresa.nomeEmpresa.toLowerCase().includes(termo)
        || (empresa.slug ?? '').toLowerCase().includes(termo);
    });
  }, [empresas, busca, empresaAtualId, bloqueadas]);

  const nomePorId = (id: number) => empresas.find((e) => e.id === id)?.nomeEmpresa ?? `Empresa #${id}`;

  const alternarVinculo = () => {
    const ligando = !valor.ehFilial;
    // Preserva as escolhas dos dois modos. Desligar sem salvar não deve apagar
    // o que o usuário já tinha selecionado; o descarte acontece no save.
    onChange({ ...valor, ehFilial: ligando });
    if (ligando) void onRecarregar?.();
  };

  const mudarModo = (modo: ModoVinculo) => {
    if (modo === valor.modo) return;
    // Também preserva as escolhas do outro modo. Limpar aqui fazia
    // Matriz → Filial → Matriz perder as filiais e, ao salvar, desvinculá-las.
    onChange({ ...valor, modo });
    void onRecarregar?.();
  };

  const selecionar = (empresa: EmpresaBusca) => {
    if (valor.modo === 'filial') {
      onChange({ ...valor, matrizId: empresa.id });
      setBusca('');
      return;
    }

    const jaSelecionada = valor.filiaisIds.includes(empresa.id);
    onChange({
      ...valor,
      filiaisIds: jaSelecionada
        ? valor.filiaisIds.filter((id) => id !== empresa.id)
        : [...valor.filiaisIds, empresa.id],
    });
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Vínculo entre empresas</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            Ligue se esta empresa faz parte de um grupo com matriz e filiais.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={valor.ehFilial}
          aria-label="É filial?"
          onClick={alternarVinculo}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-all ${valor.ehFilial ? 'bg-primary' : 'bg-gray-300'}`}
        >
          <span className={`absolute top-1 h-4 w-4 rounded-full border border-gray-300 bg-white shadow-sm transition-all ${valor.ehFilial ? 'left-6' : 'left-1'}`} />
        </button>
      </div>

      {!valor.ehFilial ? (
        <p className="mt-3 rounded-lg border border-dashed border-gray-200 bg-white px-3 py-2 text-xs text-gray-500">
          Empresa independente. Nenhuma matriz ou filial será vinculada.
        </p>
      ) : (
        <div className="relative mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => mudarModo('matriz')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                valor.modo === 'matriz'
                  ? 'border-primary bg-primary text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Building2 className="h-4 w-4" />
              Matriz
            </button>
            <button
              type="button"
              onClick={() => mudarModo('filial')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                valor.modo === 'filial'
                  ? 'border-primary bg-primary text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Building2 className="h-4 w-4" />
              Filial
            </button>
          </div>

          <p className="text-xs text-gray-500">
            {valor.modo === 'matriz'
              ? 'Esta empresa é a matriz. Busque e selecione as empresas que serão filiais dela.'
              : 'Esta empresa é filial. Busque e selecione a empresa matriz do grupo.'}
          </p>

          {valor.modo === 'filial' && valor.matrizId > 0 && (
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                Matriz: {nomePorId(valor.matrizId)}
                <button type="button" onClick={() => onChange({ ...valor, matrizId: 0 })} className="rounded-full p-0.5 hover:bg-primary/20" aria-label="Remover matriz">
                  <X className="h-3 w-3" />
                </button>
              </span>
            </div>
          )}

          {valor.modo === 'matriz' && valor.filiaisIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {valor.filiaisIds.map((id) => (
                <span key={id} className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                  {nomePorId(id)}
                  <button
                    type="button"
                    onClick={() => onChange({ ...valor, filiaisIds: valor.filiaisIds.filter((filialId) => filialId !== id) })}
                    className="rounded-full p-0.5 hover:bg-primary/20"
                    aria-label={`Remover ${nomePorId(id)}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={valor.modo === 'filial' ? 'Buscar empresa matriz por nome ou slug...' : 'Buscar empresas para vincular como filiais...'}
              className="w-full rounded-lg border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              disabled={carregando}
            />
          </div>

          <div className="max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white">
            {carregando ? (
              <div className="flex items-center justify-center gap-2 px-3 py-6 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Consultando empresas...
              </div>
            ) : disponiveis.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-gray-400">
                {empresas.length === 0
                  ? 'Nenhuma empresa cadastrada para vincular.'
                  : 'Nenhuma empresa encontrada para esta busca.'}
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {disponiveis.map((empresa) => {
                  const selecionada = valor.modo === 'filial'
                    ? valor.matrizId === empresa.id
                    : valor.filiaisIds.includes(empresa.id);
                  return (
                    <li key={empresa.id}>
                      <button
                        type="button"
                        onClick={() => selecionar(empresa)}
                        className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm transition-colors ${
                          selecionada ? 'bg-primary/5 text-primary' : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <Building2 className="h-4 w-4 shrink-0 text-gray-400" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{empresa.nomeEmpresa}</span>
                          {empresa.slug && <span className="block truncate text-[11px] text-gray-400">/{empresa.slug}</span>}
                        </span>
                        {selecionada && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {carregando && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/70 backdrop-blur-sm">
              <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 shadow-sm">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                Atualizando empresas consultadas...
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
