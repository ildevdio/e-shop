import { describe, it, expect } from 'vitest';
import { legacyConfigToStorefrontConfig } from './adapter';
import { ordemDaSecao, secoesHomeAtivas, valorDaSecao } from './home';
import { createSectionInstance } from './sectionRegistry';
import type { StorefrontConfig } from './types';

/**
 * A vitrine pública só pode mudar de layout quando existe uma configuração
 * publicada. Estes casos garantem as duas metades da regra: loja sem
 * personalização continua no layout legado; loja publicada obedece ao rascunho.
 */

function configComSecoes(tipos: Array<{ tipo: Parameters<typeof createSectionInstance>[0]; enabled?: boolean; settings?: Record<string, unknown> }>): StorefrontConfig {
  const base = legacyConfigToStorefrontConfig({ designEcommerce: 'claro' });
  return {
    ...base,
    pages: {
      home: {
        id: 'home',
        sections: tipos.map(({ tipo, enabled, settings }) => {
          const secao = createSectionInstance(tipo);
          return { ...secao, enabled: enabled ?? true, settings: { ...secao.settings, ...settings } };
        }),
      },
    },
  };
}

describe('secoesHomeAtivas', () => {
  it('devolve null quando a loja nunca publicou uma personalização', () => {
    expect(secoesHomeAtivas(null)).toBeNull();
  });

  it('respeita a ordem publicada e ignora seções ocultas', () => {
    const config = configComSecoes([
      { tipo: 'hero' },
      { tipo: 'ticker', enabled: false },
      { tipo: 'product_grid' },
    ]);
    expect(secoesHomeAtivas(config)).toEqual(['hero', 'product_grid']);
  });

  it('mantém o catálogo mesmo quando ele sumiu da configuração', () => {
    const config = configComSecoes([{ tipo: 'hero' }]);
    expect(secoesHomeAtivas(config)).toEqual(['hero', 'product_grid']);
  });

  it('não duplica o catálogo quando ele já está na configuração', () => {
    const config = configComSecoes([{ tipo: 'product_grid' }, { tipo: 'hero' }]);
    expect(secoesHomeAtivas(config)).toEqual(['product_grid', 'hero']);
  });
});

describe('ordemDaSecao', () => {
  it('usa a posição publicada', () => {
    expect(ordemDaSecao(['hero', 'ticker', 'product_grid'], 'ticker')).toBe(1);
  });

  it('cai no padrão quando não há configuração ou a seção não está na página', () => {
    expect(ordemDaSecao(null, 'hero', 7)).toBe(7);
    expect(ordemDaSecao(['hero'], 'footer', 7)).toBe(7);
  });
});

describe('valorDaSecao', () => {
  const config = configComSecoes([
    { tipo: 'hero', settings: { title: 'Nova campanha', showSection: false } },
    { tipo: 'ticker', enabled: false, settings: { text: 'Não deve aparecer' } },
  ]);

  it('devolve o valor salvo na seção', () => {
    expect(valorDaSecao(config, 'hero', 'title', 'Antigo')).toBe('Nova campanha');
    expect(valorDaSecao(config, 'hero', 'showSection', true)).toBe(false);
  });

  it('usa o fallback para chaves ausentes ou vazias', () => {
    expect(valorDaSecao(config, 'hero', 'subtitle', 'Antigo subtítulo')).toBe('Antigo subtítulo');
    expect(valorDaSecao(config, 'hero', 'ctaLabel', 'Ver produtos')).toBe('Ver produtos');
  });

  it('ignora seções ocultas: o valor delas não vaza para a vitrine', () => {
    expect(valorDaSecao(config, 'ticker', 'text', 'Padrão')).toBe('Padrão');
  });

  it('sem configuração publicada, devolve sempre o fallback legado', () => {
    expect(valorDaSecao(null, 'hero', 'title', 'Título antigo')).toBe('Título antigo');
  });
});
