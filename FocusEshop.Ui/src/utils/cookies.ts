/**
 * Utilitário de cookies para consentimento LGPD.
 *
 * - `SameSite=Lax` permite navegação normal (links externos, redirect de pagamento)
 *   e ainda bloqueia CSRF em formulários POST cross-site.
 * - `Secure` só em produção (Vercel/HTTPS); em localhost roda sem.
 * - `path=/` cobre toda a loja, inclusive `/commerce` e `/links`.
 * - Expiração de 1 ano (365 dias) — padrão do mercado; o titular pode revogar
 *   a qualquer momento limpando o cookie ou pelo painel.
 *
 * Não usamos `httpOnly` porque o frontend precisa ler/escrever o consentimento
 * para mostrar/ocultar o banner sem round-trip ao servidor.
 */

type CookieOptions = {
  maxAge?: number;       // segundos
  sameSite?: 'Lax' | 'Strict' | 'None';
  secure?: boolean;
  path?: string;
};

const isSecure = () => window.location.protocol === 'https:';

function buildCookieString(name: string, value: string, opts: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (opts.maxAge != null) parts.push(`Max-Age=${opts.maxAge}`);
  parts.push(`Path=${opts.path ?? '/'}`);
  parts.push(`SameSite=${opts.sameSite ?? 'Lax'}`);
  if (opts.secure ?? isSecure()) parts.push('Secure');
  return parts.join('; ');
}

export function setCookie(name: string, value: string, maxAgeSeconds = 365 * 24 * 60 * 60): void {
  document.cookie = buildCookieString(name, value, { maxAge: maxAgeSeconds });
}

export function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(^|; )${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : null;
}

export function deleteCookie(name: string): void {
  document.cookie = buildCookieString(name, '', { maxAge: 0 });
}

/**
 * Consentimento de cookies armazenado no navegador.
 *
 * Estrutura mínima: o que o titular aceitou, quando e qual versão da política.
 * O backend tem a tabela `Consentimentos` com prova completa (IP, UA, versão
 * da política, finalidade, base legal). Aqui guardamos só o suficiente para
 * não mostrar o banner de novo.
 */
export interface CookieConsent {
  necessario: true;           // sempre true — cookies estritamente necessários
  analitico: boolean;         // Google Analytics, Meta Pixel, etc.
  marketing: boolean;         // remarketing, personalização de anúncios
  versaoPolitica: string;     // versão do aviso de privacidade aceita
  aceitoEm: string;           // ISO 8601
}

const CONSENT_COOKIE_NAME = 'lgpd_consent';

export function getCookieConsent(): CookieConsent | null {
  const raw = getCookie(CONSENT_COOKIE_NAME);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as CookieConsent;
  } catch {
    return null;
  }
}

export function setCookieConsent(consent: CookieConsent): void {
  setCookie(CONSENT_COOKIE_NAME, JSON.stringify(consent));
}

export function hasValidConsent(currentVersaoPolitica: string): boolean {
  const stored = getCookieConsent();
  if (!stored) return false;
  // Se a política mudou, o consentimento anterior não cobre o novo texto.
  return stored.versaoPolitica === currentVersaoPolitica;
}

export function revokeCookieConsent(): void {
  deleteCookie(CONSENT_COOKIE_NAME);
}