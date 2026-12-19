/** Converte "#rrggbb" (ou "rrggbb") em componentes RGB. */
export function hexParaRgb(hex: string): [number, number, number] {
  const limpo = hex.trim().replace('#', '');
  if (limpo.length === 3) {
    return [
      parseInt(limpo[0] + limpo[0], 16) || 0,
      parseInt(limpo[1] + limpo[1], 16) || 0,
      parseInt(limpo[2] + limpo[2], 16) || 0,
    ];
  }
  if (limpo.length === 6) {
    return [
      parseInt(limpo.substring(0, 2), 16) || 0,
      parseInt(limpo.substring(2, 4), 16) || 0,
      parseInt(limpo.substring(4, 6), 16) || 0,
    ];
  }
  return [10, 10, 10];
}

export function rgbParaHex(r: number, g: number, b: number): string {
  const canal = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${canal(r)}${canal(g)}${canal(b)}`;
}

/** Mistura uma cor com outra: fator 0 devolve a original, 1 devolve o alvo. */
export function misturar(hex: string, alvo: [number, number, number], fator: number): string {
  const [r, g, b] = hexParaRgb(hex);
  return rgbParaHex(r + (alvo[0] - r) * fator, g + (alvo[1] - g) * fator, b + (alvo[2] - b) * fator);
}

/**
 * Paleta do degradê animado do login, derivada da cor principal da loja.
 *
 * A regra antiga trocava QUALQUER cor escura por branco/cinza/preto, o que
 * apagava a identidade de marcas escuras (vinho, marinho, verde profundo) -
 * o login ficava sempre igual. Agora só uma cor praticamente acromática
 * (preto/cinza) cai na paleta neutra; as demais mantêm o matiz da marca,
 * com a base escurecida e um tom clareado para o brilho do degradê.
 */
export function calcularCoresDegradeLoja(corPrincipal?: string, corSecundaria?: string) {
  const corHex = (corPrincipal || '#0a0a0a').trim();
  const corNormalizada = corHex.startsWith('#') ? corHex : `#${corHex}`;
  const [r, g, b] = hexParaRgb(corNormalizada);

  // Luminância perceptual (fórmula WCAG / ITU-R BT.709)
  const luminancia = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const croma = Math.max(r, g, b) - Math.min(r, g, b);

  // Preto/cinza não tem matiz para refletir: mantém a paleta neutra clássica.
  if (croma < 16 && luminancia < 0.12) {
    return { color1: '#ffffff', color2: '#27272a', color3: '#09090b' };
  }

  // Base escura tingida da própria marca - nunca cinza.
  const color1 = misturar(corNormalizada, [0, 0, 0], 0.82);
  // Tom de brilho: clareia a marca o suficiente para aparecer no fundo escuro.
  const brilho = misturar(corNormalizada, [255, 255, 255], luminancia < 0.35 ? 0.5 : 0.18);
  const secundaria = corSecundaria?.trim();
  const color3 = secundaria ? (secundaria.startsWith('#') ? secundaria : `#${secundaria}`) : brilho;

  return { color1, color2: corNormalizada, color3 };
}
