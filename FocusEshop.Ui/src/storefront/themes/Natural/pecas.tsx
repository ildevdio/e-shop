import type { ReactNode } from 'react';
import { CardEcommerce } from '../../components/Vitrine';
import { precoPromocional, type PromocaoAtiva } from '../../../services/promocaoService';
import type { Produto } from '../../../services/produtoService';
import { useLoja } from '../comum';

/**
 * Peças do design system Natural.
 *
 * Tudo aqui é apresentação: contêiner, rótulos, ornamento botânico, botões e
 * a grade de produtos. Nenhuma peça busca dados por conta própria - o catálogo
 * chega pelo contrato `LojaApi` do tema.
 */

/** Largura de conteúdo publicada no editor (`--sf-content-width`). */
export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`mx-auto w-full px-4 sm:px-6 lg:px-8 ${className}`}
      style={{ maxWidth: 'var(--sf-content-width, 1280px)' }}
    >
      {children}
    </div>
  );
}

export function Rotulo({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-[9px] font-semibold uppercase tracking-[0.3em] text-ecom-muted ${className}`}>
      {children}
    </p>
  );
}

/** Ramo desenhado à mão: ornamento do tema, nunca conteúdo. */
export function Folha({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M22 104C44 82 66 58 92 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
      <path d="M50 76C38 76 27 66 27 51C42 51 53 61 50 76Z" fill="currentColor" opacity="0.5" />
      <path d="M64 58C52 58 41 48 41 33C56 33 67 43 64 58Z" fill="currentColor" opacity="0.42" />
      <path d="M78 40C66 40 55 30 55 15C70 15 81 25 78 40Z" fill="currentColor" opacity="0.34" />
      <path d="M44 82C55 84 63 94 61 107C47 105 40 95 44 82Z" fill="currentColor" opacity="0.32" />
      <path d="M58 61C69 63 77 73 75 86C61 84 54 74 58 61Z" fill="currentColor" opacity="0.26" />
    </svg>
  );
}

export function DivisorBotanico({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 text-ecom-strong ${className}`}>
      <span className="h-px w-12 bg-ecom-border sm:w-16" />
      <Folha size={22} className="opacity-80" />
      <span className="h-px w-12 bg-ecom-border sm:w-16" />
    </div>
  );
}

export function TituloSecao({
  eyebrow,
  titulo,
  subtitulo,
  alinhamento = 'left',
  acao,
}: {
  eyebrow?: string;
  titulo: string;
  subtitulo?: string;
  alinhamento?: 'left' | 'center';
  acao?: ReactNode;
}) {
  const centro = alinhamento === 'center';
  return (
    <div className={`flex flex-wrap items-end gap-4 ${centro ? 'flex-col items-center text-center' : 'justify-between'}`}>
      <div className={centro ? 'max-w-2xl' : 'min-w-0'}>
        {eyebrow && <Rotulo>{eyebrow}</Rotulo>}
        <h2 className="mt-2 font-heading text-3xl leading-tight text-ecom-text sm:text-4xl">{titulo}</h2>
        {subtitulo && <p className={`mt-2 text-sm leading-relaxed text-ecom-muted ${centro ? 'mx-auto max-w-xl' : 'max-w-2xl'}`}>{subtitulo}</p>}
      </div>
      {acao}
    </div>
  );
}

const BASE_BOTAO =
  'inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ecom-strong disabled:cursor-not-allowed disabled:opacity-50';

/**
 * Botão do tema. `tom` escolhe o par de contraste: `forte` para fundos claros,
 * `claro` para as faixas escuras.
 */
export function botaoNatural(
  estilo: 'solid' | 'outline' | 'soft' = 'solid',
  tom: 'forte' | 'claro' = 'forte',
): string {
  if (tom === 'claro') {
    if (estilo === 'outline') return `${BASE_BOTAO} border border-white/45 text-white hover:bg-white hover:text-ecom-strong`;
    if (estilo === 'soft') return `${BASE_BOTAO} bg-white/15 text-white hover:bg-white/25`;
    return `${BASE_BOTAO} bg-ecom-bg text-ecom-strong hover:bg-white`;
  }
  if (estilo === 'outline') return `${BASE_BOTAO} border border-ecom-strong/35 text-ecom-strong hover:bg-ecom-strong hover:text-ecom-strong-foreground`;
  if (estilo === 'soft') return `${BASE_BOTAO} bg-ecom-strong/10 text-ecom-strong hover:bg-ecom-strong/20`;
  return `${BASE_BOTAO} bg-ecom-strong text-ecom-strong-foreground hover:opacity-90`;
}

/** Endereço utilizável: http(s) ou caminho interno. Qualquer outro esquema é descartado. */
export function urlSegura(url: string | undefined): string | undefined {
  const alvo = (url ?? '').trim();
  if (!alvo) return undefined;
  if (/^https?:\/\//i.test(alvo) || alvo.startsWith('/')) return alvo;
  return undefined;
}

/**
 * Navegação de um link configurado no editor.
 *
 * Só `http(s)`, caminho interno ou âncora viram navegação; qualquer outro
 * esquema cai na ação padrão da seção. Nada do que foi digitado é executado.
 */
export function abrirLinkSeguro(link: string | undefined, padrao: () => void) {
  const alvo = (link ?? '').trim();
  if (!alvo || alvo.startsWith('#')) {
    padrao();
    return;
  }
  if (/^https?:\/\//i.test(alvo) || alvo.startsWith('/')) {
    window.open(alvo, '_blank', 'noopener,noreferrer');
    return;
  }
  padrao();
}

/** Identidade publicada, com os padrões do tema quando a loja nunca personalizou. */
export function useAjustesLoja() {
  const { storefront } = useLoja();
  const identity = storefront?.identity;
  return {
    buttonStyle: identity?.buttonStyle ?? 'solid',
    cardStyle: identity?.cardStyle ?? 'bordered',
    radius: identity?.radius ?? 'md',
    shadow: identity?.shadow ?? 'soft',
    spacing: identity?.spacing ?? 'comfortable',
    aspect: identity?.productImageRatio ?? '4:5',
  };
}

export function LinkWhatsApp({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { config } = useLoja();
  const digitos = (config.telefone ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  return (
    <a href={`https://wa.me/55${digitos}`} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/** Preço efetivo do produto já considerando a promoção ativa da loja. */
export function precoEfetivo(produto: Produto, promo?: PromocaoAtiva): number {
  const porProduto = promo?.produtos?.find((x) => x.produtoId === produto.id)?.precoPromocional;
  return precoPromocional(produto.precoVarejo, promo, porProduto) ?? produto.precoVarejo;
}

const COLUNAS_GRADE: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'sm:grid-cols-3',
  4: 'sm:grid-cols-3 lg:grid-cols-4',
};

/** Card de produto do tema, já ligado ao carrinho e à página do produto. */
export function ProdutoCard({
  produto,
  mostrarPreco = true,
  mostrarPromo = true,
}: {
  produto: Produto;
  mostrarPreco?: boolean;
  mostrarPromo?: boolean;
}) {
  const { qtdNoCarrinho, setQtdCarrinho, abrirDetalhe, promoPorProduto } = useLoja();
  return (
    <CardEcommerce
      produto={produto}
      qtd={qtdNoCarrinho(produto.id)}
      onQtd={(q) => setQtdCarrinho(produto.id, q)}
      onAbrir={() => abrirDetalhe(produto)}
      showMarca
      promo={promoPorProduto[produto.id]}
      showPrice={mostrarPreco}
      showPromoBadge={mostrarPromo}
    />
  );
}

/** Grade de produtos do tema, sempre com os cards e regras da vitrine. */
export function GradeProdutos({
  produtos,
  colunas = 4,
  mostrarPreco = true,
  mostrarPromo = true,
}: {
  produtos: Produto[];
  colunas?: number;
  mostrarPreco?: boolean;
  mostrarPromo?: boolean;
}) {
  if (produtos.length === 0) return null;
  return (
    <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${COLUNAS_GRADE[colunas] ?? COLUNAS_GRADE[4]}`}>
      {produtos.map((produto) => (
        <ProdutoCard key={produto.id} produto={produto} mostrarPreco={mostrarPreco} mostrarPromo={mostrarPromo} />
      ))}
    </div>
  );
}
