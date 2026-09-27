/**
 * Desenho do código de barras a partir dos módulos que o servidor mediu.
 *
 * A separação de papéis aqui é deliberada, e é a razão de este arquivo existir
 * separadamente do componente: aqui **não** há Code 128. O servidor calcula
 * quais barras e espaços, em quantos módulos, e manda a sequência de larguras em
 * `simbolosCodigoBarras`. Esta função só converte larguras em coordenadas.
 *
 * Se o navegador calculasse o checksum ou escolhesse os símbolos, o projeto
 * passaria a ter duas implementações do Code 128 - e a errada seria justamente a
 * que o conferente está olhando na hora de bipar a caixa. Uma etiqueta com
 * checksum errado lê outro produto, e nenhum aviso aparece.
 */

/** Uma faixa da etiqueta: barra (preta) ou espaço (branco). */
export interface Faixa {
  /** Deslocamento horizontal em módulos, medido do início. */
  inicio: number;
  /** Largura em módulos. */
  largura: number;
  /** Verdadeiro para barra, falso para espaço. */
  barra: boolean;
}

/**
 * Converte a sequência de larguras em faixas posicionadas.
 *
 * A sequência começa em barra e alterna barra/espaço até o fim - é a forma como
 * o padrão Code 128 é definido e a forma como o servidor entrega. A alternância
 * é presumida, não verificada de propósito: conferir a tabela aqui significaria
 * manter uma segunda cópia dela no navegador, que é o problema que este módulo
 * existe para não ter. A conferência da tabela é do
 * `CodigoBarras128.ConferirPadrao()`, no servidor.
 */
export function posicionarModulos(simbolos: number[] | null | undefined): Faixa[] {
  if (!simbolos || simbolos.length === 0) return [];

  const faixas: Faixa[] = [];
  let inicio = 0;

  for (let i = 0; i < simbolos.length; i++) {
    const largura = simbolos[i];
    if (!Number.isFinite(largura) || largura <= 0) continue;

    faixas.push({ inicio, largura, barra: i % 2 === 0 });
    inicio += largura;
  }

  return faixas;
}

/** Largura total, em módulos. É o denominador do SVG. */
export function totalDeModulos(faixas: Faixa[]): number {
  return faixas.reduce((soma, faixa) => soma + faixa.largura, 0);
}

/**
 * `viewBox` do SVG, em módulos.
 *
 * A altura é a mesma para todas as faixas: um código de barras com barras de
 * alturas diferentes não é lido por leitor nenhum. A altura uniforme é também o
 * que permite ao leitor de mão encontrar a etiqueta na esteira.
 */
export function viewBoxDoCodigoBarras(faixas: Faixa[]): { largura: number; altura: number } {
  return { largura: Math.max(1, totalDeModulos(faixas)), altura: 100 };
}
