import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  transferenciaService,
  STATUS_TRANSFERIVEIS,
  type Filial,
  type GrupoFiliais,
  type LinhaHistorico,
  type PedidoTransferivel,
  type ProdutoCandidato,
} from '../services/transferenciaService';
import { produtoService, type Produto } from '../services/produtoService';
import { pedidoService } from '../services/pedidoService';

const moeda = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const inputCls =
  'w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary focus:ring-1 focus:ring-primary text-sm';

/**
 * ETAPA 7 - transferência entre filiais.
 *
 * A tela tem duas abas porque são dois movimentos diferentes, com responsáveis
 * diferentes e com registros históricos diferentes: mercadoria que muda de
 * prateleira e pedido que muda de responsabilidade. Uma tela só forçaria o
 * operador a escolher o que está transferindo antes de preencher qualquer
 * coisa, e a segunda escolha viraria uma pergunta nova a cada uso.
 *
 * Duas coisas desta tela merecem explicação, porque parecem excesso de cuidado e
 * não são.
 *
 * A primeira é a escolha explícita do par de produtos. Cada filial tem as suas
 * próprias linhas de produto, sem identidade compartilhada, então o servidor
 * não tem como saber que o produto 12 de cá e o 40 de lá são a mesma mercadoria.
 * Deixar a tela escolher é o que impede o sistema de mover a coisa errada.
 *
 * A segunda é o aviso antes de cada envio. Quase toda recusa de transferência é
 * uma regra de negócio que o operador precisa ler inteira ("o pedido já tem
 * etiqueta emitida", "este código existe em mais de um produto lá"). Uma recusa
 * que aparece e some vira tentativa sem fim; por isso o texto do servidor é
 * mostrado no lugar, e o formulário continua de pé para a correção.
 */
export default function Transferencias() {
  const [aba, setAba] = useState<'estoque' | 'pedido'>('estoque');

  const [grupo, setGrupo] = useState<GrupoFiliais | null>(null);
  const [carregandoGrupo, setCarregandoGrupo] = useState(true);
  const [erroGrupo, setErroGrupo] = useState<string | null>(null);

  const carregarGrupo = async () => {
    setCarregandoGrupo(true);
    setErroGrupo(null);
    const resultado = await transferenciaService.grupo();
    if (resultado.ok) {
      setGrupo(resultado.dados);
    } else {
      setErroGrupo(resultado.mensagem);
    }
    setCarregandoGrupo(false);
  };

  useEffect(() => {
    carregarGrupo();
  }, []);

  const filiais = grupo?.filiais ?? [];
  const semIrma = !carregandoGrupo && !erroGrupo && filiais.length === 0;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white">
            <ArrowRightLeft className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Transferências entre filiais</h1>
            <p className="text-sm text-gray-500">
              {grupo ? `Filial em uso: ${grupo.atual.nomeEmpresa}.` : 'Carregando o grupo de filiais...'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={carregarGrupo}
          disabled={carregandoGrupo}
          className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-600 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${carregandoGrupo ? 'animate-spin' : ''}`} />
          Atualizar
        </button>
      </div>

      {erroGrupo && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {erroGrupo}
        </div>
      )}

      {semIrma && (
        <EstadoVazio />
      )}

      {!erroGrupo && !semIrma && filiais.length > 0 && (
        <>
          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setAba('estoque')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                aba === 'estoque' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              Estoque
            </button>
            <button
              type="button"
              onClick={() => setAba('pedido')}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                aba === 'pedido' ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              Pedido
            </button>
          </div>

          {aba === 'estoque' ? (
            <AbaEstoque filiais={filiais} origem={grupo!.atual} />
          ) : (
            <AbaPedido filiais={filiais} origem={grupo!.atual} />
          )}
        </>
      )}
    </div>
  );
}

function EstadoVazio() {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
        <Building2 className="h-6 w-6 text-gray-500" />
      </div>
      <h2 className="text-base font-semibold text-gray-900">Nenhuma filial irmã no grupo</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-gray-500">
        Transferência só existe entre filiais do mesmo grupo. Esta loja ainda não tem
        nenhuma filial cadastrada como pertencente a ela.
      </p>
      <p className="mx-auto mt-3 max-w-md text-sm text-gray-500">
        Para habilitar, cadastre a filial em <strong>Configurações → Cadastro de Empresas</strong>
        e defina a hierarquia dela como "Filial de" esta loja.
      </p>
    </div>
  );
}

// ============================ ABA ESTOQUE ============================

function AbaEstoque({ filiais, origem }: { filiais: Filial[]; origem: Filial }) {
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [carregandoProdutos, setCarregandoProdutos] = useState(true);
  const [filtroOrigem, setFiltroOrigem] = useState('');

  const [destinoId, setDestinoId] = useState<number>(filiais[0]?.id ?? 0);
  const [produtoId, setProdutoId] = useState<number | null>(null);
  const [quantidade, setQuantidade] = useState('');
  const [observacao, setObservacao] = useState('');

  const [candidatos, setCandidatos] = useState<ProdutoCandidato[]>([]);
  const [buscaDestino, setBuscaDestino] = useState('');
  const [produtoDestinoId, setProdutoDestinoId] = useState<number | null>(null);
  const [carregandoCandidatos, setCarregandoCandidatos] = useState(false);

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const lista = await produtoService.getProdutos();
      if (vivo) {
        setProdutos(lista);
        setCarregandoProdutos(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  /**
   * Trocar de destino invalida o produto de destino escolhido: ele pertencia
   * ao catálogo da filial anterior e nem existe no catálogo da nova. Deixar a
   * escolha ali faria a tela mandar um id que o servidor recusa, e o operador
   * culparia a filial em vez do formulário.
   */
  useEffect(() => {
    setProdutoDestinoId(null);
    setCandidatos([]);
    setBuscaDestino('');
  }, [destinoId]);

  /**
   * A busca no catálogo da irmã só dispara depois de dois caracteres, porque o
   * termo curto traz metade do catálogo da outra loja para a tela.
   */
  useEffect(() => {
    if (!destinoId || buscaDestino.trim().length < 2) {
      setCandidatos([]);
      return;
    }

    let vivo = true;
    setCarregandoCandidatos(true);
    const temporizador = setTimeout(async () => {
      const resultado = await transferenciaService.produtosDaFilial(destinoId, buscaDestino.trim());
      if (vivo) {
        setCandidatos(resultado.ok ? resultado.dados : []);
        setCarregandoCandidatos(false);
      }
    }, 300);

    return () => {
      vivo = false;
      clearTimeout(temporizador);
    };
  }, [destinoId, buscaDestino]);

  const filtrados = useMemo(() => {
    const termo = filtroOrigem.trim().toLowerCase();
    if (termo.length === 0) return produtos.slice(0, 60);
    return produtos
      .filter(
        (p) =>
          p.nome.toLowerCase().includes(termo) ||
          (p.codigoERP ?? '').toLowerCase().includes(termo)
      )
      .slice(0, 60);
  }, [produtos, filtroOrigem]);

  const produtoSelecionado = produtos.find((p) => p.id === produtoId) ?? null;
  const saldoInsuficiente =
    produtoSelecionado !== null &&
    quantidade.trim() !== '' &&
    Number(quantidade) > produtoSelecionado.estoque;

  const enviar = async () => {
    if (!produtoId || !quantidade.trim()) return;

    setEnviando(true);
    setErro(null);
    setFeito(null);

    const resultado = await transferenciaService.transferirEstoque({
      empresaDestinoId: destinoId,
      produtoId,
      produtoDestinoId,
      quantidade: Number(quantidade),
      observacao: observacao.trim() || undefined,
    });

    if (resultado.ok) {
      const criacao = resultado.dados.produtoDestinoCriado
        ? ' O produto foi criado no catálogo da filial de destino.'
        : '';
      setFeito(`${resultado.dados.mensagem}${criacao}`);
      // Recarrega o catálogo local porque o saldo daqui acabou de mudar.
      setProdutos(await produtoService.getProdutos());
      setQuantidade('');
      setObservacao('');
      setProdutoId(null);
      setProdutoDestinoId(null);
      setBuscaDestino('');
      setCandidatos([]);
    } else {
      setErro(resultado.mensagem);
    }

    setEnviando(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="space-y-5">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Filial de destino *
            </label>
            <select
              value={destinoId}
              onChange={(e) => setDestinoId(Number(e.target.value))}
              className={inputCls}
            >
              {filiais.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nomeEmpresa}
                  {f.cidade ? ` - ${f.cidade}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Produto que sai de {origem.nomeEmpresa} *
            </label>
            <div className="relative mb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={filtroOrigem}
                onChange={(e) => setFiltroOrigem(e.target.value)}
                placeholder="Buscar por nome ou código"
                className={`${inputCls} pl-9`}
              />
            </div>
            {carregandoProdutos ? (
              <p className="flex items-center gap-2 text-sm text-gray-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Carregando o catálogo...
              </p>
            ) : filtrados.length === 0 ? (
              <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-500">
                {produtos.length === 0
                  ? 'Esta filial ainda não tem produtos cadastrados.'
                  : 'Nenhum produto encontrado com esse termo.'}
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-lg border border-gray-200">
                {filtrados.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProdutoId(p.id)}
                    className={`flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left text-sm last:border-0 transition-colors ${
                      produtoId === p.id ? 'bg-primary/10' : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-800">{p.nome}</span>
                      {p.codigoERP && (
                        <span className="block font-mono text-[11px] text-gray-400">{p.codigoERP}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-gray-500">
                      saldo {p.estoque}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Quantidade *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className={inputCls}
              />
              {produtoSelecionado && (
                <p className="mt-1 text-[11px] text-gray-400">
                  Saldo disponível nesta filial: {produtoSelecionado.estoque}
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Observação</label>
              <input
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Opcional"
                className={inputCls}
              />
            </div>
          </div>

          {saldoInsuficiente && (
            <Aviso tone="erro">
              A quantidade pedida é maior que o saldo desta filial. O servidor vai recusar.
            </Aviso>
          )}

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Produto correspondente na filial de destino
            </label>
            <p className="mb-3 text-xs text-gray-500">
              Cada filial tem o seu próprio catálogo, e o servidor não tem como saber que dois
              produtos com o mesmo nome são a mesma mercadoria. Deixe em branco para o servidor criar
              a linha no destino a partir do produto de origem.
            </p>
            <input
              value={buscaDestino}
              onChange={(e) => setBuscaDestino(e.target.value)}
              placeholder="Buscar no catálogo da filial de destino (mínimo 2 letras)"
              className={inputCls}
            />

            {carregandoCandidatos && (
              <p className="mt-2 flex items-center gap-2 text-sm text-gray-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Procurando...
              </p>
            )}

            {!carregandoCandidatos && buscaDestino.trim().length >= 2 && (
              <div className="mt-3 max-h-48 overflow-y-auto rounded-lg border border-gray-200 bg-white">
                <button
                  type="button"
                  onClick={() => setProdutoDestinoId(null)}
                  className={`flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left text-sm transition-colors ${
                    produtoDestinoId === null ? 'bg-primary/10' : 'hover:bg-gray-50'
                  }`}
                >
                  <span className="font-medium text-gray-800">
                    Criar novo produto no destino
                  </span>
                </button>
                {candidatos.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setProdutoDestinoId(c.id)}
                    className={`flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2.5 text-left text-sm last:border-0 transition-colors ${
                      produtoDestinoId === c.id ? 'bg-primary/10' : 'hover:bg-gray-50'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-gray-800">{c.nome}</span>
                      {c.codigoErp && (
                        <span className="block font-mono text-[11px] text-gray-400">{c.codigoErp}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-gray-500">saldo {c.estoque}</span>
                  </button>
                ))}
                {candidatos.length === 0 && (
                  <p className="px-3 py-3 text-sm text-gray-500">
                    Nenhum produto com esse termo no catálogo da filial de destino.
                  </p>
                )}
              </div>
            )}
          </div>

          {erro && <Aviso tone="erro">{erro}</Aviso>}
          {feito && (
            <Aviso tone="ok">
              {feito}
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setFeito(null)}
                  className="rounded-lg px-3 py-1.5 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100"
                >
                  Fechar
                </button>
              </div>
            </Aviso>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={enviar}
              disabled={enviando || !produtoId || !quantidade.trim() || !destinoId}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
              Transferir estoque
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================ ABA PEDIDO ============================

function AbaPedido({ filiais, origem }: { filiais: Filial[]; origem: Filial }) {
  const [buscaPedido, setBuscaPedido] = useState('');
  const [pedido, setPedido] = useState<PedidoTransferivel | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erroBusca, setErroBusca] = useState<string | null>(null);

  const [destinoId, setDestinoId] = useState<number>(filiais[0]?.id ?? 0);
  const [motivo, setMotivo] = useState('');
  const [mapa, setMapa] = useState<Record<number, number>>({});
  const [buscaItem, setBuscaItem] = useState<Record<number, string>>({});
  const [candidatosItem, setCandidatosItem] = useState<Record<number, ProdutoCandidato[]>>({});

  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState<string | null>(null);
  const [historico, setHistorico] = useState<LinhaHistorico[]>([]);

  const buscarPedido = async () => {
    const id = Number(buscaPedido.trim());
    if (!Number.isFinite(id) || id <= 0) {
      setErroBusca('Informe o número do pedido.');
      return;
    }

    setBuscando(true);
    setErroBusca(null);
    setPedido(null);
    setFeito(null);
    setErro(null);
    setMapa({});

    const encontrado = await pedidoService.getPedido(id);
    if (!encontrado) {
      setErroBusca(`Pedido #${id} não encontrado nesta filial.`);
    } else {
      setPedido(encontrado as PedidoTransferivel);
      setHistorico(await transferenciaService.historicoPedido(id));
    }

    setBuscando(false);
  };

  /**
   * Busca o catálogo da irmã para um item do pedido. Mesma regra de dois
   * caracteres da aba de estoque, e a escolha é por item porque dois itens do
   * mesmo pedido podem precisar de produtos diferentes lá.
   */
  const buscarParaItem = async (itemId: number) => {
    const termo = (buscaItem[itemId] ?? '').trim();
    if (!destinoId || termo.length < 2) {
      setCandidatosItem((c) => ({ ...c, [itemId]: [] }));
      return;
    }

    const resultado = await transferenciaService.produtosDaFilial(destinoId, termo);
    setCandidatosItem((c) => ({
      ...c,
      [itemId]: resultado.ok ? resultado.dados : [],
    }));
  };

  const enviar = async () => {
    if (!pedido) return;

    setEnviando(true);
    setErro(null);
    setFeito(null);

    // Só as linhas que o operador escolheu de fato entram no mapa. Sem escolha
    // por item, o servidor casa pelo código único no destino e recusa no
    // ambíguo, que é o comportamento certo: é ele quem conhece o catálogo de lá.
    const escolhidos = Object.entries(mapa).filter(([, destino]) => destino > 0);
    // A chave do mapa vira string assim que entra no objeto, e o servidor espera
    // `Dictionary<int,int>`. O servidor faz a conversão; o mapa segue como o
    // operador montou, sem reescrita que pudesse trocar linha por linha.
    const produtosPorItem =
      escolhidos.length > 0
        ? Object.fromEntries(escolhidos.map(([itemId, destino]) => [itemId, destino]))
        : undefined;

    const resultado = await transferenciaService.transferirPedido(pedido.id, {
      empresaDestinoId: destinoId,
      motivo: motivo.trim() || undefined,
      produtosPorItem,
    });

    if (resultado.ok) {
      const criados = resultado.dados.produtosCriadosNoDestino ?? [];
      const extra = criados.length
        ? ` Foi também criado no catálogo de destino: ${criados.join(', ')}.`
        : '';
      setFeito(`${resultado.dados.mensagem}${extra}`);
      setHistorico(await transferenciaService.historicoPedido(pedido.id));
      setPedido(null);
      setBuscaPedido('');
      setMapa({});
      setMotivo('');
    } else {
      setErro(resultado.mensagem);
    }

    setEnviando(false);
  };

  const transferivel = pedido !== null && STATUS_TRANSFERIVEIS.includes(pedido.status);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-sm font-medium text-gray-700">Número do pedido *</label>
            <input
              value={buscaPedido}
              onChange={(e) => setBuscaPedido(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') buscarPedido();
              }}
              placeholder="Ex.: 105"
              className={inputCls}
            />
          </div>
          <button
            type="button"
            onClick={buscarPedido}
            disabled={buscando}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
          >
            {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Buscar
          </button>
        </div>

        {erroBusca && <div className="mt-4"><Aviso tone="erro">{erroBusca}</Aviso></div>}

        {pedido && (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-gray-800">Pedido #{pedido.id}</p>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {pedido.solicitanteNome || 'Cliente identificado no cadastro da filial'} -{' '}
                    {moeda(pedido.valorFinal)}
                  </p>
                </div>
                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-600">
                  {pedido.status}
                </span>
              </div>
            </div>

            {!transferivel && (
              <Aviso tone="erro">
                Pedido em "{pedido.status}" não pode mais mudar de filial. Transfira antes de
                separar, imprimir etiqueta ou gerar rota.
              </Aviso>
            )}

            {transferivel && (
              <>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Filial que passa a responder pelo pedido *
                  </label>
                  <select
                    value={destinoId}
                    onChange={(e) => {
                      setDestinoId(Number(e.target.value));
                      // Trocar de destino invalida as escolhas de produto: elas
                      // apontam para linhas do catálogo da filial anterior.
                      setMapa({});
                      setBuscaItem({});
                      setCandidatosItem({});
                    }}
                    className={inputCls}
                  >
                    {filiais.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.nomeEmpresa}
                        {f.cidade ? ` - ${f.cidade}` : ''}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[11px] text-gray-400">
                    Hoje este pedido responde por {origem.nomeEmpresa}.
                  </p>
                </div>

                <div className="space-y-3">
                  <label className="block text-sm font-medium text-gray-700">
                    Itens e destino de cada produto
                  </label>
                  {pedido.itens.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-gray-200 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-gray-800">
                          {item.produto?.nome ?? `Produto #${item.produtoId}`}
                        </span>
                        <span className="text-xs text-gray-500">
                          {item.quantidade} un.
                          {item.produto?.codigoERP ? ` - ${item.produto.codigoERP}` : ''}
                        </span>
                      </div>

                      <input
                        value={buscaItem[item.id] ?? ''}
                        onChange={(e) => setBuscaItem((b) => ({ ...b, [item.id]: e.target.value }))}
                        onBlur={() => buscarParaItem(item.id)}
                        placeholder="Buscar no catálogo de destino para este item"
                        className={`${inputCls} mt-3`}
                      />

                      {mapa[item.id] !== undefined && (
                        <button
                          type="button"
                          onClick={() =>
                            setMapa((m) => {
                              const copia = { ...m };
                              delete copia[item.id];
                              return copia;
                            })
                          }
                          className="mt-2 text-xs text-gray-500 underline hover:text-gray-700"
                        >
                          Escolhido:{' '}
                          {candidatosItem[item.id]?.find((c) => c.id === mapa[item.id])?.nome ??
                            `produto #${mapa[item.id]}`}{' '}
                          - remover escolha
                        </button>
                      )}

                      {mapa[item.id] === undefined && (candidatosItem[item.id]?.length ?? 0) > 0 && (
                        <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-gray-200">
                          {candidatosItem[item.id]!.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() =>
                                setMapa((m) => ({ ...m, [item.id]: c.id }))
                              }
                              className="flex w-full items-center justify-between gap-3 border-b border-gray-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-gray-50"
                            >
                              <span className="min-w-0 truncate">{c.nome}</span>
                              <span className="shrink-0 text-xs text-gray-500">
                                saldo {c.estoque}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {mapa[item.id] === undefined && (
                        <p className="mt-2 text-[11px] text-gray-400">
                          Sem escolha, o servidor casa pelo código quando ele é único no destino e
                          cria a linha quando não houver.
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Motivo</label>
                  <input
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ex.: cliente mais perto desta filial"
                    className={inputCls}
                  />
                </div>

                {erro && <Aviso tone="erro">{erro}</Aviso>}
                {feito && <Aviso tone="ok">{feito}</Aviso>}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={enviar}
                    disabled={enviando || !destinoId}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {enviando ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRightLeft className="h-4 w-4" />
                    )}
                    Transferir pedido
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {historico.length > 0 && <PainelHistorico linhas={historico} />}
    </div>
  );
}

function PainelHistorico({ linhas }: { linhas: LinhaHistorico[] }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
        <h2 className="text-base font-semibold text-gray-800">Histórico de transferências</h2>
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-500">
          {linhas.length}
        </span>
      </div>
      <ul className="divide-y divide-gray-100">
        {linhas.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-6 py-4 text-sm">
            <Package className="h-4 w-4 shrink-0 text-gray-400" />
            <span className="font-medium text-gray-800">{l.resumo}</span>
            <span className="text-gray-500">
              {l.empresaNome} <ArrowRightLeft className="inline h-3 w-3" /> {l.empresaDestinoNome}
            </span>
            <span className="text-xs text-gray-400">
              por {l.usuarioNome} em {new Date(l.dataHora).toLocaleString('pt-BR')}
            </span>
            {l.motivo && <span className="text-xs text-gray-500">- {l.motivo}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Aviso({
  tone,
  children,
}: {
  tone: 'ok' | 'erro';
  children: React.ReactNode;
}) {
  if (tone === 'ok') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
