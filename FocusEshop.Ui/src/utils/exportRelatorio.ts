import { useSistemaStore } from '../store/sistemaStore';
import { midiaUrl } from './imageUrl';

export interface ExportSection {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  summary?: { label: string; value: string }[];
}

export interface ExportSheet {
  name: string;
  headers: string[];
  rows: (string | number)[][];
}

const BRAND = 'Focus';

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function hexParaRgb(hex: string): [number, number, number] {
  const limpo = (hex || '#5500b2').replace('#', '').trim();
  const v = parseInt(limpo.length === 3 ? limpo.split('').map(c => c + c).join('') : limpo, 16);
  if (Number.isNaN(v)) return [85, 0, 178];
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function misturarHex(hex: string, alvo: string, pct: number): string {
  const a = hexParaRgb(hex);
  const b = hexParaRgb(alvo);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * pct));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

function escaparHtml(valor: unknown): string {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Monta o documento HTML do relatório com a identidade da loja.
 *
 * HTML (e não jsPDF) porque aqui o logo pode ser SVG, as fontes da marca
 * carregam de verdade e o layout usa CSS - o navegador imprime em PDF pelo
 * diálogo nativo ("Salvar como PDF").
 */
function montarHtmlRelatorio(sections: ExportSection[], fileName: string): string {
  const config = useSistemaStore.getState().config;
  const cor = config.corPrincipal || '#5500b2';
  const corClara = misturarHex(cor, '#ffffff', 0.92);
  const corTexto = '#1a1a1a';
  const corCinza = '#6b7280';
  const corBorda = '#e5e7eb';
  const serifada = ['classica', 'serifa'].includes(config.fonte);
  const fonteTitulo = serifada ? "'Playfair Display', Georgia, serif" : "'Montserrat', 'Segoe UI', sans-serif";
  const logo = midiaUrl(config.logoUrl);
  const gerado = new Date().toLocaleString('pt-BR');
  const nome = config.nomeEmpresa || BRAND;

  const secoes = sections.map(sec => {
    // Colunas numéricas (todas as células preenchidas são números) alinham à direita.
    const numerica = sec.headers.map((_h, i) => {
      const valores = sec.rows.map(r => r[i]).filter(v => v !== '' && v != null);
      return valores.length > 0 && valores.every(v => typeof v === 'number');
    });

    const cabecalho = sec.headers.map((h, i) => `<th class="${numerica[i] ? 'num' : ''}">${escaparHtml(h)}</th>`).join('');
    const linhas = sec.rows.map(row =>
      `<tr>${row.map((celula, i) => `<td class="${numerica[i] ? 'num' : ''}">${escaparHtml(celula)}</td>`).join('')}</tr>`
    ).join('');

    const resumo = sec.summary && sec.summary.length > 0
      ? `<div class="resumo">
          <h3>Resumo</h3>
          ${sec.summary.map(s => `<div class="linha"><span>${escaparHtml(s.label)}</span><strong>${escaparHtml(s.value)}</strong></div>`).join('')}
        </div>`
      : '';

    return `<section class="secao">
      <h2>${escaparHtml(sec.title)}</h2>
      <table>
        <thead><tr>${cabecalho}</tr></thead>
        <tbody>${linhas || `<tr><td colspan="${sec.headers.length}" class="vazio">Nenhum registro.</td></tr>`}</tbody>
      </table>
      ${resumo}
    </section>`;
  }).join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${escaparHtml(fileName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Montserrat:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  :root { --marca: ${cor}; --marca-clara: ${corClara}; --texto: ${corTexto}; --cinza: ${corCinza}; --borda: ${corBorda}; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @page { size: A4 portrait; margin: 14mm 12mm 16mm; }
  body { margin: 0; color: var(--texto); font-family: 'Montserrat', 'Segoe UI', sans-serif; font-size: 10.5px; }
  .documento { max-width: 186mm; margin: 0 auto; }

  header.marca { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; border-bottom: 2.5px solid var(--marca); }
  header.marca img { height: 34px; max-width: 160px; object-fit: contain; }
  header.marca .nome { font-family: ${fonteTitulo}; font-size: 22px; font-weight: 700; color: var(--marca); line-height: 1.1; }
  header.marca .slogan { color: var(--cinza); font-size: 9px; letter-spacing: .08em; text-transform: uppercase; }
  header.marca .info { margin-left: auto; text-align: right; color: var(--cinza); font-size: 9px; line-height: 1.5; }
  .halftone { height: 8px; margin: 6px 0 18px; background-image: radial-gradient(var(--marca) 1px, transparent 1px); background-size: 8px 8px; opacity: .3; }

  .secao + .secao { break-before: page; }
  h2 { font-family: ${fonteTitulo}; color: var(--marca); font-size: 15px; margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: var(--marca); color: #fff; text-align: left; padding: 6px 8px; font-size: 8.5px; text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }
  td { padding: 6px 8px; border-bottom: 1px solid var(--borda); font-size: 9.5px; }
  tbody tr:nth-child(even) { background: var(--marca-clara); }
  tr { break-inside: avoid; }
  .num { text-align: right; }
  .vazio { text-align: center; color: var(--cinza); padding: 18px; }

  .resumo { margin-top: 14px; border-left: 3px solid var(--marca); background: var(--marca-clara); border-radius: 6px; padding: 10px 14px; }
  .resumo h3 { margin: 0 0 6px; color: var(--marca); font-size: 9px; text-transform: uppercase; letter-spacing: .1em; }
  .resumo .linha { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; font-size: 10px; }

  footer.rodape { margin-top: 20px; border-top: 1px solid var(--borda); padding-top: 6px; color: var(--cinza); font-size: 8.5px; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="documento">
    <header class="marca">
      ${logo ? `<img src="${escaparHtml(logo)}" alt="${escaparHtml(nome)}" />` : ''}
      <div>
        <div class="nome">${escaparHtml(nome)}</div>
        ${config.slogan ? `<div class="slogan">${escaparHtml(config.slogan)}</div>` : ''}
      </div>
      <div class="info">Gerado em ${escaparHtml(gerado)}<br />Focus E-shop · Relatórios</div>
    </header>
    <div class="halftone"></div>
    ${secoes}
    <footer class="rodape">
      <span>${escaparHtml(nome)} · ${new Date().getFullYear()}</span>
      <span>Focus E-shop · Tecnologia sob medida</span>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Gera o PDF do relatório e baixa direto (sem diálogo de impressão).
 *
 * O documento HTML estilizado é renderizado num iframe oculto, rasterizado
 * com html2canvas e fatiado em páginas A4 no jsPDF. A quebra de página é
 * alinhada ao início das seções, para não cortar um relatório no meio.
 */
export async function exportPdf(sections: ExportSection[], fileName: string) {
  const html = montarHtmlRelatorio(sections, fileName.replace(/\.pdf$/i, ''));

  // Largura de uma folha A4 a 96 dpi: o HTML é diagramado nesse tamanho.
  const larguraA4 = 794;
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = `position:fixed;left:-10000px;top:0;width:${larguraA4}px;height:1123px;border:0;`;
  const carregou = new Promise<void>(resolve => { iframe.onload = () => resolve(); });
  iframe.srcdoc = html;
  document.body.appendChild(iframe);

  try {
    await carregou;
    const docIframe = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!docIframe || !win) return;

    try {
      await (docIframe as Document & { fonts?: FontFaceSet }).fonts?.ready;
    } catch { /* segue com as fontes de fallback */ }

    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
      import('html2canvas'),
      import('jspdf'),
    ]);

    const canvas = await html2canvas(docIframe.body, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: larguraA4,
      width: larguraA4,
    });

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const pxPorPagina = Math.floor(canvas.width * (pageH / pageW));

    // Início de cada seção no canvas (escala = canvas / CSS px).
    const escala = canvas.width / larguraA4;
    const iniciosSecoes = [...docIframe.querySelectorAll('.secao')]
      .map(el => (el.getBoundingClientRect().top + win.scrollY) * escala)
      .filter(o => o > 0);

    // Planeja as fatias: quando uma seção começaria no meio da página,
    // antecipa o corte para ela (a página anterior fica com um pouco de branco).
    const cortes: number[] = [0];
    while (cortes[cortes.length - 1] < canvas.height) {
      const atual = cortes[cortes.length - 1];
      let proximo = atual + pxPorPagina;
      const secaoDentro = iniciosSecoes.find(o => o > atual + 1 && o < proximo);
      if (secaoDentro) proximo = secaoDentro;
      cortes.push(Math.min(proximo, canvas.height));
    }

    for (let i = 0; i < cortes.length - 1; i++) {
      const inicio = Math.round(cortes[i]);
      const altura = Math.round(cortes[i + 1] - cortes[i]);
      if (altura <= 0) continue;

      const pagina = document.createElement('canvas');
      pagina.width = canvas.width;
      pagina.height = altura;
      const ctx = pagina.getContext('2d');
      if (!ctx) continue;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, pagina.width, pagina.height);
      ctx.drawImage(canvas, 0, inicio, canvas.width, altura, 0, 0, canvas.width, altura);

      if (i > 0) pdf.addPage();
      pdf.addImage(pagina.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, (altura * pageW) / canvas.width);
    }

    pdf.save(fileName);
  } finally {
    iframe.remove();
  }
}

export async function exportXlsx(sheets: ExportSheet[], fileName: string) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([sheet.headers, ...sheet.rows.map(r => r.map(c => (typeof c === 'number' ? c : String(c))))]);
    // Largura por coluna acompanha o maior conteúdo (a versão community do
    // SheetJS não aplica cor/estilo, então a legibilidade vem da largura).
    ws['!cols'] = sheet.headers.map((h, i) => {
      const maior = Math.max(String(h).length, ...sheet.rows.map(r => String(r[i] ?? '').length));
      return { wch: Math.min(Math.max(maior + 2, 10), 40) };
    });
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31));
  }
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  download(new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
}
