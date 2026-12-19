import { alerta } from '../store/alertaStore';
import { useState, useEffect, useRef, useCallback } from 'react';
import { ChevronDown, ChevronUp, Store, Package, Plus, X, Pencil, Trash2, ShoppingCart, ShoppingBag, Loader2, Star, Search, ArrowLeft, Download, Check, Upload } from 'lucide-react';
import SearchAutocomplete, { type Sugestao } from '../components/SearchAutocomplete';
import ColorPicker from '../components/ColorPicker';
import { useAuthStore } from '../store/authStore';
import { useUiStore } from '../store/uiStore';
import { produtoService, UNIDADES_MEDIDA, ehAtacado, precoPorQtd, type Produto, type Categoria, type Marca, type VariacaoProduto } from '../services/produtoService';
import { categoriaService } from '../services/categoriaService';
import { departamentoService, type Departamento } from '../services/departamentoService';
import { subCategoriaService, type SubCategoria } from '../services/subCategoriaService';
import { marcaService } from '../services/marcaService';
import { pedidoService, type Cotacao } from '../services/pedidoService';
import { registrarConsentimento, getPoliticaPrivacidade, type PoliticaPrivacidade } from '../services/privacidadeService';
import { produtoImagemUrl, marcaImagemUrl, departamentoImagemUrl, imageUrl } from '../utils/imageUrl';
import { uploadService } from '../services/uploadService';
import { resizeImage } from '../utils/resizeImage';
import { formatEstoque } from '../utils/formatEstoque';
import { getSlug } from '../services/tenantSetup';
import { buscarCEP } from '../utils/buscarCEP';
import { copiarTexto } from '../utils/clipboard';

interface ProdutoAgrupado {
  marca: Marca | null;
  produtos: Produto[];
}

interface CategoriaComProdutos {
  categoria: Categoria;
  grupos: ProdutoAgrupado[];
}

type Tab = 'visualizar' | 'gerenciar';

export default function Catalogo() {
  const { role, setores } = useAuthStore();
  const { setModalAberto } = useUiStore();
  const podeEditar = role === 'AdminMaster' || role === 'SuperAdmin' || setores.some(s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'compras');

  const [categorias, setCategorias] = useState<CategoriaComProdutos[]>([]);
  const [todasCategorias, setTodasCategorias] = useState<Categoria[]>([]);
  const [todasDepartamentos, setTodasDepartamentos] = useState<Departamento[]>([]);
  const [todasMarcas, setTodasMarcas] = useState<Marca[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState('');
  const [categoriaAberta, setCategoriaAberta] = useState<number | null>(null);
  const [aba, setAba] = useState<Tab>('visualizar');
  const [carrinho, setCarrinho] = useState<Map<number, number>>(new Map());
  const [modalFinalizar, setModalFinalizar] = useState(false);
  const [solicitante, setSolicitante] = useState({ nome: '', telefone: '', cpfCnpj: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '' });
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [buscandoCEP, setBuscandoCEP] = useState(false);
  const [cotacao, setCotacao] = useState<Cotacao | null>(null);
  const [carregandoCotacao, setCarregandoCotacao] = useState(false);
  const [erroCotacao, setErroCotacao] = useState('');
  const [aceiteLGPD, setAceiteLGPD] = useState(false);
  const [politica, setPolitica] = useState<PoliticaPrivacidade | null>(null);

  useEffect(() => {
    getPoliticaPrivacidade().then(setPolitica);
  }, []);

  const digitosCep = solicitante.cep.replace(/\D/g, '');

  /**
   * Totais do catálogo, pedidos ao servidor.
   *
   * O catálogo cobra frete e respeita promoção como qualquer outro canal, então
   * o cliente precisa ver o valor antes de confirmar. Antes ele não via nada: o
   * formulário só pedia nome e endereço e o servidor aceitava a soma da tela.
   */
  const recotar = useCallback(async () => {
    if (carrinho.size === 0 || digitosCep.length !== 8) {
      setCotacao(null);
      setErroCotacao('');
      return;
    }
    setCarregandoCotacao(true);
    setErroCotacao('');
    const resultado = await pedidoService.cotar({
      itens: [...carrinho.entries()].map(([produtoId, quantidade]) => ({ produtoId, quantidade })),
      tipoEntrega: 'Entrega',
      cep: solicitante.cep,
      cpfCnpj: solicitante.cpfCnpj || undefined,
    });
    setCarregandoCotacao(false);
    if (resultado.ok) setCotacao(resultado.cotacao);
    else {
      setErroCotacao(resultado.mensagem);
      setCotacao(null);
    }
  }, [carrinho, digitosCep, solicitante.cep, solicitante.cpfCnpj]);

  useEffect(() => {
    if (!modalFinalizar) return;
    const timer = setTimeout(() => { void recotar(); }, 250);
    return () => clearTimeout(timer);
  }, [recotar, modalFinalizar]);

  const handleBuscarCEP = async () => {
    setBuscandoCEP(true);
    const resultado = await buscarCEP(solicitante.cep);
    if (resultado) {
      setSolicitante(f => ({
        ...f,
        logradouro: resultado.logradouro || f.logradouro,
        complemento: resultado.complemento || f.complemento,
        bairro: resultado.bairro || f.bairro,
        cidade: resultado.cidade || f.cidade,
        estado: resultado.estado || f.estado,
      }));
    }
    setBuscandoCEP(false);
  };

  const copiarLinkTabela = async () => {
    const ok = await copiarTexto(`${window.location.origin}/${getSlug()}/commerce`);
    if (!ok) {
      alerta('Não foi possível copiar o link automaticamente. Copie manualmente: ' + `${window.location.origin}/${getSlug()}/commerce`);
      return;
    }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2500);
  };

  const carregar = async () => {
    setCarregando(true);
    const [produtos, cats, deps, marcas] = await Promise.all([
      produtoService.getCatalogo(),
      categoriaService.getCategorias(),
      departamentoService.getDepartamentos(),
      marcaService.getMarcas(),
    ]);
    setTodasCategorias(cats);
    setTodasDepartamentos(deps);
    setTodasMarcas(marcas);

    const map = new Map<number, CategoriaComProdutos>();
    const semCategoria: Produto[] = [];

    for (const p of produtos) {
      if (p.categoria) {
        if (!map.has(p.categoria.id)) {
          map.set(p.categoria.id, { categoria: p.categoria, grupos: [] });
        }
        const entry = map.get(p.categoria.id)!;
        let grupo = entry.grupos.find(g => g.marca?.id === p.marca?.id);
        if (!grupo) {
          grupo = { marca: p.marca ?? null, produtos: [] };
          entry.grupos.push(grupo);
        }
        grupo.produtos.push(p);
      } else {
        semCategoria.push(p);
      }
    }

    const lista = [...map.values()];
    if (semCategoria.length > 0) {
      lista.push({
        categoria: { id: 0, nome: 'Sem Categoria', ordem: 999, departamentoId: null },
        grupos: [{ marca: null, produtos: semCategoria }],
      });
    }

    setCategorias(lista);
    if (lista.length > 0 && categoriaAberta === null) {
      setCategoriaAberta(lista[0].categoria.id);
    }
    setCarregando(false);
  };

  useEffect(() => { carregar(); }, []);

  const toggleCategoria = (id: number) => {
    setCategoriaAberta(categoriaAberta === id ? null : id);
  };

  const produtoFiltrado = (p: Produto) => {
    if (!filtro) return true;
    const t = filtro.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return p.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t);
  };

  const formatPreco = (v: number) =>
    `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;

  const qtdNoCarrinho = (produtoId: number) => carrinho.get(produtoId) ?? 0;

  const totalItensCarrinho = [...carrinho.values()].reduce((a, b) => a + b, 0);

  const limparCarrinho = () => setCarrinho(new Map());

  /** Fecha o modal do pedido zerando o que foi digitado e a cotação pendente. */
  const fecharModalFinalizar = () => {
    setModalAberto(false);
    setModalFinalizar(false);
    setCotacao(null);
    setErroCotacao('');
    setSolicitante({ nome: '', telefone: '', cpfCnpj: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '' });
  };

  /**
   * O pedido só pode ser confirmado com os dados mínimos e com o total já
   * calculado. Sem cotação o botão fica bloqueado — é o que impede o cliente de
   * confirmar um valor que nunca viu.
   */
  const pedidoPronto = Boolean(
    solicitante.nome.trim() &&
    solicitante.cpfCnpj.replace(/\D/g, '') &&
    digitosCep.length === 8 &&
    cotacao &&
    !carregandoCotacao &&
    !enviando &&
    aceiteLGPD
  );

  const finalizarPedido = async () => {
    if (!pedidoPronto) return;
    setEnviando(true);
    // Só produto e quantidade: preço, promoção, frete e total saem do servidor.
    // Antes este formulário mandava o preço de tabela, que ignorava promoção e
    // frete — e era editável por quem comprasse.
    const itens = [...carrinho.entries()].map(([produtoId, quantidade]) => ({ produtoId, quantidade }));
    const pedido = await pedidoService.solicitarCatalogo({
      solicitanteNome: solicitante.nome.trim(),
      solicitanteTelefone: solicitante.telefone.trim(),
      cpfCnpj: solicitante.cpfCnpj.trim(),
      cep: solicitante.cep.trim(),
      logradouro: solicitante.logradouro.trim(),
      numero: solicitante.numero.trim(),
      complemento: solicitante.complemento.trim(),
      bairro: solicitante.bairro.trim(),
      cidade: solicitante.cidade.trim(),
      estado: solicitante.estado.trim(),
      tipoEntrega: 'Entrega',
      itens,
    });
    setEnviando(false);
    if (!pedido) return;

    // Registra consentimento LGPD (art. 8º) — execução de contrato + comunicação de pedido.
    // O pedido de catálogo nasce sem ClienteId (convidado), então usamos o CPF/CNPJ
    // e o PedidoId para amarrar o consentimento a um fato concreto.
    try {
      await registrarConsentimento({
        pedidoId: pedido.id,
        cpfCnpj: solicitante.cpfCnpj.trim().replace(/\D/g, ''),
        finalidade: 'ExecucaoDePedido',
        baseLegal: 'ExecucaoDeContrato',
        versaoPolitica: '', // será preenchido pelo backend se vier da política vigente
        origem: 'Loja',
        aceito: true,
      });
      await registrarConsentimento({
        pedidoId: pedido.id,
        cpfCnpj: solicitante.cpfCnpj.trim().replace(/\D/g, ''),
        finalidade: 'ComunicacaoDePedido',
        baseLegal: 'LegitimoInteresse',
        versaoPolitica: '',
        origem: 'Loja',
        aceito: true,
      });
    } catch (e) {
      console.warn('Falha ao registrar consentimento LGPD (o pedido já foi criado):', e);
      // Não bloqueia o fluxo: o pedido existe, o consentimento pode ser regularizado depois.
    }

    fecharModalFinalizar();
    limparCarrinho();
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-serif font-bold text-gray-900">Catálogo de Produtos</h1>
          <p className="text-gray-500 mt-1">Confira nossos produtos e monte seu pedido.</p>
        </div>
        <div className="flex items-center gap-2">
          {podeEditar && (
            <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
              <button
                onClick={() => setAba('visualizar')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${aba === 'visualizar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Visualizar
              </button>
              <button
                onClick={() => setAba('gerenciar')}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${aba === 'gerenciar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
              >
                Gerenciar
              </button>
            </div>
          )}
          <button
            onClick={copiarLinkTabela}
            className="px-4 py-2 rounded-xl text-sm font-medium text-amber-700 bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors flex items-center gap-1.5"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            {copiado ? 'Link copiado!' : 'Compartilhar plataforma de vendas'}
          </button>
        </div>
      </div>

      {aba === 'visualizar' ? (
        <>
          <SearchAutocomplete
            placeholder="Pesquisar produto..."
            valor={filtro}
            onChange={setFiltro}
            sugestoes={categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).map(p => ({ rotulo: p.nome, subRotulo: p.estoque <= 0 ? 'Esgotado' : p.categoria?.nome }))}
            aoSelecionar={(s) => { setFiltro(s.rotulo); }}
            className="mb-6"
          />

          {carregando ? (
            <div className="flex items-center justify-center py-16 text-gray-400 text-sm">Carregando catálogo...</div>
          ) : (
            <div className="flex-1 overflow-y-auto space-y-4 pb-4">
              {categorias.map(({ categoria, grupos }) => {
                const gruposFiltrados = grupos
                  .map(g => ({ ...g, produtos: g.produtos.filter(produtoFiltrado) }))
                  .filter(g => g.produtos.length > 0);

                if (gruposFiltrados.length === 0) return null;

                const totalProdutos = gruposFiltrados.reduce((a, g) => a + g.produtos.length, 0);
                const aberta = categoriaAberta === categoria.id;

                return (
                  <div key={categoria.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <button
                      onClick={() => toggleCategoria(categoria.id)}
                      className="w-full flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Package size={20} className="text-gray-400" />
                        <div className="text-left">
                          <h2 className="text-lg font-bold text-gray-900">{categoria.nome}</h2>
                          <p className="text-xs text-gray-400">{totalProdutos} {totalProdutos === 1 ? 'produto' : 'produtos'}</p>
                        </div>
                      </div>
                      {aberta ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
                    </button>

                    {aberta && (
                      <div className="border-t border-gray-100 px-6 py-4 space-y-6">
                        {gruposFiltrados.map((grupo, gi) => (
                          <div key={gi}>
                            {grupo.marca && (
                              <div className="flex items-center justify-center rounded-xl px-4 py-2 mb-3" style={{ backgroundColor: grupo.marca.cor || '#f3f4f6' }}>
                    {grupo.marca.imagemUrl || grupo.marca.imagemContentType ? (
                      <img src={marcaImagemUrl(grupo.marca)} alt={grupo.marca.nome} className="h-12 object-contain" />
                    ) : (
                                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: grupo.marca.cor ? '#fff' : '#6b7280' }}>{grupo.marca.nome}</span>
                                )}
                              </div>
                            )}
                            {!grupo.marca && (
                              <div className="flex items-center gap-2 mb-3">
                                <Store size={16} className="text-gray-400" />
                                <span className="font-bold text-sm text-gray-500 uppercase tracking-wider">Diversos</span>
                              </div>
                            )}
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="border-b border-gray-100 text-[11px] text-gray-400 uppercase tracking-wider">
                                    <th className="text-left py-2 pr-4 font-medium">Produto</th>
                                    <th className="text-center py-2 px-2 font-medium w-16">Embalagem</th>
                                    <th className="text-center py-2 px-2 font-medium w-16">Und.</th>
                                    <th className="text-right py-2 pl-4 font-medium w-24">Varejo</th>
                                    <th className="text-right py-2 pl-4 font-medium w-24">Atacado</th>
                                    <th className="text-center py-2 pl-4 font-medium w-16">Qtd</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {grupo.produtos.map(p => {
                                    const qtd = qtdNoCarrinho(p.id);
                                    const isAtacado = ehAtacado(p, qtd);
                                    return (
                                    <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                                      <td className="py-2.5 pr-4">
                                        <div className="flex items-center gap-2">
                                           {produtoImagemUrl(p) && <img src={produtoImagemUrl(p)} alt="" loading="lazy" className="h-8 w-8 rounded-lg object-cover" />}
                                          <span className="font-medium text-gray-900">{p.nome}</span>
                                          {p.estoque <= 0 && <span className="text-[10px] font-semibold uppercase tracking-wider text-red-600 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded-full shrink-0">Esgotado</span>}
                                        </div>
                                      </td>
                                      <td className="text-center py-2.5 px-2 text-gray-500">{p.embalagem ?? '—'}</td>
                                      <td className="text-center py-2.5 px-2 text-gray-500">{p.unidadeVenda ?? '—'}</td>
                                      <td className="text-right py-2.5 pl-4">
                                        <span className={`font-semibold ${isAtacado ? 'text-gray-400 line-through text-xs' : 'text-gray-900'}`}>{formatPreco(p.precoVarejo)}</span>
                                      </td>
                                      <td className="text-right py-2.5 pl-4">
                                        <span className={`font-semibold ${isAtacado ? 'text-emerald-700' : 'text-gray-400'}`}>{formatPreco(p.precoAtacado)}</span>
                                        {isAtacado && <span className="block text-[10px] text-emerald-600 font-medium">Atacado</span>}
                                      </td>
                                      <td className="text-center py-2.5 pl-4">
                                        <span className="text-sm text-gray-400">—</span>
                                      </td>
                                    </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
              {categorias.length === 0 && (
                <div className="text-center py-16 text-gray-400 text-sm">Nenhum produto cadastrado no catálogo.</div>
              )}
            </div>
          )}
        </>
      ) : (
        <GerenciarCatalogo
          produtos={categorias.flatMap(c => c.grupos.flatMap(g => g.produtos))}
          categorias={todasCategorias}
          departamentos={todasDepartamentos}
          marcas={todasMarcas}
          onSalvo={carregar}
        />
      )}

      {totalItensCarrinho > 0 && (
        <div className="sticky bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] px-4 py-3 flex items-center justify-between z-30 rounded-t-2xl -mx-4">
          <div className="flex items-center gap-3">
            <ShoppingCart size={20} className="text-gray-700" />
            <span className="text-sm font-medium text-gray-700">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={limparCarrinho} className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors">Limpar</button>
            <button onClick={() => { setModalFinalizar(true); setModalAberto(true); }} className="flex items-center gap-2 bg-emerald-600 text-white px-5 py-2 rounded-xl text-sm font-medium hover:bg-emerald-700 transition-colors">
              <ShoppingBag size={16} /> Finalizar Pedido
            </button>
          </div>
        </div>
      )}

      {modalFinalizar && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={fecharModalFinalizar}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-serif font-bold text-gray-900">Finalizar Pedido</h2>
              <button onClick={fecharModalFinalizar} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
            </div>
            <div className="space-y-3 mb-4">
              <div className="bg-gray-50 rounded-xl p-3 max-h-40 overflow-y-auto space-y-1.5 text-sm">
                {[...carrinho.entries()].map(([produtoId, quantidade]) => {
                  const produto = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).find(p => p.id === produtoId);
                  if (!produto) return null;
                  const preco = precoPorQtd(produto, quantidade);
                  return (
                    <div key={produtoId} className="flex justify-between">
                      <span className="text-gray-700">{produto.nome} <span className="text-gray-400">x{quantidade}</span></span>
                      <div className="text-right">
                        <span className="font-medium text-gray-900">{formatPreco(preco * quantidade)}</span>
                        <span className="block text-[10px] text-gray-400">{formatPreco(preco)}/{produto.unidadeVenda ?? 'und'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="sm:col-span-2">
                  <label className="text-sm font-medium text-gray-700">Nome completo *</label>
                  <input value={solicitante.nome} onChange={e => setSolicitante({ ...solicitante, nome: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Seu nome" />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">CPF / CNPJ *</label>
                  <input value={solicitante.cpfCnpj} onChange={e => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="000.000.000-00" />
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Telefone</label>
                  <input value={solicitante.telefone} onChange={e => setSolicitante({ ...solicitante, telefone: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="(81) 99999-9999" />
                </div>
              </div>

              <p className="text-sm font-medium text-gray-700">Endereço de entrega *</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="sm:col-span-2">
                  <label className="text-xs text-gray-500">Logradouro</label>
                  <input value={solicitante.logradouro} onChange={e => setSolicitante({ ...solicitante, logradouro: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Rua, Avenida..." />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Número</label>
                  <input value={solicitante.numero} onChange={e => setSolicitante({ ...solicitante, numero: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="123" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Complemento</label>
                  <input value={solicitante.complemento} onChange={e => setSolicitante({ ...solicitante, complemento: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Apto, Bloco..." />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Bairro</label>
                  <input value={solicitante.bairro} onChange={e => setSolicitante({ ...solicitante, bairro: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Bairro" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">CEP</label>
                  <div className="relative">
                    <input value={solicitante.cep} onChange={e => setSolicitante({ ...solicitante, cep: e.target.value })} onBlur={handleBuscarCEP} className={`w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5 ${buscandoCEP ? 'pr-9' : ''}`} placeholder="00000-000" />
                    {buscandoCEP && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-gray-400" />}
                  </div>
                </div>
                <div>
                  <label className="text-xs text-gray-500">Cidade</label>
                  <input value={solicitante.cidade} onChange={e => setSolicitante({ ...solicitante, cidade: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Cidade" />
                </div>
                <div>
                  <label className="text-xs text-gray-500">Estado</label>
                  <input value={solicitante.estado} onChange={e => setSolicitante({ ...solicitante, estado: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="PE" maxLength={2} />
                </div>
              </div>

              {/* Total do pedido, calculado pelo servidor. Fica visível antes do
                  botão para que ninguém confirme sem saber quanto vai custar. */}
              <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-semibold text-gray-700">Total do pedido</p>
                  {carregandoCotacao && <Loader2 size={14} className="animate-spin text-gray-400" />}
                </div>

                {erroCotacao && !carregandoCotacao && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erroCotacao}</p>
                )}

                {!cotacao && !carregandoCotacao && !erroCotacao && (
                  <p className="text-xs text-gray-500">
                    {digitosCep.length !== 8
                      ? 'Informe um CEP válido para calcular o frete e o total.'
                      : 'Calculando...'}
                  </p>
                )}

                {cotacao && !carregandoCotacao && (
                  <div className="space-y-1.5 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Produtos ({cotacao.itens.length})</span>
                      <span>{formatPreco(cotacao.subtotal)}</span>
                    </div>

                    {cotacao.taxaEmbalagem > 0 && (
                      <div className="flex justify-between text-gray-600">
                        <span>Embalagem</span>
                        <span>{formatPreco(cotacao.taxaEmbalagem)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-gray-600">
                      <span>Frete</span>
                      <span>{cotacao.freteAplicado ? formatPreco(cotacao.valorFrete) : 'a confirmar'}</span>
                    </div>

                    {/* Preço por região e escada por distância são promessas
                        diferentes. Deixar a região explícita evita que quem leu
                        "R$ 25,00 até 200 km" conclua "R$ 25,00 para todo o SP". */}
                    {cotacao.regiaoFreteNome && (
                      <p className="text-[11px] text-gray-500">
                        Preço da região {cotacao.regiaoFreteNome}
                      </p>
                    )}

                    {cotacao.promocaoFreteId && (
                      <p className="text-[11px] text-emerald-700">
                        Frete reduzido por "{cotacao.promocaoFreteTitulo}"
                      </p>
                    )}

                    {/* Aqui o frete não calculado não trava o pedido: a própria
                        página promete que a equipe comercial analisa e confirma.
                        Mas "a confirmar" sem motivo vira cobrança de frete depois,
                        então o motivo segue visível para o cliente e para a equipe. */}
                    {cotacao.freteAplicado === false && cotacao.mensagemFrete && (
                      <p className="text-[11px] text-amber-700">{cotacao.mensagemFrete}</p>
                    )}

                    {cotacao.desconto > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Desconto</span>
                        <span>-{formatPreco(cotacao.desconto)}</span>
                      </div>
                    )}

                    {cotacao.avisos?.map((aviso, i) => (
                      <p key={i} className="text-[11px] text-amber-700">{aviso}</p>
                    ))}

                    <div className="flex justify-between items-baseline border-t border-gray-200 pt-2 mt-2">
                      <span className="font-semibold text-gray-900">Total</span>
                      <span className="text-lg font-black text-gray-900">{formatPreco(cotacao.valorFinal)}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Consentimento LGPD — art. 8º: livre, informado, inequívoco. */}
            <label className="flex items-start gap-2 mt-3 cursor-pointer">
              <input
                type="checkbox"
                checked={aceiteLGPD}
                onChange={(e) => setAceiteLGPD(e.target.checked)}
                required
                className="mt-1 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="text-sm text-gray-700 leading-relaxed">
                <p className="font-medium">Concordo com o tratamento dos meus dados pessoais para:</p>
                <ul className="list-disc list-inside mt-1 space-y-0.5 text-xs text-gray-600">
                  <li>Execução do pedido (entrega, cobrança, emissão de nota fiscal) — base legal: execução de contrato.</li>
                  <li>Comunicação sobre status do pedido (WhatsApp, e-mail, SMS) — base legal: legítimo interesse.</li>
                </ul>
                <p className="mt-1">
                  <a href="#" onClick={(e) => { e.preventDefault(); }} className="text-primary underline underline-offset-1 hover:text-primary/80">
                    Leia nossa Política de Privacidade
                  </a>
                  {politica && <span className="ml-1 text-gray-400">(v.{politica.versao})</span>}
                </p>
              </div>
            </label>

            <button onClick={finalizarPedido} disabled={!pedidoPronto} className={`w-full py-2.5 rounded-xl font-medium text-sm transition-colors ${pedidoPronto ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
              {enviando ? 'Enviando...' : 'Solicitar Pedido'}
            </button>
            {!pedidoPronto && !enviando && (
              <p className="text-[11px] text-amber-700 text-center mt-2">
                {cotacao || carregandoCotacao
                  ? 'Preencha nome e CPF/CNPJ para continuar.'
                  : 'Aguarde o cálculo do total para continuar.'}
              </p>
            )}
            <p className="text-[11px] text-gray-400 text-center mt-3">Seu pedido será enviado para nossa equipe comercial analisar e confirmar.</p>          </div>
        </div>
      )}
    </div>
  );
}

function GerenciarCatalogo({
  produtos, categorias, departamentos, marcas, onSalvo,
}: {
  produtos: Produto[];
  categorias: Categoria[];
  departamentos: Departamento[];
  marcas: Marca[];
  onSalvo: () => void;
}) {
  const { setModalAberto } = useUiStore();
  const [abaGerenciar, setAbaGerenciar] = useState<'produtos' | 'categorias' | 'departamentos' | 'marcas'>('produtos');
  const [editandoProduto, setEditandoProduto] = useState<Partial<Produto> | null>(null);
  const [editandoDepartamento, setEditandoDepartamento] = useState<Partial<Departamento> | null>(null);
  const [editandoMarca, setEditandoMarca] = useState<Partial<Marca> | null>(null);
  const [filtroProdutos, setFiltroProdutos] = useState('');
  const [emAjusteEstoque, setEmAjusteEstoque] = useState(false);
  const [importando, setImportando] = useState(false);
  const [importResultado, setImportResultado] = useState<string | null>(null);
  const [importErro, setImportErro] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadMassaFotos, setUploadMassaFotos] = useState(false);
  const [uploadMassaResultado, setUploadMassaResultado] = useState<string | null>(null);
  const [uploadMassaErro, setUploadMassaErro] = useState<string | null>(null);
  const fileInputMassaRef = useRef<HTMLInputElement>(null);

  const importarCrm = async (arquivo: File) => {
    setImportando(true);
    setImportResultado(null);
    setImportErro(null);
    try {
      const res = await produtoService.importarCrm(arquivo);
      setImportResultado(res.message || `${res.importados} importado(s), ${res.atualizados} atualizado(s).`);
      onSalvo();
    } catch (e) {
      setImportErro(e instanceof Error ? e.message : 'Falha ao importar produtos do ERP.');
    } finally {
      setImportando(false);
    }
  };

  const handleUploadMassaFotos = async (arquivo: File) => {
    setUploadMassaFotos(true);
    setUploadMassaResultado(null);
    setUploadMassaErro(null);
    try {
      const res = await produtoService.uploadMassaFotos(arquivo);
      const msg = `${res.processados} arquivo(s) processado(s): ${res.produtosAtualizados} produtos, ${res.marcasAtualizadas} marcas, ${res.deptosAtualizados} departamentos`;
      setUploadMassaResultado(msg);
      if (res.erros.length > 0) {
        setUploadMassaErro(res.erros.slice(0, 10).join('; ') + (res.erros.length > 10 ? ` ... e mais ${res.erros.length - 10}` : ''));
      }
      onSalvo();
    } catch (e) {
      setUploadMassaErro(e instanceof Error ? e.message : 'Falha no upload em massa de fotos.');
    } finally {
      setUploadMassaFotos(false);
    }
  };

  const produtosFiltrados = produtos.filter(p => {
    if (!filtroProdutos) return true;
    const t = filtroProdutos.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return p.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(t);
  });

  const sugestoesProdutos: Sugestao[] = produtos.map(p => ({
    rotulo: p.nome,
    subRotulo: p.categoria?.nome,
  }));

  return (
    <div className="flex-1 flex flex-col">
      {emAjusteEstoque ? (
        <AjusteEstoque produtos={produtos} onSalvo={onSalvo} onVoltar={() => setEmAjusteEstoque(false)} />
      ) : (
      <>
      <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1 mb-4 self-start">
        {(['produtos', 'categorias', 'departamentos', 'marcas'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setAbaGerenciar(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors capitalize ${abaGerenciar === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
          >
            {tab === 'produtos' ? 'Produtos' : tab === 'categorias' ? 'Categorias' : tab === 'departamentos' ? 'Departamentos' : 'Marcas'}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {abaGerenciar === 'produtos' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <SearchAutocomplete
                placeholder="Buscar produto..."
                valor={filtroProdutos}
                onChange={setFiltroProdutos}
                sugestoes={sugestoesProdutos}
                aoSelecionar={s => setFiltroProdutos(s.rotulo)}
                className="flex-1 min-w-[200px]"
              />
              <button onClick={() => { setEditandoProduto({ nome: '', ativo: true }); setModalAberto(true); }} className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary transition-colors shrink-0">
                <Plus size={16} /> Novo
              </button>
              <button onClick={() => setEmAjusteEstoque(true)} className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors shrink-0">
                <Pencil size={16} /> Ajuste de estoque
              </button>
              <button onClick={() => fileInputRef.current?.click()} disabled={importando} className="flex items-center gap-2 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors shrink-0 disabled:opacity-50">
                {importando ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} {importando ? 'Importando...' : 'Importar ERP'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".sql,application/sql,text/plain"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) importarCrm(f);
                  e.target.value = '';
                }}
              />
              <button onClick={() => fileInputMassaRef.current?.click()} disabled={uploadMassaFotos} className="flex items-center gap-2 px-4 py-2.5 border border-amber-300 text-amber-700 bg-amber-50 rounded-lg text-sm font-medium hover:bg-amber-100 transition-colors shrink-0 disabled:opacity-50">
                {uploadMassaFotos ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} {uploadMassaFotos ? 'Enviando...' : 'Upload Fotos em Massa'}
              </button>
              <input
                ref={fileInputMassaRef}
                type="file"
                accept=".zip"
                className="hidden"
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadMassaFotos(f);
                  e.target.value = '';
                }}
              />
            </div>
            {importResultado && (
              <div className="mb-3 px-4 py-2.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm">{importResultado}</div>
            )}
            {importErro && (
              <div className="mb-3 px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{importErro}</div>
            )}
            {uploadMassaResultado && (
              <div className="mb-3 px-4 py-2.5 bg-green-50 border border-green-200 text-green-700 rounded-lg text-sm">{uploadMassaResultado}</div>
            )}
            {uploadMassaErro && (
              <div className="mb-3 px-4 py-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{uploadMassaErro}</div>
            )}
            {produtosFiltrados.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">Nenhum produto encontrado.</p>
            ) : (
              produtosFiltrados.map(p => (
                <div key={p.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center justify-between">
                  <div>
                    <span className={`font-medium ${p.ativo ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{p.nome}</span>
                    <span className="text-xs text-gray-400 ml-2">{p.categoria?.nome} / {p.marca?.nome ?? 'Diversos'}</span>
                    {p.variacoes && p.variacoes.length > 0 && (
                      <span className="ml-2 inline-flex items-center text-[10px] font-semibold uppercase tracking-wider text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded-full">
                        {p.variacoes.length} {p.variacoes.length === 1 ? 'variação' : 'variações'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-baseline gap-1 text-sm font-semibold ${p.estoque <= 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {p.estoque <= 0 && <span className="h-1.5 w-1.5 rounded-full bg-red-500 self-center" />}
                      {formatEstoque(p.estoque)}
                      {p.unidadeVenda && <span className="text-xs font-normal text-gray-500">{p.unidadeVenda.toLowerCase()}</span>}
                    </span>
                    <div className="flex items-center gap-1">
                    <button
                      title={p.destaque ? 'Remover dos destaques' : 'Marcar como destaque'}
                      onClick={async () => {
                        await produtoService.atualizarProduto(p.id, {
                          nome: p.nome,
                          pesoUnidade: p.pesoUnidade,
                          codigoERP: p.codigoERP,
                          departamentoId: p.departamentoId,
                          categoriaId: p.categoriaId,
                          subCategoriaId: p.subCategoriaId,
                          marcaId: p.marcaId,
                          precoVarejo: p.precoVarejo,
                          precoCusto: p.precoCusto ?? 0,
                          precoAtacado: p.precoAtacado,
                          quantidadeMinimaAtacado: p.quantidadeMinimaAtacado,
                          vendidoAGranel: p.vendidoAGranel,
                          embalagem: p.embalagem,
                          unidadeVenda: p.unidadeVenda,
                          detalhesJson: p.detalhesJson ?? null,
                          descricao: p.descricao ?? null,
                          imagensJson: p.imagensJson ?? null,
                          imagemUrl: p.imagemUrl,
                          ativo: p.ativo,
                          destaque: !p.destaque,
                          valorFrete: p.valorFrete ?? 0,
                        });
                        onSalvo();
                      }}
                      className={`p-2 transition-colors ${p.destaque ? 'text-amber-400 hover:text-amber-500' : 'text-gray-300 hover:text-amber-400'}`}
                    >
                      <Star size={16} className={p.destaque ? 'fill-amber-400' : ''} />
                    </button>
                    <button onClick={() => { setEditandoProduto(p); setModalAberto(true); }} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                      <Pencil size={16} />
                    </button>
                    <button onClick={async () => { if (confirm(`Excluir "${p.nome}"?`)) { await produtoService.deletarProduto(p.id); onSalvo(); } }} className="p-2 text-red-400 hover:text-red-600 transition-colors">
                      <Trash2 size={16} />
                    </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {abaGerenciar === 'categorias' && (
          <CategoriasList categorias={categorias} departamentos={departamentos} onSalvo={onSalvo} />
        )}

        {abaGerenciar === 'marcas' && (
          <div className="space-y-2">
            <button onClick={() => { setEditandoMarca({ nome: '', imagemUrl: '' }); setModalAberto(true); }} className="flex items-center gap-2 text-sm font-medium text-black hover:underline mb-2">
              <Plus size={16} /> Nova Marca
            </button>
            {marcas.map(m => (
              <div key={m.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {m.imagemUrl || m.imagemContentType ? <img src={marcaImagemUrl(m)} alt={m.nome} className="h-8 object-contain" /> : <div className="h-8 w-8 rounded-full bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-500">{m.nome.charAt(0)}</div>}
                  <span className="font-medium text-gray-900">{m.nome}</span>
                </div>
                <button onClick={() => { setEditandoMarca(m); setModalAberto(true); }} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                  <Pencil size={16} />
                </button>
              </div>
            ))}
          </div>
        )}

        {abaGerenciar === 'departamentos' && (
          <DepartamentosList
            departamentos={departamentos}
            onNovo={() => { setEditandoDepartamento({ nome: '', ordem: 0, ativo: true, fotoUrl: null, descricao: null }); setModalAberto(true); }}
            onEditar={d => { setEditandoDepartamento({ ...d }); setModalAberto(true); }}
            onSalvo={onSalvo}
          />
        )}
      </div>

      {editandoProduto && <ProdutoForm produto={editandoProduto} categorias={categorias} departamentos={departamentos} marcas={marcas} onClose={() => { setEditandoProduto(null); setModalAberto(false); }} onSalvo={onSalvo} />}
      {editandoDepartamento && <DepartamentoForm departamento={editandoDepartamento} onClose={() => { setEditandoDepartamento(null); setModalAberto(false); }} onSalvo={onSalvo} />}
      {editandoMarca && <MarcaForm marca={editandoMarca} onClose={() => { setEditandoMarca(null); setModalAberto(false); }} onSalvo={onSalvo} />}
      </>
      )}
    </div>
  );
}

function ProdutoForm({ produto, categorias, departamentos, marcas, onClose, onSalvo }: {
  produto: Partial<Produto>;
  categorias: Categoria[];
  departamentos: Departamento[];
  marcas: Marca[];
  onClose: () => void;
  onSalvo: () => void;
}) {
  const [form, setForm] = useState({ ...produto });

  // Variações do produto (tamanho, cor, sabor, embalagem...). Ficam em estado
  // próprio porque têm lista dinâmica: cada linha pode ter código, preço e
  // estoque próprios, e preço vazio significa "herda o preço do produto".
  const [variacoes, setVariacoes] = useState<VariacaoProduto[]>(
    (produto.variacoes ?? []).map(v => ({ ...v }))
  );
  const setVariacao = (i: number, patch: Partial<VariacaoProduto>) =>
    setVariacoes(lista => lista.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const adicionarVariacao = () =>
    setVariacoes(lista => [...lista, { nome: '', codigoERP: '', precoVarejo: null, precoAtacado: null, estoque: 0, ativo: true }]);

  // Detalhes configuráveis do produto, guardados como JSON no próprio form.
  type DetalheProdutoForm = { titulo: string; conteudo: string; exibicao: 'chip' | 'texto' | 'aba' };
  const detalhesForm: DetalheProdutoForm[] = (() => {
    try {
      const parsed = JSON.parse(form.detalhesJson ?? '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  })();
  const setDetalhesForm = (lista: DetalheProdutoForm[]) =>
    setForm({ ...form, detalhesJson: lista.length ? JSON.stringify(lista) : null });
  const [erro, setErro] = useState('');
  const [uploading, setUploading] = useState(false);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [subCategorias, setSubCategorias] = useState<SubCategoria[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Fotos adicionais do carrossel. São URLs já enviadas ao servidor: o produto
  // pode nem existir ainda, então não dá para amarrá-las a um id de produto.
  const [galeria, setGaleria] = useState<string[]>(() => {
    try {
      const lista = JSON.parse(produto.imagensJson ?? '[]');
      return Array.isArray(lista) ? lista.filter((item): item is string => typeof item === 'string') : [];
    } catch {
      return [];
    }
  });
  const [enviandoGaleria, setEnviandoGaleria] = useState(false);
  const galeriaRef = useRef<HTMLInputElement>(null);

  const adicionarFotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivos = Array.from(e.target.files ?? []);
    if (arquivos.length === 0) return;
    e.target.value = '';
    setEnviandoGaleria(true);
    const urls: string[] = [];
    for (const foto of arquivos) {
      const url = await uploadService.uploadImagem(foto);
      if (url) urls.push(url);
    }
    setGaleria((atual) => [...atual, ...urls]);
    setEnviandoGaleria(false);
  };

  useEffect(() => {
    let cancelado = false;
    if (form.categoriaId) {
      subCategoriaService.getSubCategorias(form.categoriaId).then(lista => {
        if (!cancelado) setSubCategorias(lista);
      });
    } else {
      setSubCategorias([]);
    }
    return () => { cancelado = true; };
  }, [form.categoriaId]);

  const validarENumero = (v: any): v is number => typeof v === 'number' && !isNaN(v);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      setArquivo(await resizeImage(file));
    } catch {
      setArquivo(file);
    }
  };

  const salvar = async () => {
    setErro('');
    const precoV = validarENumero(form.precoVarejo) ? form.precoVarejo : 0;
    const precoA = validarENumero(form.precoAtacado) ? form.precoAtacado : 0;
    if (!form.nome?.trim()) return;
    if (precoV === 0 && precoA === 0) {
      setErro('Informe pelo menos um preço (Varejo ou Atacado).');
      return;
    }
    const dto = {
      nome: form.nome.trim(),
      pesoUnidade: validarENumero(form.pesoUnidade) ? form.pesoUnidade : 0,
      codigoERP: form.codigoERP ?? '',
      departamentoId: form.departamentoId ?? null,
      categoriaId: form.categoriaId ?? null,
      subCategoriaId: form.subCategoriaId ?? null,
      marcaId: form.marcaId ?? null,
      precoVarejo: precoV,
      precoCusto: validarENumero(form.precoCusto) ? form.precoCusto : 0,
      precoAtacado: precoA,
      valorFrete: validarENumero(form.valorFrete) ? form.valorFrete : 0,
      quantidadeMinimaAtacado: form.quantidadeMinimaAtacado && form.quantidadeMinimaAtacado > 0 ? form.quantidadeMinimaAtacado : 5,
      vendidoAGranel: form.vendidoAGranel ?? false,
      embalagem: form.embalagem || null,
      unidadeVenda: form.unidadeVenda || null,
      detalhesJson: form.detalhesJson ?? null,
      descricao: form.descricao?.trim() || null,
      imagensJson: galeria.length ? JSON.stringify(galeria) : null,
      imagemUrl: form.imagemUrl || null,
      ativo: form.ativo ?? true,
      destaque: form.destaque ?? false,
      variacoes: variacoes
        .filter(v => v.nome.trim())
        .map((v, i) => ({
          id: v.id ?? 0,
          nome: v.nome.trim(),
          codigoERP: v.codigoERP ?? '',
          precoVarejo: v.precoVarejo ?? null,
          precoAtacado: v.precoAtacado ?? null,
          estoque: v.estoque ?? 0,
          ordem: i,
          ativo: v.ativo,
        })),
    };
    let produtoId = form.id;
    if (produtoId) {
      await produtoService.atualizarProduto(produtoId, dto);
    } else {
      const criado = await produtoService.criarProduto(dto);
      produtoId = criado?.id;
    }
    if (produtoId && arquivo) {
      setUploading(true);
      const ok = await produtoService.uploadImagem(produtoId, arquivo);
      if (!ok) setErro('Não foi possível salvar a imagem.');
      setUploading(false);
    }
    onSalvo();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-xl p-6 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-serif font-bold text-gray-900">{form.id ? 'Editar' : 'Novo'} Produto</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700">Nome *</label>
            <input value={form.nome ?? ''} onChange={e => setForm({ ...form, nome: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Descrição</label>
            <textarea
              value={form.descricao ?? ''}
              onChange={e => setForm({ ...form, descricao: e.target.value })}
              rows={3}
              placeholder="Conte o que é o produto, materiais, diferenciais..."
              className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5 resize-y"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Departamento</label>
              <select
                value={form.departamentoId ?? ''}
                onChange={e => { const v = e.target.value ? parseInt(e.target.value) : null; setForm({ ...form, departamentoId: v }); }}
                className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5"
              >
                <option value="">Sem departamento</option>
                {departamentos.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Subcategoria</label>
              <select
                value={form.subCategoriaId ?? ''}
                onChange={e => setForm({ ...form, subCategoriaId: e.target.value ? parseInt(e.target.value) : null })}
                disabled={!form.categoriaId}
                className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5 disabled:bg-gray-100 disabled:text-gray-400"
              >
                <option value="">Sem subcategoria</option>
                {subCategorias.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Categoria</label>
              <select value={form.categoriaId ?? ''} onChange={e => { const v = e.target.value ? parseInt(e.target.value) : null; setForm({ ...form, categoriaId: v, subCategoriaId: null }); }} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5">
                <option value="">Sem categoria</option>
                {categorias.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Marca</label>
              <select value={form.marcaId ?? ''} onChange={e => setForm({ ...form, marcaId: e.target.value ? parseInt(e.target.value) : null })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5">
                <option value="">Sem marca</option>
                {marcas.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700">Preço Varejo</label>
                <input type="number" step={0.01} value={form.precoVarejo ?? ''} onChange={e => { const val = e.target.value; setForm({ ...form, precoVarejo: val === '' ? undefined : parseFloat(val) }); }} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Preço Atacado</label>
                <input type="number" step={0.01} value={form.precoAtacado ?? ''} onChange={e => { const val = e.target.value; setForm({ ...form, precoAtacado: val === '' ? undefined : parseFloat(val) }); }} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Custo</label>
                <input type="number" step={0.01} min={0} value={form.precoCusto ?? ''} onChange={e => { const val = e.target.value; setForm({ ...form, precoCusto: val === '' ? undefined : parseFloat(val) }); }} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Base da margem nos relatórios" />
              </div>
          </div>
          <div className="rounded-xl border border-gray-200 p-4">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <p className="text-sm font-medium text-gray-700">Detalhes do produto</p>
                <p className="text-xs text-gray-400">Categorias extras da vitrine: chip (junto ao nome), texto (no corpo) ou aba (em "Detalhes do Produto").</p>
              </div>
              <button type="button" onClick={() => setDetalhesForm([...detalhesForm, { titulo: '', conteudo: '', exibicao: 'aba' }])} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 text-xs font-semibold text-gray-700 hover:bg-gray-200 transition-colors shrink-0">
                <Plus size={13} /> Adicionar
              </button>
            </div>
            <div className="space-y-2">
              {detalhesForm.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhum detalhe cadastrado.</p>}
              {detalhesForm.map((detalhe, i) => (
                <div key={i} className="rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={detalhe.titulo}
                      onChange={e => setDetalhesForm(detalhesForm.map((d, j) => j === i ? { ...d, titulo: e.target.value } : d))}
                      placeholder="Título (ex.: Sabor)"
                      className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary"
                    />
                    <select
                      value={detalhe.exibicao}
                      onChange={e => setDetalhesForm(detalhesForm.map((d, j) => j === i ? { ...d, exibicao: e.target.value as DetalheProdutoForm['exibicao'] } : d))}
                      className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary cursor-pointer"
                    >
                      <option value="aba">Aba em Detalhes</option>
                      <option value="chip">Chip junto ao nome</option>
                      <option value="texto">Texto no corpo</option>
                    </select>
                    <button type="button" onClick={() => setDetalhesForm(detalhesForm.filter((_, j) => j !== i))} className="justify-self-start sm:justify-self-end flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-red-600 hover:bg-red-50 transition-colors">
                      <Trash2 size={13} /> Remover
                    </button>
                  </div>
                  <textarea
                    value={detalhe.conteudo}
                    onChange={e => setDetalhesForm(detalhesForm.map((d, j) => j === i ? { ...d, conteudo: e.target.value } : d))}
                    rows={3}
                    placeholder="Conteúdo (aceita quebras de linha)"
                    className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary resize-y"
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-gray-200 p-4">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <p className="text-sm font-medium text-gray-700">Variações</p>
                <p className="text-xs text-gray-400">Tamanho, cor, sabor, embalagem... Cada variação pode ter código, preço e estoque próprios. Preço em branco usa o do produto.</p>
              </div>
              <button type="button" onClick={adicionarVariacao} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 text-xs font-semibold text-gray-700 hover:bg-gray-200 transition-colors shrink-0">
                <Plus size={13} /> Adicionar
              </button>
            </div>
            <div className="space-y-2">
              {variacoes.length === 0 && <p className="text-xs text-gray-400 py-2">Nenhuma variação cadastrada. O produto é vendido como item único.</p>}
              {variacoes.map((v, i) => (
                <div key={v.id ?? `nova-${i}`} className="rounded-lg border border-gray-100 bg-gray-50 p-3 space-y-2">
                  <div className="flex gap-2 items-center">
                    <input
                      value={v.nome}
                      onChange={e => setVariacao(i, { nome: e.target.value })}
                      placeholder="Variação (ex.: P, Azul, 500g)"
                      className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary"
                    />
                    <input
                      value={v.codigoERP ?? ''}
                      onChange={e => setVariacao(i, { codigoERP: e.target.value })}
                      placeholder="Código / SKU"
                      className="w-32 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary"
                    />
                    <button type="button" onClick={() => setVariacoes(lista => lista.filter((_, j) => j !== i))} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors shrink-0" title="Remover variação">
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] font-medium uppercase tracking-wider text-gray-400">Preço varejo</label>
                      <input type="number" step={0.01} min={0} value={v.precoVarejo ?? ''} onChange={e => setVariacao(i, { precoVarejo: e.target.value === '' ? null : parseFloat(e.target.value) })} placeholder="herda" className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium uppercase tracking-wider text-gray-400">Preço atacado</label>
                      <input type="number" step={0.01} min={0} value={v.precoAtacado ?? ''} onChange={e => setVariacao(i, { precoAtacado: e.target.value === '' ? null : parseFloat(e.target.value) })} placeholder="herda" className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium uppercase tracking-wider text-gray-400">Estoque</label>
                      <input type="number" step={0.01} min={0} value={v.estoque ?? 0} onChange={e => setVariacao(i, { estoque: parseFloat(e.target.value) || 0 })} className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white outline-none focus:border-primary" />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-gray-600 sm:mt-5">
                      <input type="checkbox" checked={v.ativo} onChange={e => setVariacao(i, { ativo: e.target.checked })} className="h-4 w-4 accent-primary" />
                      Ativa
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Valor do Frete</label>
              <input type="number" step={0.01} min={0} value={form.valorFrete ?? 0} onChange={e => setForm({ ...form, valorFrete: parseFloat(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Acréscimo somado ao frete calculado" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Embalagem</label>
              <input value={form.embalagem ?? ''} onChange={e => setForm({ ...form, embalagem: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Ex: 12· DZ" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Unid. Venda</label>
              <select value={form.unidadeVenda ?? ''} onChange={e => setForm({ ...form, unidadeVenda: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5">
                <option value="">Selecione...</option>
                {UNIDADES_MEDIDA.map(u => (
                  <option key={u.valor} value={u.valor}>{u.nome}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Qtd. mín. para atacado</label>
              <input type="number" min={1} value={form.quantidadeMinimaAtacado ?? 5} onChange={e => { const val = e.target.value; setForm({ ...form, quantidadeMinimaAtacado: val === '' ? undefined : parseInt(val) || 0 }); }} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 flex items-center gap-2 mt-4">
                <input type="checkbox" checked={form.vendidoAGranel ?? false} onChange={e => setForm({ ...form, vendidoAGranel: e.target.checked })} className="h-4 w-4 accent-primary" />
                Vendido a granel
              </label>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700">Peso Unidade (kg)</label>
              <input type="number" step={0.01} value={form.pesoUnidade ?? 0} onChange={e => setForm({ ...form, pesoUnidade: parseFloat(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700">Código ERP</label>
              <input value={form.codigoERP ?? ''} onChange={e => setForm({ ...form, codigoERP: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Imagem do Produto</label>
            <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png" onChange={handleFile} className="hidden" />
            <div onClick={() => fileRef.current?.click()} className="w-full border-2 border-dashed border-gray-300 rounded-lg p-4 text-center cursor-pointer hover:border-primary transition-colors text-sm text-gray-500 mt-0.5">
              {uploading ? 'Enviando...' : 'Clique para selecionar JPG ou PNG'}
            </div>
            {(arquivo ? URL.createObjectURL(arquivo) : produtoImagemUrl(form)) && <img src={arquivo ? URL.createObjectURL(arquivo) : produtoImagemUrl(form)} alt="Preview" className="h-16 mt-2 object-contain border rounded-lg" />}
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Galeria de fotos</label>
            <input ref={galeriaRef} type="file" accept=".jpg,.jpeg,.png" multiple onChange={adicionarFotos} className="hidden" />
            <div onClick={() => galeriaRef.current?.click()} className="w-full border-2 border-dashed border-gray-300 rounded-lg p-3 text-center cursor-pointer hover:border-primary transition-colors text-sm text-gray-500 mt-0.5">
              {enviandoGaleria ? 'Enviando...' : 'Adicionar fotos ao carrossel (JPG ou PNG)'}
            </div>
            {galeria.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {galeria.map((url, i) => (
                  <div key={`${url}-${i}`} className="relative h-16 w-16 overflow-hidden rounded-lg border border-gray-200">
                    <img src={imageUrl(url)} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setGaleria((atual) => atual.filter((_, j) => j !== i))}
                      className="absolute right-0 top-0 bg-black/60 p-0.5 text-white"
                      title="Remover foto"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.ativo ?? true} onChange={e => setForm({ ...form, ativo: e.target.checked })} className="rounded" />
            Produto ativo no catálogo
          </label>
          <div>
            <label className="text-sm font-medium text-gray-700">Destaque</label>
            <button
              type="button"
              onClick={() => setForm({ ...form, destaque: !(form.destaque ?? false) })}
              className={`mt-0.5 flex items-center gap-2 w-full px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors ${form.destaque ? 'border-amber-400 bg-amber-50 text-amber-600' : 'border-gray-300 text-gray-500 hover:border-amber-300'}`}
            >
              <Star size={18} className={form.destaque ? 'fill-amber-400 text-amber-400' : ''} />
              {form.destaque ? 'Produto em destaque' : 'Marcar como destaque'}
            </button>
          </div>
        </div>
        {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">{erro}</p>}
        <div className="flex gap-3 justify-end mt-6">
          <button onClick={onClose} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
          <button onClick={salvar} disabled={!form.nome?.trim() || (form.precoVarejo == null && form.precoAtacado == null)} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${form.nome?.trim() && (form.precoVarejo != null || form.precoAtacado != null) ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
            {form.id ? 'Salvar' : 'Criar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function CategoriasList({ categorias, departamentos, onSalvo }: {
  categorias: Categoria[];
  departamentos: Departamento[];
  onSalvo: () => void;
}) {
  const [editando, setEditando] = useState<{ [id: number]: string }>({});
  const [nova, setNova] = useState('');
  const [novoDepartamentoId, setNovoDepartamentoId] = useState<number | null>(null);
  const [salvando, setSalvando] = useState<number | 'nova' | null>(null);
  const [expandida, setExpandida] = useState<number | null>(null);
  const [subCategorias, setSubCategorias] = useState<SubCategoria[]>([]);
  const [novaSub, setNovaSub] = useState('');
  const [carregandoSubs, setCarregandoSubs] = useState(false);

  useEffect(() => {
    if (expandida != null) {
      setCarregandoSubs(true);
      subCategoriaService.getSubCategorias(expandida).then(lista => {
        setSubCategorias(lista);
        setCarregandoSubs(false);
      });
    } else {
      setSubCategorias([]);
    }
  }, [expandida]);

  const salvarExistente = async (c: Categoria) => {
    setSalvando(c.id);
    await categoriaService.atualizarCategoria(c.id, {
      nome: editando[c.id] ?? c.nome,
      ordem: c.ordem,
      departamentoId: c.departamentoId ?? null,
      ativo: c.ativo ?? true,
    });
    setEditando(prev => { const next = { ...prev }; delete next[c.id]; return next; });
    setSalvando(null);
    onSalvo();
  };

  const criarNova = async () => {
    if (!nova.trim()) return;
    setSalvando('nova');
    await categoriaService.criarCategoria({ nome: nova.trim(), ordem: 0, departamentoId: novoDepartamentoId, ativo: true });
    setNova('');
    setSalvando(null);
    onSalvo();
  };

  const alterarDepartamento = async (c: Categoria, departamentoId: number | null) => {
    await categoriaService.atualizarCategoria(c.id, { nome: c.nome, ordem: c.ordem, departamentoId, ativo: c.ativo ?? true });
    onSalvo();
  };

  const togglarAtivo = async (c: Categoria) => {
    await categoriaService.atualizarCategoria(c.id, { nome: c.nome, ordem: c.ordem, departamentoId: c.departamentoId ?? null, ativo: !(c.ativo ?? true) });
    onSalvo();
  };

  const adicionarSub = async (catId: number) => {
    if (!novaSub.trim()) return;
    setSalvando('nova');
    await subCategoriaService.criarSubCategoria({ nome: novaSub.trim(), ordem: 0, categoriaId: catId, ativo: true });
    setNovaSub('');
    setSalvando(null);
    subCategoriaService.getSubCategorias(catId).then(lista => setSubCategorias(lista));
    onSalvo();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-3">
        <input
          value={nova}
          onChange={e => setNova(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') criarNova(); }}
          placeholder="Nova categoria..."
          className="flex-1 border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm"
        />
        <select
          value={novoDepartamentoId ?? ''}
          onChange={e => setNovoDepartamentoId(e.target.value ? parseInt(e.target.value) : null)}
          className="border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm"
        >
          <option value="">Sem departamento</option>
          {departamentos.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
        <button onClick={criarNova} disabled={!nova.trim() || salvando === 'nova'} className="px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed">
          {salvando === 'nova' ? '...' : 'Adicionar'}
        </button>
      </div>
      {categorias.map(c => (
        <div key={c.id} className="rounded-xl border border-gray-100 bg-white">
          <div className={`p-3 flex items-center gap-2 ${expandida === c.id ? 'border-b border-gray-50' : ''}`}>
            {editando[c.id] !== undefined ? (
              <>
                <input
                  value={editando[c.id]}
                  onChange={e => setEditando({ ...editando, [c.id]: e.target.value })}
                  onKeyDown={e => { if (e.key === 'Enter') salvarExistente(c); if (e.key === 'Escape') setEditando(prev => { const next = { ...prev }; delete next[c.id]; return next; }); }}
                  className="flex-1 border border-gray-300 rounded-lg p-2 outline-none focus:border-primary text-sm"
                  autoFocus
                />
                <button onClick={() => salvarExistente(c)} disabled={salvando === c.id} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                  {salvando === c.id ? <span className="text-xs">...</span> : <span className="text-sm font-medium">Salvar</span>}
                </button>
                <button onClick={() => setEditando(prev => { const next = { ...prev }; delete next[c.id]; return next; })} className="p-2 text-gray-400 hover:bg-gray-100 rounded-lg transition-colors">
                  <X size={16} />
                </button>
              </>
            ) : (
              <>
                <button onClick={() => setExpandida(expandida === c.id ? null : c.id)} className="p-1 text-gray-400 hover:text-gray-600 transition-colors">
                  {expandida === c.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                <span className={`flex-1 font-medium ${c.ativo === false ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{c.nome}</span>
                <span className="text-xs text-gray-400">ordem {c.ordem}</span>
                <select
                  value={c.departamentoId ?? ''}
                  onChange={e => alterarDepartamento(c, e.target.value ? parseInt(e.target.value) : null)}
                  className="border border-gray-200 rounded-lg px-2 py-1.5 outline-none focus:border-primary text-xs"
                >
                  <option value="">Sem departamento</option>
                  {departamentos.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
                <button onClick={() => togglarAtivo(c)} title={c.ativo === false ? 'Ativar' : 'Desativar'} className={`p-2 transition-colors ${c.ativo === false ? 'text-gray-300 hover:text-gray-500' : 'text-emerald-600 hover:text-emerald-700'}`}>
                  <Check size={16} />
                </button>
                <button onClick={() => setEditando({ ...editando, [c.id]: c.nome })} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                  <Pencil size={16} />
                </button>
              </>
            )}
          </div>
          {expandida === c.id && (
            <div className="p-3 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Subcategorias</p>
              <div className="flex items-center gap-2">
                <input
                  value={novaSub}
                  onChange={e => setNovaSub(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') adicionarSub(c.id); }}
                  placeholder="Nova subcategoria..."
                  className="flex-1 border border-gray-300 rounded-lg p-2 outline-none focus:border-primary text-sm"
                />
                <button onClick={() => adicionarSub(c.id)} disabled={!novaSub.trim() || salvando === 'nova'} className="px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary transition-colors disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed">
                  {salvando === 'nova' ? '...' : 'Adicionar'}
                </button>
              </div>
              {carregandoSubs ? (
                <p className="text-xs text-gray-400">Carregando...</p>
              ) : subCategorias.length === 0 ? (
                <p className="text-xs text-gray-400">Nenhuma subcategoria nesta categoria.</p>
              ) : (
                subCategorias.map(s => (
                  <div key={s.id} className="flex items-center gap-2 px-2 py-1.5 bg-gray-50 rounded-lg">
                    <span className={`flex-1 text-sm ${s.ativo === false ? 'text-gray-400 line-through' : 'text-gray-700'}`}>{s.nome}</span>
                    <button onClick={async () => { await subCategoriaService.atualizarSubCategoria(s.id, { nome: s.nome, ordem: s.ordem, categoriaId: s.categoriaId, ativo: !s.ativo }); subCategoriaService.getSubCategorias(c.id).then(lista => setSubCategorias(lista)); onSalvo(); }} className="p-1.5 text-gray-300 hover:text-emerald-600 transition-colors">
                      <Check size={14} />
                    </button>
                    <button onClick={async () => { if (confirm(`Excluir "${s.nome}"?`)) { await subCategoriaService.deletarSubCategoria(s.id); subCategoriaService.getSubCategorias(c.id).then(lista => setSubCategorias(lista)); onSalvo(); } }} className="p-1.5 text-red-300 hover:text-red-600 transition-colors">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ))}
      {categorias.length === 0 && <p className="text-sm text-gray-400 text-center py-8">Nenhuma categoria cadastrada.</p>}
    </div>
  );
}

function DepartamentosList({ departamentos, onNovo, onEditar, onSalvo }: {
  departamentos: Departamento[];
  onNovo: () => void;
  onEditar: (d: Departamento) => void;
  onSalvo: () => void;
}) {
  return (
    <div className="space-y-2">
      <button onClick={onNovo} className="flex items-center gap-2 text-sm font-medium text-black hover:underline mb-2">
        <Plus size={16} /> Novo Departamento
      </button>
      {departamentos.map(d => (
        <div key={d.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {departamentoImagemUrl(d) ? (
              <img src={departamentoImagemUrl(d)} alt={d.nome} className="h-10 w-14 rounded-lg object-cover" onError={e => { e.currentTarget.style.display = 'none'; }} />
            ) : (
              <div className="h-10 w-14 rounded-lg bg-gray-100 flex items-center justify-center text-xs font-bold text-gray-400">{d.nome.charAt(0)}</div>
            )}
            <div className="min-w-0">
              <span className={`font-medium ${d.ativo === false ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{d.nome}</span>
              <span className="text-xs text-gray-400 ml-2">ordem {d.ordem}</span>
              {d.descricao && <p className="text-xs text-gray-400 truncate max-w-md">{d.descricao}</p>}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button title={d.ativo === false ? 'Ativar' : 'Desativar'} onClick={async () => { await departamentoService.atualizarDepartamento(d.id, { nome: d.nome, ordem: d.ordem, fotoUrl: d.fotoUrl, descricao: d.descricao, ativo: !(d.ativo === false) }); onSalvo(); }} className={`p-2 transition-colors ${d.ativo === false ? 'text-gray-300 hover:text-gray-500' : 'text-emerald-600 hover:text-emerald-700'}`}>
              <Check size={16} />
            </button>
            <button onClick={() => onEditar(d)} className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
              <Pencil size={16} />
            </button>
            <button onClick={async () => { if (confirm(`Excluir departamento "${d.nome}"?`)) { const ok = await departamentoService.deletarDepartamento(d.id); if (!ok) alerta('Não foi possível excluir o departamento. Exclua ou mova as categorias dele primeiro.'); onSalvo(); } }} className="p-2 text-red-400 hover:text-red-600 transition-colors">
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      ))}
      {departamentos.length === 0 && <p className="text-sm text-gray-400 text-center py-8">Nenhum departamento cadastrado.</p>}
    </div>
  );
}

function DepartamentoForm({ departamento, onClose, onSalvo }: {
  departamento: Partial<Departamento>;
  onClose: () => void;
  onSalvo: () => void;
}) {
  const [form, setForm] = useState({ ...departamento });
  const [erro, setErro] = useState('');
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingFileRef = useRef<File | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    pendingFileRef.current = file;
    setPreviewUrl(URL.createObjectURL(file));
  };

  const salvar = async () => {
    setErro('');
    if (!form.nome?.trim()) return;
    const dto = {
      nome: form.nome.trim(),
      ordem: form.ordem ?? 0,
      fotoUrl: form.fotoUrl ?? null,
      descricao: form.descricao ?? null,
      ativo: form.ativo ?? true,
    };
    let id = form.id;
    if (id) {
      const ok = await departamentoService.atualizarDepartamento(id, dto);
      if (!ok) { setErro('Não foi possível salvar o departamento.'); return; }
    } else {
      const criado = await departamentoService.criarDepartamento(dto);
      if (!criado) { setErro('Não foi possível criar o departamento.'); return; }
      id = criado.id;
    }
    if (id && pendingFileRef.current) {
      setUploading(true);
      await departamentoService.uploadImagem(id, pendingFileRef.current);
      setUploading(false);
    }
    onSalvo();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-serif font-bold text-gray-900">{form.id ? 'Editar' : 'Novo'} Departamento</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700">Nome *</label>
            <input value={form.nome ?? ''} onChange={e => setForm({ ...form, nome: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Ordem (posição na vitrine)</label>
            <input type="number" min={0} value={form.ordem ?? 0} onChange={e => setForm({ ...form, ordem: parseInt(e.target.value) || 0 })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Descrição</label>
            <input value={form.descricao ?? ''} onChange={e => setForm({ ...form, descricao: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" placeholder="Ex: Suplementos e vitaminas para sua rotina" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Foto do Departamento</label>
            <div className="flex flex-col sm:flex-row gap-2 mt-0.5">
              <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png" onChange={handleFile} className="hidden" />
              <div onClick={() => fileRef.current?.click()} className="flex-1 border-2 border-dashed border-gray-300 rounded-lg p-4 text-center cursor-pointer hover:border-primary transition-colors text-sm text-gray-500">
                {uploading ? 'Enviando...' : 'Clique para selecionar JPG ou PNG'}
              </div>
              <input value={form.fotoUrl ?? ''} onChange={e => setForm({ ...form, fotoUrl: e.target.value || null })} className="flex-1 border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm" placeholder="Ou cole uma URL da imagem" />
            </div>
            {(previewUrl || (form.id && form.fotoUrl)) && <img src={previewUrl ?? departamentoImagemUrl({ ...form, id: form.id } as any)} alt="Preview" className="h-16 mt-2 object-contain border rounded-lg" />}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.ativo ?? true} onChange={e => setForm({ ...form, ativo: e.target.checked })} className="rounded" />
            Departamento ativo
          </label>
        </div>
        {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5 mt-3">{erro}</p>}
        <div className="flex gap-3 justify-end mt-6">
          <button onClick={onClose} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
          <button onClick={salvar} disabled={!form.nome?.trim() || uploading} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${form.nome?.trim() && !uploading ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
            {uploading ? 'Salvando...' : form.id ? 'Salvar' : 'Criar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MarcaForm({ marca, onClose, onSalvo }: {
  marca: Partial<Marca>;
  onClose: () => void;
  onSalvo: () => void;
}) {
  const [form, setForm] = useState({ ...marca });
  const [uploading, setUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingFileRef = useRef<File | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    pendingFileRef.current = file;
    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
  };

  const salvando = async () => {
    const dto = { nome: form.nome ?? '', cor: form.cor || null };
    let marcaId = form.id;

    if (marcaId) {
      await marcaService.atualizarMarca(marcaId, dto);
    } else {
      const criada = await marcaService.criarMarca(dto);
      if (criada) marcaId = criada.id;
    }

    if (marcaId && pendingFileRef.current) {
      setUploading(true);
      await marcaService.uploadImagem(marcaId, pendingFileRef.current);
      setUploading(false);
    }

    onSalvo();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 shadow-xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-serif font-bold text-gray-900">{form.id ? 'Editar' : 'Nova'} Marca</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors"><X size={20} /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-sm font-medium text-gray-700">Nome *</label>
            <input value={form.nome ?? ''} onChange={e => setForm({ ...form, nome: e.target.value })} className="w-full border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm mt-0.5" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Cor da Marca</label>
            <div className="flex items-center gap-2 mt-0.5">
              <ColorPicker valor={form.cor || '#000000'} onChange={cor => setForm({ ...form, cor })} titulo="Cor da marca" />
              <input value={form.cor || ''} onChange={e => setForm({ ...form, cor: e.target.value })} className="flex-1 border border-gray-300 rounded-lg p-2.5 outline-none focus:border-primary text-sm" placeholder="#000000" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Logo da Marca</label>
            <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png" onChange={handleFile} className="hidden" />
            <div onClick={() => fileRef.current?.click()} className="w-full border-2 border-dashed border-gray-300 rounded-lg p-4 text-center cursor-pointer hover:border-primary transition-colors text-sm text-gray-500 mt-0.5">
              {uploading ? 'Enviando...' : 'Clique para selecionar JPG ou PNG'}
            </div>
            <p className="text-[11px] text-gray-400 mt-1 italic">A logo deve conter o nome da marca. O nome da marca não será exibido como texto.</p>
            {previewUrl && <img src={previewUrl} alt="Preview" className="h-12 mt-2 object-contain border rounded-lg" />}
            {!previewUrl && marca.id && marca.imagemContentType && <img src={marcaImagemUrl(marca)} alt="Preview" className="h-12 mt-2 object-contain border rounded-lg" />}
          </div>
        </div>
        <div className="flex gap-3 justify-end mt-6">
          <button onClick={onClose} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
          <button onClick={salvando} disabled={!form.nome?.trim() || uploading} className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${form.nome?.trim() && !uploading ? 'bg-primary text-white hover:bg-primary' : 'bg-gray-200 text-gray-400 cursor-not-allowed'}`}>
            {uploading ? 'Salvando...' : form.id ? 'Salvar' : 'Criar'}
          </button>
        </div>
      </div>
    </div>
  );
}

function AjusteEstoque({ produtos, onSalvo, onVoltar }: {
  produtos: Produto[];
  onSalvo: () => void;
  onVoltar: () => void;
}) {
  const [busca, setBusca] = useState('');
  const [adicionados, setAdicionados] = useState<number[]>([]);
  const [selecionados, setSelecionados] = useState<Set<number>>(new Set());
  const [ancoraId, setAncoraId] = useState<number | null>(null);
  const [destaque, setDestaque] = useState(0);
  const [quantidades, setQuantidades] = useState<Record<number, string>>({});
  const [carga, setCarga] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const termo = normalizar(busca.trim());

  const sugestoes = produtos
    .filter(p => !adicionados.includes(p.id))
    .filter(p => !termo || normalizar(p.nome).includes(termo))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .slice(0, 50);

  const produtoPorId = (id: number) => produtos.find(p => p.id === id);

  const adicionarProduto = (p: Produto) => {
    if (adicionados.includes(p.id)) return;
    setAdicionados(prev => [...prev, p.id]);
    setSelecionados(new Set([p.id]));
    setAncoraId(p.id);
    setQuantidades(prev => (prev[p.id] !== undefined ? prev : { ...prev, [p.id]: String(p.estoque) }));
    setBusca('');
    setDestaque(0);
  };

  const removerProduto = (id: number) => {
    setAdicionados(prev => prev.filter(x => x !== id));
    setSelecionados(prev => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setAncoraId(null);
  };

  const limparLista = () => {
    setAdicionados([]);
    setSelecionados(new Set());
    setAncoraId(null);
    setErro('');
  };

  const selecionarUnico = (id: number) => {
    setSelecionados(new Set([id]));
    setAncoraId(id);
  };

  const alternarSelecao = (id: number) => {
    setSelecionados(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAncoraId(id);
  };

  const selecionarIntervalo = (id: number) => {
    if (ancoraId === null) {
      setSelecionados(new Set([id]));
      setAncoraId(id);
      return;
    }
    const idxA = adicionados.indexOf(ancoraId);
    const idxB = adicionados.indexOf(id);
    if (idxA === -1 || idxB === -1) {
      setSelecionados(new Set([id]));
      setAncoraId(id);
      return;
    }
    const [menor, maior] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
    setSelecionados(new Set(adicionados.slice(menor, maior + 1)));
    setAncoraId(id);
  };

  const aoClicarLinha = (e: React.MouseEvent, id: number) => {
    if (e.shiftKey) selecionarIntervalo(id);
    else if (e.ctrlKey || e.metaKey) alternarSelecao(id);
    else selecionarUnico(id);
  };

  const removerSelecionados = () => {
    setAdicionados(prev => prev.filter(id => !selecionados.has(id)));
    setSelecionados(new Set());
    setAncoraId(null);
    setErro('');
  };

  const adicionarDestaque = () => {
    const p = sugestoes[destaque] ?? sugestoes[0];
    if (p) adicionarProduto(p);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setDestaque(prev => Math.min(prev + 1, sugestoes.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDestaque(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      adicionarDestaque();
    }
  };

  const aplicarCarga = () => {
    const valor = parseFloat(carga.replace(',', '.'));
    if (isNaN(valor) || valor < 0) {
      setErro('Informe uma quantidade válida para a carga.');
      return;
    }
    setErro('');
    setQuantidades(prev => {
      const next = { ...prev };
      selecionados.forEach(id => { next[id] = String(valor); });
      return next;
    });
  };

  const salvar = async () => {
    setErro('');
    if (adicionados.length === 0) {
      setErro('Adicione pelo menos um produto à lista para ajustar.');
      return;
    }
    const itens = adicionados.map(id => {
      const valor = parseFloat((quantidades[id] ?? '0').replace(',', '.'));
      return { produtoId: id, quantidade: isNaN(valor) ? 0 : valor };
    });
    if (itens.some(i => i.quantidade < 0)) {
      setErro('Quantidade não pode ser negativa.');
      return;
    }
    setSalvando(true);
    const ok = await produtoService.ajustarEstoque(itens);
    setSalvando(false);
    if (!ok) {
      setErro('Não foi possível salvar o ajuste de estoque.');
      return;
    }
    onSalvo();
    onVoltar();
  };

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif font-bold text-gray-900">Ajuste de Estoque</h2>
        <button onClick={onVoltar} className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
          <ArrowLeft size={16} /> Voltar
        </button>
      </div>

      <div className="relative mb-4">
        <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={busca}
          onChange={e => { setBusca(e.target.value); setDestaque(0); }}
          onKeyDown={handleKeyDown}
          placeholder="Pesquise pelo nome e pressione Enter para adicionar..."
          className="w-full border border-gray-300 rounded-xl pl-10 pr-4 py-3 outline-none focus:border-primary text-sm"
        />
        {termo !== '' && (
          <div className="absolute z-10 mt-1 w-full bg-white border border-gray-200 rounded-xl shadow-lg overflow-hidden">
            {sugestoes.length === 0 ? (
              <p className="px-4 py-3 text-sm text-gray-400">Nenhum produto encontrado.</p>
            ) : (
              sugestoes.map((p, i) => (
                <div
                  key={p.id}
                  onClick={() => setDestaque(i)}
                  onDoubleClick={() => adicionarProduto(p)}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 text-sm cursor-pointer select-none ${i === destaque ? 'bg-amber-50' : 'hover:bg-gray-50'}`}
                >
                  <span className="font-medium text-gray-900 truncate">{p.nome}</span>
                  <span className="text-[11px] text-gray-400 shrink-0">
                    {formatEstoque(p.estoque)}{p.unidadeVenda ? ` ${p.unidadeVenda.toLowerCase()}` : ''} · {p.categoria?.nome ?? ''}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 mb-4 flex items-center gap-2">
        <p className="text-xs text-gray-500 flex-1">
          {adicionados.length === 0
            ? 'Pesquise um produto acima e pressione Enter (ou dê dois cliques) para adicioná-lo à lista.'
            : selecionados.size === 0
              ? 'Selecione um ou mais produtos da lista abaixo (Clique, Ctrl+clique, Shift+clique) para alterações em massa.'
              : `Definir quantidade para os ${selecionados.size} produto${selecionados.size === 1 ? '' : 's'} selecionado${selecionados.size === 1 ? '' : 's'}:`}
        </p>
        {selecionados.size > 0 && (
          <>
            <input
              type="text"
              inputMode="decimal"
              value={carga}
              onChange={e => setCarga(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') aplicarCarga(); }}
              placeholder="Qtd"
              className="w-28 border border-gray-300 rounded-lg p-2 outline-none focus:border-primary text-sm text-right"
            />
            <button onClick={aplicarCarga} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary transition-colors shrink-0">
              Aplicar
            </button>
          </>
        )}
      </div>

      <div className="flex-1 overflow-y-auto border border-gray-100 rounded-xl bg-white">
        {adicionados.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-16">
            <Package size={32} className="text-gray-300 mb-3" />
            <p className="text-sm text-gray-400">A lista está vazia.</p>
            <p className="text-[11px] text-gray-300 mt-1">Adicione os produtos desejados pela busca acima.</p>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-100">
              <p className="text-[11px] font-medium uppercase tracking-wider text-gray-400">
                {adicionados.length} produto{adicionados.length === 1 ? '' : 's'} na lista{selecionados.size > 0 && <span className="text-amber-600"> · {selecionados.size} selecionado{selecionados.size === 1 ? '' : 's'}</span>}
              </p>
              <div className="flex items-center gap-3">
                {selecionados.size > 0 && (
                  <button onClick={removerSelecionados} className="text-[11px] font-medium text-red-500 hover:text-red-700">
                    Remover selecionados ({selecionados.size})
                  </button>
                )}
                <button onClick={limparLista} className="text-[11px] font-medium text-gray-500 hover:text-gray-700">Limpar lista</button>
              </div>
            </div>
            {adicionados.map(id => {
              const p = produtoPorId(id);
              if (!p) return null;
              const selecionado = selecionados.has(id);
              return (
                <div
                  key={id}
                  onClick={e => aoClicarLinha(e, id)}
                  className={`flex items-center gap-3 px-4 py-3 border-b border-gray-50 cursor-pointer select-none transition-colors ${selecionado ? 'bg-amber-50' : 'hover:bg-gray-50'}`}
                >
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-medium truncate ${selecionado ? 'text-gray-900' : 'text-gray-700'}`}>{p.nome}</p>
                    <p className="text-[11px] text-gray-400 truncate">
                      {[p.categoria?.nome, p.marca?.nome, p.embalagem, p.unidadeVenda].filter(Boolean).join(' · ') || '—'} · atual: {formatEstoque(p.estoque)}{p.unidadeVenda ? ` ${p.unidadeVenda.toLowerCase()}` : ''}
                    </p>
                  </div>
                  {selecionado && (
                    <input
                      type="text"
                      inputMode="decimal"
                      value={quantidades[id] ?? '0'}
                      onChange={e => setQuantidades(prev => ({ ...prev, [id]: e.target.value }))}
                      onClick={e => e.stopPropagation()}
                      placeholder="Qtd"
                      className="w-24 border border-amber-300 bg-white rounded-lg p-2 outline-none focus:border-primary text-sm text-right shrink-0"
                    />
                  )}
                  <button onClick={e => { e.stopPropagation(); removerProduto(id); }} className="p-2 text-gray-400 hover:text-red-500 transition-colors shrink-0">
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5 mt-3">{erro}</p>}

      <div className="flex gap-3 justify-end mt-4">
        <button onClick={onVoltar} className="px-5 py-2.5 text-gray-600 hover:bg-gray-100 rounded-xl font-medium transition-colors text-sm">Cancelar</button>
        <button
          onClick={salvar}
          disabled={salvando || adicionados.length === 0}
          className={`px-5 py-2.5 rounded-xl font-medium transition-colors text-sm ${salvando || adicionados.length === 0 ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-primary text-white hover:bg-primary'}`}
        >
          {salvando ? 'Salvando...' : 'Salvar ajuste'}
        </button>
      </div>
    </div>
  );
}
