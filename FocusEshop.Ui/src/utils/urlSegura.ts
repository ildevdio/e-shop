/**
 * Normaliza uma URL vinda de configuração para uso em href/window.open.
 *
 * Só permite http(s) e caminhos relativos: esquemas executáveis
 * (javascript:, data:, vbscript:) viram null, e o chamador deve renderizar
 * sem link. A URL pode ter sido gravada por engano (ou por má intenção) em
 * banners, links da bio ou redirecionamentos - validar na saída protege
 * todo consumidor, inclusive dados antigos já no banco.
 */
export function urlSegura(url: string | null | undefined): string | null {
  if (!url) return null;
  const limpa = url.trim();
  if (!limpa) return null;

  // Relativo à raiz ou âncora: seguro por definição.
  if (limpa.startsWith('/') || limpa.startsWith('#')) return limpa;

  try {
    const parsed = new URL(limpa, window.location.origin);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return limpa;
  } catch {
    // texto que não é URL - cai no null
  }
  return null;
}
