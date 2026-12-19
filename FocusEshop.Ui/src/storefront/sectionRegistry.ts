import type {
  SectionDefinition,
  StorefrontSectionInstance,
  StorefrontSectionType,
} from './types';

export interface HeaderSettings {
  showLogo: boolean;
  showStoreName: boolean;
  showSearch: boolean;
  showAccount: boolean;
  showCart: boolean;
}

export interface HeroSettings {
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaLink: string;
  imageUrl: string;
  imageMode: 'produto' | 'custom';
  overlayStrength: 'soft' | 'medium' | 'strong';
  contentAlign: 'left' | 'center';
  height: 'sm' | 'md' | 'lg';
  showSection: boolean;
}

export interface TickerSettings {
  enabled: boolean;
  text: string;
  showPhone: boolean;
  showAddress: boolean;
}

export interface CategoriesSettings {
  title: string;
  subtitle: string;
  showImages: boolean;
  layout: 'pills' | 'grid';
  columnsDesktop: 4 | 6 | 8;
  maxItems: number;
}

export interface FeaturedProductsSettings {
  title: string;
  subtitle: string;
  source: 'featured' | 'newest' | 'bestsellers' | 'promo';
  maxProducts: number;
  columnsDesktop: 2 | 3 | 4;
  showPrice: boolean;
  showPromoBadge: boolean;
  layout: 'grid' | 'carousel';
}

export interface ProductGridSettings {
  title: string;
  subtitle: string;
  source: 'all' | 'category' | 'department';
  maxProducts: number;
  columnsDesktop: 2 | 3 | 4;
  showPrice: boolean;
  showPromoBadge: boolean;
}

export interface PromoBannerSettings {
  title: string;
  subtitle: string;
  buttonLabel: string;
  buttonLink: string;
  imageUrl: string;
  colorMode: 'primary' | 'secondary' | 'dark';
}

export interface BenefitsSettings {
  title: string;
  items: Array<{ icon: 'truck' | 'leaf' | 'card' | 'clock' | 'shield'; title: string; text: string }>;
}

export interface BrandsSettings {
  title: string;
  showNames: boolean;
}

export interface FooterSettings {
  showAddress: boolean;
  showPhone: boolean;
  showSocial: boolean;
  showWhatsApp: boolean;
  customText: string;
  /** Links institucionais: políticas, redes sociais, páginas da loja. */
  links: Array<{ label: string; url: string }>;
}

export const SECTION_REGISTRY: Record<StorefrontSectionType, SectionDefinition<any>> = {
  header: {
    type: 'header',
    label: 'Cabeçalho',
    description: 'Logo, busca, conta e carrinho.',
    multiple: false,
    removable: false,
    duplicable: false,
    defaults: {
      showLogo: true,
      showStoreName: true,
      showSearch: true,
      showAccount: true,
      showCart: true,
    } satisfies HeaderSettings,
    fields: [
      { key: 'showLogo', label: 'Mostrar logo', type: 'boolean' },
      { key: 'showStoreName', label: 'Mostrar nome da loja', type: 'boolean' },
      { key: 'showSearch', label: 'Mostrar busca', type: 'boolean' },
      { key: 'showAccount', label: 'Mostrar conta', type: 'boolean' },
      { key: 'showCart', label: 'Mostrar carrinho', type: 'boolean' },
    ],
  },
  hero: {
    type: 'hero',
    label: 'Banner principal',
    description: 'Destaque principal da página inicial com imagem e chamada.',
    multiple: false,
    removable: true,
    duplicable: false,
    defaults: {
      title: '',
      subtitle: '',
      ctaLabel: 'Ver produtos',
      ctaLink: '#produtos',
      imageUrl: '',
      imageMode: 'produto',
      overlayStrength: 'medium',
      contentAlign: 'left',
      height: 'md',
      showSection: true,
    } satisfies HeroSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text', placeholder: 'Título do banner' },
      { key: 'subtitle', label: 'Subtítulo', type: 'textarea', placeholder: 'Texto de apoio' },
      { key: 'ctaLabel', label: 'Texto do botão', type: 'text', placeholder: 'Ver produtos' },
      { key: 'ctaLink', label: 'Link do botão', type: 'text', placeholder: '#produtos' },
      { key: 'imageUrl', label: 'Imagem', type: 'image' },
      { key: 'imageMode', label: 'Origem da imagem', type: 'select', options: [
        { value: 'produto', label: 'Produto em destaque' },
        { value: 'custom', label: 'Imagem personalizada' },
      ] },
      { key: 'overlayStrength', label: 'Contraste do texto', type: 'select', options: [
        { value: 'soft', label: 'Suave' },
        { value: 'medium', label: 'Médio' },
        { value: 'strong', label: 'Forte' },
      ] },
      { key: 'contentAlign', label: 'Alinhamento', type: 'select', options: [
        { value: 'left', label: 'Esquerda' },
        { value: 'center', label: 'Centro' },
      ] },
      { key: 'height', label: 'Altura', type: 'select', options: [
        { value: 'sm', label: 'Pequena' },
        { value: 'md', label: 'Média' },
        { value: 'lg', label: 'Grande' },
      ] },
    ],
  },
  ticker: {
    type: 'ticker',
    label: 'Faixa informativa',
    description: 'Faixa com informações rápidas (endereço, telefone, avisos).',
    multiple: false,
    removable: true,
    duplicable: false,
    defaults: {
      enabled: true,
      text: '',
      showPhone: true,
      showAddress: true,
    } satisfies TickerSettings,
    fields: [
      { key: 'text', label: 'Texto personalizado', type: 'text', placeholder: 'Ex.: Frete para toda a região' },
      { key: 'showPhone', label: 'Mostrar telefone', type: 'boolean' },
      { key: 'showAddress', label: 'Mostrar endereço', type: 'boolean' },
    ],
  },
  categories: {
    type: 'categories',
    label: 'Categorias',
    description: 'Atalhos para as categorias da loja.',
    multiple: false,
    removable: true,
    duplicable: false,
    defaults: {
      title: 'Categorias',
      subtitle: '',
      showImages: true,
      layout: 'pills',
      columnsDesktop: 6,
      maxItems: 12,
    } satisfies CategoriesSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      { key: 'subtitle', label: 'Subtítulo', type: 'text' },
      { key: 'showImages', label: 'Mostrar imagens', type: 'boolean' },
      { key: 'layout', label: 'Formato', type: 'select', options: [
        { value: 'pills', label: 'Pílulas' },
        { value: 'grid', label: 'Grade' },
      ] },
      { key: 'columnsDesktop', label: 'Colunas (desktop)', type: 'select', options: [
        { value: '4', label: '4' },
        { value: '6', label: '6' },
        { value: '8', label: '8' },
      ] },
      { key: 'maxItems', label: 'Quantidade máxima', type: 'number', min: 2, max: 24, step: 1 },
    ],
  },
  featured_products: {
    type: 'featured_products',
    label: 'Produtos em destaque',
    description: 'Vitrine com produtos selecionados automaticamente.',
    multiple: true,
    removable: true,
    duplicable: true,
    defaults: {
      title: 'Destaques',
      subtitle: '',
      source: 'featured',
      maxProducts: 8,
      columnsDesktop: 4,
      showPrice: true,
      showPromoBadge: true,
      layout: 'grid',
    } satisfies FeaturedProductsSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      { key: 'subtitle', label: 'Subtítulo', type: 'text' },
      { key: 'source', label: 'Origem dos produtos', type: 'select', options: [
        { value: 'featured', label: 'Destaques' },
        { value: 'newest', label: 'Novidades' },
        { value: 'bestsellers', label: 'Mais vendidos' },
        { value: 'promo', label: 'Em promoção' },
      ] },
      { key: 'maxProducts', label: 'Quantidade de produtos', type: 'number', min: 2, max: 24, step: 1 },
      { key: 'columnsDesktop', label: 'Colunas (desktop)', type: 'select', options: [
        { value: '2', label: '2' },
        { value: '3', label: '3' },
        { value: '4', label: '4' },
      ] },
      { key: 'showPrice', label: 'Mostrar preço', type: 'boolean' },
      { key: 'showPromoBadge', label: 'Mostrar etiqueta de promoção', type: 'boolean' },
      { key: 'layout', label: 'Exibição', type: 'select', options: [
        { value: 'grid', label: 'Grade' },
        { value: 'carousel', label: 'Carrossel' },
      ] },
    ],
  },
  product_grid: {
    type: 'product_grid',
    label: 'Vitrine de produtos',
    description: 'Grade de produtos da loja (catálogo).',
    multiple: false,
    removable: false,
    duplicable: false,
    defaults: {
      title: 'Nossos produtos',
      subtitle: '',
      source: 'all',
      maxProducts: 24,
      columnsDesktop: 4,
      showPrice: true,
      showPromoBadge: true,
    } satisfies ProductGridSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      { key: 'subtitle', label: 'Subtítulo', type: 'text' },
      { key: 'maxProducts', label: 'Produtos por página', type: 'number', min: 6, max: 48, step: 1 },
      { key: 'columnsDesktop', label: 'Colunas (desktop)', type: 'select', options: [
        { value: '2', label: '2' },
        { value: '3', label: '3' },
        { value: '4', label: '4' },
      ] },
      { key: 'showPrice', label: 'Mostrar preço', type: 'boolean' },
      { key: 'showPromoBadge', label: 'Mostrar etiqueta de promoção', type: 'boolean' },
    ],
  },
  promo_banner: {
    type: 'promo_banner',
    label: 'Banner promocional',
    description: 'Banner de campanha com imagem e chamada.',
    multiple: true,
    removable: true,
    duplicable: true,
    defaults: {
      title: 'Oferta especial',
      subtitle: 'Aproveite condições por tempo limitado.',
      buttonLabel: 'Aproveitar',
      buttonLink: '#produtos',
      imageUrl: '',
      colorMode: 'primary',
    } satisfies PromoBannerSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      { key: 'subtitle', label: 'Subtítulo', type: 'textarea' },
      { key: 'buttonLabel', label: 'Texto do botão', type: 'text' },
      { key: 'buttonLink', label: 'Link do botão', type: 'text' },
      { key: 'imageUrl', label: 'Imagem', type: 'image' },
      { key: 'colorMode', label: 'Estilo de cor', type: 'select', options: [
        { value: 'primary', label: 'Cor principal' },
        { value: 'secondary', label: 'Cor secundária' },
        { value: 'dark', label: 'Escuro' },
      ] },
    ],
  },
  benefits: {
    type: 'benefits',
    label: 'Informações institucionais',
    description: 'Diferenciais da loja (entrega, pagamento, qualidade etc.).',
    multiple: false,
    removable: true,
    duplicable: false,
    defaults: {
      title: 'Por que comprar com a gente',
      items: [
        { icon: 'truck', title: 'Entrega na região', text: 'Receba com praticidade.' },
        { icon: 'card', title: 'Pagamento fácil', text: 'Opções no checkout.' },
        { icon: 'leaf', title: 'Qualidade', text: 'Produtos selecionados.' },
      ],
    } satisfies BenefitsSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      {
        key: 'items',
        label: 'Diferenciais',
        type: 'list',
        itemLabel: 'Diferencial',
        addLabel: 'Adicionar diferencial',
        maxItems: 6,
        defaults: { icon: 'truck', title: '', text: '' },
        fields: [
          {
            key: 'icon',
            label: 'Ícone',
            type: 'select',
            options: [
              { value: 'truck', label: 'Entrega' },
              { value: 'leaf', label: 'Qualidade' },
              { value: 'card', label: 'Pagamento' },
              { value: 'clock', label: 'Horário' },
              { value: 'shield', label: 'Segurança' },
            ],
          },
          { key: 'title', label: 'Título', type: 'text', maxLength: 60 },
          { key: 'text', label: 'Texto', type: 'textarea', maxLength: 160 },
        ],
      },
    ],
  },
  brands: {
    type: 'brands',
    label: 'Marcas',
    description: 'Marcas disponíveis na loja.',
    multiple: false,
    removable: true,
    duplicable: false,
    defaults: {
      title: 'Marcas',
      showNames: true,
    } satisfies BrandsSettings,
    fields: [
      { key: 'title', label: 'Título', type: 'text' },
      { key: 'showNames', label: 'Mostrar nomes', type: 'boolean' },
    ],
  },
  footer: {
    type: 'footer',
    label: 'Rodapé',
    description: 'Informações finais, contato e créditos.',
    multiple: false,
    removable: false,
    duplicable: false,
    defaults: {
      showAddress: true,
      showPhone: true,
      showSocial: true,
      showWhatsApp: true,
      customText: '',
      links: [],
    } satisfies FooterSettings,
    fields: [
      { key: 'showAddress', label: 'Mostrar endereço', type: 'boolean' },
      { key: 'showPhone', label: 'Mostrar telefone', type: 'boolean' },
      { key: 'showSocial', label: 'Mostrar redes sociais', type: 'boolean' },
      { key: 'showWhatsApp', label: 'Mostrar WhatsApp', type: 'boolean' },
      { key: 'customText', label: 'Texto adicional', type: 'text' },
      {
        key: 'links',
        label: 'Links do rodapé',
        help: 'Políticas, redes sociais ou páginas da loja. Aceita https:// ou um caminho interno.',
        type: 'list',
        itemLabel: 'Link',
        addLabel: 'Adicionar link',
        maxItems: 8,
        defaults: { label: '', url: '' },
        fields: [
          { key: 'label', label: 'Texto', type: 'text', maxLength: 60 },
          { key: 'url', label: 'Endereço', type: 'text', maxLength: 300 },
        ],
      },
    ],
  },
};

export function getSectionDefinition(type: StorefrontSectionType): SectionDefinition {
  return SECTION_REGISTRY[type];
}

export function createSectionInstance(type: StorefrontSectionType, overrides?: Partial<StorefrontSectionInstance>): StorefrontSectionInstance {
  const def = SECTION_REGISTRY[type];
  return {
    id: `${type}_${Math.random().toString(36).slice(2, 10)}`,
    type,
    enabled: true,
    settings: { ...def.defaults },
    ...overrides,
  };
}

export function listAvailableSections(): SectionDefinition[] {
  return Object.values(SECTION_REGISTRY);
}
