import { describe, it, expect } from 'vitest';
import {
  parseLinktreeAparencia,
  parseLinktreeBlocos,
  serializarLinktreeBlocos,
  resolverBlocosPagina,
  blocoIncompleto,
  estiloFundoLinktree,
  estiloCaixaBotaoLinktree,
  estiloTextoBotaoLinktree,
  classeRaioAvatar,
  classeFonteTitulo,
  linktreeTemaEscuro,
  LINKTREE_APARENCIA_PADRAO,
  LINKTREE_FUNDO_ESCURO,
  type LinktreeBloco,
} from './linktree';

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

// Os testes de blocos e de aparência vivem aqui, no mesmo arquivo, por um
// motivo que vale registrar: o que garante que a prévia do editor mostre a
// mesma coisa que a página pública é não haver duas implementações. Uma
// função de estilo testada aqui é a mesma função que as duas telas chamam.

describe('parseLinktreeBlocos', () => {
  it('devolve null quando a pagina nunca foi configurada', () => {
    expect(parseLinktreeBlocos(null)).toBeNull();
    expect(parseLinktreeBlocos(undefined)).toBeNull();
    expect(parseLinktreeBlocos('')).toBeNull();
    expect(parseLinktreeBlocos('   ')).toBeNull();
  });

  it('distingue lista vazia de pagina nunca configurada', () => {
    // Sao coisas diferentes e a pagina trata as duas de jeitos diferentes.
    // Confundir as duas faria uma loja que apagou todos os links voltar a
    // mostrar um link que ninguem pediu.
    expect(parseLinktreeBlocos('[]')).toEqual([]);
  });

  it('le o formato antigo, sem tipo, como link', () => {
    const raw = JSON.stringify([{ titulo: 'Loja', url: 'https://exemplo.com' }]);

    expect(parseLinktreeBlocos(raw)).toEqual([
      { tipo: 'link', titulo: 'Loja', url: 'https://exemplo.com' },
    ]);
  });

  it('preserva a ordem dos blocos', () => {
    const raw = JSON.stringify([
      { titulo: 'Primeiro', url: 'https://a.com' },
      { tipo: 'filial' },
      { titulo: 'Terceiro', url: 'https://c.com' },
    ]);

    expect(parseLinktreeBlocos(raw)?.map((b) => b.tipo)).toEqual(['link', 'filial', 'link']);
  });

  it('preserva o icone quando ele existe e o omite quando nao existe', () => {
    const com = parseLinktreeBlocos(JSON.stringify([{ titulo: 'A', url: 'https://a.com', icone: '🛒' }]));
    const sem = parseLinktreeBlocos(JSON.stringify([{ titulo: 'A', url: 'https://a.com' }]));

    expect(com?.[0]).toHaveProperty('icone', '🛒');
    expect(sem?.[0]).not.toHaveProperty('icone');
  });

  it('descarta link sem titulo ou sem endereco', () => {
    // Descartar e o comportamento seguro: um link sem endereco viraria
    // <a href=""> e recarregaria a pagina em cima de quem clicou.
    const raw = JSON.stringify([
      { url: 'https://sem-titulo.com' },
      { titulo: 'Sem endereco' },
      { titulo: 'Bom', url: 'https://a.com' },
    ]);

    const blocos = parseLinktreeBlocos(raw);

    expect(blocos).toHaveLength(1);
    expect(blocos?.[0].tipo === 'link' && blocos[0].titulo).toBe('Bom');
  });

  it('descarta tipo desconhecido em vez de desenhar algo que o servidor nao conhece', () => {
    const raw = JSON.stringify([
      { tipo: 'video', titulo: 'X' },
      { tipo: 'link', titulo: 'Y', url: 'https://y.com' },
    ]);

    expect(parseLinktreeBlocos(raw)).toHaveLength(1);
  });

  it('apada espacos em volta dos textos', () => {
    const raw = JSON.stringify([{ titulo: '  Loja  ', url: '  https://a.com  ' }]);

    expect(parseLinktreeBlocos(raw)?.[0]).toEqual({ tipo: 'link', titulo: 'Loja', url: 'https://a.com' });
  });

  it('devolve null para texto que nao e lista, ou lista invalida', () => {
    expect(parseLinktreeBlocos('{ isso nao e json')).toBeNull();
    expect(parseLinktreeBlocos('{"titulo":"Loja"}')).toBeNull();
    expect(parseLinktreeBlocos('"texto"')).toBeNull();
  });

  it('ignora item que nao e objeto', () => {
    const raw = JSON.stringify(['só um texto', null, { titulo: 'Bom', url: 'https://a.com' }]);

    expect(parseLinktreeBlocos(raw)).toHaveLength(1);
  });

  it('aceita o tipo em caixa alta, porque o servidor tambem aceita', () => {
    const raw = JSON.stringify([{ tipo: ' FILIAL ' }]);

    expect(parseLinktreeBlocos(raw)).toEqual([{ tipo: 'filial', titulo: '' }]);
  });
});

describe('serializarLinktreeBlocos', () => {
  it('grava texto vazio para pagina apagada, que e o que limpa o campo', () => {
    expect(serializarLinktreeBlocos(null)).toBe('');
  });

  it('preserva a ordem, que e a ordem dos botoes na pagina', () => {
    const blocos: LinktreeBloco[] = [
      { tipo: 'link', titulo: 'A', url: 'https://a.com' },
      { tipo: 'link', titulo: 'B', url: 'https://b.com' },
    ];

    expect(parseLinktreeBlocos(serializarLinktreeBlocos(blocos))).toEqual(blocos);
  });

  it('grava o tipo mesmo quando o editor monta o objeto sem ele', () => {
    // O editor trabalha com a uniao discriminate e o tipo vem do objeto. O
    // que vai para o texto tem que carregar o tipo, senao a proxima leitura
    // cai no padrao "link" e um bloco de filiais vira link sem endereco.
    const serializado = serializarLinktreeBlocos([{ tipo: 'filial' }]);

    expect(JSON.parse(serializado)).toEqual([{ tipo: 'filial' }]);
  });

  it('mantem o titulo do bloco de filiais quando ele existe', () => {
    const serializado = serializarLinktreeBlocos([{ tipo: 'filial', titulo: 'Nossas lojas' }]);

    expect(JSON.parse(serializado)).toEqual([{ tipo: 'filial', titulo: 'Nossas lojas' }]);
  });

  it('sobrescreve o que a leitura devolve sem perda', () => {
    const original: LinktreeBloco[] = [
      { tipo: 'link', titulo: 'Loja', url: 'https://a.com', icone: '🛒' },
      { tipo: 'filial', titulo: '' },
    ];

    const relido = parseLinktreeBlocos(serializarLinktreeBlocos(original));

    expect(relido).toEqual(original);
  });
});

describe('blocoIncompleto', () => {
  it('aponta link sem titulo ou sem endereco', () => {
    expect(blocoIncompleto({ tipo: 'link', titulo: '', url: 'https://a.com' })).toBe(true);
    expect(blocoIncompleto({ tipo: 'link', titulo: 'Loja', url: '' })).toBe(true);
    expect(blocoIncompleto({ tipo: 'link', titulo: '   ', url: 'https://a.com' })).toBe(true);
    expect(blocoIncompleto({ tipo: 'link', titulo: 'Loja', url: 'https://a.com' })).toBe(false);
  });

  it('considera o bloco de filiais sempre pronto', () => {
    // Ele nao tem titulo nem endereco para o usuario preencher: a lista vem
    // do servidor, sozinha.
    expect(blocoIncompleto({ tipo: 'filial' })).toBe(false);
  });
});

describe('resolverBlocosPagina', () => {
  it('coloca o link automatico quando a pagina nunca foi configurada', () => {
    const r = resolverBlocosPagina(null, 'minha-loja');

    expect(r.padraoAplicado).toBe(true);
    expect(r.blocos).toEqual([
      { tipo: 'link', titulo: 'Acessar Loja Virtual', url: '/minha-loja/commerce' },
    ]);
  });

  it('nao inventa link quando a loja configurou uma lista vazia', () => {
    // O comerciante olhou a pagina e decidiu que nao quer links. Repor o link
    // automatico aqui seria mostrar algo que ele nao pediu.
    const r = resolverBlocosPagina([], 'minha-loja');

    expect(r.padraoAplicado).toBe(false);
    expect(r.blocos).toEqual([]);
  });

  it('nao inventa link sem slug para montar o endereco', () => {
    expect(resolverBlocosPagina(null, undefined).blocos).toEqual([]);
    expect(resolverBlocosPagina(null, '').blocos).toEqual([]);
  });

  it('devolve o que foi configurado, sem mexer', () => {
    const configurado: LinktreeBloco[] = [
      { tipo: 'link', titulo: 'Loja', url: 'https://a.com' },
      { tipo: 'filial' },
    ];

    const r = resolverBlocosPagina(configurado, 'minha-loja');

    expect(r.padraoAplicado).toBe(false);
    expect(r.blocos).toEqual(configurado);
  });
});

describe('aparencia da pagina', () => {
  const com = (mudan: Partial<typeof LINKTREE_APARENCIA_PADRAO>) => ({
    ...LINKTREE_APARENCIA_PADRAO,
    ...mudan,
  });

  it('fundo escuro nao depende da cor principal da loja', () => {
    // Marcar a caixa "escuro" nao e pedir gradiente na cor da loja. Uma regra
    // que fizesse isso mudaria a pagina inteira so por trocar a cor da marca.
    expect(estiloFundoLinktree(com({ temaFundo: 'escuro' }))).toEqual({
      backgroundColor: LINKTREE_FUNDO_ESCURO,
    });
  });

  it('gradiente usa as duas cores configuradas, na ordem configurada', () => {
    const estilo = estiloFundoLinktree(
      com({ temaFundo: 'gradiente', corFundo1: '#111111', corFundo2: '#10b981' }),
    );

    expect(estilo.background).toBe('linear-gradient(165deg, #111111 0%, #10b981 100%)');
  });

  it('imagem de fundo usa o percentual de escurecer como opacidade', () => {
    const estilo = estiloFundoLinktree(
      com({ temaFundo: 'imagem', imagemFundoUrl: 'https://exemplo.com/f.jpg', escurecerImagem: 40 }),
    );

    expect(estilo.backgroundImage).toContain('rgba(0,0,0,0.4)');
    expect(estilo.backgroundImage).toContain('https://exemplo.com/f.jpg');
    expect(estilo.backgroundSize).toBe('cover');
  });

  it('fundo claro usa so a cor inicial', () => {
    expect(estiloFundoLinktree(com({ temaFundo: 'claro', corFundo1: '#fafafa' }))).toEqual({
      backgroundColor: '#fafafa',
    });
  });

  it('sombra do botao so existe no formato cheio', () => {
    const cheia = estiloCaixaBotaoLinktree(com({ formatoBotao: 'cheio', sombraBotao: true }), '#10b981');
    const semSombra = estiloCaixaBotaoLinktree(com({ formatoBotao: 'outline', sombraBotao: true }), '#10b981');

    expect(cheia.boxShadow).toContain('#10b98166');
    expect(semSombra.boxShadow).toBeUndefined();
  });

  it('botao desliga a sombra quando o comerciante pede', () => {
    expect(
      estiloCaixaBotaoLinktree(com({ formatoBotao: 'cheio', sombraBotao: false }), '#10b981').boxShadow,
    ).toBeUndefined();
  });

  it('o raio configurado vai direto para a caixa', () => {
    expect(estiloCaixaBotaoLinktree(com({ raioBotao: 22 }), '#10b981').borderRadius).toBe('22px');
  });

  it('formato cheio usa a cor da loja com texto branco', () => {
    expect(estiloTextoBotaoLinktree('cheio', '#10b981', true)).toEqual({
      backgroundColor: '#10b981',
      color: '#ffffff',
    });
  });

  it('contorno e suave seguem o fundo da pagina, e nao a cor da loja', () => {
    // Com fundo escuro, texto branco para o contorno nao sumir. Com fundo
    // claro, texto na cor da loja para o botao nao virar um retangulo vazio.
    expect(estiloTextoBotaoLinktree('outline', '#10b981', true).color).toBe('#ffffff');
    expect(estiloTextoBotaoLinktree('outline', '#10b981', false).color).toBe('#10b981');
    expect(estiloTextoBotaoLinktree('soft', '#10b981', true).color).toBe('#ffffff');
    expect(estiloTextoBotaoLinktree('soft', '#10b981', false).color).toBe('#10b981');
  });

  it('suave usa a cor da loja translucida', () => {
    expect(estiloTextoBotaoLinktree('soft', '#10b981', true).backgroundColor).toBe('#10b98126');
  });

  it('contorno nao pinta fundo', () => {
    expect(estiloTextoBotaoLinktree('outline', '#10b981', true).backgroundColor).toBe('transparent');
  });

  it('todo tema menos o claro e escuro', () => {
    expect(linktreeTemaEscuro('claro')).toBe(false);
    expect(linktreeTemaEscuro('escuro')).toBe(true);
    expect(linktreeTemaEscuro('gradiente')).toBe(true);
    expect(linktreeTemaEscuro('imagem')).toBe(true);
  });

  it('formato do logo vira a classe de raio correspondente', () => {
    expect(classeRaioAvatar('circular')).toBe('rounded-full');
    expect(classeRaioAvatar('arredondado')).toBe('rounded-3xl');
    expect(classeRaioAvatar('quadrado')).toBe('rounded-none');
  });

  it('fonte do titulo vira a classe correspondente', () => {
    expect(classeFonteTitulo('serifada')).toBe('font-serif');
    expect(classeFonteTitulo('padrao')).toBe('');
  });
});
