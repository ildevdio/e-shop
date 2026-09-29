import { describe, it, expect } from 'vitest';
import { calcularTotais, rotuloTipoRota } from './totaisCarrinho';
import type { Cotacao } from '../services/pedidoService';

function cotacao(over: Partial<Cotacao> = {}): Cotacao {
  return {
    itens: [],
    subtotal: 100,
    taxaEmbalagem: 0,
    valorFrete: 10,
    valorFreteBruto: 10,
    freteAplicado: true,
    mensagemFrete: null,
    distanciaKm: 99,
    tipoRota: 'Ida',
    promocaoFreteId: null,
    promocaoFreteTitulo: null,
    ufDestino: null,
    regiaoFreteId: null,
    regiaoFreteNome: null,
    desconto: 0,
    cupomId: null,
    mensagemCupom: null,
    valorFinal: 110,
    pesoTotal: 1,
    troco: null,
    trocoErro: null,
    avisos: [],
    ...over,
  };
}

const LOCAL = {
  valorTotalCarrinho: 250,
  totalTaxaEmbalagem: 2,
  freteTotal: 25,
  carregandoCotacao: true,
};

describe('calcularTotais', () => {
  it('usa os números do servidor quando a cotação chegou', () => {
    const t = calcularTotais({ ...LOCAL, cotacao: cotacao() });

    expect(t).toEqual({
      subtotal: 100,
      embalagem: 0,
      frete: 10,
      desconto: 0,
      total: 110,
      provisorio: false,
    });
  });

  it('nunca soma o frete duas vezes', () => {
    // Regressão: a vitrine mandava subtotal já com frete e o servidor somava de
    // novo. 100 + 10 tem que dar 110, não 120.
    const t = calcularTotais({ ...LOCAL, cotacao: cotacao({ valorFrete: 10, valorFinal: 110 }) });

    expect(t.total).toBe(110);
    expect(t.subtotal + t.frete - t.desconto).toBe(t.total);
  });

  it('aplica o desconto de cupom sobre o subtotal', () => {
    const t = calcularTotais({
      ...LOCAL,
      cotacao: cotacao({ subtotal: 90, desconto: 9, valorFrete: 10, valorFinal: 91 }),
    });

    expect(t.desconto).toBe(9);
    expect(t.total).toBe(91);
  });

  it('frete grátis do cupom aparece como frete zerado, não como desconto', () => {
    // O abatimento do frete mora na própria linha do frete. Se também entrasse
    // em desconto, a tela mostraria "frete R$ 20 / desconto −R$ 20".
    const t = calcularTotais({
      ...LOCAL,
      cotacao: cotacao({ valorFrete: 0, valorFreteBruto: 20, desconto: 0, valorFinal: 100 }),
    });

    expect(t.frete).toBe(0);
    expect(t.desconto).toBe(0);
    expect(t.total).toBe(100);
  });

  it('a soma local só entra enquanto a cotação não chegou', () => {
    const t = calcularTotais({ ...LOCAL, cotacao: null });

    expect(t.subtotal).toBe(250);
    expect(t.embalagem).toBe(2);
    expect(t.frete).toBe(25);
    expect(t.total).toBe(275);
    expect(t.provisorio).toBe(true);
  });

  it('marca como não provisório quando a cotação falhou de vez', () => {
    // Sem provisional na tela, um cliente esperando indefinitely não distingue
    // "ainda calculando" de "não vamos mais calcular".
    const t = calcularTotais({ ...LOCAL, cotacao: null, carregandoCotacao: false });

    expect(t.provisorio).toBe(false);
  });

  it('a embalagem entra no subtotal mas não no total do servidor', () => {
    // O servidor já soma a embalagem no valorFinal; somar de novo aqui seria a
    // mesma classe de erro do frete dobrado.
    const t = calcularTotais({
      ...LOCAL,
      cotacao: cotacao({ subtotal: 100, taxaEmbalagem: 2, valorFrete: 0, valorFinal: 102 }),
    });

    expect(t.embalagem).toBe(2);
    expect(t.total).toBe(102);
  });
});

describe('rotuloTipoRota', () => {
  it('escreve o tipo de rota por extenso', () => {
    expect(rotuloTipoRota('Ida')).toBe('Só ida');
    expect(rotuloTipoRota('IdaEVolta')).toBe('Ida e volta');
  });
});
