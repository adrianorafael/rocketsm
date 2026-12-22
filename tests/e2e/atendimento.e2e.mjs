// e2e do console do atendimento (spec 0023, CT-Q10 a CT-Q15, CT-Q17 e CT-Q18).
//
// Chamado por tests/e2e/portal.e2e.mjs, que sobe o Supabase falso, o build e
// o navegador e passa os auxiliares (este arquivo não roda sozinho). Em cada
// variante (1280 e 360, claro e escuro): a TELA-100 (indicadores, blocos, a
// nota do atraso do "em risco" e um bloco com erro sem derrubar os outros), a
// TELA-101 (ordem, filtros pela URL e fichas, ordenação com `aria-sort`,
// "Carregar mais 50", sem resultados, erro, fora do grupo; cartões a 360 px) e
// a TELA-106 (cada aba e cada diálogo aberto), com axe, alvos de 44 px,
// rolagem, CSP e nenhum erro da página. Só na primeira variante, os fluxos:
// editor nos dois destinos com `Ctrl` + `Enter`, assumir e "Já assumido por",
// classificar, conflito de versão, espera com a pergunta que não saiu,
// resolução bloqueada e com a categoria gravada e a resolução que falhou,
// reabrir, cancelar com erro mantendo o texto, nova tarefa com erro do grupo
// e atribuir para outro grupo (a volta para a fila). A sonda de status
// (CT-Q15) confere o 403, o 404 e o 308 com `maxRedirects: 0`.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JOANA, OTAVIO, RAFAELA } from './atendimento-falso.mjs';
import { USUARIO } from './supabase-falso.mjs';

const agoraS = () => Math.floor(Date.now() / 1000);

async function abrirComo(navegador, supabase, variante, APP, sub) {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(sub, 'aal1', 'password', agoraS()), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(`${page.url()} ${String(e).slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`${page.url()} console: ${m.text().slice(0, 200)}`); });
  if (process.env.E2E_DEPURAR) {
    page.on('console', (m) => process.stdout.write(`  console: ${m.type()} ${m.text().slice(0, 300)}\n`));
    page.on('response', (r) => { if (r.request().method() === 'POST') process.stdout.write(`  <- ${r.status()} ${r.url()}\n`); });
  }
  return { contexto, page, erros };
}

/** Roda um fluxo; uma exceção vira uma verificação que falhou, sem derrubar os seguintes. */
async function fluxo(a, nome, f) {
  try {
    await f();
  } catch (e) {
    a.conferir(false, `${nome}: ${String(e?.message ?? e).split('\n')[0]}`);
  }
}

/**
 * O corpo de uma resposta sem o que muda a cada pedido (CT-Q15). O streaming
 * do RSC numera as linhas do payload na ordem em que ficam prontas e corta o
 * payload em blocos `self.__next_f.push` em pontos que variam (R0231-08):
 * junta os blocos ANTES de separar as linhas, e compara as linhas sem o
 * nonce e sem a numeração, em ordem.
 */
function corpoNormalizado(texto, numero) {
  let payload = '';
  const html = texto.replace(/<script[^>]*>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g, (_todo, bloco) => {
    payload += bloco;
    return '';
  });
  return `${html}\n${payload}`.replace(/nonce="[^"]*"/g, '').replace(/\\"nonce\\":\\"[^\\"]*\\"/g, '')
    .replace(/nonce-[A-Za-z0-9+/=]+/g, '').replaceAll(numero, 'NUMERO')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g, 'ID')
    .replace(/\$L[0-9a-f]+/g, '$L').split(/\\n|\n/).map((l) => l.replace(/^[0-9a-f]+:/, '')).sort().join('\n');
}

/**
 * CT-Q15: status e corpo, sem seguir redirecionamentos.
 *
 * @param {any} navegador
 * @param {any} supabase
 * @param {{ APP: string, conferir: Function, escrever: Function }} a
 */
export async function sondaDoAtendimento(navegador, supabase, a) {
  const { APP, conferir, escrever } = a;
  supabase.reiniciar();
  escrever('\n== atendimento: status (CT-Q15) ==');
  const variante = { largura: 1280, tema: 'light' };
  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO);
  for (const caminho of ['/atendimento', '/filas/do-meu-grupo', '/filas/atribuidos-a-mim', '/filas/grupos/31', '/incidentes/INC0004512', '/registros/INC0004512', '/requisicoes/RITM0001311']) {
    const r = await carla.contexto.request.get(`${APP}${caminho}`, { maxRedirects: 0 });
    conferir(r.status() === 403, `quem não atende recebe 403 em ${caminho} (${r.status()})`);
  }
  const raiz = await carla.contexto.request.get(`${APP}/`, { maxRedirects: 0 });
  conferir(raiz.status() === 307 && raiz.headers().location === '/portais/ti', `a solicitante segue para o portal em / (${raiz.status()} ${raiz.headers().location})`);
  await carla.contexto.close();

  const rafa = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const pedir = (caminho) => rafa.contexto.request.get(`${APP}${caminho}`, { maxRedirects: 0 });
  const inicio = await pedir('/');
  conferir(inicio.status() === 307 && inicio.headers().location === '/atendimento', `o atendente vai ao console em / (${inicio.status()} ${inicio.headers().location})`);
  const filas = await pedir('/filas');
  conferir([307, 308].includes(filas.status()) && filas.headers().location === '/filas/do-meu-grupo', `/filas vai à fila do grupo (${filas.status()} ${filas.headers().location})`);
  for (const [de, para] of [
    ['/incidentes/inc0004512', '/incidentes/INC0004512'],
    ['/registros/INC0004512', '/incidentes/INC0004512'],
    ['/registros/inc0004512', '/incidentes/INC0004512'],
    ['/registros/RITM0001311', '/requisicoes/RITM0001311'],
    ['/registros/SCTASK0002047', '/tarefas/SCTASK0002047'],
  ]) {
    const r = await pedir(de);
    conferir(r.status() === 308 && r.headers().location === para, `${de} dá 308 para ${para} (${r.status()} ${r.headers().location})`);
  }
  // 404: o registro que a pessoa não vê e o número que não existe saem iguais (SD-010), também o grupo inativo.
  // Controle do normalizador: o corte em blocos não conta, e o conteúdo diferente continua diferente.
  const bloco = (t) => `<script nonce="x">self.__next_f.push([1,"${t}"])</script>`;
  const inteiro = corpoNormalizado(bloco('1:um\\n2:dois\\n'), 'N');
  conferir(inteiro === corpoNormalizado(`${bloco('1:um\\n2:do')}${bloco('is\\n')}`, 'N'), 'CT-Q15: o mesmo payload cortado em outro ponto é igual');
  conferir(inteiro !== corpoNormalizado(bloco('1:um\\n2:tres\\n'), 'N'), 'CT-Q15: payload diferente continua diferente');
  // Várias vezes: o ponto do corte muda de um pedido para outro.
  let invisivel; let inexistente; let corpoA = ''; let corpoB = '';
  for (let n = 0; n < 8 && corpoA === corpoB; n += 1) {
    invisivel = await pedir('/incidentes/INC0004600');
    inexistente = await pedir('/incidentes/INC9999999');
    corpoA = corpoNormalizado(await invisivel.text(), 'INC0004600');
    corpoB = corpoNormalizado(await inexistente.text(), 'INC9999999');
  }
  conferir(invisivel.status() === 404 && inexistente.status() === 404, `404 do registro invisível e do inexistente (${invisivel.status()} ${inexistente.status()})`);
  conferir(corpoA === corpoB, 'o 404 do registro invisível tem o mesmo corpo do inexistente');
  if (corpoA !== corpoB && process.env.E2E_CAPTURAS) {
    writeFileSync(join(process.env.E2E_CAPTURAS, 'atd-404-invisivel.html'), corpoA);
    writeFileSync(join(process.env.E2E_CAPTURAS, 'atd-404-inexistente.html'), corpoB);
  }
  const ignorar = ['date', 'x-feedsm-correlacao', 'content-security-policy', 'x-nextjs-cache', 'content-length', 'set-cookie', 'etag'];
  const cabecalhos = (r) => JSON.stringify(Object.entries(r.headers()).filter(([k]) => !ignorar.includes(k)).map(([k, x]) => [k, x.replace(/nonce="[^"]*"/g, '')]).sort());
  conferir(cabecalhos(invisivel) === cabecalhos(inexistente), `o 404 do registro invisível tem os mesmos cabeçalhos (${cabecalhos(invisivel)} | ${cabecalhos(inexistente)})`);
  for (const caminho of ['/incidentes/RITM0001311', '/incidentes/INC12', '/filas/grupos/33', '/filas/grupos/031', '/filas/grupos/999']) {
    const r = await pedir(caminho);
    conferir(r.status() === 404, `${caminho} dá 404 (${r.status()})`);
  }
  // R0231-03: o 404 do console tem um só <main>, o título e a volta para a fila.
  const pagina = await rafa.contexto.newPage();
  await pagina.goto(`${APP}/incidentes/INC9999999`, { waitUntil: 'load' });
  await pagina.getByRole('heading', { level: 1, name: 'Página não encontrada' }).waitFor({ timeout: 5000 }).catch(() => {});
  const principais = await pagina.locator('main').count();
  conferir(principais === 1, `o 404 do console tem um só <main> (${principais})`);
  const volta = await pagina.getByRole('link', { name: 'Voltar para a fila' }).getAttribute('href', { timeout: 5000 }).catch(() => null);
  conferir(volta === '/filas/do-meu-grupo', `o 404 do console volta para a fila (${volta})`);
  // R0231-02: solicitante de um incidente de outro grupo vai ao portal, não ao console.
  supabase.atendimento.registro('INC0004600').solicitante_id = RAFAELA;
  await pagina.goto(`${APP}/incidentes/INC0004600`, { waitUntil: 'load' });
  const portal = await pagina.getByRole('link', { name: 'Ver no portal' }).getAttribute('href', { timeout: 5000 }).catch(() => null);
  conferir(portal === '/portais/ti', `quem só é solicitante tem o link do portal (${portal})`);
  supabase.reiniciar();
  await rafa.contexto.close();
}

/**
 * Percorre o console numa variante.
 *
 * @param {any} navegador
 * @param {any} supabase
 * @param {{ nome: string, largura: number, tema: string }} variante
 * @param {{ APP: string, conferir: Function, visivel: Function, inspecionar: Function, escrever: Function }} a
 * @param {boolean} fluxos
 */
export async function percorrerAtendimento(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  escrever(`\n== atendimento ${variante.nome} ==`);
  const { contexto, page, erros } = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const v = variante.nome;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const atd = supabase.atendimento;

  // CT-Q10 e CT-Q18: TELA-100.
  const resposta = await ir('/atendimento');
  const csp = resposta.headers()['content-security-policy'] ?? '';
  conferir(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(csp), `${v}: TELA-100 com a CSP que bloqueia`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Seu dia, Rafaela' })), `${v}: TELA-100 com o título`);
  conferir(await visivel(page.getByText('1 registro vence na próxima hora')), `${v}: aviso do que vence na próxima hora`);
  conferir(await visivel(page.getByRole('link', { name: /Atribuídos a mim/ })), `${v}: indicador de atribuídos`);
  conferir(await visivel(page.getByText('Aprovações pendentes')), `${v}: indicador de aprovações`);
  const blocoRisco = page.locator('section', { has: page.getByRole('heading', { name: 'SLA em risco' }) });
  conferir(await visivel(blocoRisco.getByRole('link', { name: 'INC0004527' })), `${v}: o bloco "SLA em risco" mostra o INC0004527`);
  conferir(await visivel(blocoRisco.getByText('Atualizado a cada passada do agendador')), `${v}: a nota do atraso no bloco "SLA em risco" (CT-Q18)`);
  const blocoPrimeiro = page.locator('section', { has: page.getByRole('heading', { name: 'O que vence primeiro' }) });
  conferir(await blocoPrimeiro.getByRole('link').nth(1).textContent().catch(() => '') === 'INC0004514', `${v}: "O que vence primeiro" começa pelo vencido`);
  conferir(await visivel(page.locator('section', { has: page.getByRole('heading', { name: 'Minhas tarefas' }) }).getByRole('link', { name: 'SCTASK0002047' })), `${v}: bloco de tarefas`);
  await inspecionar(page, 'atd-100-visao-geral', variante);

  // Um bloco com erro, os outros inteiros (H9).
  atd.falharLeitura('fila:minhas_tarefas');
  await ir('/atendimento');
  conferir(await visivel(page.getByRole('heading', { name: 'Este bloco não carregou' })), `${v}: bloco com erro`);
  conferir(await page.getByRole('heading', { name: 'Este bloco não carregou' }).count() === 1, `${v}: só um bloco com erro`);
  conferir(await visivel(blocoRisco.getByRole('link', { name: 'INC0004527' })), `${v}: os outros blocos continuam`);
  await inspecionar(page, 'atd-100-bloco-erro', variante);
  atd.falharLeitura('fila:minhas_tarefas', false);

  // CT-Q11: TELA-101.
  await ir('/filas/do-meu-grupo');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Do meu grupo' })), `${v}: TELA-101 com o título`);
  conferir(await visivel(page.getByText(/Mostrando 50 de 1[0-9]{2} registros/)), `${v}: total da fila`);
  await inspecionar(page, 'atd-101-fila', variante);
  await page.getByRole('button', { name: 'Carregar mais 50' }).click();
  conferir(await visivel(page.getByText(/Mostrando 100 de/)), `${v}: "Carregar mais 50" traz a página seguinte`);
  if (variante.largura >= 768) {
    await page.getByRole('link', { name: 'Número' }).click();
    await page.waitForURL(/ordenar=numero/);
    conferir(await page.locator('th[aria-sort="ascending"]').filter({ hasText: 'Número' }).count() === 1, `${v}: ordenação com aria-sort`);
  }
  await ir('/filas/do-meu-grupo?prioridade=P1');
  conferir(await visivel(page.getByRole('link', { name: /INC0004514/ })), `${v}: filtro pela URL`);
  conferir(await visivel(page.getByText('Filtros ativos:')), `${v}: fichas dos filtros`);
  await inspecionar(page, 'atd-101-filtros', variante);
  await ir('/filas/do-meu-grupo?prioridade=P1&tipo=mudanca');
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhum registro com estes filtros' })), `${v}: sem resultados`);
  await inspecionar(page, 'atd-101-sem-resultados', variante);
  await ir('/filas/do-meu-grupo?responsavel=nenhum');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Sem responsável' })), `${v}: aba "Sem responsável"`);
  atd.falharLeitura('ler_fila_do_atendimento');
  await ir('/filas/atribuidos-a-mim');
  conferir(await visivel(page.getByRole('heading', { name: 'A fila não carregou' })), `${v}: erro da fila`);
  await inspecionar(page, 'atd-101-erro', variante);
  atd.falharLeitura('ler_fila_do_atendimento', false);
  await ir('/filas/grupos/32');
  conferir(await visivel(page.getByText('Você não faz parte deste grupo.')), `${v}: fila de outro grupo`);
  await inspecionar(page, 'atd-101-fora-do-grupo', variante);
  await ir('/filas/minhas-tarefas');
  conferir(await visivel(page.getByRole('link', { name: /SCTASK0002047/ })), `${v}: minhas tarefas`);

  // CT-Q12: TELA-106 com cada aba.
  await ir('/incidentes/INC0004512');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Impressora do 3º andar não imprime' })), `${v}: TELA-106 com o título`);
  conferir(await visivel(page.getByText('Fusor com defeito; abri a ITASK para a Infraestrutura.')), `${v}: nota privada na linha do tempo`);
  conferir(await visivel(page.getByText('Olá, Carla. Estamos olhando a impressora.')), `${v}: nota pública na linha do tempo`);
  conferir(await visivel(page.getByRole('button', { name: 'Carregar anteriores' })), `${v}: linha do tempo paginada`);
  await inspecionar(page, 'atd-106-atividade', variante);
  for (const aba of ['detalhes', 'tarefas', 'vinculos', 'sla']) {
    await ir(`/incidentes/INC0004512?aba=${aba}`);
    await inspecionar(page, `atd-106-${aba}`, variante);
  }
  conferir(await visivel(page.getByText('Por que esta definição')), `${v}: aba SLA`);
  await ir('/incidentes/INC0004512?aba=tarefas');
  conferir(await visivel(page.getByRole('link', { name: /ITASK0000733/ })), `${v}: aba Tarefas com a ITASK`);

  // Cada diálogo aberto (CT-Q13), com axe.
  await ir('/incidentes/INC0004527');
  await page.getByRole('button', { name: 'Mover para' }).click();
  await page.getByRole('menuitem', { name: /Em espera/ }).click();
  await page.getByRole('dialog').waitFor();
  await page.getByLabel('Outro').check();
  await inspecionar(page, 'atd-120-espera', variante);
  await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Cancelar incidente' }).click();
  await page.getByRole('dialog').waitFor();
  await inspecionar(page, 'atd-121-cancelar', variante);
  await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();
  await page.getByRole('button', { name: 'Atribuir', exact: true }).click();
  await page.getByRole('dialog').waitFor();
  await inspecionar(page, 'atd-122-atribuir', variante);
  await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();

  if (fluxos) await percorrerFluxos(page, a, atd, v);

  conferir(erros.length === 0, `${v}: nenhum erro da página (${erros.slice(0, 3).join(' | ')})`);
  await contexto.close();
}

async function percorrerFluxos(page, a, atd, v) {
  const { APP, conferir, visivel, escrever } = a;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = () => page.getByRole('dialog');
  escrever('  fluxos');

  await fluxo(a, `${v}: editor`, async () => {
    await ir('/incidentes/INC0004512');
    await page.getByLabel('Texto da nota privada').fill('Rascunho da nota privada.');
    await page.getByRole('tab', { name: 'Resposta ao solicitante' }).click();
    await page.getByLabel('Texto da resposta').fill('Carla, a peça chega amanhã.');
    await page.getByRole('tab', { name: 'Nota privada' }).click();
    conferir(await page.getByLabel('Texto da nota privada').inputValue() === 'Rascunho da nota privada.', `${v}: o texto de cada destino fica na troca`);
    await page.getByLabel('Texto da nota privada').press('Control+Enter');
    // O texto também está no editor até o envio voltar: espera a nota gravada.
    for (let i = 0; i < 50 && !atd.registro('INC0004512').notas.some((n) => n.corpo === 'Rascunho da nota privada.'); i += 1) await page.waitForTimeout(200);
    conferir(atd.registro('INC0004512').notas.some((n) => n.corpo === 'Rascunho da nota privada.' && n.tipo === 'nota_privada'), `${v}: Ctrl + Enter envia a nota privada`);
    await page.getByRole('tab', { name: 'Resposta ao solicitante' }).click();
    conferir(await page.getByLabel('Texto da resposta').inputValue() === 'Carla, a peça chega amanhã.', `${v}: a resposta continua depois do envio da nota`);
  });

  await fluxo(a, `${v}: assumir`, async () => {
    await ir('/incidentes/INC0004527');
    await page.getByRole('button', { name: 'Assumir' }).click();
    await page.getByText('Responsável').first().waitFor();
    await page.waitForFunction(() => !document.body.innerText.includes('Assumir\n'), null, { timeout: 5000 }).catch(() => {});
    conferir(atd.registro('INC0004527').responsavel_id === RAFAELA, `${v}: "Assumir" grava o responsável`);
    // A corrida: outra pessoa assume antes.
    await ir('/incidentes/INC0005001');
    atd.assumirPorOutraSessao('INC0005001');
    await page.getByRole('button', { name: 'Assumir' }).click();
    conferir(await visivel(page.getByText('Já assumido por Joana Prado.')), `${v}: "Já assumido por" na corrida`);
  });

  await fluxo(a, `${v}: classificar e conflito`, async () => {
    await ir('/incidentes/INC0004512?aba=detalhes');
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Sistema afetado').fill('Impressora HP 3º andar');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('Impressora HP 3º andar'), null, { timeout: 5000 });
    conferir(atd.registro('INC0004512').sistemas_afetados === 'Impressora HP 3º andar', `${v}: classificar grava`);
    // CT-Q14: outra sessão muda antes do envio; a faixa diz quem e quando, e o texto fica.
    await page.getByRole('button', { name: 'Editar' }).click();
    await page.getByLabel('Sistema afetado').fill('Impressora do financeiro');
    atd.mudarPorOutraSessao('INC0004512', { titulo: 'Titulo corrigido pela Joana', descricao: 'Descrição corrigida pela Joana.' });
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    conferir(await visivel(page.getByText(/INC0004512 foi alterado por Joana Prado às [0-9]{2}:[0-9]{2}/)), `${v}: conflito com o autor e a hora`);
    conferir(await page.getByLabel('Sistema afetado').inputValue().catch(() => '') === 'Impressora do financeiro', `${v}: conflito mantém o texto`);
    // R0231-01: a tela mostra o que mudou e o segundo "Salvar" não devolve o que a outra pessoa gravou.
    conferir(await visivel(page.getByText('O que mudou desde que você começou a editar:')), `${v}: conflito mostra o que mudou`);
    conferir(await page.getByRole('textbox', { name: 'Título', exact: true }).inputValue() === 'Titulo corrigido pela Joana', `${v}: o título não tocado mostra o valor novo`);
    conferir(await page.getByRole('textbox', { name: 'Descrição', exact: true }).inputValue() === 'Descrição corrigida pela Joana.', `${v}: a descrição não tocada mostra o valor novo`);
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await page.getByRole('button', { name: 'Editar' }).waitFor({ timeout: 5000 }).catch(() => {});
    const gravado = atd.registro('INC0004512');
    conferir(gravado.sistemas_afetados === 'Impressora do financeiro', `${v}: o segundo "Salvar" grava o que a pessoa mudou`);
    conferir(gravado.titulo === 'Titulo corrigido pela Joana', `${v}: o título da outra sessão continua (${gravado.titulo})`);
    conferir(gravado.descricao === 'Descrição corrigida pela Joana.', `${v}: a descrição da outra sessão continua`);
  });

  await fluxo(a, `${v}: espera com a pergunta que não saiu`, async () => {
    await ir('/incidentes/INC0004512');
    await page.getByRole('button', { name: 'Mover para' }).click();
    await page.getByRole('menuitem', { name: /Em espera/ }).click();
    await dialogo().waitFor();
    await page.getByLabel('Outro').check();
    await page.getByLabel('Descreva o motivo').fill('Aguardando a peça do fornecedor externo.');
    await page.getByLabel('Pergunta ao solicitante (opcional)').fill('Carla, a impressora pode ficar desligada até amanhã?');
    atd.falharGravacao('adicionar_nota');
    await dialogo().getByRole('button', { name: 'Colocar em espera' }).click();
    conferir(await visivel(page.getByText('O incidente está em espera. A pergunta ao solicitante não foi enviada; o texto continua abaixo para enviar de novo.')), `${v}: espera parcial com a faixa (CT-Q17)`);
    conferir(atd.registro('INC0004512').estado === 'em_espera', `${v}: o incidente ficou em espera`);
    conferir(await page.getByLabel('Texto da resposta').inputValue().catch(() => '') === 'Carla, a impressora pode ficar desligada até amanhã?', `${v}: a pergunta vai ao editor como resposta`);
  });

  await fluxo(a, `${v}: resolução`, async () => {
    // Bloqueada pela tarefa aberta.
    await ir('/incidentes/INC0004512');
    await page.getByRole('button', { name: 'Mover para' }).click();
    await page.getByRole('menuitem', { name: /Resolvido/ }).click();
    conferir(await visivel(dialogo().getByText('A tarefa ITASK0000733 está aberta. Conclua ou cancele a tarefa antes de resolver.')), `${v}: resolução bloqueada pela tarefa aberta`);
    await inspecionarDialogo(a, page, 'atd-resolucao-bloqueada', v);
    await dialogo().getByRole('button', { name: 'Voltar' }).click();
    // Sem categoria: a categoria é gravada; a resolução falha; o diálogo fica com o que foi digitado.
    await ir('/incidentes/INC0004527');
    await page.getByRole('button', { name: 'Mover para' }).click();
    await page.getByRole('menuitem', { name: /Resolvido/ }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Código de resolução').selectOption('resolvido_definitivo');
    await dialogo().getByLabel('Categoria').selectOption({ label: 'Monitores' });
    const solucao = 'Troquei o cabo de vídeo do monitor da recepção.';
    await dialogo().getByLabel('Solução', { exact: true }).fill(solucao);
    atd.falharGravacao('resolver_incidente', '23514');
    await dialogo().getByRole('button', { name: 'Resolver' }).click();
    conferir(await visivel(page.getByText(/^A categoria foi gravada\. O incidente não foi resolvido/)), `${v}: resolução parcial com a faixa (CT-Q17)`);
    conferir(atd.registro('INC0004527').categoria_id === 3 && atd.registro('INC0004527').estado !== 'resolvido', `${v}: categoria gravada e incidente aberto`);
    conferir(await dialogo().getByLabel('Solução', { exact: true }).inputValue().catch(() => '') === solucao, `${v}: o diálogo mantém a solução`);
    await dialogo().getByRole('button', { name: 'Resolver' }).click();
    await dialogo().waitFor({ state: 'detached', timeout: 10000 });
    conferir(atd.registro('INC0004527').estado === 'resolvido', `${v}: a segunda tentativa resolve`);
    // Reabrir.
    await page.reload();
    await page.getByRole('button', { name: 'Mover para' }).click();
    await page.getByRole('menuitem', { name: /Em atendimento/ }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Motivo da reabertura').fill('O monitor voltou a piscar depois do almoço.');
    await dialogo().getByRole('button', { name: 'Reabrir' }).click();
    await dialogo().waitFor({ state: 'detached', timeout: 10000 });
    conferir(atd.registro('INC0004527').estado === 'em_atendimento', `${v}: reabrir`);
  });

  await fluxo(a, `${v}: cancelar com erro`, async () => {
    await ir('/incidentes/INC0004527');
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Cancelar incidente' }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Motivo do cancelamento').selectOption({ label: 'Outro motivo' });
    await dialogo().getByLabel('Observação').fill('A recepção foi desativada.');
    atd.falharGravacao('cancelar_registro');
    await dialogo().getByRole('button', { name: 'Cancelar incidente' }).click();
    conferir(await visivel(dialogo().getByText(/Nada foi alterado\./)), `${v}: cancelar com erro diz que nada mudou`);
    conferir(await dialogo().getByLabel('Observação').inputValue() === 'A recepção foi desativada.', `${v}: cancelar com erro mantém o texto`);
    await dialogo().getByRole('button', { name: 'Voltar' }).click();
  });

  await fluxo(a, `${v}: nova tarefa com erro do grupo`, async () => {
    await ir('/incidentes/INC0004512?aba=tarefas');
    await page.getByRole('button', { name: 'Nova tarefa' }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Título').fill('Conferir o toner');
    await dialogo().getByLabel('Grupo').selectOption({ label: 'Infraestrutura' });
    atd.falharGravacao('criar_tarefa_filha', '22023');
    await dialogo().getByRole('button', { name: 'Criar tarefa' }).click();
    await page.waitForTimeout(1000);
    conferir(await dialogo().getByLabel('Título').inputValue() === 'Conferir o toner', `${v}: nova tarefa com erro mantém o título`);
    await inspecionarDialogo(a, page, 'atd-123-erro', v);
    await dialogo().getByRole('button', { name: 'Criar tarefa' }).click();
    await dialogo().waitFor({ state: 'detached', timeout: 10000 });
    conferir(await visivel(page.getByRole('link', { name: /ITASK0000800/ })), `${v}: a tarefa nova aparece`);
  });

  await fluxo(a, `${v}: atribuir para outro grupo`, async () => {
    await ir('/incidentes/INC0005002');
    await page.getByRole('button', { name: 'Atribuir', exact: true }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Grupo').selectOption({ label: 'Infraestrutura' });
    await dialogo().getByLabel('Responsável (opcional)').selectOption({ label: 'Otávio Lima' });
    await dialogo().getByLabel('Motivo da troca de grupo').fill('Problema de rede do andar.');
    await dialogo().getByRole('button', { name: 'Atribuir' }).click();
    await page.waitForURL(/\/filas\/do-meu-grupo\?movido=INC0005002/, { timeout: 10000 });
    conferir(await visivel(page.getByText('INC0005002 foi para Infraestrutura.')), `${v}: a volta para a fila diz para onde foi`);
    conferir(atd.registro('INC0005002').responsavel_id === OTAVIO, `${v}: atribuído ao Otávio`);
  });
  // Spec 0024, leva A1: vínculos, duplicado, reincidente e o cancelamento do reaberto.
  await fluxo(a, `${v}: vincular e desfazer`, async () => {
    await ir('/incidentes/INC0004514?aba=vinculos');
    await page.getByRole('button', { name: 'Vincular' }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Número do registro').fill('inc0009999');
    await dialogo().getByRole('button', { name: 'Criar vínculo' }).click();
    conferir(await visivel(dialogo().getByText('Não encontramos um registro com esse número.')), `${v}: vínculo com número desconhecido`);
    await inspecionarDialogo(a, page, 'atd-vincular', v);
    await dialogo().getByLabel('Número do registro').fill('inc0004527');
    await dialogo().getByRole('button', { name: 'Criar vínculo' }).click();
    await dialogo().waitFor({ state: 'detached', timeout: 10000 });
    conferir(await visivel(page.getByRole('link', { name: 'INC0004527' })), `${v}: o vínculo aparece na aba`);
    await inspecionarDialogo(a, page, 'atd-aba-vinculos', v);
    await page.getByRole('button', { name: 'Desfazer o vínculo com INC0004527' }).click();
    await page.getByRole('link', { name: 'INC0004527' }).waitFor({ state: 'detached', timeout: 10000 });
    conferir((atd.registro('INC0004514').vinculos ?? []).length === 0, `${v}: vínculo desfeito`);
  });

  await fluxo(a, `${v}: marcar como duplicado`, async () => {
    await ir('/incidentes/INC0004527');
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Marcar como duplicado' }).click();
    await dialogo().waitFor();
    await inspecionarDialogo(a, page, 'atd-duplicado', v);
    await dialogo().getByLabel('Número do incidente original').fill('INC0009999');
    await dialogo().getByRole('button', { name: 'Fechar como duplicado' }).click();
    conferir(await visivel(dialogo().getByText('Não encontramos um incidente com esse número.')), `${v}: original desconhecido`);
    await dialogo().getByLabel('Número do incidente original').fill('INC0004514');
    await dialogo().getByRole('button', { name: 'Fechar como duplicado' }).click();
    await dialogo().waitFor({ state: 'detached', timeout: 10000 });
    conferir(atd.registro('INC0004527').estado === 'fechado', `${v}: fechado como duplicado`);
    await ir('/incidentes/INC0004527?aba=vinculos');
    conferir(await visivel(page.getByText('Duplicado de', { exact: true })), `${v}: o vínculo de duplicado na aba`);
    conferir(await page.getByRole('button', { name: /^Desfazer/ }).count() === 0, `${v}: duplicado fechado não se desfaz`);
  });

  await fluxo(a, `${v}: reincidente e cancelar o reaberto`, async () => {
    atd.registro('INC0004514').reaberturas = 2;
    await ir('/incidentes/INC0004514');
    conferir(await visivel(page.getByText('Reincidente')), `${v}: selo de reincidente`);
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: 'Cancelar incidente' }).click();
    await dialogo().waitFor();
    await dialogo().getByLabel('Motivo do cancelamento').selectOption({ label: 'Aberto por engano' });
    await dialogo().getByRole('button', { name: 'Cancelar incidente' }).click();
    conferir(await visivel(dialogo().getByText(/Incidente reaberto só o coordenador/)), `${v}: cancelar o reaberto é recusado ao agente`);
    conferir(atd.registro('INC0004514').estado !== 'cancelado', `${v}: o reaberto continua`);
  });
  void JOANA;
}

async function inspecionarDialogo(a, page, nome, v) {
  await a.inspecionar(page, nome, { nome: v, largura: 0, tema: '' });
}
