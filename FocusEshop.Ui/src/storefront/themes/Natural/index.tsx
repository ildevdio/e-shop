import { useState } from 'react';
import {
  ArrowLeft, ArrowRight, Clock, CreditCard, Leaf, MapPin, Menu, MessageCircle,
  Phone, Search, ShieldCheck, ShoppingBag, Truck, User, X,
} from 'lucide-react';
import { midiaUrl, produtoImagemUrl } from '../../../utils/imageUrl';
import {
  moeda, useLoja, usePaineisTema, useSecoesHome, type TemaLoja,
} from '../comum';
import { ProdutoPagina } from './ProdutoPagina';
import { CarrinhoPagina } from './CarrinhoPagina';
import { CheckoutPagina } from './CheckoutPagina';
import { CarrinhoDrawer, Paineis } from './Paineis';
import {
  abrirLinkSeguro, botaoNatural, Container, DivisorBotanico, Folha, GradeProdutos,
  LinkWhatsApp, precoEfetivo, ProdutoCard, Rotulo, TituloSecao, urlSegura, useAjustesLoja,
} from './pecas';
import './natural.css';

/**
 * Tema Natural - empório botânico.
 *
 * Direção visual: papel creme, verde-oliva profundo e terracota; fotografia
 * grande em arcos suaves; títulos serifados com corpo sans legível; ramos
 * desenhados à mão como único ornamento. A hierarquia vem do respiro e da
 * fotografia, não de bordas ou sombras pesadas.
 */

function irParaOInicio() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function CampoBusca({ onSubmeter, autoFocus = false }: { onSubmeter?: () => void; autoFocus?: boolean }) {
  const { filtro, setFiltro, sugestoes, buscarECatalogo } = useLoja();
  const [aberto, setAberto] = useState(false);
  const texto = filtro.trim();
  const mostrarSugestoes = aberto && texto.length > 0 && sugestoes.length > 0;

  const submeter = () => {
    buscarECatalogo();
    setAberto(false);
    onSubmeter?.();
  };

  return (
    <div className="relative w-full">
      <div className="flex items-center gap-2 rounded-full border border-ecom-strong/20 bg-white/75 px-4 py-2.5 transition-colors focus-within:border-ecom-strong">
        <Search size={15} className="shrink-0 text-ecom-muted" />
        <input
          autoFocus={autoFocus}
          value={filtro}
          onChange={(e) => { setFiltro(e.target.value); setAberto(true); }}
          onFocus={() => setAberto(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submeter();
            if (e.key === 'Escape') setAberto(false);
          }}
          placeholder="Buscar grãos, chás, suplementos..."
          aria-label="Buscar produtos"
          className="w-full bg-transparent text-sm text-ecom-text outline-none placeholder:text-ecom-muted"
        />
        {filtro && (
          <button onClick={() => setFiltro('')} aria-label="Limpar busca" className="shrink-0 text-ecom-muted hover:text-ecom-text">
            <X size={13} />
          </button>
        )}
      </div>

      {mostrarSugestoes && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-xl border border-ecom-border bg-ecom-card shadow-xl">
          {sugestoes.slice(0, 7).map((s, i) => (
            <button
              key={`${s.rotulo}-${i}`}
              onClick={() => { setFiltro(s.rotulo); submeter(); }}
              className="flex w-full items-center gap-2.5 border-b border-ecom-border/60 px-4 py-2.5 text-left text-sm last:border-0 hover:bg-ecom-surface"
            >
              <Leaf size={12} className="shrink-0 text-ecom-strong" />
              <span className="truncate text-ecom-text">{s.rotulo}</span>
              {s.subRotulo && <span className="ml-auto shrink-0 text-[9px] uppercase tracking-[0.12em] text-ecom-muted">{s.subRotulo}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Header() {
  const { config, totalItensCarrinho, abrirCarrinho, departamentos, aplicarFiltroDepartamento } = useLoja();
  const { abrirConta, abrirFiltros } = usePaineisTema();
  const { valor } = useSecoesHome();
  const [menuAberto, setMenuAberto] = useState(false);
  const [buscaAberta, setBuscaAberta] = useState(false);

  const mostrarLogo = valor('header', 'showLogo', true);
  const mostrarNome = valor('header', 'showStoreName', true);
  const mostrarBusca = valor('header', 'showSearch', true);
  const mostrarConta = valor('header', 'showAccount', true);
  const mostrarCarrinho = valor('header', 'showCart', true);

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-ecom-border bg-ecom-bg/95 backdrop-blur">
      <div className="bg-ecom-strong text-ecom-strong-foreground">
        <Container className="flex min-h-9 items-center justify-between gap-4 py-2 text-[10px] font-semibold uppercase tracking-[0.16em] sm:tracking-[0.22em]">
          <span className="truncate">{config.slogan || 'Produtos naturais selecionados'}</span>
          <span className="hidden items-center gap-4 md:flex">
            {config.telefone && <span className="inline-flex items-center gap-1.5"><Phone size={10} /> {config.telefone}</span>}
            {config.endereco && <span className="inline-flex max-w-[380px] items-center gap-1.5 truncate"><MapPin size={10} /> {config.endereco}</span>}
          </span>
        </Container>
      </div>

      <Container className="flex min-h-16 items-center gap-2 py-3 sm:min-h-20 sm:gap-5">
        <button onClick={() => setMenuAberto(true)} className="shrink-0 rounded-full p-2 text-ecom-text md:hidden" aria-label="Abrir menu">
          <Menu size={22} />
        </button>

        <button onClick={irParaOInicio} className="flex min-w-0 shrink items-center gap-2 sm:gap-2.5 text-left">
          {mostrarLogo && config.logoUrl ? (
            <img src={midiaUrl(config.logoUrl)} alt={config.nomeEmpresa} className="h-8 w-auto max-w-[100px] object-contain sm:h-10 sm:max-w-[170px]" />
          ) : (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ecom-surface text-ecom-strong">
              <Leaf size={20} />
            </span>
          )}
          {mostrarNome && (
            <span className="min-w-0">
              <span className="block truncate font-heading text-base leading-none text-ecom-text sm:text-xl">{config.nomeEmpresa}</span>
              <span className="mt-1 hidden truncate text-[9px] uppercase tracking-[0.28em] text-ecom-muted sm:block">
                {config.slogan || 'Empório natural'}
              </span>
            </span>
          )}
        </button>

        {mostrarBusca && (
          <div className="mx-auto hidden w-full max-w-xl md:block">
            <CampoBusca />
          </div>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2.5 md:ml-0">
          {mostrarBusca && (
            <button onClick={() => setBuscaAberta((v) => !v)} className="rounded-full p-2.5 text-ecom-text hover:bg-ecom-surface md:hidden" aria-label="Buscar">
              <Search size={19} />
            </button>
          )}
          {mostrarConta && (
            <button
              onClick={abrirConta}
              className="hidden items-center gap-1.5 rounded-full px-2.5 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ecom-text transition-colors hover:bg-ecom-surface sm:flex"
            >
              <User size={16} /> <span className="hidden lg:inline">Minha conta</span>
            </button>
          )}
          {mostrarCarrinho && (
            <button
              onClick={abrirCarrinho}
              className="relative inline-flex items-center gap-2 rounded-full bg-ecom-strong px-3.5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ecom-strong-foreground transition-opacity hover:opacity-90"
            >
              <ShoppingBag size={15} />
              <span className="hidden sm:inline">Sacola</span>
              {totalItensCarrinho > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-ecom-bg px-1 text-[9px] font-bold text-ecom-strong">
                  {totalItensCarrinho}
                </span>
              )}
            </button>
          )}
        </div>
      </Container>

      <nav className="hidden border-t border-ecom-border md:block" aria-label="Departamentos">
        <Container className="flex items-center gap-1 overflow-x-auto py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-text natural-trilho">
          <button onClick={abrirFiltros} className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-ecom-surface">
            <Menu size={12} /> Todas as categorias
          </button>
          <span className="mx-1 h-3 w-px shrink-0 bg-ecom-border" />
          {departamentos.filter((d) => d.id !== 0).map((d) => (
            <span key={d.id} className="flex shrink-0 items-center">
              <button onClick={() => aplicarFiltroDepartamento(d.id)} className="rounded-full px-2.5 py-1.5 hover:bg-ecom-surface hover:text-ecom-strong">
                {d.nome}
              </button>
              <Leaf size={9} className="mx-0.5 text-ecom-strong/35" />
            </span>
          ))}
          <LinkWhatsApp className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-ecom-surface hover:text-ecom-strong">
            <MessageCircle size={12} /> Contato
          </LinkWhatsApp>
        </Container>
      </nav>

      {buscaAberta && mostrarBusca && (
        <div className="border-t border-ecom-border bg-ecom-bg px-4 py-3 md:hidden">
          <CampoBusca autoFocus onSubmeter={() => setBuscaAberta(false)} />
        </div>
      )}

    </header>

    {/*
      Drawer fora do header de propósito: o header tem backdrop-blur, e
      backdrop-filter vira bloco contentor de elementos fixed - o menu
      ficaria preso à altura do header em vez da tela inteira.
    */}
    {menuAberto && (
      <div className="fixed inset-0 z-50 md:hidden">
        <div className="absolute inset-0 bg-ecom-strong/40 backdrop-blur-[2px]" onClick={() => setMenuAberto(false)} />
        <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-ecom-bg shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-ecom-border px-5 py-4">
            <div className="flex min-w-0 items-center gap-2">
              <Leaf size={18} className="shrink-0 text-ecom-strong" />
              <span className="truncate font-heading text-lg text-ecom-text">{config.nomeEmpresa}</span>
            </div>
            <button onClick={() => setMenuAberto(false)} aria-label="Fechar menu" className="rounded-full p-1.5 text-ecom-muted hover:bg-ecom-surface hover:text-ecom-text">
              <X size={20} />
            </button>
          </div>

          <div className="border-b border-ecom-border px-5 py-4">
            <CampoBusca autoFocus onSubmeter={() => setMenuAberto(false)} />
          </div>

          <nav className="flex-1 overflow-y-auto px-5 py-5">
            <Rotulo>Departamentos</Rotulo>
            <ul className="mt-2 space-y-0.5">
              {departamentos.filter((d) => d.id !== 0).map((d) => (
                <li key={d.id}>
                  <button
                    onClick={() => { aplicarFiltroDepartamento(d.id); setMenuAberto(false); }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2 py-3 text-left text-sm text-ecom-text hover:bg-ecom-surface"
                  >
                    <Leaf size={13} className="text-ecom-strong/70" /> {d.nome}
                    <ArrowRight size={13} className="ml-auto text-ecom-muted" />
                  </button>
                </li>
              ))}
            </ul>

            <Rotulo className="mt-6">Atalhos</Rotulo>
            <div className="mt-2 grid gap-2">
              <button onClick={() => { abrirFiltros(); setMenuAberto(false); }} className="flex items-center gap-2.5 rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-left text-sm text-ecom-text">
                <Menu size={15} className="text-ecom-strong" /> Categorias e filtros
              </button>
              {mostrarConta && (
                <button onClick={() => { abrirConta(); setMenuAberto(false); }} className="flex items-center gap-2.5 rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-left text-sm text-ecom-text">
                  <User size={15} className="text-ecom-strong" /> Minha conta
                </button>
              )}
              <button onClick={() => { abrirCarrinho(); setMenuAberto(false); }} className="flex items-center gap-2.5 rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-left text-sm text-ecom-text">
                <ShoppingBag size={15} className="text-ecom-strong" /> Minha sacola
                {totalItensCarrinho > 0 && <span className="ml-auto rounded-full bg-ecom-strong px-2 py-0.5 text-[9px] font-bold text-ecom-strong-foreground">{totalItensCarrinho}</span>}
              </button>
              <LinkWhatsApp className="flex items-center gap-2.5 rounded-xl border border-ecom-border bg-ecom-card px-4 py-3 text-sm text-ecom-text">
                <MessageCircle size={15} className="text-ecom-strong" /> Falar no WhatsApp
              </LinkWhatsApp>
            </div>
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
  const { buttonStyle } = useAjustesLoja();
  const [indice, setIndice] = useState(0);

  const titulo = valor('hero', 'title', '') || config.tituloHero || config.nomeEmpresa;
  const subtitulo = valor('hero', 'subtitle', '') || config.subtextoHero || config.slogan;
  const cta = valor('hero', 'ctaLabel', 'Ver produtos');
  const ctaLink = valor('hero', 'ctaLink', '#produtos');
  const modoImagem = valor<'produto' | 'custom'>('hero', 'imageMode', 'produto');
  const imagemCustom = valor('hero', 'imageUrl', '');
  const overlay = valor<'soft' | 'medium' | 'strong'>('hero', 'overlayStrength', 'medium');
  const alinhamento = valor<'left' | 'center'>('hero', 'contentAlign', 'left');
  const altura = valor<'sm' | 'md' | 'lg'>('hero', 'height', 'md');
  if (!valor('hero', 'showSection', true)) return null;

  const banners = bannersCarrossel;
  const banner = banners.length > 0 ? banners[Math.min(indice, banners.length - 1)] : undefined;
  const imagem = modoImagem === 'custom' && imagemCustom
    ? midiaUrl(imagemCustom)
    : banner
      ? midiaUrl(banner.imagemUrl)
      : produtosDestaque[0]
        ? produtoImagemUrl(produtosDestaque[0])
        : '';

  // O véu da foto usa a cor forte configurada, não um verde fixo do tema.
  const overlayClasse = overlay === 'soft'
    ? 'bg-gradient-to-t from-ecom-strong/50 via-ecom-strong/10 to-transparent'
    : overlay === 'strong'
      ? 'bg-gradient-to-t from-ecom-strong/85 via-ecom-strong/40 to-ecom-strong/10'
      : 'bg-gradient-to-t from-ecom-strong/70 via-ecom-strong/25 to-transparent';
  const alturaClasse = altura === 'sm'
    ? 'min-h-[330px] sm:min-h-[380px]'
    : altura === 'lg'
      ? 'min-h-[470px] sm:min-h-[560px] lg:min-h-[620px]'
      : 'min-h-[390px] sm:min-h-[470px] lg:min-h-[520px]';

  return (
    <section className="natural-paper border-b border-ecom-border">
      <Container className="py-5 sm:py-7 lg:py-9">
        <div className={`relative isolate overflow-hidden rounded-[calc(var(--sf-radius,10px)+14px)] bg-ecom-surface ${alturaClasse}`}>
          {imagem ? (
            <img
              src={imagem}
              alt={titulo}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: alinhamento === 'center' ? 'center' : 'right center' }}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-ecom-surface text-ecom-strong/15">
              <Folha size={220} />
            </div>
          )}
          <div className={`absolute inset-0 ${overlayClasse}`} />

          <div className={`relative z-10 flex min-h-[inherit] items-end p-3 sm:p-6 lg:p-10 ${alinhamento === 'center' ? 'justify-center' : 'justify-start'}`}>
            <div
              className={`natural-fade-up max-w-xl rounded-[var(--sf-radius,10px)] bg-ecom-bg/95 p-5 text-ecom-text shadow-sm backdrop-blur-sm sm:p-7 lg:p-8 ${alinhamento === 'center' ? 'text-center' : ''}`}
            >
              <div className={`flex items-center gap-2 text-ecom-strong ${alinhamento === 'center' ? 'justify-center' : ''}`}>
                <Folha size={20} />
                <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-ecom-strong/80">Feito pela natureza</span>
              </div>
              <h1 className="mt-2.5 font-heading text-3xl leading-[1.05] text-ecom-text sm:text-4xl lg:text-[2.9rem]">
                {titulo}
              </h1>
              {subtitulo && <p className="mt-3 max-w-md text-sm leading-relaxed text-ecom-muted sm:text-[15px]">{subtitulo}</p>}

              <div className={`mt-5 flex flex-wrap items-center gap-3 ${alinhamento === 'center' ? 'justify-center' : ''}`}>
                <button onClick={() => abrirLinkSeguro(ctaLink, buscarECatalogo)} className={botaoNatural(buttonStyle)}>
                  {cta} <ArrowRight size={14} />
                </button>
                <LinkWhatsApp className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-strong underline-offset-4 hover:underline">
                  <MessageCircle size={13} /> Falar com a loja
                </LinkWhatsApp>
              </div>

              <div className={`mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-ecom-border pt-3.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-ecom-muted ${alinhamento === 'center' ? 'justify-center' : ''}`}>
                {config.freteAtivo && <span className="inline-flex items-center gap-1.5"><Truck size={12} /> Entrega na região</span>}
                <span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} /> Compra acompanhada</span>
                {config.tipoEmpresa === 'naturais' && <span className="inline-flex items-center gap-1.5"><Leaf size={12} /> Produtos naturais</span>}
              </div>
            </div>
          </div>

          {banners.length > 1 && modoImagem !== 'custom' && (
            <div className="absolute bottom-4 right-4 z-10 flex gap-1.5">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  onClick={() => setIndice(i)}
                  aria-label={`Campanha ${i + 1}`}
                  className={`h-2 rounded-full transition-all ${i === indice ? 'w-6 bg-white' : 'w-2 bg-white/55 hover:bg-white/80'}`}
                />
              ))}
            </div>
          )}
        </div>
      </Container>
    </section>
  );
}

function Ticker() {
  const { config } = useLoja();
  const { valor } = useSecoesHome();
  const texto = valor('ticker', 'text', '');
  const mostrarTel = valor('ticker', 'showPhone', true);
  const mostrarEnd = valor('ticker', 'showAddress', true);

  const itens: Array<{ chave: string; conteudo: React.ReactNode }> = [];
  if (config.telefone && mostrarTel) itens.push({ chave: 'telefone', conteudo: <span className="inline-flex items-center gap-1.5"><Phone size={11} /> {config.telefone}</span> });
  if (config.endereco && mostrarEnd) itens.push({ chave: 'endereco', conteudo: <span className="inline-flex items-center gap-1.5"><MapPin size={11} /> {config.endereco}</span> });

  return (
    <div className="border-b border-ecom-border bg-ecom-surface">
      <Container className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 py-2.5 text-[9px] font-semibold uppercase tracking-[0.2em] text-ecom-muted">
        <span className="inline-flex items-center gap-1.5 font-heading text-[11px] normal-case tracking-normal text-ecom-strong">
          <Leaf size={12} /> {config.nomeEmpresa}
        </span>
        {texto && <span>{texto}</span>}
        {itens.map((item) => (
          <span key={item.chave} className="inline-flex items-center gap-1.5">
            <span className="text-ecom-strong/30">·</span>
            {item.conteudo}
          </span>
        ))}
      </Container>
    </div>
  );
}

const COLUNAS_CATEGORIA: Record<number, string> = {
  4: 'lg:grid-cols-4',
  6: 'lg:grid-cols-6',
  8: 'lg:grid-cols-8',
};

function Categorias() {
  const { departamentos, categorias, aplicarFiltroCategoria, aplicarFiltroDepartamento } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('categories', 'title', 'Navegue por categorias');
  const subtitulo = valor('categories', 'subtitle', '');
  const mostrarImagens = valor('categories', 'showImages', true);
  const formato = valor<'pills' | 'grid'>('categories', 'layout', 'grid');
  const colunas = Number(valor('categories', 'columnsDesktop', 6)) || 6;
  const limite = Number(valor('categories', 'maxItems', 12)) || 12;

  const itens: Array<{ id: number; nome: string; tipo: 'departamento' | 'categoria' }> =
    departamentos.filter((d) => d.id !== 0).length > 0
      ? departamentos.filter((d) => d.id !== 0).map((d) => ({ id: d.id, nome: d.nome, tipo: 'departamento' as const }))
      : categorias.map((c) => ({ id: c.categoria.id, nome: c.categoria.nome, tipo: 'categoria' as const }));

  if (itens.length === 0) return null;

  const imagemDe = (item: { id: number; tipo: 'departamento' | 'categoria' }) => {
    const grupos = item.tipo === 'departamento'
      ? categorias.filter((c) => c.categoria.departamentoId === item.id).flatMap((c) => c.grupos)
      : categorias.find((c) => c.categoria.id === item.id)?.grupos ?? [];
    const produto = grupos.flatMap((g) => g.produtos).find((p) => produtoImagemUrl(p));
    return produto ? produtoImagemUrl(produto) : '';
  };

  const selecionar = (item: { id: number; tipo: 'departamento' | 'categoria' }) => {
    if (item.tipo === 'departamento') aplicarFiltroDepartamento(item.id);
    else aplicarFiltroCategoria(item.id);
  };

  return (
    <section className="natural-secao border-b border-ecom-border">
      <Container>
        <div className="text-center">
          <Rotulo>Explore a despensa</Rotulo>
          <h2 className="mt-2 font-heading text-3xl text-ecom-text sm:text-4xl">{titulo}</h2>
          <DivisorBotanico className="mt-3" />
          {subtitulo && <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-ecom-muted">{subtitulo}</p>}
        </div>

        {formato === 'pills' ? (
          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {itens.slice(0, limite).map((item) => (
              <button
                key={`${item.tipo}-${item.id}`}
                onClick={() => selecionar(item)}
                className="inline-flex items-center gap-2 rounded-full border border-ecom-border bg-ecom-card px-4 py-2.5 text-xs text-ecom-text transition-colors hover:border-ecom-strong hover:text-ecom-strong"
              >
                <Leaf size={12} className="text-ecom-strong/70" /> {item.nome}
              </button>
            ))}
          </div>
        ) : (
          <div className={`mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 ${COLUNAS_CATEGORIA[colunas] ?? COLUNAS_CATEGORIA[6]}`}>
            {itens.slice(0, limite).map((item) => {
              const imagem = mostrarImagens ? imagemDe(item) : '';
              return (
                <button
                  key={`${item.tipo}-${item.id}`}
                  onClick={() => selecionar(item)}
                  className="group flex flex-col overflow-hidden rounded-[var(--sf-radius,10px)] border border-ecom-border bg-ecom-card text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-ecom-strong/40 hover:shadow-[0_14px_28px_rgba(48,71,53,0.1)]"
                >
                  <span className="relative block aspect-[5/4] overflow-hidden bg-ecom-surface">
                    {imagem ? (
                      <img src={imagem} alt={item.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                    ) : (
                      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-ecom-strong/55">
                        <Folha size={34} />
                        <span className="font-heading text-2xl leading-none">{item.nome.charAt(0)}</span>
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/20 to-transparent" />
                  </span>
                  <span className="flex items-center justify-between gap-2 px-3.5 py-3">
                    <span className="font-heading text-[15px] leading-tight text-ecom-text">{item.nome}</span>
                    <ArrowRight size={14} className="shrink-0 text-ecom-muted transition-all group-hover:translate-x-0.5 group-hover:text-ecom-strong" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Container>
    </section>
  );
}

function Destaques() {
  const { destaquesExibidos, buscarECatalogo, carrosselRef, rolarCarrossel } = useLoja();
  const { valor } = useSecoesHome();
  if (destaquesExibidos.length === 0) return null;

  const titulo = valor('featured_products', 'title', 'Selecionados com cuidado');
  const subtitulo = valor('featured_products', 'subtitle', '');
  const layout = valor<'grid' | 'carousel'>('featured_products', 'layout', 'grid');
  const colunas = Number(valor('featured_products', 'columnsDesktop', 4)) || 4;
  const mostrarPreco = valor('featured_products', 'showPrice', true);
  const mostrarPromo = valor('featured_products', 'showPromoBadge', true);

  return (
    <section className="natural-secao">
      <Container>
        <TituloSecao
          eyebrow="Seleção da casa"
          titulo={titulo}
          subtitulo={subtitulo}
          acao={(
            <div className="flex items-center gap-2">
              {layout === 'carousel' && (
                <div className="hidden items-center gap-1 sm:flex">
                  <button onClick={() => rolarCarrossel(-1)} aria-label="Anterior" className="flex h-9 w-9 items-center justify-center rounded-full border border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong">
                    <ArrowLeft size={14} />
                  </button>
                  <button onClick={() => rolarCarrossel(1)} aria-label="Próximo" className="flex h-9 w-9 items-center justify-center rounded-full border border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong">
                    <ArrowRight size={14} />
                  </button>
                </div>
              )}
              <button onClick={buscarECatalogo} className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-ecom-strong hover:opacity-70">
                Ver catálogo <ArrowRight size={13} />
              </button>
            </div>
          )}
        />

        {layout === 'carousel' ? (
          <div ref={carrosselRef} className="natural-trilho mt-7 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:gap-4">
            {destaquesExibidos.map((p) => (
              <div key={p.id} className="w-[70%] shrink-0 snap-start sm:w-[45%] lg:w-[calc(25%-12px)]">
                <ProdutoCard produto={p} mostrarPreco={mostrarPreco} mostrarPromo={mostrarPromo} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-7">
            <GradeProdutos produtos={destaquesExibidos} colunas={colunas} mostrarPreco={mostrarPreco} mostrarPromo={mostrarPromo} />
          </div>
        )}
      </Container>
    </section>
  );
}

function Promocoes() {
  const { produtosPromo, buscarECatalogo, abrirDetalhe, promoPorProduto } = useLoja();
  const { valor } = useSecoesHome();
  const { buttonStyle } = useAjustesLoja();
  const titulo = valor('promo_banner', 'title', 'Ofertas da colheita');
  const subtitulo = valor('promo_banner', 'subtitle', '');
  const botao = valor('promo_banner', 'buttonLabel', 'Aproveitar');
  const link = valor('promo_banner', 'buttonLink', '#produtos');
  const imagem = valor('promo_banner', 'imageUrl', '');
  const cor = valor<'primary' | 'secondary' | 'dark'>('promo_banner', 'colorMode', 'primary');

  if (!titulo && !subtitulo && !imagem && produtosPromo.length === 0) return null;

  const fundo = cor === 'secondary'
    ? 'bg-ecom-secondary text-ecom-secondary-foreground'
    : cor === 'dark'
      ? 'bg-ecom-text text-white'
      : 'bg-ecom-strong text-ecom-strong-foreground';
  const imagemBanner = imagem
    ? midiaUrl(imagem)
    : produtosPromo[0]
      ? produtoImagemUrl(produtosPromo[0])
      : '';

  return (
    <section className="natural-secao">
      <Container>
        {/* A cor escolhida vira a moldura da seção; o conteúdo fica no papel,
            que garante contraste qualquer que seja a cor configurada. */}
        <div className={`relative overflow-hidden rounded-[calc(var(--sf-radius,10px)+14px)] p-1.5 sm:p-2.5 ${fundo}`}>
          <Folha size={150} className="pointer-events-none absolute -right-6 -top-6 opacity-10" />
          <div className="relative overflow-hidden rounded-[calc(var(--sf-radius,10px)+4px)] bg-ecom-bg text-ecom-text">
            <div className="grid items-stretch lg:grid-cols-[1fr_0.85fr]">
              <div className="relative flex flex-col justify-center p-7 sm:p-10 lg:p-12">
                <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-ecom-muted">Seleção especial</span>
                <h2 className="mt-3 max-w-lg font-heading text-3xl leading-tight text-ecom-text sm:text-4xl">{titulo}</h2>
                {subtitulo && <p className="mt-3 max-w-md text-sm leading-relaxed text-ecom-muted">{subtitulo}</p>}
                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button onClick={() => abrirLinkSeguro(link, buscarECatalogo)} className={botaoNatural(buttonStyle)}>
                    {botao} <ArrowRight size={14} />
                  </button>
                  {produtosPromo.length > 0 && (
                    <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ecom-muted">
                      {produtosPromo.length} {produtosPromo.length === 1 ? 'oferta ativa' : 'ofertas ativas'}
                    </span>
                  )}
                </div>
              </div>

              <div className="relative min-h-[230px] overflow-hidden bg-ecom-surface sm:min-h-[300px] lg:min-h-0">
                {imagemBanner ? (
                  <img src={imagemBanner} alt={titulo} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-ecom-strong/25">
                    <Folha size={150} />
                  </div>
                )}
                {produtosPromo.length > 0 && (
                  <div className="absolute inset-x-3 bottom-3 flex gap-2 sm:inset-x-5 sm:bottom-5">
                    {produtosPromo.slice(0, 3).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => abrirDetalhe(p)}
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-ecom-bg/95 p-1.5 pr-3 text-left text-ecom-text shadow-sm transition-transform hover:-translate-y-0.5"
                      >
                        <span className="h-8 w-8 shrink-0 overflow-hidden rounded-full bg-ecom-surface">
                          {produtoImagemUrl(p) && <img src={produtoImagemUrl(p)} alt="" className="h-full w-full object-cover" />}
                        </span>
                        <span className="truncate text-[10px] font-bold">{moeda(precoEfetivo(p, promoPorProduto[p.id]))}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {produtosPromo.length > 0 && (
              <div className="border-t border-ecom-border p-4 sm:p-6">
                <GradeProdutos produtos={produtosPromo.slice(0, 4)} colunas={4} />
              </div>
            )}
          </div>
        </div>
      </Container>
    </section>
  );
}

const ICONES_BENEFICIO: Record<string, typeof Truck> = {
  truck: Truck,
  leaf: Leaf,
  card: CreditCard,
  clock: Clock,
  shield: ShieldCheck,
};

function Beneficios() {
  const { valor } = useSecoesHome();
  const titulo = valor('benefits', 'title', '');
  const itens = valor<Array<{ icon: string; title: string; text: string }>>('benefits', 'items', []);
  if (itens.length === 0) return null;

  return (
    <section className="border-y border-ecom-border bg-ecom-card">
      <Container className="natural-secao">
        {titulo && <TituloSecao titulo={titulo} alinhamento="center" />}
        <div className={`grid grid-cols-2 gap-6 sm:grid-cols-4 ${titulo ? 'mt-8' : ''}`}>
          {itens.map((item, i) => {
            const Icone = ICONES_BENEFICIO[item.icon] ?? Leaf;
            return (
              <div key={`${item.title}-${i}`} className="flex flex-col items-center text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-ecom-strong/20 bg-ecom-surface text-ecom-strong">
                  <Icone size={22} strokeWidth={1.4} />
                </span>
                <p className="mt-3 font-heading text-base leading-tight text-ecom-text">{item.title}</p>
                <p className="mt-1 max-w-[200px] text-xs leading-relaxed text-ecom-muted">{item.text}</p>
              </div>
            );
          })}
        </div>
      </Container>
    </section>
  );
}

function Marcas() {
  const { marcas, aplicarFiltroMarca, marcaFiltradaId } = useLoja();
  const { valor } = useSecoesHome();
  const titulo = valor('brands', 'title', 'Marcas e produtores');
  const mostrarNomes = valor('brands', 'showNames', true);
  if (marcas.length === 0) return null;

  return (
    <section className="natural-secao border-b border-ecom-border">
      <Container>
        <div className="text-center">
          <Rotulo>Parceiros da despensa</Rotulo>
          <h2 className="mt-2 font-heading text-2xl text-ecom-text sm:text-3xl">{titulo}</h2>
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {marcas.map((m) => {
            const ativa = marcaFiltradaId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => aplicarFiltroMarca(ativa ? null : m.id)}
                className={`flex items-center gap-2 rounded-full border px-4 py-2 transition-colors ${ativa ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground' : 'border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong'}`}
              >
                {m.imagemUrl ? (
                  <img src={midiaUrl(m.imagemUrl)} alt="" className="h-6 w-6 rounded-full object-cover" />
                ) : (
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.cor ?? 'var(--color-ecom-strong)' }} />
                )}
                {mostrarNomes && <span className="text-[11px] font-semibold uppercase tracking-[0.1em]">{m.nome}</span>}
              </button>
            );
          })}
        </div>
      </Container>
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
  const titulo = valor('product_grid', 'title', 'Nossa despensa');
  const subtitulo = valor('product_grid', 'subtitle', '');
  const colunas = Number(valor('product_grid', 'columnsDesktop', 4)) || 4;
  const mostrarPreco = valor('product_grid', 'showPrice', true);
  const mostrarPromo = valor('product_grid', 'showPromoBadge', true);

  const limpar = () => {
    aplicarFiltroCategoria(null);
    aplicarFiltroDepartamento(null);
    aplicarFiltroMarca(null);
  };
  const chip = (ativo: boolean) =>
    `rounded-full border px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${ativo ? 'border-ecom-strong bg-ecom-strong text-ecom-strong-foreground' : 'border-ecom-border bg-ecom-card text-ecom-text hover:border-ecom-strong'}`;
  const semFiltro = qtdFiltrosAtivos === 0 && categoriaFiltrada === null && departamentoFiltrado === null && marcaFiltradaId === null;

  return (
    <section id="catalogo" className="natural-secao">
      <Container>
        <div className="flex flex-wrap items-end justify-between gap-5 border-b border-ecom-border pb-5">
          <div>
            <Rotulo>Catálogo da loja</Rotulo>
            <h2 className="mt-2 font-heading text-3xl text-ecom-text sm:text-4xl">{titulo}</h2>
            {subtitulo && <p className="mt-1 text-sm text-ecom-muted">{subtitulo}</p>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button onClick={limpar} className={chip(semFiltro)}>Tudo</button>
            {departamentos.filter((d) => d.id !== 0).slice(0, 6).map((d) => (
              <button
                key={d.id}
                onClick={() => aplicarFiltroDepartamento(departamentoFiltrado === d.id ? null : d.id)}
                className={chip(departamentoFiltrado === d.id)}
              >
                {d.nome}
              </button>
            ))}
            {marcas.slice(0, 4).map((m) => (
              <button
                key={m.id}
                onClick={() => aplicarFiltroMarca(marcaFiltradaId === m.id ? null : m.id)}
                className={chip(marcaFiltradaId === m.id)}
              >
                {m.nome}
              </button>
            ))}
          </div>
        </div>

        {carregando ? (
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i}>
                <div className="aspect-[4/5] animate-pulse rounded-[var(--sf-radius,10px)] bg-ecom-surface" />
                <div className="mt-3 h-3 w-2/3 animate-pulse rounded-full bg-ecom-surface" />
                <div className="mt-2 h-3 w-1/3 animate-pulse rounded-full bg-ecom-surface" />
              </div>
            ))}
          </div>
        ) : categoriasFiltradas.length === 0 ? (
          <div className="mt-12 flex flex-col items-center gap-4 py-16 text-center">
            <Folha size={64} className="text-ecom-strong/30" />
            <p className="font-heading text-2xl text-ecom-text">Nada por aqui ainda</p>
            <p className="max-w-sm text-sm text-ecom-muted">Tente outra busca ou remova os filtros para ver toda a despensa.</p>
            <button onClick={limpar} className={botaoNatural('outline')}>Limpar filtros</button>
          </div>
        ) : (
          <div className="mt-10 space-y-14">
            {categoriasFiltradas.map(({ categoria, grupos }) => {
              const produtos = grupos.flatMap((g) => g.produtos);
              const departamento = nomeDepartamento(categoria.departamentoId);
              return (
                <div key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-40">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      {departamento && <Rotulo>{departamento}</Rotulo>}
                      <h3 className="mt-1 flex items-center gap-2 font-heading text-2xl text-ecom-text sm:text-3xl">
                        <Folha size={22} className="text-ecom-strong" />
                        {categoria.nome}
                      </h3>
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ecom-muted">
                      {produtos.length} {produtos.length === 1 ? 'item' : 'itens'}
                    </span>
                  </div>
                  <div className="mt-5">
                    <GradeProdutos produtos={produtos} colunas={colunas} mostrarPreco={mostrarPreco} mostrarPromo={mostrarPromo} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Container>
    </section>
  );
}

function Rodape() {
  const { config, departamentos, abrirCarrinho, aplicarFiltroDepartamento } = useLoja();
  const { abrirConta } = usePaineisTema();
  const { valor } = useSecoesHome();
  const mostrarEndereco = valor('footer', 'showAddress', true);
  const mostrarTelefone = valor('footer', 'showPhone', true);
  const mostrarWhats = valor('footer', 'showWhatsApp', true);
  const textoExtra = valor('footer', 'customText', '');
  const linksExtras = valor<Array<{ label: string; url: string }>>('footer', 'links', []);

  return (
    <footer className="mt-auto bg-ecom-strong text-ecom-strong-foreground">
      <Container className="grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr] lg:py-16">
        <div>
          <div className="flex items-center gap-3">
            {config.logoUrl ? (
              <img src={midiaUrl(config.logoUrl)} alt={config.nomeEmpresa} className="h-11 w-auto max-w-[170px] rounded-md bg-white/90 object-contain p-1" />
            ) : (
              <Folha size={34} className="text-white/70" />
            )}
            <p className="font-heading text-2xl leading-none">{config.nomeEmpresa}</p>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/70">
            {config.slogan || config.subtextoHero}
          </p>
          <div className="mt-4 space-y-2 text-xs text-white/70">
            {mostrarEndereco && config.endereco && <p className="flex items-start gap-2"><MapPin size={13} className="mt-0.5 shrink-0" /> {config.endereco}</p>}
            {mostrarTelefone && config.telefone && <p className="flex items-center gap-2"><Phone size={13} /> {config.telefone}</p>}
            {mostrarWhats && (
              <LinkWhatsApp className="inline-flex items-center gap-2 text-white/70 hover:text-white">
                <MessageCircle size={13} /> Falar no WhatsApp
              </LinkWhatsApp>
            )}
          </div>
          {textoExtra && <p className="mt-4 max-w-sm text-xs leading-relaxed text-white/75">{textoExtra}</p>}
        </div>

        <div>
          <h3 className="text-[9px] font-semibold uppercase tracking-[0.3em] text-white/70">Navegue</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            {departamentos.filter((d) => d.id !== 0).slice(0, 7).map((d) => (
              <li key={d.id}>
                <button onClick={() => aplicarFiltroDepartamento(d.id)} className="text-left hover:text-white">{d.nome}</button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-[9px] font-semibold uppercase tracking-[0.3em] text-white/70">Atendimento</h3>
          <ul className="mt-4 space-y-2.5 text-sm text-white/80">
            <li><button onClick={abrirConta} className="hover:text-white">Minha conta</button></li>
            <li><button onClick={abrirCarrinho} className="hover:text-white">Minha sacola</button></li>
            {config.telefone && <li className="text-white/75">{config.telefone}</li>}
            <li>
              <LinkWhatsApp className="hover:text-white">WhatsApp da loja</LinkWhatsApp>
            </li>
          </ul>

          {linksExtras.length > 0 && (
            <ul className="mt-4 space-y-2.5 border-t border-white/15 pt-4 text-sm text-white/80">
              {linksExtras.map((link, i) => {
                const href = urlSegura(link.url);
                if (!href) return null;
                return (
                  <li key={`${link.label}-${i}`}>
                    <a
                      href={href}
                      target={href.startsWith('http') ? '_blank' : undefined}
                      rel="noopener noreferrer"
                      className="hover:text-white"
                    >
                      {link.label || href}
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Container>

      <div className="border-t border-white/15">
        <Container className="flex flex-col items-center justify-between gap-2 py-5 text-[9px] uppercase tracking-[0.2em] text-white/70 sm:flex-row">
          <span>© {new Date().getFullYear()} {config.nomeEmpresa}{config.cnpj ? ` · CNPJ ${config.cnpj}` : ''}</span>
          <span className="inline-flex items-center gap-1.5"><Leaf size={11} /> Desenvolvido por Focus</span>
        </Container>
      </div>
    </footer>
  );
}

function BarraCarrinho() {
  const { totalItensCarrinho, valorTotalCarrinho, abrirCarrinho, vista } = useLoja();
  // Na sacola a própria página já mostra o resumo; a barra fixa só atrapalharia.
  if (totalItensCarrinho === 0 || vista === 'carrinho') return null;
  return (
    <>
      <div className="fixed inset-x-0 bottom-0 z-30 px-3 pb-3">
        <button
          onClick={abrirCarrinho}
          className="mx-auto flex w-full max-w-xl items-center justify-between gap-4 rounded-full border border-ecom-strong/20 bg-ecom-card px-5 py-3 text-ecom-text shadow-[0_16px_40px_rgba(48,71,53,0.25)]"
        >
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground"><ShoppingBag size={14} /></span>
            {totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}
          </span>
          <span className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.14em]">
            {moeda(valorTotalCarrinho)}
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-ecom-strong text-ecom-strong-foreground"><ArrowRight size={14} /></span>
          </span>
        </button>
      </div>
      {/* Espaço no fim da página para a barra fixa não cobrir o rodapé. */}
      <div aria-hidden className="h-16" />
    </>
  );
}

export const temaNatural: TemaLoja = {
  id: 'natural',
  nome: 'Natural',
  Header,
  Hero,
  Ticker,
  Categorias,
  Destaques,
  Promocoes,
  Beneficios,
  Marcas,
  Catalogo,
  Rodape,
  BarraCarrinho,
  CarrinhoDrawer,
  CarrinhoPagina,
  CheckoutPagina,
  ProdutoPagina,
  Paineis,
};
