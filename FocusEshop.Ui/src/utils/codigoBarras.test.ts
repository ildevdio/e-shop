import { describe, it, expect } from 'vitest';
import { posicionarModulos, totalDeModulos, viewBoxDoCodigoBarras } from './codigoBarras';

/**
 * Este arquivo cobre o desenho, e a razão de ele existir é negativa: provar que
 * aqui não há Code 128. A tabela e o checksum são do servidor, e o que a tela faz
 * é converter larguras em coordenadas. Um teste que fizesse o navegador calcular
 * o código seria um teste de uma segunda implementação — exatamente a duplicação
 * que esta fase existe para não ter.
 */
describe('posicionarModulos', () => {
  it('devolve lista vazia quando não há símbolos', () => {
    expect(posicionarModulos(null)).toEqual([]);
    expect(posicionarModulos(undefined)).toEqual([]);
    expect(posicionarModulos([])).toEqual([]);
  });

  it('alterna barra e espaço começando por barra', () => {
    // O Code 128 é sempre barra-espaço-barra-espaço... A primeira faixa é barra,
    // e a alternância é o que o leitor usa para se localizar na etiqueta.
    const faixas = posicionarModulos([2, 1, 1, 1]);

    expect(faixas.map(f => f.barra)).toEqual([true, false, true, false]);
  });

  it('acumula a posição sem buraco nem sobreposição', () => {
    const faixas = posicionarModulos([2, 1, 1, 1]);

    expect(faixas.map(f => f.inicio)).toEqual([0, 2, 3, 4]);
    expect(faixas[faixas.length - 1].inicio + faixas[faixas.length - 1].largura).toBe(5);
  });

  it('preserva a paridade do índice original ao descartar uma largura', () => {
    // A alternância vem do índice na sequência recebida, não da posição na
    // saída. Descartar um elemento e recalcular a paridade da saída viraria
    // todos os elementos seguintes: as barras virariam espaços e o código leria
    // errado. Num Code 128 real nenhuma largura é descartada — todas são de 1 a
    // 4 —, então isto é rede de segurança para dado corrompido, e a rede não
    // pode piorar o resultado.
    const faixas = posicionarModulos([2, 0, 1, -3, 1, 1]);

    expect(faixas).toEqual([
      { inicio: 0, largura: 2, barra: true },
      { inicio: 2, largura: 1, barra: true },
      { inicio: 3, largura: 1, barra: true },
      { inicio: 4, largura: 1, barra: false },
    ]);
  });

  it('ignora valor que não é número', () => {
    const faixas = posicionarModulos([2, NaN, 1, Infinity, 1]);

    expect(faixas.map(f => f.largura)).toEqual([2, 1, 1]);
  });

  it('desenha a sequência de "A" que o servidor produz', () => {
    // Início (11) + dado (11) + checksum (11) + fim (13) = 46 módulos em 25
    // elementos. Este literal é um exemplo do contrato de transporte, não uma
    // cópia da tabela: a tabela e o checksum são do `CodigoBarras128`, no
    // servidor, e quem garante os 107 símbolos corretos é o
    // `CodigoBarras128Tests`, do projeto de API.
    const simbolos = [
      2, 1, 1, 2, 1, 4, 1, 1, 1, 3, 2, 3, 1, 3, 1, 1, 2, 3, 2, 3, 3, 1, 1, 1, 2,
    ];
    const faixas = posicionarModulos(simbolos);

    expect(faixas).toHaveLength(25);
    expect(totalDeModulos(faixas)).toBe(46);
    // Começa e termina em barra: são as duas bordas que o leitor usa para
    // localizar a etiqueta. Uma borda em espaço é etiqueta que não bipa.
    expect(faixas[0].barra).toBe(true);
    expect(faixas[24].barra).toBe(true);
  });
});

describe('totalDeModulos', () => {
  it('zero quando não há faixa', () => {
    expect(totalDeModulos([])).toBe(0);
  });
});

describe('viewBoxDoCodigoBarras', () => {
  it('usa a soma de módulos como largura', () => {
    const v = viewBoxDoCodigoBarras(posicionarModulos([2, 1, 1, 1]));

    expect(v).toEqual({ largura: 5, altura: 100 });
  });

  it('nunca devolve largura zero, que quebraria o viewBox', () => {
    // `viewBox="0 0 0 100"` não renderiza nada, e a pré-visualização apareceria
    // vazia sem nenhuma mensagem de erro.
    expect(viewBoxDoCodigoBarras([]).largura).toBe(1);
  });

  it('mantém a altura fixa para todas as barras', () => {
    // Barra de altura variável não é lida por leitor de mão; a altura uniforme
    // é o que deixa o leitor achar a etiqueta na esteira.
    const faixas = posicionarModulos([2, 1, 1, 1, 4, 1, 1, 1]);
    const v = viewBoxDoCodigoBarras(faixas);

    expect(v.altura).toBe(100);
  });
});
