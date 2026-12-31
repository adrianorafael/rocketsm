// e2e da base de conhecimento (spec 0029, fase A: CT-CO01 a CT-CO08, CT-CO14,
// CT-CO16, CT-CO18 e CT-CO21; a seção 11 da spec diz o que cada um pede).
//
// Chamado por tests/e2e/portal.e2e.mjs, que sobe o Supabase falso, o build e
// o navegador e passa os auxiliares (este arquivo não roda sozinho). A sonda
// confere o 403, o 404 igual do artigo invisível e do inexistente, o 308 e a
// recusa do auditor nas telas de escrita. Em cada variante (1280, 360 e 320, claro
// e escuro): a lista, o artigo com as três abas, o editor e o diálogo de
// publicar, com axe, alvos, rolagem e CSP. Só na primeira variante, os
// fluxos: criar o rascunho (a URL passa a editar), prévia, publicar, o erro
// conhecido com o problema invisível, comparar versões e vincular.
import { PATRICIA, RENATA } from './administracao-falso.mjs';
import { RAFAELA } from './atendimento-falso.mjs';
import { USUARIO } from './supabase-falso.mjs';

async function abrirComo(navegador, supabase, variante, APP, sub, aal = 'aal1') {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(sub, aal, 'password', Math.floor(Date.now() / 1000)), url: APP }]);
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

async function fluxo(a, nome, f) {
  try {
    await f();
  } catch (e) {
    a.conferir(false, `${nome}: ${String(e?.message ?? e).split('\n')[0]}`);
  }
}

/** O corpo sem o nonce, o número e a ordem das linhas do payload, que mudam a cada resposta. */
function normalizar(texto, numero) {
  return texto.replaceAll(numero, 'KBXXXXXXX').replaceAll(numero.toLowerCase(), 'kbxxxxxxx')
    // Onde um bloco do RSC acaba e o outro começa pode mudar com o tempo de cada resposta.
    .replace(/"\]\)<\/script><script[^>]*>self\.__next_f\.push\(\[1,"/g, '')
    .replace(/nonce="[^"]*"|\\"nonce\\":\\"[^"\\]*\\"|nonce-[A-Za-z0-9+/=_-]+/g, 'NONCE')
    .replace(/\$L[0-9a-f]+/g, '$L').split(/\\n|\n/).map((l) => l.replace(/^[0-9a-f]+:/, '')).filter((l) => !l.includes('NONCE')).sort().join('\n');
}

export async function sondaDaBase(navegador, supabase, a) {
  const { APP, conferir, escrever } = a;
  supabase.reiniciar();
  escrever('\n== base de conhecimento: status (CT-CO15) ==');
  const variante = { largura: 1280, tema: 'light' };
  const pedir = (s, caminho) => s.contexto.request.get(`${APP}${caminho}`, { maxRedirects: 0 });

  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO);
  for (const caminho of ['/conhecimento', '/conhecimento/KB0000001', '/conhecimento/KB0000099', '/conhecimento/escrever-artigo']) {
    const r = await pedir(carla, caminho);
    conferir(r.status() === 403, `quem não é da base recebe 403 em ${caminho} (${r.status()})`);
  }
  await carla.contexto.close();

  const auditora = await abrirComo(navegador, supabase, variante, APP, PATRICIA);
  conferir((await pedir(auditora, '/conhecimento')).status() === 200, 'a auditora vê a base');
  for (const caminho of ['/conhecimento/escrever-artigo', '/conhecimento/KB0000001/editar']) {
    const r = await pedir(auditora, caminho);
    conferir(r.status() === 403, `a auditora recebe 403 em ${caminho} (${r.status()})`);
  }
  await auditora.page.goto(`${APP}/conhecimento/KB0000001`);
  conferir(await auditora.page.getByRole('link', { name: 'Editar' }).count() === 0, 'a auditora não vê "Editar"');
  conferir(await auditora.page.locator('a[href="/atendimento"]').count() === 0, 'a auditora não vê o console na moldura');
  await auditora.contexto.close();

  const rafa = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const invisivel = await pedir(rafa, '/conhecimento/KB0000099');
  const inexistente = await pedir(rafa, '/conhecimento/KB0099999');
  conferir(invisivel.status() === 404 && inexistente.status() === 404, `o artigo invisível e o inexistente dão 404 (${invisivel.status()} ${inexistente.status()})`);
  const cabecalhos = (r) => Object.keys(r.headers()).filter((c) => !['date', 'content-security-policy', 'x-id-correlacao'].includes(c)).sort().join();
  conferir(cabecalhos(invisivel) === cabecalhos(inexistente), 'os dois 404 têm os mesmos cabeçalhos');
  const um = normalizar(await invisivel.text(), 'KB0000099');
  const outro = normalizar(await inexistente.text(), 'KB0099999');
  if (um !== outro && process.env.E2E_DEPURAR) {
    const l = new Set(outro.split('\n'));
    escrever(um.split('\n').filter((x) => !l.has(x)).join('\n').slice(0, 2000));
    const k = new Set(um.split('\n'));
    escrever(outro.split('\n').filter((x) => !k.has(x)).join('\n').slice(0, 2000));
  }
  conferir(um === outro, 'os dois 404 têm o mesmo corpo');
  for (const de of ['/conhecimento/kb0000001', '/conhecimento/kb0000001/editar']) {
    const r = await pedir(rafa, de);
    conferir(r.status() === 308 && r.headers().location === de.replace('kb', 'KB'), `${de} dá 308 (${r.status()} ${r.headers().location})`);
  }
  conferir((await pedir(rafa, '/conhecimento/qualquer')).status() === 404, 'número fora do formato dá 404');
  await rafa.contexto.close();
}

/** O painel (Ctrl+K) e a página /buscar (spec 0029, CT-CO09, CT-CO11, CT-CO14, CT-CO20, CT-CO21). */
async function buscaDaVariante(supabase, variante, a, page) {
  const { APP, conferir, visivel, inspecionar } = a;
  await page.goto(`${APP}/conhecimento`);
  await page.waitForLoadState('networkidle');
  const botao = page.getByRole('button', { name: /^Buscar/ }).first();
  await botao.focus();
  await page.keyboard.press('Control+k');
  const campo = page.getByRole('combobox', { name: 'Buscar registros, artigos e pessoas' });
  conferir(await visivel(campo), 'Ctrl+K abre o painel');
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox', null, { timeout: 3000 }).catch(() => {});
  conferir(await campo.evaluate((e) => e === document.activeElement), 'o foco vai para o campo');
  await campo.fill('vpn');
  const opcoes = page.getByRole('option');
  conferir(await visivel(opcoes.first()), 'os resultados aparecem');
  conferir(await visivel(page.getByText('Registros (100+)')), 'a contagem passa de 100 como "100+"');
  conferir(await visivel(page.getByText('Há mais resultados. Use um termo mais específico.')), 'o aviso de que há mais');
  conferir(await visivel(page.getByText('encontrado em nota privada')), 'nota privada sem trecho, só o aviso');
  const ativo = () => campo.getAttribute('aria-activedescendant');
  const primeiro = await ativo();
  await page.keyboard.press('ArrowDown');
  const segundo = await ativo();
  await page.keyboard.press('ArrowUp');
  conferir(primeiro !== null && segundo !== primeiro && (await ativo()) === primeiro, `as setas mudam o item ativo (${primeiro} ${segundo})`);
  await inspecionar(page, 'busca: painel', variante);
  await page.keyboard.press('Tab');
  conferir(await page.evaluate(() => document.activeElement?.getAttribute('role') === 'tab'), 'Tab chega às abas');
  await page.keyboard.press('ArrowRight');
  conferir(await visivel(page.getByRole('tab', { name: /^Registros/, selected: true })), 'as setas trocam a aba');
  await page.keyboard.press('Escape');
  await campo.waitFor({ state: 'hidden' }).catch(() => {});
  conferir(!(await campo.isVisible()), 'Esc fecha o painel');
  conferir(await botao.evaluate((e) => e === document.activeElement), 'o foco volta ao campo da barra');

  await page.goto(`${APP}/buscar?termo=vpn`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Buscar' })), 'a página /buscar abre');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Registros (100+)' })), 'com os grupos e as contagens');
  await inspecionar(page, 'busca: página', variante);
  await page.goto(`${APP}/buscar?termo=nadaassim`);
  conferir(await visivel(page.getByText('Nenhum resultado para “nadaassim”')), 'o vazio repete o termo');
  await inspecionar(page, 'busca: vazio', variante);
}

async function fluxosDaBusca(navegador, supabase, variante, a, page) {
  const { APP, conferir, visivel } = a;
  const campo = page.getByRole('combobox', { name: 'Buscar registros, artigos e pessoas' });
  const abrir = async () => {
    await page.goto(`${APP}/conhecimento`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: /^Buscar/ }).first().click();
    await campo.waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'combobox', null, { timeout: 3000 }).catch(() => {});
  };

  await abrir();
  await campo.fill('inc4512');
  await page.keyboard.press('Enter'); // antes dos 300 ms: abre quando a resposta chega
  await page.waitForURL(/\/incidentes\/INC0004512$/, { timeout: 5000 }).catch(() => {});
  conferir(page.url().endsWith('/incidentes/INC0004512'), `o número digitado abre o registro (${page.url()})`);
  await abrir();
  await campo.fill('kb1');
  await visivel(page.getByRole('option').first());
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/conhecimento\/KB0000001$/, { timeout: 5000 }).catch(() => {});
  conferir(page.url().endsWith('/conhecimento/KB0000001'), `o número do artigo abre o artigo (${page.url()})`);

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP });
  await abrir();
  await campo.fill('vera');
  await visivel(page.getByRole('option').first());
  await page.keyboard.press('Enter');
  conferir(await visivel(page.getByRole('dialog').getByText('E-mail copiado.')), 'quem não é administrador copia o e-mail');
  conferir(await page.evaluate(() => navigator.clipboard.readText()) === 'vera@exemplo.invalid', 'o e-mail vai para a área de transferência'); // scan-secrets:allow (fixture fictícia)

  const antes = supabase.base().chamadas.filter((c) => c === 'buscar_global').length;
  await campo.fill('');
  await campo.pressSequentially('lentidão', { delay: 30 });
  await visivel(page.getByRole('option').first());
  const depois = supabase.base().chamadas.filter((c) => c === 'buscar_global').length;
  conferir(depois - antes === 1, `a digitação espera e chama uma vez (${depois - antes})`);

  supabase.base().falhaDaBusca = 'limitado';
  await campo.fill('impressora');
  conferir(await visivel(page.getByText('Muitas buscas em pouco tempo.')), 'o limite avisa no painel');
  supabase.base().falhaDaBusca = '55P03';
  await campo.fill('impressoras');
  conferir(await visivel(page.getByText('Não foi possível buscar agora.')), 'a trava ocupada vira a faixa');
  await page.goto(`${APP}/buscar?termo=vpn`);
  conferir(await visivel(page.getByText('Não foi possível buscar agora.')), 'e na página também');
  supabase.base().falhaDaBusca = null;

  await page.goto(`${APP}/buscar?termo=vpn&grupo=registros`);
  conferir(await visivel(page.getByRole('link', { name: /INC0004512/ })), '"ver todos" mostra o grupo, com a linha em link');
  await page.getByLabel('Tipo de registro').selectOption('mudanca');
  await page.getByRole('button', { name: 'Buscar', exact: true }).last().click();
  await page.waitForURL(/tipo=mudanca/);
  conferir(await visivel(page.getByRole('link', { name: /CHG0000009/ })) && await page.getByRole('link', { name: /INC0004512/ }).count() === 0, 'o filtro de tipo vale');
  const r = await page.context().request.get(`${APP}/busca?termo=vpn`, { maxRedirects: 0 });
  conferir(r.status() === 308 || r.status() === 301, `/busca redireciona para /buscar (${r.status()} ${r.headers().location})`);

  const renata = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2');
  await renata.page.goto(`${APP}/buscar?termo=vpn`);
  conferir(await visivel(renata.page.getByText('Abrir o registro exige um papel de atendimento.').first()), 'a administradora lê o motivo');
  conferir(await renata.page.locator('a[href^="/incidentes/"]').count() === 0, 'sem link para o registro, nenhum 403');
  await renata.page.goto(`${APP}/conhecimento`);
  await renata.page.waitForLoadState('networkidle');
  await renata.page.keyboard.press('Control+k');
  const dela = renata.page.getByRole('combobox', { name: 'Buscar registros, artigos e pessoas' });
  await dela.waitFor();
  await dela.fill('inc4512');
  await visivel(renata.page.getByRole('option').first());
  await renata.page.keyboard.press('Enter');
  conferir(await visivel(renata.page.getByRole('dialog').getByRole('status').filter({ hasText: 'exige um papel de atendimento' })), 'Enter só anuncia');
  conferir(renata.page.url().endsWith('/conhecimento'), 'e não navega');
  await dela.fill('vera');
  await visivel(renata.page.getByRole('option').first());
  await renata.page.keyboard.press('Enter');
  await renata.page.waitForURL(/\/administracao\/usuarios\//, { timeout: 5000 }).catch(() => {});
  conferir(renata.page.url().includes('/administracao/usuarios/'), `o administrador abre a ficha (${renata.page.url()})`);
  await renata.contexto.close();

  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO);
  const negado = await carla.contexto.request.get(`${APP}/buscar?termo=vpn`, { maxRedirects: 0 });
  conferir(negado.status() === 403, `o solicitante recebe 403 em /buscar (${negado.status()})`);
  await carla.contexto.close();
}

export async function percorrerBase(navegador, supabase, variante, a, comFluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  escrever(`\n== base de conhecimento ${variante.nome} ==`);
  const rafa = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const { page } = rafa;
  const texto = (t) => page.getByText(t);

  await fluxo(a, `base ${variante.nome}`, async () => {
    await page.goto(`${APP}/conhecimento`);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Base de conhecimento' })), 'a lista abre');
    conferir(await visivel(texto('6 artigos')), 'a lista mostra o total');
    await inspecionar(page, 'base: lista', variante);

    await page.goto(`${APP}/conhecimento?termo=nada+assim`);
    conferir(await visivel(texto('Nenhum artigo com estes filtros')), 'a busca sem resultado oferece limpar');
    await inspecionar(page, 'base: sem resultado', variante);

    await page.goto(`${APP}/conhecimento/KB0000001`);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Redefinir a senha do sistema' })), 'o artigo abre');
    conferir(await page.evaluate(() => window.__atacado === undefined && !document.querySelector('.conteudo-artigo img')), 'o HTML do corpo não executa nem carrega imagem externa');
    await inspecionar(page, 'base: artigo', variante);
    await page.goto(`${APP}/conhecimento/KB0000001?aba=vinculos`);
    conferir(await visivel(page.getByRole('link', { name: 'INC0004512' })), 'a aba de vínculos lista o registro');
    await inspecionar(page, 'base: vínculos', variante);
    await page.goto(`${APP}/conhecimento/KB0000001?aba=versoes&de=1&para=2&v=1`);
    conferir(await visivel(page.getByRole('heading', { name: 'Versão 1 e versão 2' })), 'a comparação aparece');
    conferir(await visivel(page.getByRole('button', { name: 'Restaurar versão 1' })), 'a versão antiga pode ser restaurada');
    await inspecionar(page, 'base: versões', variante);
    await page.getByRole('button', { name: 'Restaurar versão 1' }).click();
    conferir(await visivel(texto('A versão 1 passa a valer agora.')), 'restaurar pede confirmação');
    await inspecionar(page, 'base: restaurar', variante);

    await page.goto(`${APP}/conhecimento/escrever-artigo`);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Escrever artigo' })), 'o editor abre');
    await inspecionar(page, 'base: editor', variante);
  });

  await fluxo(a, `busca ${variante.nome}`, () => buscaDaVariante(supabase, variante, a, page));

  if (comFluxos) {
    await fluxo(a, 'fluxos da busca', () => fluxosDaBusca(navegador, supabase, variante, a, page));
    supabase.reiniciar();

    await fluxo(a, 'criar e publicar', async () => {
      await page.goto(`${APP}/conhecimento/escrever-artigo`);
      await page.getByLabel('Título', { exact: true }).fill('Impressora sem toner');
      await page.getByLabel('Texto do artigo').fill('# Trocar o toner\n\n![fora](https://fora.example/y.png)');
      await page.getByRole('tab', { name: 'Prévia' }).click();
      conferir(await visivel(page.locator('#painel-previa h2, #painel-previa h3').filter({ hasText: 'Trocar o toner' })), 'a prévia desenha o título');
      conferir(await page.locator('#painel-previa img').count() === 0, 'a prévia não carrega imagem externa');
      await inspecionar(page, 'base: prévia', variante);
      await page.getByRole('tab', { name: 'Escrever' }).click();
      await page.getByRole('button', { name: 'Salvar como rascunho' }).click();
      await page.waitForURL(/\/conhecimento\/KB0000100\/editar$/);
      conferir(await visivel(texto('Rascunho salvo.')), 'o rascunho salva e a URL passa a editar');
      await page.getByRole('button', { name: 'Salvar como rascunho' }).click();
      await visivel(texto('Rascunho salvo.'));
      conferir(supabase.base().chamadas.filter((c) => c === 'criar_artigo').length === 1, 'o rascunho é criado uma vez só');
      await page.getByRole('button', { name: 'Publicar', exact: true }).click();
      conferir(await visivel(texto('Quem vai ver: Só quem atende.')), 'publicar diz quem vai ver');
      await inspecionar(page, 'base: publicar', variante);
      await page.getByRole('dialog').getByRole('button', { name: 'Publicar' }).click();
      await page.waitForURL(/\/conhecimento\/KB0000100$/);
      conferir(await visivel(page.getByText('Publicado · versão 1')), 'o artigo publicado mostra o estado');
    });

    await fluxo(a, 'texto rico e imagem (spec 0035, entrega C)', async () => {
      // Um PNG de 1x1 de verdade, para o navegador desenhar o que a rota devolve.
      const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
      page.once('dialog', (d) => d.accept('Tela de login'));
      await page.goto(`${APP}/conhecimento/KB0000100/editar`);
      await page.getByRole('button', { name: 'Texto rico' }).click();
      const area = page.locator('.ProseMirror');
      conferir(await visivel(area), 'o texto rico abre (baixado sob demanda)');
      conferir(await visivel(area.locator('h2').filter({ hasText: 'Trocar o toner' })), 'o texto rico mostra o título do Markdown');
      await area.locator('h2').click();
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await page.keyboard.type('Passo novo');
      await page.getByLabel('Imagem para o texto rico').setInputFiles({ name: 'tela.png', mimeType: 'image/png', buffer: PNG });
      conferir(await visivel(texto('Imagem inserida.')), 'a imagem é enviada pela rota e inserida');
      const img = area.locator('img[alt="Tela de login"]');
      await img.waitFor();
      conferir(await img.evaluate((e) => e.complete && e.naturalWidth === 1), 'a imagem é lida pela rota com o tipo certo');
      await page.keyboard.type(' [a](/b)');
      conferir(await visivel(texto('será lido como marca')), 'o trecho com forma de marca é avisado');
      await inspecionar(page, 'base: texto rico', variante);
      await page.getByRole('button', { name: 'Markdown', exact: true }).click();
      const md = await page.getByLabel('Texto do artigo').inputValue();
      conferir(md.includes('Passo novo') && /!\[Tela de login\]\(\/anexos\/artigos\/[0-9a-f-]{36}\)/.test(md), 'o Markdown tem o texto e a imagem');
      conferir(supabase.base().chamadas.filter((c) => c === 'anexar_imagem_artigo').length === 1, 'um envio só');
      const r = await page.request.post(`${APP}/anexos/artigos?artigo=KB0000100`, { data: PNG, headers: { origin: 'https://fora.example' } });
      conferir(r.status() === 403, 'o envio de outra origem é recusado');
      const sem = await page.request.get(`${APP}/anexos/artigos/0b5e8a3c-1d2f-4a5b-8c9d-999999999999`, { maxRedirects: 0 });
      conferir(sem.status() === 404, 'imagem que não existe é 404');
    });

    await fluxo(a, 'problema invisível', async () => {
      await page.goto(`${APP}/conhecimento/KB0000003/editar`);
      conferir(await visivel(texto('O problema ligado a este erro conhecido não está visível para você.')), 'sem ver o problema, o editor não abre');
      conferir(await page.getByLabel('Título', { exact: true }).count() === 0, 'sem o formulário');
    });

    await fluxo(a, 'próxima versão', async () => {
      await page.goto(`${APP}/conhecimento/KB0000005/editar`);
      conferir(await visivel(texto('Há um rascunho da versão 2')), 'o editor avisa do rascunho da próxima versão');
      conferir(await page.getByRole('textbox', { name: 'Texto do artigo' }).inputValue() === 'Texto da Ana, ainda em edição.', 'o editor abre a próxima versão, não o publicado');
    });

    await fluxo(a, 'conflito, erro conhecido sem problema e saída com texto', async () => {
      await page.goto(`${APP}/conhecimento/KB0000004/editar`);
      const corpo = page.getByRole('textbox', { name: 'Texto do artigo' });
      await corpo.fill('Texto que não pode se perder.');
      let perguntas = 0;
      page.on('dialog', (d) => { perguntas += 1; void d.dismiss(); });
      await page.getByRole('link', { name: 'Ver o artigo' }).click();
      conferir(perguntas === 1 && page.url().endsWith('/editar'), 'sair com texto não salvo pede confirmação');
      supabase.base().artigos.find((x) => x.id === 4).versao += 1;
      await page.getByRole('button', { name: 'Salvar como rascunho' }).click();
      conferir(await visivel(page.getByRole('link', { name: 'Abrir a versão atual em outra aba' })), 'o conflito de versão oferece a versão atual');
      const lido = await corpo.inputValue(); conferir(lido === 'Texto que não pode se perder.', 'o conflito mantém o que foi digitado: ' + JSON.stringify(lido));
      await page.getByText('Mais campos').click();
      await page.getByLabel('É um erro conhecido').check();
      const antes = supabase.base().chamadas.length;
      await page.getByRole('button', { name: 'Salvar como rascunho' }).click();
      conferir(await visivel(page.locator('#erro-problema')), 'erro conhecido sem problema marca o campo');
      conferir(supabase.base().chamadas.length === antes, 'e nada é gravado');
      await page.getByLabel('Problema (número)').fill('PRB0000041');
      await page.getByLabel('Problema (número)').blur();
      conferir(await visivel(texto('PRB0000041: Login falha após a atualização')), 'a tela confirma o título do problema');
      // Sai do editor com texto não salvo: os fluxos seguintes aceitam a pergunta do navegador.
      page.removeAllListeners('dialog');
      page.on('dialog', (d) => void d.accept());
    });

    await fluxo(a, 'restaurar em artigo público e arquivar', async () => {
      await page.goto(`${APP}/conhecimento/KB0000006?aba=versoes&de=1&para=2`);
      conferir(await visivel(texto('Das 9 às 17.')) && await visivel(texto('Das 8 às 18.')), 'a comparação mostra as duas versões');
      await page.goto(`${APP}/conhecimento/KB0000006?aba=versoes&v=1`);
      await page.getByRole('button', { name: 'Restaurar versão 1' }).click();
      const dialogo = page.getByRole('dialog');
      conferir(await visivel(dialogo.getByText('Visibilidade que a versão 1 tinha: Só quem atende.')), 'restaurar em público diz a visibilidade da versão');
      conferir(await visivel(dialogo.getByText('Portal de TI')), 'e o nome dos portais');
      conferir(await dialogo.getByRole('button', { name: 'Restaurar' }).getAttribute('aria-disabled') !== null || await dialogo.getByRole('button', { name: 'Restaurar' }).isDisabled(), 'sem marcar, não restaura');
      await dialogo.getByRole('checkbox').check();
      await dialogo.getByRole('button', { name: 'Restaurar' }).click();
      await page.waitForURL(/\/conhecimento\/KB0000006$/);
      conferir(await visivel(texto('Das 9 às 17.')), 'a versão restaurada passa a valer');
      await page.getByText('Mais ações').click();
      await page.getByRole('button', { name: 'Duplicar como rascunho' }).click();
      await page.waitForURL(/\/conhecimento\/KB0000101\/editar$/);
      conferir(true, 'duplicar abre o rascunho novo no editor');
      await page.goto(`${APP}/conhecimento/KB0000006`);
      await page.getByText('Mais ações').click();
      await page.getByRole('button', { name: 'Arquivar' }).click();
      conferir(await visivel(page.getByRole('dialog').getByText('Arquivar não pode ser desfeito')), 'arquivar avisa que é definitivo');
      await page.getByRole('dialog').getByRole('button', { name: 'Arquivar' }).click();
      conferir(await visivel(texto('não volta a publicado')), 'o artigo arquivado mostra a faixa');
      conferir(await page.getByRole('link', { name: 'Editar' }).count() === 0, 'arquivado não se edita');
    });

    await fluxo(a, 'vincular', async () => {
      await page.goto(`${APP}/conhecimento/KB0000001?aba=vinculos`);
      await page.getByLabel('Número do registro').fill('CHG0000009');
      await page.getByRole('button', { name: 'Vincular a registro' }).click();
      conferir(await visivel(texto('Registro não encontrado')), 'registro invisível é "não encontrado"');
      await page.getByLabel('Número do registro').fill('inc0004514');
      await page.getByRole('button', { name: 'Vincular a registro' }).click();
      conferir(await visivel(page.getByRole('link', { name: 'INC0004514' })), 'o vínculo aparece na lista');
    });

    await fluxo(a, 'administradora sem atendimento', async () => {
      const renata = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2');
      await renata.page.goto(`${APP}/conhecimento`);
      conferir(await visivel(renata.page.getByRole('heading', { level: 1, name: 'Base de conhecimento' })), 'a administradora abre a base');
      conferir(await renata.page.locator('a[href="/atendimento"], a[href^="/filas"]').count() === 0, 'sem atendimento, a moldura não mostra o console');
      conferir(renata.erros.length === 0, `sem erro na página da administradora: ${renata.erros[0] ?? ''}`);
      await renata.page.goto(`${APP}/conhecimento/escrever-artigo`);
      await renata.page.getByLabel('Título', { exact: true }).fill('Artigo da administradora');
      await renata.page.getByRole('textbox', { name: 'Texto do artigo' }).fill('# Seção\n\nTexto.');
      await renata.page.getByRole('tab', { name: 'Prévia' }).click();
      conferir(await visivel(renata.page.locator('#painel-previa').getByText('Texto.')), 'a administradora vê a prévia');
      await renata.page.getByRole('button', { name: 'Salvar como rascunho' }).click();
      await renata.page.waitForURL(/\/conhecimento\/KB\d+\/editar$/);
      conferir(await visivel(renata.page.getByText('Rascunho salvo.')), 'a administradora salva o rascunho');
      await renata.contexto.close();
    });
  }

  // Os 404 de recurso e o aviso do console não contam; erro de página conta.
  const erros = rafa.erros.filter((e) => !e.includes('Failed to load resource'));
  conferir(erros.length === 0, `sem erro na página (${variante.nome}): ${erros[0] ?? ''}`);
  await rafa.contexto.close();
}
