import type { CSSProperties } from 'react';
import { resolveFont } from './themeRegistry';
import type { StorefrontIdentity } from './types';

/** Escurece uma cor hexadecimal para o estado de hover das superfícies de ação. */
function escurecer(hex: string, fator = 0.82): string {
  const m = hex.replace('#', '').trim();
  if (m.length !== 3 && m.length !== 6) return hex;
  const cheio = m.length === 3 ? m.split('').map((c) => c + c).join('') : m;
  const n = parseInt(cheio, 16);
  if (Number.isNaN(n)) return hex;
  const canais = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) =>
    Math.round(c * fator).toString(16).padStart(2, '0'),
  );
  return `#${canais.join('')}`;
}

/**
 * Variáveis CSS da identidade publicada da vitrine. Aplicadas no container da
 * loja (e na pré-visualização de Personalizar Loja), nunca no documento inteiro:
 * o painel interno usa a identidade da empresa, definida em Configurações.
 *
 * Todos os temas desenham com estas variáveis - o tema decide layout e
 * tipografia, nunca uma paleta própria. `strong` é a cor de ação (a mesma dos
 * botões configurados), com o texto de contraste configurado ao lado.
 */
export function identityCss(identity: StorefrontIdentity): CSSProperties {
  const radiusMap: Record<string, string> = { none: '0px', sm: '4px', md: '10px', lg: '18px', full: '999px' };
  const shadowMap: Record<string, string> = {
    none: 'none', soft: '0 2px 14px rgba(0,0,0,0.06)', strong: '0 12px 32px rgba(0,0,0,0.16)',
  };
  const fonteTitulo = resolveFont(identity.headingFont);
  const fonteCorpo = resolveFont(identity.bodyFont);
  return {
    '--color-primary': identity.buttonColor,
    '--color-primary-foreground': identity.buttonTextColor,
    '--color-accent': identity.accentColor,
    '--color-accent-foreground': identity.buttonTextColor,
    '--color-ecom-bg': identity.backgroundColor,
    '--color-ecom-card': identity.surfaceColor,
    '--color-ecom-surface': identity.surfaceColor,
    '--color-ecom-fill': identity.surfaceColor,
    '--color-ecom-text': identity.textColor,
    '--color-ecom-muted': identity.mutedTextColor,
    '--color-ecom-border': identity.borderColor,
    '--color-ecom-strong': identity.buttonColor,
    '--color-ecom-strong-foreground': identity.buttonTextColor,
    '--color-ecom-strong-escura': escurecer(identity.buttonColor),
    '--color-ecom-deep': identity.primaryColor,
    '--color-ecom-tint': identity.accentColor,
    '--color-ecom-warn': identity.secondaryColor,
    '--color-ecom-warn-foreground': identity.buttonTextColor,
    '--color-ecom-secondary': identity.secondaryColor,
    '--color-ecom-secondary-foreground': identity.buttonTextColor,
    '--font-heading': fonteTitulo.heading,
    '--font-serif': fonteTitulo.heading,
    '--font-body': fonteCorpo.corpo,
    '--font-sans': fonteCorpo.corpo,
    '--sf-radius': radiusMap[identity.radius] ?? '10px',
    '--sf-shadow': shadowMap[identity.shadow] ?? shadowMap.soft,
    '--sf-title-size': { sm: '0.875rem', md: '1.25rem', lg: '1.75rem' }[identity.titleSize] ?? '1.25rem',
    '--sf-body-size': { sm: '0.8125rem', md: '0.875rem', lg: '1rem' }[identity.bodySize] ?? '0.875rem',
    '--sf-line-height': { tight: '1.25', normal: '1.5', relaxed: '1.75' }[identity.lineHeight] ?? '1.5',
    '--sf-title-weight': String(identity.titleWeight),
    '--sf-body-weight': String(identity.bodyWeight),
    '--sf-product-aspect': { '1:1': '1 / 1', '4:5': '4 / 5', '3:4': '3 / 4' }[identity.productImageRatio] ?? '1 / 1',
    '--sf-card-style': identity.cardStyle,
    '--sf-button-style': identity.buttonStyle,
    backgroundColor: identity.backgroundColor,
    color: identity.textColor,
  } as CSSProperties;
}
