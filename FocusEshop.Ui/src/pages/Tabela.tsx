import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Plus, Minus, ShoppingCart, ShoppingBag, MapPin, Phone, Loader2, ChevronLeft, ChevronRight, ArrowLeft, ArrowRight, CheckCircle2, X, User, LayoutGrid, Menu, IdCard, LogOut, Package, CalendarDays, KeyRound, AlertTriangle, Check, Trash2, SlidersHorizontal, Search, Leaf, Truck, MessageCircle, BadgePercent, Home, Zap, CreditCard } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import SearchAutocomplete, { type Sugestao } from '../components/SearchAutocomplete';
import { produtoService, qtdMinimaAtacado, ehAtacado, precoPorQtd, type Produto, type Categoria, type SubCategoria, type Marca } from '../services/produtoService';
import { promocaoService, precoPromocional, pctDesconto, type PromocaoAtiva } from '../services/promocaoService';
import { bannerService, type Banner } from '../services/bannerService';
import { categoriaService } from '../services/categoriaService';
import { departamentoService, type Departamento } from '../services/departamentoService';
import { pedidoService, type Pedido, type Cotacao } from '../services/pedidoService';
import { cobrar } from '../services/pagamentoService';
import { clienteService, type Cliente } from '../services/clienteService';
import { carrinhoService } from '../services/carrinhoService';
import { imageUrl, produtoImagemUrl, midiaUrl, marcaImagemUrl } from '../utils/imageUrl';
import { buscarCEP } from '../utils/buscarCEP';
import { formatEstoque } from '../utils/formatEstoque';
import { calcularTotais } from '../utils/totaisCarrinho';
import { useSistemaStore, DESIGNS_ECOMMERCE, CONFIG_PADRAO } from '../store/sistemaStore';
import { tenantHeaders } from '../services/tenantSetup';
import { STATUS_PEDIDO_LABEL, STATUS_PEDIDO_CORES } from '../constants/statusPedido';
import { urlSegura } from '../utils/urlSegura';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

function useDesign() {
  const design = useSistemaStore((s) => s.config.designEcommerce);
  return (DESIGNS_ECOMMERCE[design] ?? DESIGNS_ECOMMERCE.claro).estilos;
}

function formatPreco(v: number) {
  return `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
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
function PrecoUnidade({ preco, produto, sufixo }: { preco: number; produto: { vendidoAGranel?: boolean; unidadeVenda?: string | null } | null | undefined; sufixo?: string }) {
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

function precoComPromo(preco: number, promo: PromocaoAtiva | undefined, produtoId: number): number {
  const precoPorProduto = promo?.produtos?.find(x => x.produtoId === produtoId)?.precoPromocional;
  return precoPromocional(preco, promo, precoPorProduto) ?? preco;
}

function mascaraCpfCnpj(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 14);
  if (d.length <= 11) {
    return d
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d)/, '$1.$2')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  }
  return d
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

function formatarData(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Rótulos e cores vêm do mapa compartilhado - o Dashboard é a referência.
const labelStatus = (s: string) => STATUS_PEDIDO_LABEL[s] ?? s;
const corStatus = (s: string) => STATUS_PEDIDO_CORES[s]?.badge ?? 'bg-ecom-fill text-ecom-text';

function corClara(hex?: string | null): boolean {
  if (!hex) return false;
  const m = hex.replace('#', '').trim();
  if (!m || (m.length !== 3 && m.length !== 6)) return false;
  const v = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
  if (Number.isNaN(v)) return false;
  const r = (v >> 16) & 255;
  const g = (v >> 8) & 255;
  const b = v & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

function descricaoProduto(p: Produto): { rotulo: string; valor: string }[] {
  const itens: { rotulo: string; valor: string }[] = [];
  if (p.embalagem) itens.push({ rotulo: 'Embalagem', valor: p.embalagem });
  if (p.unidadeVenda) itens.push({ rotulo: 'Unidade de venda', valor: p.unidadeVenda });
  if (p.pesoUnidade > 0) itens.push({ rotulo: 'Peso por unidade', valor: `${p.pesoUnidade} kg` });
  if (p.categoria?.nome) itens.push({ rotulo: 'Categoria', valor: p.categoria.nome });
  return itens;
}

export interface DetalheProduto {
  titulo: string;
  conteudo: string;
  exibicao: 'chip' | 'texto' | 'aba';
}

/** Lê os detalhes configuráveis do produto (JSON), tolerando dados antigos/inválidos. */
function detalhesDoProduto(p: Produto): DetalheProduto[] {
  try {
    const parsed = JSON.parse(p.detalhesJson ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((d: unknown): d is DetalheProduto =>
      Boolean(d) && typeof (d as DetalheProduto).titulo === 'string' && (d as DetalheProduto).titulo.trim() !== ''
      && ['chip', 'texto', 'aba'].includes((d as DetalheProduto).exibicao));
  } catch {
    return [];
  }
}

function CardWild({ produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo }: any) {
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
          {pctPromo > 0 && <span className="bg-[#dc2626] text-white text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">-{pctPromo}%</span>}
          {!temPromo && pct > 0 && <span className="bg-ecom-warn text-ecom-warn-foreground text-[10px] font-black px-2.5 py-1 rounded-full shadow-sm">-{pct}%</span>}
          {produto.vendidoAGranel && <span className="bg-ecom-strong text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">A granel</span>}
          {isAtacado && !temPromo && <span className="bg-ecom-text text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-sm">Atacado</span>}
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

        {qtd > 0 ? (
          <CampoQuantidade valor={qtd} max={produto.estoque} onChange={onQtd} aoRemover={() => onQtd(0)} className="w-full justify-between bg-ecom-surface border-ecom-fill" grande={true} />
        ) : produto.estoque <= 0 ? (
          <button disabled className={`w-full py-3 bg-ecom-fill text-ecom-muted font-bold text-[13px] rounded-full cursor-not-allowed`}>
            Esgotado
          </button>
        ) : (
          <button onClick={onAbrir} className={`w-full py-3 bg-ecom-strong hover:bg-ecom-strong-escura text-white font-bold text-[13px] rounded-full uppercase tracking-wider transition-all shadow-sm shadow-ecom-strong/30 active:scale-95`}>
            Adicionar
          </button>
        )}
      </div>
    </div>
  );
}

function CardPop({ produto, qtd, onQtd, onAbrir, showMarca, isAtacado, promo }: any) {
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
        {pctPromo > 0 && <span className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-sm">-{pctPromo}%</span>}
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

function CardEcommerce({
  produto,
  qtd,
  onQtd,
  onAbrir,
  showMarca,
  promo,
}: {
  produto: Produto;
  qtd: number;
  onQtd: (q: number) => void;
  onAbrir: () => void;
  showMarca?: boolean;
  promo?: PromocaoAtiva;
}) {
  const isAtacado = ehAtacado(produto, qtd);
  const ds = useDesign();
  const designStr = useSistemaStore(s => s.config.designEcommerce);
  const precoBase = isAtacado ? (produto.precoAtacado ?? 0) : (produto.precoVarejo ?? 0);
  const precoPromo = precoComPromo(precoBase, promo, produto.id);
  const temPromo = precoPromo < precoBase;
  const pctPromo = temPromo ? pctDesconto(precoBase, precoPromo) : 0;

  if (designStr === 'wild') {
    return <CardWild produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} ds={ds} />;
  }
  if (designStr === 'pop') {
    return <CardPop produto={produto} qtd={qtd} onQtd={onQtd} onAbrir={onAbrir} showMarca={showMarca} isAtacado={isAtacado} promo={promo} />;
  }

  return (
    <div className={`group bg-ecom-card ${ds.cardClasse} ${ds.cardSombra} transition-all flex flex-col h-full overflow-hidden`}>
      <button onClick={onAbrir} className="relative aspect-square overflow-hidden bg-ecom-surface border-b border-ecom-border text-left">
        {produtoImagemUrl(produto) ? (
          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-ecom-muted text-[10px] font-bold uppercase tracking-widest">Sem foto</span>
        )}
        {pctPromo > 0 && (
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

function CardCarrossel({
  produto,
  qtd,
  onQtd,
  onAbrir,
  promo,
}: {
  produto: Produto;
  qtd: number;
  onQtd: (q: number) => void;
  onAbrir: () => void;
  promo?: PromocaoAtiva;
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
      {pctPromo > 0 && (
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

function BannerCarrossel({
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

function CampoQuantidade({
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

function FaixaMarca({ marca, total }: { marca: Marca | null; total: number }) {
  const bandClara = corClara(marca?.cor);
  const bandBg = marca?.cor ?? '#18181b';
  if (!marca) {
    return (
      <div className="flex items-center gap-3 px-5 sm:px-8 py-4 rounded-2xl border border-ecom-border bg-ecom-card">
        <div className="h-8 w-2 bg-primary rounded-full" />
        <h3 className="font-heading font-bold text-xl sm:text-2xl text-ecom-text">Diversos</h3>
        <div className="flex-1" />
        <span className="hidden sm:block text-[11px] font-bold uppercase tracking-widest text-ecom-muted">
          {total} {total === 1 ? 'produto' : 'produtos'}
        </span>
      </div>
    );
  }
  return (
    <div className="relative flex items-center justify-between gap-4 px-5 sm:px-8 py-5 rounded-2xl border-2 border-ecom-strong overflow-hidden shadow-sm" style={{ backgroundColor: bandBg }}>
      <div className={`flex items-center gap-4 min-w-0 ${bandClara ? 'text-ecom-text' : 'text-white'}`}>
        <div className="flex items-center justify-center shrink-0">
          {marcaImagemUrl(marca) ? (
            <img src={marcaImagemUrl(marca)} alt={marca.nome} className="h-16 sm:h-20 w-auto object-contain" />
          ) : (
            <span className={`font-heading font-bold text-2xl ${bandClara ? 'text-ecom-text' : 'text-white'}`}>{marca.nome?.[0] ?? 'M'}</span>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="font-heading font-bold text-2xl sm:text-3xl truncate">{marca.nome}</h3>
        </div>
      </div>
      <div className={`hidden sm:block shrink-0 text-[11px] font-bold uppercase tracking-widest ${bandClara ? 'text-ecom-text/70' : 'text-white/80'}`}>
        {total} {total === 1 ? 'produto' : 'produtos'}
      </div>
    </div>
  );
}

function PainelFiltros({
  todasDepartamentos,
  marcas,
  departamentoFiltrado,
  filtroMarcaId,
  aoSelecionarDepartamento,
  aoSelecionarMarca,
}: {
  todasDepartamentos: Departamento[];
  marcas: Marca[];
  departamentoFiltrado: number | null;
  filtroMarcaId: number | null;
  aoSelecionarDepartamento: (id: number | null) => void;
  aoSelecionarMarca: (id: number | null) => void;
}) {
  return (
    <>
      <div>
        <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-2">Departamentos</p>
        <div className="space-y-2">
          <button
            onClick={() => aoSelecionarDepartamento(null)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border transition-colors text-left ${departamentoFiltrado === null ? 'bg-primary text-primary-foreground border-primary' : 'bg-ecom-card border-ecom-border hover:border-primary'}`}
          >
            <span className="font-bold text-sm">Todos os departamentos</span>
            {departamentoFiltrado === null && <Check size={16} className="shrink-0" />}
          </button>
          {todasDepartamentos.map(d => (
            <button
              key={d.id}
              onClick={() => aoSelecionarDepartamento(d.id)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border transition-colors text-left ${departamentoFiltrado === d.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-ecom-card border-ecom-border hover:border-primary'}`}
            >
              <span className="font-bold text-sm">{d.nome}</span>
              {departamentoFiltrado === d.id ? <Check size={16} className="shrink-0" /> : <ChevronRight size={16} className="text-ecom-muted shrink-0" />}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-6">
        <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-2">Marcas</p>
        <div className="space-y-2">
          <button
            onClick={() => aoSelecionarMarca(null)}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border transition-colors text-left ${filtroMarcaId === null ? 'bg-primary text-primary-foreground border-primary' : 'bg-ecom-card border-ecom-border hover:border-primary'}`}
          >
            <span className="font-bold text-sm">Todas as marcas</span>
            {filtroMarcaId === null && <Check size={16} className="shrink-0" />}
          </button>
          {marcas.map(m => (
            <button
              key={m.id}
              onClick={() => aoSelecionarMarca(m.id)}
              className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border transition-colors text-left ${filtroMarcaId === m.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-ecom-card border-ecom-border hover:border-primary'}`}
            >
              <span className="font-bold text-sm">{m.nome}</span>
              {filtroMarcaId === m.id ? <Check size={16} className="shrink-0" /> : <ChevronRight size={16} className="text-ecom-muted shrink-0" />}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

interface ProdutoAgrupado {
  marca: Marca | null;
  subCategoria: SubCategoria | null;
  produtos: Produto[];
}

interface CategoriaComProdutos {
  categoria: Categoria;
  grupos: ProdutoAgrupado[];
}

export default function Tabela() {
  const [categorias, setCategorias] = useState<CategoriaComProdutos[]>([]);
  const [todasDepartamentos, setTodasDepartamentos] = useState<Departamento[]>([]);
  const [promosAtivas, setPromosAtivas] = useState<PromocaoAtiva[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [filtro, setFiltro] = useState('');
  const [categoriaAberta, setCategoriaAberta] = useState<number | null>(null);
  const [carrinho, setCarrinho] = useState<Map<number, number>>(new Map());
  const [abrirExclusao, setAbrirExclusao] = useState<number | null>(null);
  const [solicitante, setSolicitante] = useState({ nome: '', telefone: '', cpfCnpj: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', estado: '' });
  const [tipoEntrega, setTipoEntrega] = useState<'Entrega' | 'Retirada'>('Entrega');
  const [pagamento, setPagamento] = useState('');

  /**
   * O cliente só mexe no valor entregue quando quer troco. O interruptor
   * existe porque um campo vazio significaria "paga o exato" e "não pensou no
   * assunto" ao mesmo tempo, e o pedido não teria como registrar qual dos dois
   * foi.
   */
  const [precisaTroco, setPrecisaTroco] = useState(false);
  const [valorEntregue, setValorEntregue] = useState('');

  /**
   * O número que vai para a cotação e para o pedido. Vem do texto digitado com
   * vírgula trocada por ponto, que é como o resto das telas do projeto trata
   * dinheiro. Vazio vira `undefined`, nunca `0`: zero é um valor declarado -
   * e recusado, porque é menor que qualquer total - enquanto `undefined` é
   * "não informado", que é o caso normal de quem paga o exato.
   */
  const valorEntregueNumero = useMemo(() => {
    const limpo = valorEntregue.replace(',', '.').trim();
    if (!limpo) return undefined;
    const n = Number(limpo);
    return Number.isFinite(n) ? n : undefined;
  }, [valorEntregue]);
  const [enviando, setEnviando] = useState(false);
  const [pedidoCriado, setPedidoCriado] = useState(false);
  // Modal para escolher modo de checkout: rápido (sem cadastro) ou conta
  // Modal de escolha de checkout: 'rapido' | 'conta' | null
  const [modoCheckout, setModoCheckout] = useState<'rapido' | 'conta' | null>(null);
  // Pedido já criado e ainda não cobrado por cartão. A cobrança acontece por
  // cima dele e nunca antes: quem desiste no meio do cartão deixa um pedido
  // registrado em vez de um carrinho que o servidor nem chegou a ver.
  const [pedidoCartao, setPedidoCartao] = useState<Pedido | null>(null);
  const [etapaCartao, setEtapaCartao] = useState<'form' | null>(null);
  const [carregandoSdkCartao, setCarregandoSdkCartao] = useState(false);
  const [falhaSdkCartao, setFalhaSdkCartao] = useState(false);
  const [cobrandoCartao, setCobrandoCartao] = useState(false);
  const [erroCartao, setErroCartao] = useState<string | null>(null);
  const [tentativaSdkCartao, setTentativaSdkCartao] = useState(0);
  // Formulário do cartão inline (no drawer do carrinho)
  const [formularioCartaoInline, setFormularioCartaoInline] = useState<unknown>(null);
  const [montandoCartaoInline, setMontandoCartaoInline] = useState(false);
  const [buscandoCEP, setBuscandoCEP] = useState(false);
  const [erroCEP, setErroCEP] = useState<string | null>(null);
  const [freteCep, setFreteCep] = useState('');
  const [simulandoFrete, setSimulandoFrete] = useState(false);
  const [freteSimulado, setFreteSimulado] = useState<{ disponivel: boolean; distanciaKm?: number; valorFrete?: number; valorIdaVolta?: number; mensagem: string } | null>(null);
  const [produtoDetalhe, setProdutoDetalhe] = useState<Produto | null>(null);
  const [abaDetalheProduto, setAbaDetalheProduto] = useState('especificacoes');
  const [qtdDetalhe, setQtdDetalhe] = useState(1);
  const [vista, setVista] = useState<'catalogo' | 'produto' | 'carrinho'>('catalogo');
  const [menuFiltros, setMenuFiltros] = useState(false);
  const [menuLateral, setMenuLateral] = useState(false);
  const [sidebarExpandida, setSidebarExpandida] = useState(true);
  const [carrinhoDrawer, setCarrinhoDrawer] = useState(false);
const [categoriaFiltrada, setCategoriaFiltrada] = useState<number | null>(null);
const [departamentoFiltrado, setDepartamentoFiltrado] = useState<number | null>(null);
const [marcaFiltradaId, setMarcaFiltradaId] = useState<number | null>(null);
const [opacidadeNav, setOpacidadeNav] = useState(0);
const [contaAberta, setContaAberta] = useState(false);
const [cpfAcesso, setCpfAcesso] = useState('');
const [acessado, setAcessado] = useState(false);
const [clienteAcesso, setClienteAcesso] = useState<Cliente | null>(null);
const [pedidosAcesso, setPedidosAcesso] = useState<Pedido[]>([]);
const [buscandoAcesso, setBuscandoAcesso] = useState(false);
const [erroAcesso, setErroAcesso] = useState('');
const [pedidoAberto, setPedidoAberto] = useState<number | null>(null);
const [cpfAcessado, setCpfAcessado] = useState('');
const [codigoCupom, setCodigoCupom] = useState('');
/** Cupom confirmado pelo botão. Só este entra na cotação, para não recalcular a cada tecla digitada. */
const [cupomAplicado, setCupomAplicado] = useState('');
const [aplicandoCupom, setAplicandoCupom] = useState(false);
const [erroCupom, setErroCupom] = useState('');
/**
 * Totais calculados pelo servidor. Enquanto `carregandoCotacao` for verdadeiro, a
 * soma local aparece como valor provisório, para o total nunca "travar" sem
 * explicação. A cobrança, essa, é sempre a do servidor.
 */
const [cotacao, setCotacao] = useState<Cotacao | null>(null);
const [carregandoCotacao, setCarregandoCotacao] = useState(false);
const [erroCotacao, setErroCotacao] = useState('');
/**
 * Frete que o servidor se recusou a calcular. Diferente de `erroCotacao` — que
 * também recebe "cupom inválido", algo que o cliente resolve tirando o cupom —
 * este aqui não tem contorno: sem frete conhecido não há o que cobrar, e a
 * vitrine precisa dizer isso em vez de deixar o cliente descobrir na hora de
 * finalizar.
 */
const [freteBloqueado, setFreteBloqueado] = useState(false);
const salvarCarrinhoRef = useRef<number | null>(null);
  const tickerRef = useRef<HTMLDivElement | null>(null);

  const carrosselRef = useRef<HTMLDivElement>(null);
  const config = useSistemaStore((state) => state.config);
  // Capacidade do servidor (existe credencial de cobrança no .env). Vem
  // separado de config porque não é a loja quem decide.
  const cartaoServidor = useSistemaStore((state) => state.cartaoDisponivel);
  const carregadaConfig = useSistemaStore((state) => state.carregada);
  // Cartão só é opção quando a loja quer, o servidor consegue e existe chave
  // pública para montar o formulário. Falhando qualquer uma das três, a opção
  // não aparece na lista — aparecer e estourar na hora de pagar é o pior
  // lugar para o comprador descobrir.
  const cartaoOferecido =
    config.pagamentoCartaoAtivo === true &&
    cartaoServidor === true &&
    (config.mercadoPagoPublicKey ?? '').trim().length > 0;
  // tipoRota vem da config da loja (freteIdaEVoltaAtivo), não é escolha do cliente
  const tipoRota = config.freteIdaEVoltaAtivo && tipoEntrega === 'Entrega' ? 'IdaEVolta' : 'Ida';
  const design = DESIGNS_ECOMMERCE[config.designEcommerce] ?? DESIGNS_ECOMMERCE.claro;
  const ds = design.estilos;
  const isWild = config.designEcommerce === 'wild';
  const headerOffsetClasse = isWild ? 'pt-32 sm:pt-36' : 'pt-36 sm:pt-28';
  const navAlpha = Math.min(1, ds.navAlphaMin + (vista === 'catalogo' ? opacidadeNav : 1) * ds.navAlphaMax);
  
  // Theme Variables
  const primaryBg = 'bg-primary text-primary-foreground hover:bg-primary/90';
  const primaryBorderActive = 'border-primary bg-primary text-primary-foreground';

  const handleBuscarCEP = async () => {
    const limpo = solicitante.cep.replace(/\D/g, '');
    if (limpo.length !== 8) {
      setErroCEP('CEP deve ter 8 dígitos');
      return;
    }
    setErroCEP(null);
    setBuscandoCEP(true);
    const resultado = await buscarCEP(limpo);
    if (resultado) {
      setSolicitante(f => ({
        ...f,
        logradouro: resultado.logradouro || f.logradouro,
        complemento: resultado.complemento || f.complemento,
        bairro: resultado.bairro || f.bairro,
        cidade: resultado.cidade || f.cidade,
        estado: resultado.estado || f.estado,
      }));
    } else {
      setErroCEP('Não foi possível encontrar o endereço para este CEP');
    }
    setBuscandoCEP(false);
  };

  // Envolvida em useCallback porque depende de tipoRota: sem isso, trocar entre
  // "só ida" e "ida e volta" manteria o valor antigo do frete na tela.
  const chamarSimularFrete = useCallback(async (cepRaw: string) => {
    const cep = cepRaw.replace(/\D/g, '');
    if (cep.length !== 8) {
      setFreteSimulado({ disponivel: false, mensagem: 'Informe um CEP de 8 dígitos.' });
      return;
    }
    setSimulandoFrete(true);
    setFreteSimulado(null);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/simular-frete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders() },
        body: JSON.stringify({ cep, tipoRota }),
      });
      const data = await resp.json();
      setFreteSimulado(data);
    } catch {
      setFreteSimulado({ disponivel: false, mensagem: 'Não foi possível calcular o frete agora.' });
    }
    setSimulandoFrete(false);
  }, [tipoRota]);

  useEffect(() => {
    if (!config.freteAtivo || tipoEntrega !== 'Entrega') {
      setFreteSimulado(null);
      return;
    }
    if (vista !== 'carrinho') return;
    const cep = (solicitante.cep || '').replace(/\D/g, '');
    if (cep.length === 8) chamarSimularFrete(solicitante.cep);
    else setFreteSimulado(null);
  }, [solicitante.cep, tipoEntrega, config.freteAtivo, vista, chamarSimularFrete]);

  const carregar = async () => {
    setCarregando(true);
    const [produtos, cats, deps, promos, bannes] = await Promise.all([
      produtoService.getCatalogo(),
      categoriaService.getCategorias(),
      departamentoService.getDepartamentos(),
      promocaoService.getAtivas(),
      bannerService.getAtivos(),
    ]);
    setTodasDepartamentos(deps);
    setPromosAtivas(promos);
    setBanners(bannes);

    const map = new Map<number, CategoriaComProdutos>();
    const semCategoria: Produto[] = [];

    for (const p of produtos) {
      if (p.categoria) {
        if (!map.has(p.categoria.id)) {
          map.set(p.categoria.id, { categoria: p.categoria, grupos: [] });
        }
        const entry = map.get(p.categoria.id)!;
        const chave = `${p.subCategoria?.id ?? 0}-${p.marca?.id ?? 0}`;
        let grupo = entry.grupos.find(g => `${g.subCategoria?.id ?? 0}-${g.marca?.id ?? 0}` === chave);
        if (!grupo) {
          grupo = { marca: p.marca ?? null, subCategoria: p.subCategoria ?? null, produtos: [] };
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
        grupos: [{ marca: null, subCategoria: null, produtos: semCategoria }],
      });
    }

    const posicao = new Map(cats.map((c, i) => [c.id, i]));
    lista.sort((a, b) => (posicao.get(a.categoria.id) ?? 999) - (posicao.get(b.categoria.id) ?? 999));

    setCategorias(lista);
    if (lista.length > 0 && categoriaAberta === null) {
      setCategoriaAberta(lista[0].categoria.id);
    }
    setCarregando(false);
  };

  useEffect(() => { carregar(); }, []);

  const normalizar = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const [searchParams] = useSearchParams();
  const aplicadoRedirect = useRef(false);

  useEffect(() => {
    if (aplicadoRedirect.current || carregando || categorias.length === 0) return;
    aplicadoRedirect.current = true;
    const todos = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos));
    const paramOferta = searchParams.get('oferta');
    const paramCat = searchParams.get('cat');
    const paramProduto = searchParams.get('produto');
    if (paramOferta === '1') {
      const el = document.getElementById('wild-ofertas') ?? document.getElementById('promocoes');
      if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 80);
      return;
    }
    if (paramCat) {
      const alvo = categorias.find(c => normalizar(c.categoria.nome) === normalizar(paramCat))
        ?? categorias.find(c => normalizar(c.categoria.nome).includes(normalizar(paramCat)));
      if (alvo) {
        setCategoriaFiltrada(alvo.categoria.id);
        setMenuFiltros(false);
        setTimeout(() => {
          const el = document.getElementById(`cat-${alvo.categoria.id}`);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
      return;
    }
    if (paramProduto) {
      const alvo = todos.find(p => normalizar(p.nome) === normalizar(paramProduto))
        ?? todos.find(p => normalizar(p.nome).includes(normalizar(paramProduto)));
      if (alvo) {
        setQtdDetalhe(qtdNoCarrinho(alvo.id) || 1);
        setProdutoDetalhe(alvo);
        setVista('produto');
      }
    }
  }, [carregando, categorias, searchParams]);

  const marcas = [...new Map(
    categorias
      .flatMap(c => c.grupos.flatMap(g => g.produtos.map(p => p.marca).filter((m): m is Marca => !!m)))
      .map(m => [m.id, m])
  ).values()];

  const marcaFiltrada = filtro.trim()
    ? marcas.find(m => normalizar(m.nome).includes(normalizar(filtro))) ?? null
    : null;

  const produtoFiltrado = (p: Produto) => {
    if (categoriaFiltrada !== null && p.categoriaId !== categoriaFiltrada) return false;
    if (marcaFiltradaId !== null && p.marcaId !== marcaFiltradaId) return false;
    if (!filtro) return true;
    const t = normalizar(filtro);
    return normalizar(p.nome).includes(t) || normalizar(p.marca?.nome ?? '').includes(t);
  };

  const TAXA_EMBALAGEM = 2;

  const temTaxaEmbalagem = (produto: Produto | undefined, qtd: number) =>
    !!produto && produto.unidadeVenda?.toUpperCase() === 'KG' && qtd === 1;

  const totalTaxaEmbalagem = useMemo(() =>
    [...carrinho.entries()].reduce((acc, [id, qtd]) => {
      const p = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).find(x => x.id === id);
      return acc + (temTaxaEmbalagem(p, qtd) ? TAXA_EMBALAGEM : 0);
    }, 0),
  [carrinho, categorias]);

  const setQtdCarrinho = (produtoId: number, quantidade: number) => {
    setCarrinho(prev => {
      const next = new Map(prev);
      if (quantidade <= 0) next.delete(produtoId);
      else next.set(produtoId, quantidade);
      return next;
    });
  };

  const qtdNoCarrinho = (produtoId: number) => carrinho.get(produtoId) ?? 0;
  const totalItensCarrinho = carrinho.size;
  const limparCarrinho = () => setCarrinho(new Map());

  const promoPorProduto = useMemo(() => {
    const map: Record<number, PromocaoAtiva> = {};
    for (const promo of promosAtivas) {
      for (const pp of promo.produtos) {
        if (!(pp.produtoId in map)) map[pp.produtoId] = promo;
      }
    }
    return map;
  }, [promosAtivas]);

  const precoComPromoProduto = useCallback(
    (produto: Produto, qtd: number) =>
      precoComPromo(precoPorQtd(produto, qtd), promoPorProduto[produto.id], produto.id),
    [promoPorProduto]
  );

  const abrirCarrinho = () => {
    if (config.tipoCarrinho === 'drawer') {
      setVista('catalogo');
      setCarrinhoDrawer(true);
    } else {
      setCarrinhoDrawer(false);
      setVista('carrinho');
    }
  };

  const produtosCarrinho = useMemo(
    () => [...carrinho.entries()]
      .map(([id, quantidade]) => ({
        produto: categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).find(x => x.id === id),
        quantidade,
      }))
      .filter((i): i is { produto: Produto; quantidade: number } => !!i.produto),
    [carrinho, categorias]
  );

  const valorTotalCarrinho = useMemo(
    () => produtosCarrinho.reduce((acc, i) => acc + precoComPromoProduto(i.produto, i.quantidade) * i.quantidade, 0) + totalTaxaEmbalagem,
    [produtosCarrinho, totalTaxaEmbalagem, precoComPromoProduto]
  );

  const pesoTotalCarrinho = useMemo(
    () => produtosCarrinho.reduce((acc, i) => acc + (i.produto.pesoUnidade ?? 0) * i.quantidade, 0),
    [produtosCarrinho]
  );

  const valorFreteProdutos = useMemo(
    () => produtosCarrinho.reduce((acc, i) => acc + (i.produto.valorFrete ?? 0) * i.quantidade, 0),
    [produtosCarrinho]
  );

  const freteTotal = useMemo(() => {
    if (!config.freteAtivo || tipoEntrega !== 'Entrega' || !freteSimulado?.disponivel) return 0;
    return (freteSimulado.valorFrete ?? 0) + valorFreteProdutos;
  }, [config.freteAtivo, tipoEntrega, freteSimulado, valorFreteProdutos]);

  /**
   * Totais da tela. Enquanto a cotação não chega (ou se falhou), vale a soma local
   * como provisório. Assim que o servidor responde, os números passam a ser
   * exatamente os que serão cobrados — inclusive preço, promoção e frete.
   */
  const totais = useMemo(
    () =>
      calcularTotais({
        cotacao,
        valorTotalCarrinho,
        totalTaxaEmbalagem,
        freteTotal,
        carregandoCotacao,
      }),
    [cotacao, valorTotalCarrinho, totalTaxaEmbalagem, freteTotal, carregandoCotacao]
  );

  const valorTotalComFrete = totais.total;

  const marcasSugestao: Sugestao[] = marcas.map(m => ({ rotulo: m.nome, subRotulo: 'Marca' }));

  const sugestoes: Sugestao[] = [
    ...marcasSugestao,
    ...categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).map(p => ({ rotulo: p.nome, subRotulo: p.estoque <= 0 ? 'Esgotado' : p.categoria?.nome })),
  ];

  const categoriasFiltradas = categorias
    .map(({ categoria, grupos }) => ({
      categoria,
      grupos: grupos
        .map(g => ({
          ...g,
          produtos: g.produtos
            .filter(produtoFiltrado)
            .sort((a, b) => (a.estoque > 0 ? 0 : 1) - (b.estoque > 0 ? 0 : 1)),
        }))
        .filter(g => g.produtos.length > 0),
    }))
    .filter(c => c.grupos.length > 0)
    .filter(c => departamentoFiltrado == null || c.categoria.departamentoId === departamentoFiltrado);

  const produtosDestaque = useMemo(() => {
    const todos = categorias
      .flatMap(c => c.grupos.flatMap(g => g.produtos))
      .filter(p => produtoImagemUrl(p) && p.ativo);
    const poolBase = todos.filter(p => p.destaque);
    const pools = new Map<number, Produto[]>();
    for (const p of poolBase) {
      const key = p.marca?.id ?? 0;
      if (!pools.has(key)) pools.set(key, []);
      pools.get(key)!.push(p);
    }
    const listas = [...pools.values()];
    const resultado: Produto[] = [];
    let adicionou = true;
    while (adicionou && resultado.length < 12) {
      adicionou = false;
      for (const lista of listas) {
        if (resultado.length >= 12) break;
        if (lista.length > 0) {
          resultado.push(lista.shift()!);
          adicionou = true;
        }
      }
    }
    return resultado;
  }, [categorias]);

  const produtosPromo = useMemo(
    () => categorias
      .flatMap(c => c.grupos.flatMap(g => g.produtos))
      .filter(p => p.ativo && promoPorProduto[p.id]),
    [categorias, promoPorProduto]
  );

  const rolarCarrossel = (direcao: number) => {
    const el = carrosselRef.current;
    if (!el) return;
    el.scrollBy({ left: direcao * el.clientWidth * 0.8, behavior: 'smooth' });
  };

  useEffect(() => {
    const onScroll = () => {
      const t = tickerRef.current;
      if (!t) return;
      const bottom = t.getBoundingClientRect().bottom;
      setOpacidadeNav(Math.min(1, Math.max(0, (t.offsetHeight - bottom) / t.offsetHeight)));
    };
    let container: HTMLElement | null = tickerRef.current?.parentElement ?? null;
    while (container) {
      const oy = window.getComputedStyle(container).overflowY;
      if (oy === 'auto' || oy === 'scroll') break;
      container = container.parentElement;
    }
    if (container) container.style.overscrollBehaviorY = 'contain';
    const ehScrollavel = (el: Element): boolean => {
      const oy = window.getComputedStyle(el).overflowY;
      return (oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1;
    };
    const targetEmScrollavelInterno = (alvo: EventTarget | null): boolean => {
      let el: Element | null = alvo instanceof Element ? alvo : null;
      while (el && el !== container) {
        if (ehScrollavel(el)) return true;
        el = el.parentElement;
      }
      return false;
    };
    let touchInicio: number | null = null;
    const onTouchStart = (e: TouchEvent) => {
      touchInicio = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!container || container.scrollTop > 0 || touchInicio == null) return;
      if (targetEmScrollavelInterno(e.target)) return;
      const y = e.touches[0]?.clientY ?? 0;
      if (y - touchInicio > 0) e.preventDefault();
    };
    const onWheel = (e: WheelEvent) => {
      if (!container || container.scrollTop > 0 || e.deltaY >= 0) return;
      if (targetEmScrollavelInterno(e.target)) return;
      e.preventDefault();
    };
    onScroll();
    container?.addEventListener('scroll', onScroll, { passive: true });
    container?.addEventListener('wheel', onWheel, { passive: false });
    container?.addEventListener('touchstart', onTouchStart, { passive: true });
    container?.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      container?.removeEventListener('scroll', onScroll);
      container?.removeEventListener('wheel', onWheel);
      container?.removeEventListener('touchstart', onTouchStart);
      container?.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('scroll', onScroll, { capture: true });
    };
  }, []);

  const scrollParaCatalogo = () => {
    const primeira = categoriasFiltradas[0];
    if (!primeira) return;
    const el = document.getElementById(`cat-${primeira.categoria.id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const buscarECatalogo = () => {
    if (vista !== 'catalogo') {
      setVista('catalogo');
      setTimeout(scrollParaCatalogo, 60);
    } else {
      scrollParaCatalogo();
    }
  };

  const aplicarFiltroCategoria = (id: number | null) => {
    setCategoriaFiltrada(id);
    setMenuFiltros(false);
    setTimeout(() => {
      const alvo = id ?? categorias[0]?.categoria.id;
      if (alvo === undefined) return;
      const el = document.getElementById(`cat-${alvo}`);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const aplicarFiltroDepartamento = (id: number | null) => {
    setDepartamentoFiltrado(id);
    setCategoriaFiltrada(null);
    setMenuFiltros(false);
    setTimeout(() => {
      const alvo = id != null
        ? categorias.find(c => c.categoria.departamentoId === id)?.categoria.id
        : categorias[0]?.categoria.id;
      if (alvo === undefined) return;
      const el = document.getElementById(`cat-${alvo}`);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 60);
  };

  const aplicarFiltroMarca = (id: number | null) => {
    setMarcaFiltradaId(id);
    setMenuFiltros(false);
    setTimeout(() => {
      const alvo = categoriaFiltrada ?? categorias[0]?.categoria.id;
      if (alvo === undefined) return;
      const el = document.getElementById(`cat-${alvo}`);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

  const qtdFiltrosAtivos = (categoriaFiltrada !== null ? 1 : 0) + (marcaFiltradaId !== null ? 1 : 0);

  const nomeDepartamento = (id: number | null | undefined) => todasDepartamentos.find(d => d.id === id)?.nome;

  const abrirDetalhe = (p: Produto) => {
    setQtdDetalhe(qtdNoCarrinho(p.id) || 1);
    setProdutoDetalhe(p);
    setVista('produto');
  };

  const bannersCarrossel = banners.filter(b => b.posicao === 'carrossel' || b.posicao === 'ambos');
  const bannersSecao = banners.filter(b => b.posicao === 'secao' || b.posicao === 'ambos');

  const aoClicarBanner = (b: Banner) => {
    if (b.linkTipo === 'produto') {
      const id = Number(b.linkValor);
      const p = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).find(x => x.id === id);
      if (p) {
        setVista('catalogo');
        setTimeout(() => abrirDetalhe(p), 0);
      }
    } else if (b.linkTipo === 'categoria') {
      const id = Number(b.linkValor);
      setVista('catalogo');
      setTimeout(() => aplicarFiltroCategoria(id || null), 60);
    } else if (b.linkTipo === 'departamento') {
      const id = Number(b.linkValor);
      setVista('catalogo');
      setTimeout(() => aplicarFiltroDepartamento(id || null), 60);
    } else if (b.linkTipo === 'externo' && b.linkValor) {
      // Só http(s): link de banner com "javascript:" executaria script.
      const destino = urlSegura(b.linkValor);
      if (destino) window.open(destino, '_blank', 'noopener,noreferrer');
    }
  };

  const adicionarDoDetalhe = () => {
    if (!produtoDetalhe || produtoDetalhe.estoque <= 0) return;
    setCarrinho(prev => {
      const atual = prev.get(produtoDetalhe.id) ?? 0;
      const proximo = Math.min(produtoDetalhe.estoque, atual + qtdDetalhe);
      return new Map(prev).set(produtoDetalhe.id, proximo);
    });
    setProdutoDetalhe(null);
    setVista('catalogo');
  };

  const finalizarPedido = async () => {
    if (!solicitante.nome.trim() || !solicitante.cpfCnpj.replace(/\D/g, '') || carrinho.size === 0) return;
    if (tipoEntrega === 'Entrega' && !solicitante.logradouro.trim()) return;

    const ehCartao = pagamento === 'Cartão de Crédito' || pagamento === 'Cartão de Débito';
    console.log('[finalizarPedido] ehCartao:', ehCartao, 'formularioCartaoInline:', formularioCartaoInline, 'cartaoOferecido:', cartaoOferecido);

    // Se for cartão, primeiro obtém o token do formulário inline
    let tokenCartao: string | undefined;
    let parcelas: number | undefined;
    let formaProvedor: string | undefined;

    if (ehCartao) {
      if (!formularioCartaoInline) {
        setErroCartao('Formulário do cartão ainda não carregou. Aguarde um momento.');
        return;
      }
      setEnviando(true);
      setErroCartao(null);
      try {
        // @ts-expect-error — API do MP.js
        const formData = formularioCartaoInline?.getCardFormData?.();
        if (!formData?.token) {
          setErroCartao('Confira os dados do cartão e tente novamente.');
          setEnviando(false);
          return;
        }
        tokenCartao = formData.token;
        parcelas = formData.installments ? Number(formData.installments) : undefined;
        formaProvedor = formData.payment_method_id;
      } catch {
        setErroCartao('Erro ao ler dados do cartão. Tente novamente.');
        setEnviando(false);
        return;
      }
    } else {
      setEnviando(true);
    }

    // Só produto e quantidade vão no pedido. Preço, frete, desconto e total são
    // recalculados pelo servidor — mandar esses campos aqui permitiria enviar
    // qualquer valor.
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
      tipoEntrega,
      tipoRota,
      pagamento: pagamento || undefined,
      itens,
      codigoCupom: cupomAplicado || undefined,
      valorRecebido: precisaTroco ? valorEntregueNumero : undefined,
    });
    setEnviando(false);
    if (!pedido) return;

    // Se for cartão, cobra usando o token obtido
    if (ehCartao && tokenCartao) {
      setCobrandoCartao(true);
      setErroCartao(null);
      const r = await cobrar(pedido.id, {
        tokenCartao,
        formaProvedor,
        parcelas: Number.isFinite(parcelas!) && parcelas! > 0 ? parcelas : undefined,
      });
      setCobrandoCartao(false);
      if (r.ok) {
        // Sucesso - limpa formulário e mostra sucesso
        try { (formularioCartaoInline as { destroy?: () => void })?.destroy?.(); } catch { }
        setFormularioCartaoInline(null);
        setPedidoCriado(true);
        setSolicitante(solicitanteDeCliente(clienteAcesso));
        setTipoEntrega('Entrega');
        setPagamento('');
        setPrecisaTroco(false);
        setValorEntregue('');
        setCodigoCupom('');
        setCupomAplicado('');
        setErroCupom('');
        setCotacao(null);
        limparCarrinho();
        if (cpfAcessado) carrinhoService.limparCarrinho(cpfAcessado);
        return;
      }
      setErroCartao(r.mensagem);
      return;
    }

    setPedidoCriado(true);
    setSolicitante(solicitanteDeCliente(clienteAcesso));
    setTipoEntrega('Entrega');
    setPagamento('');
    setPrecisaTroco(false);
    setValorEntregue('');
    setCodigoCupom('');
    setCupomAplicado('');
    setErroCupom('');
    setCotacao(null);
    limparCarrinho();
    if (cpfAcessado) carrinhoService.limparCarrinho(cpfAcessado);
  };

  // --- Pagamento com cartão (overlay) ---

  /** Carrega o SDK do Mercado Pago (js/v2) sob demanda. */
  const carregarSdkCartao = async (): Promise<void> => {
    if (typeof window !== 'undefined' && (window as unknown as { MercadoPago?: unknown }).MercadoPago) return;
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('Não foi possível carregar o provedor de pagamento.'));
      };
      document.head.appendChild(script);
    });
  };

  /** Fecha a etapa de cartão sem cobrar (voltar / pagar depois). */
  const fecharEtapaCartao = () => {
    setEtapaCartao(null);
    setPedidoCartao(null);
    setErroCartao(null);
    setFalhaSdkCartao(false);
    setPedidoCriado(true); // mostra tela de sucesso com aviso de "pagar depois"
  };

  /** Envia o token do MP para o servidor cobrar. */
  const cobrarCartao = async (dados: { token: string; installments?: number; payment_method_id?: string; issuer_id?: string }) => {
    if (!pedidoCartao) return;
    setCobrandoCartao(true);
    setErroCartao(null);
    const parcelas = Number(dados.installments);
    const r = await cobrar(pedidoCartao.id, {
      tokenCartao: dados.token,
      formaProvedor: dados.payment_method_id,
      parcelas: Number.isFinite(parcelas) && parcelas > 0 ? parcelas : undefined,
    });
    setCobrandoCartao(false);
    if (r.ok) {
      setEtapaCartao(null);
      setPedidoCartao(null);
      setPedidoCriado(true); // sucesso
      return;
    }
    setErroCartao(r.mensagem);
  };

  /**
   * Efeito que monta o formulário do cartão (MP.js CardForm) quando a etapa abre.
   * O SDK substitui os inputs por iframes hospedados pelo provedor.
   */
  useEffect(() => {
    if (etapaCartao !== 'form' || !pedidoCartao || !cartaoOferecido) return;

    let cancelado = false;
    let formulario: unknown = null;

    const montar = async () => {
      try {
        await carregarSdkCartao();
        if (cancelado) return;
        const Sdk = (window as unknown as { MercadoPago?: new (key: string, options?: { locale?: string }) => unknown }).MercadoPago;
        if (!Sdk) throw new Error('SDK não disponível');

        const mp = new Sdk(config.mercadoPagoPublicKey, { locale: 'pt-BR' });
        // @ts-expect-error — tipagem dinâmica do MP.js v2
        formulario = mp.cardForm({
          amount: pedidoCartao.valorFinal.toFixed(2),
          autoMount: true,
          form: {
            id: 'form-cartao',
            cardholderName: { id: 'cartao-titular', placeholder: 'Nome impresso no cartão' },
            cardholderEmail: { id: 'cartao-email', placeholder: 'E-mail para o comprovante' },
            cardNumber: { id: 'cartao-numero', placeholder: 'Número do cartão' },
            cardExpiration: { id: 'cartao-validade', placeholder: 'MM/AA' },
            securityCode: { id: 'cartao-cvv', placeholder: 'CVV' },
            installments: { id: 'cartao-parcelas', placeholder: 'Parcelas' },
            identificationType: { id: 'cartao-tipo-documento', placeholder: 'CPF/CNPJ' },
            identificationNumber: { id: 'cartao-documento', placeholder: 'Número do documento' },
          },
          callbacks: {
            onSubmit: (evento: { preventDefault: () => void }) => {
              evento.preventDefault();
              // @ts-expect-error — API do MP.js
              const formData = formulario?.getCardFormData?.();
              if (!formData?.token) {
                setErroCartao('Confira os dados do cartão e tente novamente.');
                return;
              }
              void cobrarCartao(formData);
            },
            onReady: () => { if (!cancelado) setCarregandoSdkCartao(false); },
            onError: (erros: Array<{ message?: string }>) => {
              if (cancelado) return;
              const primeiro = Array.isArray(erros) ? erros[0] : undefined;
              setErroCartao(primeiro?.message || 'Não foi possível ler os dados do cartão.');
            },
          },
        });

        if (!cancelado) setCarregandoSdkCartao(false);
      } catch {
        if (cancelado) return;
        setCarregandoSdkCartao(false);
        setFalhaSdkCartao(true);
      }
    };

    void montar();

    return () => {
      cancelado = true;
      try { (formulario as { destroy?: () => void })?.destroy?.(); } catch { /* SDK já descarregado */ }
    };
    // `tentativaSdkCartao` força remontagem ao clicar "tentar de novo"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etapaCartao, pedidoCartao, cartaoOferecido, config.mercadoPagoPublicKey, tentativaSdkCartao]);

  // --- Formulário de cartão inline (no drawer do carrinho) ---
  useEffect(() => {
    const ehCartao = pagamento === 'Cartão de Crédito' || pagamento === 'Cartão de Débito';
    if (!ehCartao || !cartaoOferecido) {
      // Limpa o formulário se não for mais cartão
      try { (formularioCartaoInline as { destroy?: () => void })?.destroy?.(); } catch { }
      setFormularioCartaoInline(null);
      return;
    }

    let cancelado = false;
    let formulario: unknown = null;

    const montar = async () => {
      try {
        setMontandoCartaoInline(true);
        setErroCartao(null);
        await carregarSdkCartao();
        if (cancelado) return;
        const Sdk = (window as unknown as { MercadoPago?: new (key: string, options?: { locale?: string }) => unknown }).MercadoPago;
        if (!Sdk) throw new Error('SDK não disponível');

        const mp = new Sdk(config.mercadoPagoPublicKey, { locale: 'pt-BR' });
        // @ts-expect-error — tipagem dinâmica do MP.js v2
        formulario = mp.cardForm({
          amount: cotacao?.valorFinal?.toFixed(2) || valorTotalCarrinho.toFixed(2),
          autoMount: true,
          form: {
            id: 'form-cartao-inline',
            cardholderName: { id: 'cartao-titular-inline', placeholder: 'Nome impresso no cartão' },
            cardholderEmail: { id: 'cartao-email-inline', placeholder: 'E-mail para o comprovante' },
            cardNumber: { id: 'cartao-numero-inline', placeholder: 'Número do cartão' },
            cardExpiration: { id: 'cartao-validade-inline', placeholder: 'MM/AA' },
            securityCode: { id: 'cartao-cvv-inline', placeholder: 'CVV' },
            installments: { id: 'cartao-parcelas-inline', placeholder: 'Parcelas' },
            identificationType: { id: 'cartao-tipo-documento-inline', placeholder: 'CPF/CNPJ' },
            identificationNumber: { id: 'cartao-documento-inline', placeholder: 'Número do documento' },
          },
          callbacks: {
            onSubmit: (evento: { preventDefault: () => void }) => {
              evento.preventDefault();
              // O submit será feito via finalizarPedido
            },
            onReady: () => { if (!cancelado) setMontandoCartaoInline(false); },
            onError: (erros: Array<{ message?: string }>) => {
              if (cancelado) return;
              const primeiro = Array.isArray(erros) ? erros[0] : undefined;
              setErroCartao(primeiro?.message || 'Não foi possível ler os dados do cartão.');
            },
          },
        });

        setFormularioCartaoInline(formulario);
        if (!cancelado) setMontandoCartaoInline(false);
      } catch {
        if (cancelado) return;
        setMontandoCartaoInline(false);
        setFalhaSdkCartao(true);
      }
    };

    void montar();

    return () => {
      cancelado = true;
      try { (formulario as { destroy?: () => void })?.destroy?.(); } catch { }
      setFormularioCartaoInline(null);
    };
  }, [pagamento, cartaoOferecido, config.mercadoPagoPublicKey, cotacao?.valorFinal, valorTotalCarrinho]);

  const recotar = useCallback(async () => {
    if (carrinho.size === 0) {
      setCotacao(null);
      setFreteBloqueado(false);
      return;
    }
    // Só tenta cotar se tiver CEP válido (8 dígitos) ou se for retirada
    const cepLimpo = solicitante.cep.replace(/\D/g, '');
    if (tipoEntrega === 'Entrega' && cepLimpo.length !== 8) {
      setCotacao(null);
      setFreteBloqueado(false);
      setErroCotacao('');
      setCarregandoCotacao(false);
      return;
    }
    setCarregandoCotacao(true);
    setErroCotacao('');
    const resultado = await pedidoService.cotar({
      itens: [...carrinho.entries()].map(([produtoId, quantidade]) => ({ produtoId, quantidade })),
      tipoEntrega,
      tipoRota,
      cep: solicitante.cep,
      codigoCupom: cupomAplicado || undefined,
      cpfCnpj: solicitante.cpfCnpj || undefined,
      pagamento: pagamento || undefined,
      valorRecebido: precisaTroco ? valorEntregueNumero : undefined,
    });
    setCarregandoCotacao(false);
    if (resultado.ok) {
      setCotacao(resultado.cotacao);
      setFreteBloqueado(false);
    } else {
      setErroCotacao(resultado.mensagem);
      setCotacao(null);
      setFreteBloqueado(resultado.freteBloqueado);
    }
  }, [carrinho, tipoEntrega, tipoRota, solicitante.cep, solicitante.cpfCnpj, cupomAplicado, pagamento, precisaTroco, valorEntregueNumero]);

  // Recalcula sempre que o pedido muda. É o que garante que a tela e a cobrança
  // nunca divirjam.
  useEffect(() => {
    if (vista !== 'carrinho' && !carrinhoDrawer) return;
    const timer = setTimeout(() => { void recotar(); }, 250);
    return () => clearTimeout(timer);
  }, [recotar, vista, carrinhoDrawer]);

  const aplicarCupom = async () => {
    const codigo = codigoCupom.trim();
    if (!codigo) return;
    setAplicandoCupom(true);
    setErroCupom('');
    setCupomAplicado(codigo);
    setAplicandoCupom(false);
  };

  const removerCupom = () => {
    setCodigoCupom('');
    setCupomAplicado('');
    setErroCupom('');
  };

  // Quando o servidor recusa o cupom, a cotação volta sem desconto. A mensagem de
  // erro da cotação é exatamente o motivo da recusa.
  useEffect(() => {
    if (cupomAplicado && erroCotacao) setErroCupom(erroCotacao);
  }, [erroCotacao, cupomAplicado]);

  const solicitanteDeCliente = (c: Cliente | null) => ({
    nome: c?.razaoSocialNome || c?.nomeFantasia || '',
    telefone: c?.telefone || '',
    cpfCnpj: c?.cpfCnpj || '',
    cep: c?.cep || '',
    logradouro: c?.logradouro || '',
    numero: c?.numero || '',
    complemento: c?.complemento || '',
    bairro: c?.bairro || '',
    cidade: c?.cidade || '',
    estado: c?.estado || '',
  });

  const acessarConta = async () => {
    const limpo = cpfAcesso.replace(/\D/g, '');
    if (limpo.length < 11) {
      setErroAcesso('Informe um CPF ou CNPJ válido.');
      return;
    }
    setBuscandoAcesso(true);
    setErroAcesso('');
    const [cliente, pedidos, carrinhoSalvo] = await Promise.all([
      clienteService.buscarPorCpfCnpj(cpfAcesso),
      pedidoService.getPedidosPorCpf(cpfAcesso),
      carrinhoService.getCarrinho(cpfAcesso),
    ]);
    setBuscandoAcesso(false);
    if (!cliente && pedidos.length === 0) {
      setErroAcesso('Nenhum registro encontrado para este CPF/CNPJ.');
      return;
    }
    setClienteAcesso(cliente);
    setPedidosAcesso(pedidos);
    setPedidoAberto(null);
    setAcessado(true);
    setCpfAcessado(limpo);
    if (cliente) setSolicitante(solicitanteDeCliente(cliente));
    if (carrinhoSalvo.length > 0) {
      const todos = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos));
      const novo = new Map<number, number>();
      for (const item of carrinhoSalvo) {
        const produto = todos.find(p => p.id === item.produtoId);
        if (!produto) continue;
        const qtd = Math.min(item.quantidade, Math.max(produto.estoque, 0));
        if (qtd > 0) novo.set(item.produtoId, qtd);
      }
      setCarrinho(novo);
    }
  };

  const sairConta = () => {
    if (salvarCarrinhoRef.current) clearTimeout(salvarCarrinhoRef.current);
    setClienteAcesso(null);
    setPedidosAcesso([]);
    setCpfAcesso('');
    setErroAcesso('');
    setPedidoAberto(null);
    setAcessado(false);
    setCpfAcessado('');
    setCarrinho(new Map());
  };

  useEffect(() => {
    if (!acessado || !cpfAcessado) return;
    if (salvarCarrinhoRef.current) clearTimeout(salvarCarrinhoRef.current);
    salvarCarrinhoRef.current = window.setTimeout(() => {
      carrinhoService.salvarCarrinho(
        cpfAcessado,
        [...carrinho.entries()].map(([produtoId, quantidade]) => ({ produtoId, quantidade }))
      );
    }, 600);
    return () => {
      if (salvarCarrinhoRef.current) clearTimeout(salvarCarrinhoRef.current);
    };
  }, [carrinho, acessado, cpfAcessado]);

  if (!carregadaConfig) {
    return (
      <div className="min-h-screen bg-ecom-bg flex flex-col items-center justify-center gap-4">
        <Loader2 className="animate-spin text-primary" size={36} />
        <p className="text-sm text-ecom-muted">Carregando loja...</p>
      </div>
    );
  }

  return (
    <>
      <div className={`min-h-screen bg-ecom-bg transition-[padding] duration-300 ${config.tipoMenu === 'lateral' ? (sidebarExpandida ? 'md:pl-72' : 'md:pl-16') : ''}`}>
      
      {/* ── Sidebar lateral (recolhe / expande) ── */}
      {config.tipoMenu === 'lateral' && (
        <aside className={`hidden md:flex fixed left-0 top-0 bottom-0 z-30 flex-col bg-ecom-surface border-r border-ecom-border transition-[width] duration-300 ${sidebarExpandida ? 'w-72' : 'w-16'}`}>
          {sidebarExpandida ? (
            <>
              <div className={`flex items-center justify-between shrink-0 ${isWild ? 'h-8 px-3 bg-ecom-strong text-white' : 'px-5 py-4 bg-primary text-primary-foreground'}`}>
                <img src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)} alt={config.nomeEmpresa} className={`object-contain ${isWild ? 'h-6 w-auto max-w-[130px]' : 'h-9 w-auto max-w-[180px]'}`} />
                <button onClick={() => setSidebarExpandida(false)} title="Recolher" className={`p-1 rounded-full transition-colors shrink-0 ${isWild ? 'hover:bg-white/15' : 'hover:bg-white/10'}`}><ChevronLeft size={isWild ? 16 : 20} /></button>
              </div>
              <div className="flex-1 overflow-y-auto p-5">
                <div className="mb-5">
                  <SearchAutocomplete
                    placeholder="Buscar produtos..."
                    valor={filtro}
                    onChange={setFiltro}
                    sugestoes={sugestoes}
                    aoSelecionar={s => setFiltro(s.rotulo)}
                    classNameInput="w-full h-11 pl-10 pr-4 bg-ecom-card border border-primary rounded-full focus:outline-none text-sm transition-all"
                    onBuscar={buscarECatalogo}
                  />
                </div>
                <PainelFiltros
                  todasDepartamentos={todasDepartamentos}
                  marcas={marcas}
                  departamentoFiltrado={departamentoFiltrado}
                  filtroMarcaId={marcaFiltradaId}
                  aoSelecionarDepartamento={aplicarFiltroDepartamento}
                  aoSelecionarMarca={aplicarFiltroMarca}
                />
                <div className="mt-6 space-y-2">
                  <button
                    onClick={() => setContaAberta(true)}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-ecom-border bg-ecom-card hover:border-primary transition-colors text-ecom-text font-bold text-sm"
                  >
                    <User size={18} /> Minha Conta
                  </button>
                  <button
                    onClick={abrirCarrinho}
                    className="relative w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-ecom-border bg-ecom-card hover:border-primary transition-colors text-ecom-text font-bold text-sm"
                  >
                    <ShoppingCart size={18} /> Meu Carrinho
                    {totalItensCarrinho > 0 && (
                      <span className="ml-auto h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                        {totalItensCarrinho}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className={`flex flex-col items-center gap-3 ${isWild ? 'py-0' : 'py-4'}`}>
              {isWild ? (
                <div className="h-8 w-full shrink-0">
                  <button onClick={() => setSidebarExpandida(true)} title="Expandir menu" className="h-8 w-full flex items-center justify-center bg-ecom-strong text-white hover:bg-white/15 transition-colors">
                    <ChevronRight size={18} />
                  </button>
                </div>
              ) : (
                <button onClick={() => setSidebarExpandida(true)} title="Expandir menu" className="h-10 w-10 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors">
                  <ChevronRight size={18} />
                </button>
              )}
              <button onClick={() => setSidebarExpandida(true)} title="Buscar" className="h-10 w-10 flex items-center justify-center rounded-2xl border border-ecom-border bg-ecom-card text-ecom-text hover:border-primary transition-colors">
                <Search size={18} />
              </button>
              <button onClick={() => setSidebarExpandida(true)} title="Filtros" className={`relative h-10 w-10 flex items-center justify-center rounded-2xl border border-ecom-border bg-ecom-card text-ecom-text hover:border-primary transition-colors ${qtdFiltrosAtivos > 0 ? 'border-primary text-primary' : ''}`}>
                <SlidersHorizontal size={18} />
                {qtdFiltrosAtivos > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-0.5 bg-primary text-primary-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                    {qtdFiltrosAtivos}
                  </span>
                )}
              </button>
              <button onClick={() => setContaAberta(true)} title="Minha Conta" className="h-10 w-10 flex items-center justify-center rounded-2xl border border-ecom-border bg-ecom-card text-ecom-text hover:border-primary transition-colors">
                <User size={18} />
              </button>
              <button onClick={abrirCarrinho} title="Meu Carrinho" className="relative h-10 w-10 flex items-center justify-center rounded-2xl border border-ecom-border bg-ecom-card text-ecom-text hover:border-primary transition-colors">
                <ShoppingCart size={18} />
                {totalItensCarrinho > 0 && (
                  <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                    {totalItensCarrinho}
                  </span>
                )}
              </button>
            </div>
          )}
        </aside>
      )}

      {/* ── Nav fixa (dock / hamburguer / lateral) ── */}
      {isWild ? (
        <div className={`fixed top-0 right-0 z-40 transition-[left] duration-300 ${config.tipoMenu === 'lateral' ? (sidebarExpandida ? 'md:left-72' : 'md:left-16') : 'left-0'}`}>
          <div className="bg-ecom-strong text-white">
            <div className="max-w-7xl mx-auto px-4 h-8 flex items-center justify-center sm:justify-between gap-4 text-[11px] font-medium">
              <span className="hidden sm:flex items-center gap-1.5 truncate"><MapPin size={12} className="shrink-0 text-white/70" /> {config.endereco}</span>
              <span className="flex items-center gap-1.5"><Phone size={12} className="shrink-0 text-white/70" /> (81) 98859-3757 · Varejo & Atacado</span>
            </div>
          </div>
          <div
            className="border-b border-ecom-border backdrop-blur-xl"
            style={{
              backgroundColor: `rgba(255,255,255,0.98)`,
              backdropFilter: 'blur(20px) saturate(160%)',
              WebkitBackdropFilter: 'blur(20px) saturate(160%)',
            }}
          >
            <div className="max-w-7xl mx-auto px-4">
              <div className="flex items-center gap-3 sm:gap-5 h-14">
                <button onClick={() => setMenuLateral(true)} className="lg:hidden h-9 w-9 flex items-center justify-center rounded-full border border-ecom-strong/25 text-ecom-text hover:bg-ecom-strong/10 transition-colors shrink-0" title="Menu">
                  <Menu size={18} />
                </button>
                <button onClick={scrollParaCatalogo} className="flex items-center gap-2 shrink-0">
                  <span className={`flex items-center justify-center rounded-lg bg-ecom-strong shadow-sm shrink-0 overflow-hidden ${config.logoEhLogotipo ? 'h-12 px-2' : 'h-12 w-12'}`}>
                    <img src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)} alt={config.nomeEmpresa} className={`object-contain ${config.logoEhLogotipo ? 'h-10 w-auto max-w-40' : 'h-10 w-auto max-w-10'}`} />
                  </span>
                  {!config.logoEhLogotipo && (
                    <span className="hidden xl:inline font-heading font-black text-lg tracking-tight whitespace-nowrap" style={{ color: config.corPrincipal }}>{config.nomeEmpresa}</span>
                  )}
                </button>
                <div className="flex-1 flex justify-center px-1 sm:px-2 min-w-0">
                  <SearchAutocomplete
                    placeholder="Buscar produtos, categorias, marcas..."
                    valor={filtro}
                    onChange={setFiltro}
                    sugestoes={sugestoes}
                    aoSelecionar={s => setFiltro(s.rotulo)}
                    classNameInput="w-full max-w-xl h-10 pl-11 pr-4 bg-ecom-surface border border-transparent focus:border-ecom-strong/40 rounded-full focus:outline-none text-sm transition-all"
                    onBuscar={buscarECatalogo}
                  />
                </div>
                <button onClick={() => setContaAberta(true)} className={`hidden sm:flex items-center gap-2 h-10 px-3.5 rounded-full text-sm font-bold ${ds.navBtnConta} transition-colors shrink-0`}>
                  <User size={16} /> Conta
                </button>
                <button onClick={abrirCarrinho} className={`relative flex items-center gap-2 h-10 px-3.5 rounded-full text-sm font-bold ${ds.navBtnCarrinho} transition-colors shrink-0`}>
                  <ShoppingCart size={16} />
                  <span className="hidden md:inline">Carrinho</span>
                  {totalItensCarrinho > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 h-6 min-w-6 px-1.5 bg-ecom-warn text-ecom-warn-foreground text-[11px] font-black border-2 border-white rounded-full flex items-center justify-center">
                      {totalItensCarrinho}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className={`fixed top-0 right-0 z-40 px-3 sm:px-4 pt-3 transition-[left] duration-300 ${config.tipoMenu === 'lateral' ? (sidebarExpandida ? 'md:left-72' : 'md:left-16') : 'left-0'}`}>
          <div
            className="max-w-7xl mx-auto rounded-2xl sm:rounded-3xl transition-[background-color,backdrop-filter,border-color,box-shadow] duration-300"
            style={{
              backgroundColor: `rgba(${ds.navRgb},${navAlpha.toFixed(3)})`,
              backdropFilter: navAlpha > 0 ? 'blur(20px) saturate(160%)' : 'none',
              WebkitBackdropFilter: navAlpha > 0 ? 'blur(20px) saturate(160%)' : 'none',
              boxShadow: navAlpha >= 1 ? '0 10px 40px rgba(0,0,0,0.35)' : 'none',
            }}
          >
          <div className="px-4 py-3 sm:py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1 flex items-center justify-start gap-4 sm:gap-6">
                  {config.tipoMenu === 'dock' ? (
                    <>
                      <div className="hidden md:block w-44 lg:w-52">
                        <SearchAutocomplete
                          placeholder="Buscar..."
                          valor={filtro}
                          onChange={setFiltro}
                          sugestoes={sugestoes}
                          aoSelecionar={s => setFiltro(s.rotulo)}
                          classNameInput="h-10 pl-10 pr-4 bg-ecom-card border border-primary rounded-full focus:outline-none text-sm transition-all"
                          onBuscar={buscarECatalogo}
                        />
                      </div>
                      <button
                        onClick={() => setMenuFiltros(true)}
                        className={`flex items-center gap-2 h-10 px-4 rounded-full font-bold uppercase tracking-widest text-xs shadow-sm transition-colors ${qtdFiltrosAtivos > 0 ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-ecom-card text-primary hover:bg-primary/10'}`}
                      >
                        <SlidersHorizontal size={16} />
                        <span className="hidden sm:inline">Filtros</span>
                        {qtdFiltrosAtivos > 0 && (
                          <span className="h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                            {qtdFiltrosAtivos}
                          </span>
                        )}
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        if (config.tipoMenu === 'lateral' && window.innerWidth >= 768) {
                          setSidebarExpandida(v => !v);
                        } else {
                          setMenuLateral(true);
                        }
                      }}
                      title="Menu"
                      className={`${config.tipoMenu === 'lateral' ? 'md:hidden' : ''} h-10 w-10 flex items-center justify-center rounded-full ${ds.navBtnMenu} transition-colors ${qtdFiltrosAtivos > 0 ? 'ring-2 ring-primary' : ''}`}
                    >
                      {config.tipoMenu === 'hamburguer' ? <Menu size={18} /> : <LayoutGrid size={18} />}
                      {qtdFiltrosAtivos > 0 && (
                        <span className="absolute top-0 -right-1 h-4 min-w-4 px-0.5 bg-primary text-primary-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                          {qtdFiltrosAtivos}
                        </span>
                      )}
                    </button>
                  )}
                </div>
                {config.logoEhLogotipo ? (
                  <img src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)} alt={config.nomeEmpresa} className="h-10 sm:h-12 w-auto max-w-44 sm:max-w-60 object-contain drop-shadow-md" />
                ) : (
                  <h1 className="font-heading font-bold text-xl sm:text-2xl -mt-1 tracking-wide drop-shadow-md whitespace-nowrap" style={{ color: ds.navTexto }}>{config.nomeEmpresa}</h1>
                )}
                <div className="flex-1 flex items-center justify-end gap-2">
                  {config.tipoMenu === 'dock' && (
                    <>
                      <button
                        onClick={() => setContaAberta(true)}
                        title="Conta"
                        className={`h-10 w-10 flex items-center justify-center rounded-full ${ds.navBtnConta} transition-colors`}
                      >
                        <User size={18} />
                      </button>
                      <button
                        onClick={abrirCarrinho}
                        title="Carrinho"
                        className={`relative h-10 w-10 flex items-center justify-center rounded-full ${ds.navBtnCarrinho} transition-colors`}
                      >
                        <ShoppingCart size={18} />
                        {totalItensCarrinho > 0 && (
                          <span className="absolute -top-1 -right-1 h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                            {totalItensCarrinho}
                          </span>
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
              {config.tipoMenu === 'dock' && (
                <div className="md:hidden mt-3 flex gap-2">
                  <div className="flex-1">
                    <SearchAutocomplete
                      placeholder="Buscar..."
                      valor={filtro}
                      onChange={setFiltro}
                      sugestoes={sugestoes}
                      aoSelecionar={s => setFiltro(s.rotulo)}
                      classNameInput="w-full h-10 pl-10 pr-4 bg-ecom-card border border-primary rounded-full focus:outline-none text-sm transition-all"
                      onBuscar={buscarECatalogo}
                    />
                  </div>
                  <button
                    onClick={() => setMenuFiltros(true)}
                    className={`flex items-center justify-center gap-2 h-10 px-4 rounded-full font-bold uppercase tracking-widest text-xs shadow-sm transition-colors shrink-0 ${qtdFiltrosAtivos > 0 ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-ecom-card text-primary hover:bg-primary/10'}`}
                  >
                    <SlidersHorizontal size={16} />
                    {qtdFiltrosAtivos > 0 && (
                      <span className="h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                        {qtdFiltrosAtivos}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
          </div>
      )}

      {/* ── Slider lateral (hamburguer / lateral) — menu deslizante ── */}
      {menuLateral && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenuLateral(false)} />
          <div className="absolute left-0 top-0 h-full w-full max-w-sm bg-ecom-surface shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-primary-foreground">
              <h2 className="font-heading font-bold text-xl">Menu</h2>
              <button onClick={() => setMenuLateral(false)} className="p-2 rounded-full hover:bg-white/10 transition-colors"><X size={22} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <div className="mb-5">
                <SearchAutocomplete
                  placeholder="Buscar produtos..."
                  valor={filtro}
                  onChange={setFiltro}
                  sugestoes={sugestoes}
                  aoSelecionar={s => setFiltro(s.rotulo)}
                  classNameInput="w-full h-11 pl-10 pr-4 bg-ecom-card border border-primary rounded-full focus:outline-none text-sm transition-all"
                  onBuscar={() => { setMenuLateral(false); buscarECatalogo(); }}
                />
              </div>
              <PainelFiltros
                todasDepartamentos={todasDepartamentos}
                marcas={marcas}
                departamentoFiltrado={departamentoFiltrado}
                filtroMarcaId={marcaFiltradaId}
                aoSelecionarDepartamento={id => { aplicarFiltroDepartamento(id); setMenuLateral(false); }}
                aoSelecionarMarca={id => { setMarcaFiltradaId(id); setMenuLateral(false); }}
              />
              <div className="mt-6 space-y-2">
                <button
                  onClick={() => { setMenuLateral(false); setContaAberta(true); }}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-ecom-border bg-ecom-card hover:border-primary transition-colors text-ecom-text font-bold text-sm"
                >
                  <User size={18} /> Minha Conta
                </button>
                <button
                  onClick={() => { setMenuLateral(false); abrirCarrinho(); }}
                  className="relative w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-ecom-border bg-ecom-card hover:border-primary transition-colors text-ecom-text font-bold text-sm"
                >
                  <ShoppingCart size={18} /> Meu Carrinho
                  {totalItensCarrinho > 0 && (
                    <span className="ml-auto h-5 min-w-5 px-1 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                      {totalItensCarrinho}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {vista === 'produto' && produtoDetalhe ? (
        <div className={`min-h-screen pb-10 ${headerOffsetClasse}`}>
          <div className="max-w-7xl mx-auto px-4">
            <button
              onClick={() => { setProdutoDetalhe(null); setVista('catalogo'); }}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold transition-colors bg-primary hover:bg-primary/90 text-primary-foreground text-xs ${ds.botaoClasse}`}
            >
              <ArrowLeft size={16} /> Voltar
            </button>
          </div>
          <div className="max-w-7xl mx-auto px-4 py-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12">
              <div>
                <div className="aspect-square rounded-3xl bg-ecom-surface border border-ecom-border overflow-hidden flex items-center justify-center md:sticky md:top-24">
                  {produtoImagemUrl(produtoDetalhe) ? (
                    <img src={produtoImagemUrl(produtoDetalhe)} alt={produtoDetalhe.nome} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-ecom-muted text-xs font-bold uppercase tracking-widest">Sem foto</span>
                  )}
                </div>
              </div>
              <div className="flex flex-col">
                {produtoDetalhe.marca && (() => {
                  const logoEmpresa = marcaImagemUrl(produtoDetalhe.marca);
                  const corClaraEmpresa = corClara(produtoDetalhe.marca.cor);
                  return (
                    <div
                      className={`flex items-center gap-3 mb-5 rounded-xl px-4 py-3 border border-ecom-strong overflow-hidden ${corClaraEmpresa ? 'text-ecom-text' : 'text-white'}`}
                      style={{ backgroundColor: produtoDetalhe.marca.cor ?? '#18181b' }}
                    >
                      <div className="flex items-center justify-center shrink-0">
                        {logoEmpresa ? (
                          <img src={logoEmpresa} alt={produtoDetalhe.marca.nome} className="h-12 w-auto object-contain" />
                        ) : (
                          <span className={`font-heading font-bold text-base ${corClaraEmpresa ? 'text-ecom-text' : 'text-white'}`}>{produtoDetalhe.marca.nome[0]}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="font-heading font-bold text-lg truncate leading-tight">{produtoDetalhe.marca.nome}</p>
                      </div>
                    </div>
                  );
                })()}
                <h2 className="font-heading font-bold text-2xl sm:text-3xl text-ecom-text leading-tight mb-3">{produtoDetalhe.nome}</h2>
                <p className="text-xs uppercase tracking-widest font-semibold text-ecom-muted mb-5">
                  {produtoDetalhe.embalagem && `${produtoDetalhe.embalagem} `}
                  {produtoDetalhe.unidadeVenda && `· ${produtoDetalhe.unidadeVenda}`}
                  {produtoDetalhe.vendidoAGranel && ' · A granel'}
                </p>

                {detalhesDoProduto(produtoDetalhe).filter(d => d.exibicao === 'chip').length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {detalhesDoProduto(produtoDetalhe).filter(d => d.exibicao === 'chip').map((d, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5 rounded-full border border-ecom-border bg-ecom-surface px-3 py-1 text-xs">
                        <span className="font-semibold text-ecom-muted">{d.titulo}:</span>
                        <span className="font-bold text-ecom-text">{d.conteudo}</span>
                      </span>
                    ))}
                  </div>
                )}

                {produtoDetalhe.estoque <= 0 && (
                  <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 mb-6 text-sm font-bold uppercase tracking-wider">
                    <span className="h-2 w-2 rounded-full bg-red-600 shrink-0" />
                    Produto esgotado
                  </div>
                )}

                <div className="rounded-2xl bg-ecom-surface border border-ecom-border p-4 mb-6">
                  <div className="flex items-end justify-between gap-4">
                    {(() => {
                      const ehAtacadoDetalhe = ehAtacado(produtoDetalhe, qtdDetalhe);
                      const precoBase = ehAtacadoDetalhe ? (produtoDetalhe.precoAtacado ?? 0) : (produtoDetalhe.precoVarejo ?? 0);
                      const precoPromo = precoComPromo(precoBase, promoPorProduto[produtoDetalhe.id], produtoDetalhe.id);
                      const temPromo = precoPromo < precoBase;
                      return (
                        <>
                          {temPromo ? (
                            <div>
                              <p className="text-xs text-ecom-muted line-through mb-0.5"><PrecoUnidade preco={precoBase} produto={produtoDetalhe} /></p>
                              <p className="text-3xl font-black text-red-600 leading-none"><PrecoUnidade preco={precoPromo} produto={produtoDetalhe} /></p>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-red-600 mt-1.5">
                                {ehAtacadoDetalhe ? `Preço promoção (atacado ${qtdMinimaAtacado(produtoDetalhe)}+ un.)` : 'Preço promoção'}
                              </p>
                            </div>
                          ) : ehAtacadoDetalhe ? (
                            <div>
                              <p className="text-xs text-ecom-muted line-through mb-0.5"><PrecoUnidade preco={produtoDetalhe.precoVarejo} produto={produtoDetalhe} /></p>
                              <p className="text-3xl font-black text-ecom-text leading-none"><PrecoUnidade preco={produtoDetalhe.precoAtacado} produto={produtoDetalhe} /></p>
                              <p className="text-[10px] font-bold uppercase tracking-wider text-ecom-muted mt-1.5">Preço atacado ({qtdMinimaAtacado(produtoDetalhe)}+ un.)</p>
                            </div>
                          ) : (
                            <div>
                              <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-1">Preço varejo</p>
                              <p className="text-3xl font-black text-ecom-text leading-none"><PrecoUnidade preco={produtoDetalhe.precoVarejo} produto={produtoDetalhe} /></p>
                              {produtoDetalhe.precoAtacado > 0 && (
                                <p className="text-[10px] font-semibold text-ecom-muted mt-1.5">Atacado ({qtdMinimaAtacado(produtoDetalhe)}+ un.): <PrecoUnidade preco={produtoDetalhe.precoAtacado} produto={produtoDetalhe} /></p>
                              )}
                            </div>
                          )}
                          <p className="text-xs font-bold text-ecom-muted text-right shrink-0">
                            Total
                            <span className="block text-lg font-black text-ecom-text">
                              {formatPreco(precoPromo * qtdDetalhe)}
                            </span>
                          </p>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {config.freteAtivo && (
                  <div className="rounded-2xl bg-ecom-surface border border-ecom-border p-4 mb-6">
                    <p className="text-sm font-bold mb-2 text-ecom-text uppercase text-[11px] tracking-[0.15em] flex items-center gap-1.5"><Truck size={14} /> Simular Frete</p>
                    <p className="text-xs text-ecom-muted mb-3">Informe o CEP de entrega para saber o valor do frete deste produto.</p>
                    <div className="flex gap-2">
                      <input
                        value={freteCep}
                        onChange={e => setFreteCep(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); chamarSimularFrete(freteCep); } }}
                        placeholder="Digite o CEP"
                        className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card"
                      />
                      <button type="button" onClick={() => chamarSimularFrete(freteCep)} disabled={simulandoFrete} className={`px-4 rounded-xl font-bold text-sm transition-colors shadow-sm ${primaryBg}`}>
                        {simulandoFrete ? <Loader2 size={18} className="animate-spin" /> : 'Calcular'}
                      </button>
                    </div>
                    {freteSimulado && (
                      <div className={`mt-3 text-sm rounded-xl p-3 ${freteSimulado.disponivel ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
                        <div className="flex justify-between font-bold">
                          <span>{freteSimulado.disponivel ? 'Frete disponível' : 'Frete indisponível'}</span>
                          {freteSimulado.disponivel && <span>{formatPreco((freteSimulado.valorFrete ?? 0) + (produtoDetalhe.valorFrete ?? 0) * qtdDetalhe)}</span>}
                        </div>
                        {freteSimulado.distanciaKm !== undefined && <p className="text-xs mt-1 opacity-80">Distância aproximada: {freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>}
                        {freteSimulado.disponivel && (produtoDetalhe.valorFrete ?? 0) > 0 && <p className="text-xs mt-0.5 opacity-80">Inclui frete deste produto: {formatPreco((produtoDetalhe.valorFrete ?? 0) * qtdDetalhe)}</p>}
                        <p className="text-xs mt-1 opacity-80">{freteSimulado.mensagem}</p>
                      </div>
                    )}
                  </div>
                )}

                <div className="mb-6">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted">Quantidade</p>
                    {produtoDetalhe.estoque > 0 && (
                      <p className="text-[11px] font-semibold text-emerald-600">
                        Disponível: {formatEstoque(produtoDetalhe.estoque)}{produtoDetalhe.unidadeVenda ? ` ${produtoDetalhe.unidadeVenda.toLowerCase()}` : ''}
                      </p>
                    )}
                  </div>
                  <CampoQuantidade valor={qtdDetalhe} max={Math.max(1, produtoDetalhe.estoque)} onChange={produtoDetalhe.estoque <= 0 ? () => {} : setQtdDetalhe} grande />
                </div>

                {produtoDetalhe.estoque <= 0 ? (
                  <button disabled className={`w-full py-4 bg-ecom-fill text-ecom-muted font-bold text-sm ${ds.botaoClasse} cursor-not-allowed`}>
                    Produto esgotado
                  </button>
                ) : (
                  <button onClick={adicionarDoDetalhe} className={`w-full py-4 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm ${ds.botaoClasse} transition-colors shadow-sm`}>
                    Adicionar {qtdDetalhe} {produtoDetalhe.unidadeVenda ? produtoDetalhe.unidadeVenda.toLowerCase() : (qtdDetalhe === 1 ? 'item' : 'itens')} ao carrinho
                  </button>
                )}

                {(() => {
                  const detalhes = detalhesDoProduto(produtoDetalhe);
                  const textos = detalhes.filter(d => d.exibicao === 'texto');
                  const especificacoes = descricaoProduto(produtoDetalhe);
                  const abas = [
                    ...detalhes.filter(d => d.exibicao === 'aba').map((d, i) => ({ id: `aba-${i}`, titulo: d.titulo, conteudo: d.conteudo })),
                    ...(especificacoes.length > 0 ? [{ id: 'especificacoes', titulo: 'Especificações', conteudo: '' }] : []),
                  ];
                  if (textos.length === 0 && abas.length === 0) {
                    return (
                      <div className="mt-8 border-t border-ecom-border pt-6">
                        <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-3">Informações do produto</p>
                        <p className="text-sm text-ecom-muted italic">Sem informações adicionais disponíveis.</p>
                      </div>
                    );
                  }
                  const abaAtiva = abas.find(a => a.id === abaDetalheProduto) ?? abas[0];
                  return (
                    <div className="mt-8 border-t border-ecom-border pt-6">
                      {textos.map((d, i) => (
                        <div key={i} className="mb-4">
                          <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mb-1">{d.titulo}</p>
                          <p className="text-sm text-ecom-text whitespace-pre-line leading-relaxed">{d.conteudo}</p>
                        </div>
                      ))}

                      {abas.length > 0 && abaAtiva && (
                        <>
                          <h3 className="font-heading text-lg font-bold text-ecom-text mb-3">Detalhes do Produto</h3>
                          <div className="flex gap-1 overflow-x-auto border-b border-ecom-border">
                            {abas.map(a => (
                              <button
                                key={a.id}
                                onClick={() => setAbaDetalheProduto(a.id)}
                                className={`shrink-0 border-b-2 px-4 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${abaAtiva.id === a.id ? 'border-primary text-ecom-text' : 'border-transparent text-ecom-muted hover:text-ecom-text'}`}
                              >
                                {a.titulo}
                              </button>
                            ))}
                          </div>
                          <div className="pt-4 text-sm text-ecom-text">
                            {abaAtiva.id === 'especificacoes' ? (
                              <dl className="divide-y divide-ecom-border border border-ecom-border rounded-2xl overflow-hidden">
                                {especificacoes.map(item => (
                                  <div key={item.rotulo} className="flex justify-between gap-4 px-4 py-2.5 bg-ecom-card text-sm">
                                    <dt className="font-semibold text-ecom-muted">{item.rotulo}</dt>
                                    <dd className="font-bold text-ecom-text text-right">{item.valor}</dd>
                                  </div>
                                ))}
                              </dl>
                            ) : (
                              <p className="whitespace-pre-line leading-relaxed">{abaAtiva.conteudo}</p>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      ) : vista === 'carrinho' ? (
        <div className={`min-h-screen flex flex-col lg:h-screen lg:overflow-hidden ${headerOffsetClasse}`}>
          <div className="max-w-6xl mx-auto w-full px-4 flex items-center gap-3 shrink-0">
            <button
              onClick={() => { setVista('catalogo'); setPedidoCriado(false); }}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-bold transition-colors bg-primary hover:bg-primary/90 text-primary-foreground text-xs ${ds.botaoClasse}`}
            >
              <ArrowLeft size={16} /> Voltar
            </button>
            <h1 className="font-heading text-2xl text-ecom-text">Seu Pedido</h1>
          </div>
          {/* Overlay de pagamento com cartão — abre após criar o pedido, antes do sucesso */}
          {etapaCartao === 'form' && pedidoCartao && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
              <div className="bg-ecom-surface p-6 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-lg font-bold text-ecom-text">Pagamento com cartão</h2>
                    <p className="text-xs text-ecom-muted mt-1">
                      Pedido <strong>{pedidoCartao.numero || `#${pedidoCartao.id}`}</strong> · R$ {pedidoCartao.valorFinal.toFixed(2)}
                    </p>
                  </div>
                </div>

                {erroCartao && (
                  <p className="mb-4 text-xs rounded-xl bg-red-500/10 border border-red-500/40 text-red-400 p-3">{erroCartao}</p>
                )}

                {falhaSdkCartao ? (
                  <div className="rounded-xl border border-ecom-border p-4">
                    <p className="text-sm text-ecom-text">
                      Não conseguimos carregar o formulário do cartão. Isso costuma ser conexão ou bloqueio de extensão do navegador.
                    </p>
                    <button
                      onClick={() => { setErroCartao(null); setTentativaSdkCartao(n => n + 1); }}
                      className="mt-3 w-full py-3 rounded-xl text-sm font-bold border border-ecom-border text-ecom-text hover:bg-ecom-card transition-colors"
                    >
                      Tentar carregar de novo
                    </button>
                  </div>
                ) : (
                  <form
                    id="form-cartao"
                    className="space-y-3"
                    onSubmit={e => e.preventDefault()}
                  >
                    <div>
                      <label htmlFor="cartao-numero" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Número do cartão</label>
                      <input id="cartao-numero" type="text" inputMode="numeric" autoComplete="cc-number" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cartao-validade" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Validade</label>
                        <input id="cartao-validade" type="text" placeholder="MM/AA" autoComplete="cc-exp" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                      </div>
                      <div>
                        <label htmlFor="cartao-cvv" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">CVV</label>
                        <input id="cartao-cvv" type="text" inputMode="numeric" autoComplete="cc-csc" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="cartao-titular" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Nome impresso no cartão</label>
                      <input id="cartao-titular" type="text" autoComplete="cc-name" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                    </div>
                    <div>
                      <label htmlFor="cartao-email" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">E-mail para o comprovante</label>
                      <input id="cartao-email" type="email" autoComplete="email" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cartao-tipo-documento" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Documento</label>
                        <select id="cartao-tipo-documento" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text">
                          <option value="">—</option>
                          <option value="CPF">CPF</option>
                          <option value="CNPJ">CNPJ</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="cartao-documento" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Número</label>
                        <input id="cartao-documento" type="text" inputMode="numeric" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="cartao-parcelas" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Parcelas</label>
                      <select id="cartao-parcelas" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text">
                        <option value="">—</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={carregandoSdkCartao || cobrandoCartao}
                      className={`w-full py-3 rounded-xl font-bold text-sm transition-colors ${carregandoSdkCartao || cobrandoCartao ? 'bg-ecom-card text-ecom-muted border border-ecom-border cursor-wait' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}
                    >
                      {cobrandoCartao ? 'Cobrando...' : carregandoSdkCartao ? 'Carregando...' : `Pagar R$ ${pedidoCartao.valorFinal.toFixed(2)}`}
                    </button>
                  </form>
                )}

                <p className="text-[11px] text-ecom-muted mt-3">
                  Seus dados do cartão são preenchidos dentro do provedor, em campos que não pertencem a esta loja. Nós recebemos apenas a autorização da compra.
                </p>

                <button
                  onClick={fecharEtapaCartao}
                  disabled={cobrandoCartao}
                  className="w-full mt-2 py-2 text-xs font-semibold text-ecom-muted hover:text-ecom-text transition-colors"
                >
                  Pagar depois
                </button>
                <p className="text-[11px] text-ecom-muted mt-1 text-center">
                  O pedido fica aguardando pagamento. Se não for pago em até 24 horas, ele é cancelado sozinho.
                </p>
              </div>
            </div>
          )}

          <div className="max-w-6xl mx-auto w-full px-4 py-6 flex-1 min-h-0">
            {pedidoCriado ? (
              <div className="text-center py-16">
                <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full mb-6 bg-primary">
                  <CheckCircle2 size={40} className="text-primary-foreground" />
                </div>
                <h2 className="font-heading text-3xl font-bold text-ecom-text">Pedido enviado!</h2>
                <p className="mt-3 text-ecom-muted font-medium">Recebemos seu pedido com sucesso. Em breve entraremos em contato para confirmar.</p>
                <button onClick={() => { setPedidoCriado(false); setVista('catalogo'); }} className={`mt-8 px-10 py-4 font-bold text-sm transition-colors shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground ${ds.botaoClasse}`}>
                  Voltar ao catálogo
                </button>
              </div>
            ) : carrinho.size === 0 ? (
              <div className="text-center py-16">
                <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full mb-6 bg-ecom-card border border-ecom-strong">
                  <ShoppingCart size={36} className="text-ecom-text" />
                </div>
                <h2 className="font-heading text-2xl font-bold text-ecom-text">Seu carrinho está vazio</h2>
                <p className="mt-2 text-ecom-muted font-medium">Navegue pelo catálogo e adicione produtos ao carrinho.</p>
                <button onClick={() => setVista('catalogo')} className={`mt-8 px-10 py-4 font-bold text-sm transition-colors shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground ${ds.botaoClasse}`}>
                  Ver produtos
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-6 lg:grid-cols-2 lg:h-full lg:min-h-0">
                  {/* Coluna esquerda — produtos e quantidades */}
                  <div className="flex flex-col lg:min-h-0">
                    <div className="space-y-3 lg:overflow-y-auto lg:pr-1 lg:flex-1 lg:min-h-0">
                    {[...carrinho.entries()].map(([produtoId, quantidade]) => {
                      const produto = categorias.flatMap(c => c.grupos.flatMap(g => g.produtos)).find(p => p.id === produtoId);
                      if (!produto) return null;
                      const preco = precoComPromoProduto(produto, quantidade);
                      return (
                        <div key={produtoId} className="relative overflow-hidden rounded-2xl border border-ecom-border">
                          <button
                            type="button"
                            onClick={() => { setQtdCarrinho(produtoId, 0); setAbrirExclusao(null); }}
                            className="absolute inset-1.5 flex items-center justify-end pr-4 bg-red-600 text-white hover:bg-red-700 transition-colors rounded-2xl"
                            title="Excluir produto"
                          >
                            <span className="flex items-center justify-center h-12 w-12 rounded-full bg-white/15">
                              <Trash2 size={22} />
                            </span>
                          </button>
                          <div className={`relative bg-ecom-card rounded-2xl transition-transform duration-300 ease-out ${abrirExclusao === produtoId ? '-translate-x-16' : ''}`}>
                            <div className="p-3">
                          <div className="flex items-start gap-3">
                            <div className="w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-ecom-surface border border-ecom-border flex items-center justify-center">
                              {produtoImagemUrl(produto) ? (
                                <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover" />
                              ) : (
                                <span className="text-ecom-muted text-[8px] font-bold uppercase tracking-widest text-center">Sem foto</span>
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold truncate text-ecom-text text-sm">{produto.nome}</p>
                                <button
                                  type="button"
                                  onClick={() => setAbrirExclusao(prev => prev === produtoId ? null : produtoId)}
                                  className={`transition-colors shrink-0 ${abrirExclusao === produtoId ? 'text-red-600 bg-red-50 rounded-full p-1.5' : 'text-ecom-muted hover:text-red-600'}`}
                                  title={abrirExclusao === produtoId ? 'Fechar' : 'Remover'}
                                >
                                  {abrirExclusao === produtoId ? <ChevronRight size={16} /> : <Trash2 size={16} />}
                                </button>
                              </div>
                              <p className="text-sm text-ecom-muted font-medium"><PrecoUnidade preco={preco} produto={produto} sufixo="un." /></p>
                              <div className="mt-2 flex items-center justify-between gap-2">
                                <CampoQuantidade
                                  valor={quantidade}
                                  max={produto.estoque}
                                  onChange={q => setQtdCarrinho(produtoId, q)}
                                  aoRemover={() => setQtdCarrinho(produtoId, 0)}
                                />
                                <span className="font-bold shrink-0 text-ecom-text">{formatPreco(preco * quantidade)}</span>
                              </div>
                            </div>
                          </div>
                          {temTaxaEmbalagem(produto, quantidade) && (
                            <div className="mt-3 flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl p-3">
                              <AlertTriangle size={16} className="text-amber-600 mt-0.5 shrink-0" />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs text-amber-800 font-bold">Taxa de embalagem de {formatPreco(TAXA_EMBALAGEM)} (1kg)</p>
                                <p className="text-[11px] text-amber-700 mt-0.5">Deseja levar 2kg e não pagar a taxa?</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setQtdCarrinho(produtoId, 2)}
                                className={`shrink-0 px-3 py-1.5 text-[11px] font-bold transition-colors bg-ecom-secondary hover:bg-ecom-secondary/90 text-ecom-secondary-foreground ${ds.botaoClasse}`}
                              >
                                Levar 2kg
                              </button>
                            </div>
                          )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                    <div className="p-4 mt-3 space-y-3 text-base shrink-0 bg-ecom-surface rounded-2xl border border-ecom-border">
                    {totais.embalagem > 0 && (
                      <>
                        <div className="pt-3 mt-3 flex justify-between text-sm border-t border-ecom-strong text-ecom-muted font-medium">
                          <span>Subtotal</span>
                          <span>{formatPreco(totais.subtotal)}</span>
                        </div>
                        <div className="flex justify-between text-sm text-ecom-muted font-medium">
                          <span>Taxa de embalagem</span>
                          <span>{formatPreco(totais.embalagem)}</span>
                        </div>
                      </>
                    )}
                    {totais.frete > 0 && (
                      <div className="pt-2 flex justify-between text-sm text-ecom-muted font-medium">
                        <span>Frete{tipoRota === 'IdaEVolta' ? ' (ida e volta)' : ''}</span>
                        <span>{formatPreco(totais.frete)}</span>
                      </div>
                    )}
                    {totais.desconto > 0 && (
                      <div className="pt-2 flex justify-between text-sm text-emerald-600 font-medium">
                        <span>Cupom ({cupomAplicado.toUpperCase()})</span>
                        <span>-{formatPreco(totais.desconto)}</span>
                      </div>
                    )}
                    <div className="pt-3 mt-3 flex justify-between font-bold text-lg border-t border-ecom-strong text-ecom-text">
                      <span>Total</span>
                      <span className="flex items-center gap-2">
                        {carregandoCotacao && (
                          <span className="text-[10px] font-medium text-ecom-muted uppercase tracking-wide">
                            calculando…
                          </span>
                        )}
                        {formatPreco(valorTotalComFrete)}
                      </span>
                    </div>
                    {erroCotacao && !carregandoCotacao && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        {erroCotacao}
                      </p>
                    )}
                    {cotacao?.avisos?.map((aviso, i) => (
                      <p key={i} className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                        {aviso}
                      </p>
                    ))}
                    <div className="pt-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={codigoCupom}
                          onChange={e => { setCodigoCupom(e.target.value.toUpperCase()); if (!e.target.value) removerCupom(); }}
                          placeholder="Código do cupom"
                          aria-label="Código do cupom"
                          className="flex-1 bg-ecom-card p-2.5 outline-none text-sm border border-ecom-border rounded-xl focus:border-ecom-text font-mono uppercase"
                        />
                        <button
                          onClick={aplicarCupom}
                          disabled={!codigoCupom.trim() || aplicandoCupom || carrinho.size === 0}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${codigoCupom.trim() && !aplicandoCupom && carrinho.size > 0 ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'bg-ecom-fill text-ecom-muted cursor-not-allowed'}`}
                        >
                          {aplicandoCupom ? '...' : 'Aplicar'}
                        </button>
                      </div>
                      {erroCupom && (
                        <p className="mt-1.5 text-xs text-red-600">{erroCupom}</p>
                      )}
                    </div>
                    {pesoTotalCarrinho > 0 && (
                      <div className="pt-2 flex justify-between text-sm text-ecom-muted font-medium">
                        <span>Peso total</span>
                        <span>{pesoTotalCarrinho.toFixed(2)} kg</span>
                      </div>
                    )}
                    </div>
                  </div>

                  {/* Coluna direita — informações do pedido */}
                  <div className="space-y-5 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pr-1 pb-10">
                  {/* Dados do solicitante */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="text-sm font-bold block mb-1 text-ecom-text uppercase text-[11px] tracking-[0.15em]">Nome completo *</label>
                      <input value={solicitante.nome} onChange={e => setSolicitante({ ...solicitante, nome: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Seu nome" />
                    </div>
                    <div>
                      <label className="text-sm font-bold block mb-1 text-ecom-text uppercase text-[11px] tracking-[0.15em]">CPF / CNPJ *</label>
                      <input value={solicitante.cpfCnpj} onChange={e => setSolicitante({ ...solicitante, cpfCnpj: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="000.000.000-00" />
                    </div>
                    <div>
                      <label className="text-sm font-bold block mb-1 text-ecom-text uppercase text-[11px] tracking-[0.15em]">Telefone</label>
                      <input value={solicitante.telefone} onChange={e => setSolicitante({ ...solicitante, telefone: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="(81) 99999-9999" />
                    </div>
                  </div>

                  {/* Tipo de Entrega */}
                  <div>
                    <label className="text-sm font-bold block mb-2 text-ecom-text uppercase text-[11px] tracking-[0.15em]">Opção de Recebimento *</label>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => setTipoEntrega('Entrega')}
                        className={`flex-1 py-3 text-sm font-bold transition-all border rounded-full ${tipoEntrega === 'Entrega' ? primaryBorderActive : 'bg-ecom-card text-ecom-muted border-ecom-border hover:border-ecom-text'}`}
                      >
                        Entrega
                      </button>
                      <button
                        type="button"
                        onClick={() => setTipoEntrega('Retirada')}
                        className={`flex-1 py-3 text-sm font-bold transition-all border rounded-full ${tipoEntrega === 'Retirada' ? primaryBorderActive : 'bg-ecom-card text-ecom-muted border-ecom-border hover:border-ecom-text'}`}
                      >
                        Retirada
                      </button>
                    </div>
                  </div>

                  {/* Ida e volta: só faz sentido quando há deslocamento até o cliente. */}
                  {tipoEntrega === 'Entrega' && config.freteAtivo && config.freteIdaEVoltaAtivo && (
                    <div>
                      <label className="text-sm font-bold block mb-2 text-ecom-text uppercase text-[11px] tracking-[0.15em]">
                        Rota
                      </label>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          disabled
                          aria-pressed={tipoRota === 'Ida'}
                          className={`flex-1 py-3 text-sm font-bold transition-all border rounded-full ${tipoRota === 'Ida' ? primaryBorderActive : 'bg-ecom-card text-ecom-muted border-ecom-border hover:border-ecom-text'} opacity-50 cursor-not-allowed`}
                        >
                          Só ida
                        </button>
                        <button
                          type="button"
                          disabled
                          aria-pressed={tipoRota === 'IdaEVolta'}
                          className={`flex-1 py-3 text-sm font-bold transition-all border rounded-full ${tipoRota === 'IdaEVolta' ? primaryBorderActive : 'bg-ecom-card text-ecom-muted border-ecom-border hover:border-ecom-text'} opacity-50 cursor-not-allowed`}
                        >
                          Ida e volta
                        </button>
                      </div>
                      {tipoRota === 'IdaEVolta' && (
                        <p className="text-xs text-ecom-muted mt-2">
                          Use &quot;ida e volta&quot; quando houver entrega e depois coleta (troca, devolução ou retorno).
                          O preço da volta é o da faixa configurada ou, se não houver, o dobro do valor da ida.
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="text-sm font-bold block mb-1 text-ecom-text uppercase text-[11px] tracking-[0.15em]">Forma de Pagamento</label>
                    <select
                      value={pagamento}
                      onChange={e => setPagamento(e.target.value)}
                      className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card"
                    >
                      <option value="">Selecione na entrega/retirada</option>
                      <option value="Dinheiro">Dinheiro</option>
                      <option value="PIX">PIX</option>
                      <option value="Boleto">Boleto</option>
                      {cartaoOferecido && (
                        <>
                          <option value="Cartão de Crédito">Cartão de Crédito</option>
                          <option value="Cartão de Débito">Cartão de Débito</option>
                        </>
                      )}
                    </select>
                    {pagamento === 'Boleto' && (
                      <p className="text-xs text-ecom-muted mt-2">
                        O vencimento do boleto será definido após análise e confirmação do pedido pela nossa equipe.
                      </p>
                    )}

                    {pagamento === 'Dinheiro' && (
                      <div className="mt-3 rounded-xl border border-ecom-border p-3">
                        <label className="flex items-center gap-2 text-sm text-ecom-text cursor-pointer">
                          <input
                            type="checkbox"
                            checked={precisaTroco}
                            onChange={e => { setPrecisaTroco(e.target.checked); if (!e.target.checked) setValorEntregue(''); }}
                            className="w-4 h-4 accent-ecom-text"
                          />
                          Vou pagar com troco
                        </label>

                        {precisaTroco && (
                          <div className="mt-3">
                            <label className="text-xs text-ecom-muted block mb-1">
                              Com quanto vai pagar?
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={valorEntregue}
                              onChange={e => setValorEntregue(e.target.value)}
                              placeholder="Ex.: 50,00"
                              className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text"
                            />

                            {/*
                              O troco que aparece aqui é o que o servidor
                              calculou, e não a subtração feita nesta tela. Se
                              divergirem, o cliente lê uma nota e o motorista
                              leva outra - e o motorista é quem está com o
                              troco na mão.
                            */}
                            {cotacao?.troco != null && (
                              <p className="mt-2 text-sm text-emerald-600 font-semibold">
                                Levamos R$ {cotacao.troco.toFixed(2)} de troco
                              </p>
                            )}
                            {cotacao?.trocoErro && (
                              <p className="mt-2 text-sm text-red-600">{cotacao.trocoErro}</p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Formulário de cartão inline — aparece quando seleciona Cartão de Crédito/Débito */}
                    {(pagamento === 'Cartão de Crédito' || pagamento === 'Cartão de Débito') && cartaoOferecido && (
                      <div className="mt-4 rounded-xl border border-ecom-border p-4 bg-ecom-surface/50">
                        <h3 className="text-sm font-bold text-ecom-text mb-3 flex items-center gap-2">
                          <CreditCard size={16} className="text-primary" />
                          Dados do cartão
                        </h3>
                        {erroCartao && (
                          <p className="mb-3 text-xs rounded-xl bg-red-500/10 border border-red-500/40 text-red-400 p-3">{erroCartao}</p>
                        )}
                        <form
                          id="form-cartao-inline"
                          className="space-y-3"
                          onSubmit={e => e.preventDefault()}
                        >
                          <div>
                            <label htmlFor="cartao-numero-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Número do cartão</label>
                            <input id="cartao-numero-inline" type="text" inputMode="numeric" autoComplete="cc-number" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="cartao-validade-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Validade</label>
                              <input id="cartao-validade-inline" type="text" placeholder="MM/AA" autoComplete="cc-exp" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                            </div>
                            <div>
                              <label htmlFor="cartao-cvv-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">CVV</label>
                              <input id="cartao-cvv-inline" type="text" inputMode="numeric" autoComplete="cc-csc" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="cartao-titular-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Nome impresso no cartão</label>
                            <input id="cartao-titular-inline" type="text" autoComplete="cc-name" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                          </div>
                          <div>
                            <label htmlFor="cartao-email-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">E-mail para o comprovante</label>
                            <input id="cartao-email-inline" type="email" autoComplete="email" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                          </div>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label htmlFor="cartao-tipo-documento-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Documento</label>
                              <select id="cartao-tipo-documento-inline" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao}>
                                <option value="">—</option>
                                <option value="CPF">CPF</option>
                                <option value="CNPJ">CNPJ</option>
                              </select>
                            </div>
                            <div>
                              <label htmlFor="cartao-documento-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Número</label>
                              <input id="cartao-documento-inline" type="text" inputMode="numeric" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao} />
                            </div>
                          </div>
                          <div>
                            <label htmlFor="cartao-parcelas-inline" className="text-[11px] font-bold uppercase tracking-[0.15em] text-ecom-muted block mb-1">Parcelas</label>
                            <select id="cartao-parcelas-inline" className="w-full bg-ecom-card p-3 text-base border border-ecom-border rounded-xl outline-none focus:border-ecom-text" disabled={montandoCartaoInline || cobrandoCartao}>
                              <option value="">—</option>
                            </select>
                          </div>

                          <p className="text-[11px] text-ecom-muted">
                            Seus dados do cartão são preenchidos dentro do provedor, em campos que não pertencem a esta loja. Nós recebemos apenas a autorização da compra.
                          </p>
                        </form>
                      </div>
                    )}

                  </div>

                  {/* Endereço */}
                  {tipoEntrega === 'Entrega' && (
                    <div className="pt-2">
                      <p className="text-sm font-bold mb-3 text-ecom-text uppercase text-[11px] tracking-[0.15em]">Endereço de entrega *</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <input value={solicitante.logradouro} onChange={e => setSolicitante({ ...solicitante, logradouro: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Rua, Avenida..." />
                        </div>
                        <div>
                          <input value={solicitante.numero} onChange={e => setSolicitante({ ...solicitante, numero: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Número" />
                        </div>
                        <div>
                          <input value={solicitante.complemento} onChange={e => setSolicitante({ ...solicitante, complemento: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Complemento" />
                        </div>
                        <div>
                          <div className="relative">
                            <input value={solicitante.cep} onChange={e => { setSolicitante({ ...solicitante, cep: e.target.value }); setErroCEP(null); }} onBlur={handleBuscarCEP} className={`w-full bg-ecom-card p-3 outline-none text-base transition-colors ${buscandoCEP ? 'pr-10' : (erroCEP ? 'pr-10 border-red-400' : '')} border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card`} placeholder="CEP" />
                            {buscandoCEP && <Loader2 size={18} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-primary" />}
                            {erroCEP && !buscandoCEP && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500 text-xs" title={erroCEP}><AlertTriangle size={16} /></span>}
                          </div>
                          {erroCEP && <p className="text-xs text-red-500 mt-1">{erroCEP}</p>}
                        </div>
                        <div>
                          <input value={solicitante.bairro} onChange={e => setSolicitante({ ...solicitante, bairro: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Bairro" />
                        </div>
                        <div>
                          <input value={solicitante.cidade} onChange={e => setSolicitante({ ...solicitante, cidade: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="Cidade" />
                        </div>
                        <div>
                          <input value={solicitante.estado} onChange={e => setSolicitante({ ...solicitante, estado: e.target.value })} className="w-full bg-ecom-card p-3 outline-none text-base transition-colors border border-ecom-border rounded-xl focus:border-ecom-text bg-ecom-card" placeholder="UF" maxLength={2} />
                        </div>
                      </div>
                      {config.freteAtivo && (cotacao || freteSimulado || freteBloqueado) && (
                        <div className={`mt-3 flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${freteBloqueado ? 'bg-red-50 border border-red-200 text-red-800' : (cotacao?.freteAplicado ?? freteSimulado?.disponivel) ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
                          <div className="min-w-0">
                            <p>
                              {freteBloqueado
                                ? 'Não conseguimos calcular o frete para este CEP'
                                : cotacao
                                ? (cotacao.freteAplicado ? 'Frete para o seu endereço' : 'Frete indisponível para este CEP')
                                : (freteSimulado?.disponivel ? 'Frete para o seu endereço' : 'Frete indisponível para este CEP')}
                            </p>
                            {/* Distância e região são promessas diferentes: "até 200 km"
                                e "para todo o estado de SP". Quem leu a primeira não
                                deve concluir a segunda. */}
                            {cotacao?.regiaoFreteNome ? (
                              <p className="text-xs opacity-80 mt-0.5">
                                Preço da região {cotacao.regiaoFreteNome}
                              </p>
                            ) : freteSimulado?.distanciaKm !== undefined ? (
                              <p className="text-xs opacity-80 mt-0.5">Aproximadamente {freteSimulado.distanciaKm.toLocaleString('pt-BR')} km</p>
                            ) : cotacao?.distanciaKm ? (
                              <p className="text-xs opacity-80 mt-0.5">Aproximadamente {cotacao.distanciaKm.toLocaleString('pt-BR')} km</p>
                            ) : null}
                            {/* Sem o título da promoção, um "R$ 0,00" de frete parece
                                bug de cálculo — e a dúvida chega no WhatsApp. */}
                            {cotacao?.promocaoFreteId ? (
                              <p className="text-xs opacity-80 mt-0.5">
                                Frete reduzido por "{cotacao.promocaoFreteTitulo}"
                              </p>
                            ) : (
                              <p className="text-xs opacity-80 mt-0.5">
                                {cotacao?.mensagemFrete ?? (freteBloqueado ? 'Confira o CEP ou fale com a nossa equipe.' : freteSimulado?.mensagem)}
                              </p>
                            )}
                          </div>
                          {carregandoCotacao ? (
                            <Loader2 size={18} className="shrink-0 animate-spin" />
                          ) : freteBloqueado ? (
                            <span className="shrink-0 font-black text-base">—</span>
                          ) : (
                            <span className="shrink-0 font-black text-base">
                              {formatPreco(cotacao ? cotacao.valorFrete : freteTotal)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={finalizarPedido}
                    disabled={!solicitante.nome.trim() || !solicitante.cpfCnpj.replace(/\D/g, '') || (tipoEntrega === 'Entrega' && !solicitante.logradouro.trim()) || enviando || freteBloqueado || (pagamento === 'Dinheiro' && precisaTroco && !!cotacao?.trocoErro)}
                    className={`w-full py-4 font-bold text-lg transition-colors shadow-md ${ds.botaoClasse} ${solicitante.nome.trim() && solicitante.cpfCnpj.replace(/\D/g, '') && (tipoEntrega === 'Retirada' || solicitante.logradouro.trim()) && !enviando && !freteBloqueado && !(pagamento === 'Dinheiro' && precisaTroco && !!cotacao?.trocoErro) ? primaryBg : 'bg-ecom-fill text-ecom-muted cursor-not-allowed'}`}
                  >
                    {enviando ? 'Enviando...' : freteBloqueado ? 'Informe um CEP com entrega disponível' : 'Confirmar Pedido'}
                  </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className={isWild ? 'pt-[89px]' : ''}>
          {isWild && (
            <div className="hidden lg:block sticky top-[89px] z-30 bg-white border-b border-ecom-border">
              <div className="max-w-7xl mx-auto px-4">
                <div className="flex items-center gap-2 py-2 overflow-x-auto scrollbar-hide">
                  <button
                    onClick={() => { setFiltro(''); aplicarFiltroDepartamento(null); }}
                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${categoriaFiltrada === null && marcaFiltradaId === null && departamentoFiltrado === null ? 'bg-ecom-strong text-white' : 'bg-ecom-surface text-ecom-text hover:bg-ecom-fill'}`}
                  >
                    Todos
                  </button>
                  {todasDepartamentos.filter(d => d.id !== 0).slice(0, 8).map(d => {
                    const ativa = departamentoFiltrado === d.id && categoriaFiltrada === null && marcaFiltradaId === null;
                    return (
                      <button
                        key={d.id}
                        onClick={() => { setFiltro(''); aplicarFiltroDepartamento(d.id); }}
                        className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${ativa ? 'bg-ecom-strong text-white' : 'bg-ecom-surface text-ecom-text hover:bg-ecom-fill'}`}
                      >
                        {d.nome}
                      </button>
                    );
                  })}
                  {marcas.slice(0, 4).map(m => {
                    const ativa = marcaFiltradaId === m.id;
                    return (
                      <button
                        key={m.id}
                        onClick={() => { setFiltro(''); aplicarFiltroMarca(m.id); }}
                        className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-colors ${ativa ? 'bg-ecom-text text-white' : 'bg-ecom-surface text-ecom-text hover:bg-ecom-fill'}`}
                      >
                        {m.nome}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
      {/* ── Hero ── */}
      {isWild ? (
        <div className="relative overflow-hidden bg-ecom-deep min-h-[calc(100vh-135px)] lg:min-h-[calc(100vh-110px)] flex items-end">
          <video autoPlay muted loop playsInline className="absolute inset-0 w-full h-full object-cover">
            <source src="/focus-eshop-vid.mp4" type="video/mp4" />
          </video>
          <div className="absolute inset-0 bg-gradient-to-r from-ecom-deep/95 via-ecom-deep/65 to-ecom-deep/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/20" />

          <div className="relative z-10 w-full">
            <div className="max-w-7xl mx-auto px-4 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-10 lg:gap-14 items-end">
              <div className="text-left text-white">
                <img
                  src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)}
                  alt={config.nomeEmpresa}
                  className="h-auto object-contain mt-6 mb-1 brightness-110 w-[9.4rem] md:w-[11.4rem]"
                />
                {config.exibirNomeAbaixoLogo && (
                  <p className="text-ecom-tint text-sm font-bold uppercase tracking-[0.25em] drop-shadow">{config.nomeEmpresa}</p>
                )}
                <h1 className="font-heading text-4xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight mt-2 drop-shadow-lg">
                  {config.tituloHero || config.nomeEmpresa}
                </h1>
                <p className="text-white/85 mt-4 font-medium drop-shadow text-sm md:text-base max-w-xl">
                  {config.subtextoHero || config.slogan}
                </p>

                <div className="flex flex-wrap items-center gap-3 mt-6">
                  <button onClick={scrollParaCatalogo} className="px-8 py-3.5 bg-ecom-strong hover:bg-ecom-strong-escura text-white font-bold text-xs uppercase tracking-wider rounded-full shadow-[0_8px_24px] shadow-ecom-strong/45 active:scale-95 transition-all">
                    Ver Produtos
                  </button>
                  <a href="https://wa.me/5581988593757" target="_blank" rel="noopener noreferrer" className="px-8 py-3.5 border border-white/30 text-white font-bold text-xs uppercase tracking-wider rounded-full hover:bg-white/10 transition-colors">
                    WhatsApp
                  </a>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-6 text-xs text-white/85 font-medium">
                  <span className="flex items-center gap-2"><Truck size={15} className="text-ecom-tint" /> Entrega local</span>
                  <span className="flex items-center gap-2"><BadgePercent size={15} className="text-ecom-warn" /> Varejo & atacado</span>
                  <span className="flex items-center gap-2"><Leaf size={15} className="text-ecom-tint" /> Produtos naturais</span>
                </div>
              </div>

              <div className="hidden lg:block pb-4">
                {config.heroImagemTipo === 'produto' && produtosDestaque[0] && (
                  <div className="max-w-[330px] ml-auto -rotate-1">
                    <CardCarrossel
                      produto={produtosDestaque[0]}
                      qtd={qtdNoCarrinho(produtosDestaque[0].id)}
                      onQtd={q => setQtdCarrinho(produtosDestaque[0].id, q)}
                      onAbrir={() => abrirDetalhe(produtosDestaque[0])}
                      promo={promoPorProduto[produtosDestaque[0].id]}
                    />
                  </div>
                )}
                {config.heroImagemTipo === 'mascote' && config.mascoteUrl && (
                  <div className="max-w-[330px] ml-auto -rotate-1">
                    <div className="aspect-[4/5] rounded-3xl overflow-hidden border-4 border-white/20 shadow-[0_20px_50px_rgba(0,0,0,0.35)] bg-ecom-card">
                      <img src={midiaUrl(config.mascoteUrl)} alt="Mascote" className="w-full h-full object-cover" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
      <div className="relative overflow-hidden shadow-sm h-screen rounded-none bg-ecom-card">
        <video autoPlay muted loop playsInline className="absolute inset-0 w-full h-full object-cover">
          <source src="/focus-eshop-vid.mp4" type="video/mp4" />
        </video>
        <div className={`absolute inset-0 ${ds.heroOverlay}`} />

        <div className="relative z-10 px-4 h-full flex flex-col items-start text-left justify-end pb-16 md:pb-24 md:pl-16 lg:pl-24">
          <img
            src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)}
            alt={config.nomeEmpresa}
            className="h-auto object-contain mb-2 brightness-110 w-[9.4rem] md:w-[11.4rem]"
          />
          {config.exibirNomeAbaixoLogo && (
            <h1 className={`font-heading text-4xl md:text-6xl font-bold tracking-wide text-white drop-shadow-md ${ds.tituloTransform}`}>
              {config.nomeEmpresa}
            </h1>
          )}
          <p className={`font-heading text-2xl md:text-3xl font-bold tracking-wide text-white drop-shadow-md mt-10 ${ds.tituloTransform}`}>
            {config.tituloHero}
          </p>
          <p className="text-white/90 mt-6 font-medium drop-shadow text-sm md:text-base max-w-xl">
            {config.subtextoHero}
          </p>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-8 text-sm text-white/90 font-medium justify-start">
            <span className="flex items-center gap-2">
              <MapPin size={16} className="text-white/70" />
              {config.endereco}
            </span>
            <a href="https://wa.me/5581988593757" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-white transition-colors">
              <Phone size={16} className="text-white/70" />
              (81) 98859-3757
            </a>
          </div>

          <button onClick={scrollParaCatalogo} className={`mt-8 px-8 py-3 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs ${ds.botaoClasse} shadow-[0_5px_0_rgba(0,0,0,0.35)] active:translate-y-[3px] active:shadow-none transition-all`}>
            Ver Produtos
          </button>
        </div>
      </div>
      )}

      <div ref={tickerRef} className={ds.tickerClasse}>
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-center gap-x-8 gap-y-1 text-[11px] font-bold uppercase tracking-[0.2em]">
            <span>{config.nomeEmpresa}</span>
            <span className="text-ecom-secondary">●</span>
            <span>Varejo & Atacado</span>
            <span className="text-ecom-secondary">●</span>
            <span>{config.endereco}</span>
            <span className="text-ecom-secondary">●</span>
            <span>(81) 98859-3757</span>
          </div>
        </div>

      {bannersCarrossel.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pt-6 pb-2">
          <BannerCarrossel banners={bannersCarrossel} onAbrir={aoClicarBanner} />
        </section>
      )}

      {isWild && (
        <>
          <section className="bg-white border-b border-ecom-border">
            <div className="max-w-7xl mx-auto px-4 py-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { icon: Leaf, titulo: 'Produtos naturais', texto: 'Cereais, grãos e especiarias selecionados' },
                { icon: BadgePercent, titulo: 'Varejo & atacado', texto: 'Preços especiais por quantidade' },
                { icon: Truck, titulo: 'Entrega local', texto: 'Para Paulista e região' },
                { icon: MessageCircle, titulo: 'Atendimento humano', texto: 'Fale com a gente pelo WhatsApp' },
              ].map(({ icon: Icon, titulo, texto }) => (
                <div key={titulo} className="flex items-start gap-3">
                  <div className="h-11 w-11 shrink-0 rounded-full bg-ecom-strong/10 text-ecom-strong flex items-center justify-center">
                    <Icon size={20} />
                  </div>
                  <div>
                    <p className="font-bold text-ecom-text text-sm">{titulo}</p>
                    <p className="text-[11px] text-ecom-muted mt-0.5 leading-relaxed">{texto}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {produtosPromo.length > 0 && (
            <section id="wild-ofertas" className="max-w-7xl mx-auto px-4 pt-10 pb-4 scroll-mt-40">
              <div className="rounded-3xl overflow-hidden border border-ecom-warn/30 bg-ecom-warn/5">
                <div className="flex items-center justify-between px-5 sm:px-8 py-4 bg-ecom-warn text-ecom-warn-foreground">
                  <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-tight">Ofertas em promoção</h2>
                  <span className="hidden sm:flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest"><BadgePercent size={15} /> Preços por tempo limitado</span>
                </div>
                <div className="p-4 sm:p-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                  {produtosPromo.slice(0, 5).map(p => (
                    <CardEcommerce key={p.id} produto={p} qtd={qtdNoCarrinho(p.id)} onQtd={q => setQtdCarrinho(p.id, q)} onAbrir={() => abrirDetalhe(p)} promo={promoPorProduto[p.id]} />
                  ))}
                </div>
              </div>
            </section>
          )}

          <section className="max-w-7xl mx-auto px-4 pt-10 pb-4">
            <div className="mb-5">
              <h2 className="font-heading text-2xl sm:text-3xl font-black uppercase tracking-tight text-ecom-text">Nossos departamentos</h2>
              <p className="text-sm text-ecom-muted mt-1">Encontre o que você procura por afinidade</p>
            </div>
            <div className="flex gap-4 overflow-x-auto scrollbar-hide pb-4 -mx-4 px-4">
              {todasDepartamentos.filter(d => d.id !== 0).map(d => {
                const total = categorias
                  .filter(c => c.categoria.departamentoId === d.id)
                  .reduce((a, c) => a + c.grupos.reduce((acc, g) => acc + g.produtos.length, 0), 0);
                const foto = d.fotoUrl ? imageUrl(d.fotoUrl) : `https://placehold.co/600x400/e0f2fe/0f766e?text=${encodeURIComponent(d.nome)}`;
                return (
                  <button
                    key={d.id}
                    onClick={() => { setFiltro(''); aplicarFiltroDepartamento(d.id); }}
                    className={`shrink-0 w-40 sm:w-44 overflow-hidden rounded-2xl border text-left transition-all ${departamentoFiltrado === d.id ? 'border-ecom-strong' : 'border-ecom-border hover:-translate-y-0.5 hover:shadow-[0_8px_20px] hover:shadow-ecom-text/10'}`}
                  >
                    <div className="relative h-28 overflow-hidden bg-ecom-surface">
                      <img src={foto} alt={d.nome} loading="lazy" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                      <span className="absolute bottom-2 left-3 text-white font-bold text-sm leading-tight z-10">{d.nome}</span>
                    </div>
                    <div className="px-3 py-2 bg-white">
                      <p className="text-[11px] font-medium text-ecom-muted">{total} {total === 1 ? 'produto' : 'produtos'}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* ── Conteúdo ── */}
      <div className={`max-w-7xl mx-auto px-4 py-12 ${isWild ? 'pb-40' : 'pb-32'}`}>
        
        {!isWild && produtosPromo.length > 0 && (
          <section id="promocoes" className="scroll-mt-32 mb-10">
            <div className="rounded-3xl overflow-hidden border border-red-200 bg-red-50/60">
              <div className="flex items-center justify-between px-5 sm:px-8 py-4 bg-red-600 text-white">
                <h2 className="font-heading text-xl sm:text-2xl font-black uppercase tracking-tight">Promoções</h2>
                <span className="hidden sm:flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest"><BadgePercent size={15} /> Preços por tempo limitado</span>
              </div>
              <div className="p-4 sm:p-6 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                {produtosPromo.map(p => (
                  <CardEcommerce key={p.id} produto={p} qtd={qtdNoCarrinho(p.id)} onQtd={q => setQtdCarrinho(p.id, q)} onAbrir={() => abrirDetalhe(p)} promo={promoPorProduto[p.id]} />
                ))}
              </div>
            </div>
          </section>
        )}

        {bannersSecao.length > 0 && (
          <section className="mb-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {bannersSecao.map(b => (
              <button
                key={b.id}
                onClick={() => aoClicarBanner(b)}
                className={`relative overflow-hidden rounded-2xl bg-ecom-surface text-left group ${bannersSecao.length === 1 ? 'sm:col-span-2' : ''}`}
                aria-label={b.titulo}
              >
                <div className="aspect-[21/9] w-full">
                  <img
                    src={midiaUrl(b.imagemUrl)}
                    alt={b.titulo}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/25 to-transparent" />
                  {b.titulo && (
                    <div className="absolute inset-y-0 left-0 flex flex-col justify-center pl-5 sm:pl-7 pr-20">
                      {b.subtitulo && (
                        <p className="text-white/75 text-[10px] sm:text-xs font-semibold uppercase tracking-[0.2em] mb-1">{b.subtitulo}</p>
                      )}
                      <p className="font-heading font-bold text-white text-lg sm:text-2xl leading-tight line-clamp-2">{b.titulo}</p>
                    </div>
                  )}
                </div>
              </button>
            ))}
          </section>
        )}

        {categoriaFiltrada === null && produtosDestaque.length > 0 && (
          <section className="mb-10">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
        <div className="h-8 w-2 bg-primary rounded-full" />
                <h2 className={`font-heading text-2xl sm:text-3xl font-bold text-ecom-text ${ds.tituloTransform}`}>Destaques</h2>
              </div>
              <div className="hidden sm:flex items-center gap-2">
                <button onClick={() => rolarCarrossel(-1)} className="h-10 w-10 flex items-center justify-center bg-ecom-card border border-primary rounded-full hover:bg-primary hover:text-primary-foreground transition-colors">
                  <ChevronLeft size={20} />
                </button>
                <button onClick={() => rolarCarrossel(1)} className="h-10 w-10 flex items-center justify-center bg-ecom-card border border-primary rounded-full hover:bg-primary hover:text-primary-foreground transition-colors">
                  <ChevronRight size={20} />
                </button>
              </div>
            </div>
            <div
              ref={carrosselRef}
              className="flex gap-4 overflow-x-auto scrollbar-hide snap-x snap-mandatory -mx-1 px-1 pb-12"
            >
              {produtosDestaque.map(p => (
                <div key={p.id} className="w-72 sm:w-80 shrink-0 snap-start">
                  <CardCarrossel
                    produto={p}
                    qtd={qtdNoCarrinho(p.id)}
                    onQtd={q => setQtdCarrinho(p.id, q)}
                    onAbrir={() => abrirDetalhe(p)}
                    promo={promoPorProduto[p.id]}
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {carregando ? (
          <div className="flex items-center justify-center py-20 text-neutral-400 text-sm italic">Carregando catálogo...</div>
        ) : categoriasFiltradas.length === 0 ? (
          <div className="text-center py-20 text-neutral-400 text-sm italic">Nenhum produto encontrado.</div>
        ) : (
          <div className="space-y-16">
            {marcaFiltrada ? (
              <section className="scroll-mt-32">
                <FaixaMarca
                  marca={marcaFiltrada}
                  total={categoriasFiltradas.reduce((a, c) => a + c.grupos.reduce((x, g) => x + g.produtos.length, 0), 0)}
                />
                <div className="space-y-14 mt-10">
                  {categoriasFiltradas.map(({ categoria, grupos }) => {
                    const produtos = grupos.flatMap(g => g.produtos);
                    return (
                      <div key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-32">
                        <div className="flex items-center gap-3 mb-6">
                          <div className="h-7 w-2 shrink-0 bg-primary rounded-full" />
                          <div>
                            {nomeDepartamento(categoria.departamentoId) && (
                              <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted">{nomeDepartamento(categoria.departamentoId)}</p>
                            )}
                            <h2 className={`font-heading text-xl sm:text-2xl font-bold tracking-tight text-ecom-text ${ds.tituloTransform}`}>{categoria.nome}</h2>
                          </div>
                          <span className="text-[11px] font-bold uppercase tracking-widest text-ecom-muted">{produtos.length} {produtos.length === 1 ? 'produto' : 'produtos'}</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
                          {produtos.map(p => (
                            <CardEcommerce
                              key={p.id}
                              produto={p}
                              qtd={qtdNoCarrinho(p.id)}
                              onQtd={q => setQtdCarrinho(p.id, q)}
                              onAbrir={() => abrirDetalhe(p)}
                              promo={promoPorProduto[p.id]}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              categoriasFiltradas.map(({ categoria, grupos }) => {
              return (
                <section key={categoria.id} id={`cat-${categoria.id}`} className="scroll-mt-32">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="h-8 w-2 shrink-0 bg-primary rounded-full" />
                    <div>
                      {nomeDepartamento(categoria.departamentoId) && (
                        <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted">{nomeDepartamento(categoria.departamentoId)}</p>
                      )}
                      <h2 className={`font-heading text-2xl md:text-3xl font-bold tracking-tight text-ecom-text ${ds.tituloTransform}`}>
                        {categoria.nome}
                      </h2>
                    </div>
                  </div>

                  <div className="space-y-10">
                      {[...grupos]
                        .sort((a, b) => (a.marca ? 0 : 1) - (b.marca ? 0 : 1))
                        .map((grupo, gi) => {
                          const isWild = config.designEcommerce === 'wild';
                          const isPop = config.designEcommerce === 'pop';
                          
                          let gridClasses = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4 mt-5";
                          if (isWild) gridClasses = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-5 mt-6";
                          if (isPop) gridClasses = "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 sm:gap-6 mt-6";

                          return (
                          <div key={gi}>
                            {grupo.subCategoria && (
                              <div className="flex items-center gap-2 mb-3">
                                <span className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted">Subcategoria</span>
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-ecom-fill border border-ecom-border text-ecom-text text-[11px] font-bold">{grupo.subCategoria.nome}</span>
                              </div>
                            )}
                            <FaixaMarca marca={grupo.marca} total={grupo.produtos.length} />
                            <div className={gridClasses}>
                              {grupo.produtos.map(p => (
                                <CardEcommerce
                                  key={p.id}
                                  produto={p}
                                  qtd={qtdNoCarrinho(p.id)}
                                  onQtd={q => setQtdCarrinho(p.id, q)}
                                  onAbrir={() => abrirDetalhe(p)}
                                  promo={promoPorProduto[p.id]}
                                />
                              ))}
                            </div>
                          </div>
                          );
                        })}
                    </div>
                </section>
              );
            })
            )}
          </div>
        )}
      </div>

      {/* Mini barra de finalizar pedido — apenas na visualização de catálogo */}
      {vista === 'catalogo' && totalItensCarrinho > 0 && !pedidoCriado && (
        <div className={`fixed ${isWild ? 'bottom-20' : 'bottom-4'} inset-x-0 z-40 px-4 pointer-events-none`}>
          <div className="max-w-7xl mx-auto pointer-events-auto">
            <button
              onClick={abrirCarrinho}
              className={`w-full flex items-center justify-between gap-3 px-5 py-2.5 shadow-[0_10px_40px_rgba(0,0,0,0.25)] transition-transform active:scale-[0.99] bg-primary text-primary-foreground ${ds.botaoClasse} border-2 border-primary`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <span className="text-sm font-bold truncate">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
                {pesoTotalCarrinho > 0 && (
                  <span className="text-xs font-semibold whitespace-nowrap text-white/60">
                    {pesoTotalCarrinho.toFixed(2)} kg
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-bold text-white/80">
                  {valorTotalCarrinho.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </span>
                <span className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-widest whitespace-nowrap bg-ecom-card text-primary rounded-full">
                  <ShoppingBag size={16} /> Finalizar
                </span>
              </span>
            </button>
          </div>
        </div>
      )}

      {isWild && vista === 'catalogo' && (
        <footer className="bg-ecom-deep text-white/80">
          <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
            <div className="lg:col-span-2">
              <img src={midiaUrl(config.logoUrl || CONFIG_PADRAO.logoUrl)} alt={config.nomeEmpresa} className="h-12 w-auto object-contain brightness-0 invert" />
              <p className="mt-4 text-sm text-white/60 max-w-sm leading-relaxed">{config.slogan || config.subtextoHero}</p>
              {config.endereco && (
                <p className="mt-4 text-sm text-white/70 flex items-center gap-2"><MapPin size={14} className="text-ecom-tint shrink-0" /> {config.endereco}</p>
              )}
            </div>
            <div>
              <h3 className="text-white font-bold text-sm uppercase tracking-widest mb-4">Departamentos</h3>
              <ul className="space-y-2.5 text-sm">
                {todasDepartamentos.filter(d => d.id !== 0).slice(0, 6).map(d => (
                  <li key={d.id}>
                    <button onClick={() => { setFiltro(''); aplicarFiltroDepartamento(d.id); }} className="hover:text-white transition-colors text-left">{d.nome}</button>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-white font-bold text-sm uppercase tracking-widest mb-4">Atendimento</h3>
              <ul className="space-y-2.5 text-sm">
                <li><a href="https://wa.me/5581988593757" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:text-white transition-colors"><MessageCircle size={14} className="text-ecom-tint shrink-0" /> WhatsApp</a></li>
                <li className="flex items-center gap-2"><Phone size={14} className="text-ecom-tint shrink-0" /> (81) 98859-3757</li>
                <li><button onClick={abrirCarrinho} className="flex items-center gap-2 hover:text-white transition-colors"><ShoppingCart size={14} className="text-ecom-tint shrink-0" /> Meu pedido</button></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-white/10">
            <div className="max-w-7xl mx-auto px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-white/40">
              <span>© {new Date().getFullYear()} {config.nomeEmpresa}. Todos os direitos reservados.</span>
              <a
                href="https://focus-solutions.tech"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-white/50 transition-colors hover:text-white/80"
              >
                <span>Desenvolvido por</span>
                <img src="/focus-wordmark-branco.svg" alt="Focus" className="h-3.5 w-auto object-contain opacity-90" />
              </a>
            </div>
          </div>
        </footer>
      )}

      {isWild && vista === 'catalogo' && (
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-xl border-t border-ecom-border">
          <div className="grid grid-cols-5">
            <button
              onClick={() => { setVista('catalogo'); setFiltro(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
              className="flex flex-col items-center gap-1 py-2.5 text-ecom-text"
            >
              <Home size={19} /> <span className="text-[9px] font-bold uppercase tracking-wider">Início</span>
            </button>
            <button onClick={() => setMenuFiltros(true)} className="flex flex-col items-center gap-1 py-2.5 text-ecom-text">
              <LayoutGrid size={19} /> <span className="text-[9px] font-bold uppercase tracking-wider">Departamentos</span>
            </button>
            <button onClick={() => setMenuLateral(true)} className="flex flex-col items-center gap-1 py-2.5 text-ecom-text">
              <Search size={19} /> <span className="text-[9px] font-bold uppercase tracking-wider">Buscar</span>
            </button>
            <button onClick={abrirCarrinho} className="relative flex flex-col items-center gap-1 py-2.5 text-ecom-text">
              <ShoppingCart size={19} />
              {totalItensCarrinho > 0 && (
                <span className="absolute top-0.5 right-1/2 translate-x-4 h-4 min-w-4 px-1 bg-ecom-warn text-ecom-warn-foreground text-[9px] font-black rounded-full flex items-center justify-center">
                  {totalItensCarrinho}
                </span>
              )}
              <span className="text-[9px] font-bold uppercase tracking-wider">Carrinho</span>
            </button>
            <button onClick={() => setContaAberta(true)} className="flex flex-col items-center gap-1 py-2.5 text-ecom-text">
              <User size={19} /> <span className="text-[9px] font-bold uppercase tracking-wider">Conta</span>
            </button>
          </div>
        </nav>
      )}

        </div>
      )}

      {/* ── Aba lateral: Conta do cliente ── */}
      {contaAberta && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setContaAberta(false)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-md bg-ecom-surface shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-primary-foreground">
              <h2 className="font-heading font-bold text-xl">Minha Conta</h2>
              <button onClick={() => setContaAberta(false)} className="p-2 rounded-full hover:bg-white/10 transition-colors"><X size={22} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {!acessado ? (
                <div>
                  <div className="flex flex-col items-center text-center mb-6 mt-2">
                    <div className="h-16 w-16 rounded-full bg-ecom-card border border-ecom-border flex items-center justify-center mb-4">
                      <User size={28} className="text-ecom-text" />
                    </div>
                    <p className="font-heading font-bold text-ecom-text text-lg">Acesse sua conta</p>
                    <p className="text-sm text-ecom-muted mt-1">Informe seu CPF ou CNPJ para consultar seus dados e pedidos.</p>
                  </div>
                  <div className="relative">
                    <IdCard size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ecom-muted" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cpfAcesso}
                      onChange={e => setCpfAcesso(mascaraCpfCnpj(e.target.value))}
                      onKeyDown={e => { if (e.key === 'Enter') acessarConta(); }}
                      placeholder="CPF ou CNPJ"
                      className="w-full h-12 pl-11 pr-4 bg-ecom-card border border-primary rounded-full focus:outline-none text-sm font-medium text-ecom-text placeholder:text-ecom-muted transition-all focus:ring-2 focus:ring-primary"
                    />
                  </div>
                  {erroAcesso && <p className="text-xs text-red-600 font-medium mt-2">{erroAcesso}</p>}
                  <button
                    onClick={acessarConta}
                    disabled={buscandoAcesso}
                    className={`mt-4 w-full h-12 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs ${ds.botaoClasse} transition-colors flex items-center justify-center gap-2 disabled:opacity-60`}
                  >
                    {buscandoAcesso ? <><Loader2 size={16} className="animate-spin" /> Acessando...</> : <><KeyRound size={16} /> Acessar</>}
                  </button>
                </div>
              ) : (
                <div>
                  {clienteAcesso ? (
                  <div className="bg-ecom-card rounded-2xl border border-ecom-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-heading font-bold text-ecom-text text-lg leading-tight truncate">{clienteAcesso.nomeFantasia || clienteAcesso.razaoSocialNome}</p>
                        <p className="text-xs text-ecom-muted mt-0.5">{clienteAcesso.cpfCnpj}</p>
                      </div>
                      <button onClick={sairConta} title="Sair" className="flex items-center gap-1.5 px-3 py-2 bg-ecom-fill hover:bg-ecom-fill text-ecom-text text-xs font-bold rounded-full transition-colors shrink-0">
                        <LogOut size={13} /> Sair
                      </button>
                    </div>
                    {(clienteAcesso.telefone || clienteAcesso.email) && (
                      <div className="mt-3 space-y-1 text-sm text-ecom-muted">
                        {clienteAcesso.telefone && <p className="flex items-center gap-2"><Phone size={14} className="text-ecom-muted shrink-0" /> {clienteAcesso.telefone}</p>}
                        {clienteAcesso.email && <p className="flex items-center gap-2 truncate">{clienteAcesso.email}</p>}
                      </div>
                    )}
                    {clienteAcesso.logradouro && (
                      <p className="mt-3 text-sm text-ecom-muted flex items-center gap-2">
                        <MapPin size={14} className="text-ecom-muted shrink-0" />
                        {[clienteAcesso.logradouro, clienteAcesso.numero, clienteAcesso.bairro, clienteAcesso.cidade, clienteAcesso.estado].filter(Boolean).join(', ')}
                      </p>
                    )}
                    {clienteAcesso.vendedor?.nome && (
                      <p className="mt-3 text-xs text-ecom-muted font-medium">Vendedor: {clienteAcesso.vendedor.nome}</p>
                    )}
                  </div>
                  ) : (
                  <div className="bg-ecom-card rounded-2xl border border-ecom-border p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-heading font-bold text-ecom-text text-lg leading-tight truncate">Conta do cliente</p>
                        <p className="text-xs text-ecom-muted mt-0.5">{cpfAcesso}</p>
                      </div>
                      <button onClick={sairConta} title="Sair" className="flex items-center gap-1.5 px-3 py-2 bg-ecom-fill hover:bg-ecom-fill text-ecom-text text-xs font-bold rounded-full transition-colors shrink-0">
                        <LogOut size={13} /> Sair
                      </button>
                    </div>
                  </div>
                  )}

                  <p className="text-[10px] uppercase tracking-widest font-bold text-ecom-muted mt-6 mb-2 flex items-center gap-2">
                    <Package size={14} /> Meus Pedidos ({pedidosAcesso.length})
                  </p>
                  {pedidosAcesso.length === 0 ? (
                    <div className="bg-ecom-card rounded-2xl border border-dashed border-ecom-border p-8 text-center">
                      <Package size={28} className="mx-auto text-ecom-muted mb-2" />
                      <p className="text-sm text-ecom-muted font-medium">Nenhum pedido encontrado.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pedidosAcesso.map(p => (
                        <div key={p.id} className="bg-ecom-card rounded-2xl border border-ecom-border overflow-hidden">
                          <button
                            onClick={() => setPedidoAberto(pedidoAberto === p.id ? null : p.id)}
                            className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-ecom-surface transition-colors"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ecom-text">Pedido #{p.id}</p>
                              <p className="text-xs text-ecom-muted flex items-center gap-1 mt-0.5"><CalendarDays size={12} /> {formatarData(p.dataCriacao)} · {p.tipoEntrega}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-full ${corStatus(p.status)}`}>{labelStatus(p.status)}</span>
                              <ChevronRight size={16} className={`text-ecom-muted transition-transform ${pedidoAberto === p.id ? 'rotate-90' : ''}`} />
                            </div>
                          </button>
                          {pedidoAberto === p.id && (
                            <div className="border-t border-ecom-border px-4 py-3 bg-ecom-surface">
                              <div className="space-y-1.5">
                                {p.itens.map(i => (
                                  <div key={i.id} className="flex items-center justify-between gap-3 text-sm">
                                    <span className="text-ecom-text min-w-0 truncate">{i.quantidade}x {i.produto?.nome ?? `Produto #${i.produtoId}`}</span>
                                    <span className="text-ecom-text font-bold shrink-0">{formatPreco((i.precoUnitario || 0) * i.quantidade)}</span>
                                  </div>
                                ))}
                              </div>
                              {p.pagamento && <p className="text-xs text-ecom-muted mt-2">Pagamento: {p.pagamento}</p>}
                              {p.observacao && <p className="text-xs text-ecom-muted mt-1">Obs.: {p.observacao}</p>}
                              <div className="flex items-center justify-between mt-3 pt-3 border-t border-ecom-border">
                                <span className="text-xs text-ecom-muted font-medium">Total</span>
                                <span className="text-lg font-black text-ecom-text">{formatPreco(p.valorFinal || p.valorTotal)}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ── Drawer lateral: Filtros ── */}
      {menuFiltros && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMenuFiltros(false)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-sm bg-ecom-surface shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-primary-foreground">
              <h2 className="font-heading font-bold text-xl">Filtros</h2>
              <button onClick={() => setMenuFiltros(false)} className="p-2 rounded-full hover:bg-white/10 transition-colors"><X size={22} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <PainelFiltros
                todasDepartamentos={todasDepartamentos}
                marcas={marcas}
                departamentoFiltrado={departamentoFiltrado}
                filtroMarcaId={marcaFiltradaId}
                aoSelecionarDepartamento={aplicarFiltroDepartamento}
                aoSelecionarMarca={aplicarFiltroMarca}
              />
            </div>
          </div>
        </div>
      )}
      {/* ── Drawer lateral: Carrinho ── */}
      {carrinhoDrawer && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setCarrinhoDrawer(false)} />
          <div className="absolute right-0 top-0 h-full w-full max-w-md bg-ecom-surface shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 bg-primary text-primary-foreground">
              <h2 className="font-heading font-bold text-xl">Seu Pedido</h2>
              <button onClick={() => setCarrinhoDrawer(false)} className="p-2 rounded-full hover:bg-white/10 transition-colors"><X size={22} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              {carrinho.size === 0 ? (
                <div className="text-center py-16">
                  <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full mb-6 bg-ecom-card border border-ecom-strong">
                    <ShoppingCart size={36} className="text-ecom-text" />
                  </div>
                  <h2 className="font-heading text-2xl font-bold text-ecom-text">Seu carrinho está vazio</h2>
                  <p className="mt-2 text-ecom-muted font-medium">Navegue pelo catálogo e adicione produtos ao carrinho.</p>
                  <button onClick={() => setCarrinhoDrawer(false)} className={`mt-8 px-10 py-4 font-bold text-sm transition-colors shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground ${ds.botaoClasse}`}>
                    Ver produtos
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {produtosCarrinho.map(({ produto, quantidade }) => (
                    <div key={produto.id} className="flex items-center gap-3 p-3 rounded-2xl border border-ecom-border bg-ecom-card">
                      <div className="w-14 h-14 shrink-0 rounded-xl overflow-hidden bg-ecom-surface border border-ecom-border flex items-center justify-center">
                        {produtoImagemUrl(produto) ? (
                          <img src={produtoImagemUrl(produto)} alt={produto.nome} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-ecom-muted text-[8px] font-bold uppercase tracking-widest text-center">Sem foto</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold truncate text-ecom-text text-sm">{produto.nome}</p>
                        <p className="text-sm text-ecom-muted font-medium"><PrecoUnidade preco={precoComPromoProduto(produto, quantidade)} produto={produto} sufixo="un." /></p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <button onClick={() => setQtdCarrinho(produto.id, quantidade - 1)} className="h-7 w-7 flex items-center justify-center rounded-full border border-ecom-border bg-ecom-card hover:bg-ecom-fill transition-colors text-ecom-text"><Minus size={14} /></button>
                            <span className="w-8 text-center text-sm font-bold text-ecom-text">{quantidade}</span>
                            <button onClick={() => setQtdCarrinho(produto.id, quantidade + 1)} className="h-7 w-7 flex items-center justify-center rounded-full border border-ecom-border bg-ecom-card hover:bg-ecom-fill transition-colors text-ecom-text"><Plus size={14} /></button>
                          </div>
                          <span className="text-sm font-bold text-ecom-text">{formatPreco(precoComPromoProduto(produto, quantidade) * quantidade)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {carrinho.size > 0 && (
              <div className="border-t border-ecom-border p-5 bg-ecom-surface space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ecom-muted font-medium">Total de itens</span>
                  <span className="font-bold text-ecom-text">{totalItensCarrinho} {totalItensCarrinho === 1 ? 'item' : 'itens'}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ecom-muted font-medium">Peso total</span>
                  <span className="font-bold text-ecom-text">{pesoTotalCarrinho.toFixed(2)} kg</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ecom-muted font-medium">Total</span>
                  <span className="text-xl font-black text-ecom-text">{valorTotalCarrinho.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</span>
                </div>
                <button
                  onClick={() => { setCarrinhoDrawer(false); setModoCheckout('rapido'); }}
                  className={`w-full py-4 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm ${ds.botaoClasse} transition-colors shadow-sm flex items-center justify-center gap-2`}
                >
                  <ShoppingBag size={18} /> Finalizar Pedido
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>

    {/* Modal: Escolha de modo de checkout — Rápido (sem cadastro) vs Conta */}
    <ModalEscolhaCheckout
      mostrar={modoCheckout !== null}
      onClose={() => setModoCheckout(null)}
      onRapido={() => {
        setModoCheckout(null);
        setVista('carrinho');
      }}
      onConta={() => {
        setModoCheckout(null);
        // Já identificado nesta sessão de checkout: segue direto para o
        // carrinho. Reabrir o modal de acesso/cadastro para quem já está
        // logado obrigava o cliente a digitar o CPF de novo.
        if (acessado && cpfAcessado) {
          setVista('carrinho');
        } else {
          setContaAberta(true);
        }
      }}
      clienteLogado={acessado ? (clienteAcesso?.razaoSocialNome || null) : null}
    />
    </>
  );
}

// Modal: Escolha de modo de checkout — Rápido (sem cadastro) vs Conta
interface ModalEscolhaCheckoutProps {
  mostrar: boolean;
  onClose: () => void;
  onRapido: () => void;
  onConta: () => void;
  /** Nome do cliente já identificado no checkout, se houver. */
  clienteLogado?: string | null;
}

const ModalEscolhaCheckout = ({ mostrar, onClose, onRapido, onConta, clienteLogado }: ModalEscolhaCheckoutProps) => {
  if (!mostrar) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-ecom-surface p-6 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-bold text-ecom-text">Como você quer finalizar?</h2>
          <button onClick={onClose} className="p-2 hover:bg-ecom-card rounded-xl transition-colors"><X size={22} /></button>
        </div>

        <div className="space-y-4">
          {/* Opção 1: Cliente Rápido (sem cadastro) */}
          <button
            onClick={() => onRapido()}
            className="w-full p-5 bg-ecom-surface border border-ecom-border rounded-2xl text-left hover:border-primary/40 hover:bg-ecom-surface/80 transition-all flex items-start gap-4"
          >
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
              <Zap size={24} className="text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-ecom-text">Comprar sem cadastro</h3>
              <p className="text-xs text-ecom-muted mt-1">Preencha apenas o essencial: nome, telefone, CPF/CNPJ e endereço. Ideal para compras rápidas.</p>
            </div>
          </button>

          <div className="h-px bg-ecom-border" />

          {/* Opção 2: Cliente Cadastrado */}
          <button
            onClick={() => onConta()}
            className="w-full p-5 bg-ecom-surface border border-ecom-border rounded-2xl text-left hover:border-primary/40 hover:bg-ecom-surface/80 transition-all flex items-start gap-4"
          >
            <div className="h-12 w-12 rounded-xl bg-emerald-600/10 flex items-center justify-center shrink-0">
              <User size={24} className="text-emerald-600" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-ecom-text">{clienteLogado ? `Continuar como ${clienteLogado}` : 'Acessar minha conta'}</h3>
              <p className="text-xs text-ecom-muted mt-1">
                {clienteLogado
                  ? 'Você já está identificado: seus dados, endereço e carrinho salvos serão usados no pedido.'
                  : 'Acesse com CPF/CNPJ para usar endereços salvos, ver histórico de pedidos, carrinho salvo e acompanhar entregas.'}
              </p>
            </div>
          </button>

          <p className="text-[11px] text-ecom-muted text-center mt-2">
            Ao continuar, você concorda com nossos <a href="#" className="underline hover:text-primary">Termos de Uso</a> e <a href="#" className="underline hover:text-primary">Política de Privacidade</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
