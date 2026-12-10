// Gera o protótipo HTML estático do FeedSM a partir das fontes em _fonte/.
// Uso, na raiz do repositório: node prototipo-html/_fonte/gerar.mjs
// Sem dependência externa: só módulos do Node.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUADROS } from './mapa.mjs';
import { gerarTema } from './tema.mjs';
import { paginaIndice } from './indice.mjs';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..');
const repo = join(raiz, '..');

const modulos = ['portal', 'atendimento', 'mudancas', 'administracao'];
const telas = {};
for (const m of modulos) {
  let mod;
  try { mod = await import(`./telas/${m}.mjs`); } catch (e) { if (e.code === 'ERR_MODULE_NOT_FOUND') continue; throw e; }
  Object.assign(telas, mod.TELAS);
}

writeFileSync(join(raiz, 'assets', 'tema.css'), gerarTema(join(repo, 'docs', '11-design', 'handoff.md')));
mkdirSync(join(raiz, 'telas'), { recursive: true });

let feitos = 0;
const faltam = [];
for (const [no, q] of Object.entries(QUADROS)) {
  const gerar = telas[no];
  if (!gerar) { faltam.push(`${q.tela} ${no}`); continue; }
  writeFileSync(join(raiz, 'telas', q.arquivo), gerar({ no, ...q }));
  feitos += 1;
}
writeFileSync(join(raiz, 'index.html'), paginaIndice(new Set(Object.keys(telas))));
process.stdout.write(`Quadros gerados: ${feitos} de ${Object.keys(QUADROS).length}\n`);
if (faltam.length) process.stdout.write(`Sem fonte ainda: ${faltam.join(', ')}\n`);
