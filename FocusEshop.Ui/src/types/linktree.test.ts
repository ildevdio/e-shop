import { describe, it, expect } from 'vitest';
import { parseLinktreeAparencia, LINKTREE_APARENCIA_PADRAO } from './linktree';

describe('parseLinktreeAparencia', () => {
  it('devolve o padrao para entrada vazia', () => {
    expect(parseLinktreeAparencia(null)).toEqual(LINKTREE_APARENCIA_PADRAO);
    expect(parseLinktreeAparencia(undefined)).toEqual(LINKTREE_APARENCIA_PADRAO);
    expect(parseLinktreeAparencia('')).toEqual(LINKTREE_APARENCIA_PADRAO);
  });

  it('devolve o padrao para JSON invalido, sem lancar excecao', () => {
    expect(parseLinktreeAparencia('{ isso nao e json')).toEqual(LINKTREE_APARENCIA_PADRAO);
  });

  it('devolve o padrao para JSON que nao e objeto', () => {
    expect(parseLinktreeAparencia('123')).toEqual(LINKTREE_APARENCIA_PADRAO);
    expect(parseLinktreeAparencia('null')).toEqual(LINKTREE_APARENCIA_PADRAO);
    expect(parseLinktreeAparencia('"texto"')).toEqual(LINKTREE_APARENCIA_PADRAO);
  });

  it('aceita uma aparencia totalmente valida', () => {
    const raw = JSON.stringify({
      temaFundo: 'gradiente',
      corFundo1: '#111111',
      corFundo2: '#10b981',
      imagemFundoUrl: '/uploads/fundo.jpg',
      escurecerImagem: 60,
      formatoBotao: 'outline',
      raioBotao: 8,
      sombraBotao: false,
      formatoAvatar: 'quadrado',
      mostrarSlogan: false,
      fonteTitulo: 'serifada',
    });

    expect(parseLinktreeAparencia(raw)).toEqual({
      temaFundo: 'gradiente',
      corFundo1: '#111111',
      corFundo2: '#10b981',
      imagemFundoUrl: '/uploads/fundo.jpg',
      escurecerImagem: 60,
      formatoBotao: 'outline',
      raioBotao: 8,
      sombraBotao: false,
      formatoAvatar: 'quadrado',
      mostrarSlogan: false,
      fonteTitulo: 'serifada',
    });
  });

  it('descarta enums invalidos e mantem o padrao', () => {
    const raw = JSON.stringify({
      temaFundo: 'neon',
      formatoBotao: '3d',
      formatoAvatar: 'circulo-perfeito',
      fonteTitulo: 'comica',
    });

    const r = parseLinktreeAparencia(raw);

    expect(r.temaFundo).toBe(LINKTREE_APARENCIA_PADRAO.temaFundo);
    expect(r.formatoBotao).toBe(LINKTREE_APARENCIA_PADRAO.formatoBotao);
    expect(r.formatoAvatar).toBe(LINKTREE_APARENCIA_PADRAO.formatoAvatar);
    expect(r.fonteTitulo).toBe(LINKTREE_APARENCIA_PADRAO.fonteTitulo);
  });

  it('ignora campos com tipo errado', () => {
    const raw = JSON.stringify({
      corFundo1: 123,
      corFundo2: null,
      sombraBotao: 'sim',
      mostrarSlogan: 1,
      escurecerImagem: '60',
      raioBotao: '8',
    });

    const r = parseLinktreeAparencia(raw);

    expect(r.corFundo1).toBe(LINKTREE_APARENCIA_PADRAO.corFundo1);
    expect(r.corFundo2).toBe(LINKTREE_APARENCIA_PADRAO.corFundo2);
    expect(r.sombraBotao).toBe(LINKTREE_APARENCIA_PADRAO.sombraBotao);
    expect(r.mostrarSlogan).toBe(LINKTREE_APARENCIA_PADRAO.mostrarSlogan);
    expect(r.escurecerImagem).toBe(LINKTREE_APARENCIA_PADRAO.escurecerImagem);
    expect(r.raioBotao).toBe(LINKTREE_APARENCIA_PADRAO.raioBotao);
  });

  it('limita escurecerImagem ao intervalo 0-100', () => {
    expect(parseLinktreeAparencia(JSON.stringify({ escurecerImagem: 150 })).escurecerImagem).toBe(100);
    expect(parseLinktreeAparencia(JSON.stringify({ escurecerImagem: -20 })).escurecerImagem).toBe(0);
    expect(parseLinktreeAparencia(JSON.stringify({ escurecerImagem: 55 })).escurecerImagem).toBe(55);
  });

  it('limita raioBotao ao intervalo 0-40', () => {
    expect(parseLinktreeAparencia(JSON.stringify({ raioBotao: 999 })).raioBotao).toBe(40);
    expect(parseLinktreeAparencia(JSON.stringify({ raioBotao: -5 })).raioBotao).toBe(0);
  });

  it('trata string vazia de cor como ausente', () => {
    const r = parseLinktreeAparencia(JSON.stringify({ corFundo1: '', corFundo2: '' }));

    expect(r.corFundo1).toBe(LINKTREE_APARENCIA_PADRAO.corFundo1);
    expect(r.corFundo2).toBe(LINKTREE_APARENCIA_PADRAO.corFundo2);
  });

  it('nao compartilha referencia com o padrao', () => {
    const a = parseLinktreeAparencia(null);
    const b = parseLinktreeAparencia(null);

    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
});
