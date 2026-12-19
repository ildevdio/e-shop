import { CONFIG_PADRAO, type ConfiguracaoSistema } from '../store/sistemaStore';
import { createSectionInstance, SECTION_REGISTRY } from './sectionRegistry';
import { resolveTheme } from './themeRegistry';
import type {
  StorefrontConfig,
  StorefrontIdentity,
  StorefrontSectionInstance,
  StorefrontThemeId,
} from './types';

function normalizeThemeId(value: string | undefined | null): StorefrontThemeId {
  if (value === 'wild' || value === 'pop' || value === 'luxury' || value === 'claro' || value === 'natural') return value;
  return 'claro';
}

function clampColor(value: string | undefined | null, fallback: string): string {
  if (!value || typeof value !== 'string') return fallback;
  const v = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(v) ? v : fallback;
}

/** Texto legível sobre a cor informada: branco no escuro, quase preto no claro. */
function contrastOn(hex: string): string {
  const v = hex.replace('#', '');
  const full = v.length === 3 ? v.split('').map((c) => c + c).join('') : v;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return '#FFFFFF';
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return l > 0.6 ? '#0A0A0A' : '#FFFFFF';
}

export function buildDefaultIdentity(config: Partial<ConfiguracaoSistema> | undefined, themeId: StorefrontThemeId): StorefrontIdentity {
  const theme = resolveTheme(themeId);
  const primary = clampColor(config?.corPrincipal, CONFIG_PADRAO.corPrincipal);
  const secondary = clampColor(config?.corSecundaria, CONFIG_PADRAO.corSecundaria);
  const base = theme.tokens;
  // Tema com paleta própria declara as cores em defaultIdentity; sem isso a
  // loja mantém a identidade que já tinha (comportamento dos temas antigos).
  const corDoTema = (chave: keyof StorefrontIdentity): string | undefined => {
    const valor = theme.defaultIdentity[chave];
    return typeof valor === 'string' ? valor : undefined;
  };
  const botao = corDoTema('buttonColor') ?? primary;
  return {
    primaryColor: corDoTema('primaryColor') ?? primary,
    secondaryColor: corDoTema('secondaryColor') ?? secondary,
    backgroundColor: corDoTema('backgroundColor') ?? base.bg,
    surfaceColor: corDoTema('surfaceColor') ?? base.surface,
    textColor: corDoTema('textColor') ?? (config?.corFonte?.trim() || base.text),
    mutedTextColor: corDoTema('mutedTextColor') ?? base.muted,
    buttonColor: botao,
    buttonTextColor: corDoTema('buttonTextColor') ?? contrastOn(botao),
    borderColor: corDoTema('borderColor') ?? base.border,
    accentColor: corDoTema('accentColor') ?? secondary,
    headingFont: config?.fonte || 'classica',
    bodyFont: config?.fonte || 'classica',
    titleWeight: theme.defaultIdentity.titleWeight ?? 700,
    bodyWeight: theme.defaultIdentity.bodyWeight ?? 400,
    titleSize: theme.defaultIdentity.titleSize ?? 'md',
    bodySize: theme.defaultIdentity.bodySize ?? 'md',
    lineHeight: theme.defaultIdentity.lineHeight ?? 'normal',
    radius: theme.defaultIdentity.radius ?? 'md',
    buttonStyle: theme.defaultIdentity.buttonStyle ?? 'solid',
    shadow: theme.defaultIdentity.shadow ?? 'soft',
    spacing: theme.defaultIdentity.spacing ?? 'normal',
    contentWidth: theme.defaultIdentity.contentWidth ?? 'normal',
    cardStyle: theme.defaultIdentity.cardStyle ?? 'bordered',
    productImageRatio: theme.defaultIdentity.productImageRatio ?? '1:1',
  };
}

export function buildDefaultHomeSections(themeId: StorefrontThemeId, config?: Partial<ConfiguracaoSistema>): StorefrontSectionInstance[] {
  const theme = resolveTheme(themeId);
  return theme.defaultHomeSections.map((type) => {
    const section = createSectionInstance(type);
    // Preenche defaults com dados já existentes da loja para não "apagar" conteúdo.
    if (type === 'hero') {
      section.settings = {
        ...section.settings,
        title: config?.tituloHero || '',
        subtitle: config?.subtextoHero || '',
        imageMode: (config?.heroImagemTipo === 'custom' ? 'custom' : 'produto'),
      };
    }
    if (type === 'ticker') {
      section.settings = {
        ...section.settings,
        showPhone: Boolean(config?.telefone),
        showAddress: Boolean(config?.endereco),
      };
    }
    return section;
  });
}

export function legacyConfigToStorefrontConfig(config: Partial<ConfiguracaoSistema> | undefined): StorefrontConfig {
  const theme = normalizeThemeId(config?.designEcommerce);
  return {
    schemaVersion: 1,
    theme,
    identity: buildDefaultIdentity(config, theme),
    pages: {
      home: {
        id: 'home',
        sections: buildDefaultHomeSections(theme, config),
      },
    },
  };
}

export function ensureStorefrontConfig(input: unknown, fallbackConfig?: Partial<ConfiguracaoSistema>): StorefrontConfig {
  const fallback = legacyConfigToStorefrontConfig(fallbackConfig);
  if (!input || typeof input !== 'object') return fallback;
  const raw = input as Partial<StorefrontConfig>;

  const theme = normalizeThemeId(raw.theme);
  const identity = {
    ...buildDefaultIdentity(fallbackConfig, theme),
    ...(raw.identity && typeof raw.identity === 'object' ? raw.identity : {}),
  } as StorefrontIdentity;

  const homeSectionsRaw = raw.pages?.home?.sections;
  const sections = Array.isArray(homeSectionsRaw)
    ? homeSectionsRaw
        .filter((s): s is StorefrontSectionInstance => Boolean(s) && typeof s === 'object' && typeof (s as any).type === 'string')
        .filter((s) => s.type in SECTION_REGISTRY)
        .map((s) => {
          const def = SECTION_REGISTRY[s.type];
          return {
            id: typeof s.id === 'string' && s.id ? s.id : `${s.type}_${Math.random().toString(36).slice(2, 10)}`,
            type: s.type,
            enabled: typeof s.enabled === 'boolean' ? s.enabled : true,
            settings: { ...def.defaults, ...(s.settings && typeof s.settings === 'object' ? s.settings : {}) },
          } as StorefrontSectionInstance;
        })
    : fallback.pages.home.sections;

  // Garante header e footer presentes (fixos)
  const hasHeader = sections.some((s) => s.type === 'header');
  const hasFooter = sections.some((s) => s.type === 'footer');
  const normalized = [...sections];
  if (!hasHeader) normalized.unshift(createSectionInstance('header'));
  if (!hasFooter) normalized.push(createSectionInstance('footer'));

  return {
    schemaVersion: 1,
    theme,
    identity,
    pages: { home: { id: 'home', sections: normalized } },
  };
}
