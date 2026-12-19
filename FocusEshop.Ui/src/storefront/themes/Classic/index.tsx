import { useState } from 'react';
import {
  ArrowRight, CreditCard, MapPin, Menu, MessageCircle, Minus, Phone, Plus,
  Search, ShieldCheck, ShoppingBag, Truck, User, X,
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
 * Tema Classic - boutique atemporal.
 *
 * Direção visual: papel e tinta, tipografia serifada grande, micro-rótulos em
 * caixa alta com muito tracking, hierarquia por espaço em branco e não por
 * cor. Nenhum componente do tema antigo é reaproveitado.
 */

function LinkWhatsapp({ className, children }: { className?: string; children: React.ReactNode }) {
  const { config } = useLoja();
  const digitos = (config.telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  return (
    <a
      href={`https://wa.me/55${digitos}`}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {children}
    </a>
  );
}

function Header() {
  const { config, totalItensCarrinho, abrirCarrinho, buscarECatalogo, filtro, setFiltro, sugestoes } = useLoja();
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);
  const { abrirConta, abrirFiltros } = usePaineisTema();

  const submeterBusca = () => {
    buscarECatalogo();
    setBuscaAberta(false);
  };

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-ecom-border bg-ecom-bg/95 backdrop-blur">
      <div className="bg-ecom-strong px-4 py-2 text-center text-[9px] uppercase tracking-[0.32em] text-ecom-strong-foreground/90">
        {config.slogan || config.endereco || config.nomeEmpresa}
      </div>

      <div className="mx-auto grid h-16 max-w-[1400px] grid-cols-[1fr_auto_1fr] items-center px-5 md:h-[72px] md:px-8">
        <nav className="hidden items-center gap-7 text-[10px] uppercase tracking-[0.24em] text-ecom-text md:flex">
          <button onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="hover:opacity-60">Início</button>
          <button onClick={buscarECatalogo} className="hover:opacity-60">Catálogo</button>
          <button onClick={abrirFiltros} className="hover:opacity-60">Categorias</button>
          <LinkWhatsapp className="hover:opacity-60">Contato</LinkWhatsapp>
        </nav>

        <button onClick={() => setMenuAberto(true)} className="justify-self-start md:hidden" aria-label="Abrir menu">
          <Menu size={20} />
        </button>

        <button onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="justify-self-center">
          {config.logoUrl ? (
            <img src={midiaUrl(config.logoUrl)} alt={config.nomeEmpresa} className="h-8 w-auto max-w-[170px] object-contain md:h-9" />
          ) : (
            <span className="font-heading text-xl uppercase tracking-[0.26em] text-ecom-text md:text-2xl">{config.nomeEmpresa}</span>
          )}
        </button>

        <div className="flex items-center justify-end gap-5 text-ecom-text">
          <button onClick={() => setBuscaAberta((v) => !v)} aria-label="Buscar" className="hover:opacity-60"><Search size={19} strokeWidth={1.5} /></button>
          <button onClick={abrirConta} aria-label="Minha conta" className="hidden hover:opacity-60 sm:block"><User size={19} strokeWidth={1.5} /></button>
          <button onClick={abrirCarrinho} aria-label="Sacola" className="relative hover:opacity-60">
            <ShoppingBag size={19} strokeWidth={1.5} />
            {totalItensCarrinho > 0 && (
              <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ecom-strong px-1 text-[9px] font-bold text-ecom-strong-foreground">
                {totalItensCarrinho}
              </span>
            )}
          </button>
        </div>
      </div>

      {buscaAberta && (
        <div className="border-t border-ecom-border bg-ecom-bg">
          <div className="mx-auto max-w-[1400px] px-5 py-4 md:px-8">
            <div className="flex items-center gap-3 border-b border-ecom-text/30 pb-2">
              <Search size={16} className="text-ecom-muted" />
              <input
                autoFocus
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') submeterBusca(); if (e.key === 'Escape') setBuscaAberta(false); }}
                placeholder="O que você procura?"
                className="w-full bg-transparent text-sm outline-none placeholder:text-ecom-muted"
              />
              <button onClick={() => setBuscaAberta(false)} aria-label="Fechar busca"><X size={16} /></button>
            </div>
            {filtro.trim() && sugestoes.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {sugestoes.slice(0, 8).map((s, i) => (
                  <button key={i} onClick={() => { setFiltro(s.rotulo); submeterBusca(); }} className="border border-ecom-border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] hover:border-ecom-text">
                    {s.rotulo}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

    </header>

    {/* Drawer fora do header: backdrop-filter do header prenderia o fixed à altura dele. */}
    {menuAberto && (
      <div className="fixed inset-0 z-50 md:hidden">
        <div className="absolute inset-0 bg-black/40" onClick={() => setMenuAberto(false)} />
        <div className="absolute inset-y-0 left-0 flex w-[86%] max-w-sm flex-col bg-ecom-bg shadow-2xl">
          <div className="flex items-center justify-between border-b border-ecom-border px-5 py-4">
            <span className="font-heading text-lg uppercase tracking-[0.22em]">{config.nomeEmpresa}</span>
            <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu"><X size={20} /></button>
          </div>
          <nav className="flex flex-col px-5 py-6 text-sm">
            {[
              { rotulo: 'Início', acao: () => window.scrollTo({ top: 0, behavior: 'smooth' }) },
              { rotulo: 'Catálogo', acao: buscarECatalogo },
              { rotulo: 'Categorias', acao: abrirFiltros },
              { rotulo: 'Minha conta', acao: abrirConta },
              { rotulo: 'Sacola', acao: abrirCarrinho },
            ].map((item) => (
              <button
                key={item.rotulo}
                onClick={() => { item.acao(); setMenuAberto(false); }}
                className="border-b border-ecom-border py-4 text-left uppercase tracking-[0.2em]"
              >
                {item.rotulo}
              </button>
            ))}
            <LinkWhatsapp className="border-b border-ecom-border py-4 uppercase tracking-[0.2em]">WhatsApp</LinkWhatsapp>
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
  const cta = valor('hero', 'ctaLabel', 'Ver produtos');
  const banner = bannersCarrossel[0];
  const imagem = banner ? midiaUrl(banner.imagemUrl) : produtosDestaque[0] ? produtoImagemUrl(produtosDestaque[0]) : '';

  return (
    <section className="border-b border-ecom-border bg-ecom-surface">
      <div className="mx-auto grid max-w-[1400px] items-stretch gap-0 lg:grid-cols-[1.02fr_1fr]">
        <div className="flex flex-col justify-center px-6 py-14 md:px-12 md:py-20 lg:px-16 lg:py-24">
          <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">{config.nomeEmpresa} · Coleção</p>
          <h1 className="mt-5 font-heading text-4xl leading-[1.06] text-ecom-text md:text-5xl lg:text-6xl">{titulo}</h1>
          {subtitulo && <p className="mt-6 max-w-md text-sm leading-relaxed text-ecom-muted md:text-base">{subtitulo}</p>}
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <button onClick={buscarECatalogo} className="inline-flex items-center gap-3 bg-ecom-strong px-7 py-3.5 text-[10px] uppercase tracking-[0.26em] text-ecom-strong-foreground transition-opacity hover:opacity-85">
              {cta} <ArrowRight size={14} />
            </button>
            <LinkWhatsapp className="inline-flex items-center gap-2 border border-ecom-text/25 px-7 py-3.5 text-[10px] uppercase tracking-[0.26em] text-ecom-text transition-colors hover:border-ecom-text">
              <MessageCircle size={14} /> Falar com a loja
            </LinkWhatsapp>
          </div>
        </div>

        <div className="relative min-h-[320px] overflow-hidden bg-ecom-fill md:min-h-[440px] lg:min-h-[560px]">
          {imagem ? (
            <img src={imagem} alt={titulo} className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="font-heading text-6xl uppercase tracking-[0.2em] text-ecom-text/10">{config.nomeEmpresa.slice(0, 2)}</span>
            </div>
          )}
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

  return (
    <div className="border-b border-ecom-border bg-ecom-card">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-center gap-x-8 gap-y-1.5 px-5 py-3 text-[9px] uppercase tracking-[0.28em] text-ecom-muted">
        <span className="font-semibold text-ecom-text">{config.nomeEmpresa}</span>
        {texto && <span>{texto}</span>}
        {mostrarEnd && config.endereco && <span className="inline-flex items-center gap-1.5"><MapPin size={11} /> {config.endereco}</span>}
        {mostrarTel && config.telefone && <span className="inline-flex items-center gap-1.5"><Phone size={11} /> {config.telefone}</span>}
      </div>
    </div>
  );
}

function Categorias() {
  const { departamentos, categorias, aplicarFiltroDepartamento, aplicarFiltroCategoria } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('categories', 'title', 'Categorias');
  const subtitulo = valor('categories', 'subtitle', '');
  const limite = Number(valor('categories', 'maxItems', 12)) || 12;

  const itens: Array<{ id: number; nome: string; tipo: 'departamento' | 'categoria' }> =
    departamentos.filter((d) => d.id !== 0).length > 0
      ? departamentos.filter((d) => d.id !== 0).map((d) => ({ id: d.id, nome: d.nome, tipo: 'departamento' as const }))
      : categorias.map((c) => ({ id: c.categoria.id, nome: c.categoria.nome, tipo: 'categoria' as const }));

  if (itens.length === 0) return null;

  return (
    <section className="border-b border-ecom-border">
      <div className="mx-auto max-w-[1400px] px-6 py-14 md:px-8 md:py-16">
        <div className="text-center">
          <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Navegue</p>
          <h2 className="mt-3 font-heading text-3xl text-ecom-text md:text-4xl">{titulo}</h2>
          {subtitulo && <p className="mx-auto mt-3 max-w-lg text-sm text-ecom-muted">{subtitulo}</p>}
        </div>
        <div className="mt-9 grid grid-cols-2 gap-px bg-ecom-border sm:grid-cols-3 lg:grid-cols-6">
          {itens.slice(0, limite).map((item) => (
            <button
              key={`${item.tipo}-${item.id}`}
              onClick={() => (item.tipo === 'departamento' ? aplicarFiltroDepartamento(item.id) : aplicarFiltroCategoria(item.id))}
              className="group flex flex-col items-center justify-center gap-1 bg-ecom-card px-4 py-8 transition-colors hover:bg-ecom-surface"
            >
              <span className="font-heading text-[17px] leading-tight text-ecom-text">{item.nome}</span>
              <span className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted group-hover:text-ecom-text">Ver peças</span>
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
    return <p className="mt-3 text-[9px] uppercase tracking-[0.24em] text-ecom-muted">Esgotado</p>;
  }
  if (qtd === 0) {
    return (
      <button
        onClick={() => setQtdCarrinho(produto.id, 1)}
        className="mt-3 w-full border border-ecom-text/25 py-2.5 text-[9px] uppercase tracking-[0.26em] text-ecom-text transition-colors hover:border-ecom-text hover:bg-ecom-strong hover:text-ecom-strong-foreground"
      >
        Adicionar
      </button>
    );
  }
  return (
    <div className="mt-3 flex items-center justify-between border border-ecom-border">
      <button onClick={() => setQtdCarrinho(produto.id, qtd - 1)} className="px-3 py-2 hover:bg-ecom-surface" aria-label="Diminuir"><Minus size={12} /></button>
      <span className="text-xs font-semibold text-ecom-text">{qtd}</span>
      <button onClick={() => setQtdCarrinho(produto.id, qtd + 1)} className="px-3 py-2 hover:bg-ecom-surface" aria-label="Aumentar"><Plus size={12} /></button>
    </div>
  );
}

function ProdutoCard({ produto }: { produto: Produto }) {
  const { abrirDetalhe, promoPorProduto } = useLoja();
  const promo = promoPorProduto[produto.id];
  const preco = precoPromocional(produto.precoVarejo, promo, promo?.produtos?.find((x) => x.produtoId === produto.id)?.precoPromocional) ?? produto.precoVarejo;
  const pct = desconto(produto.precoVarejo, preco);

  return (
    <article className="group flex flex-col">
      <button onClick={() => abrirDetalhe(produto)} className="relative block aspect-[4/5] w-full overflow-hidden bg-ecom-surface">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[9px] uppercase tracking-[0.3em] text-ecom-muted">Sem foto</span>
        )}
        {pct > 0 && (
          <span className="absolute left-3 top-3 bg-ecom-secondary px-2 py-1 text-[8px] uppercase tracking-[0.24em] text-ecom-secondary-foreground">-{pct}%</span>
        )}
        {produto.estoque <= 0 && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/55 text-[9px] uppercase tracking-[0.34em] text-ecom-text">Esgotado</span>
        )}
      </button>
      <div className="flex flex-1 flex-col pt-4 text-center">
        {produto.marca?.nome && <p className="text-[8px] uppercase tracking-[0.3em] text-ecom-muted">{produto.marca.nome}</p>}
        <button onClick={() => abrirDetalhe(produto)} className="mt-1">
          <h3 className="font-heading text-[15px] leading-snug text-ecom-text">{produto.nome}</h3>
        </button>
        <div className="mt-1.5 flex items-center justify-center gap-2 text-sm">
          {pct > 0 && <span className="text-xs text-ecom-muted line-through">{moeda(produto.precoVarejo)}</span>}
          <span className={pct > 0 ? 'font-semibold text-ecom-strong' : 'text-ecom-text'}>{moeda(preco)}</span>
        </div>
        <div className="mt-auto">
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
    <section className="border-b border-ecom-border">
      <div className="mx-auto max-w-[1400px] px-6 py-14 md:px-8 md:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ecom-border pb-5">
          <div>
            <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Seleção</p>
            <h2 className="mt-2 font-heading text-3xl text-ecom-text md:text-4xl">{titulo}</h2>
          </div>
          <button onClick={buscarECatalogo} className="inline-flex items-center gap-2 text-[9px] uppercase tracking-[0.28em] text-ecom-text hover:opacity-60">
            Ver catálogo <ArrowRight size={13} />
          </button>
        </div>
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4">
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
  const titulo = valor('promo_banner', 'title', 'Promoções');

  return (
    <section className="border-b border-ecom-border bg-ecom-surface">
      <div className="mx-auto grid max-w-[1400px] items-center gap-10 px-6 py-14 md:px-8 lg:grid-cols-[0.75fr_1.25fr] lg:py-16">
        <div>
          <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Por tempo limitado</p>
          <h2 className="mt-3 font-heading text-3xl text-ecom-text md:text-4xl">{titulo}</h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ecom-muted">
            Peças selecionadas com condições especiais enquanto durarem os estoques.
          </p>
          <button onClick={buscarECatalogo} className="mt-7 inline-flex items-center gap-3 border border-ecom-text/30 px-6 py-3 text-[10px] uppercase tracking-[0.26em] transition-colors hover:border-ecom-text hover:bg-ecom-strong hover:text-ecom-strong-foreground">
            Ver ofertas <ArrowRight size={13} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3">
          {produtosPromo.slice(0, 3).map((p) => <ProdutoCard key={p.id} produto={p} />)}
        </div>
      </div>
    </section>
  );
}

function Beneficios() {
  const { valor } = useSecoesHome();
  const titulo = valor('benefits', 'title', '');
  const itens = [
    { Icone: Truck, titulo: 'Entrega na região', texto: 'Frete calculado para o seu endereço.' },
    { Icone: CreditCard, titulo: 'Pagamento facilitado', texto: 'As formas de pagamento da loja, no checkout.' },
    { Icone: ShieldCheck, titulo: 'Compra acompanhada', texto: 'Seu pedido com histórico na sua conta.' },
    { Icone: MessageCircle, titulo: 'Atendimento direto', texto: 'Fale com a loja pelo WhatsApp.' },
  ];

  return (
    <section className="border-b border-ecom-border bg-ecom-card">
      <div className="mx-auto max-w-[1400px] px-6 py-12 md:px-8">
        {titulo && <h2 className="mb-8 text-center font-heading text-2xl text-ecom-text">{titulo}</h2>}
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-4">
          {itens.map(({ Icone, titulo: t, texto }) => (
            <div key={t} className="flex flex-col items-center text-center">
              <Icone size={22} strokeWidth={1.3} className="text-ecom-text" />
              <p className="mt-3 text-[10px] uppercase tracking-[0.22em] text-ecom-text">{t}</p>
              <p className="mt-1.5 max-w-[190px] text-xs leading-relaxed text-ecom-muted">{texto}</p>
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

  const chipBase = 'border px-3.5 py-1.5 text-[9px] uppercase tracking-[0.2em] transition-colors';
  const chipAtivo = 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground';
  const chipInativo = 'border-ecom-border bg-transparent text-ecom-text hover:border-ecom-text';

  return (
    <section id="catalogo" className="mx-auto w-full max-w-[1400px] px-6 py-14 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-5 border-b border-ecom-border pb-6">
        <div>
          <p className="text-[9px] uppercase tracking-[0.38em] text-ecom-muted">Coleção</p>
          <h2 className="mt-2 font-heading text-3xl text-ecom-text md:text-4xl">{titulo}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => { aplicarFiltroCategoria(null); aplicarFiltroDepartamento(null); aplicarFiltroMarca(null); }}
            className={`${chipBase} ${qtdFiltrosAtivos === 0 && categoriaFiltrada === null && departamentoFiltrado === null && marcaFiltradaId === null ? chipAtivo : chipInativo}`}
          >
            Tudo
          </button>
          {departamentos.filter((d) => d.id !== 0).slice(0, 6).map((d) => (
            <button key={d.id} onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)} className={`${chipBase} ${departamentoFiltrado === d.id ? chipAtivo : chipInativo}`}>
              {d.nome}
            </button>
          ))}
          {marcas.slice(0, 4).map((m) => (
            <button key={m.id} onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)} className={`${chipBase} ${marcaFiltradaId === m.id ? chipAtivo : chipInativo}`}>
              {m.nome}
            </button>
          ))}
        </div>
      </div>

      {carregando ? (
        <div className="grid grid-cols-2 gap-4 py-14 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse bg-ecom-surface" />)}
        </div>
      ) : categoriasFiltradas.length === 0 ? (
        <div className="py-20 text-center">
          <p className="font-heading text-2xl text-ecom-text">Nada encontrado</p>
          <p className="mt-2 text-sm text-ecom-muted">Tente outra busca ou remova os filtros.</p>
        </div>
      ) : (
        <div className="mt-12 space-y-16">
          {categoriasFiltradas.map(({ categoria, grupos }) => {
            const produtos = grupos.flatMap((g) => g.produtos);
            return (
              <div key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-28">
                <div className="flex items-end justify-between border-b border-ecom-border pb-4">
                  <div>
                    {nomeDepartamento(categoria.departamentoId) && (
                      <p className="text-[8px] uppercase tracking-[0.34em] text-ecom-muted">{nomeDepartamento(categoria.departamentoId)}</p>
                    )}
                    <h3 className="mt-1 font-heading text-2xl text-ecom-text md:text-3xl">{categoria.nome}</h3>
                  </div>
                  <span className="text-[9px] uppercase tracking-[0.24em] text-ecom-muted">{produtos.length} {produtos.length === 1 ? 'peça' : 'peças'}</span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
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
  const { config, departamentos, abrirCarrinho, abrirConta, aplicarFiltroDepartamento } = useLoja();

  return (
    <footer className="border-t border-ecom-border bg-ecom-card">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-6 py-14 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <span className="font-heading text-2xl uppercase tracking-[0.24em] text-ecom-text">{config.nomeEmpresa}</span>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ecom-muted">{config.slogan || config.subtextoHero}</p>
          {config.endereco && <p className="mt-4 flex items-center gap-2 text-xs text-ecom-muted"><MapPin size={13} /> {config.endereco}</p>}
        </div>
        <div>
          <h3 className="text-[9px] uppercase tracking-[0.3em] text-ecom-muted">Departamentos</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ecom-text">
            {departamentos.filter((d) => d.id !== 0).slice(0, 6).map((d) => (
              <li key={d.id}><button onClick={() => aplicarFiltroDepartamento(d.id)} className="hover:opacity-60">{d.nome}</button></li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-[9px] uppercase tracking-[0.3em] text-ecom-muted">Atendimento</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-ecom-text">
            <li><button onClick={abrirConta} className="hover:opacity-60">Minha conta</button></li>
            <li><button onClick={abrirCarrinho} className="hover:opacity-60">Minha sacola</button></li>
            <li className="text-ecom-muted">{config.telefone}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ecom-border">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-2 px-6 py-5 text-[9px] uppercase tracking-[0.22em] text-ecom-muted sm:flex-row md:px-8">
          <span>© {new Date().getFullYear()} {config.nomeEmpresa}</span>
          <span>Desenvolvido por Focus</span>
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
    <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3">
      <button onClick={abrirCarrinho} className="mx-auto flex w-full max-w-[1400px] items-center justify-between gap-4 bg-ecom-strong px-5 py-3.5 text-ecom-strong-foreground shadow-[0_12px_40px_rgba(0,0,0,0.25)]">
        <span className="text-[10px] uppercase tracking-[0.24em]">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
        <span className="flex items-center gap-3 text-[10px] uppercase tracking-[0.24em]">
          {moeda(valorTotalCarrinho)} · Ver sacola <ShoppingBag size={14} />
        </span>
      </button>
    </div>
  );
}

export const temaClassic: TemaLoja = {
  id: 'claro',
  nome: 'Classic',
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
