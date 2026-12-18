import { describe, it, expect } from 'vitest';
import { imageUrl, midiaUrl, produtoImagemUrl, logoFocusPorFundo } from './imageUrl';

const API = import.meta.env.VITE_API_URL ?? 'http://localhost:5050';

describe('imageUrl', () => {
  it('devolve undefined para entradas vazias', () => {
    expect(imageUrl(null)).toBeUndefined();
    expect(imageUrl(undefined)).toBeUndefined();
    expect(imageUrl('')).toBeUndefined();
  });

  it('mapeia /uploads/ para a rota de midia da API', () => {
    expect(imageUrl('/uploads/logo.png')).toBe(API + '/api/Upload/logo.png');
  });

  it('prefixa caminhos absolutos com a API', () => {
    expect(imageUrl('/qualquer/outro')).toBe(API + '/qualquer/outro');
  });

  it('preserva URL absoluta externa', () => {
    expect(imageUrl('https://cdn.exemplo.com/a.jpg')).toBe('https://cdn.exemplo.com/a.jpg');
  });
});

describe('midiaUrl', () => {
  it('reescreve host local para a API, preservando caminho e query', () => {
    expect(midiaUrl('http://localhost:5050/uploads/x.png?v=2')).toBe(API + '/uploads/x.png?v=2');
    expect(midiaUrl('http://127.0.0.1:5050/uploads/x.png')).toBe(API + '/uploads/x.png');
  });

  it('nao mexe em host externo', () => {
    expect(midiaUrl('https://cdn.exemplo.com/a.jpg')).toBe('https://cdn.exemplo.com/a.jpg');
  });

  it('preserva https em host local', () => {
    expect(midiaUrl('https://localhost:5050/uploads/a.png')).toBe(API + '/uploads/a.png');
  });

  it('normaliza caminhos /api/Upload/ e /uploads/', () => {
    expect(midiaUrl('/api/Upload/a.png')).toBe(API + '/api/Upload/a.png');
    expect(midiaUrl('/uploads/a.png')).toBe(API + '/api/Upload/a.png');
  });

  it('devolve undefined para vazio', () => {
    expect(midiaUrl(null)).toBeUndefined();
    expect(midiaUrl('')).toBeUndefined();
  });
});

describe('produtoImagemUrl', () => {
  it('prefere o endpoint de imagem quando ha conteudo e id', () => {
    expect(produtoImagemUrl({ id: 7, imagemUrl: '/uploads/p.jpg', imagemContentType: 'image/jpeg' }))
      .toBe(API + '/api/Produtos/7/imagem');
  });

  it('ignora o endpoint quando falta o content type', () => {
    expect(produtoImagemUrl({ id: 7, imagemUrl: '/uploads/p.jpg', imagemContentType: null }))
      .toBe(API + '/api/Upload/p.jpg');
  });

  it('ignora o endpoint quando falta o id', () => {
    expect(produtoImagemUrl({ imagemUrl: '/uploads/p.jpg', imagemContentType: 'image/jpeg' }))
      .toBe(API + '/api/Upload/p.jpg');
  });

  it('devolve undefined quando o produto nao tem imagem', () => {
    expect(produtoImagemUrl({ id: 7 })).toBeUndefined();
    expect(produtoImagemUrl({})).toBeUndefined();
  });
});

describe('logoFocusPorFundo', () => {
  it('devolve undefined para vazio ou nulo', () => {
    expect(logoFocusPorFundo(null, 'claro')).toBeUndefined();
    expect(logoFocusPorFundo('', 'escuro')).toBeUndefined();
  });

  it('troca lupa e wordmark brancos pela versao roxa em fundo claro', () => {
    expect(logoFocusPorFundo('/focus-eshop-logo.png', 'claro')).toBe('/focus-logo-roxo.png');
    expect(logoFocusPorFundo('/focuswordmark.png', 'claro')).toBe('/focuswordmark-roxo.png');
    expect(logoFocusPorFundo('/focus-logo-branco.svg', 'claro')).toBe('/focus-logo-roxo.svg');
    expect(logoFocusPorFundo('/focus-wordmark-branco.svg', 'claro')).toBe('/focus-wordmark-roxo.svg');
  });

  it('troca lupa e wordmark roxos pela versao branca em fundo escuro', () => {
    expect(logoFocusPorFundo('/focus-logo-roxo.png', 'escuro')).toBe('/focus-eshop-logo.png');
    expect(logoFocusPorFundo('/focuswordmark-roxo.png', 'escuro')).toBe('/focuswordmark.png');
    expect(logoFocusPorFundo('/focus-logo-roxo.svg', 'escuro')).toBe('/focus-logo-branco.svg');
    expect(logoFocusPorFundo('/focus-wordmark-roxo.svg', 'escuro')).toBe('/focus-wordmark-branco.svg');
  });

  it('preserva logos personalizadas de clientes sem alteracao', () => {
    expect(logoFocusPorFundo('/uploads/cliente-logo.png', 'claro')).toBe(API + '/api/Upload/cliente-logo.png');
    expect(logoFocusPorFundo('https://cdn.exemplo.com/logo.png', 'escuro')).toBe('https://cdn.exemplo.com/logo.png');
  });
});
