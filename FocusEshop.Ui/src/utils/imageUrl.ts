import { getSlug } from '../services/tenantSetup';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:5050';

function withSlug(url: string): string {
  const slug = getSlug();
  if (!slug) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}slug=${encodeURIComponent(slug)}`;
}

export function imageUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('/uploads/')) return withSlug(API_URL + '/api/Upload/' + url.slice(9));
  if (url.startsWith('/')) return withSlug(API_URL + url);
  return url;
}

export function midiaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) {
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
        return withSlug(API_URL + u.pathname + u.search);
      }
      return url;
    } catch {
      return url;
    }
  }
  if (url.startsWith('/api/Upload/')) return withSlug(API_URL + url);
  if (url.startsWith('/uploads/')) return withSlug(API_URL + '/api/Upload/' + url.slice(9));
  return url;
}

export function produtoImagemUrl(p: { id?: number; imagemUrl?: string | null; imagemContentType?: string | null }): string | undefined {
  if (p.imagemContentType && p.id) return withSlug(API_URL + '/api/Produtos/' + p.id + '/imagem');
  if (p.imagemUrl) return imageUrl(p.imagemUrl);
  return undefined;
}

export function marcaImagemUrl(m: { id?: number; imagemUrl?: string | null; imagemContentType?: string | null }): string | undefined {
  if (m.imagemContentType && m.id) return withSlug(API_URL + '/api/Marcas/' + m.id + '/imagem');
  if (m.imagemUrl) return imageUrl(m.imagemUrl);
  return undefined;
}

export function departamentoImagemUrl(d: { id?: number; fotoUrl?: string | null; fotoContentType?: string | null }): string | undefined {
  if (d.fotoContentType && d.id) return withSlug(API_URL + '/api/Departamentos/' + d.id + '/imagem');
  if (d.fotoUrl) return imageUrl(d.fotoUrl);
  return undefined;
}

export function bannerImagemUrl(b: { id?: number; imagemUrl?: string | null }): string | undefined {
  if (b.imagemUrl) return midiaUrl(b.imagemUrl);
  if (b.id) return withSlug(API_URL + '/api/Banners/' + b.id + '/imagem');
  return undefined;
}
