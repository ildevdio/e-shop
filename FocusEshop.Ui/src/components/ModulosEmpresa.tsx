import { BarChart3, CreditCard, Database, MessageCircle, ShoppingBag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Flags dos módulos opcionais de uma empresa.
 *
 * A Focus liga/desliga no cadastro da empresa; a loja só lê. Manter as chaves
 * iguais às do backend evita um mapa de tradução a cada novo módulo.
 */
export interface ModulosFlags {
  moduloFinanceiroAtivo: boolean;
  moduloMercadoPagoAtivo: boolean;
  moduloWhatsappAtivo: boolean;
  moduloIfoodAtivo: boolean;
  moduloBancoExternoAtivo: boolean;
}

export const MODULOS_PADRAO: ModulosFlags = {
  moduloFinanceiroAtivo: false,
  moduloMercadoPagoAtivo: false,
  moduloWhatsappAtivo: false,
  moduloIfoodAtivo: false,
  moduloBancoExternoAtivo: false,
};

interface DefinicaoModulo {
  chave: keyof ModulosFlags;
  nome: string;
  descricao: string;
  etiqueta: string;
  icone: LucideIcon;
}

export const DEFINICOES_MODULOS: DefinicaoModulo[] = [
  {
    chave: 'moduloFinanceiroAtivo',
    nome: 'Financeiro',
    descricao: 'Liberação financeira de pedidos e bloqueio de clientes.',
    etiqueta: 'Em desenvolvimento',
    icone: BarChart3,
  },
  {
    chave: 'moduloMercadoPagoAtivo',
    nome: 'Integração Mercado Pago',
    descricao: 'Cobrança por cartão na vitrine com a conta da empresa.',
    etiqueta: 'Pagamentos',
    icone: CreditCard,
  },
  {
    chave: 'moduloWhatsappAtivo',
    nome: 'Integração WhatsApp',
    descricao: 'Atendimento e histórico de conversas do módulo de atendimentos.',
    etiqueta: 'Atendimento',
    icone: MessageCircle,
  },
  {
    chave: 'moduloIfoodAtivo',
    nome: 'Integração iFood',
    descricao: 'Recebimento de pedidos e catálogo sincronizado com o iFood.',
    etiqueta: 'Em desenvolvimento',
    icone: ShoppingBag,
  },
  {
    chave: 'moduloBancoExternoAtivo',
    nome: 'Banco de dados externo',
    descricao: 'Exportação de produtos para uma base externa da empresa.',
    etiqueta: 'Exportação',
    icone: Database,
  },
];

/** Nomes dos módulos ligados — usado nos chips da listagem. */
export function modulosAtivos(flags: Partial<ModulosFlags>): string[] {
  return DEFINICOES_MODULOS
    .filter((def) => flags[def.chave] === true)
    .map((def) => def.nome);
}

interface ModulosEmpresaProps {
  valores: ModulosFlags;
  onChange: (chave: keyof ModulosFlags, valor: boolean) => void;
  disabled?: boolean;
}

export default function ModulosEmpresa({ valores, onChange, disabled = false }: ModulosEmpresaProps) {
  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-gray-800">Módulos da empresa</h3>
        <p className="mt-0.5 text-xs text-gray-500">
          Ligue apenas o que a empresa contratou. O servidor guarda a decisão e as telas
          respeitam o que estiver desligado.
        </p>
      </div>

      <div className="divide-y divide-gray-200/70">
        {DEFINICOES_MODULOS.map((def) => {
          const Icone = def.icone;
          const ativo = valores[def.chave];
          return (
            <div key={def.chave} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${ativo ? 'bg-primary text-white' : 'bg-white text-gray-400 border border-gray-200'}`}>
                <Icone className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-gray-800">{def.nome}</p>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-500">
                    {def.etiqueta}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-gray-500">{def.descricao}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ativo}
                aria-label={`Ativar módulo ${def.nome}`}
                disabled={disabled}
                onClick={() => onChange(def.chave, !ativo)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-all disabled:cursor-not-allowed disabled:opacity-50 ${ativo ? 'bg-primary' : 'bg-gray-300'}`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full border border-gray-300 bg-white shadow-sm transition-all ${ativo ? 'left-6' : 'left-1'}`}
                />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
