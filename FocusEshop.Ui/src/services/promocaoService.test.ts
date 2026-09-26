import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { precoPromocional, pctDesconto, type PromocaoAtiva } from './promocaoService';

function promo(over: Partial<PromocaoAtiva> = {}): PromocaoAtiva {
  return {
    id: 1,
    titulo: 'Promoção',
    descricao: null,
    tipo: 'percentual',
    valor: 10,
    dataInicio: null,
    dataFim: null,
    aplicacao: 'produto',
    produtos: [],
    ...over,
  };
}

describe('precoPromocional', () => {
  it('aplica percentual sobre o preço de tabela', () => {
    expect(precoPromocional(200, promo({ valor: 10 }))).toBe(180);
  });

  it('aplica valor fixo sobre o preço de tabela', () => {
    expect(precoPromocional(200, promo({ tipo: 'valor', valor: 30 }))).toBe(170);
  });

  it('devolve null sem promoção', () => {
    expect(precoPromocional(200, undefined)).toBeNull();
  });

  it('promoção de frete não mexe no preço do produto', () => {
    // Era este o efeito colateral: uma promoção de frete grátis aparecia como
    // "10% off" no preço dos produtos, que o cliente não recebia.
    expect(precoPromocional(200, promo({ aplicacao: 'frete', valor: 50 }))).toBeNull();
  });

  it('preço fixo por produto tem precedência sobre o percentual', () => {
    const p = promo({ valor: 50, produtos: [{ produtoId: 100, precoPromocional: 70 }] });

    expect(precoPromocional(100, p, 70)).toBe(70);
  });

  it('preço fixo maior que o varejo é limitado ao varejo', () => {
    // Cadastro com erro: "promoção" que cobra mais que a tabela.
    expect(precoPromocional(100, promo(), 500)).toBe(100);
  });

  it('percentual acima de 100 não gera preço negativo', () => {
    expect(precoPromocional(100, promo({ valor: 150 }))).toBe(0);
  });

  it('valor fixo maior que o preço não gera preço negativo', () => {
    expect(precoPromocional(20, promo({ tipo: 'valor', valor: 500 }))).toBe(0);
  });
});

describe('pctDesconto', () => {
  it('calcula a porcentagem economizada', () => {
    expect(pctDesconto(200, 180)).toBe(10);
  });

  it('não divide por preço zero', () => {
    expect(pctDesconto(0, 10)).toBe(0);
  });

  it('preço igual ao original rende zero por cento', () => {
    expect(pctDesconto(100, 100)).toBe(0);
  });
});

describe('pedidoService.cotar', () => {
  const axiosPost = vi.fn();

  beforeEach(() => {
    vi.resetModules();
    vi.doMock('axios', () => ({
      default: {
        post: (...args: unknown[]) => axiosPost(...args),
        get: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      },
    }));
  });

  afterEach(() => {
    vi.doUnmock('axios');
  });

  it('manda só produto e quantidade — nenhum preço', async () => {
    // O contrato é a defesa contra adulteração de preço: se um dia alguém
    // voltar a mandar precoUnitario, este teste quebra.
    axiosPost.mockResolvedValue({ data: { valorFinal: 110 } });

    const { pedidoService } = await import('./pedidoService');

    await pedidoService.cotar({
      itens: [
        { produtoId: 100, quantidade: 2 },
        { produtoId: 101, quantidade: 1 },
      ],
      tipoEntrega: 'Entrega',
      tipoRota: 'IdaEVolta',
      cep: '13010-000',
    });

    const [url, corpo] = axiosPost.mock.calls[0];
    expect(url).toContain('/cotacao');
    expect(Object.keys(corpo).sort()).toEqual(['cep', 'itens', 'tipoEntrega', 'tipoRota']);
    expect(corpo.itens).toEqual([
      { produtoId: 100, quantidade: 2 },
      { produtoId: 101, quantidade: 1 },
    ]);
    expect(JSON.stringify(corpo)).not.toMatch(/preco|valor|desconto|acrescimo|frete/i);
  });

  it('devolve a mensagem do servidor quando a cotação é recusada', async () => {
    axiosPost.mockRejectedValue({
      response: { data: { message: 'O produto X está sem estoque para venda.' } },
    });

    const { pedidoService } = await import('./pedidoService');
    const resultado = await pedidoService.cotar({ itens: [{ produtoId: 1, quantidade: 1 }] });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.mensagem).toBe('O produto X está sem estoque para venda.');
    }
  });

  it('tem mensagem padrão quando a falha não traz texto do servidor', async () => {
    axiosPost.mockRejectedValue({});

    const { pedidoService } = await import('./pedidoService');
    const resultado = await pedidoService.cotar({ itens: [{ produtoId: 1, quantidade: 1 }] });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.mensagem).toBeTruthy();
    }
  });
});
