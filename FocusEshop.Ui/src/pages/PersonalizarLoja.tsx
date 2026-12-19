import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Check, Copy, ExternalLink, Eye, GripVertical, Loader2,
  Monitor, Plus, Redo2, RotateCcw, Save, Smartphone, Trash2, Undo2, Upload, X,
} from 'lucide-react';
import { useSistemaStore } from '../store/sistemaStore';
import {
  FONTES_ECOMMERCE,
} from '../store/sistemaStore';
import {
  SECTION_REGISTRY,
  listSelectableThemes,
  listThemes,
  legacyConfigToStorefrontConfig,
  ensureStorefrontConfig,
  buildDefaultIdentity,
  type StorefrontConfig,
  type StorefrontIdentity,
  type StorefrontSectionInstance,
  type StorefrontSectionType,
  type SectionField,
} from '../storefront';
import { StorefrontThemeProvider } from '../storefront/useStorefront';
import { identityCss } from '../storefront/identityCss';
import { CardEcommerce } from '../storefront/components/Vitrine';
import ColorPicker from '../components/ColorPicker';
import { HomeDoTema } from '../storefront/themes/comum';
import { LojaPrevia } from '../storefront/themes/previa';
import { temaPorId } from '../storefront/themes/registro';
import { toast } from '../store/alertaStore';
import {tenantHeaders, authHeaders} from '../services/tenantSetup';
import { produtoService, type Produto, type Marca } from '../services/produtoService';
import { categoriaService, type Categoria } from '../services/categoriaService';
import { uploadService } from '../services/uploadService';
import { midiaUrl } from '../utils/imageUrl';

interface DadosVitrine {
  nomeLoja: string;
  categorias: Categoria[];
  produtos: Produto[];
  marcas: Marca[];
}

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

type DeviceMode = 'desktop' | 'mobile';

/** Campo de cor da identidade: o que um tema jamais pode sobrescrever. */
const CHAVES_COR_IDENTIDADE: Array<keyof StorefrontIdentity> = [
  'primaryColor', 'secondaryColor', 'backgroundColor', 'surfaceColor',
  'textColor', 'mutedTextColor', 'buttonColor', 'buttonTextColor',
  'borderColor', 'accentColor',
];

function SectionPreview({ section, dados }: { section: StorefrontSectionInstance; dados: DadosVitrine }) {
  const s = section.settings as Record<string, any>;
  if (!section.enabled) return null;
  switch (section.type) {
    case 'header':
      return (
        <div className="flex items-center gap-3 border-b border-black/10 px-5 py-3 text-[11px]">
          {s.showStoreName !== false && <span className="font-heading text-base font-bold">{dados.nomeLoja || 'Sua loja'}</span>}
          {s.showSearch !== false && <div className="ml-4 flex-1 rounded border border-black/10 bg-white/60 px-3 py-1.5 text-black/40">Buscar produtos...</div>}
          {s.showAccount !== false && <span>Conta</span>}
          {s.showCart !== false && <span>Carrinho</span>}
        </div>
      );
    case 'hero': {
      const altura = s.height === 'sm' ? 'min-h-[140px]' : s.height === 'lg' ? 'min-h-[280px]' : 'min-h-[180px]';
      const overlay = s.overlayStrength === 'soft' ? 'from-black/35' : s.overlayStrength === 'strong' ? 'from-black/85' : 'from-black/60';
      return (
        <div className={`relative flex ${altura} flex-col justify-center overflow-hidden bg-zinc-800 p-6 text-white`}>
          {s.imageMode === 'custom' && s.imageUrl ? (
            <img src={midiaUrl(s.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0 opacity-25" style={{ background: 'radial-gradient(circle at 70% 40%, #fff5 0, transparent 60%)' }} />
          )}
          <div className={`absolute inset-0 bg-gradient-to-t ${overlay} via-black/20 to-transparent`} />
          <div className={`relative flex max-w-md flex-col ${s.contentAlign === 'center' ? 'items-center text-center' : 'items-start text-left'}`}>
            <p className="text-[10px] uppercase tracking-widest text-white/70">Banner principal</p>
            <h3 className="mt-2 font-heading text-2xl font-bold">{s.title || 'Título do seu banner'}</h3>
            <p className="mt-1 text-xs text-white/70">{s.subtitle || 'Subtítulo do banner'}</p>
            <span className="mt-4 inline-block rounded bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-black">{s.ctaLabel || 'Ver produtos'}</span>
          </div>
        </div>
      );
    }
    case 'ticker': {
      const partes = [
        s.text,
        s.showAddress !== false ? 'Endereço da loja' : null,
        s.showPhone !== false ? 'Telefone' : null,
      ].filter(Boolean);
      return <div className="bg-primary px-4 py-2 text-center text-[10px] font-semibold text-primary-foreground">{partes.length > 0 ? partes.join(' · ') : 'Frete rápido para toda a região · Atendimento pelo WhatsApp'}</div>;
    }
    case 'categories': {
      const limite = Number(s.maxItems) > 0 ? Number(s.maxItems) : 12;
      const itens = dados.categorias.slice(0, limite);
      return (
        <div className="px-5 py-5">
          <h3 className="font-heading text-lg font-bold">{s.title || 'Categorias'}</h3>
          {itens.length === 0 ? (
            <p className="mt-2 text-[10px] text-black/40">Nenhuma categoria cadastrada nesta loja.</p>
          ) : s.layout === 'grid' ? (
            <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(Number(s.columnsDesktop) || 4, 4)}, minmax(0, 1fr))` }}>
              {itens.map((c) => (
                <span key={c.id} className="flex flex-col items-center justify-center gap-1 rounded-lg border border-black/10 p-3 text-[10px]">
                  {s.showImages !== false && <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5 text-[9px] font-bold">{c.nome.charAt(0)}</span>}
                  {c.nome}
                </span>
              ))}
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {itens.map((c) => (
                <span key={c.id} className="flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1.5 text-[10px]">
                  {s.showImages !== false && <span className="flex h-4 w-4 items-center justify-center rounded-full bg-black/5 text-[8px] font-bold">{c.nome.charAt(0)}</span>}
                  {c.nome}
                </span>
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
                <CardEcommerce
                  key={p.id}
                  produto={p}
                  qtd={0}
                  onQtd={() => {}}
                  onAbrir={() => {}}
                  showMarca
                />
              ))}
            </div>
          )}
        </div>
      );
    }
    case 'promo_banner': {
      const cor = s.colorMode === 'secondary' ? 'bg-ecom-secondary text-ecom-secondary-foreground' : s.colorMode === 'dark' ? 'bg-zinc-900 text-white' : 'bg-primary text-primary-foreground';
      return (
        <div className={`m-5 overflow-hidden rounded ${cor} p-5`}>
          {s.imageUrl && <img src={midiaUrl(s.imageUrl)} alt="" className="mb-3 h-24 w-full rounded object-cover" />}
          <p className="text-[10px] uppercase tracking-widest opacity-70">Promoção</p>
          <h3 className="font-heading text-xl font-bold">{s.title || 'Oferta especial'}</h3>
          <p className="text-xs opacity-80">{s.subtitle || 'Aproveite!'}</p>
          {s.buttonLabel && <span className="mt-3 inline-block rounded-full border border-current px-3 py-1 text-[10px] font-bold uppercase tracking-wider">{s.buttonLabel}</span>}
        </div>
      );
    }
    case 'benefits':
      return (
        <div className="grid grid-cols-3 gap-3 px-5 py-5 text-center text-[10px]">
          {(s.items || []).map((i: any, idx: number) => <div key={idx}><p className="font-bold">{i.title}</p><p className="text-black/50">{i.text}</p></div>)}
        </div>
      );
    case 'brands':
      return (
        <div className="px-5 py-5">
          <h3 className="font-heading text-lg font-bold">{s.title || 'Marcas'}</h3>
          {dados.marcas.length === 0 ? (
            <p className="mt-2 text-[10px] text-black/40">Nenhuma marca cadastrada nesta loja.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {dados.marcas.slice(0, 10).map((m) => (
                <span key={m.id} className="flex h-12 min-w-24 items-center justify-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 text-[10px] font-bold uppercase tracking-wider">
                  {s.showNames !== false ? m.nome : <span className="h-3 w-3 rounded-full" style={{ backgroundColor: m.cor ?? '#18181b' }} />}
                </span>
              ))}
            </div>
          )}
        </div>
      );
    case 'footer':
      return (
        <div className="bg-zinc-900 px-5 py-6 text-center text-[10px] text-white/60">
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            {s.showAddress !== false && <span>Endereço</span>}
            {s.showPhone !== false && <span>Telefone</span>}
            {s.showWhatsApp !== false && <span>WhatsApp</span>}
            {s.showSocial !== false && <span>Redes sociais</span>}
          </div>
          <p className="mt-2">{s.customText || `© ${dados.nomeLoja || 'Sua loja'} · Desenvolvido por Focus`}</p>
        </div>
      );
    default:
      return null;
  }
}

/**
 * Motivo real da recusa do servidor. Sem isso o lojista só vê "falhou" e não
 * descobre se o problema é cor, seção, tamanho ou sessão expirada.
 */
async function mensagemErroStorefront(resp: Response): Promise<string> {
  try {
    const corpo = await resp.json();
    if (typeof corpo?.message === 'string' && corpo.message) return corpo.message;
  } catch {
    // resposta sem JSON utilizável
  }
  if (resp.status === 401) return 'Sua sessão expirou. Entre novamente para salvar.';
  return `O servidor recusou a alteração (HTTP ${resp.status}).`;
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

  // Marcas reais vêm dos produtos: é a mesma fonte que a vitrine usa.
  const marcas = useMemo(
    () => [...new Map(
      catalogo.produtos
        .map((p) => p.marca)
        .filter((m): m is Marca => Boolean(m))
        .map((m) => [m.id, m]),
    ).values()],
    [catalogo.produtos],
  );
  const dados: DadosVitrine = { nomeLoja: config.nomeEmpresa, ...catalogo, marcas };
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
  // Histórico local da edição: cada alteração guarda o estado anterior.
  const [historico, setHistorico] = useState<{ passado: StorefrontConfig[]; futuro: StorefrontConfig[] }>({ passado: [], futuro: [] });
  const dragId = useRef<string | null>(null);
  // A config da loja chega em paralelo e o efeito roda de novo quando ela muda.
  // Sem este contador, uma resposta antiga podia sobrescrever a mais recente.
  const requisicao = useRef(0);

  const carregar = useCallback(async () => {
    const atual = ++requisicao.current;
    setLoading(true);
    setHistorico({ passado: [], futuro: [] });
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
  // Fechar ou recarregar a aba com edição pendente pede confirmação. Navegação
  // interna do SPA não dispara beforeunload; o descartar explícito cobre essa.
  useEffect(() => {
    if (!dirty) return;
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [dirty]);
  // Rascunho diferente do que está no ar: salvar não basta, falta publicar.
  const naoPublicado = useMemo(
    () => !publishedSnapshot || JSON.stringify(savedSnapshot) !== JSON.stringify(publishedSnapshot),
    [savedSnapshot, publishedSnapshot],
  );
  const sections = storefront.pages.home.sections;
  const selected = sections.find((s) => s.id === selectedId) ?? null;

  /**
   * Aplica uma edição e registra o estado anterior no histórico.
   * Cada interação do lojista chega em um evento separado, então o estado do
   * render atual é o "antes" correto - sem efeitos colaterais dentro de
   * updaters do React.
   */
  const aplicar = (updater: (prev: StorefrontConfig) => StorefrontConfig) => {
    const proximo = updater(storefront);
    if (proximo === storefront) return;
    setHistorico((h) => ({ passado: [...h.passado.slice(-49), storefront], futuro: [] }));
    setStorefront(proximo);
  };

  const desfazer = () => {
    const anterior = historico.passado[historico.passado.length - 1];
    if (!anterior) return;
    setHistorico({ passado: historico.passado.slice(0, -1), futuro: [storefront, ...historico.futuro] });
    setStorefront(anterior);
  };

  const refazer = () => {
    const proximo = historico.futuro[0];
    if (!proximo) return;
    setHistorico({ passado: [...historico.passado, storefront], futuro: historico.futuro.slice(1) });
    setStorefront(proximo);
  };

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      // Dentro de campos de texto o desfazer nativo continua valendo.
      const alvo = e.target as HTMLElement | null;
      if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.isContentEditable)) return;
      e.preventDefault();
      if (e.shiftKey) refazer(); else desfazer();
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  });

  const updateIdentity = (key: keyof StorefrontIdentity, value: any) => {
    aplicar((prev) => ({ ...prev, identity: { ...prev.identity, [key]: value } as StorefrontIdentity }));
  };

  /**
   * Troca o tema sem tocar nas cores configuradas.
   *
   * O tema muda o desenho (tipografia, cantos, sombras, seções), nunca a
   * paleta: as cores da identidade atual acompanham a troca. Quem quiser a
   * sugestão de cores do tema usa "Restaurar tema". Uma identidade já
   * personalizada é mantida inteira, como antes.
   */
  const trocarTema = (themeId: StorefrontConfig['theme']) => {
    aplicar((prev) => {
      const identidadePadrao = buildDefaultIdentity(config, prev.theme);
      const personalizada = JSON.stringify(prev.identity) !== JSON.stringify(identidadePadrao);
      if (personalizada) return { ...prev, theme: themeId };
      const novaIdentidade = buildDefaultIdentity(config, themeId);
      for (const chave of CHAVES_COR_IDENTIDADE) {
        (novaIdentidade as unknown as Record<string, unknown>)[chave] = prev.identity[chave];
      }
      return { ...prev, theme: themeId, identity: novaIdentidade };
    });
  };

  const updateSection = (id: string, patch: Partial<StorefrontSectionInstance>) => {
    aplicar((prev) => ({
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
    aplicar((prev) => ({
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
    aplicar((prev) => {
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
    aplicar((prev) => ({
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
    aplicar((prev) => {
      const list = [...prev.pages.home.sections];
      list.splice(list.findIndex((s) => s.id === section.id) + 1, 0, copy);
      return { ...prev, pages: { ...prev.pages, home: { ...prev.pages.home, sections: list } } };
    });
    setSelectedId(copy.id);
  };

  const removeSection = (id: string) => {
    aplicar((prev) => ({
      ...prev,
      pages: { ...prev.pages, home: { ...prev.pages.home, sections: prev.pages.home.sections.filter((s) => s.id !== id) } },
    }));
    if (selectedId === id) setSelectedId(null);
  };

  /** Volta a identidade visual ao padrão do tema selecionado. */
  const restaurarIdentidade = () => {
    aplicar((prev) => ({ ...prev, identity: buildDefaultIdentity(config, prev.theme) }));
  };

  /** Volta os ajustes de uma seção aos padrões declarados no registro. */
  const resetSection = (id: string) => {
    aplicar((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        home: {
          ...prev.pages.home,
          sections: prev.pages.home.sections.map((s) =>
            s.id === id ? { ...s, settings: { ...SECTION_REGISTRY[s.type].defaults } } : s),
        },
      },
    }));
  };

  const salvarRascunho = async () => {
    setSaving(true);
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/storefront/draft`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify({ draftJson: JSON.stringify(storefront), schemaVersion: storefront.schemaVersion }),
      });
      if (!resp.ok) throw new Error(await mensagemErroStorefront(resp));
      setSavedSnapshot(JSON.parse(JSON.stringify(storefront)));
      toast('Rascunho salvo. Suas alterações ainda não estão publicadas.');
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : 'Não foi possível salvar o rascunho.');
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
      if (!resp.ok) throw new Error(await mensagemErroStorefront(resp));
      const copia = JSON.parse(JSON.stringify(storefront)) as StorefrontConfig;
      setSavedSnapshot(copia);
      setPublishedSnapshot(JSON.parse(JSON.stringify(copia)));
      toast('Alterações publicadas. A loja pública já está atualizada.');
      await useSistemaStore.getState().carregar();
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : 'Não foi possível publicar as alterações.');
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
      if (!resp.ok) throw new Error(await mensagemErroStorefront(resp));
      await carregar();
      toast('Alterações descartadas. A versão publicada foi restaurada.');
    } catch (e) {
      toast(e instanceof Error && e.message ? e.message : 'Não foi possível descartar as alterações.');
    } finally {
      setSaving(false);
    }
  };

  // Temas reconstruídos têm prévia real (os mesmos componentes da vitrine);
  // os demais seguem no esboço de seções.
  const temaPrevia = temaPorId(storefront.theme);

  return (
    <div className="flex h-full flex-col bg-muted/20">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b bg-background px-5 py-3">
        <div>
          <h1 className="font-heading text-lg font-bold">Personalizar loja</h1>
          <p className="text-[11px] text-muted-foreground">Página: Início · Tema: {listThemes().find((t) => t.id === storefront.theme)?.name ?? storefront.theme}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <a href={`/${config.slug}/commerce`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold hover:bg-muted"><ExternalLink size={14} />Ver loja</a>
          {dirty ? (
            <span className="flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-700"><span className="h-1.5 w-1.5 rounded-full bg-amber-500" />Alterações não salvas</span>
          ) : naoPublicado ? (
            <span className="flex items-center gap-1.5 rounded-full bg-sky-500/15 px-2.5 py-1 text-[10px] font-semibold text-sky-700"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />Rascunho não publicado</span>
          ) : (
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-semibold text-emerald-700"><Check size={11} />Publicado</span>
          )}
          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <button onClick={desfazer} disabled={historico.passado.length === 0} title="Desfazer (Ctrl+Z)" className="rounded p-1.5 hover:bg-muted disabled:opacity-30"><Undo2 size={14} /></button>
            <button onClick={refazer} disabled={historico.futuro.length === 0} title="Refazer (Ctrl+Shift+Z)" className="rounded p-1.5 hover:bg-muted disabled:opacity-30"><Redo2 size={14} /></button>
          </div>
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
            {(() => {
              const temas = listSelectableThemes();
              // Tema legado continua válido: se a loja está nele, ele aparece
              // selecionado - só não é oferecido para novas escolhas.
              const atual = listThemes().find((t) => t.id === storefront.theme);
              if (atual?.legacy && !temas.some((t) => t.id === atual.id)) temas.push(atual);
              return temas;
            })().map((t) => (
              <button key={t.id} onClick={() => trocarTema(t.id)} className={`rounded-lg border p-3 text-left transition-colors ${storefront.theme === t.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{t.name}</span>
                  <span className="flex items-center gap-2">
                    {t.legacy && <span className="rounded-full bg-muted px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">Legado</span>}
                    {storefront.theme === t.id && <Check size={14} className="text-primary" />}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{t.description}</p>
              </button>
            ))}
          </div>

          <div className="mt-6 flex items-center justify-between gap-2">
            <PanelTitle>Identidade visual</PanelTitle>
            <button onClick={restaurarIdentidade} title="Restaurar cores, fontes e estilos do tema" className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted-foreground hover:text-foreground"><RotateCcw size={11} />Restaurar tema</button>
          </div>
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
                <div className="flex items-center gap-2">
                  <button onClick={() => resetSection(selected.id)} title="Restaurar os padrões desta seção" className="text-muted-foreground hover:text-foreground"><RotateCcw size={12} /></button>
                  <button onClick={() => setSelectedId(null)} className="text-muted-foreground hover:text-foreground" title="Fechar"><X size={14} /></button>
                </div>
              </div>
              <p className="mt-1 text-[10px] text-muted-foreground">{SECTION_REGISTRY[selected.type].description}</p>
              <div className="mt-3 space-y-2">
                {SECTION_REGISTRY[selected.type].fields.map((field) => (
                  <FieldControl
                    key={field.key}
                    field={field}
                    value={(selected.settings as Record<string, any>)[field.key]}
                    onChange={(v) => updateSetting(selected.id, field.key, v)}
                  />
                ))}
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
              <StorefrontThemeProvider themeId={storefront.theme}>
                <div className={`sf-storefront mx-auto overflow-hidden rounded-xl border border-black/10 shadow-2xl transition-all ${device === 'mobile' ? 'max-w-[390px]' : 'max-w-none'}`} style={identityCss(storefront.identity)}>
                  {temaPrevia ? (
                    <LojaPrevia config={config} storefront={storefront} categorias={dados.categorias} produtos={dados.produtos} marcas={dados.marcas}>
                      <HomeDoTema tema={temaPrevia} />
                    </LojaPrevia>
                  ) : (
                    sections.map((section) => <SectionPreview key={section.id} section={section} dados={dados} />)
                  )}
                </div>
              </StorefrontThemeProvider>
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
  return (
    <div className="flex items-center justify-between gap-2 text-[11px]">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} className="w-24 rounded border bg-background px-2 py-1 font-mono text-[10px]" />
        {/* O seletor é o mesmo do sistema: abre o quadro de cores no popover
            em vez do diálogo do sistema operacional. */}
        <ColorPicker valor={value} onChange={onChange} titulo={label} />
      </span>
    </div>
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

/**
 * Renderiza um campo do registro de seções. É recursivo para o tipo `list`:
 * a lista de diferenciais, por exemplo, reusa os mesmos controles dos campos
 * simples, sem um editor paralelo.
 */
function FieldControl({ field, value, onChange }: { field: SectionField; value: unknown; onChange: (value: unknown) => void }) {
  const ajuda = field.help ? <p className="mt-0.5 text-[9px] text-muted-foreground">{field.help}</p> : null;

  if (field.type === 'boolean') {
    return <label className="flex items-center justify-between gap-2 text-[11px]"><span>{field.label}</span><input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /></label>;
  }
  if (field.type === 'select') {
    return <div><SelectField label={field.label} value={String(value ?? '')} onChange={onChange} options={field.options} />{ajuda}</div>;
  }
  if (field.type === 'number') {
    return <label className="block text-[11px]"><span className="mb-1 block">{field.label}</span><input type="number" value={Number(value ?? 0)} min={field.min} max={field.max} step={field.step} onChange={(e) => onChange(Number(e.target.value))} className="w-full rounded border bg-background px-2 py-1.5" />{ajuda}</label>;
  }
  if (field.type === 'color') {
    return <div><ColorField label={field.label} value={String(value ?? '')} onChange={onChange} />{ajuda}</div>;
  }
  if (field.type === 'image') {
    return <ImageField label={field.label} value={String(value ?? '')} onChange={onChange} />;
  }
  if (field.type === 'textarea') {
    return <label className="block text-[11px]"><span className="mb-1 block">{field.label}</span><textarea rows={3} value={String(value ?? '')} maxLength={field.maxLength} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} className="w-full resize-y rounded border bg-background px-2 py-1.5" />{ajuda}</label>;
  }
  if (field.type === 'text') {
    return <label className="block text-[11px]"><span className="mb-1 block">{field.label}</span><input type="text" value={String(value ?? '')} maxLength={field.maxLength} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} className="w-full rounded border bg-background px-2 py-1.5" />{ajuda}</label>;
  }
  if (field.type === 'list') {
    const lista = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
    const limite = field.maxItems ?? 10;
    return (
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold">{field.label}</span>
          <button type="button" onClick={() => onChange([...lista, { ...field.defaults }])} disabled={lista.length >= limite} className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-semibold hover:bg-muted disabled:opacity-40">
            <Plus size={11} /> {field.addLabel ?? 'Adicionar'}
          </button>
        </div>
        {lista.length === 0 && <p className="mt-1 text-[10px] text-muted-foreground">Nenhum item. Use o botão acima para adicionar.</p>}
        <div className="mt-2 space-y-2">
          {lista.map((item, idx) => (
            <div key={idx} className="rounded-lg border bg-background p-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{field.itemLabel ?? 'Item'} {idx + 1}</span>
                <button type="button" onClick={() => onChange(lista.filter((_, i) => i !== idx))} className="text-muted-foreground hover:text-red-600" title="Remover item"><Trash2 size={12} /></button>
              </div>
              <div className="space-y-1.5">
                {field.fields.map((sub) => (
                  <FieldControl
                    key={sub.key}
                    field={sub}
                    value={item[sub.key]}
                    onChange={(v) => onChange(lista.map((it, i) => i === idx ? { ...it, [sub.key]: v } : it))}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

/**
 * Campo de imagem do editor: aceita um caminho já existente ou envia um
 * arquivo pelo mesmo serviço de upload usado no cadastro de banners.
 */
function ImageField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [enviando, setEnviando] = useState(false);

  const enviar = async (file: File | undefined) => {
    if (!file) return;
    setEnviando(true);
    const url = await uploadService.uploadImagem(file);
    setEnviando(false);
    if (url) onChange(url);
  };

  return (
    <div className="text-[11px]">
      <span className="mb-1 block">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/uploads/imagem.jpg"
          className="min-w-0 flex-1 rounded border bg-background px-2 py-1.5"
        />
        <label className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border px-2 py-1.5 text-[10px] font-semibold hover:bg-muted ${enviando ? 'pointer-events-none opacity-50' : ''}`}>
          {enviando ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
          {enviando ? 'Enviando' : 'Enviar'}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={enviando} onChange={(e) => void enviar(e.target.files?.[0])} />
        </label>
      </div>
      {value && <img src={midiaUrl(value)} alt="" className="mt-2 h-16 w-full rounded border object-cover" />}
    </div>
  );
}
