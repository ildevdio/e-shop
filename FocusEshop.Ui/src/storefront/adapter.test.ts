import { describe, it, expect } from 'vitest';
import {
  ensureStorefrontConfig,
  legacyConfigToStorefrontConfig,
} from './adapter';
import { SECTION_REGISTRY, createSectionInstance } from './sectionRegistry';
import { resolveTheme } from './themeRegistry';
import type { StorefrontConfig } from './types';

/**
 * O adaptador é a ponte entre a configuração antiga (campos soltos) e o modelo
 * tipado novo. Se ele quebrar, a vitrine de uma loja que nunca abriu o editor
 * muda de aparência sozinha — por isso os casos de compatibilidade são testados.
 */

const base = {
  designEcommerce: 'claro',
  corPrincipal: '#16a34a',
  corSecundaria: '#5500b2',
  corFonte: '#111111',
  fonte: 'classica',
  tituloHero: 'Bem-vindo',
  subtextoHero: 'Cuide da sua rotina.',
  telefone: '81 99999-0000',
  endereco: 'Rua A, 10',
};

describe('legacyConfigToStorefrontConfig', () => {
  it('mapeia os temas legados para os ids do registro', () => {
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'claro' }).theme).toBe('claro');
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'wild' }).theme).toBe('wild');
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'pop' }).theme).toBe('pop');
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'luxury' }).theme).toBe('luxury');
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'natural' }).theme).toBe('natural');
  });

  it('cai no tema clássico quando o tema é desconhecido ou ausente', () => {
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: '' }).theme).toBe('claro');
    expect(legacyConfigToStorefrontConfig({ ...base, designEcommerce: 'tema-que-nao-existe' }).theme).toBe('claro');
    expect(legacyConfigToStorefrontConfig(undefined).theme).toBe('claro');
  });

  it('começa com a versão de schema atual', () => {
    expect(legacyConfigToStorefrontConfig(base).schemaVersion).toBe(1);
  });

  it('sempre inclui cabeçalho e rodapé, e seções com id único', () => {
    const cfg = legacyConfigToStorefrontConfig(base);
    const tipos = cfg.pages.home.sections.map((s) => s.type);
    expect(tipos).toContain('header');
    expect(tipos).toContain('footer');

    const ids = cfg.pages.home.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('aproveita o conteúdo legado no banner principal', () => {
    const hero = legacyConfigToStorefrontConfig(base).pages.home.sections.find((s) => s.type === 'hero');
    expect(hero?.settings.title).toBe('Bem-vindo');
    expect(hero?.settings.subtitle).toBe('Cuide da sua rotina.');
  });

  it('não repete cores inválidas da configuração antiga', () => {
    const cfg = legacyConfigToStorefrontConfig({ ...base, corPrincipal: 'verde', corSecundaria: '' });
    expect(cfg.identity.primaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(cfg.identity.secondaryColor).toMatch(/^#[0-9a-fA-F]{6}$/);
  });
});

describe('ensureStorefrontConfig', () => {
  it('devolve a configuração padrão quando o valor não é um objeto', () => {
    const cfg = ensureStorefrontConfig(null, base);
    expect(cfg.theme).toBe('claro');
    expect(cfg.pages.home.sections.length).toBeGreaterThan(0);
    expect(ensureStorefrontConfig('texto', base).schemaVersion).toBe(1);
  });

  it('preserva o que foi salvo e completa o que falta', () => {
    const parcial = {
      theme: 'luxury',
      identity: { primaryColor: '#ff0000' },
    } as unknown as StorefrontConfig;

    const cfg = ensureStorefrontConfig(parcial, base);
    expect(cfg.theme).toBe('luxury');
    expect(cfg.identity.primaryColor).toBe('#ff0000');
    // Campos ausentes vêm do padrão do tema, não ficam undefined.
    expect(cfg.identity.backgroundColor).toBe(resolveTheme('luxury').tokens.bg);
    expect(cfg.identity.radius).toBe(resolveTheme('luxury').defaultIdentity.radius);
  });

  it('descarta seções de tipo desconhecido em vez de quebrar a vitrine', () => {
    const comLixo = {
      theme: 'claro',
      identity: {},
      pages: {
        home: {
          id: 'home',
          sections: [
            { id: 'x1', type: 'header', enabled: true, settings: {} },
            { id: 'x2', type: 'secao_inventada', enabled: true, settings: {} },
            { id: 'x3', type: 'footer', enabled: true, settings: {} },
          ],
        },
      },
    } as unknown as StorefrontConfig;

    const tipos = ensureStorefrontConfig(comLixo, base).pages.home.sections.map((s) => s.type);
    expect(tipos).toEqual(['header', 'footer']);
  });

  it('garante cabeçalho e rodapé mesmo quando o salvo não os tem', () => {
    const semExtremidades = {
      theme: 'claro',
      identity: {},
      pages: { home: { id: 'home', sections: [{ id: 'h1', type: 'hero', enabled: true, settings: {} }] } },
    } as unknown as StorefrontConfig;

    const tipos = ensureStorefrontConfig(semExtremidades, base).pages.home.sections.map((s) => s.type);
    expect(tipos[0]).toBe('header');
    expect(tipos[tipos.length - 1]).toBe('footer');
  });

  it('preenche os padrões de cada seção sem apagar os ajustes salvos', () => {
    const salvo = {
      theme: 'claro',
      identity: {},
      pages: {
        home: {
          id: 'home',
          sections: [
            { id: 'h1', type: 'hero', enabled: true, settings: { title: 'Meu título' } },
          ],
        },
      },
    } as unknown as StorefrontConfig;

    const hero = ensureStorefrontConfig(salvo, base).pages.home.sections.find((s) => s.type === 'hero');
    expect(hero?.settings.title).toBe('Meu título');
    expect(hero?.settings.ctaLabel).toBe(SECTION_REGISTRY.hero.defaults.ctaLabel);
  });
});

describe('createSectionInstance', () => {
  it('cria instância válida para todos os tipos registrados', () => {
    for (const tipo of Object.keys(SECTION_REGISTRY)) {
      const inst = createSectionInstance(tipo as keyof typeof SECTION_REGISTRY);
      expect(inst.type).toBe(tipo);
      expect(inst.enabled).toBe(true);
      expect(inst.id.startsWith(`${tipo}_`)).toBe(true);
      expect(inst.settings).toEqual(SECTION_REGISTRY[tipo as keyof typeof SECTION_REGISTRY].defaults);
    }
  });

  it('gera ids diferentes a cada chamada', () => {
    const a = createSectionInstance('hero');
    const b = createSectionInstance('hero');
    expect(a.id).not.toBe(b.id);
  });
});
