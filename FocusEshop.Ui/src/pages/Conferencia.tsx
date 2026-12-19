import { alerta } from '../store/alertaStore';
import { useState, useEffect, useRef, useCallback } from 'react';
import {
  QrCode, CheckCircle2, ArrowLeft, Package, Hand, AlertTriangle, Barcode, XCircle, Printer, Trash2
} from 'lucide-react';
import {
  conferenciaService,
  ErroConferencia,
  type Pedido,
} from '../services/conferenciaService';
import {
  impressaoService,
  ErroImpressao,
  type TipoEtiqueta,
  type TrabalhoImpressao,
} from '../services/impressaoService';
import { pedidoService } from '../services/pedidoService';
import PageHeader from '../components/PageHeader';
import { STATUS_PEDIDO_LABEL, STATUS_PEDIDO_CORES } from '../constants/statusPedido';
import EtiquetaImpressao from './EtiquetaImpressao';

interface ItemConferencia {
  id: number;
  nome: string;
  quantidade: number;
  codigoBarras: string | null;
  conferido: boolean;
  conferidoPor: string | null;
}

/** Retorno do bip, mostrado na área de feedback ao lado do leitor. */
type RetornoBip =
  | { tom: 'ok'; texto: string }
  | { tom: 'alerta'; texto: string }
  | { tom: 'erro'; texto: string };

/**
 * Os itens da tela são cópia do que o servidor respondeu, nunca estado local de
 * conferido. Antes cada clique só mudava o React e o pedido seguia para
 * entrega sem o servidor ter visto item nenhum — a tela prometia uma
 * verificação que não acontecia.
 */
function paraItens(pedido: Pedido): ItemConferencia[] {
  return (pedido.itens ?? []).map(it => ({
    id: it.id,
    nome: it.produto?.nome ?? `Item #${it.id}`,
    quantidade: it.quantidade,
    codigoBarras: it.codigoBarras,
    conferido: it.conferido,
    conferidoPor: it.conferidoPorUsuario?.nome ?? null,
  }));
}

export default function Conferencia() {
  const [telaAtiva, setTelaAtiva] = useState<'lista' | 'conferencia'>('lista');
  const [pedidoSelecionado, setPedidoSelecionado] = useState<Pedido | null>(null);
  const [itensConferencia, setItensConferencia] = useState<ItemConferencia[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  const [codigo, setCodigo] = useState('');
  const [retornoBip, setRetornoBip] = useState<RetornoBip | null>(null);
  const [bipando, setBipando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [erroFinalizar, setErroFinalizar] = useState<string | null>(null);

  // Etiquetas. O pedido conferido é o momento em que a etiqueta sai: depois
  // disso o produto vai para a caixa, e papel já impresso não se corrige.
  const [emitindo, setEmitindo] = useState<TipoEtiqueta | null>(null);
  const [erroEtiqueta, setErroEtiqueta] = useState<string | null>(null);
  const [itensSemProduto, setItensSemProduto] = useState<number[]>([]);
  const [emitidos, setEmitidos] = useState<TrabalhoImpressao[]>([]);
  const [trabalhoAberto, setTrabalhoAberto] = useState<number | null>(null);

  // O leitor de código de barras é um teclado que digita e dá Enter. O campo
  // precisa estar sempre focado, senão o operador bipa e nada acontece — e o
  // sintoma parece "o bipador está com defeito".
  const campoCodigo = useRef<HTMLInputElement>(null);
  const focarLeitor = useCallback(() => campoCodigo.current?.focus(), []);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroLista(null);
    try {
      setPedidos(await conferenciaService.getPedidosEmConferencia());
    } catch (erro) {
      // Antes virava lista vazia: servidor fora do ar e esteira sem trabalho
      // apareciam igual na tela, e o operador achava que não tinha o que fazer.
      setPedidos([]);
      setErroLista(
        erro instanceof ErroConferencia
          ? erro.message
          : 'Não foi possível carregar os pedidos de conferência.'
      );
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const abrirConferencia = async (pedido: Pedido) => {
    if (pedido.status === 'Pendente') {
      const ok = await pedidoService.iniciarConferencia(pedido.id);
      if (!ok) { alerta('Erro ao iniciar conferência.'); return; }
    }
    setPedidoSelecionado({ ...pedido, status: 'EmConferencia' });
    setItensConferencia(paraItens(pedido));
    setCodigo('');
    setRetornoBip(null);
    setErroFinalizar(null);
    setTelaAtiva('conferencia');
  };

  const marcarItem = async (itemId: number) => {
    const alvo = itensConferencia.find(i => i.id === itemId);
    if (!alvo) return;

    // Otimista só na aparência: o estado local muda e é rebaixado se o servidor
    // recusar, para o clique não engolir resposta.
    const anterior = itensConferencia;
    setItensConferencia(itens => itens.map(i =>
      i.id === itemId ? { ...i, conferido: !i.conferido, conferidoPor: null } : i
    ));
    setErroFinalizar(null);

    try {
      await conferenciaService.conferirItem(pedidoSelecionado!.id, itemId);
      focarLeitor();
    } catch (erro) {
      setItensConferencia(anterior);
      setRetornoBip({
        tom: 'erro',
        texto: erro instanceof ErroConferencia ? erro.message : 'Não foi possível conferir o item.',
      });
    }
  };

  const bipar = async (e: React.FormEvent) => {
    e.preventDefault();
    const lido = codigo.trim();
    if (lido.length === 0 || !pedidoSelecionado) return;

    setBipando(true);
    setRetornoBip(null);
    try {
      const resultado = await conferenciaService.conferirPorCodigo(pedidoSelecionado.id, lido);

      switch (resultado.situacao) {
        case 'conferido':
          setItensConferencia(itens => itens.map(i =>
            i.id === resultado.itemId ? { ...i, conferido: true } : i
          ));
          setRetornoBip({ tom: 'ok', texto: `${resultado.nome ?? 'Item'} conferido.` });
          break;
        case 'jaConferido':
          setRetornoBip({ tom: 'alerta', texto: 'Este item já estava conferido.' });
          break;
        case 'ambiguo':
          setRetornoBip({
            tom: 'erro',
            texto: `Código ${resultado.codigo} está em ${resultado.itens.length} itens deste pedido. Confira o cadastro.`,
          });
          break;
        case 'foraDoPedido':
          setRetornoBip({ tom: 'erro', texto: `O código ${resultado.codigo} não pertence a este pedido.` });
          break;
        default:
          setRetornoBip({ tom: 'erro', texto: 'Não foi possível ler o código.' });
      }
    } catch (erro) {
      setRetornoBip({
        tom: 'erro',
        texto: erro instanceof ErroConferencia ? erro.message : 'Não foi possível falar com o servidor.',
      });
    } finally {
      setCodigo('');
      setBipando(false);
      // O leitor devolve o foco para o próximo bip sem o operador clicar de novo.
      focarLeitor();
    }
  };

  const finalizarConferencia = async () => {
    if (!pedidoSelecionado) return;
    setFinalizando(true);
    setErroFinalizar(null);
    try {
      const resultado = await conferenciaService.concluirConferencia(pedidoSelecionado.id);
      if (!resultado.ok) {
        // O servidor é quem sabe o que falta. A tela mostra a contagem dele em
        // vez de estimar, e a lista vai para o topo para o operador não
        // precisar caçar o item.
        setErroFinalizar(
          `Faltam ${resultado.itensPendentes} item(ns): ${resultado.itens.map(i => i.nome).join(', ')}.`
        );
        return;
      }
      setTelaAtiva('lista');
      setPedidoSelecionado(null);
      await carregar();
    } catch (erro) {
      setErroFinalizar(
        erro instanceof ErroConferencia ? erro.message : 'Não foi possível concluir a conferência.'
      );
    } finally {
      setFinalizando(false);
    }
  };

  const confirmarRetirada = async (pedidoId: number) => {
    const ok = await pedidoService.confirmarRetirada(pedidoId);
    if (!ok) { alerta('Erro ao confirmar retirada.'); return; }
    await carregar();
  };

  /**
   * Emite as etiquetas do pedido conferido.
   *
   * O servidor recusa antes de gravar quando algum item está sem produto no
   * cadastro, e devolve a lista dos itens ofensivos. A tela mostra essa lista em
   * vez de um "erro ao emitir": sem saber *qual* item, o conferente não tem como
   * corrigir nada. Emitir assim mesmo produziria etiqueta com código, preço e
   * peso e sem nome — uma etiqueta que ele não consegue casar com nada.
   */
  const emitirEtiquetas = async (tipo: TipoEtiqueta) => {
    if (!pedidoSelecionado) return;
    setEmitindo(tipo);
    setErroEtiqueta(null);
    setItensSemProduto([]);

    try {
      const resposta = await impressaoService.emitir(pedidoSelecionado.id, tipo);
      setEmitidos(resposta.trabalhos);
      if (resposta.trabalhos.length > 0) setTrabalhoAberto(resposta.trabalhos[0].id);
    } catch (erro) {
      if (erro instanceof ErroImpressao) {
        setErroEtiqueta(erro.message);
        if (erro.situacao === 'produtoInexistente') {
          setItensSemProduto(erro.itens.map(i => i.id));
        }
      } else {
        setErroEtiqueta('Não foi possível emitir as etiquetas.');
      }
    } finally {
      setEmitindo(null);
    }
  };

  const voltarParaLista = () => {
    setTelaAtiva('lista');
    setPedidoSelecionado(null);
    setTrabalhoAberto(null);
    setEmitidos([]);
  };

  if (telaAtiva === 'lista') {
    const pedidosFiltrados = pedidos.filter(p =>
      String(p.id).includes(busca) ||
      (p.cliente?.razaoSocialNome ?? '').toLowerCase().includes(busca.toLowerCase())
    );
    return (
      <div className="space-y-6 h-full flex flex-col">
        <PageHeader
          titulo="Conferência"
          descricao="Verificação de itens antes da expedição."
          busca={busca}
          onBuscaChange={setBusca}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-gray-100/50 flex items-center gap-4">
            <div className="p-3 bg-gray-100 text-gray-700 rounded-xl">
              <Package size={24} />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.12em]">Aguardando</p>
              <h3 className="text-2xl font-serif font-bold text-gray-900">{pedidos.length}</h3>
            </div>
          </div>
          <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-gray-100/50 flex items-center gap-4">
            <div className="p-3 bg-gray-100 text-black rounded-xl">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-[0.12em]">Conferidos Hoje</p>
              <h3 className="text-2xl font-serif font-bold text-gray-900">
                {pedidos.filter(p => p.conferidoEm).length}
              </h3>
            </div>
          </div>
        </div>

        <div className="flex-1 bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col">
          <div className="p-5 border-b border-gray-100">
            <h2 className="font-semibold text-gray-800">Pedidos para Conferência</h2>
          </div>
          <div className="flex-1 overflow-y-auto overflow-x-auto">
            {carregando ? (
              <div className="flex items-center justify-center py-16 text-gray-400 text-sm">Carregando...</div>
            ) : erroLista ? (
              <div className="flex flex-col items-center justify-center py-16 px-6 text-center gap-3">
                <XCircle size={32} className="text-red-400" />
                <p className="text-sm text-gray-600">{erroLista}</p>
                <button
                  onClick={carregar}
                  className="px-4 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 transition-colors"
                >
                  Tentar de novo
                </button>
              </div>
            ) : (
              <table className="w-full text-left text-sm text-gray-500 min-w-[720px]">
                <thead className="text-xs text-gray-700 uppercase bg-gray-50/80 sticky top-0">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Pedido</th>
                    <th className="px-6 py-3 font-semibold">Cliente</th>
                    <th className="px-6 py-3 font-semibold">Tipo</th>
                    <th className="px-6 py-3 font-semibold">Itens</th>
                    <th className="px-6 py-3 font-semibold">Situação</th>
                    <th className="px-6 py-3 font-semibold text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {pedidosFiltrados.map(pedido => (
                    <tr key={pedido.id} className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-medium text-gray-900">#{pedido.id}</td>
                      <td className="px-6 py-4">{pedido.cliente?.razaoSocialNome ?? '—'}</td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                          {pedido.tipoEntrega}
                        </span>
                      </td>
                      <td className="px-6 py-4">{pedido.itens?.length ?? 0} itens</td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          STATUS_PEDIDO_CORES[pedido.status]?.badge ?? 'bg-gray-100 text-gray-700'
                        }`}>
                          {STATUS_PEDIDO_LABEL[pedido.status] ?? pedido.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {pedido.status === 'ProntoRetirada' && pedido.tipoEntrega === 'Retirada' ? (
                          <button
                            onClick={() => confirmarRetirada(pedido.id)}
                            className="bg-primary text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-primary transition-colors flex items-center gap-1.5 ml-auto shadow-sm"
                          >
                            <Hand size={14} /> Confirmar Retirada
                          </button>
                        ) : (
                          <button
                            onClick={() => abrirConferencia(pedido)}
                            className="bg-primary text-white px-4 py-2 rounded-xl text-xs font-semibold hover:bg-primary transition-colors flex items-center gap-1.5 ml-auto shadow-sm"
                          >
                            <QrCode size={14} /> {pedido.status === 'EmConferencia' ? 'Continuar' : 'Iniciar Conferência'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {pedidosFiltrados.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-gray-400 text-sm">
                        {busca ? 'Nenhum pedido encontrado para esta busca.' : 'Nenhum pedido para conferir'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (telaAtiva === 'conferencia' && pedidoSelecionado) {
    // A visualização da etiqueta ocupa a tela inteira: no celular, dividir a
    // atenção entre o documento de impressão e a lista de itens é como o
    // operador manda a etiqueta da caixa errada.
    if (trabalhoAberto !== null) {
      return (
        <EtiquetaImpressao
          trabalhoId={trabalhoAberto}
          onVoltar={() => setTrabalhoAberto(null)}
        />
      );
    }

    const totalItens = itensConferencia.length;
    const itensConferidos = itensConferencia.filter(i => i.conferido).length;
    const progresso = totalItens > 0 ? (itensConferidos / totalItens) * 100 : 0;
    const podeFinalizar = itensConferidos >= totalItens && totalItens > 0;

    return (
      <div className="space-y-6 h-full flex flex-col">
        <div className="flex items-center gap-4">
          <button onClick={voltarParaLista} className="p-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-serif font-bold text-gray-900">
              Conferência Pedido #{pedidoSelecionado.id}
            </h1>
            <p className="text-gray-500 mt-1 truncate">
              {pedidoSelecionado.cliente?.razaoSocialNome ?? '—'} - {itensConferencia.length} itens
            </p>
          </div>
        </div>

        {/* Leitor: leitor de código de barras é um teclado, então é um campo de
            texto comum com foco automático. */}
        <form onSubmit={bipar} className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-gray-100/50 space-y-3">
          <label htmlFor="leitor" className="flex items-center gap-2 text-sm font-semibold text-gray-600">
            <Barcode size={16} /> Bipar código do produto
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="leitor"
              ref={campoCodigo}
              value={codigo}
              onChange={e => setCodigo(e.target.value)}
              autoFocus
              disabled={bipando}
              placeholder="Aguardando bip…"
              autoComplete="off"
              className="flex-1 px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm font-mono text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-black/20 focus:border-gray-400 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={bipando || codigo.trim().length === 0}
              className="px-6 py-3 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {bipando ? 'Conferindo…' : 'Conferir'}
            </button>
          </div>

          {retornoBip && (
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-2 text-sm px-4 py-3 rounded-xl ${
                retornoBip.tom === 'ok' ? 'bg-emerald-50 text-emerald-800'
                : retornoBip.tom === 'alerta' ? 'bg-amber-50 text-amber-800'
                : 'bg-red-50 text-red-800'
              }`}
            >
              {retornoBip.tom === 'erro' && <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              {retornoBip.tom === 'alerta' && <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
              <span>{retornoBip.texto}</span>
            </div>
          )}
        </form>

        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-gray-100/50">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-semibold text-gray-600">Progresso da Conferência</span>
            <span className="text-sm font-bold text-black">{itensConferidos}/{totalItens} itens</span>
          </div>
          <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-gray-800 to-gray-600 rounded-full transition-all duration-500"
              style={{ width: `${progresso}%` }}
            />
          </div>
        </div>

        <div className="flex-1 bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col min-h-0">
          <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-4">
            <h2 className="font-semibold text-gray-800">Itens do Pedido</h2>
            <span className="text-xs text-gray-400 bg-gray-100 px-3 py-1 rounded-full font-medium text-right">
              Clique para conferir ou use o bip
            </span>
          </div>
          <div className="flex-1 overflow-y-auto p-5 space-y-3">
            {itensConferencia.map(item => (
              <div
                key={item.id}
                onClick={() => marcarItem(item.id)}
                className={`flex items-center gap-4 p-4 rounded-2xl cursor-pointer transition-all ${
                  item.conferido
                    ? 'bg-gray-100/80 ring-1 ring-gray-300'
                    : 'bg-gray-50 hover:bg-gray-100 ring-1 ring-gray-100'
                }`}
              >
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all shrink-0 ${
                  item.conferido
                    ? 'bg-primary text-white shadow-sm shadow-black/30'
                    : 'border-2 border-gray-300 bg-white'
                }`}>
                  {item.conferido && <CheckCircle2 size={16} strokeWidth={3} />}
                </div>
                <div className="flex-1 min-w-0">
                  <span className={`font-medium block ${item.conferido ? 'text-gray-800 line-through opacity-70' : 'text-gray-800'}`}>
                    {item.nome}
                  </span>
                  <span className="text-xs text-gray-400 font-mono">
                    {item.codigoBarras ?? 'sem código'}
                    {item.conferidoPor && ` · ${item.conferidoPor}`}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className={`text-sm font-bold ${item.conferido ? 'text-black' : 'text-gray-500'}`}>
                    {item.quantidade} un
                  </span>
                </div>
              </div>
            ))}
            {itensConferencia.length === 0 && (
              <p className="text-center py-12 text-gray-400 text-sm">Este pedido não tem itens.</p>
            )}
          </div>
        </div>

        {erroFinalizar && (
          <div role="alert" className="flex items-start gap-2 text-sm px-4 py-3 rounded-xl bg-red-50 text-red-800">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>{erroFinalizar}</span>
          </div>
        )}

        {/* PASSO 6 — ETIQUETAS. Some quando a etiqueta "Etiquetas" do pedido está
            desligada - o servidor também recusa a emissão nesse caso. */}
        {pedidoSelecionado?.emitirEtiquetas !== false && (
        <div className="bg-white rounded-2xl p-5 shadow-sm ring-1 ring-gray-100/50 space-y-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-100 px-2.5 py-1 rounded-full">Passo 6 de 6</span>
            <span className="text-sm font-semibold text-gray-600 flex items-center gap-1.5">
              <Printer size={14} /> Etiquetas
            </span>
          </div>
          <p className="text-xs text-gray-400">
            Emitir de novo não duplica — o servidor devolve o mesmo trabalho. Para
            imprimir outra vez, use a fila de etiquetas, onde a reimpressão pede
            motivo.
          </p>
          {/* O recorte acima descreve o que a tela FAZ, e não uma obrigação da
              conferência. Estes botões ficam disponíveis mesmo com itens em
              aberto, e o servidor não recusa emitir etiqueta de item não
              conferido: a etiqueta é o que vai colado na caixa, e obrigar o
              operador a esperar a conferência inteira atrasa a separação sem
              impedir erro nenhum. A pergunta "a etiqueta deve só sair depois
              de todos os itens conferidos?" é decisão do balcão, e está
              pendente. Se a resposta for sim, a trava tem de entrar no
              servidor — travar só na tela não impede ninguém de chamar a API. */}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => emitirEtiquetas('Expedicao')}
              disabled={emitindo !== null}
              className="px-4 py-3 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Package size={16} />
              {emitindo === 'Expedicao' ? 'Emitindo...' : 'Etiqueta da caixa'}
            </button>
            <button
              onClick={() => emitirEtiquetas('Produto')}
              disabled={emitindo !== null}
              className="px-4 py-3 rounded-xl bg-gray-100 text-gray-700 text-sm font-semibold hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Barcode size={16} />
              {emitindo === 'Produto' ? 'Emitindo...' : `Etiquetas dos itens (${totalItens})`}
            </button>
            <button
              onClick={() => emitirEtiquetas('Postal')}
              disabled={emitindo !== null}
              className="px-4 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Trash2 size={16} />
              {emitindo === 'Postal' ? 'Emitindo...' : 'Etiqueta Postal'}
            </button>
          </div>

          {emitidos.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {emitidos.map(t => (
                <button
                  key={t.id}
                  onClick={() => setTrabalhoAberto(t.id)}
                  className="text-[11px] font-medium px-2.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors flex items-center gap-1"
                >
                  <Printer size={11} /> etiqueta #{t.id} · item {t.itemPedidoId}
                </button>
              ))}
            </div>
          )}

          {erroEtiqueta && (
            <div role="alert" className="flex items-start gap-2 text-sm px-4 py-3 rounded-xl bg-red-50 text-red-800">
              <XCircle size={16} className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p>{erroEtiqueta}</p>
                {itensSemProduto.length > 0 && (
                  <p className="text-xs">
                    Itens: {itensSemProduto.join(', ')}. Corrija o cadastro do produto e
                    emita de novo.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        <button
          onClick={finalizarConferencia}
          disabled={!podeFinalizar || finalizando}
          className={`w-full py-4 rounded-2xl text-sm font-bold tracking-wide transition-all ${
            podeFinalizar && !finalizando
              ? 'bg-primary text-white hover:bg-primary shadow-lg shadow-black/20'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'
          }`}
        >
          {finalizando
            ? 'Concluindo...'
            : podeFinalizar
              ? 'FINALIZAR CONFERÊNCIA'
              : `Conferir todos os itens (${itensConferidos}/${totalItens})`}
        </button>
      </div>
    );
  }

  return null;
}
