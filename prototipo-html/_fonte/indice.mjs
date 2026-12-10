// Página de entrada do protótipo (index.html). É andaime de navegação, não tela do
// Figma: lista os seis pontos de partida e os desvios que no Figma só se alcançam
// pelo link do nó (docs/11-design/prototipos-e-fluxos.md, seções 3 e 6).
import { QUADROS } from './mapa.mjs';

const PONTOS = [
  ['J-01', 'J-01 Carla pede acesso ao ERP para três pessoas (portal)', '38:813', '05 Portal do Usuário', 24],
  ['J-01', 'J-01 etapa 5: Henrique aprova pelo Teams', '123:22751', '05 Portal do Usuário', 8],
  ['J-01', 'J-01 etapas 6 e 7: o pedido REQ0001024 no atendimento', '41:70', '06 Atendimento', 16],
  ['J-02', 'J-02 Rafael atende o INC0004512 com tarefa para Redes', '43:3109', '06 Atendimento', 35],
  ['J-03', 'J-03 Juliana aprova e acompanha a CHG0000412', '55:16119', '06 Atendimento', 24],
  ['J-04', 'J-04 Marcos configura o conector do Alertmanager', '83:11742', '07 Administração', 21],
];

// Desvios sem gatilho no quadro de origem (prototipos-e-fluxos.md, seção 6, item 1).
const SEM_GATILHO = ['39:5918', '75:10941', '75:11417', '122:14904', '123:23159', '145:37438', '114:61450', '114:60913', '114:62233', '142:58306', '83:14086', '126:22742'];

export function paginaIndice(gerados) {
  const link = (no) => {
    const q = QUADROS[no];
    const texto = `${q.tela} ${q.nome}`;
    return gerados.has(no) ? `<a href="telas/${q.arquivo}">${texto}</a>` : `<span>${texto} (ainda sem HTML)</span>`;
  };
  const pontos = PONTOS.map(([j, nome, no, pagina, n]) => `<tr><td>${j}</td><td>${nome}</td><td>${link(no)}</td><td>${pagina}</td><td>${n}</td></tr>`).join('\n');
  const desvios = SEM_GATILHO.map((no) => `<li>${link(no)} <span class="t-legenda c-secundario">(nó ${no})</span></li>`).join('\n');
  const todos = Object.entries(QUADROS).map(([no, q]) => `<li>${link(no)} <span class="t-legenda c-secundario">(página ${q.pagina}, nó ${no})</span></li>`).join('\n');
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Protótipo HTML do FeedSM: pontos de partida</title>
<link rel="icon" href="assets/marca/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/tema.css">
<link rel="stylesheet" href="assets/feedsm.css">
<script src="assets/prototipo.js"></script>
<style>
  .indice { max-width: 960px; margin: 0 auto; padding: 40px 24px; display: flex; flex-direction: column; gap: 24px; }
  .indice table { width: 100%; }
  .indice td, .indice th { text-align: left; padding: 8px; border-bottom: 1px solid var(--borda-sutil); vertical-align: top; }
  .indice ul { display: flex; flex-direction: column; gap: 4px; }
</style>
</head>
<body>
<main class="indice" id="conteudo">
  <img src="assets/marca/logotipo-horizontal.svg" width="101" height="24" alt="FeedSM" class="logo-claro"><img src="assets/marca/logotipo-horizontal-negativo.svg" width="101" height="24" alt="FeedSM" class="logo-escuro">
  <h1 class="t-titulo-2">Protótipo HTML do FeedSM</h1>
  <p class="t-corpo-g c-secundario">Página de apoio, fora do Figma. Cada link abre um quadro de 1280 px do arquivo Figma convertido em HTML. Para o modo escuro, acrescente <code>?tema=escuro</code> ao endereço.</p>
  <section class="col g-3" aria-labelledby="pontos"><h2 id="pontos" class="t-titulo-3">Pontos de partida dos protótipos</h2>
  <table><thead><tr><th>Jornada</th><th>Ponto de partida no Figma</th><th>Primeiro quadro</th><th>Página</th><th>Interações</th></tr></thead><tbody>
${pontos}
  </tbody></table></section>
  <section class="col g-3" aria-labelledby="desvios"><h2 id="desvios" class="t-titulo-3">Desvios sem gatilho no quadro de origem</h2>
  <p class="t-corpo-m c-secundario">No Figma, estes quadros só se alcançam pelo link do nó no diagrama da página 09.</p>
  <ul>${desvios}</ul></section>
  <section class="col g-3" aria-labelledby="todos"><h2 id="todos" class="t-titulo-3">Todos os quadros convertidos</h2><ul>${todos}</ul></section>
</main>
</body>
</html>
`;
}
