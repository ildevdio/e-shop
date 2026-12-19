import type { StorefrontConfig, StorefrontSectionType } from './types';

/**
 * Ordem em que a vitrine sempre desenhou a página inicial antes do editor
 * existir. Serve de referência para lojas que nunca publicaram um layout.
 */
export const ORDEM_LEGADA_HOME: StorefrontSectionType[] = [
  'hero',
  'ticker',
  'categories',
  'featured_products',
  'promo_banner',
  'product_grid',
  'benefits',
  'footer',
];

/** Seções que ficam na área central (largura limitada) da vitrine. */
export const SECOES_CONTEUDO: StorefrontSectionType[] = [
  'promo_banner',
  'featured_products',
  'product_grid',
];

/**
 * Ordem efetiva das seções da home publicada.
 *
 * `null` significa "loja nunca personalizada": a vitrine mantém o layout
 * legado, sem ordem nem seções impostas pelo editor.
 */
export function secoesHomeAtivas(config: StorefrontConfig | null): StorefrontSectionType[] | null {
  if (!config) return null;
  const tipos = config.pages.home.sections
    .filter((s) => s.enabled)
    .map((s) => s.type);
  // O catálogo é a razão da loja existir: some da configuração, mas não da vitrine.
  if (!tipos.includes('product_grid')) tipos.push('product_grid');
  return tipos;
}

/** Posição da seção na ordem publicada; `padrao` quando ela não está na página. */
export function ordemDaSecao(
  tipos: StorefrontSectionType[] | null,
  tipo: StorefrontSectionType,
  padrao = 0,
): number {
  if (!tipos) return padrao;
  const indice = tipos.indexOf(tipo);
  return indice >= 0 ? indice : padrao;
}

/**
 * Valor de um ajuste da seção publicada, com fallback para textos que já
 * existiam na loja antes do editor. Vazio conta como ausente: o lojista que
 * apaga o título de um banner espera ver o título antigo, não um espaço em branco.
 */
export function valorDaSecao<T>(
  config: StorefrontConfig | null,
  tipo: StorefrontSectionType,
  chave: string,
  padrao: T,
): T {
  const secao = config?.pages.home.sections.find((s) => s.enabled && s.type === tipo);
  const valor = secao?.settings?.[chave];
  if (valor === undefined || valor === null || valor === '') return padrao;
  return valor as T;
}
