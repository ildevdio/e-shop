import { create } from 'zustand';
import { tenantHeaders, authHeaders, getSlug } from '../services/tenantSetup';

export interface ConfiguracaoSistema {
  slug: string;
  nomeEmpresa: string;
  cnpj: string;
  slogan: string;
  endereco: string;
  cep: string;
  logradouro: string;
  numero: string;
  bairro: string;
  cidade: string;
  estado: string;
  logoUrl: string;
  telefone: string;
  videoUrl: string | null;
  corPrincipal: string;
  fonte: string;
  corSecundaria: string;
  corFonte: string;
  designEcommerce: string;
  tituloHero: string;
  subtextoHero: string;
  exibirNomeAbaixoLogo: boolean;
  logoEhLogotipo: boolean;
  tipoMenu: string;
  tipoCarrinho: string;
  linksBio?: string | null;
  redirecionamentos?: string | null;
  linktreeAparencia?: string | null;
  heroImagemTipo: string;
  mascoteUrl: string;
  freteAtivo: boolean;
  latitude?: number | null;
  longitude?: number | null;
  faixasFrete: FaixaFrete[];
  regioesFrete: RegiaoFrete[];
  smtpHost: string;
  smtpPort: number;
  smtpUsuario: string;
  smtpSenha: string;
  smtpNomeRemetente: string;
  smtpEmailRemetente: string;
  smtpUsarSsl: boolean;
  emailNotificacoesAtivo: boolean;
  carrinhoLembreteAtivo: boolean;
  carrinhoLembreteMinutos: number;
  carrinhoLembreteRepetir: number;
  carrinhoLembreteIntervaloRepeticao: number;
  carrinhoLembreteCanal: string;
  evolutionApiUrl: string;
  evolutionApiInstance: string;
  evolutionApiSsl: boolean;
  tipoEmpresa: string;
  separacaoAtiva: boolean;
  conferenciaAtiva: boolean;
  entregaTerceirizada: boolean;
  usarRotas: boolean;
  usarPeso: boolean;
  googleMapsApiKey: string;
  /** JSON com as flags de campos da etiqueta de expedição. Vazio = tudo ligado. */
  etiquetaExpedicaoCampos: string;
  /** JSON com as flags de campos da etiqueta de produto. Vazio = tudo ligado. */
  etiquetaProdutoCampos: string;
  /** Nome exato da impressora no Windows, para a etiqueta de expedição. */
  impressoraExpedicao: string;
  /** Nome exato da impressora no Windows, para a etiqueta de produto. */
  impressoraProduto: string;
  /** Preferência de formato: html, escpos ou zpl (hoje ainda sem efeito na fila). */
  impressaoFormatoPadrao: string;
  /** Oferece cartão de crédito/débito no checkout da vitrine. */
  pagamentoCartaoAtivo: boolean;
  /** Public Key do provedor, para o navegador montar o formulário de cartão. */
  mercadoPagoPublicKey: string;
  /** Access Token do Mercado Pago (sensível, só admin vê). */
  mercadoPagoAccessToken: string;
  /** Se a loja oferece frete ida e volta (entrega + coleta/retorno). */
  freteIdaEVoltaAtivo: boolean;
  /** Se o módulo financeiro está ativo na empresa. */
  moduloFinanceiroAtivo: boolean;
  /** Se o módulo WhatsApp está ativo na empresa. */
  moduloWhatsappAtivo: boolean;
  /** Meios de pagamento configurados para esta empresa. */
  meiosPagamento?: any[];
}

export const TIPOS_EMPRESA: Record<string, { nome: string; descricao: string }> = {
  distribuidora: {
    nome: 'Distribuidora',
    descricao: 'Revenda de produtos por peso e volume, com frota própria e conferência de saída.',
  },
  naturais: {
    nome: 'Produtos Naturais',
    descricao: 'Empório de produtos naturais e a granel, com rotas de entrega própria.',
  },
  embalados: {
    nome: 'Produtos Embalados',
    descricao: 'Venda de produtos já embalados, sem pesagem, com entrega terceirizada.',
  },
  artesanato: {
    nome: 'Artesanato',
    descricao: 'Produção e venda de artesanato em pequena escala, entrega terceirizada.',
  },
};

export const PRESET_TIPO_EMPRESA: Record<string, {
  separacaoAtiva: boolean;
  conferenciaAtiva: boolean;
  entregaTerceirizada: boolean;
  usarRotas: boolean;
  usarPeso: boolean;
}> = {
  distribuidora: { separacaoAtiva: true, conferenciaAtiva: true, entregaTerceirizada: false, usarRotas: true, usarPeso: true },
  naturais: { separacaoAtiva: true, conferenciaAtiva: true, entregaTerceirizada: false, usarRotas: true, usarPeso: true },
  embalados: { separacaoAtiva: true, conferenciaAtiva: true, entregaTerceirizada: true, usarRotas: false, usarPeso: false },
  artesanato: { separacaoAtiva: true, conferenciaAtiva: false, entregaTerceirizada: true, usarRotas: false, usarPeso: false },
};

export interface FaixaFrete {
  id: number;
  ateKm: number;
  /** Preço da rota somente-ida. */
  valor: number;
  /**
   * Preço da rota ida-e-volta. Vazio = usar o dobro de `valor`.
   * Guardar null (e não 0) é o que distingue "não cadastrado" de "grátis".
   */
  valorIdaVolta?: number | null;
}

/**
 * Preço de frete por estado, que tem precedência sobre a faixa por distância.
 *
 * É o que resolve o caso em que a escada erra: a distância entre duas capitais do
 * mesmo estado pode custar mais que entre estados vizinhos, e o cliente não tem
 * por que pagar por isso. Também é o único dos dois que não depende de
 * coordenada, então é o que mantém o frete calculável quando os provedores de CEP
 * estão fora do ar.
 */
export interface RegiaoFrete {
  id: number;
  /** Sigla em maiúsculas: "SP". */
  uf: string;
  /** Preço da rota somente-ida. */
  valor: number;
  /**
   * Preço da rota ida-e-volta. Vazio = usar o dobro de `valor`. Guardar null (e
   * não 0) é o que distingue "não cadastrado" de "grátis", como na faixa.
   */
  valorIdaVolta?: number | null;
}

/** Siglas das 27 unidades federativas, para o seletor não aceitar texto solto. */
export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG',
  'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:5050') + '/api';

const CHAVE_CONFIG = 'sistemaConfig_' + (getSlug() || 'default');

function lerConfigLocal(): ConfiguracaoSistema | null {
  try {
    const raw = localStorage.getItem(CHAVE_CONFIG);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return null;
    return { ...CONFIG_PADRAO, ...data };
  } catch {
    return null;
  }
}

function salvarConfigLocal(config: ConfiguracaoSistema) {
  try {
    localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config));
  } catch {
    // armazenamento indisponível — ignora
  }
}

/**
 * Lê os motivos de uma recusa.
 *
 * O servidor tem dois formatos de erro e os dois precisam aparecer para quem
 * salvou: a maioria das validações vem como `{ message }` sozinho, e a página
 * de links vem como `{ message, erros: [...] }`, um motivo por link. Ler só a
 * lista esconderia a recusa de CNPJ, e ler só a mensagem esconderia qual link
 * está com endereço inválido.
 *
 * Se o corpo não for JSON, ou vier vazio, o erro vira genérico em vez de
 * sumir: uma tela que mostra "salvou" quando não salvou é pior do que uma que
 * mostra um motivo vago.
 */
async function lerErros(resp: Response): Promise<string[]> {
  try {
    const corpo = await resp.json();

    if (Array.isArray(corpo?.erros) && corpo.erros.length > 0) {
      return corpo.erros.map((e: unknown) => String(e));
    }

    if (typeof corpo?.message === 'string' && corpo.message) return [corpo.message];
  } catch {
    // resposta sem JSON utilizável
  }

  return [`O servidor recusou a configuração (HTTP ${resp.status}).`];
}

export const FONTES_ECOMMERCE: Record<string, { nome: string; heading: string; corpo: string }> = {
  classica: {
    nome: 'Clássica',
    heading: "'Playfair Display', Georgia, 'Times New Roman', serif",
    corpo: "'Montserrat', 'Segoe UI', system-ui, sans-serif",
  },
  moderna: {
    nome: 'Moderna',
    heading: "'Poppins', 'Segoe UI', sans-serif",
    corpo: "'Inter', 'Segoe UI', sans-serif",
  },
  redonda: {
    nome: 'Redonda',
    heading: "'Nunito Sans', 'Segoe UI', sans-serif",
    corpo: "'Nunito Sans', 'Segoe UI', sans-serif",
  },
  serifa: {
    nome: 'Serifada',
    heading: "'Lora', Georgia, 'Times New Roman', serif",
    corpo: "'Source Sans 3', 'Segoe UI', system-ui, sans-serif",
  },
  condensada: {
    nome: 'Condensada',
    heading: "'Oswald', 'Arial Narrow', sans-serif",
    corpo: "'Inter', 'Segoe UI', sans-serif",
  },
  minimalista: {
    nome: 'Minimalista',
    heading: "'Inter', 'Segoe UI', sans-serif",
    corpo: "'Inter', 'Segoe UI', sans-serif",
  },
};

export interface EstilosEcommerce {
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

export interface DesignEcommerce {
  nome: string;
  descricao?: string;
  bg: string;
  card: string;
  surface: string;
  fill: string;
  text: string;
  muted: string;
  border: string;
  strong: string;
  estilos: EstilosEcommerce;
}

export const DESIGNS_ECOMMERCE: Record<string, DesignEcommerce> = {
  claro: {
    nome: 'Classic',
    descricao: 'Sofisticado e atemporal, inspirado em boutiques de luxo (Aesop/COS): paleta de papel e tinta, muito respiro, foto protagonista e detalhes discretos. Sem nicho fixo.',
    bg: '#F8F7F4',
    card: '#FFFFFF',
    surface: '#F2F0EB',
    fill: '#E8E5DE',
    text: '#1A1917',
    muted: '#7A7770',
    border: 'rgba(26, 25, 23, 0.09)',
    strong: '#141312',
    estilos: {
      navRgb: '20,19,18',
      navAlphaMax: 0.78,
      navAlphaMin: 0,
      navTexto: '#ffffff',
      navBtnConta: 'backdrop-blur-md bg-white/10 border border-white/25 text-white hover:bg-white/20',
      navBtnCarrinho: 'bg-ecom-strong text-white hover:opacity-90',
      navBtnMenu: 'backdrop-blur-md bg-white/10 border border-white/25 text-white hover:bg-white/20',
      cardClasse: 'rounded-lg border border-ecom-border bg-ecom-card',
      cardSombra: 'shadow-[0_1px_6px_rgba(20,19,18,0.04)] hover:shadow-[0_18px_44px_rgba(20,19,18,0.10)] hover:-translate-y-1',
      botaoClasse: 'rounded-full uppercase tracking-[0.2em] text-[11px] font-semibold',
      stepperClasse: 'rounded-full',
      heroOverlay: 'bg-gradient-to-t from-black/60 via-black/25 to-black/5',
      tickerClasse: 'bg-ecom-strong text-white',
      tituloTransform: '',
    },
  },
  wild: {
    nome: 'Wild (Naturais)',
    descricao: 'Empório natural com energia comercial: tons terrosos, verde vivo, navegação de categorias em destaque e foco total nas fotos dos produtos.',
    bg: '#f7f4ec',
    card: '#ffffff',
    surface: '#efe9da',
    fill: '#e5dcc6',
    text: '#2c3a2b',
    muted: '#74806f',
    border: 'rgba(44, 58, 43, 0.14)',
    strong: '#1f7a4d',
    estilos: {
      navRgb: '255,255,255',
      navAlphaMax: 0.98,
      navAlphaMin: 0,
      navTexto: 'var(--color-ecom-text)',
      navBtnConta: 'bg-white/80 border border-ecom-strong/25 text-ecom-text hover:bg-ecom-strong/10',
      navBtnCarrinho: 'bg-ecom-strong text-white hover:bg-ecom-strong-escura',
      navBtnMenu: 'bg-white/80 border border-ecom-strong/25 text-ecom-text hover:bg-ecom-strong/10',
      cardClasse: 'rounded-2xl bg-ecom-card border border-ecom-border',
      cardSombra: 'shadow-[0_2px_14px] shadow-ecom-text/5 hover:shadow-[0_16px_32px] hover:shadow-ecom-strong/20 hover:-translate-y-1',
      botaoClasse: 'rounded-full uppercase tracking-wider',
      stepperClasse: 'rounded-full',
      heroOverlay: 'bg-gradient-to-t from-black/75 via-black/25 to-transparent',
      tickerClasse: 'bg-ecom-strong text-white',
      tituloTransform: '',
    },
  },
  luxury: {
    nome: 'Luxury',
    descricao: 'Editorial e sofisticado (referência Focus Têxtil): off-white quente, preto profundo, cantos suaves, caixa alta serifada e muito respiro. Feito para marcas que vendem experiência.',
    bg: '#FAF8F5',
    card: '#FFFFFF',
    surface: '#F3EFE9',
    fill: '#EAE4DA',
    text: '#141210',
    muted: '#7A7468',
    border: 'rgba(20, 18, 16, 0.14)',
    strong: '#141210',
    estilos: {
      navRgb: '250,248,245',
      navAlphaMax: 0.98,
      navAlphaMin: 0.92,
      navTexto: 'var(--color-ecom-text)',
      navBtnConta: 'bg-transparent border border-ecom-strong/25 text-ecom-strong hover:bg-ecom-strong hover:text-white',
      navBtnCarrinho: 'bg-ecom-strong text-white hover:opacity-90',
      navBtnMenu: 'bg-transparent border border-ecom-strong/25 text-ecom-strong hover:bg-ecom-strong hover:text-white',
      cardClasse: 'rounded-sm border border-ecom-border bg-ecom-card',
      cardSombra: 'shadow-none hover:shadow-[0_18px_44px_rgba(20,18,16,0.10)] hover:-translate-y-0.5',
      botaoClasse: 'rounded-sm uppercase tracking-[0.22em] text-[11px] font-semibold',
      stepperClasse: 'rounded-sm',
      heroOverlay: 'bg-gradient-to-t from-black/55 via-black/10 to-transparent',
      tickerClasse: 'bg-ecom-strong text-white',
      tituloTransform: '',
    },
  },
  pop: {
    nome: 'Pop',
    descricao: 'Energia de marca contemporânea: alto contraste, tipografia expressiva, etiquetas marcantes e composições dinâmicas. Feito para moda, streetwear e marcas independentes.',
    bg: '#F8F8F6',
    card: '#FFFFFF',
    surface: '#F1F1EC',
    fill: '#E8E8E1',
    text: '#171717',
    muted: '#6E6E68',
    border: 'rgba(23, 23, 23, 0.14)',
    strong: '#171717',
    estilos: {
      navRgb: '248,248,246',
      navAlphaMax: 0.98,
      navAlphaMin: 0.9,
      navTexto: 'var(--color-ecom-text)',
      navBtnConta: 'bg-transparent border-2 border-ecom-strong text-ecom-strong hover:bg-ecom-strong hover:text-white',
      navBtnCarrinho: 'bg-ecom-secondary text-ecom-secondary-foreground hover:opacity-90',
      navBtnMenu: 'bg-transparent border-2 border-ecom-strong text-ecom-strong hover:bg-ecom-strong hover:text-white',
      cardClasse: 'rounded-2xl border-2 border-ecom-text bg-ecom-card',
      cardSombra: 'shadow-[4px_4px_0_0_var(--color-ecom-text)] hover:shadow-[6px_6px_0_0_var(--color-ecom-text)] hover:-translate-y-0.5',
      botaoClasse: 'rounded-full uppercase tracking-wide font-black',
      stepperClasse: 'rounded-full border-2 border-ecom-text',
      heroOverlay: 'bg-gradient-to-t from-black/70 via-black/20 to-transparent',
      tickerClasse: 'bg-ecom-strong text-white',
      tituloTransform: 'uppercase',
    },
  },
  natural: {
    nome: 'Natural',
    descricao: 'Empório natural com alma botânica: creme, verde-oliva e terracota, tipografia serifada contemporânea, fotografias valorizadas e navegação acolhedora. Feito para orgânicos, grãos, chás, suplementos e bem-estar.',
    bg: '#F6F3E9',
    card: '#FFFFFF',
    surface: '#EFEAD9',
    fill: '#E5DCCB',
    text: '#33372F',
    muted: '#5F685C',
    border: 'rgba(51, 55, 47, 0.13)',
    strong: '#304735',
    estilos: {
      navRgb: '246,243,233',
      navAlphaMax: 0.99,
      navAlphaMin: 0.94,
      navTexto: 'var(--color-ecom-text)',
      navBtnConta: 'border border-ecom-strong/25 bg-transparent text-ecom-text hover:border-ecom-strong hover:bg-ecom-strong hover:text-white',
      navBtnCarrinho: 'bg-ecom-strong text-white hover:opacity-90',
      navBtnMenu: 'border border-ecom-strong/25 bg-transparent text-ecom-text hover:bg-ecom-strong hover:text-white',
      cardClasse: 'rounded-xl border border-ecom-border bg-ecom-card',
      cardSombra: 'shadow-[0_2px_16px_rgba(48,71,53,0.05)] hover:shadow-[0_18px_36px_rgba(48,71,53,0.13)] hover:-translate-y-1',
      botaoClasse: 'rounded-full uppercase tracking-[0.14em] text-[11px] font-semibold',
      stepperClasse: 'rounded-full',
      heroOverlay: 'bg-gradient-to-t from-[#1d2b20]/75 via-[#304735]/25 to-transparent',
      tickerClasse: 'bg-ecom-surface text-ecom-text border-y border-ecom-border',
      tituloTransform: '',
    },
  },
};

export const CONFIG_PADRAO: ConfiguracaoSistema = {
  slug: 'focus-eshop',
  nomeEmpresa: 'Focus E-shop',
  cnpj: '',
  slogan: 'Amendoim & Especiarias',
  endereco: 'Centro — Paulista — PE',
  cep: '',
  logradouro: '',
  numero: '',
  bairro: '',
  cidade: '',
  estado: '',
  logoUrl: '/focus-logo-roxo.svg',
  telefone: '',
  videoUrl: '/focus-eshop-vid.mp4',
  corPrincipal: '#5500b2',
  fonte: 'classica',
  corSecundaria: '#f97316',
  corFonte: '',
  designEcommerce: 'claro',
  tituloHero: 'O melhor da natureza para a sua loja.',
  subtextoHero: 'Sua distribuidora de produtos naturais',
  exibirNomeAbaixoLogo: true,
  logoEhLogotipo: false,
  tipoMenu: 'dock',
  tipoCarrinho: 'pagina',
  heroImagemTipo: 'produto',
  mascoteUrl: '',
  freteAtivo: false,
  latitude: null,
  longitude: null,
  faixasFrete: [],
  regioesFrete: [],
  smtpHost: '',
  smtpPort: 587,
  smtpUsuario: '',
  smtpSenha: '',
  smtpNomeRemetente: '',
  smtpEmailRemetente: '',
  smtpUsarSsl: true,
  emailNotificacoesAtivo: false,
  carrinhoLembreteAtivo: false,
  carrinhoLembreteMinutos: 30,
  carrinhoLembreteRepetir: 1,
  carrinhoLembreteIntervaloRepeticao: 120,
  carrinhoLembreteCanal: 'email',
  evolutionApiUrl: '',
  evolutionApiInstance: '',
  evolutionApiSsl: true,
  tipoEmpresa: 'distribuidora',
  separacaoAtiva: true,
  conferenciaAtiva: true,
  entregaTerceirizada: false,
  usarRotas: true,
  usarPeso: true,
  googleMapsApiKey: '',
  etiquetaExpedicaoCampos: '',
  etiquetaProdutoCampos: '',
  impressoraExpedicao: '',
  impressoraProduto: '',
  impressaoFormatoPadrao: 'html',
  pagamentoCartaoAtivo: false,
  mercadoPagoPublicKey: '',
  mercadoPagoAccessToken: '',
  freteIdaEVoltaAtivo: false,
  moduloFinanceiroAtivo: false,
  moduloWhatsappAtivo: false,
  meiosPagamento: [],
};

function luminancia(hex: string): number {
  const m = hex.replace('#', '').trim();
  if (!m || (m.length !== 3 && m.length !== 6)) return 0;
  const v = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
  if (Number.isNaN(v)) return 0;
  const r = (v >> 16) & 255;
  const g = (v >> 8) & 255;
  const b = v & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function rgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').trim();
  const v = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
  if (Number.isNaN(v)) return [0, 0, 0];
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function shade(hex: string, fator: number): string {
  const [r, g, b] = rgb(hex).map(c => {
    const v = Math.round(c + 255 * fator);
    return Math.max(0, Math.min(255, v));
  });
  return `rgb(${r}, ${g}, ${b})`;
}

function mix(hexA: string, hexB: string, pctB: number): string {
  const a = rgb(hexA);
  const b = rgb(hexB);
  const c = a.map((va, i) => Math.round(va + (b[i] - va) * pctB));
  return `#${c.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

function darken(hex: string, fator: number): string {
  const [r, g, b] = rgb(hex).map(c => Math.round(c * (1 - fator)));
  return `#${[r, g, b].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('')}`;
}

export interface CoresWild {
  bg: string;
  card: string;
  surface: string;
  fill: string;
  text: string;
  muted: string;
  border: string;
  strong: string;
  strongEscura: string;
  deep: string;
  tint: string;
  warn: string;
  warnForeground: string;
}

export function coresWild(cor: string, corSecundaria: string, corFonte?: string): CoresWild {
  const text = corFonte || mix(cor, '#0a0a0a', 0.62);
  const warnForeground = luminancia(corSecundaria) > 0.55 ? '#0a0a0a' : '#ffffff';
  return {
    bg: mix(cor, '#ffffff', 0.94),
    card: '#ffffff',
    surface: mix(cor, '#ffffff', 0.87),
    fill: mix(cor, '#ffffff', 0.79),
    text,
    muted: mix(text, '#ffffff', 0.52),
    border: rgba(text, 0.14),
    strong: cor,
    strongEscura: darken(cor, 0.2),
    deep: darken(cor, 0.7),
    tint: mix(cor, '#ffffff', 0.55),
    warn: corSecundaria,
    warnForeground,
  };
}

interface SistemaStore {
  config: ConfiguracaoSistema;
  /**
   * true quando o servidor tem Access Token e consegue cobrar cartão.
   *
   * Fora de `config` de propósito: não é configuração da loja, não vai para o
   * localStorage e não pode ser devolvido no salvamento. Um cliente que
   * gravasse `cartaoDisponivel: true` no corpo do PUT estaria mentindo para
   * o servidor sobre algo que o servidor só sabe por causa do .env.
   */
  cartaoDisponivel: boolean;
  /** Configuração visual publicada pelo editor "Personalizar loja". */
  storefrontPublished: Record<string, any> | null;
  carregada: boolean;
  carregando: boolean;
  carregar: () => Promise<void>;
  atualizar: (dados: Partial<ConfiguracaoSistema>) => void;
  /**
   * Salva a configuração.
   *
   * Devolve os erros do servidor, e não só um booleano, porque a página de
   * links recusa endereço inválido com uma lista de motivos e cada motivo
   * diz qual link é. Devolver só "não salvou" obrigaria o comerciante a
   * adivinhar o que deu errado num formulário que parece correto.
   */
  salvar: (dados?: Partial<ConfiguracaoSistema>) => Promise<{ ok: boolean; erros: string[] }>;
  salvarFaixasFrete: (faixas: FaixaFrete[]) => Promise<boolean>;
  salvarRegioesFrete: (regioes: RegiaoFrete[]) => Promise<boolean>;
  aplicarTema: () => void;
}

export const useSistemaStore = create<SistemaStore>((set, get) => ({
  config: lerConfigLocal() ?? CONFIG_PADRAO,
  cartaoDisponivel: false,
  storefrontPublished: null,
  carregada: false,
  carregando: false,

  carregar: async () => {
    if (get().carregando) return;
    set({ carregando: true });
    try {
      // authHeaders() devolve {} sem token: a vitrine continua lendo o tema
      // anonymously, e só a sessão autenticada recebe os segredos de integração.
      const resp = await fetch(`${API_URL}/Configuracoes`, { headers: { ...tenantHeaders(), ...authHeaders() } });
      if (resp.ok) {
        const data = await resp.json();
        const config = {
          slug: data.slug || CONFIG_PADRAO.slug,
          nomeEmpresa: data.nomeEmpresa || CONFIG_PADRAO.nomeEmpresa,
          cnpj: data.cnpj ?? CONFIG_PADRAO.cnpj,
          slogan: data.slogan ?? CONFIG_PADRAO.slogan,
          endereco: data.endereco ?? CONFIG_PADRAO.endereco,
          cep: data.cep ?? '',
          logradouro: data.logradouro ?? '',
          numero: data.numero ?? '',
          bairro: data.bairro ?? '',
          cidade: data.cidade ?? '',
          estado: data.estado ?? '',
          logoUrl: data.logoUrl ?? '',
          telefone: data.telefone ?? '',
          videoUrl: data.videoUrl ?? null,
          corPrincipal: data.corPrincipal || CONFIG_PADRAO.corPrincipal,
          fonte: data.fonte || CONFIG_PADRAO.fonte,
          corSecundaria: data.corSecundaria || CONFIG_PADRAO.corSecundaria,
          corFonte: data.corFonte ?? CONFIG_PADRAO.corFonte,
          designEcommerce: data.designEcommerce || CONFIG_PADRAO.designEcommerce,
          tituloHero: data.tituloHero || CONFIG_PADRAO.tituloHero,
          subtextoHero: data.subtextoHero ?? null,
          exibirNomeAbaixoLogo: data.exibirNomeAbaixoLogo ?? true,
          logoEhLogotipo: data.logoEhLogotipo ?? false,
          tipoMenu: data.tipoMenu || CONFIG_PADRAO.tipoMenu,
          tipoCarrinho: data.tipoCarrinho || CONFIG_PADRAO.tipoCarrinho,
          linksBio: data.linksBio ?? null,
          redirecionamentos: data.redirecionamentos ?? null,
          linktreeAparencia: data.linktreeAparencia ?? null,
          heroImagemTipo: data.heroImagemTipo || CONFIG_PADRAO.heroImagemTipo,
          mascoteUrl: data.mascoteUrl ?? '',
          freteAtivo: data.freteAtivo ?? false,
          latitude: data.latitude ?? null,
          longitude: data.longitude ?? null,
          faixasFrete: data.faixasFrete ?? [],
          regioesFrete: data.regioesFrete ?? [],
          smtpHost: data.smtpHost ?? '',
          smtpPort: data.smtpPort ?? 587,
          smtpUsuario: data.smtpUsuario ?? '',
          smtpSenha: data.smtpSenha ?? '',
          smtpNomeRemetente: data.smtpNomeRemetente ?? '',
          smtpEmailRemetente: data.smtpEmailRemetente ?? '',
          smtpUsarSsl: data.smtpUsarSsl ?? true,
          emailNotificacoesAtivo: data.emailNotificacoesAtivo ?? false,
          carrinhoLembreteAtivo: data.carrinhoLembreteAtivo ?? false,
          carrinhoLembreteMinutos: data.carrinhoLembreteMinutos ?? 30,
          carrinhoLembreteRepetir: data.carrinhoLembreteRepetir ?? 1,
          carrinhoLembreteIntervaloRepeticao: data.carrinhoLembreteIntervaloRepeticao ?? 120,
          carrinhoLembreteCanal: data.carrinhoLembreteCanal ?? 'email',
          evolutionApiUrl: data.evolutionApiUrl ?? '',
          evolutionApiInstance: data.evolutionApiInstance ?? '',
          evolutionApiSsl: data.evolutionApiSsl ?? true,
          tipoEmpresa: data.tipoEmpresa ?? CONFIG_PADRAO.tipoEmpresa,
          separacaoAtiva: data.separacaoAtiva ?? true,
          conferenciaAtiva: data.conferenciaAtiva ?? true,
          entregaTerceirizada: data.entregaTerceirizada ?? false,
          usarRotas: data.usarRotas ?? true,
          usarPeso: data.usarPeso ?? true,
          googleMapsApiKey: data.googleMapsApiKey ?? '',
          etiquetaExpedicaoCampos: data.etiquetaExpedicaoCampos ?? '',
          etiquetaProdutoCampos: data.etiquetaProdutoCampos ?? '',
          impressoraExpedicao: data.impressoraExpedicao ?? '',
          impressoraProduto: data.impressoraProduto ?? '',
          impressaoFormatoPadrao: data.impressaoFormatoPadrao || 'html',
          pagamentoCartaoAtivo: data.pagamentoCartaoAtivo === true,
          mercadoPagoPublicKey: data.mercadoPagoPublicKey ?? '',
          mercadoPagoAccessToken: data.mercadoPagoAccessToken ?? '',
          freteIdaEVoltaAtivo: data.freteIdaEVoltaAtivo === true,
          moduloFinanceiroAtivo: data.moduloFinanceiroAtivo === true,
          moduloWhatsappAtivo: data.moduloWhatsappAtivo === true,
          meiosPagamento: data.meiosPagamento,
        };
        // Configuração visual publicada pelo editor. Vem como JSON Opaco e é
        // usada só para tema/identidade; o rascunho não sai da tela de edição.
        let storefrontPublished: Record<string, any> | null = null;
        if (typeof data.storefrontPublishedJson === 'string' && data.storefrontPublishedJson) {
          try {
            const parsed = JSON.parse(data.storefrontPublishedJson);
            if (parsed && typeof parsed === 'object') storefrontPublished = parsed;
          } catch {
            // JSON inválido nunca deve impedir a loja de abrir.
          }
        }

        // Capacidade do servidor, não gosto da loja: fica fora de `config`
        // para não ser salvo de volta no PUT. Quem sabe se existe credencial
        // é o ambiente do servidor, e a tela só relê.
        set({ config, storefrontPublished, cartaoDisponivel: data.cartaoDisponivel === true, carregada: true });
        salvarConfigLocal(config);
        get().aplicarTema();
      }
    } catch {
      set({ carregada: true });
    } finally {
      set({ carregando: false, carregada: true });
    }
  },

  atualizar: (dados) => {
    const config = { ...get().config, ...dados };
    set({ config });
    salvarConfigLocal(config);
    get().aplicarTema();
  },

  salvar: async (dados) => {
    const config = { ...get().config, ...(dados ?? {}) };
    try {
      const resp = await fetch(`${API_URL}/Configuracoes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify({
          nomeEmpresa: config.nomeEmpresa,
          cnpj: config.cnpj,
          slogan: config.slogan,
          endereco: config.endereco,
          cep: config.cep,
          logradouro: config.logradouro,
          numero: config.numero,
          bairro: config.bairro,
          cidade: config.cidade,
          estado: config.estado,
          logoUrl: config.logoUrl,
          telefone: config.telefone,
          videoUrl: config.videoUrl,
          corPrincipal: config.corPrincipal,
          fonte: config.fonte,
          corSecundaria: config.corSecundaria,
          corFonte: config.corFonte,
          designEcommerce: config.designEcommerce,
          tituloHero: config.tituloHero,
          subtextoHero: config.subtextoHero,
          exibirNomeAbaixoLogo: config.exibirNomeAbaixoLogo,
          logoEhLogotipo: config.logoEhLogotipo,
          tipoMenu: config.tipoMenu,
          tipoCarrinho: config.tipoCarrinho,
          linksBio: config.linksBio,
          redirecionamentos: config.redirecionamentos,
          linktreeAparencia: config.linktreeAparencia,
          heroImagemTipo: config.heroImagemTipo,
          mascoteUrl: config.mascoteUrl,
          freteAtivo: config.freteAtivo,
          smtpHost: config.smtpHost,
          smtpPort: config.smtpPort,
          smtpUsuario: config.smtpUsuario,
          smtpSenha: config.smtpSenha,
          smtpNomeRemetente: config.smtpNomeRemetente,
          smtpEmailRemetente: config.smtpEmailRemetente,
          smtpUsarSsl: config.smtpUsarSsl,
          emailNotificacoesAtivo: config.emailNotificacoesAtivo,
          carrinhoLembreteAtivo: config.carrinhoLembreteAtivo,
          carrinhoLembreteMinutos: config.carrinhoLembreteMinutos,
          carrinhoLembreteRepetir: config.carrinhoLembreteRepetir,
          carrinhoLembreteIntervaloRepeticao: config.carrinhoLembreteIntervaloRepeticao,
          carrinhoLembreteCanal: config.carrinhoLembreteCanal,
          evolutionApiUrl: config.evolutionApiUrl,
          evolutionApiInstance: config.evolutionApiInstance,
          evolutionApiSsl: config.evolutionApiSsl,
          tipoEmpresa: config.tipoEmpresa,
          separacaoAtiva: config.separacaoAtiva,
          conferenciaAtiva: config.conferenciaAtiva,
          entregaTerceirizada: config.entregaTerceirizada,
          usarRotas: config.usarRotas,
          usarPeso: config.usarPeso,
          googleMapsApiKey: config.googleMapsApiKey,
          etiquetaExpedicaoCampos: config.etiquetaExpedicaoCampos,
          etiquetaProdutoCampos: config.etiquetaProdutoCampos,
          impressoraExpedicao: config.impressoraExpedicao,
          impressoraProduto: config.impressoraProduto,
          impressaoFormatoPadrao: config.impressaoFormatoPadrao,
          pagamentoCartaoAtivo: config.pagamentoCartaoAtivo,
          mercadoPagoPublicKey: config.mercadoPagoPublicKey,
          mercadoPagoAccessToken: config.mercadoPagoAccessToken,
          freteIdaEVoltaAtivo: config.freteIdaEVoltaAtivo,
        }),
      });
      if (!resp.ok) return { ok: false, erros: await lerErros(resp) };
      const data = await resp.json();
      const atualizada = {
        slug: data.slug || config.slug,
        nomeEmpresa: data.nomeEmpresa || config.nomeEmpresa,
        cnpj: data.cnpj ?? config.cnpj,
        slogan: data.slogan ?? config.slogan,
        endereco: data.endereco ?? config.endereco,
        cep: data.cep ?? '',
        logradouro: data.logradouro ?? '',
        numero: data.numero ?? '',
        bairro: data.bairro ?? '',
        cidade: data.cidade ?? '',
        estado: data.estado ?? '',
        logoUrl: data.logoUrl ?? config.logoUrl,
        telefone: data.telefone ?? config.telefone,
        videoUrl: data.videoUrl ?? null,
        corPrincipal: data.corPrincipal || config.corPrincipal,
        fonte: data.fonte || config.fonte,
        corSecundaria: data.corSecundaria || config.corSecundaria,
        corFonte: data.corFonte ?? config.corFonte,
        designEcommerce: data.designEcommerce || config.designEcommerce,
        tituloHero: data.tituloHero || config.tituloHero,
        subtextoHero: data.subtextoHero ?? config.subtextoHero,
        exibirNomeAbaixoLogo: data.exibirNomeAbaixoLogo ?? config.exibirNomeAbaixoLogo,
        logoEhLogotipo: data.logoEhLogotipo ?? config.logoEhLogotipo,
        tipoMenu: data.tipoMenu || config.tipoMenu,
        tipoCarrinho: data.tipoCarrinho || config.tipoCarrinho,
        linksBio: data.linksBio ?? config.linksBio,
        redirecionamentos: data.redirecionamentos ?? config.redirecionamentos,
        linktreeAparencia: data.linktreeAparencia ?? config.linktreeAparencia,
        heroImagemTipo: data.heroImagemTipo || config.heroImagemTipo,
        mascoteUrl: data.mascoteUrl ?? config.mascoteUrl,
        freteAtivo: data.freteAtivo ?? config.freteAtivo,
        latitude: data.latitude ?? config.latitude ?? null,
        longitude: data.longitude ?? config.longitude ?? null,
        faixasFrete: data.faixasFrete ?? config.faixasFrete,
        regioesFrete: data.regioesFrete ?? config.regioesFrete,
        smtpHost: data.smtpHost ?? config.smtpHost,
        smtpPort: data.smtpPort ?? config.smtpPort,
        smtpUsuario: data.smtpUsuario ?? config.smtpUsuario,
        smtpSenha: data.smtpSenha ?? config.smtpSenha,
        smtpNomeRemetente: data.smtpNomeRemetente ?? config.smtpNomeRemetente,
        smtpEmailRemetente: data.smtpEmailRemetente ?? config.smtpEmailRemetente,
        smtpUsarSsl: data.smtpUsarSsl ?? config.smtpUsarSsl,
        emailNotificacoesAtivo: data.emailNotificacoesAtivo ?? config.emailNotificacoesAtivo,
        carrinhoLembreteAtivo: data.carrinhoLembreteAtivo ?? config.carrinhoLembreteAtivo,
        carrinhoLembreteMinutos: data.carrinhoLembreteMinutos ?? config.carrinhoLembreteMinutos,
        carrinhoLembreteRepetir: data.carrinhoLembreteRepetir ?? config.carrinhoLembreteRepetir,
        carrinhoLembreteIntervaloRepeticao: data.carrinhoLembreteIntervaloRepeticao ?? config.carrinhoLembreteIntervaloRepeticao,
        carrinhoLembreteCanal: data.carrinhoLembreteCanal ?? config.carrinhoLembreteCanal,
        evolutionApiUrl: data.evolutionApiUrl ?? config.evolutionApiUrl,
        evolutionApiInstance: data.evolutionApiInstance ?? config.evolutionApiInstance,
        evolutionApiSsl: data.evolutionApiSsl ?? config.evolutionApiSsl,
        tipoEmpresa: data.tipoEmpresa ?? config.tipoEmpresa,
        separacaoAtiva: data.separacaoAtiva ?? config.separacaoAtiva,
        conferenciaAtiva: data.conferenciaAtiva ?? config.conferenciaAtiva,
        entregaTerceirizada: data.entregaTerceirizada ?? config.entregaTerceirizada,
        usarRotas: data.usarRotas ?? config.usarRotas,
        usarPeso: data.usarPeso ?? config.usarPeso,
        googleMapsApiKey: data.googleMapsApiKey ?? config.googleMapsApiKey,
        etiquetaExpedicaoCampos: data.etiquetaExpedicaoCampos ?? config.etiquetaExpedicaoCampos,
        etiquetaProdutoCampos: data.etiquetaProdutoCampos ?? config.etiquetaProdutoCampos,
        impressoraExpedicao: data.impressoraExpedicao ?? config.impressoraExpedicao,
        impressoraProduto: data.impressoraProduto ?? config.impressoraProduto,
        impressaoFormatoPadrao: data.impressaoFormatoPadrao || config.impressaoFormatoPadrao,
        pagamentoCartaoAtivo: data.pagamentoCartaoAtivo ?? config.pagamentoCartaoAtivo,
        mercadoPagoPublicKey: data.mercadoPagoPublicKey ?? config.mercadoPagoPublicKey,
        mercadoPagoAccessToken: data.mercadoPagoAccessToken ?? config.mercadoPagoAccessToken,
        freteIdaEVoltaAtivo: data.freteIdaEVoltaAtivo ?? config.freteIdaEVoltaAtivo,
        moduloFinanceiroAtivo: data.moduloFinanceiroAtivo ?? config.moduloFinanceiroAtivo,
        moduloWhatsappAtivo: data.moduloWhatsappAtivo ?? config.moduloWhatsappAtivo,
        meiosPagamento: data.meiosPagamento ?? config.meiosPagamento,
      };
      set({ config: atualizada, cartaoDisponivel: data.cartaoDisponivel ?? get().cartaoDisponivel });
      salvarConfigLocal(atualizada);
      get().aplicarTema();
      return { ok: true, erros: [] };
    } catch {
      return {
        ok: false,
        erros: ['Não foi possível falar com o servidor. A configuração não foi salva.'],
      };
    }
  },

  salvarFaixasFrete: async (faixas) => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/faixas-frete`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify(
          // null (não 0) quando o campo ficou em branco: o servidor usa null para
          // cair no dobro do valor da ida. Enviar 0 zeraria a ida e volta.
          faixas.map(f => ({
            ateKm: f.ateKm,
            valor: f.valor,
            valorIdaVolta: f.valorIdaVolta ?? null,
          }))
        ),
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      get().atualizar({ faixasFrete: data });
      return true;
    } catch {
      return false;
    }
  },

  salvarRegioesFrete: async (regioes) => {
    try {
      const resp = await fetch(`${API_URL}/Configuracoes/regioes-frete`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...tenantHeaders(), ...authHeaders() },
        body: JSON.stringify(
          // null (não 0) quando o campo ficou em branco: o servidor usa null para
          // cair no dobro do valor da ida. Enviar 0 zeraria a ida e volta.
          regioes.map(r => ({
            uf: r.uf,
            valor: r.valor,
            valorIdaVolta: r.valorIdaVolta ?? null,
          }))
        ),
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      get().atualizar({ regioesFrete: data });
      return true;
    } catch {
      return false;
    }
  },

  aplicarTema: () => {
    // O painel interno (gestão) usa a identidade da EMPRESA, cadastrada em
    // Configurações > Empresa. A vitrine tem identidade própria, publicada em
    // Personalizar Loja, e aplica as variáveis no próprio container
    // (ver identityCss), sem contaminar o restante do sistema.
    const config = get().config;

    const temaId = config.designEcommerce;
    const design = DESIGNS_ECOMMERCE[temaId] ?? DESIGNS_ECOMMERCE.claro;

    const cor = config.corPrincipal || CONFIG_PADRAO.corPrincipal;
    const corBotao = cor;
    const foreground = luminancia(corBotao) > 0.55 ? '#0a0a0a' : '#fafafa';
    const active = shade(corBotao, luminancia(corBotao) > 0.55 ? -0.14 : 0.16);
    const border = rgba(foreground, 0.14);
    const muted = rgba(foreground, 0.6);

    const secundaria = config.corSecundaria || CONFIG_PADRAO.corSecundaria;
    const secundariaForeground = luminancia(secundaria) > 0.55 ? '#0a0a0a' : '#ffffff';

    const corFonte = config.corFonte || design.text;
    const fonte = FONTES_ECOMMERCE[config.fonte] ?? FONTES_ECOMMERCE.classica;
    const fonteTitulo = fonte;

    let ecomBg = design.bg;
    let ecomCard = design.card;
    let ecomSurface = design.surface;
    let ecomFill = design.fill;
    let ecomText = corFonte;
    let ecomMuted = design.muted;
    let ecomBorder = design.border;
    // O "forte" da vitrine é a cor de ação configurada pela loja, não o tom
    // fixo do design: botões, etiquetas e faixas devem seguir a identidade.
    let ecomStrong = corBotao;
    let ecomStrongEscura = darken(ecomStrong, 0.2);
    let ecomDeep = darken(corBotao, 0.7);
    let ecomTint = mix(corBotao, '#ffffff', 0.55);
    let ecomWarn = secundaria;
    let ecomWarnForeground = secundariaForeground;

    if (temaId === 'wild') {
      // Wild/Naturais mantém o cálculo de cores de sempre, derivado da paleta da loja.
      const w = coresWild(cor, secundaria, config.corFonte);
      ecomBg = w.bg;
      ecomCard = w.card;
      ecomSurface = w.surface;
      ecomFill = w.fill;
      ecomText = w.text;
      ecomMuted = w.muted;
      ecomBorder = w.border;
      ecomStrong = w.strong;
      ecomStrongEscura = w.strongEscura;
      ecomDeep = w.deep;
      ecomTint = w.tint;
      ecomWarn = w.warn;
      ecomWarnForeground = w.warnForeground;
    }

    const root = document.documentElement;
    root.style.setProperty('--color-primary', corBotao);
    root.style.setProperty('--color-primary-foreground', foreground);
    root.style.setProperty('--color-accent', cor);
    root.style.setProperty('--color-accent-foreground', foreground);
    root.style.setProperty('--color-ring', corBotao);
    root.style.setProperty('--color-sidebar', cor);
    root.style.setProperty('--color-sidebar-foreground', foreground);
    root.style.setProperty('--color-sidebar-active', active);
    root.style.setProperty('--color-sidebar-border', border);
    root.style.setProperty('--color-sidebar-muted', muted);
    root.style.setProperty('--color-sidebar-accent', foreground);
    root.style.setProperty('--color-ecom-bg', ecomBg);
    root.style.setProperty('--color-ecom-card', ecomCard);
    root.style.setProperty('--color-ecom-surface', ecomSurface);
    root.style.setProperty('--color-ecom-fill', ecomFill);
    root.style.setProperty('--color-ecom-text', ecomText);
    root.style.setProperty('--color-ecom-muted', ecomMuted);
    root.style.setProperty('--color-ecom-border', ecomBorder);
    root.style.setProperty('--color-ecom-strong', ecomStrong);
    // Texto sobre a cor de ação: o contraste configurado para os botões, ou
    // calculado sobre o tom do Wild, que deriva da paleta da loja.
    root.style.setProperty(
      '--color-ecom-strong-foreground',
      temaId === 'wild' ? (luminancia(ecomStrong) > 0.55 ? '#0a0a0a' : '#ffffff') : foreground,
    );
    root.style.setProperty('--color-ecom-strong-escura', ecomStrongEscura);
    root.style.setProperty('--color-ecom-deep', ecomDeep);
    root.style.setProperty('--color-ecom-tint', ecomTint);
    root.style.setProperty('--color-ecom-warn', ecomWarn);
    root.style.setProperty('--color-ecom-warn-foreground', ecomWarnForeground);
    root.style.setProperty('--color-ecom-secondary', secundaria);
    root.style.setProperty('--color-ecom-secondary-foreground', secundariaForeground);
    root.style.setProperty('--font-heading', fonteTitulo.heading);
    root.style.setProperty('--font-serif', fonteTitulo.heading);
    root.style.setProperty('--font-body', fonte.corpo);
    root.style.setProperty('--font-sans', fonte.corpo);

    // Ajustes finos da vitrine. O container da loja sobrescreve tudo com a
    // identidade publicada (identityCss); aqui ficam só os padrões do design,
    // que também valem para o painel interno.
    root.style.setProperty('--sf-radius', '10px');
    root.style.setProperty('--sf-shadow', '0 2px 14px rgba(0,0,0,0.06)');
    root.style.setProperty('--sf-spacing', '2.5rem');
    root.style.setProperty('--sf-content-width', '1280px');
    root.style.setProperty('--sf-title-size', '1.25rem');
    root.style.setProperty('--sf-body-size', '0.875rem');
    root.style.setProperty('--sf-line-height', '1.5');
    root.style.setProperty('--sf-title-weight', '700');
    root.style.setProperty('--sf-body-weight', '400');
    root.style.setProperty('--sf-product-aspect', '1 / 1');
    root.style.setProperty('--sf-card-style', 'bordered');
    root.style.setProperty('--sf-button-style', 'solid');
  },
}));
