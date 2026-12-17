import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Serviço de transferência entre filiais.
 *
 * O contrato que estes testes travam é o inverso do costume: a tela aqui NÃO
 * pode decidir nada que o servidor já sabe. Ela não calcula saldo, não escolhe
 * destino válido, não inventa par de produto e não deduz qual linha do catálogo
 * de destino corresponde à mercadoria que está saindo. Quem decide é o serviço,
 * e a recusa dele precisa aparecer inteira na tela.
 *
 * A segunda trava é do formato do dado: o mapa item -> produto de destino vai
 * como objeto, e chave de número em objeto JS vira string. Se a tela mandasse
 * `{600: 201}` cru, o servidor receberia chaves de texto e a transferência de
 * pedido com mapa próprio quebraria em produção — o tipo `Dictionary<int,int>`
 * não aceitaria e a falha apareceria como erro genérico.
 */
describe('transferenciaService', () => {
  const axiosGet = vi.fn();
  const axiosPost = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    axiosGet.mockClear();
    axiosPost.mockClear();
    vi.doMock('axios', () => ({
      default: {
        get: (...args: unknown[]) => axiosGet(...args),
        post: (...args: unknown[]) => axiosPost(...args),
      },
    }));
  });

  afterEach(() => {
    vi.doUnmock('axios');
  });

  const carregar = async () => {
    const mod = await import('./transferenciaService');
    return mod;
  };

  describe('grupo de filiais', () => {
    it('lê as filiais do grupo', async () => {
      axiosGet.mockResolvedValue({
        data: {
          atual: { id: 1, nomeEmpresa: 'Matriz', slug: 'matriz', cidade: 'Recife' },
          filiais: [{ id: 2, nomeEmpresa: 'Filial Boa Viagem', slug: 'bv', cidade: 'Recife' }],
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.grupo();

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.dados.filiais).toHaveLength(1);
      expect(resultado.dados.filiais[0].id).toBe(2);
      expect(axiosGet.mock.calls[0][0]).toContain('/api/Transferencias/filiais');
    });

    it('devolve a mensagem do servidor quando o grupo não carrega', async () => {
      // A recusa precisa ser lida na tela: um erro genérico aqui esconderia que
      // o usuário não é administrador do grupo.
      axiosGet.mockRejectedValue({ response: { data: { message: 'Empresa não encontrada.' } } });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.grupo();

      expect(resultado).toEqual({ ok: false, mensagem: 'Empresa não encontrada.' });
    });

    it('recusa corpo inesperado em vez de devolver um grupo quebrado', async () => {
      // A tela lê `grupo.atual.nomeEmpresa` e `grupo.filiais.map` sem conferir:
      // ela confia no serviço. Se o serviço repassasse corpo assim, a tela
      // branca. O teste existe para travar a confiança, não a forma do retorno.
      axiosGet.mockResolvedValue({ data: { inesperado: true } });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.grupo();

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toBeTruthy();
    });

    it('recusa corpo com filiais mas sem a filial em uso', async () => {
      // O outro lado da mesma confiança: `filiais` preenchido sem `atual` deixa
      // as duas abas montarem com `origem` indefinida.
      axiosGet.mockResolvedValue({ data: { filiais: [{ id: 2 }] } });

      const { transferenciaService } = await carregar();
      expect((await transferenciaService.grupo()).ok).toBe(false);
    });
  });

  describe('catálogo da filial irmã', () => {
    it('manda a busca como parâmetro e não no caminho', async () => {
      axiosGet.mockResolvedValue({ data: [{ id: 9, nome: 'Cafe', codigoErp: 'CAF-01', estoque: 3 }] });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.produtosDaFilial(2, 'café');

      expect(resultado.ok).toBe(true);
      const [url, config] = axiosGet.mock.calls[0];
      expect(url).toContain('/api/Transferencias/filiais/2/produtos');
      expect(config.params).toEqual({ busca: 'café' });
    });

    it('omite o parâmetro quando a busca está vazia', async () => {
      // Mandar `{ busca: '' }` faz o servidor receber termo vazio e devolver o
      // catálogo inteiro da outra filial. O teto de 60 linhas continua valendo,
      // mas a intenção de "não estou buscando nada" se perde.
      axiosGet.mockResolvedValue({ data: [] });

      const { transferenciaService } = await carregar();
      await transferenciaService.produtosDaFilial(2, '   ');

      const [, config] = axiosGet.mock.calls[0];
      expect(config.params).toBeUndefined();
    });

    it('devolve lista vazia quando o corpo não é lista', async () => {
      // O catálogo alimenta um `<select>` de produtos. Receber objeto ali
      // quebraria o `.map` da tela, então o serviço devolve lista vazia e a
      // tela mostra "nada encontrado" — estado que ela sabe mostrar.
      axiosGet.mockResolvedValue({ data: { mensagem: 'erro' } });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.produtosDaFilial(2, 'café');

      expect(resultado).toEqual({ ok: true, dados: [] });
    });
  });

  describe('transferência de estoque', () => {
    it('manda produto de destino nulo para o servidor criar a linha', async () => {
      axiosPost.mockResolvedValue({
        data: {
          mensagem: 'ok',
          saldoOrigem: 5,
          saldoDestino: 5,
          produtoDestinoCriado: true,
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirEstoque({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 5,
        observacao: 'reposição',
      });

      expect(resultado.ok).toBe(true);
      const [url, corpo] = axiosPost.mock.calls[0];
      expect(url).toContain('/api/Transferencias/estoque');
      expect(corpo).toEqual({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 5,
        observacao: 'reposição',
      });
    });

    it('não inventa campo opcional que o operador não preencheu', async () => {
      // O serviço repassa o corpo como foi dado. O teste afirma as chaves
      // realmente enviadas, e não só que uma delas está vazia: acrescentar
      // `observacao: ''` pareceria inofensivo aqui, mas o servidor gravaria uma
      // observação vazia no histórico de toda transferência de estoque.
      axiosPost.mockResolvedValue({
        data: { mensagem: 'ok', saldoOrigem: 1, saldoDestino: 1, produtoDestinoCriado: false },
      });

      const { transferenciaService } = await carregar();
      await transferenciaService.transferirEstoque({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: 20,
        quantidade: 1,
      });

      expect(Object.keys(axiosPost.mock.calls[0][1]).sort()).toEqual([
        'empresaDestinoId',
        'produtoDestinoId',
        'produtoId',
        'quantidade',
      ]);
    });

    it('conta ao operador que o produto foi criado no destino', async () => {
      // A tela repete essa informação porque cadastrar produto na filial de
      // destino é um ato que o operador precisa poder ver depois.
      axiosPost.mockResolvedValue({
        data: {
          mensagem: '5 de Café movido.',
          saldoOrigem: 15,
          saldoDestino: 5,
          produtoDestinoCriado: true,
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirEstoque({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 5,
      });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.dados.produtoDestinoCriado).toBe(true);
      expect(resultado.dados.saldoOrigem).toBe(15);
    });

    it('repete a recusa de saldo insuficiente vinda do servidor', async () => {
      axiosPost.mockRejectedValue({
        response: {
          data: { message: "Saldo insuficiente: 'Café' tem 3 e a transferência pede 5." },
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirEstoque({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 5,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toContain('Saldo insuficiente');
      // O texto precisa dizer os dois números: sem o saldo e sem o pedido, o
      // operador não sabe se digitou errado o saldo ou se pediu mercadoria demais.
      expect(resultado.mensagem).toContain('tem 3');
      expect(resultado.mensagem).toContain('pede 5');
    });

    it('repete a recusa de filial fora do grupo', async () => {
      axiosPost.mockRejectedValue({
        response: {
          data: { message: 'Filial de destino não encontrada no mesmo grupo, ou inativa.' },
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirEstoque({
        empresaDestinoId: 99,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 1,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toContain('mesmo grupo');
    });

    it('usa mensagem padrão quando a falha não traz texto do servidor', async () => {
      // Rede caída não tem `response.data.message`. A tela precisa de alguma
      // coisa para mostrar em vez de ficar em branco.
      axiosPost.mockRejectedValue(new Error('Network Error'));

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirEstoque({
        empresaDestinoId: 2,
        produtoId: 10,
        produtoDestinoId: null,
        quantidade: 1,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toBeTruthy();
    });
  });

  describe('transferência de pedido', () => {
    it('manda o mapa item -> produto com chave de texto', async () => {
      axiosPost.mockResolvedValue({
        data: { mensagem: 'ok', produtosCriadosNoDestino: [] },
      });

      const { transferenciaService } = await carregar();
      await transferenciaService.transferirPedido(105, {
        empresaDestinoId: 2,
        motivo: 'cliente perto',
        produtosPorItem: { 600: 201, 601: 202 },
      });

      const [url, corpo] = axiosPost.mock.calls[0];
      expect(url).toContain('/api/Transferencias/pedidos/105');
      expect(corpo.produtosPorItem).toEqual({ 600: 201, 601: 202 });
      // O motivo vai como texto e pode faltar, mas nunca como objeto.
      expect(corpo.motivo).toBe('cliente perto');
    });

    it('omite o mapa quando o operador não escolheu nada', async () => {
      // Sem escolha o servidor casa pelo código único e recusa no ambíguo.
      // Mandar mapa vazio seria o mesmo efeito e mais confuso de ler no log;
      // a trava aqui é que a chave some mesmo, não que valha `{}`.
      axiosPost.mockResolvedValue({ data: { mensagem: 'ok', produtosCriadosNoDestino: [] } });

      const { transferenciaService } = await carregar();
      await transferenciaService.transferirPedido(105, { empresaDestinoId: 2 });

      const corpo = axiosPost.mock.calls[0][1];
      expect(Object.keys(corpo)).toEqual(['empresaDestinoId']);
      expect(corpo.produtosPorItem).toBeUndefined();
    });

    it('não descarta o mapa porque a chave virou texto', async () => {
      // Chave de objeto em JS é sempre string. Se o serviço montasse o mapa com
      // `Number` das chaves, o servidor receberia `Dictionary<int,int>` com
      // valores convertidos de novo e a linha errada do catálogo receberia a
      // mercadoria. O mapa tem de ir com as chaves como são, e o teste trava
      // que nenhum tratamento acontece aqui.
      axiosPost.mockResolvedValue({ data: { mensagem: 'ok', produtosCriadosNoDestino: [] } });

      const { transferenciaService } = await carregar();
      const produtosPorItem = { 600: 201, 601: 202 };
      await transferenciaService.transferirPedido(105, { empresaDestinoId: 2, produtosPorItem });

      expect(axiosPost.mock.calls[0][1].produtosPorItem).toBe(produtosPorItem);
    });

    it('conta quais produtos foram criados no destino', async () => {
      axiosPost.mockResolvedValue({
        data: { mensagem: 'ok', produtosCriadosNoDestino: ['Cafe', 'Acucar'] },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirPedido(105, {
        empresaDestinoId: 2,
      });

      expect(resultado.ok).toBe(true);
      if (!resultado.ok) return;
      expect(resultado.dados.produtosCriadosNoDestino).toEqual(['Cafe', 'Acucar']);
    });

    it('repete a recusa de pedido já avançado no fluxo', async () => {
      axiosPost.mockRejectedValue({
        response: {
          data: {
            message:
              "Pedido #105 está 'ProntoEntrega' e não pode mais mudar de filial. Transfira antes de separar, imprimir etiqueta ou gerar rota.",
          },
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirPedido(105, {
        empresaDestinoId: 2,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toContain('não pode mais mudar de filial');
      // O texto precisa dizer o que fazer, não só o que não dá: um operador
      // parado na frente da recusa precisa saber qual etapa estourou.
      expect(resultado.mensagem).toContain('imprimir etiqueta');
    });

    it('repete a recusa de código ambíguo no destino', async () => {
      axiosPost.mockRejectedValue({
        response: {
          data: {
            message:
              "O código '001' existe em mais de um produto da filial de destino. Escolha qual corresponde ao item 600.",
          },
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirPedido(105, {
        empresaDestinoId: 2,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toContain('001');
      expect(resultado.mensagem).toContain('600');
    });

    it('repete a recusa de etiqueta já emitida', async () => {
      axiosPost.mockRejectedValue({
        response: {
          data: {
            message:
              'Pedido #105 já tem etiqueta emitida. A etiqueta já está colada na mercadoria; transfira antes de imprimir.',
          },
        },
      });

      const { transferenciaService } = await carregar();
      const resultado = await transferenciaService.transferirPedido(105, {
        empresaDestinoId: 2,
      });

      expect(resultado.ok).toBe(false);
      if (resultado.ok) return;
      expect(resultado.mensagem).toContain('etiqueta');
    });
  });

  describe('histórico', () => {
    it('devolve lista vazia quando não há transferência', async () => {
      axiosGet.mockResolvedValue({ data: [] });

      const { transferenciaService } = await carregar();
      expect(await transferenciaService.historicoPedido(105)).toEqual([]);
    });

    it('devolve lista vazia quando a leitura falha', async () => {
      // O histórico é informativo: falhar em ler ele não pode derrubar a tela de
      // transferência, que tem um trabalho a fazer.
      axiosGet.mockRejectedValue(new Error('Network Error'));

      const { transferenciaService } = await carregar();
      expect(await transferenciaService.historicoPedido(105)).toEqual([]);
    });

    it('não quebra quando a resposta não é lista', async () => {
      axiosGet.mockResolvedValue({ data: { nada: true } });

      const { transferenciaService } = await carregar();
      expect(await transferenciaService.historicoPedido(105)).toEqual([]);
    });
  });

  describe('status transferíveis', () => {
    it('cobre os três estados de entrada na operação', async () => {
      // A lista é aviso de tela, não autorização. O servidor é quem recusa. Ela
      // existe para o operador não preencher um formulário inútil, e por isso
      // tem de conter os status que o serviço aceita hoje.
      const { STATUS_TRANSFERIVEIS } = await carregar();

      expect(STATUS_TRANSFERIVEIS).toContain('Pendente');
      expect(STATUS_TRANSFERIVEIS).toContain('AguardandoConfirmacao');
      expect(STATUS_TRANSFERIVEIS).toContain('BloqueadoFinanceiro');
    });

    it('não oferece status de pedido já em separação ou entrega', async () => {
      // Se a tela oferecesse "ProntoEntrega" como transferível, o operador
      // preencheria tudo para ouvir o servidor recusar.
      const { STATUS_TRANSFERIVEIS } = await carregar();

      for (const status of ['ProntoEntrega', 'Entregue', 'Cancelado', 'EmConferencia']) {
        expect(STATUS_TRANSFERIVEIS).not.toContain(status);
      }
    });
  });
});
