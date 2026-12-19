import { describe, it, expect } from 'vitest';
import { calcularCoresDegradeLoja, hexParaRgb, misturar } from './coresDegrade';

/**
 * O caso que motivou estes testes: uma marca escura (vinho, marinho, verde
 * profundo) tinha a cor descartada e o login caía sempre no branco/cinza/preto.
 * A regra nova só reserva a paleta neutra para cores sem matiz.
 */
describe('calcularCoresDegradeLoja', () => {
  it('mantém o matiz da marca mesmo quando a cor principal é escura', () => {
    const cores = calcularCoresDegradeLoja('#3f1430');

    expect(cores.color2).toBe('#3f1430');
    // A base é bem mais escura que a marca, mas não é cinza puro.
    const [r, g, b] = hexParaRgb(cores.color1);
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(0);
  });

  it('usa a paleta neutra clássica só para preto/cinza', () => {
    expect(calcularCoresDegradeLoja('#000000')).toEqual({ color1: '#ffffff', color2: '#27272a', color3: '#09090b' });
    expect(calcularCoresDegradeLoja('#111111')).toEqual({ color1: '#ffffff', color2: '#27272a', color3: '#09090b' });
  });

  it('reflete a cor principal para cores vivas', () => {
    const cores = calcularCoresDegradeLoja('#1f7a4d');
    expect(cores.color2).toBe('#1f7a4d');
  });

  it('usa a cor secundária como destaque quando informada', () => {
    const cores = calcularCoresDegradeLoja('#1f7a4d', '#f97316');
    expect(cores.color3).toBe('#f97316');
  });

  it('aceita hex de 3 dígitos e sem "#"', () => {
    expect(hexParaRgb('#abc')).toEqual(hexParaRgb('#aabbcc'));
    expect(calcularCoresDegradeLoja('1f7a4d').color2).toBe('#1f7a4d');
  });
});

describe('misturar', () => {
  it('fator 0 devolve a cor original e fator 1 devolve o alvo', () => {
    expect(misturar('#102030', [255, 255, 255], 0)).toBe('#102030');
    expect(misturar('#102030', [255, 255, 255], 1)).toBe('#ffffff');
  });
});
