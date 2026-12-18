import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Check, Copy, Eye, GripVertical, Loader2,
  Monitor, Plus, RotateCcw, Save, Smartphone, Trash2, X,
} from 'lucide-react';
import { useSistemaStore } from '../store/sistemaStore';
import {
  FONTES_ECOMMERCE,
} from '../store/sistemaStore';
import {
  SECTION_REGISTRY,
  listThemes,
  legacyConfigToStorefrontConfig,
  ensureStorefrontConfig,
  type StorefrontConfig,
  type StorefrontIdentity,
  type StorefrontSectionInstance,
  type StorefrontSectionType,
} from '../storefront';
import { toast } from '../store/alertaStore';
import {tenantHeaders, authHeaders} from '../services/tenantSetup';
import { produtoService, type Produto } from '../services/produtoService';
import { categoriaService, type Categoria } from '../services/categoriaService';
import { produtoImagemUrl } from '../utils/imageUrl';

interface DadosVitrine {
  nomeLoja: string;
  categorias: Categoria[];
  produtos: Produto[];
}

const moeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

type DeviceMode = 'desktop' | 'mobile';

function SectionPreview({ section, dados }: { section: StorefrontSectionInstance; dados: DadosVitrine }) {
  const s = section.settings as Record<string, any>;
  if (!section.enabled) return null;
  switch (section.type) {
    case 'header':
      return (
        <div className="flex items-center gap-3 border-b border-black/10 px-5 py-3 text-[11px]">
          <span className="font-heading text-base font-bold">{dados.nomeLoja || 'Sua loja'}</span>
          <div className="ml-4 flex-1 rounded border border-black/10 bg-white/60 px-3 py-1.5 text-black/40">Buscar produtos...</div>
          {s.showAccount !== false && <span>Conta</span>}
          {s.showCart !== false && <span>Carrinho</span>}
        </div>
      );
    case 'hero':
      return (
        <div className="relative min-h-[180px] overflow-hidden bg-zinc-800 p-6 text-white">
          <div className="absolute inset-0 opacity-25" style={{ background: 'radial-gradient(circle at 70% 40%, #fff5 0, transparent 60%)' }} />
          <div className="relative max-w-md">
            <p className="text-[10px] uppercase tracking-widest text-white/70">Banner principal</p>
            <h3 className="mt-2 font-heading text-2xl font-bold">{s.title || 'Título do seu banner'}</h3>
            <p className="mt-1 text-xs text-white/70">{s.subtitle || 'Subtítulo do banner'}</p>
            <span className="mt-4 inline-block rounded bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-black">{s.ctaLabel || 'Ver produtos'}</span>
          </div>
        </div>
      );
    case 'ticker':
      return <div className="bg-primary px-4 py-2 text-center text-[10px] font-semibold text-primary-foreground">{s.text || 'Frete rápido para toda a região · Atendimento pelo WhatsApp'}</div>;
    case 'categories': {
      const limite = Number(s.maxItems) > 0 ? Number(s.maxItems) : 12;
      const itens = dados.categorias.slice(0, limite);
      return (
        <div className="px-5 py-5">
          <h3 className="font-heading text-lg font-bold">{s.title || 'Categorias'}</h3>
          {itens.length === 0 ? (
            <p className="mt-2 text-[10px] text-black/40">Nenhuma categoria cadastrada nesta loja.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {itens.map((c) => (
                <span key={c.id} className="rounded-full border border-black/10 px-3 py-1.5 text-[10px]">{c.nome}</span>
              ))}
            </div>
          )}
        </div>
      );
    }
    case 'featured_products':
    case 'product_grid': {
      const colunas = Math.min(Number(s.columnsDesktop) || 4, 4);
      const limite = Number(s.maxProducts) > 0 ? Number(s.maxProducts) : 8;
      const base = section.type === 'product_grid'
        ? dados.produtos
        : [...dados.produtos].sort((a, b) => Number(b.destaque) - Number(a.destaque));
      const itens = base.slice(0, Math.min(limite, 8));
      return (
        <div className="px-5 py-5">
          <h3 className="font-heading text-lg font-bold">{s.title || 'Produtos'}</h3>
          {s.subtitle && <p className="text-[10px] text-black/50">{s.subtitle}</p>}
          {itens.length === 0 ? (
            <p className="mt-2 text-[10px] text-black/40">Nenhum produto cadastrado nesta loja.</p>
          ) : (
            <div className="mt-3 grid gap-3" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}>
              {itens.map((p) => (
                <div key={p.id} className="rounded-lg border border-black/10 bg-white p-2">
                  {produtoImagemUrl(p) ? (
                    <img src={produtoImagemUrl(p)} alt={p.nome} className="aspect-square w-full rounded object-cover" />
                  ) : (
                    <div className="flex aspect-square items-center justify-center rounded bg-zinc-100 text-[9px] text-black/30">Sem foto</div>
                  )}
                  <p className="mt-2 truncate text-[10px] font-semibold">{p.nome}</p>
                  {s.showPrice !== false && <p className="text-[10px] font-bold">{moeda(p.precoVarejo)}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }
    case 'promo_banner':
      return (
        <div className="m-5 rounded bg-primary p-5 text-primary-foreground">
          <p className="text-[10px] uppercase tracking-widest opacity-70">Promoção</p>
          <h3 className="font-heading text-xl font-bold">{s.title || 'Oferta especial'}</h3>
          <p className="text-xs opacity-80">{s.subtitle || 'Aproveite!'}</p>
        </div>
      );
    case 'benefits':
      return (
        <div className="grid grid-cols-3 gap-3 px-5 py-5 text-center text-[10px]">
          {(s.items || []).map((i: any, idx: number) => <div key={idx}><p className="font-bold">{i.title}</p><p className="text-black/50">{i.text}</p></div>)}
        </div>
      );
    case 'brands':
      return <div className="px-5 py-5 text-center text-xs font-semibold tracking-widest">{s.title || 'Marcas'}</div>;
    case 'testimonials':
      return (
        <div className="px-5 py-5 text-center">
          <p className="font-heading text-lg font-bold">{s.title || 'Depoimentos'}</p>
          <p className="mt-1 text-[10px] text-black/40">Os depoimentos da loja aparecem aqui.</p>
        </div>
      );
    case 'footer':
      return <div className="bg-zinc-900 px-5 py-6 text-center text-[10px] text-white/60">{s.customText || `© ${dados.nomeLoja || 'Sua loja'} · Desenvolvido por Focus`}</div>;
    default:
      return null;
  }
}

function identityCss(identity: StorefrontIdentity): React.CSSProperties {
  const radiusMap: Record<string, string> = { none: '0px', sm: '4px', md: '10px', lg: '18px', full: '999px' };
  const shadowMap: Record<string, string> = {
    none: 'none', soft: '0 2px 14px rgba(0,0,0,0.06)', strong: '0 12px 32px rgba(0,0,0,0.16)',
  };
  return {
    '--color-primary': identity.buttonColor,
    '--color-primary-foreground': identity.buttonTextColor,
    '--color-accent': identity.accentColor,
    '--color-ecom-bg': identity.backgroundColor,
    '--color-ecom-card': identity.surfaceColor,
    '--color-ecom-surface': identity.surfaceColor,
    '--color-ecom-text': identity.textColor,
    '--color-ecom-muted': identity.mutedTextColor,
    '--color-ecom-border': identity.borderColor,
    '--sf-radius': radiusMap[identity.radius] ?? '10px',
    '--sf-shadow': shadowMap[identity.shadow] ?? shadowMap.soft,
    backgroundColor: identity.backgroundColor,
    color: identity.textColor,
  } as React.CSSProperties;
}

export default function PersonalizarLoja() {
  const config = useSistemaStore((s) => s.config);
  // Catálogo real da loja: a pré-visualização não inventa produtos nem categorias.
  const [catalogo, setCatalogo] = useState<{ categorias: Categoria[]; produtos: Produto[] }>({ categorias: [], produtos: [] });

  useEffect(() => {
    let ativo = true;
    void Promise.all([categoriaService.getCategorias(), produtoService.getProdutos()]).then(([categorias, produtos]) => {
      if (ativo) setCatalogo({ categorias, produtos });
    });
    return () => { ativo = false; };
  }, []);

  const dados: DadosVitrine = { nomeLoja: config.nomeEmpresa, ...catalogo };
  // Um único objeto inicial para os dois estados: gerar dois config com IDs
  // aleatórios deixaria o indicador "Não publicado" ligado antes de carregar.
  const initial = useRef<StorefrontConfig | null>(null);
  if (!initial.current) initial.current = legacyConfigToStorefrontConfig(config);
  const [storefront, setStorefront] = useState<StorefrontConfig>(initial.current);
  const [savedSnapshot, setSavedSnapshot] = useState<StorefrontConfig>(() => JSON.parse(JSON.stringify(initial.current)));
  const [device, setDevice] = useState<DeviceMode>('desktop');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishedSnapshot, setPublishedSnapshot] = useState<StorefrontConfig | null>(null);
  const dragId = useRef<string | null>(null);
  // A config da loja chega em paralelo e o efeito roda de novo quando ela muda.
  // Sem este contador, uma resposta antiga podia sobrescrever a mais recente.
  const requisicao = useRef(0);

  const carregar = useCallback(async () => {
    const atual = ++requisicao.current;
    setLoading(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/storefront`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (atual !== requisicao.current) return;
      if (resp.ok) {
        const data = await resp.json();
        const base = data.storefrontPublishedJson ? JSON.parse(data.storefrontPublishedJson) : undefined;
        const draft = data.storefrontDraftJson ? JSON.parse(data.storefrontDraftJson) : undefined;
        const configFinal = ensureStorefrontConfig(draft ?? base, config);
        setStorefront(configFinal);
        setSavedSnapshot(JSON.parse(JSON.stringify(configFinal)));
        setPublishedSnapshot(base ? ensureStorefrontConfig(base, config) : null);
      } else {
        const fallback = legacyConfigToStorefrontConfig(config);
        setStorefront(fallback);
        setSavedSnapshot(fallback);
        setPublishedSnapshot(null);
      }
    } catch {
      if (atual !== requisicao.current) return;
      const fallback = legacyConfigToStorefrontConfig(config);
      setStorefront(fallback);
      setSavedSnapshot(fallback);
      setPublishedSnapshot(null);
    } finally {
      if (atual === requisicao.current) setLoading(false);
    }
  }, [config]);

  useEffect(() => { void carregar(); }, [carregar]);

  const dirty = useMemo(() => JSON.stringify(storefront) !== JSON.stringify(savedSnapshot), [storefront, savedSnapshot]);
  // Rascunho diferente do que está no ar: salvar não basta, falta publicar.
  const naoPublicado = useMemo(
    () => !publishedSnapshot || JSON.stringify(savedSnapshot) !== JSON.stringify(publishedSnapshot),
    [savedSnapshot, publishedSnapshot],
  );
  const sections = storefront.pages.home.sections;
  const selected = sections.find((s) => s.id === selectedId) ?? null;

  const updateIdentity = (key: keyof StorefrontIdentity, value: any) => {
    setStorefront((prev) => ({ ...prev, identity: { ...prev.identity, [key]: value } as StorefrontIdentity }));
  };

  const updateSection = (id: string, patch: Partial<StorefrontSectionInstance>) => {
    setStorefront((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        home: {
          ...prev.pages.home,
          sections: prev.pages.home.sections.map((s) => s.id === id ? { ...s, ...patch } : s),
        },
      },
    }));
  };

  const updateSetting = (id: string, key: string, value: unknown) => {
    setStorefront((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        home: {
          ...prev.pages.home,
          sections: prev.pages.home.sections.map((s) => s.id === id ? { ...s, settings: { ...s.settings, [key]: value } } : s),
        },
      },
    }));
  };

  const reorder = (fromId: string, toId: string) => {
    if (fromId === toId) return;
    setStorefront((prev) => {
      const list = [...prev.pages.home.sections];
      const from = list.findIndex((s) => s.id === fromId);
      const to = list.findIndex((s) => s.id === toId);
      if (from < 0 || to < 0) return prev;
      const [item] = list.splice(from, 1);
      list.splice(to, 0, item);
      return { ...prev, pages: { ...prev.pages, home: { ...prev.pages.home, sections: list } } };
    });
  };

  const move = (id: string, delta: number) => {
    const idx = sections.findIndex((s) => s.id === id);
    const target = sections[idx + delta];
    if (target) reorder(id, target.id);
  };

  const addSection = (type: StorefrontSectionType) => {
    const def = SECTION_REGISTRY[type];
    const section: StorefrontSectionInstance = {
      id: `${type}_${Math.random().toString(36).slice(2, 10)}`,
      type,
      enabled: true,
      settings: { ...def.defaults },
    };
    setStorefront((prev) => ({
      ...prev,
      pages: { ...prev.pages, home: { ...prev.pages.home, sections: [...prev.pages.home.sections, section] } },
    }));
    setSelectedId(section.id);
  };

  const duplicateSection = (section: StorefrontSectionInstance) => {
    const copy: StorefrontSectionInstance = {
      ...section,
      id: `${section.type}_${Math.random().toString(36).slice(2, 10)}`,
      settings: JSON.parse(JSON.stringify(section.settings)),
    };
    setStorefront((prev) => {
      const list = [...prev.pages.home.sections];
      list.splice(list.findIndex((s) => s.id === section.id) + 1, 0, copy);
      return { ...prev, pages: { ...prev.pages, home: { ...prev.pages.home, sections: list } } };
    });
    setSelectedId(copy.id);
  };

  const removeSection = (id: string) => {
    setStorefront((prev) => ({
      ...prev,
      pages: { ...prev.pages, home: { ...prev.pages.home, sections: prev.pages.home.sections.filter((s) => s.id !== id) } },
    }));
    if (selectedId === id) setSelectedId(null);
  };

  const salvarRascunho = async () => {
    setSaving(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/storefront/draft`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify({ draftJson: JSON.stringify(storefront), schemaVersion: storefront.schemaVersion }),
      });
      if (!resp.ok) throw new Error('falha');
      setSavedSnapshot(JSON.parse(JSON.stringify(storefront)));
      toast('Rascunho salvo. Suas alterações ainda não estão publicadas.');
    } catch {
      toast('Não foi possível salvar o rascunho.');
    } finally {
      setSaving(false);
    }
  };

  const publicar = async () => {
    setSaving(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/storefront/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify({ draftJson: JSON.stringify(storefront), schemaVersion: storefront.schemaVersion }),
      });
      if (!resp.ok) throw new Error('falha');
      const copia = JSON.parse(JSON.stringify(storefront)) as StorefrontConfig;
      setSavedSnapshot(copia);
      setPublishedSnapshot(JSON.parse(JSON.stringify(copia)));
      toast('Alterações publicadas. A loja pública já está atualizada.');
      await useSistemaStore.getState().carregar();
    } catch {
      toast('Não foi possível publicar as alterações.');
    } finally {
      setSaving(false);
    }
  };

  const descartar = async () => {
    setSaving(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/storefront/discard`, {
        method: 'POST',
        headers: { ...tenantHeaders(), ...authHeaders() },
      });
      if (!resp.ok) throw new Error('falha');
      await carregar();
      toast('Alterações descartadas. A versão publicada foi restaurada.');
    } catch {
      toast('Não foi possível descartar as alterações.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-muted/20">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b bg-background px-5 py-3">
        <div>
          <h1 className="font-heading text-lg font-bold">Personalizar loja</h1>
          <p className="text-[11px] text-muted-foreground">Página: Início · Tema: {listThemes().find((t) => t.id === storefront.theme)?.name ?? storefront.theme}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {dirty ? (
            <span className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Alterações não salvas</span>
          ) : naoPublicado ? (
            <span className="flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-700"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />Rascunho não publicado</span>
          ) : (
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-700"><Check size={11} />Publicado</span>
          )}
          <button onClick={() => void salvarRascunho()} disabled={saving || !dirty} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold disabled:opacity-40"><Save size={14} />Salvar rascunho</button>
          <button onClick={() => void publicar()} disabled={saving || (!dirty && !naoPublicado)} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-40"><Eye size={14} />Publicar</button>
          <button onClick={() => void descartar()} disabled={saving || (!dirty && !naoPublicado)} className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold disabled:opacity-40"><RotateCcw size={14} />Descartar</button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Painel lateral */}
        <aside className="w-full shrink-0 overflow-y-auto border-b bg-background p-4 lg:w-96 lg:border-b-0 lg:border-r">
          <PanelTitle>Tema</PanelTitle>
          <div className="mt-2 grid grid-cols-1 gap-2">
            {listThemes().map((t) => (
              <button key={t.id} onClick={() => setStorefront((p) => ({ ...p, theme: t.id }))} className={`rounded-lg border p-3 text-left transition-colors ${storefront.theme === t.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`}>
                <div className="flex items-center justify-between"><span className="text-sm font-bold">{t.name}</span>{storefront.theme === t.id && <Check size={14} className="text-primary" />}</div>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{t.description}</p>
              </button>
            ))}
          </div>

          <PanelTitle className="mt-6">Identidade visual</PanelTitle>
          <div className="mt-2 space-y-3">
            <ColorField label="Cor primária" value={storefront.identity.primaryColor} onChange={(v) => updateIdentity('primaryColor', v)} />
            <ColorField label="Cor secundária" value={storefront.identity.secondaryColor} onChange={(v) => updateIdentity('secondaryColor', v)} />
            <ColorField label="Cor de fundo" value={storefront.identity.backgroundColor} onChange={(v) => updateIdentity('backgroundColor', v)} />
            <ColorField label="Cor da superfície" value={storefront.identity.surfaceColor} onChange={(v) => updateIdentity('surfaceColor', v)} />
            <ColorField label="Cor dos textos" value={storefront.identity.textColor} onChange={(v) => updateIdentity('textColor', v)} />
            <ColorField label="Textos secundários" value={storefront.identity.mutedTextColor} onChange={(v) => updateIdentity('mutedTextColor', v)} />
            <ColorField label="Cor dos botões" value={storefront.identity.buttonColor} onChange={(v) => updateIdentity('buttonColor', v)} />
            <ColorField label="Texto dos botões" value={storefront.identity.buttonTextColor} onChange={(v) => updateIdentity('buttonTextColor', v)} />
            <ColorField label="Bordas" value={storefront.identity.borderColor} onChange={(v) => updateIdentity('borderColor', v)} />
            <ColorField label="Destaque" value={storefront.identity.accentColor} onChange={(v) => updateIdentity('accentColor', v)} />
            <SelectField label="Fonte dos títulos" value={storefront.identity.headingFont} onChange={(v) => updateIdentity('headingFont', v)} options={Object.entries(FONTES_ECOMMERCE).map(([k, v]) => ({ value: k, label: v.nome }))} />
            <SelectField label="Fonte dos textos" value={storefront.identity.bodyFont} onChange={(v) => updateIdentity('bodyFont', v)} options={Object.entries(FONTES_ECOMMERCE).map(([k, v]) => ({ value: k, label: v.nome }))} />
            <div className="grid grid-cols-2 gap-2">
              <SelectField label="Arredondamento" value={storefront.identity.radius} onChange={(v) => updateIdentity('radius', v)} options={[{value:'none',label:'Nenhum'},{value:'sm',label:'Pequeno'},{value:'md',label:'Médio'},{value:'lg',label:'Grande'},{value:'full',label:'Total'}]} />
              <SelectField label="Sombra" value={storefront.identity.shadow} onChange={(v) => updateIdentity('shadow', v)} options={[{value:'none',label:'Nenhuma'},{value:'soft',label:'Suave'},{value:'strong',label:'Forte'}]} />
              <SelectField label="Espaçamento" value={storefront.identity.spacing} onChange={(v) => updateIdentity('spacing', v)} options={[{value:'compact',label:'Compacto'},{value:'normal',label:'Normal'},{value:'comfortable',label:'Amplo'}]} />
              <SelectField label="Largura" value={storefront.identity.contentWidth} onChange={(v) => updateIdentity('contentWidth', v)} options={[{value:'narrow',label:'Estreita'},{value:'normal',label:'Normal'},{value:'wide',label:'Larga'}]} />
              <SelectField label="Cards" value={storefront.identity.cardStyle} onChange={(v) => updateIdentity('cardStyle', v)} options={[{value:'flat',label:'Simples'},{value:'bordered',label:'Com borda'},{value:'elevated',label:'Elevado'}]} />
              <SelectField label="Imagem produto" value={storefront.identity.productImageRatio} onChange={(v) => updateIdentity('productImageRatio', v)} options={[{value:'1:1',label:'Quadrada'},{value:'4:5',label:'Vertical'},{value:'3:4',label:'Retrato'}]} />
            </div>
          </div>

          <PanelTitle className="mt-6">Seções da página inicial</PanelTitle>
          <div className="mt-2 space-y-1.5">
            {sections.map((section) => {
              const def = SECTION_REGISTRY[section.type];
              const isSelected = section.id === selectedId;
              return (
                <div
                  key={section.id}
                  draggable
                  onDragStart={() => { dragId.current = section.id; }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragId.current) reorder(dragId.current, section.id); dragId.current = null; }}
                  className={`group flex items-center gap-2 rounded-lg border px-2 py-2 text-xs ${isSelected ? 'border-primary bg-primary/5' : 'border-transparent hover:border-border'}`}
                >
                  <GripVertical size={13} className="shrink-0 text-muted-foreground" />
                  <button onClick={() => setSelectedId(section.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                    <span className="truncate font-semibold">{def.label}</span>
                    {!section.enabled && <span className="text-[9px] text-muted-foreground">(oculta)</span>}
                  </button>
                  <button onClick={() => updateSection(section.id, { enabled: !section.enabled })} title={section.enabled ? 'Ocultar' : 'Exibir'} className="text-muted-foreground hover:text-foreground"><Eye size={13} /></button>
                  <button onClick={() => move(section.id, -1)} title="Subir" className="text-muted-foreground hover:text-foreground"><ArrowUp size={12} /></button>
                  <button onClick={() => move(section.id, 1)} title="Descer" className="text-muted-foreground hover:text-foreground"><ArrowDown size={12} /></button>
                  {def.duplicable && <button onClick={() => duplicateSection(section)} title="Duplicar" className="text-muted-foreground hover:text-foreground"><Copy size={12} /></button>}
                  {def.removable && <button onClick={() => removeSection(section.id)} title="Remover" className="text-muted-foreground hover:text-foreground"><Trash2 size={12} /></button>}
                </div>
              );
            })}
          </div>

          <details className="mt-3 rounded-lg border p-3 text-xs">
            <summary className="cursor-pointer font-semibold">Adicionar seção</summary>
            <div className="mt-2 space-y-1">
              {Object.values(SECTION_REGISTRY).filter((d) => d.multiple || !sections.some((s) => s.type === d.type)).map((d) => (
                <button key={d.type} onClick={() => addSection(d.type)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-muted">
                  <Plus size={12} /> {d.label}
                </button>
              ))}
            </div>
          </details>

          {selected && (
            <div className="mt-6 rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center justify-between">
                <PanelTitle>{SECTION_REGISTRY[selected.type].label}</PanelTitle>
                <button onClick={() => setSelectedId(null)} className="text-muted-foreground"><X size={14} /></button>
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">{SECTION_REGISTRY[selected.type].description}</p>
              <div className="mt-3 space-y-2">
                {SECTION_REGISTRY[selected.type].fields.map((field) => {
                  const value = (selected.settings as Record<string, any>)[field.key];
                  if (field.type === 'boolean') {
                    return <label key={field.key} className="flex items-center justify-between gap-2 text-[11px]"><span>{field.label}</span><input type="checkbox" checked={Boolean(value)} onChange={(e) => updateSetting(selected.id, field.key, e.target.checked)} /></label>;
                  }
                  if (field.type === 'select') {
                    return <SelectField key={field.key} label={field.label} value={String(value ?? '')} onChange={(v) => updateSetting(selected.id, field.key, v)} options={field.options} />;
                  }
                  if (field.type === 'number') {
                    return <label key={field.key} className="block text-[11px]"><span className="mb-1 block">{field.label}</span><input type="number" value={Number(value ?? 0)} min={field.min} max={field.max} onChange={(e) => updateSetting(selected.id, field.key, Number(e.target.value))} className="w-full rounded border bg-background px-2 py-1.5" /></label>;
                  }
                  return <label key={field.key} className="block text-[11px]"><span className="mb-1 block">{field.label}</span><input type="text" value={String(value ?? '')} onChange={(e) => updateSetting(selected.id, field.key, e.target.value)} className="w-full rounded border bg-background px-2 py-1.5" /></label>;
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Pré-visualização */}
        <main className="min-h-0 flex-1 overflow-auto bg-zinc-200/50 p-4 lg:p-8">
          <div className="mx-auto max-w-5xl">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground"><Monitor size={14} />Pré-visualização · Início</div>
              <div className="flex rounded-lg border bg-background p-1">
                <button onClick={() => setDevice('desktop')} className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold ${device === 'desktop' ? 'bg-primary text-primary-foreground' : ''}`}><Monitor size={13} />Desktop</button>
                <button onClick={() => setDevice('mobile')} className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold ${device === 'mobile' ? 'bg-primary text-primary-foreground' : ''}`}><Smartphone size={13} />Mobile</button>
              </div>
            </div>
            {loading ? (
              <div className="flex h-96 items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 size={18} className="animate-spin" />Carregando pré-visualização...</div>
            ) : (
              <div className={`mx-auto overflow-hidden rounded-xl border border-black/10 shadow-2xl transition-all ${device === 'mobile' ? 'max-w-[390px]' : 'max-w-none'}`} style={identityCss(storefront.identity)}>
                {sections.map((section) => <SectionPreview key={section.id} section={section} dados={dados} />)}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function PanelTitle({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-xs font-bold uppercase tracking-widest text-muted-foreground ${className}`}>{children}</h2>;
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const safe = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value) ? value : '#000000';
  return (
    <label className="flex items-center justify-between gap-2 text-[11px]">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className="w-24 rounded border bg-background px-2 py-1 font-mono text-[10px]" />
        <input type="color" value={safe} onChange={(e) => onChange(e.target.value)} className="h-7 w-8 cursor-pointer rounded border bg-transparent p-0" />
      </span>
    </label>
  );
}

function SelectField({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<{ value: string; label: string }> }) {
  return (
    <label className="block text-[11px]">
      <span className="mb-1 block">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded border bg-background px-2 py-1.5">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}
