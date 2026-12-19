import { useState } from 'react';
import {
  ArrowRight, CreditCard, MapPin, Menu, MessageCircle, Minus, Plus,
  Search, ShieldCheck, ShoppingBag, Sparkles, Star, Truck, User, X,
} from 'lucide-react';
import { midiaUrl, produtoImagemUrl } from '../../../utils/imageUrl';
import { precoPromocional } from '../../../services/promocaoService';
import type { Produto } from '../../../services/produtoService';
import { desconto, moeda, useLoja, usePaineisTema, useSecoesHome, type TemaLoja } from '../comum';
import { ProdutoPagina } from './ProdutoPagina';
import { CarrinhoDrawer, Paineis } from './Paineis';
import { CarrinhoPagina } from './CarrinhoPagina';
import { CheckoutPagina } from './CheckoutPagina';

/**
 * Tema Pop - energia de streetwear.
 *
 * Direção visual: tipografia display gigante, contornos grossos, sombras
 * deslocadas, adesivos girados e blocos arredondados coloridos. O preto da
 * "caneta" vem do texto da identidade e o destaque vem da cor secundária da
 * loja - o tema não fixa paleta própria.
 */

function LinkWhatsapp({ className, children }: { className?: string; children: React.ReactNode }) {
  const { config } = useLoja();
  const digitos = (config.telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  return (
    <a href={`https://wa.me/55${digitos}`} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

function Marquee({ texto }: { texto: string }) {
  return (
    <div className="overflow-hidden border-y-2 border-ecom-text bg-ecom-strong py-1.5 text-ecom-strong-foreground">
      <div className="flex w-max gap-8 whitespace-nowrap text-[10px] font-black uppercase tracking-[0.24em]">
        {Array.from({ length: 8 }).map((_, i) => <span key={i}>{texto} <span className="text-ecom-secondary">★</span></span>)}
      </div>
    </div>
  );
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
      <Marquee texto={`${config.nomeEmpresa} · Novidades toda semana`} />

      <div className="mx-auto grid h-[70px] max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 md:px-8">
        <nav className="hidden items-center gap-2 md:flex">
          {[
            { rotulo: 'Loja', acao: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
            { rotulo: 'Catálogo', acao: buscarECatalogo },
            { rotulo: 'Categorias', acao: abrirFiltros },
          ].map((item) => (
            <button key={item.rotulo} onClick={item.acao} className="rounded-full px-3.5 py-2 text-[11px] font-black uppercase tracking-wide text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground">
              {item.rotulo}
            </button>
          ))}
        </nav>

        <button onClick={() => setMenuAberto(true)} className="justify-self-start md:hidden" aria-label="Abrir menu">
          <Menu size={22} strokeWidth={2.5} />
        </button>

        <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="justify-self-center -rotate-2">
          {config.logoUrl ? (
            <img src={midiaUrl(config.logoUrl)} alt={config.nomeEmpresa} className="h-9 w-auto max-w-[170px] object-contain" />
          ) : (
            <span className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-3xl">{config.nomeEmpresa}</span>
          )}
        </button>

        <div className="flex items-center justify-end gap-2 md:gap-3">
          <button onClick={() => setBuscaAberta((v) => !v)} aria-label="Buscar" className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground">
            <Search size={16} strokeWidth={2.5} />
          </button>
          <button onClick={abrirConta} aria-label="Minha conta" className="hidden h-9 w-9 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-bg text-ecom-text transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground sm:flex">
            <User size={16} strokeWidth={2.5} />
          </button>
          <button onClick={abrirCarrinho} className="flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 py-1.5 text-[10px] font-black uppercase text-ecom-secondary-foreground shadow-[2px_2px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
            <ShoppingBag size={15} strokeWidth={2.5} />
            <span>{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
          </button>
        </div>
      </div>

      {buscaAberta && (
        <div className="border-t-2 border-ecom-text bg-ecom-bg px-4 py-4 md:px-8">
          <div className="mx-auto flex max-w-[1400px] items-center gap-3 rounded-full border-2 border-ecom-text bg-white px-5 py-2.5">
            <Search size={16} />
            <input
              autoFocus
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') submeterBusca(); if (e.key === 'Escape') setBuscaAberta(false); }}
              placeholder="Buscar na loja..."
              className="w-full bg-transparent text-sm font-semibold outline-none placeholder:text-ecom-muted"
            />
            <button onClick={() => setBuscaAberta(false)} aria-label="Fechar busca"><X size={16} /></button>
          </div>
          {filtro.trim() && sugestoes.length > 0 && (
            <div className="mx-auto mt-3 flex max-w-[1400px] flex-wrap gap-2">
              {sugestoes.slice(0, 8).map((s, i) => (
                <button key={i} onClick={() => { setFiltro(s.rotulo); submeterBusca(); }} className="rounded-full border-2 border-ecom-text bg-white px-3 py-1 text-[10px] font-bold uppercase">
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
        <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col border-r-2 border-ecom-text bg-ecom-bg">
          <div className="flex items-center justify-between border-b-2 border-ecom-text px-5 py-4">
            <span className="font-heading text-xl font-black uppercase">{config.nomeEmpresa}</span>
            <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu"><X size={22} strokeWidth={2.5} /></button>
          </div>
          <nav className="flex flex-col gap-2 p-5">
            {[
              { rotulo: 'Início', acao: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
              { rotulo: 'Catálogo', acao: buscarECatalogo },
              { rotulo: 'Categorias', acao: abrirFiltros },
              { rotulo: 'Minha conta', acao: abrirConta },
              { rotulo: 'Carrinho', acao: abrirCarrinho },
            ].map((item) => (
              <button key={item.rotulo} onClick={() => { item.acao(); setMenuAberto(false); }} className="rounded-2xl border-2 border-ecom-text bg-white px-4 py-3 text-left text-sm font-black uppercase shadow-[3px_3px_0_0_var(--color-ecom-text)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
                {item.rotulo}
              </button>
            ))}
            <LinkWhatsapp className="rounded-2xl border-2 border-ecom-text bg-ecom-secondary px-4 py-3 text-sm font-black uppercase text-ecom-secondary-foreground shadow-[3px_3px_0_0_var(--color-ecom-text)]">
              WhatsApp
            </LinkWhatsapp>
          </nav>
        </div>
      </div>
    )}
    </>
  );
}

function Hero() {
  const { config, produtosDestaque, buscarECatalogo } = useLoja();
  const { valor } = useSecoesHome();
  if (!valor('hero', 'showSection', true)) return null;

  const titulo = valor('hero', 'title', '') || config.tituloHero || config.nomeEmpresa;
  const subtitulo = valor('hero', 'subtitle', '') || config.subtextoHero || config.slogan;
  const cta = valor('hero', 'ctaLabel', 'Ver produtos');
  const destaque = produtosDestaque[0];

  return (
    <section className="px-4 pb-2 pt-8 md:px-8 md:pt-12">
      <div className="mx-auto max-w-[1400px]">
        <div className="relative text-center">
          <span className="absolute left-2 top-0 hidden -rotate-6 rounded-full border-2 border-ecom-text bg-ecom-bg px-3 py-1 text-[9px] font-black uppercase tracking-wider md:block">
            <Star size={11} className="mr-1 inline" fill="currentColor" /> Novo
          </span>
          <h1 className="mx-auto max-w-5xl font-heading text-[clamp(2.4rem,7vw,6rem)] font-black uppercase leading-[0.92] tracking-tight text-ecom-text">
            {titulo}
          </h1>
          <span className="mx-auto mt-3 block h-2.5 w-44 -rotate-2 rounded-full bg-ecom-secondary" />
        </div>

        <div className="relative mt-10 overflow-hidden rounded-[2rem] border-2 border-ecom-text bg-ecom-secondary text-ecom-secondary-foreground shadow-[7px_7px_0_0_var(--color-ecom-text)]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border-2 border-ecom-text/20" />
          <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full border-2 border-ecom-text/20" />
          <div className="relative grid items-center gap-8 p-6 md:grid-cols-[1.15fr_0.85fr] md:p-10">
            <div>
              <span className="inline-flex -rotate-1 items-center gap-1.5 rounded-full border-2 border-ecom-text bg-ecom-bg px-3 py-1 text-[9px] font-black uppercase tracking-wider text-ecom-text">
                <Sparkles size={11} /> Novidades
              </span>
              <h2 className="mt-4 max-w-xl font-heading text-3xl font-black uppercase leading-[0.98] md:text-5xl">
                {subtitulo || 'O que chegou para você'}
              </h2>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button onClick={buscarECatalogo} className="inline-flex items-center gap-2 rounded-full border-2 border-ecom-text bg-ecom-bg px-6 py-3 text-[11px] font-black uppercase text-ecom-text shadow-[3px_3px_0_0_var(--color-ecom-text)] transition-transform active:translate-x-0.5 active:translate-y-0.5 active:shadow-none">
                  {cta} <ArrowRight size={14} strokeWidth={2.5} />
                </button>
                <LinkWhatsapp className="inline-flex items-center gap-2 rounded-full border-2 border-ecom-secondary-foreground/40 px-5 py-3 text-[11px] font-black uppercase">
                  <MessageCircle size={14} /> WhatsApp
                </LinkWhatsapp>
              </div>
              <div className="mt-7 flex flex-wrap gap-x-6 gap-y-2 text-[10px] font-bold uppercase tracking-wide">
                <span className="inline-flex items-center gap-1.5"><Truck size={13} /> Entrega na região</span>
                <span className="inline-flex items-center gap-1.5"><Star size={13} /> Varejo e atacado</span>
                <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} /> Compra segura</span>
              </div>
            </div>

            {destaque && (
              <div className="relative mx-auto w-full max-w-[300px]">
                <div className="rotate-2 overflow-hidden rounded-[1.6rem] border-2 border-ecom-text bg-ecom-card shadow-[5px_5px_0_0_var(--color-ecom-text)]">
                  <div className="aspect-[4/5] overflow-hidden bg-ecom-surface">
                    {produtoImagemUrl(destaque) ? (
                      <img src={produtoImagemUrl(destaque)} alt={destaque.nome} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] font-bold uppercase text-ecom-muted">Sem foto</div>
                    )}
                  </div>
                  <div className="border-t-2 border-ecom-text p-3 text-ecom-text">
                    <p className="truncate text-xs font-black uppercase">{destaque.nome}</p>
                    <p className="mt-0.5 text-sm font-black">{moeda(destaque.precoVarejo)}</p>
                  </div>
                </div>
                <span className="absolute -left-3 -top-3 -rotate-12 rounded-full border-2 border-ecom-text bg-ecom-bg px-2.5 py-1 text-[9px] font-black uppercase text-ecom-text">
                  Destaque
                </span>
              </div>
            )}
          </div>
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
  const partes = [
    config.nomeEmpresa,
    texto,
    mostrarEnd ? config.endereco : '',
    mostrarTel ? config.telefone : '',
  ].filter(Boolean);
  return <Marquee texto={partes.join(' · ') || config.nomeEmpresa} />;
}

function Categorias() {
  const { departamentos, categorias, aplicarFiltroDepartamento, aplicarFiltroCategoria } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('categories', 'title', 'Categorias');
  const limite = Number(valor('categories', 'maxItems', 12)) || 12;

  const itens: Array<{ id: number; nome: string; tipo: 'departamento' | 'categoria' }> =
    departamentos.filter((d) => d.id !== 0).length > 0
      ? departamentos.filter((d) => d.id !== 0).map((d) => ({ id: d.id, nome: d.nome, tipo: 'departamento' as const }))
      : categorias.map((c) => ({ id: c.categoria.id, nome: c.categoria.nome, tipo: 'categoria' as const }));

  if (itens.length === 0) return null;

  return (
    <section className="px-4 py-10 md:px-8">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-4xl">{titulo}</h2>
          <span className="mb-2 h-1.5 w-16 -rotate-3 rounded-full bg-ecom-secondary md:w-24" />
        </div>
        <div className="mt-6 flex flex-wrap gap-2.5">
          {itens.slice(0, limite).map((item, i) => (
            <button
              key={`${item.tipo}-${item.id}`}
              onClick={() => (item.tipo === 'departamento' ? aplicarFiltroDepartamento(item.id) : aplicarFiltroCategoria(item.id))}
              className={`rounded-full border-2 border-ecom-text px-4 py-2 text-[11px] font-black uppercase tracking-wide text-ecom-text shadow-[2px_2px_0_0_var(--color-ecom-text)] transition-all hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_var(--color-ecom-text)] ${i % 3 === 1 ? 'bg-ecom-secondary text-ecom-secondary-foreground' : 'bg-ecom-card'}`}
            >
              {item.nome}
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
    return <span className="inline-block rounded-full bg-ecom-fill px-3 py-1 text-[9px] font-black uppercase text-ecom-muted">Esgotado</span>;
  }
  if (qtd === 0) {
    return (
      <button onClick={() => setQtdCarrinho(produto.id, 1)} className="w-full rounded-full border-2 border-ecom-strong bg-ecom-bg py-2 text-[10px] font-black uppercase text-ecom-strong transition-transform hover:bg-ecom-strong hover:text-ecom-strong-foreground active:scale-95">
        Eu quero
      </button>
    );
  }
  return (
    <div className="flex items-center justify-between rounded-full border-2 border-ecom-text bg-ecom-bg px-1.5 py-1">
      <button onClick={() => setQtdCarrinho(produto.id, qtd - 1)} className="flex h-6 w-6 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground" aria-label="Diminuir"><Minus size={12} strokeWidth={3} /></button>
      <span className="text-xs font-black">{qtd}</span>
      <button onClick={() => setQtdCarrinho(produto.id, qtd + 1)} className="flex h-6 w-6 items-center justify-center rounded-full bg-ecom-secondary text-ecom-secondary-foreground" aria-label="Aumentar"><Plus size={12} strokeWidth={3} /></button>
    </div>
  );
}

function ProdutoCard({ produto }: { produto: Produto }) {
  const { abrirDetalhe, promoPorProduto } = useLoja();
  const promo = promoPorProduto[produto.id];
  const preco = precoPromocional(produto.precoVarejo, promo, promo?.produtos?.find((x) => x.produtoId === produto.id)?.precoPromocional) ?? produto.precoVarejo;
  const pct = desconto(produto.precoVarejo, preco);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border-2 border-ecom-text bg-ecom-card text-ecom-text shadow-[4px_4px_0_0_var(--color-ecom-text)] transition-all hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_var(--color-ecom-text)]">
      <button onClick={() => abrirDetalhe(produto)} className="relative block aspect-[3/4] overflow-hidden border-b-2 border-ecom-text bg-ecom-surface">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black uppercase tracking-widest text-ecom-muted">Sem foto</span>
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
          {pct > 0 && <span className="-rotate-3 rounded-full border-2 border-ecom-text bg-ecom-secondary px-2.5 py-0.5 text-[9px] font-black uppercase text-ecom-secondary-foreground">-{pct}%</span>}
          {produto.estoque <= 0 && <span className="rounded-full border border-ecom-text bg-ecom-card px-2 py-0.5 text-[8px] font-black uppercase">Esgotado</span>}
        </div>
      </button>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        {produto.marca?.nome && <p className="truncate text-[9px] font-black uppercase tracking-[0.18em] text-ecom-muted">{produto.marca.nome}</p>}
        <button onClick={() => abrirDetalhe(produto)} className="text-left">
          <h3 className="line-clamp-2 font-heading text-sm font-black uppercase leading-tight">{produto.nome}</h3>
        </button>
        <div className="mt-auto flex items-baseline gap-2">
          {pct > 0 && <span className="text-[11px] text-ecom-muted line-through">{moeda(produto.precoVarejo)}</span>}
          <span className="text-lg font-black">{moeda(preco)}</span>
        </div>
        <Stepper produto={produto} />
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
    <section className="px-4 py-10 md:px-8">
      <div className="mx-auto max-w-[1400px]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="relative">
            <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-4xl">{titulo}</h2>
            <span className="absolute -bottom-1.5 left-0 h-1.5 w-24 -rotate-1 rounded-full bg-ecom-secondary" />
          </div>
          <button onClick={buscarECatalogo} className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide text-ecom-text hover:opacity-60">
            Ver tudo <ArrowRight size={13} strokeWidth={2.5} />
          </button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
          {destaquesExibidos.slice(0, 4).map((p) => <ProdutoCard key={p.id} produto={p} />)}
        </div>
      </div>
    </section>
  );
}

function Promocoes() {
  const { produtosPromo, buscarECatalogo } = useLoja();
  const { valor } = useSecoesHome();
  if (produtosPromo.length === 0) return null;
  const titulo = valor('promo_banner', 'title', 'Ofertas');

  return (
    <section className="px-4 py-6 md:px-8">
      <div className="mx-auto max-w-[1400px] rounded-[2rem] border-2 border-ecom-text bg-ecom-bg p-5 shadow-[6px_6px_0_0_var(--color-ecom-text)] md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 -rotate-6 items-center justify-center rounded-full border-2 border-ecom-text bg-ecom-secondary text-ecom-secondary-foreground"><Sparkles size={17} /></span>
            <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-3xl">{titulo}</h2>
          </div>
          <button onClick={buscarECatalogo} className="rounded-full border-2 border-ecom-text bg-ecom-card px-4 py-1.5 text-[10px] font-black uppercase text-ecom-text">
            Ver todas
          </button>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {produtosPromo.slice(0, 4).map((p) => <ProdutoCard key={p.id} produto={p} />)}
        </div>
      </div>
    </section>
  );
}

function Beneficios() {
  const { valor } = useSecoesHome();
  const titulo = valor('benefits', 'title', '');
  const itens = [
    { Icone: Truck, titulo: 'Entrega na região' },
    { Icone: CreditCard, titulo: 'Pagamento fácil' },
    { Icone: ShieldCheck, titulo: 'Compra segura' },
    { Icone: MessageCircle, titulo: 'Atendimento direto' },
  ];
  return (
    <section className="px-4 py-8 md:px-8">
      <div className="mx-auto max-w-[1400px]">
        {titulo && <h2 className="mb-5 text-center font-heading text-xl font-black uppercase text-ecom-text">{titulo}</h2>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {itens.map(({ Icone, titulo: t }) => (
            <div key={t} className="flex items-center gap-3 rounded-2xl border-2 border-ecom-text bg-ecom-card px-4 py-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ecom-secondary text-ecom-secondary-foreground"><Icone size={16} strokeWidth={2.5} /></span>
              <span className="text-[10px] font-black uppercase leading-tight text-ecom-text">{t}</span>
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

  const chip = (ativo: boolean) =>
    `rounded-full border-2 border-ecom-text px-3.5 py-1.5 text-[9px] font-black uppercase tracking-wide transition-all ${
      ativo ? 'bg-ecom-strong text-ecom-strong-foreground' : 'bg-ecom-card text-ecom-text hover:-translate-y-0.5'
    }`;

  return (
    <section id="catalogo" className="mx-auto w-full max-w-[1400px] px-4 py-10 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="relative">
          <h2 className="font-heading text-2xl font-black uppercase tracking-tight text-ecom-text md:text-4xl">{titulo}</h2>
          <span className="absolute -bottom-1.5 left-0 h-1.5 w-20 -rotate-2 rounded-full bg-ecom-secondary" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className={chip(qtdFiltrosAtivos === 0 && categoriaFiltrada === null && departamentoFiltrado === null && marcaFiltradaId === null)}
          >
            Tudo
          </button>
          {departamentos.filter((d) => d.id !== 0).slice(0, 5).map((d) => (
            <button key={d.id} onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)} className={chip(departamentoFiltrado === d.id)}>{d.nome}</button>
          ))}
          {marcas.slice(0, 3).map((m) => (
            <button key={m.id} onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)} className={chip(marcaFiltradaId === m.id)}>{m.nome}</button>
          ))}
        </div>
      </div>

      {carregando ? (
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-2xl border-2 border-ecom-border bg-ecom-surface" />)}
        </div>
      ) : categoriasFiltradas.length === 0 ? (
        <div className="py-16 text-center">
          <p className="font-heading text-2xl font-black uppercase text-ecom-text">Nada por aqui</p>
          <p className="mt-2 text-sm text-ecom-muted">Tente outra busca ou limpe os filtros.</p>
        </div>
      ) : (
        <div className="mt-10 space-y-14">
          {categoriasFiltradas.map(({ categoria, grupos }) => {
            const produtos = grupos.flatMap((g) => g.produtos);
            return (
              <div key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-28">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex h-8 items-center rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 text-[10px] font-black uppercase text-ecom-secondary-foreground">{produtos.length}</span>
                  <div>
                    {nomeDepartamento(categoria.departamentoId) && (
                      <p className="text-[8px] font-black uppercase tracking-[0.24em] text-ecom-muted">{nomeDepartamento(categoria.departamentoId)}</p>
                    )}
                    <h3 className="font-heading text-xl font-black uppercase leading-none text-ecom-text md:text-3xl">{categoria.nome}</h3>
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                  {produtos.map((p) => <ProdutoCard key={p.id} produto={p} />)}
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
    <footer className="mt-8 border-t-2 border-ecom-text bg-ecom-bg">
      <Marquee texto={`${config.nomeEmpresa} · ${config.slogan || 'Sempre com você'}`} />
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-10 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <span className="font-heading text-3xl font-black uppercase tracking-tight text-ecom-text">{config.nomeEmpresa}</span>
          <p className="mt-3 max-w-sm text-sm font-medium text-ecom-muted">{config.slogan || config.subtextoHero}</p>
          {config.endereco && <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-ecom-muted"><MapPin size={13} /> {config.endereco}</p>}
        </div>
        <div>
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-ecom-text">Categorias</h3>
          <ul className="mt-3 space-y-2 text-sm font-semibold text-ecom-muted">
            {departamentos.filter((d) => d.id !== 0).slice(0, 5).map((d) => (
              <li key={d.id}><button onClick={() => aplicarFiltroDepartamento(d.id)} className="hover:text-ecom-text">{d.nome}</button></li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-ecom-text">Ajuda</h3>
          <ul className="mt-3 space-y-2 text-sm font-semibold text-ecom-muted">
            <li><button onClick={abrirConta} className="hover:text-ecom-text">Minha conta</button></li>
            <li><button onClick={abrirCarrinho} className="hover:text-ecom-text">Meu carrinho</button></li>
            <li>{config.telefone}</li>
          </ul>
        </div>
      </div>
      <div className="border-t-2 border-ecom-text px-4 py-4 text-center text-[9px] font-black uppercase tracking-[0.2em] text-ecom-muted">
        © {new Date().getFullYear()} {config.nomeEmpresa} · Feito com Focus
      </div>
    </footer>
  );
}

function BarraCarrinho() {
  const { totalItensCarrinho, valorTotalCarrinho, abrirCarrinho, vista } = useLoja();
  // Na sacola a própria página já mostra o resumo; a barra fixa só atrapalharia.
  if (totalItensCarrinho === 0 || vista === 'carrinho') return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 p-3">
      <button onClick={abrirCarrinho} className="mx-auto flex w-full max-w-[1400px] items-center justify-between rounded-full border-2 border-ecom-text bg-ecom-secondary px-5 py-3 text-ecom-secondary-foreground shadow-[4px_4px_0_0_var(--color-ecom-text)]">
        <span className="text-[11px] font-black uppercase tracking-wide">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
        <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wide">{moeda(valorTotalCarrinho)} <ShoppingBag size={15} /></span>
      </button>
    </div>
  );
}

export const temaPop: TemaLoja = {
  id: 'pop',
  nome: 'Pop',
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
