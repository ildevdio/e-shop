import { midiaUrl } from '../utils/imageUrl';

export type LinktreeTemaFundo = 'claro' | 'escuro' | 'gradiente' | 'imagem';
export type LinktreeFormatoBotao = 'cheio' | 'outline' | 'soft';
export type LinktreeFormatoAvatar = 'circular' | 'arredondado' | 'quadrado';
export type LinktreeFonteTitulo = 'padrao' | 'serifada';

/**
 * Blocos da página de links.
 *
 * A página nasceu como um array de `{ titulo, url }` guardado num campo de
 * texto, sem tipo nenhum. Este discriminador é a extensão: um tipo novo é um
 * caso novo nesta união, um caso no renderizador e uma linha no validador do
 * servidor. O formato antigo continua válido sem migração, porque a ausência
 * de `tipo` significa "link" — é o que `parseLinktreeBlocos` faz e o que o
 * `LinktreeBlocos` do servidor exige.
 */
export type LinktreeBlocoLink = {
  tipo: 'link';
  titulo: string;
  url: string;
  icone?: string;
};

/** Lista as outras filiais do grupo. Sem URL: a página pública resolve o destino. */
export type LinktreeBlocoFilial = {
  tipo: 'filial';
  titulo?: string;
};

export type LinktreeBloco = LinktreeBlocoLink | LinktreeBlocoFilial;

export const LINKTREE_TIPOS: LinktreeBloco['tipo'][] = ['link', 'filial'];

export const LINKTREE_MAXIMO_BLOCOS = 30;
export const LINKTREE_MAXIMO_TITULO = 80;
export const LINKTREE_MAXIMO_URL = 300;

/**
 * 12 unidades de código, não bytes: um emoji de família é uma sequência de
 * 7 code points unidos por ZWJ. Mesmo limite do servidor.
 */
export const LINKTREE_MAXIMO_ICONE = 12;

/** Filial como a página pública precisa enxergar. Mesmo formato do endpoint. */
export type LinktreeFilial = {
  nomeEmpresa: string;
  slug: string;
  cidade?: string | null;
  logoUrl?: string | null;
};

/**
 * Lê o texto de blocos gravado.
 *
 * Devolve `null` quando a loja nunca configurou a página e `[]` quando
 * configurou uma lista vazia. São coisas diferentes e a página trata as duas
 * de jeitos diferentes: sem configuração ela mostra o link padrão para a
 * loja, com lista vazia ela diz que a lista está vazia em vez de inventar um
 * link que ninguém pediu.
 *
 * Bloco ilegível é descartado em silêncio, e o motivo está no comentário: este
 * parser roda numa página pública alimentada por um campo de texto que já
 * existia sem validação nenhuma. Recusar o bloco é o comportamento seguro —
 * um link sem endereço viraria `<a href="">`, que recarrega a página em cima
 * de quem clicou. Quem decide o que é válido é o servidor, na gravação.
 */
export function parseLinktreeBlocos(raw?: string | null): LinktreeBloco[] | null {
  if (!raw || !raw.trim()) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!Array.isArray(parsed)) return null;

  const blocos: LinktreeBloco[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    const tipo = typeof p.tipo === 'string' ? p.tipo.trim().toLowerCase() : 'link';

    if (tipo === 'filial') {
      blocos.push({
        tipo: 'filial',
        titulo: typeof p.titulo === 'string' ? p.titulo.trim() : '',
      });
      continue;
    }

    // Tipo desconhecido: descartado. A página pública não deve desenhar um
    // bloco que o servidor não conhece, e hoje nenhum além destes dois existe.
    if (tipo !== 'link') continue;

    const titulo = typeof p.titulo === 'string' ? p.titulo.trim() : '';
    const url = typeof p.url === 'string' ? p.url.trim() : '';
    if (!titulo || !url) continue;

    const icone = typeof p.icone === 'string' ? p.icone.trim() : '';
    blocos.push(icone ? { tipo: 'link', titulo, url, icone } : { tipo: 'link', titulo, url });
  }

  return blocos;
}

/**
 * Texto a gravar. `null` limpa a página, que é o que o comerciante quer
 * quando apaga o último link.
 *
 * A ordem do array é a ordem dos botões: quem organiza a página está
 * organizando isto, e por isso os botões de mover para cima e para baixo
 * existem no editor.
 */
export function serializarLinktreeBlocos(blocos: LinktreeBloco[] | null): string {
  if (blocos === null) return '';
  return JSON.stringify(
    blocos.map((b) => {
      if (b.tipo === 'filial') {
        return b.titulo ? { tipo: 'filial', titulo: b.titulo } : { tipo: 'filial' };
      }
      const base: Record<string, string> = { tipo: 'link', titulo: b.titulo, url: b.url };
      if (b.icone) base.icone = b.icone;
      return base;
    }),
  );
}

/** Um bloco de link está pronto para ser salvo? */
export function blocoIncompleto(bloco: LinktreeBloco): boolean {
  if (bloco.tipo === 'filial') return false;
  return !bloco.titulo.trim() || !bloco.url.trim();
}

/**
 * O que a página pública desenha, e se teve que inventar alguma coisa.
 *
 * Três estados que o texto bruto não distingue sozinho:
 *
 * - nunca configurado (`null`): a loja não mexeu na página. Aqui entra o link
 *   padrão para a loja, que é o comportamento antigo e evita que uma loja sem
 *   configuração tenha uma página com nada nela;
 * - configurado vazio (`[]`): o comerciante olhou a página, decidiu que não
 *   quer links. Não entra o padrão, porque isso é inventar um link que ninguém
 *   pediu;
 * - configurado com conteúdo: sai o que foi configurado, sem conversa.
 *
 * O link padrão só existe com slug em mãos. Sem ele não há endereço para
 * montar, e a página fica vazia em vez de levar o cliente para o lugar errado.
 */
export function resolverBlocosPagina(
  blocos: LinktreeBloco[] | null,
  slug?: string,
): { blocos: LinktreeBloco[]; padraoAplicado: boolean } {
  if (blocos === null) {
    if (!slug || !slug.trim()) return { blocos: [], padraoAplicado: false };
    return {
      blocos: [{ tipo: 'link', titulo: 'Acessar Loja Virtual', url: `/${slug.trim()}/commerce` }],
      padraoAplicado: true,
    };
  }

  return { blocos, padraoAplicado: false };
}


export interface LinktreeAparencia {
  temaFundo: LinktreeTemaFundo;
  corFundo1: string;
  corFundo2: string;
  imagemFundoUrl: string;
  escurecerImagem: number;
  formatoBotao: LinktreeFormatoBotao;
  raioBotao: number;
  sombraBotao: boolean;
  formatoAvatar: LinktreeFormatoAvatar;
  mostrarSlogan: boolean;
  fonteTitulo: LinktreeFonteTitulo;
}

export const LINKTREE_APARENCIA_PADRAO: LinktreeAparencia = {
  temaFundo: 'claro',
  corFundo1: '#f9fafb',
  corFundo2: '#10b981',
  imagemFundoUrl: '',
  escurecerImagem: 40,
  formatoBotao: 'cheio',
  raioBotao: 12,
  sombraBotao: true,
  formatoAvatar: 'circular',
  mostrarSlogan: true,
  fonteTitulo: 'padrao',
};

const TEMAS_VALIDOS: LinktreeTemaFundo[] = ['claro', 'escuro', 'gradiente', 'imagem'];
const BOTOES_VALIDOS: LinktreeFormatoBotao[] = ['cheio', 'outline', 'soft'];
const AVATARS_VALIDOS: LinktreeFormatoAvatar[] = ['circular', 'arredondado', 'quadrado'];
const FONTES_VALIDAS: LinktreeFonteTitulo[] = ['padrao', 'serifada'];

export function parseLinktreeAparencia(raw?: string | null): LinktreeAparencia {
  if (!raw) return { ...LINKTREE_APARENCIA_PADRAO };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...LINKTREE_APARENCIA_PADRAO };
    const p = parsed as Record<string, unknown>;
    return {
      temaFundo: TEMAS_VALIDOS.includes(p.temaFundo as LinktreeTemaFundo) ? (p.temaFundo as LinktreeTemaFundo) : LINKTREE_APARENCIA_PADRAO.temaFundo,
      corFundo1: typeof p.corFundo1 === 'string' && p.corFundo1 ? p.corFundo1 : LINKTREE_APARENCIA_PADRAO.corFundo1,
      corFundo2: typeof p.corFundo2 === 'string' && p.corFundo2 ? p.corFundo2 : LINKTREE_APARENCIA_PADRAO.corFundo2,
      imagemFundoUrl: typeof p.imagemFundoUrl === 'string' ? p.imagemFundoUrl : '',
      escurecerImagem: typeof p.escurecerImagem === 'number' ? Math.min(100, Math.max(0, p.escurecerImagem)) : LINKTREE_APARENCIA_PADRAO.escurecerImagem,
      formatoBotao: BOTOES_VALIDOS.includes(p.formatoBotao as LinktreeFormatoBotao) ? (p.formatoBotao as LinktreeFormatoBotao) : LINKTREE_APARENCIA_PADRAO.formatoBotao,
      raioBotao: typeof p.raioBotao === 'number' ? Math.min(40, Math.max(0, p.raioBotao)) : LINKTREE_APARENCIA_PADRAO.raioBotao,
      sombraBotao: typeof p.sombraBotao === 'boolean' ? p.sombraBotao : LINKTREE_APARENCIA_PADRAO.sombraBotao,
      formatoAvatar: AVATARS_VALIDOS.includes(p.formatoAvatar as LinktreeFormatoAvatar) ? (p.formatoAvatar as LinktreeFormatoAvatar) : LINKTREE_APARENCIA_PADRAO.formatoAvatar,
      mostrarSlogan: typeof p.mostrarSlogan === 'boolean' ? p.mostrarSlogan : LINKTREE_APARENCIA_PADRAO.mostrarSlogan,
      fonteTitulo: FONTES_VALIDAS.includes(p.fonteTitulo as LinktreeFonteTitulo) ? (p.fonteTitulo as LinktreeFonteTitulo) : LINKTREE_APARENCIA_PADRAO.fonteTitulo,
    };
  } catch {
    return { ...LINKTREE_APARENCIA_PADRAO };
  }
}

// ---------------------------------------------------------------------------
// Decisões de aparência da página.
//
// Estas funções existem fora do componente por dois motivos, e os dois
// importam. Primeiro, a página pública e a prévia do editor precisam desenhar
// a mesma coisa: se a prévia reimplementasse o estilo, ela seria uma segunda
// versão que pode divergir da primeira, e uma prévia que mente é pior do que
// nenhuma prévia. Segundo, são decisões de lógica, não de markup — testá-las
// não precisa de navegador, e a suíte deste projeto roda em `node`.
//
// O fundo escuro é uma cor fixa, e não a cor principal da loja: isso vem da
// aparência original e é proposital. Marcar a caixa "escuro" não é um pedido
// de gradiente na cor da loja, é um pedido de fundo escuro.
// ---------------------------------------------------------------------------

export const LINKTREE_FUNDO_ESCURO = '#111827';

export function linktreeTemaEscuro(tema: LinktreeTemaFundo): boolean {
  return tema !== 'claro';
}

export function estiloFundoLinktree(aparencia: LinktreeAparencia): Record<string, string> {
  switch (aparencia.temaFundo) {
    case 'escuro':
      return { backgroundColor: LINKTREE_FUNDO_ESCURO };
    case 'gradiente':
      return {
        background: `linear-gradient(165deg, ${aparencia.corFundo1} 0%, ${aparencia.corFundo2} 100%)`,
      };
    case 'imagem': {
      const escurecer = aparencia.escurecerImagem / 100;
      const imagem = midiaUrl(aparencia.imagemFundoUrl) || aparencia.imagemFundoUrl;
      return {
        backgroundImage: `linear-gradient(rgba(0,0,0,${escurecer}), rgba(0,0,0,${escurecer})), url(${imagem})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      };
    }
    default:
      return { backgroundColor: aparencia.corFundo1 };
  }
}

export function classeRaioAvatar(formato: LinktreeFormatoAvatar): string {
  if (formato === 'circular') return 'rounded-full';
  if (formato === 'arredondado') return 'rounded-3xl';
  return 'rounded-none';
}

export function classeFonteTitulo(formato: LinktreeFonteTitulo): string {
  return formato === 'serifada' ? 'font-serif' : '';
}

/** A caixa do botão: raio, e sombra só no formato cheio. */
export function estiloCaixaBotaoLinktree(aparencia: LinktreeAparencia, corPrincipal: string): Record<string, string> {
  const estilo: Record<string, string> = { borderRadius: `${aparencia.raioBotao}px` };
  if (aparencia.sombraBotao && aparencia.formatoBotao === 'cheio') {
    estilo.boxShadow = `0 8px 20px -6px ${corPrincipal}66`;
  }
  return estilo;
}

/**
 * A cor do botão. O texto branco no formato `outline` e `soft` vem do fundo
 * escuro da página, não da cor da loja: com fundo claro e cor principal
 * escura, o texto tem que ser a cor da loja, e com fundo escuro tem que ser
 * branco para o contorno sumir no fundo.
 */
export function estiloTextoBotaoLinktree(
  formato: LinktreeFormatoBotao,
  corPrincipal: string,
  escuro: boolean,
): Record<string, string> {
  switch (formato) {
    case 'outline':
      return { border: `2px solid ${corPrincipal}`, color: escuro ? '#ffffff' : corPrincipal, backgroundColor: 'transparent' };
    case 'soft':
      return { backgroundColor: `${corPrincipal}26`, color: escuro ? '#ffffff' : corPrincipal };
    default:
      return { backgroundColor: corPrincipal, color: '#ffffff' };
  }
}

/** Classe comum a todo botão da página. */
export const LINKTREE_CLASSE_BOTAO =
  'w-full text-center py-4 px-6 font-bold transition-transform hover:scale-105 active:scale-95 flex items-center justify-center gap-2';
