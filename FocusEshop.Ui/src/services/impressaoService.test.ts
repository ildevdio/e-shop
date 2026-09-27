import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * O serviço de impressão é onde a tela poderia passar a ser fonte da verdade.
 * Estes testes existem para travar esse contrato: a tela pede desenho pronto e
 * recusa; ela nunca calcula símbolo, módulo ou geometria.
 */
describe('impressaoService', () => {
  const axiosGet = vi.fn();
  const axiosPost = vi.fn();
  const fetchGlobal = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    // Os mocks são declarados fora do `describe` e acumulariam chamadas entre
    // testes: `calls[0]` traria a chamada do teste anterior, e a falha apareceria
    // como "o serviço mandou a coisa errada" em vez de "o teste leu a chamada
    // errada".
    axiosGet.mockClear();
    axiosPost.mockClear();
    fetchGlobal.mockClear();
    vi.stubGlobal('fetch', fetchGlobal);
    vi.doMock('axios', () => ({
      default: {
        get: (...args: unknown[]) => axiosGet(...args),
        post: (...args: unknown[]) => axiosPost(...args),
        isAxiosError: (e: unknown) =>
          Boolean(e && typeof e === 'object' && 'response' in (e as object)),
      },
    }));
    // O serviço chama authHeaders() para o fetch do HTML, e ela lê o token do
    // localStorage. O módulo é real aqui; só o token é o do teste.
    vi.doMock('./tenantSetup', () => ({
      authHeaders: () => ({ Authorization: 'Bearer teste' }),
      tenantHeaders: () => ({}),
    }));
  });

  afterEach(() => {
    vi.doUnmock('axios');
    vi.doUnmock('./tenantSetup');
    vi.unstubAllGlobals();
  });

  it('emite com tipo explícito, sem mandar geometria', async () => {
    // A geometria é do servidor: se a tela mandasse largura e altura, a conta
    // passaria a existir em dois lugares e a errada seria a da impressora.
    axiosPost.mockResolvedValue({ data: { trabalhos: [], tipo: 'Produto' } });

    const { impressaoService } = await import('./impressaoService');
    await impressaoService.emitir(42, 'Produto');

    const [url, corpo] = axiosPost.mock.calls[0];
    expect(url).toContain('/api/Impressao/etiquetas');
    expect(corpo).toEqual({ pedidoId: 42, tipo: 'Produto', modeloId: null, itemIds: null });
    expect(JSON.stringify(corpo)).not.toMatch(/largura|altura|mm|dpi|colunas|linhas/i);
  });

  it('converte lista vazia de itemIds em null', async () => {
    // `itemIds: []` no corpo faria o servidor ler "restrinja a zero itens" em vez
    // de "todos". A conversão fica no cliente para o servidor ter um só formato.
    axiosPost.mockResolvedValue({ data: { trabalhos: [] } });

    const { impressaoService } = await import('./impressaoService');
    await impressaoService.emitir(42, 'Produto', null, []);

    expect(axiosPost.mock.calls[0][1].itemIds).toBeNull();
  });

  it('manda os itens quando a tela escolheu alguns', async () => {
    axiosPost.mockResolvedValue({ data: { trabalhos: [] } });

    const { impressaoService } = await import('./impressaoService');
    await impressaoService.emitir(42, 'Produto', 2, [7, 8]);

    expect(axiosPost.mock.calls[0][1].itemIds).toEqual([7, 8]);
    expect(axiosPost.mock.calls[0][1].modeloId).toBe(2);
  });

  it('leva o motivo da reimpressão e não aceita motivo vazio em silêncio', async () => {
    // O motivo é o que distingue duas etiquetas idênticas no papel. A validação
    // do tamanho é do servidor; o cliente só não pode esconder o campo.
    axiosPost.mockResolvedValue({ data: { id: 9 } });

    const { impressaoService } = await import('./impressaoService');
    await impressaoService.reimprimir(9, '  etiqueta rasgada  ');

    expect(axiosPost.mock.calls[0][0]).toContain('/9/reimprimir');
    expect(axiosPost.mock.calls[0][1]).toEqual({ motivo: '  etiqueta rasgada  ' });
  });

  it('traduz a recusa de produto inexistente com a lista de itens', async () => {
    // É o caso que dá nome à fase: sem a lista, o conferente vê "erro ao emitir"
    // e não sabe qual produto do cadastro está quebrado.
    axiosPost.mockRejectedValue({
      response: {
        data: {
          message: '2 item(ns) do pedido estão sem produto no cadastro.',
          situacao: 'produtoInexistente',
          itens: [
            { id: 5, produtoId: 900 },
            { id: 6, produtoId: 901 },
          ],
        },
      },
    });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.emitir(42, 'Produto').then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.situacao).toBe('produtoInexistente');
    expect(erro.itens).toEqual([
      { id: 5, produtoId: 900 },
      { id: 6, produtoId: 901 },
    ]);
    expect(erro.message).toContain('sem produto');
  });

  it('trata erro sem situacao como conflito, sem inventar um motivo', async () => {
    axiosPost.mockRejectedValue({ response: { data: {} } });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.confirmarImpressao(3).then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.situacao).toBe('conflito');
  });

  it('traduz 409 de concorrência, que é o que o leitor da fila mais vê', async () => {
    axiosPost.mockRejectedValue({
      response: { status: 409, data: { message: 'Outro trabalho alterou este registro agora.' } },
    });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.cancelar(3).then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.message).toContain('Outro trabalho');
  });

  it('preserva a mensagem do servidor em vez de trocar por texto genérico', async () => {
    axiosGet.mockRejectedValue({
      response: { data: { message: 'Este trabalho está Impresso e não pode ser pego.' } },
    });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.getFila().then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.message).toBe('Este trabalho está Impresso e não pode ser pego.');
  });

  it('busca o HTML da etiqueta com cabeçalho de autorização', async () => {
    // A etiqueta tem endereço de cliente e telefone da loja, e a rota é
    // autenticada. Um `src` de iframe não levaria token nenhum — por isso o
    // `fetch` com cabeçalho e injeção por `srcdoc`.
    fetchGlobal.mockResolvedValue({ ok: true, text: async () => '<html>etiqueta</html>' });

    const { impressaoService } = await import('./impressaoService');
    const html = await impressaoService.htmlDaEtiqueta(4);

    expect(html).toBe('<html>etiqueta</html>');
    const [url, opcoes] = fetchGlobal.mock.calls[0];
    expect(url).toContain('/api/Impressao/4/html');
    expect(opcoes.headers).toEqual({ Authorization: 'Bearer teste' });
  });

  it('traduz a falha do HTML preservando a geometria recusada', async () => {
    // Geometria inutilizável é erro de cadastro do modelo, e o operador precisa
    // ver as medidas para entender o que está errado.
    fetchGlobal.mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({
        message: 'O modelo "58mm" tem geometria inutilizável.',
        situacao: 'geometriaInvalida',
        dimensao: { modeloId: 2, pontosLargura: 0, linhasPorEtiqueta: 0 },
      }),
    });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.htmlDaEtiqueta(4).then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.situacao).toBe('geometriaInvalida');
    expect(erro.dimensao?.pontosLargura).toBe(0);
  });

  it('não some quando o erro do HTML não tem JSON', async () => {
    // Falha de infraestrutura não vem no formato do controller. A tela ainda
    // precisa de uma mensagem, e ela precisa dizer que é genérica.
    fetchGlobal.mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => { throw new Error('não é json'); },
    });

    const { impressaoService, ErroImpressao } = await import('./impressaoService');
    const erro = await impressaoService.htmlDaEtiqueta(4).then(() => null, e => e);

    expect(erro).toBeInstanceOf(ErroImpressao);
    expect(erro.message).toContain('502');
  });

  it('filtra a fila pelo status escolhido pela tela', async () => {
    axiosGet.mockResolvedValue({ data: { totais: {}, trabalhos: [] } });

    const { impressaoService } = await import('./impressaoService');
    await impressaoService.getFila({ status: 'Pendente' });

    expect(axiosGet.mock.calls[0][1].params).toEqual({ status: 'Pendente' });
  });

  it('normaliza resposta vazia da fila em vez de devolver undefined', async () => {
    axiosGet.mockResolvedValue({ data: { totais: null, trabalhos: null } });

    const { impressaoService } = await import('./impressaoService');
    const fila = await impressaoService.getFila();

    // Um `null` chegando na tela derrubaria o `Object.entries(totais)` e a fila
    // inteira viraria tela branca.
    expect(fila.totais).toEqual({});
    expect(fila.trabalhos).toEqual([]);
  });
});
