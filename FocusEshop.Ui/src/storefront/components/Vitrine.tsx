import { useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Leaf, Minus, Plus } from 'lucide-react';
import { ehAtacado, qtdMinimaAtacado, type Produto } from '../../services/produtoService';
import { pctDesconto, precoPromocional, type PromocaoAtiva } from '../../services/promocaoService';
import { midiaUrl, produtoImagemUrl } from '../../utils/imageUrl';
import { formatEstoque } from '../../utils/formatEstoque';
import { useSistemaStore } from '../../store/sistemaStore';
import type { Banner } from '../../services/bannerService';
import { useTemaEcommerce } from '../useStorefront';

function useDesign() {
  return useTemaEcommerce().styles;
}

export function formatPreco(v: number) {
  // Máximo de 2 casas: desconto percentual gera fração de centavo (ex.: 149,90
  // com 12% = 131,912) e dinheiro não tem terceira casa decimal.
  return `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Fator para converter o preço unitário em "por 100g".
// kg (ou a granel) → preço/kg ÷ 10 ; g → preço/g × 100. Retorna null se não aplicável.
function fatorPor100g(p: { vendidoAGranel?: boolean; unidadeVenda?: string | null } | null | undefined): number | null {
  const u = p?.unidadeVenda?.toLowerCase();
  if (u === 'g') return 100;
  if (u === 'kg' || p?.vendidoAGranel) return 0.1;
  return null;
}

// Exibe o preço unitário com referência "/100g" quando a loja é de produtos naturais
// e o produto é vendido por peso (kg ou g). Só muda a exibição; o carrinho continua por unidade.
export function PrecoUnidade({ preco, produto, sufixo }: { preco: number; produto: { vendidoAGranel?: boolean; unidadeVenda?: string | null } | null | undefined; sufixo?: string }) {
  const ehNatural = useSistemaStore((s) => s.config.tipoEmpresa) === 'naturais';
  const fator = fatorPor100g(produto);
  const por100g = ehNatural && preco > 0 && fator != null;
  return (
    <>
      {formatPreco(por100g ? preco * fator! : preco)}
      {por100g ? ' / 100g' : sufixo ? ` ${sufixo}` : ''}
    </>
  );
}

export function precoComPromo(preco: number, promo: PromocaoAtiva | undefined, produtoId: number): number {
  const precoPorProduto = promo?.produtos?.find(x => x.produtoId === produtoId)?.precoPromocional;
  return precoPromocional(preco, promo, precoPorProduto) ?? preco;
}
function CardWild({ produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo, showPrice = true, showPromoBadge = true }: any) {
  const pct = isAtacado && (produto.precoAtacado ?? 0) > 0 && produto.precoAtacado < (produto.precoVarejo ?? 0)
    ? Math.round((1 - produto.precoAtacado / produto.precoVarejo) * 100)
    : 0;
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;
  return (
    <div className={`group bg-white transition-all flex flex-col h-full overflow-hidden border border-ecom-border rounded-2xl shadow-[0_2px_14px] shadow-ecom-text/5 hover:shadow-[0_16px_32px] hover:shadow-ecom-strong/20 hover:-translate-y-1`}>
      <button onClick={onAbrir} className="relative aspect-square overflow-hidden bg-ecom-surface rounded-t-2xl text-left">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-ecom-muted text-[10px] font-bold uppercase tracking-widest">Sem foto</span>
        )}
        <div className="absolute top-2 left-2 flex flex-col gap-1.5 items-start">
          {showPromoBadge && pctPromo > 0 && <span className="bg-[#dc2626] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">-{pctPromo}%</span>}
          {showPromoBadge && !temPromo && pct > 0 && <span className="bg-ecom-warn text-ecom-warn-foreground text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">-{pct}%</span>}
          {produto.vendidoAGranel && <span className="bg-ecom-strong text-ecom-strong-foreground text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">A granel</span>}
          {isAtacado && !temPromo && <span className="bg-ecom-strong text-ecom-strong-foreground text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">Atacado</span>}
        </div>
        {produto.estoque <= 0 && <span className="absolute top-2 right-2 bg-red-500 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">Esgotado</span>}
      </button>
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        {showMarca && produto.marca?.nome && <p className="text-[11px] font-bold text-ecom-strong mb-1.5 truncate uppercase tracking-wide">{produto.marca.nome}</p>}
        <button onClick={onAbrir} className="text-left mb-1">
          <h3 className={`font-sans font-bold text-ecom-text text-sm sm:text-base leading-snug line-clamp-2 hover:text-ecom-strong transition-colors`}>{produto.nome}</h3>
        </button>
        <p className="text-[11px] text-ecom-muted mb-3 truncate">
          {produto.embalagem && `${produto.embalagem} `}
          {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
        </p>

        {showPrice && (
          <div className="mt-auto pt-2 pb-4">
            <div className="flex flex-col gap-0.5">
              {temPromo && <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>}
              {!temPromo && isAtacado && (produto.precoAtacado ?? 0) < (produto.precoVarejo ?? 0) && (
                <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
              )}
              <div className="flex items-baseline gap-1.5">
                <p className={`text-xl font-black leading-none ${temPromo ? 'text-[#dc2626]' : 'text-ecom-text'}`}><PrecoUnidade preco={precoPromo} produto={produto} /></p>
                {temPromo && <span className="text-[10px] font-bold text-[#dc2626] uppercase tracking-wider">Promo</span>}
                {isAtacado && !temPromo && <span className="text-[10px] font-bold text-ecom-strong">no atacado</span>}
              </div>
              {isAtacado && <p className="text-[10px] font-medium text-ecom-muted mt-1">A partir de {qtdMinimaAtacado(produto)} un.</p>}
              <p className="text-[10px] text-ecom-muted mt-1">Pix, dinheiro ou boleto</p>
            </div>
          </div>
        )}

        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between bg-ecom-surface border-ecom-fill" grande={true} />
        ) : produto.estoque <= 0 ? (
          <button disabled className={`w-full py-3 bg-ecom-fill text-ecom-muted font-bold text-[13px] rounded-full cursor-not-allowed`}>
            Esgotado
          </button>
        ) : (
          <button onClick={onAbrir} className={`w-full py-3 bg-ecom-strong hover:bg-ecom-strong-escura text-ecom-strong-foreground font-bold text-[13px] rounded-full uppercase tracking-wider transition-all shadow-sm shadow-ecom-strong/30 active:scale-95`}>
            Adicionar
          </button>
        )}
      </div>
    </div>
  );
}

function CardLuxury({ produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo, showPrice = true, showPromoBadge = true }: any) {
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;
  return (
    <div className={`group bg-ecom-card transition-all flex flex-col h-full overflow-hidden border-2 border-ecom-border rounded-[2rem] p-1.5 shadow-[0_4px_14px_rgba(194,120,60,0.15)] hover:shadow-[0_14px_30px_rgba(194,120,60,0.25)] hover:-translate-y-1`}>
      <button onClick={onAbrir} className="relative aspect-square overflow-hidden bg-ecom-surface rounded-[1.5rem] text-left">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-ecom-muted text-[10px] font-bold uppercase tracking-widest">Sem foto</span>
        )}
        {showPromoBadge && pctPromo > 0 && <span className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-sm">-{pctPromo}%</span>}
        {produto.vendidoAGranel && <span className={`absolute bg-emerald-500 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-sm ${pctPromo > 0 ? 'top-9 left-2' : 'top-2 left-2'}`}>A granel</span>}
        {isAtacado && <span className={`absolute bg-primary text-primary-foreground text-[10px] font-bold px-3 py-1 rounded-full shadow-sm ${pctPromo > 0 ? 'top-16 left-2' : produto.vendidoAGranel ? 'top-9 left-2' : 'top-2 left-2'}`}>Atacado</span>}
        {produto.estoque <= 0 && <span className="absolute top-2 right-2 bg-red-500 text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-sm">Esgotado</span>}
      </button>
      <div className="px-3 pt-3 pb-2 flex-1 flex flex-col items-center text-center">
        {showMarca && produto.marca?.nome && <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-1 truncate">{produto.marca.nome}</p>}
        <button onClick={onAbrir}>
          <h3 className={`font-heading font-bold text-ecom-text text-base leading-snug line-clamp-2`}>{produto.nome}</h3>
        </button>
        <p className="text-[11px] font-medium text-ecom-muted mt-1 mb-2 truncate">
          {produto.embalagem && `${produto.embalagem} `}
          {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
        </p>

        {showPrice && (
          <div className="mt-auto pt-2 pb-3 w-full">
            {isAtacado ? (
              <>
                {temPromo ? (
                  <>
                    <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
                    <p className="text-xl font-black text-red-500 leading-none"><PrecoUnidade preco={precoPromo} produto={produto} /></p>
                    <p className="text-[10px] font-bold text-red-500 mt-1 uppercase tracking-wider">Promo</p>
                  </>
                ) : (
                  <>
                    <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
                    <p className="text-xl font-black text-ecom-text leading-none"><PrecoUnidade preco={produto.precoAtacado} produto={produto} /></p>
                    <p className="text-[10px] font-bold text-ecom-muted mt-1 bg-ecom-fill py-0.5 px-2 rounded-full inline-block">Atacado a partir de {qtdMinimaAtacado(produto)}</p>
                  </>
                )}
              </>
            ) : temPromo ? (
              <>
                <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
                <p className="text-xl font-black text-red-500 leading-none"><PrecoUnidade preco={precoPromo} produto={produto} /></p>
                <p className="text-[10px] font-bold text-red-500 mt-1 uppercase tracking-wider">Promo</p>
              </>
            ) : (
              <p className="text-xl font-black text-ecom-text leading-none"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
            )}
          </div>
        )}

        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between !rounded-full" />
        ) : produto.estoque <= 0 ? (
          <button disabled className={`w-full py-2.5 bg-ecom-fill text-ecom-muted font-bold text-xs rounded-full cursor-not-allowed`}>
            Esgotado
          </button>
        ) : (
          <button onClick={onAbrir} className={`w-full py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs rounded-full transition-transform active:scale-95 shadow-md`}>
            Adicionar
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Card do tema Pop: alto contraste, borda grossa, sombra deslocada e
 * tipografia em caixa alta. A identidade da loja entra pelas variáveis
 * ecom-* (cor primária, secundária, texto), não por cores fixas.
 */
function CardPop({ produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo, showPrice = true, showPromoBadge = true }: any) {
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;
  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border-2 border-ecom-text bg-ecom-card shadow-[4px_4px_0_0_var(--color-ecom-text)] transition-all hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_var(--color-ecom-text)]">
      <button onClick={onAbrir} className="relative aspect-[3/4] overflow-hidden bg-ecom-surface text-left">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold uppercase tracking-widest text-ecom-muted">Sem foto</span>
        )}
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1.5">
          {showPromoBadge && pctPromo > 0 && (
            <span className="-rotate-3 rounded-full border-2 border-ecom-text bg-ecom-secondary px-3 py-1 text-[11px] font-black uppercase text-ecom-secondary-foreground shadow-[2px_2px_0_0_var(--color-ecom-text)]">
              -{pctPromo}%
            </span>
          )}
          {!temPromo && produto.vendidoAGranel && (
            <span className="rounded-full border border-ecom-text bg-ecom-card px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-ecom-text">A granel</span>
          )}
          {isAtacado && !temPromo && (
            <span className="rounded-full bg-ecom-strong px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-ecom-strong-foreground">Atacado</span>
          )}
        </div>
        {produto.estoque <= 0 && (
          <span className="absolute right-2 top-2 rounded-full bg-ecom-text px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-ecom-card">Esgotado</span>
        )}
      </button>
      <div className="flex flex-1 flex-col p-3.5">
        {showMarca && produto.marca?.nome && (
          <p className="mb-1 truncate text-[10px] font-black uppercase tracking-[0.18em] text-ecom-muted">{produto.marca.nome}</p>
        )}
        <button onClick={onAbrir} className="text-left">
          <h3 className="font-heading line-clamp-2 text-base font-black uppercase leading-tight text-ecom-text underline-offset-4 hover:underline">{produto.nome}</h3>
        </button>
        <p className="mb-3 mt-1 truncate text-[10px] font-semibold uppercase tracking-wider text-ecom-muted">
          {produto.embalagem && `${produto.embalagem} `}
          {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
        </p>
        {showPrice && (
          <div className="mt-auto pb-3">
            {temPromo ? (
              <>
                <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
                <p className="text-2xl font-black leading-none text-primary"><PrecoUnidade preco={precoPromo} produto={produto} /></p>
              </>
            ) : isAtacado ? (
              <>
                <p className="text-[11px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
                <p className="text-2xl font-black leading-none text-ecom-text"><PrecoUnidade preco={produto.precoAtacado} produto={produto} /></p>
                <p className="mt-1 inline-block rounded-full bg-ecom-fill px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-ecom-muted">Atacado {qtdMinimaAtacado(produto)}+</p>
              </>
            ) : (
              <p className="text-2xl font-black leading-none text-ecom-text"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
            )}
          </div>
        )}
        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between" />
        ) : produto.estoque <= 0 ? (
          <button disabled className="w-full cursor-not-allowed rounded-full bg-ecom-fill py-2.5 text-xs font-black uppercase tracking-wider text-ecom-muted">Esgotado</button>
        ) : (
          <button onClick={onAbrir} className="w-full rounded-full bg-ecom-strong py-2.5 text-xs font-black uppercase tracking-wider text-ecom-strong-foreground transition-transform active:scale-95">Eu quero</button>
        )}
      </div>
    </div>
  );
}

/**
 * Card do tema Natural: papel, foto alta e etiquetas discretas.
 *
 * A unidade de venda e a referência por 100g aparecem junto do preço; a ação
 * de compra respeita estoque e faixa de atacado, como nos demais temas.
 */
function CardNatural({
  produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo, showPrice = true, showPromoBadge = true,
}: {
  produto: Produto;
  qtd: number;
  onQtd: (q: number) => void;
  onAbrir: () => void;
  showMarca?: boolean;
  isAtacado: boolean;
  promo?: PromocaoAtiva;
  showPrice?: boolean;
  showPromoBadge?: boolean;
}) {
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;
  const esgotado = produto.estoque <= 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[var(--sf-radius,10px)] border border-ecom-border bg-ecom-card transition-all duration-300 hover:-translate-y-0.5 hover:border-ecom-strong/30 hover:shadow-[0_16px_32px_rgba(48,71,53,0.12)]">
      <button
        onClick={onAbrir}
        aria-label={`Ver ${produto.nome}`}
        className="relative block overflow-hidden bg-ecom-surface text-left"
        style={{ aspectRatio: 'var(--sf-product-aspect, 4 / 5)' }}
      >
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
        ) : (
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-ecom-strong/40">
            <Leaf size={26} />
            <span className="text-[9px] font-semibold uppercase tracking-[0.24em]">Sem foto</span>
          </span>
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {showPromoBadge && pctPromo > 0 && (
            <span className="rounded-full bg-ecom-strong px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-ecom-strong-foreground">-{pctPromo}%</span>
          )}
          {!temPromo && produto.vendidoAGranel && (
            <span className="rounded-full border border-ecom-strong/25 bg-ecom-bg/90 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-ecom-strong backdrop-blur-sm">A granel</span>
          )}
          {isAtacado && !temPromo && (
            <span className="rounded-full border border-ecom-strong/30 bg-ecom-bg/90 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-ecom-strong backdrop-blur-sm">Atacado</span>
          )}
        </div>

        {esgotado && (
          <span className="absolute inset-0 flex items-center justify-center bg-white/55 text-[10px] font-semibold uppercase tracking-[0.3em] text-ecom-text">
            Esgotado
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        {showMarca && produto.marca?.nome && (
          <p className="mb-1 flex items-center gap-1.5 truncate text-[9px] font-semibold uppercase tracking-[0.16em] text-ecom-muted">
            <Leaf size={9} className="shrink-0 text-ecom-strong/60" /> {produto.marca.nome}
          </p>
        )}
        <button onClick={onAbrir} className="text-left">
          <h3 className="line-clamp-2 font-heading text-[15px] leading-snug text-ecom-text transition-colors hover:text-ecom-strong sm:text-base">
            {produto.nome}
          </h3>
        </button>
        <p className="mb-2 mt-1 truncate text-[10px] text-ecom-muted">
          {produto.embalagem && `${produto.embalagem} `}
          {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
        </p>

        {!esgotado && (
          <p className="mb-2 text-[9px] font-semibold uppercase tracking-[0.1em] text-ecom-strong">
            Em estoque · {formatEstoque(produto.estoque)}{produto.unidadeVenda ? ` ${produto.unidadeVenda.toLowerCase()}` : ''}
          </p>
        )}

        {showPrice && (
          <div className="mt-auto pb-3 pt-1">
            {temPromo && (
              <p className="text-[10px] text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
            )}
            {!temPromo && isAtacado && (produto.precoAtacado ?? 0) < (produto.precoVarejo ?? 0) && (
              <p className="text-[10px] text-ecom-muted line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
            )}
            <p className="font-body text-lg font-bold leading-none tracking-tight text-ecom-text tabular-nums">
              <PrecoUnidade preco={precoPromo} produto={produto} />
            </p>
            {isAtacado && <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-ecom-muted">A partir de {qtdMinimaAtacado(produto)} un.</p>}
          </div>
        )}

        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between" />
        ) : esgotado ? (
          <button disabled className="w-full cursor-not-allowed rounded-full bg-ecom-fill py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-ecom-muted">
            Esgotado
          </button>
        ) : (
          <button
            onClick={() => onQtd(1)}
            className="flex w-full items-center justify-center gap-1.5 rounded-full border border-ecom-strong/30 py-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-ecom-strong transition-colors hover:bg-ecom-strong hover:text-ecom-strong-foreground"
          >
            <Plus size={12} /> Adicionar
          </button>
        )}
      </div>
    </article>
  );
}

export function CardEcommerce({
  produto,
  qtd,
  onQtd,
  onAbrir,
  showMarca,
  promo,
  showPrice = true,
  showPromoBadge = true,
}: {
  produto: Produto;
  qtd: number;
  onQtd: (q: number) => void;
  onAbrir: () => void;
  showMarca?: boolean;
  promo?: PromocaoAtiva;
  showPrice?: boolean;
  showPromoBadge?: boolean;
}) {
  const isAtacado = ehAtacado(produto, qtd);
  const ds = useDesign();
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;

  const variante = useTemaEcommerce().cardVariant;
  if (variante === 'wild') {
    return <CardWild produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} showPrice={showPrice} showPromoBadge={showPromoBadge} ds={ds} />;
  }
  if (variante === 'pop') {
    return <CardPop produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} showPrice={showPrice} showPromoBadge={showPromoBadge} />;
  }
  if (variante === 'luxury') {
    return <CardLuxury produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} showPrice={showPrice} showPromoBadge={showPromoBadge} />;
  }
  if (variante === 'natural') {
    return <CardNatural produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} showPrice={showPrice} showPromoBadge={showPromoBadge} />;
  }

  return (
    <div className={`group bg-ecom-card ${ds.cardClasse} ${ds.cardSombra} transition-all flex flex-col h-full overflow-hidden`}>
      <button onClick={onAbrir} className="relative aspect-square overflow-hidden bg-ecom-surface border-b border-ecom-border text-left">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-ecom-muted text-[10px] font-bold uppercase tracking-widest">Sem foto</span>
        )}
        {showPromoBadge && pctPromo > 0 && (
          <span className="absolute top-2 left-2 bg-red-600 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">-{pctPromo}%</span>
        )}
        {!temPromo && produto.vendidoAGranel && (
          <span className="absolute top-2 left-2 bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">A granel</span>
        )}
        {isAtacado && !temPromo && (
          <span className={`absolute bg-primary text-primary-foreground text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${produto.vendidoAGranel ? 'top-8 left-2' : 'top-2 left-2'}`}>Atacado</span>
        )}
        {produto.estoque <= 0 && (
          <span className="absolute top-2 right-2 bg-red-600 text-white text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">Esgotado</span>
        )}
      </button>
      <div className="p-3 flex-1 flex flex-col">
        {showMarca && produto.marca?.nome && (
          <p className="text-[9px] uppercase tracking-widest font-bold text-ecom-muted mb-1 truncate">{produto.marca.nome}</p>
        )}
        <button onClick={onAbrir} className="text-left">
          <h3 className={`font-heading font-bold text-ecom-text text-base leading-snug line-clamp-2 hover:underline decoration-ecom-muted underline-offset-4 ${ds.tituloTransform}`}>{produto.nome}</h3>
        </button>
        <p className="text-[10px] uppercase tracking-widest font-semibold text-ecom-muted mt-1 mb-2 truncate">
          {produto.embalagem && `${produto.embalagem} `}
          {produto.unidadeVenda && `· ${produto.unidadeVenda}`}
        </p>
        {produto.estoque > 0 && (
          <p className="text-[10px] font-semibold text-emerald-600 mb-1">
            Em estoque: {formatEstoque(produto.estoque)}{produto.unidadeVenda ? ` ${produto.unidadeVenda.toLowerCase()}` : ''}
          </p>
        )}
        {showPrice && (
          <div className="mt-auto pt-2 pb-3">
            {temPromo ? (
              <>
                <p className="text-[10px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
                <p className="text-lg font-black text-red-600 leading-none"><PrecoUnidade preco={precoPromo} produto={produto} /></p>
                <p className="text-[9px] font-bold uppercase tracking-wider text-red-600 mt-0.5">Promo · -{pctPromo}%</p>
              </>
            ) : isAtacado ? (
              <>
                <p className="text-[10px] font-medium text-ecom-muted line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
                <p className="text-lg font-black text-ecom-text leading-none"><PrecoUnidade preco={produto.precoAtacado} produto={produto} /></p>
                <p className="text-[9px] font-bold uppercase tracking-wider text-ecom-muted mt-0.5">Atacado · {qtdMinimaAtacado(produto)}+ un.</p>
              </>
            ) : (
              <p className="text-lg font-black text-ecom-text leading-none"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
            )}
          </div>
        )}
        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between" />
        ) : produto.estoque <= 0 ? (
          <button disabled className={`w-full py-2.5 bg-ecom-fill text-ecom-muted font-bold text-[10px] ${ds.botaoClasse} cursor-not-allowed`}>
            Produto esgotado
          </button>
        ) : (
          <button onClick={onAbrir} className={`w-full py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-[10px] ${ds.botaoClasse} transition-colors`}>
            Ver Produto
          </button>
        )}
      </div>
    </div>
  );
}

export function CardCarrossel({
  produto,
  qtd,
  onQtd,
  onAbrir,
  promo,
  showPrice = true,
  showPromoBadge = true,
}: {
  produto: Produto;
  qtd: number;
  onQtd: (q: number) => void;
  onAbrir: () => void;
  promo?: PromocaoAtiva;
  showPrice?: boolean;
  showPromoBadge?: boolean;
}) {
  const isAtacado = ehAtacado(produto, qtd);
  const ds = useDesign();
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;
  return (
    <div className={`relative aspect-[4/5] overflow-hidden group bg-ecom-surface ${ds.cardClasse} ${ds.cardSombra} transition-all`}>
      <button onClick={onAbrir} aria-label={`Ver ${produto.nome}`} className="absolute inset-0 w-full h-full block text-left cursor-pointer">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-ecom-muted text-[10px] font-bold uppercase tracking-widest">Sem foto</div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
      </button>
      {showPromoBadge && pctPromo > 0 && (
        <span className="absolute top-3 left-3 bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">-{pctPromo}%</span>
      )}
      {!temPromo && produto.vendidoAGranel && (
        <span className="absolute top-3 left-3 bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">A granel</span>
      )}
      {isAtacado && !temPromo && (
        <span className={`absolute bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full ${produto.vendidoAGranel ? 'top-14 left-3' : 'top-3 left-3'}`}>Atacado</span>
      )}
      {produto.estoque <= 0 && (
        <span className="absolute top-3 right-3 bg-red-600 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full">Esgotado</span>
      )}
      <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
        {produto.marca?.nome && (
          <p className="text-[10px] uppercase tracking-widest font-bold text-white/70 mb-1">{produto.marca.nome}</p>
        )}
        <button onClick={onAbrir} className="text-left block w-full">
          <h3 className={`font-heading font-bold text-white text-xl leading-snug line-clamp-2 hover:underline decoration-white/40 underline-offset-4 ${ds.tituloTransform}`}>{produto.nome}</h3>
        </button>
        {produto.estoque > 0 && (
          <p className="text-[10px] font-semibold text-emerald-300 mt-1">
            Em estoque: {formatEstoque(produto.estoque)}{produto.unidadeVenda ? ` ${produto.unidadeVenda.toLowerCase()}` : ''}
          </p>
        )}
        <div className="mt-2.5 flex items-end justify-between gap-3">
          {showPrice && (
            <div className="min-w-0">
              {temPromo ? (
                <>
                  <p className="text-[10px] font-medium text-white/60 line-through"><PrecoUnidade preco={precoBase} produto={produto} /></p>
                  <p className="text-xl font-black text-red-300 leading-none"><PrecoUnidade preco={precoPromo} produto={produto} /></p>
                </>
              ) : isAtacado ? (
                <>
                  <p className="text-[10px] font-medium text-white/60 line-through"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
                  <p className="text-xl font-black text-white leading-none"><PrecoUnidade preco={produto.precoAtacado} produto={produto} /></p>
                </>
              ) : (
                <p className="text-xl font-black text-white leading-none"><PrecoUnidade preco={produto.precoVarejo} produto={produto} /></p>
              )}
            </div>
          )}
          {qtd > 0 ? (
            <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="bg-ecom-card shrink-0" />
          ) : produto.estoque <= 0 ? (
            <button disabled className={`px-4 py-2 bg-ecom-fill text-ecom-muted font-bold text-[10px] ${ds.botaoClasse} cursor-not-allowed shrink-0`}>Esgotado</button>
          ) : (
            <button onClick={onAbrir} className={`px-4 py-2 bg-white text-zinc-900 font-bold text-[10px] ${ds.botaoClasse} hover:bg-zinc-100 transition-colors shrink-0`}>Ver Produto</button>
          )}
        </div>
      </div>
    </div>
  );
}

export function BannerCarrossel({
  banners,
  onAbrir,
}: {
  banners: Banner[];
  onAbrir: (b: Banner) => void;
}) {
  const [indice, setIndice] = useState(0);
  const [pausado, setPausado] = useState(false);
  const total = banners.length;

  useEffect(() => {
    if (total <= 1 || pausado) return;
    const t = setInterval(() => setIndice(i => (i + 1) % total), 5000);
    return () => clearInterval(t);
  }, [total, pausado]);

  if (total === 0) return null;

  const irPara = (i: number) => setIndice(((i % total) + total) % total);

  return (
    <div
      className="relative overflow-hidden rounded-3xl bg-ecom-surface shadow-lg group"
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
    >
      <div className="flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${indice * 100}%)` }}>
        {banners.map(b => (
          <div key={b.id} className="w-full shrink-0">
            <button
              onClick={() => onAbrir(b)}
              className="relative block w-full h-[260px] sm:h-[340px] md:h-[430px] text-left cursor-pointer"
              aria-label={b.titulo}
            >
              <img
                src={midiaUrl(b.imagemUrl)}
                alt={b.titulo}
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
              {(b.titulo || b.subtitulo) && (
                <div className="absolute inset-y-0 left-0 flex flex-col justify-center w-full max-w-2xl px-6 sm:px-12">
                  {b.subtitulo && (
                    <p className="text-white/80 text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] mb-2">{b.subtitulo}</p>
                  )}
                  {b.titulo && (
                    <h2 className="font-heading font-bold text-white text-2xl sm:text-4xl md:text-5xl leading-tight">{b.titulo}</h2>
                  )}
                  {(b.titulo || b.subtitulo) && (
                    <span className="mt-5 inline-flex items-center gap-2 text-white text-sm font-bold uppercase tracking-wider">
                      Ver oferta <ArrowRight size={16} />
                    </span>
                  )}
                </div>
              )}
            </button>
          </div>
        ))}
      </div>

      {total > 1 && (
        <>
          <button
            onClick={() => irPara(indice - 1)}
            aria-label="Banner anterior"
            className="absolute left-4 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-2.5 backdrop-blur-sm transition-colors opacity-0 group-hover:opacity-100"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            onClick={() => irPara(indice + 1)}
            aria-label="Próximo banner"
            className="absolute right-4 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-black/60 text-white rounded-full p-2.5 backdrop-blur-sm transition-colors opacity-0 group-hover:opacity-100"
          >
            <ChevronRight size={20} />
          </button>
          <div className="absolute bottom-4 inset-x-0 flex justify-center gap-2">
            {banners.map((b, i) => (
              <button
                key={b.id}
                onClick={() => irPara(i)}
                aria-label={`Banner ${i + 1}`}
                className={`h-2.5 rounded-full transition-all ${i === indice ? 'w-8 bg-white' : 'w-2.5 bg-white/50 hover:bg-white/80'}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function CampoQuantidade({
  valor,
  onChange,
  min = 1,
  max,
  aoRemover,
  grande = false,
  className,
}: {
  valor: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  aoRemover?: () => void;
  grande?: boolean;
  className?: string;
}) {
  const [texto, setTexto] = useState(String(valor));
  const [focado, setFocado] = useState(false);
  const ds = useDesign();

  useEffect(() => {
    if (!focado) setTexto(String(valor));
  }, [valor, focado]);

  const aoAplicar = (v: number) => {
    const limite = max ?? Infinity;
    const n = Math.min(limite, Math.max(min, Math.round(v)));
    setTexto(String(n));
    onChange(n);
  };

  const aoDecrementar = () => {
    if (valor <= min && aoRemover) {
      aoRemover();
      return;
    }
    aoAplicar(valor - 1);
  };

  const commit = () => {
    const n = parseInt(texto, 10);
    aoAplicar(Number.isNaN(n) ? min : n);
  };

  const noLimite = max !== undefined && valor >= max;

  return (
    <div className={`flex items-center ${ds.stepperClasse} border border-ecom-border bg-ecom-surface ${grande ? 'p-1.5' : 'p-1'} ${className ?? ''}`}>
      <button
        type="button"
        onClick={aoDecrementar}
        className={`rounded-full text-ecom-text hover:bg-ecom-card hover:shadow-sm transition-colors ${grande ? 'p-3' : 'p-1.5'}`}
      >
        <Minus size={grande ? 18 : 14} />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={texto}
        onFocus={() => setFocado(true)}
        onChange={e => setTexto(e.target.value.replace(/\D/g, '').slice(0, 5))}
        onBlur={() => { setFocado(false); commit(); }}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        className={`text-center font-bold text-ecom-text bg-transparent focus:outline-none ${grande ? 'w-14 text-lg font-black' : 'w-10 text-sm'}`}
      />
      <button
        type="button"
        onClick={() => aoAplicar(valor + 1)}
        disabled={noLimite}
        className={`rounded-full transition-colors ${noLimite ? 'bg-ecom-fill text-ecom-muted cursor-not-allowed' : 'bg-primary text-primary-foreground hover:bg-primary/90'} ${grande ? 'p-3' : 'p-1.5'}`}
      >
        <Plus size={grande ? 18 : 14} />
      </button>
    </div>
  );
}
