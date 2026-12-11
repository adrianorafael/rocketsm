// Mede rolagem lateral e conteúdo fora da própria caixa (PEND-081 e PEND-097), com o
// Playwright pré-instalado no ambiente (não é dependência do projeto).
// Uso: node prototipo-html/_fonte/transbordo.mjs [larguras] [temas] [filtro]
//   larguras: lista com vírgula (padrão: 360,767,768,815,900,1023,1024,1279,1280,1300,1366,1440)
//   temas: claro, escuro ou os dois com vírgula (padrão: claro,escuro)
//   filtro: trecho do nome do arquivo, para medir só algumas telas
// Duas medidas por arquivo e largura:
//   1. o scrollWidth do documento passa da janela (rolagem lateral);
//   2. para cada caixa com borda visível e sem rolagem nem corte próprios, um descendente
//      visível, ou o texto dele, passa mais de 1 px de algum lado da caixa. A medida 1 não
//      vê este caso: o aviso do editor saía do tracejado sem a página rolar.
// Sai com código 1 quando acha algum caso.
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const telas = join(dirname(fileURLToPath(import.meta.url)), '..', 'telas');
const larguras = (process.argv[2] || '360,767,768,815,900,1023,1024,1279,1280,1300,1366,1440').split(',').map(Number);
const temas = (process.argv[3] || 'claro,escuro').split(',');
const filtro = process.argv[4] || '';
const arquivos = readdirSync(telas).filter((f) => f.endsWith('.html') && f.includes(filtro));

// Roda na página: devolve as caixas de onde algo sai.
function medirCaixas() {
  const casos = [];
  const visivel = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || cs.clip !== 'auto' || cs.clipPath !== 'none') return false;
    const q = el.getBoundingClientRect();
    return q.width >= 2 && q.height >= 2;
  };
  const corta = (s) => s.overflowX !== 'visible' || s.overflowY !== 'visible' || s.clip !== 'auto';
  const nome = (el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
  const fora = (R, q) => Math.max(R.left - q.left, q.right - R.right, R.top - q.top, q.bottom - R.bottom);
  // Entre a caixa e o descendente, nada pode rolar, cortar ou sair do fluxo.
  const livre = (d, c) => {
    for (let x = d.parentElement; x && x !== c; x = x.parentElement) {
      const s = getComputedStyle(x);
      if (corta(s) || s.position === 'absolute' || s.position === 'fixed') return false;
    }
    return true;
  };
  for (const c of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(c);
    if (corta(cs) || !visivel(c) || c.closest('[hidden],dialog:not([open])')) continue;
    const borda = ['Top', 'Right', 'Bottom', 'Left'].some((l) => parseFloat(cs[`border${l}Width`]) > 0 && cs[`border${l}Style`] !== 'none');
    if (!borda) continue;
    const R = c.getBoundingClientRect();
    let achou = '';
    for (const d of c.querySelectorAll('*')) {
      const ds = getComputedStyle(d);
      if (ds.position === 'absolute' || ds.position === 'fixed' || !visivel(d) || !livre(d, c)) continue;
      const f = fora(R, d.getBoundingClientRect());
      if (f > 1) { achou = `${nome(d)} sai ${Math.round(f)} px`; break; }
    }
    if (!achou) {
      const tw = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      for (let t = tw.nextNode(); t; t = tw.nextNode()) {
        const pai = t.parentElement;
        if (!t.textContent.trim() || !visivel(pai) || (pai !== c && !livre(pai, c))) continue;
        const pcs = getComputedStyle(pai);
        if (pai !== c && (corta(pcs) || pcs.position === 'absolute' || pcs.position === 'fixed')) continue;
        const rg = document.createRange();
        rg.selectNodeContents(t);
        const q = rg.getBoundingClientRect();
        if (q.width < 1) continue;
        const f = fora(R, q);
        if (f > 1) { achou = `texto "${t.textContent.trim().slice(0, 30)}" sai ${Math.round(f)} px`; break; }
      }
    }
    if (achou) casos.push(`${achou} de ${nome(c)}`);
  }
  return casos;
}

const navegador = await chromium.launch();
let total = 0;
for (const tema of temas) {
  for (const largura of larguras) {
    const pagina = await navegador.newPage({ viewport: { width: largura, height: 900 }, colorScheme: tema === 'escuro' ? 'dark' : 'light' });
    const casos = [];
    for (const arquivo of arquivos) {
      await pagina.goto(pathToFileURL(join(telas, arquivo)).href);
      const sw = await pagina.evaluate(() => document.documentElement.scrollWidth);
      if (sw > largura) casos.push(`${arquivo}: rolagem lateral, scrollWidth ${sw}`);
      for (const c of await pagina.evaluate(medirCaixas)) casos.push(`${arquivo}: ${c}`);
    }
    total += casos.length;
    process.stdout.write(`${tema} ${largura}: ${casos.length}\n${casos.map((c) => `  ${c}\n`).join('')}`);
    await pagina.close();
  }
}
await navegador.close();
process.stdout.write(`${arquivos.length} arquivos, ${larguras.length} larguras, ${temas.length} temas: ${total} casos\n`);
process.exitCode = total ? 1 : 0;
