import { DESIGNS_ECOMMERCE, FONTES_ECOMMERCE } from '../store/sistemaStore';
import type { StorefrontThemeId, ThemeDefinition } from './types';

const DEFAULT_HOME_SECTIONS: ThemeDefinition['defaultHomeSections'] = [
  'header',
  'hero',
  'ticker',
  'categories',
  'featured_products',
  'product_grid',
  'benefits',
  'footer',
];

function tokensDoDesign(id: StorefrontThemeId): ThemeDefinition['tokens'] {
  const d = DESIGNS_ECOMMERCE[id];
  return {
    bg: d.bg,
    card: d.card,
    surface: d.surface,
    fill: d.fill,
    text: d.text,
    muted: d.muted,
    border: d.border,
    strong: d.strong,
  };
}

/**
 * Ordem do registro = ordem oferecida no editor (temas legados por último).
 *
 * O tema guarda apenas o que é próprio da vitrine: tokens, estilos e variante
 * de card. A personalidade visual continua vindo de DESIGNS_ECOMMERCE, a mesma
 * que a vitrine já usava, para não existirem duas paletas divergentes.
 */
export const THEME_REGISTRY: Record<StorefrontThemeId, ThemeDefinition> = {
  claro: {
    id: 'claro',
    name: DESIGNS_ECOMMERCE.claro.nome,
    description: DESIGNS_ECOMMERCE.claro.descricao ?? '',
    tokens: tokensDoDesign('claro'),
    styles: { ...DESIGNS_ECOMMERCE.claro.estilos },
    cardVariant: 'classic',
    defaultIdentity: {
      headingFont: 'classica',
      bodyFont: 'classica',
      radius: 'md',
      buttonStyle: 'solid',
      shadow: 'soft',
      spacing: 'normal',
      contentWidth: 'normal',
      cardStyle: 'bordered',
      productImageRatio: '1:1',
      titleSize: 'md',
      bodySize: 'md',
      lineHeight: 'normal',
      titleWeight: 700,
      bodyWeight: 400,
    },
    defaultHomeSections: [...DEFAULT_HOME_SECTIONS],
  },
  pop: {
    id: 'pop',
    name: DESIGNS_ECOMMERCE.pop.nome,
    description: DESIGNS_ECOMMERCE.pop.descricao ?? '',
    tokens: tokensDoDesign('pop'),
    styles: { ...DESIGNS_ECOMMERCE.pop.estilos },
    cardVariant: 'pop',
    defaultIdentity: {
      headingFont: 'moderna',
      bodyFont: 'minimalista',
      radius: 'lg',
      buttonStyle: 'solid',
      shadow: 'strong',
      spacing: 'comfortable',
      contentWidth: 'wide',
      cardStyle: 'bordered',
      productImageRatio: '3:4',
      titleSize: 'lg',
      bodySize: 'md',
      lineHeight: 'normal',
      titleWeight: 800,
      bodyWeight: 500,
    },
    defaultHomeSections: [
      'header',
      'hero',
      'ticker',
      'categories',
      'promo_banner',
      'featured_products',
      'product_grid',
      'benefits',
      'footer',
    ],
  },
  luxury: {
    id: 'luxury',
    name: DESIGNS_ECOMMERCE.luxury.nome,
    description: DESIGNS_ECOMMERCE.luxury.descricao ?? '',
    tokens: tokensDoDesign('luxury'),
    styles: { ...DESIGNS_ECOMMERCE.luxury.estilos },
    cardVariant: 'luxury',
    defaultIdentity: {
      headingFont: 'classica',
      bodyFont: 'classica',
      radius: 'none',
      buttonStyle: 'solid',
      shadow: 'none',
      spacing: 'normal',
      contentWidth: 'wide',
      cardStyle: 'bordered',
      productImageRatio: '4:5',
      titleSize: 'lg',
      bodySize: 'md',
      lineHeight: 'normal',
      titleWeight: 700,
      bodyWeight: 400,
    },
    defaultHomeSections: [...DEFAULT_HOME_SECTIONS],
  },
  natural: {
    id: 'natural',
    name: DESIGNS_ECOMMERCE.natural.nome,
    description: DESIGNS_ECOMMERCE.natural.descricao ?? '',
    tokens: tokensDoDesign('natural'),
    styles: { ...DESIGNS_ECOMMERCE.natural.estilos },
    cardVariant: 'natural',
    defaultIdentity: {
      primaryColor: '#526B45',
      secondaryColor: '#BD795B',
      backgroundColor: '#F6F3E9',
      surfaceColor: '#EFEAD9',
      textColor: '#33372F',
      mutedTextColor: '#5F685C',
      buttonColor: '#526B45',
      buttonTextColor: '#FFFFFF',
      borderColor: 'rgba(51, 55, 47, 0.13)',
      accentColor: '#BD795B',
      headingFont: 'serifa',
      bodyFont: 'minimalista',
      radius: 'md',
      buttonStyle: 'solid',
      shadow: 'soft',
      spacing: 'comfortable',
      contentWidth: 'normal',
      cardStyle: 'bordered',
      productImageRatio: '4:5',
      titleSize: 'lg',
      bodySize: 'md',
      lineHeight: 'relaxed',
      titleWeight: 600,
      bodyWeight: 400,
    },
    defaultHomeSections: [
      'header',
      'hero',
      'ticker',
      'categories',
      'featured_products',
      'promo_banner',
      'brands',
      'product_grid',
      'benefits',
      'footer',
    ],
  },
  wild: {
    id: 'wild',
    name: DESIGNS_ECOMMERCE.wild.nome,
    description: DESIGNS_ECOMMERCE.wild.descricao ?? '',
    tokens: tokensDoDesign('wild'),
    styles: { ...DESIGNS_ECOMMERCE.wild.estilos },
    cardVariant: 'wild',
    legacy: true,
    defaultIdentity: {
      headingFont: 'classica',
      bodyFont: 'classica',
      radius: 'lg',
      buttonStyle: 'solid',
      shadow: 'soft',
      spacing: 'comfortable',
      contentWidth: 'normal',
      cardStyle: 'elevated',
      productImageRatio: '1:1',
      titleSize: 'md',
      bodySize: 'md',
      lineHeight: 'normal',
      titleWeight: 700,
      bodyWeight: 400,
    },
    defaultHomeSections: [...DEFAULT_HOME_SECTIONS],
  },
};

export function resolveTheme(themeId: string | undefined | null): ThemeDefinition {
  if (themeId && themeId in THEME_REGISTRY) {
    return THEME_REGISTRY[themeId as StorefrontThemeId];
  }
  return THEME_REGISTRY.claro;
}

/** Todos os temas, inclusive os legados (para resolver configurações antigas). */
export function listThemes(): ThemeDefinition[] {
  return Object.values(THEME_REGISTRY);
}

/** Temas oferecidos no editor: legados continuam válidos, mas não são sugeridos. */
export function listSelectableThemes(): ThemeDefinition[] {
  return listThemes().filter((t) => !t.legacy);
}

export function resolveFont(fontId: string | undefined | null) {
  if (fontId && fontId in FONTES_ECOMMERCE) {
    return FONTES_ECOMMERCE[fontId as keyof typeof FONTES_ECOMMERCE];
  }
  return FONTES_ECOMMERCE.classica;
}
