export type StorefrontThemeId = 'claro' | 'wild' | 'pop' | 'luxury' | 'natural';

/** Variante visual do card de produto usada por cada tema. */
export type ProductCardVariant = 'classic' | 'wild' | 'pop' | 'luxury' | 'natural';

export type StorefrontSectionType =
  | 'header'
  | 'hero'
  | 'ticker'
  | 'categories'
  | 'featured_products'
  | 'product_grid'
  | 'promo_banner'
  | 'benefits'
  | 'brands'
  | 'footer';

export type StorefrontPageId = 'home';

export interface StorefrontSectionInstance<TSettings = Record<string, unknown>> {
  id: string;
  type: StorefrontSectionType;
  enabled: boolean;
  settings: TSettings;
}

export interface StorefrontIdentity {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedTextColor: string;
  buttonColor: string;
  buttonTextColor: string;
  borderColor: string;
  accentColor: string;
  headingFont: string;
  bodyFont: string;
  titleWeight: number;
  bodyWeight: number;
  titleSize: 'sm' | 'md' | 'lg';
  bodySize: 'sm' | 'md' | 'lg';
  lineHeight: 'tight' | 'normal' | 'relaxed';
  radius: 'none' | 'sm' | 'md' | 'lg' | 'full';
  buttonStyle: 'solid' | 'outline' | 'soft';
  shadow: 'none' | 'soft' | 'strong';
  spacing: 'compact' | 'normal' | 'comfortable';
  contentWidth: 'narrow' | 'normal' | 'wide';
  cardStyle: 'flat' | 'bordered' | 'elevated';
  productImageRatio: '1:1' | '4:5' | '3:4';
}

export interface StorefrontPageConfig {
  id: StorefrontPageId;
  sections: StorefrontSectionInstance[];
}

export interface StorefrontConfig {
  schemaVersion: 1;
  theme: StorefrontThemeId;
  identity: StorefrontIdentity;
  pages: {
    home: StorefrontPageConfig;
  };
}

export interface StorefrontDraftState {
  draft: StorefrontConfig | null;
  published: StorefrontConfig | null;
}

export interface SectionFieldBase {
  key: string;
  label: string;
  help?: string;
}

export type SectionField =
  | (SectionFieldBase & { type: 'text'; placeholder?: string; maxLength?: number })
  | (SectionFieldBase & { type: 'textarea'; placeholder?: string; maxLength?: number })
  | (SectionFieldBase & { type: 'boolean' })
  | (SectionFieldBase & { type: 'number'; min?: number; max?: number; step?: number })
  | (SectionFieldBase & { type: 'select'; options: Array<{ value: string; label: string }> })
  | (SectionFieldBase & { type: 'color' })
  | (SectionFieldBase & { type: 'image' })
  | (SectionFieldBase & {
      type: 'list';
      /** Rótulo de cada item na lista (ex.: "Diferencial"). */
      itemLabel?: string;
      addLabel?: string;
      maxItems?: number;
      /** Valores iniciais ao adicionar um item. */
      defaults: Record<string, unknown>;
      /** Campos editáveis de cada item - um nível de lista é suficiente. */
      fields: SectionField[];
    });

export interface SectionDefinition<TSettings extends Record<string, unknown> = Record<string, unknown>> {
  type: StorefrontSectionType;
  label: string;
  description: string;
  /** Se pode existir mais de uma vez na página */
  multiple: boolean;
  /** Se o lojista pode remover (algumas como header/footer podem ser fixas) */
  removable: boolean;
  /** Se pode duplicar */
  duplicable: boolean;
  defaults: TSettings;
  fields: SectionField[];
}

export interface ThemeTokens {
  bg: string;
  card: string;
  surface: string;
  fill: string;
  text: string;
  muted: string;
  border: string;
  strong: string;
}

export interface ThemeStyleTokens {
  navRgb: string;
  navAlphaMax: number;
  navAlphaMin: number;
  navTexto: string;
  navBtnConta: string;
  navBtnCarrinho: string;
  navBtnMenu: string;
  cardClasse: string;
  cardSombra: string;
  botaoClasse: string;
  stepperClasse: string;
  heroOverlay: string;
  tickerClasse: string;
  tituloTransform: string;
}

export interface ThemeDefinition {
  id: StorefrontThemeId;
  name: string;
  description: string;
  tokens: ThemeTokens;
  styles: ThemeStyleTokens;
  defaultIdentity: Partial<StorefrontIdentity>;
  /** Seções padrão ao iniciar com este tema (ordem da home) */
  defaultHomeSections: StorefrontSectionType[];
  /** Variante de card de produto resolvida pelo registro, sem condicionais na vitrine. */
  cardVariant: ProductCardVariant;
  /**
   * Tema mantido só para lojas antigas: continua resolvível pela configuração
   * salva, mas não é oferecido para novas escolhas no editor.
   */
  legacy?: boolean;
}
