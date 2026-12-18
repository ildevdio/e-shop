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

export const THEME_REGISTRY: Record<StorefrontThemeId, ThemeDefinition> = {
  claro: {
    id: 'claro',
    name: DESIGNS_ECOMMERCE.claro.nome,
    description: DESIGNS_ECOMMERCE.claro.descricao ?? '',
    tokens: {
      bg: DESIGNS_ECOMMERCE.claro.bg,
      card: DESIGNS_ECOMMERCE.claro.card,
      surface: DESIGNS_ECOMMERCE.claro.surface,
      fill: DESIGNS_ECOMMERCE.claro.fill,
      text: DESIGNS_ECOMMERCE.claro.text,
      muted: DESIGNS_ECOMMERCE.claro.muted,
      border: DESIGNS_ECOMMERCE.claro.border,
      strong: DESIGNS_ECOMMERCE.claro.strong,
    },
    styles: { ...DESIGNS_ECOMMERCE.claro.estilos },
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
  wild: {
    id: 'wild',
    name: DESIGNS_ECOMMERCE.wild.nome,
    description: DESIGNS_ECOMMERCE.wild.descricao ?? '',
    tokens: {
      bg: DESIGNS_ECOMMERCE.wild.bg,
      card: DESIGNS_ECOMMERCE.wild.card,
      surface: DESIGNS_ECOMMERCE.wild.surface,
      fill: DESIGNS_ECOMMERCE.wild.fill,
      text: DESIGNS_ECOMMERCE.wild.text,
      muted: DESIGNS_ECOMMERCE.wild.muted,
      border: DESIGNS_ECOMMERCE.wild.border,
      strong: DESIGNS_ECOMMERCE.wild.strong,
    },
    styles: { ...DESIGNS_ECOMMERCE.wild.estilos },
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
  pop: {
    id: 'pop',
    name: DESIGNS_ECOMMERCE.pop.nome,
    description: DESIGNS_ECOMMERCE.pop.descricao ?? '',
    tokens: {
      bg: DESIGNS_ECOMMERCE.pop.bg,
      card: DESIGNS_ECOMMERCE.pop.card,
      surface: DESIGNS_ECOMMERCE.pop.surface,
      fill: DESIGNS_ECOMMERCE.pop.fill,
      text: DESIGNS_ECOMMERCE.pop.text,
      muted: DESIGNS_ECOMMERCE.pop.muted,
      border: DESIGNS_ECOMMERCE.pop.border,
      strong: DESIGNS_ECOMMERCE.pop.strong,
    },
    styles: { ...DESIGNS_ECOMMERCE.pop.estilos },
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
};

export function resolveTheme(themeId: string | undefined | null): ThemeDefinition {
  if (themeId && themeId in THEME_REGISTRY) {
    return THEME_REGISTRY[themeId as StorefrontThemeId];
  }
  return THEME_REGISTRY.claro;
}

export function listThemes(): ThemeDefinition[] {
  return Object.values(THEME_REGISTRY);
}

export function resolveFont(fontId: string | undefined | null) {
  if (fontId && fontId in FONTES_ECOMMERCE) {
    return FONTES_ECOMMERCE[fontId as keyof typeof FONTES_ECOMMERCE];
  }
  return FONTES_ECOMMERCE.classica;
}
