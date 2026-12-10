// Captura os quadros HTML com o Playwright (pré-instalado no ambiente, não é
// dependência do projeto) e compara com as capturas do Figma, quando existirem.
// Uso: node prototipo-html/_fonte/capturar.mjs <pasta-de-saida> [largura] [tema] [filtro]
//   pasta-de-saida: onde gravar html-<arquivo>.png e resultado.json
//   largura: 1280 (padrão) ou 360; tema: claro (padrão) ou escuro
//   As capturas do Figma, quando houver, ficam em <pasta-de-saida>/figma-<nó com hífen>.png
// Saída: por quadro, altura do HTML, altura do Figma, porcentagem de pixels diferentes
// (diferença por canal acima de 48 em 255, na área comum), a mesma porcentagem só no
// recorte do diálogo (1280 px, quadros com diálogo) e o texto visível do HTML.
import { createRequire } from 'node:module';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { QUADROS } from './mapa.mjs';

// Caixa do diálogo nos quadros de 1280 do Figma (x, y, largura, altura, lidos pelo
// Plugin API, só leitura). Com ela a comparação também mede só o recorte do diálogo,
// sem a posição dele na janela (P-081).
const DIALOGO_FIGMA = {
  '45:13800': [400, 277, 480, 418], '122:14439': [320, 96, 640, 726], '122:14904': [320, 96, 640, 808],
  '114:60706': [360, 96, 560, 490], '114:60913': [360, 96, 560, 490], '114:61450': [360, 96, 560, 482],
  '114:62023': [360, 96, 560, 664], '114:62233': [360, 96, 560, 730], '145:37438': [320, 151, 640, 740],
  '145:37592': [320, 151, 640, 740], '142:57853': [360, 269, 560, 750], '142:58306': [360, 279, 560, 714],
  '143:35810': [360, 313, 560, 646], '143:36260': [360, 323, 560, 626], '83:14333': [320, 195, 640, 616],
  '126:23044': [300, 96, 680, 392],
};

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const [saida, larguraArg, temaArg, filtro] = process.argv.slice(2);
if (!saida) throw new Error('Informe a pasta de saída.');
const largura = Number(larguraArg || 1280);
const tema = temaArg || 'claro';
mkdirSync(saida, { recursive: true });

const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: largura, height: 800 } });
const resultado = {};

for (const [no, q] of Object.entries(QUADROS)) {
  if (filtro && !q.arquivo.includes(filtro) && no !== filtro) continue;
  const arquivo = join(raiz, 'telas', q.arquivo);
  if (!existsSync(arquivo)) continue;
  const url = pathToFileURL(arquivo).href + (tema === 'escuro' ? '?tema=escuro' : '');
  await pagina.goto(url);
  await pagina.evaluate(() => document.fonts.ready);
  // O diálogo aberto e o foco no h1 não devem mudar a captura: tira o foco.
  await pagina.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
  const sufixo = `${q.arquivo.replace('.html', '')}-${largura}${tema === 'escuro' ? '-escuro' : ''}`;
  const pngHtml = join(saida, `html-${sufixo}.png`);
  // Com diálogo aberto, o diálogo nativo centra na janela e o véu cobre só a janela:
  // a captura fica na janela de 800 px de altura, o que a pessoa vê ao abrir.
  const comDialogo = await pagina.evaluate(() => !!document.querySelector('dialog[open]'));
  // Se há captura do Figma, a janela toma a altura do quadro: o diálogo centra no
  // mesmo lugar que no Figma (altura lida do cabeçalho IHDR do PNG).
  const pngFigmaDialogo = join(saida, `figma-${no.replace(':', '-')}${largura !== 1280 ? '-' + largura : ''}${tema === 'escuro' ? '-escuro' : ''}.png`);
  if (comDialogo && existsSync(pngFigmaDialogo)) {
    const alturaQuadro = readFileSync(pngFigmaDialogo).readUInt32BE(20);
    await pagina.setViewportSize({ width: largura, height: alturaQuadro });
  }
  await pagina.screenshot({ path: pngHtml, fullPage: !comDialogo });
  const caixaHtml = comDialogo ? await pagina.evaluate(() => { const r = document.querySelector('dialog[open]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }) : null;
  await pagina.setViewportSize({ width: largura, height: 800 });
  const info = await pagina.evaluate(() => {
    const textos = [];
    const andar = (el) => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3) { const t = n.textContent.replace(/\s+/g, ' ').trim(); if (t) textos.push(t); }
        else if (n.nodeType === 1) {
          const s = getComputedStyle(n);
          if (s.display === 'none' || s.visibility === 'hidden' || n.classList.contains('visualmente-oculto') || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') continue;
          if ((n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') && (n.value || n.placeholder)) textos.push(n.value || n.placeholder);
          andar(n);
        }
      }
    };
    andar(document.body);
    return { altura: document.documentElement.scrollHeight, textos };
  });
  const r = { no, tela: q.tela, arquivo: q.arquivo, largura, tema, alturaHtml: info.altura, textos: info.textos };
  const pngFigma = join(saida, `figma-${no.replace(':', '-')}${largura !== 1280 ? '-' + largura : ''}${tema === 'escuro' ? '-escuro' : ''}.png`);
  if (existsSync(pngFigma)) {
    const a = readFileSync(pngHtml).toString('base64');
    const b = readFileSync(pngFigma).toString('base64');
    const caixaFigma = largura === 1280 && caixaHtml ? DIALOGO_FIGMA[no] : null;
    const cmp = await pagina.evaluate(async ([a64, b64, ca, cb]) => {
      const carregar = (s) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = 'data:image/png;base64,' + s; });
      const [ia, ib] = await Promise.all([carregar(a64), carregar(b64)]);
      // Compara a área comum dos recortes (x, y) de cada imagem.
      const comparar = (xa, ya, xb, yb, w, h) => {
        const ler = (img, x0, y0) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, -x0, -y0); return x.getImageData(0, 0, w, h).data; };
        const da = ler(ia, xa, ya); const db = ler(ib, xb, yb);
        let dif = 0;
        for (let i = 0; i < da.length; i += 4) {
          if (Math.abs(da[i] - db[i]) > 48 || Math.abs(da[i + 1] - db[i + 1]) > 48 || Math.abs(da[i + 2] - db[i + 2]) > 48) dif += 1;
        }
        return Math.round((dif / (w * h)) * 10000) / 100;
      };
      const r = { larguraFigma: ib.width, alturaFigma: ib.height, pixelsDiferentes: comparar(0, 0, 0, 0, Math.min(ia.width, ib.width), Math.min(ia.height, ib.height)) };
      if (ca && cb) r.pixelsDiferentesDialogo = comparar(ca[0], ca[1], cb[0], cb[1], Math.min(ca[2], cb[2]), Math.min(ca[3], cb[3]));
      return r;
    }, [a, b, caixaHtml, caixaFigma]);
    Object.assign(r, cmp);
  }
  resultado[no] = r;
  process.stdout.write(`${q.tela} ${no} ${q.arquivo}: altura ${r.alturaHtml}${r.alturaFigma ? ` (Figma ${r.alturaFigma}), ${r.pixelsDiferentes}% de pixels diferentes` : ''}${r.pixelsDiferentesDialogo !== undefined ? `; só o diálogo, ${r.pixelsDiferentesDialogo}%` : ''}\n`);
}
writeFileSync(join(saida, `resultado-${largura}-${tema}.json`), JSON.stringify(resultado, null, 1));
await navegador.close();
