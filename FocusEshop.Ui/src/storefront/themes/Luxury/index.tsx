import { useState } from 'react';
import {
  ArrowRight, MapPin, Menu, Minus, Plus, Search, ShoppingBag, User, X,
} from 'lucide-react';
import { imageUrl, midiaUrl, produtoImagemUrl } from '../../../utils/imageUrl';
import { precoPromocional } from '../../../services/promocaoService';
import type { Produto } from '../../../services/produtoService';
import { desconto, moeda, useLoja, usePaineisTema, useSecoesHome, type TemaLoja } from '../comum';
import { ProdutoPagina } from './ProdutoPagina';
import { CarrinhoDrawer, Paineis } from './Paineis';
import { CarrinhoPagina } from './CarrinhoPagina';
import { CheckoutPagina } from './CheckoutPagina';

/**
 * Tema Luxury - editorial monocromático.
 *
 * Direção visual: preto e branco, fios finos, micro-rótulos em caixa alta com
 * tracking largo, imagens grandes e informação revelada aos poucos. A
 * hierarquia vem do contraste tipográfico e do vazio, não de cor.
 */

function Rotulo({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <span className={`text-[8px] uppercase tracking-[0.32em] text-ecom-muted ${className}`}>{children}</span>;
}

function Header() {
  const { config, totalItensCarrinho, abrirCarrinho, buscarECatalogo, filtro, setFiltro, sugestoes } = useLoja();
  const { abrirConta, abrirFiltros } = usePaineisTema();
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);

  const submeterBusca = () => {
    buscarECatalogo();
    setBuscaAberta(false);
  };

  return (
    <>
    <header className="sticky top-0 z-40 bg-ecom-bg/95 backdrop-blur">
      <div className="flex h-8 items-center justify-center bg-ecom-strong px-4">
        <span className="truncate text-[8px] uppercase tracking-[0.34em] text-ecom-strong-foreground">
          {config.slogan || config.endereco || config.nomeEmpresa}
        </span>
      </div>

      <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center border-b border-ecom-text/15 px-5 md:h-[70px] md:px-10">
        <nav className="hidden items-center gap-7 md:flex">
          {[
            { rotulo: 'Coleções', acao: abrirFiltros },
            { rotulo: 'Atelier', acao: buscarECatalogo },
            { rotulo: 'Jornal', acao: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
          ].map((item) => (
            <button key={item.rotulo} onClick={item.acao} className="text-[8px] uppercase tracking-[0.3em] text-ecom-text hover:opacity-50">
              {item.rotulo}
            </button>
          ))}
        </nav>
        <button onClick={() => setMenuAberto(true)} className="justify-self-start md:hidden" aria-label="Abrir menu"><Menu size={18} strokeWidth={1.5} /></button>

        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="justify-self-center">
          {config.logoUrl ? (
            <img src={midiaUrl(config.logoUrl)} alt={config.nomeEmpresa} className="h-7 w-auto max-w-[160px] object-contain" />
          ) : (
            <span className="text-sm uppercase tracking-[0.5em] text-ecom-text md:text-base">{config.nomeEmpresa}</span>
          )}
        </button>

        <div className="flex items-center justify-end gap-5 text-ecom-text">
          <button onClick={() => setBuscaAberta((v) => !v)} aria-label="Buscar" className="hover:opacity-50"><Search size={17} strokeWidth={1.4} /></button>
          <button onClick={abrirConta} aria-label="Conta" className="hidden hover:opacity-50 sm:block"><User size={17} strokeWidth={1.4} /></button>
          <button onClick={abrirCarrinho} className="flex items-center gap-1.5 hover:opacity-50">
            <ShoppingBag size={17} strokeWidth={1.4} />
            <span className="text-[9px] tracking-[0.2em]">[{totalItensCarrinho}]</span>
          </button>
        </div>
      </div>

      {buscaAberta && (
        <div className="border-b border-ecom-text/15 bg-ecom-bg px-5 py-4 md:px-10">
          <div className="mx-auto flex max-w-[1400px] items-center gap-3 border-b border-ecom-text pb-2">
            <Search size={14} className="text-ecom-muted" />
            <input
              autoFocus
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submeterBusca(); if (e.key === 'Escape') setBuscaAberta(false); }}
              placeholder="Pesquisar"
              className="w-full bg-transparent text-xs uppercase tracking-[0.2em] outline-none placeholder:text-ecom-muted"
            />
            <button onClick={() => setBuscaAberta(false)} aria-label="Fechar busca"><X size={14} /></button>
          </div>
          {filtro.trim() && sugestoes.length > 0 && (
            <div className="mx-auto mt-3 flex max-w-[1400px] flex-wrap gap-3">
              {sugestoes.slice(0, 8).map((s, i) => (
                <button key={i} onClick={() => { setFiltro(s.rotulo); submeterBusca(); }} className="border-b border-ecom-text/30 pb-0.5 text-[9px] uppercase tracking-[0.22em] hover:border-ecom-text">
                  {s.rotulo}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

    </header>

    {/* Drawer fora do header: backdrop-filter do header prenderia o fixed à altura dele. */}
    {menuAberto && (
      <div className="fixed inset-0 z-50 md:hidden">
        <div className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
        <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-ecom-bg">
          <div className="flex items-center justify-between border-b border-ecom-text/15 px-5 py-4">
            <span className="text-xs uppercase tracking-[0.4em]">{config.nomeEmpresa}</span>
            <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu"><X size={18} /></button>
          </div>
          <nav className="flex flex-col p-5">
            {[
              { rotulo: 'Coleções', acao: abrirFiltros },
              { rotulo: 'Atelier', acao: buscarECatalogo },
              { rotulo: 'Conta', acao: abrirConta },
              { rotulo: 'Sacola', acao: abrirCarrinho },
            ].map((item) => (
              <button key={item.rotulo} onClick={() => { item.acao(); setMenuAberto(false); }} className="border-b border-ecom-text/10 py-4 text-left text-[10px] uppercase tracking-[0.32em]">
                {item.rotulo}
              </button>
            ))}
          </nav>
        </div>
      </div>
    )}
    </>
  );
}

function Hero() {
  const { config, bannersCarrossel, produtosDestaque, buscarECatalogo } = useLoja();
  const { valor } = useSecoesHome();
  if (!valor('hero', 'showSection', true)) return null;

  const titulo = valor('hero', 'title', '') || config.tituloHero || config.nomeEmpresa;
  const subtitulo = valor('hero', 'subtitle', '') || config.subtextoHero || config.slogan;
  const cta = valor('hero', 'ctaLabel', 'Ver coleção');
  const banner = bannersCarrossel[0];
  const imagem = banner ? midiaUrl(banner.imagemUrl) : produtosDestaque[0] ? produtoImagemUrl(produtosDestaque[0]) : '';

  return (
    <section className="border-b border-ecom-text/15">
      <div className="relative h-[62vh] min-h-[380px] overflow-hidden bg-ecom-surface md:h-[72vh]">
        {imagem ? (
          <img src={imagem} alt={titulo} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-heading text-7xl uppercase tracking-[0.2em] text-ecom-text/10">{config.nomeEmpresa.slice(0, 2)}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1500px] flex-col gap-4 px-6 pb-10 text-white md:flex-row md:items-end md:justify-between md:px-10 md:pb-14">
          <div className="max-w-xl">
            <span className="text-[8px] uppercase tracking-[0.4em] text-white/70">Nova estação</span>
            <h1 className="mt-3 font-heading text-4xl font-normal leading-[1.05] md:text-6xl">{titulo}</h1>
            {subtitulo && <p className="mt-4 max-w-md text-xs leading-relaxed text-white/75 md:text-sm">{subtitulo}</p>}
          </div>
          <button onClick={buscarECatalogo} className="group inline-flex w-max items-center gap-4 border-b border-white/60 pb-1 text-[9px] uppercase tracking-[0.34em] text-white">
            {cta} <ArrowRight size={13} className="transition-transform group-hover:translate-x-1" />
          </button>
        </div>
      </div>
    </section>
  );
}

function Ticker() {
  const { config } = useLoja();
  const { valor } = useSecoesHome();
  const texto = valor('ticker', 'text', '');
  const mostrarTel = valor('ticker', 'showPhone', true);
  const mostrarEnd = valor('ticker', 'showAddress', true);
  const partes = [config.nomeEmpresa, texto, mostrarEnd ? config.endereco : '', mostrarTel ? config.telefone : ''].filter(Boolean);
  return (
    <div className="border-b border-ecom-text/15 bg-ecom-bg">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-center gap-x-10 gap-y-1 px-6 py-3 text-[8px] uppercase tracking-[0.32em] text-ecom-muted">
        {partes.map((parte, i) => <span key={i}>{parte}</span>)}
      </div>
    </div>
  );
}

function Categorias() {
  const { departamentos, categorias, categoriasFiltradas, aplicarFiltroDepartamento, aplicarFiltroCategoria } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('categories', 'title', 'Coleções');
  const limite = Number(valor('categories', 'maxItems', 12)) || 12;

  const itens: Array<{ id: number; nome: string; tipo: 'departamento' | 'categoria'; imagem: string }> =
    departamentos.filter((d) => d.id !== 0).length > 0
      ? departamentos.filter((d) => d.id !== 0).map((d) => {
          const produto = categoriasFiltradas
            .filter((c) => c.categoria.departamentoId === d.id)
            .flatMap((c) => c.grupos.flatMap((g) => g.produtos))
            .find((p) => produtoImagemUrl(p));
          return { id: d.id, nome: d.nome, tipo: 'departamento' as const, imagem: (d.fotoUrl ? imageUrl(d.fotoUrl) : produto ? produtoImagemUrl(produto) : '') ?? '' };
        })
      : categorias.map((c) => {
          const produto = c.grupos.flatMap((g) => g.produtos).find((p) => produtoImagemUrl(p));
          return { id: c.categoria.id, nome: c.categoria.nome, tipo: 'categoria' as const, imagem: produto ? produtoImagemUrl(produto)! : '' };
        });

  if (itens.length === 0) return null;
  const visiveis = itens.slice(0, limite);

  return (
    <section className="border-b border-ecom-text/15">
      <div className="mx-auto max-w-[1500px] px-6 py-16 md:px-10 md:py-20">
        <div className="flex items-baseline justify-between border-b border-ecom-text/15 pb-4">
          <h2 className="text-[10px] uppercase tracking-[0.4em] text-ecom-text">{titulo}</h2>
          <Rotulo>{String(visiveis.length).padStart(2, '0')} coleções</Rotulo>
        </div>
        <div className={`mt-8 grid gap-4 ${visiveis.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {visiveis.map((item, i) => (
            <button
              key={`${item.tipo}-${item.id}`}
              onClick={() => (item.tipo === 'departamento' ? aplicarFiltroDepartamento(item.id) : aplicarFiltroCategoria(item.id))}
              className={`group relative overflow-hidden bg-ecom-surface text-left ${i % 3 === 0 ? 'aspect-[4/3]' : 'aspect-[4/3] sm:aspect-[16/10]'}`}
            >
              {item.imagem ? (
                <img src={item.imagem} alt={item.nome} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[9px] uppercase tracking-[0.3em] text-ecom-muted">Sem imagem</div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5 text-white md:p-6">
                <div>
                  <span className="text-[8px] uppercase tracking-[0.34em] text-white/60">SS26 - {String(i + 1).padStart(2, '0')}</span>
                  <p className="mt-1 font-heading text-xl md:text-2xl">{item.nome}</p>
                </div>
                <span className="hidden items-center gap-2 text-[8px] uppercase tracking-[0.3em] md:flex">
                  Ver <ArrowRight size={12} />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Stepper({ produto }: { produto: Produto }) {
  const { qtdNoCarrinho, setQtdCarrinho } = useLoja();
  const qtd = qtdNoCarrinho(produto.id);

  if (produto.estoque <= 0) {
    return <span className="text-[8px] uppercase tracking-[0.28em] text-ecom-muted">Esgotado</span>;
  }
  if (qtd === 0) {
    return (
      <button onClick={() => setQtdCarrinho(produto.id, 1)} className="text-[8px] uppercase tracking-[0.26em] text-ecom-text underline-offset-4 hover:underline">
        Adicionar
      </button>
    );
  }
  return (
    <div className="flex items-center gap-3 text-[10px] tracking-[0.2em] text-ecom-text">
      <button onClick={() => setQtdCarrinho(produto.id, qtd - 1)} aria-label="Diminuir" className="hover:opacity-50"><Minus size={11} /></button>
      <span>{String(qtd).padStart(2, '0')}</span>
      <button onClick={() => setQtdCarrinho(produto.id, qtd + 1)} aria-label="Aumentar" className="hover:opacity-50"><Plus size={11} /></button>
    </div>
  );
}

function ProdutoCard({ produto, indice }: { produto: Produto; indice?: number }) {
  const { abrirDetalhe, promoPorProduto } = useLoja();
  const promo = promoPorProduto[produto.id];
  const preco = precoPromocional(produto.precoVarejo, promo, promo?.produtos?.find((x) => x.produtoId === produto.id)?.precoPromocional) ?? produto.precoVarejo;
  const pct = desconto(produto.precoVarejo, preco);

  return (
    <article className="group flex flex-col">
      <button onClick={() => abrirDetalhe(produto)} className="relative block aspect-[3/4] w-full overflow-hidden bg-ecom-surface">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[8px] uppercase tracking-[0.3em] text-ecom-muted">Sem foto</span>
        )}
        {pct > 0 && <span className="absolute left-3 top-3 bg-ecom-secondary px-2 py-1 text-[8px] uppercase tracking-[0.2em] text-ecom-secondary-foreground">-{pct}%</span>}
        {produto.estoque <= 0 && <span className="absolute inset-0 flex items-center justify-center bg-white/50 text-[8px] uppercase tracking-[0.34em] text-ecom-text">Esgotado</span>}
      </button>
      <div className="flex flex-1 flex-col pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <button onClick={() => abrirDetalhe(produto)} className="text-left">
            <h3 className="text-[11px] uppercase tracking-[0.14em] text-ecom-text">{produto.nome}</h3>
          </button>
          {typeof indice === 'number' && <Rotulo>{String(indice + 1).padStart(2, '0')}</Rotulo>}
        </div>
        <div className="mt-1 flex items-center gap-2 text-[11px] text-ecom-muted">
          {pct > 0 && <span className="line-through">{moeda(produto.precoVarejo)}</span>}
          <span className="text-ecom-text">{moeda(preco)}</span>
        </div>
        <div className="mt-3">
          <Stepper produto={produto} />
        </div>
      </div>
    </article>
  );
}

function Destaques() {
  const { destaquesExibidos, buscarECatalogo } = useLoja();
  const { valor } = useSecoesHome();
  if (destaquesExibidos.length === 0) return null;
  const titulo = valor('featured_products', 'title', 'Destaques');

  return (
    <section className="border-b border-ecom-text/15">
      <div className="mx-auto max-w-[1500px] px-6 py-16 md:px-10 md:py-20">
        <div className="flex items-baseline justify-between border-b border-ecom-text/15 pb-4">
          <h2 className="text-[10px] uppercase tracking-[0.4em] text-ecom-text">{titulo}</h2>
          <button onClick={buscarECatalogo} className="flex items-center gap-2 text-[8px] uppercase tracking-[0.3em] text-ecom-muted hover:text-ecom-text">
            Índice completo <ArrowRight size={11} />
          </button>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-4">
          {destaquesExibidos.slice(0, 4).map((p, i) => <ProdutoCard key={p.id} produto={p} indice={i} />)}
        </div>
      </div>
    </section>
  );
}

function Promocoes() {
  const { produtosPromo, buscarECatalogo, abrirDetalhe } = useLoja();
  const { valor } = useSecoesHome();
  if (produtosPromo.length === 0) return null;
  const titulo = valor('promo_banner', 'title', 'Seleção especial');

  return (
    <section className="border-b border-ecom-text/15 bg-ecom-strong text-ecom-strong-foreground">
      <div className="mx-auto grid max-w-[1500px] gap-10 px-6 py-14 md:grid-cols-[0.7fr_1.3fr] md:px-10 md:py-16">
        <div>
          <span className="text-[8px] uppercase tracking-[0.4em] text-ecom-strong-foreground/50">Archive sale</span>
          <h2 className="mt-3 font-heading text-3xl font-normal md:text-4xl">{titulo}</h2>
          <p className="mt-4 max-w-xs text-xs leading-relaxed text-ecom-strong-foreground/60">
            Peças selecionadas do acervo, com disponibilidade limitada.
          </p>
          <button onClick={buscarECatalogo} className="mt-7 inline-flex items-center gap-3 border-b border-ecom-strong-foreground/40 pb-1 text-[8px] uppercase tracking-[0.32em] hover:border-ecom-strong-foreground">
            Ver seleção <ArrowRight size={12} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
          {produtosPromo.slice(0, 3).map((p) => (
            <button key={p.id} onClick={() => abrirDetalhe(p)} className="group text-left">
              <div className="aspect-[3/4] overflow-hidden bg-ecom-strong-foreground/10">
                {produtoImagemUrl(p) ? (
                  <img src={produtoImagemUrl(p)} alt={p.nome} loading="lazy" className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100" />
                ) : (
                  <span className="flex h-full items-center justify-center text-[8px] uppercase tracking-[0.3em] text-ecom-strong-foreground/40">Sem foto</span>
                )}
              </div>
              <p className="mt-2 truncate text-[9px] uppercase tracking-[0.18em] text-ecom-strong-foreground/80">{p.nome}</p>
              <p className="text-[10px] text-ecom-strong-foreground/50">{moeda(p.precoVarejo)}</p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

function Beneficios() {
  const { valor } = useSecoesHome();
  const titulo = valor('benefits', 'title', '');
  const itens = ['Entrega na região', 'Pagamento facilitado', 'Compra segura', 'Atendimento direto'];
  return (
    <section className="border-b border-ecom-text/15">
      <div className="mx-auto max-w-[1500px] px-6 py-10 md:px-10">
        {titulo && <h2 className="mb-6 text-[10px] uppercase tracking-[0.4em] text-ecom-text">{titulo}</h2>}
        <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
          {itens.map((item, i) => (
            <div key={item} className="flex items-baseline gap-3">
              <Rotulo>{String(i + 1).padStart(2, '0')}</Rotulo>
              <span className="text-[9px] uppercase tracking-[0.22em] text-ecom-text">{item}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Catalogo() {
  const {
    categoriasFiltradas, carregando, departamentos, marcas, categoriaFiltrada,
    departamentoFiltrado, marcaFiltradaId, aplicarFiltroCategoria, aplicarFiltroDepartamento,
    aplicarFiltroMarca, qtdFiltrosAtivos, nomeDepartamento,
  } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('product_grid', 'title', 'Catálogo');

  const itemFiltro = (rotulo: string, ativo: boolean, acao: () => void) => (
    <button key={`${rotulo}-${ativo}`} onClick={acao} className={`text-[8px] uppercase tracking-[0.28em] transition-colors ${ativo ? 'text-ecom-text underline underline-offset-4' : 'text-ecom-muted hover:text-ecom-text'}`}>
      {rotulo}
    </button>
  );

  return (
    <section id="catalogo" className="mx-auto w-full max-w-[1500px] px-6 py-14 md:px-10 md:py-16">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-ecom-text/15 pb-5">
        <h2 className="font-heading text-2xl font-normal text-ecom-text md:text-3xl">{titulo}</h2>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {itemFiltro('Tudo', qtdFiltrosAtivos === 0 && categoriaFiltrada === null && departamentoFiltrado === null && marcaFiltradaId === null, () => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); })}
          {departamentos.filter((d) => d.id !== 0).slice(0, 5).map((d) => itemFiltro(d.nome, departamentoFiltrado === d.id, () => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)))}
          {marcas.slice(0, 3).map((m) => itemFiltro(m.nome, marcaFiltradaId === m.id, () => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)))}
        </div>
      </div>

      {carregando ? (
        <div className="mt-8 grid grid-cols-2 gap-x-5 gap-y-12 md:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[3/4] animate-pulse bg-ecom-surface" />)}
        </div>
      ) : categoriasFiltradas.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-[10px] uppercase tracking-[0.34em] text-ecom-text">Nenhum resultado</p>
          <p className="mt-2 text-xs text-ecom-muted">Ajuste a busca ou remova os filtros.</p>
        </div>
      ) : (
        <div className="mt-10 space-y-16">
          {categoriasFiltradas.map(({ categoria, grupos }, ci) => {
            const produtos = grupos.flatMap((g) => g.produtos);
            return (
              <div key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-28">
                <div className="flex items-baseline justify-between border-b border-ecom-text/10 pb-3">
                  <div className="flex items-baseline gap-4">
                    <Rotulo>{String(ci + 1).padStart(2, '0')}</Rotulo>
                    <div>
                      {nomeDepartamento(categoria.departamentoId) && (
                        <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{nomeDepartamento(categoria.departamentoId)}</p>
                      )}
                      <h3 className="text-sm uppercase tracking-[0.24em] text-ecom-text">{categoria.nome}</h3>
                    </div>
                  </div>
                  <Rotulo>{produtos.length} peças</Rotulo>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3">
                  {produtos.map((p, i) => <ProdutoCard key={p.id} produto={p} indice={i} />)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Rodape() {
  const { config, departamentos, abrirCarrinho, aplicarFiltroDepartamento } = useLoja();
  const { abrirConta } = usePaineisTema();
  return (
    <footer className="border-t border-ecom-text/15 bg-ecom-bg">
      <div className="mx-auto grid max-w-[1500px] gap-10 px-6 py-14 sm:grid-cols-2 md:px-10 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <span className="text-sm uppercase tracking-[0.5em] text-ecom-text">{config.nomeEmpresa}</span>
          <p className="mt-4 max-w-sm text-xs leading-relaxed text-ecom-muted">{config.slogan || config.subtextoHero}</p>
          {config.endereco && <p className="mt-4 flex items-center gap-2 text-[9px] uppercase tracking-[0.2em] text-ecom-muted"><MapPin size={11} /> {config.endereco}</p>}
        </div>
        <div>
          <Rotulo>Coleções</Rotulo>
          <ul className="mt-4 space-y-2.5 text-[9px] uppercase tracking-[0.2em] text-ecom-text">
            {departamentos.filter((d) => d.id !== 0).slice(0, 5).map((d) => (
              <li key={d.id}><button onClick={() => aplicarFiltroDepartamento(d.id)} className="hover:opacity-50">{d.nome}</button></li>
            ))}
          </ul>
        </div>
        <div>
          <Rotulo>Ajuda</Rotulo>
          <ul className="mt-4 space-y-2.5 text-[9px] uppercase tracking-[0.2em] text-ecom-text">
            <li><button onClick={abrirConta} className="hover:opacity-50">Minha conta</button></li>
            <li><button onClick={abrirCarrinho} className="hover:opacity-50">Sacola</button></li>
            <li className="text-ecom-muted">{config.telefone}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ecom-text/10">
        <div className="mx-auto flex max-w-[1500px] flex-col items-center justify-between gap-2 px-6 py-5 text-[8px] uppercase tracking-[0.3em] text-ecom-muted sm:flex-row md:px-10">
          <span>© {new Date().getFullYear()} {config.nomeEmpresa}</span>
          <span>Focus · Sistema de gestão</span>
        </div>
      </div>
    </footer>
  );
}

function BarraCarrinho() {
  const { totalItensCarrinho, valorTotalCarrinho, abrirCarrinho, vista } = useLoja();
  // Na sacola a própria página já mostra o resumo; a barra fixa só atrapalharia.
  if (totalItensCarrinho === 0 || vista === 'carrinho') return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30">
      <button onClick={abrirCarrinho} className="flex w-full items-center justify-between bg-ecom-strong px-6 py-4 text-ecom-strong-foreground">
        <span className="text-[9px] uppercase tracking-[0.3em]">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'peça' : 'peças'}</span>
        <span className="flex items-center gap-3 text-[9px] uppercase tracking-[0.3em]">{moeda(valorTotalCarrinho)} <ShoppingBag size={14} /></span>
      </button>
    </div>
  );
}

export const temaLuxury: TemaLoja = {
  id: 'luxury',
  nome: 'Luxury',
  Header,
  Hero,
  Ticker,
  Categorias,
  Destaques,
  Promocoes,
  Beneficios,
  Catalogo,
  Rodape,
  BarraCarrinho,
  ProdutoPagina,
  Paineis,
  CarrinhoDrawer,
  CarrinhoPagina,
  CheckoutPagina,
};
