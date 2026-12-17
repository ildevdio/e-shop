import { Info, CheckCircle2, AlertTriangle, XCircle, X } from 'lucide-react';
import { useAlertaStore, type TipoAlerta } from '../store/alertaStore';

const ESTILO: Record<TipoAlerta, { icone: typeof Info; cor: string; titulo: string }> = {
  info: { icone: Info, cor: 'bg-blue-100 text-blue-700', titulo: 'Aviso' },
  sucesso: { icone: CheckCircle2, cor: 'bg-emerald-100 text-emerald-700', titulo: 'Tudo certo' },
  erro: { icone: XCircle, cor: 'bg-red-100 text-red-700', titulo: 'Erro' },
  aviso: { icone: AlertTriangle, cor: 'bg-amber-100 text-amber-700', titulo: 'Atenção' },
};

/**
 * Alerta do sistema, no lugar do window.alert() nativo.
 *
 * É um modal simples com um botão de fechar: o alert nativo bloqueia a aba,
 * ignora o tema e não pode ser estilizado; este segue o visual do sistema.
 */
export default function AlertaGlobal() {
  const { mensagem, tipo, fechar } = useAlertaStore();
  if (!mensagem) return null;

  const cfg = ESTILO[tipo] ?? ESTILO.info;
  const Icone = cfg.icone;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4" onClick={fechar}>
      <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${cfg.cor}`}>
            <Icone size={20} />
          </div>
          <div className="flex-1 min-w-0 pt-0.5">
            <h3 className="text-sm font-bold text-gray-900">{cfg.titulo}</h3>
            <p className="text-sm text-gray-600 mt-1 break-words whitespace-pre-line">{mensagem}</p>
          </div>
          <button onClick={fechar} className="p-1.5 -m-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors shrink-0">
            <X size={16} />
          </button>
        </div>
        <div className="flex justify-end mt-5">
          <button onClick={fechar} className="px-5 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold hover:bg-primary transition-colors">
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
