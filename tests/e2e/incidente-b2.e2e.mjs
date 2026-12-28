// Prioridade ajustada, escalonamento e incidente grave no console (spec 0024,
// entrega B2: CT-IN-B08 a CT-IN-B14). Chamado por atendimento.e2e.mjs. Em
// toda variante, o menu do coordenador e os quatro diálogos com axe; os
// fluxos, só na primeira: ajustar para P1, declarar grave, escalar à
// coordenação, justificar sem análise de causa e, pela agente, o menu sem as
// ações do coordenador e impacto e urgência salvos pela aba Detalhes.
import { JOANA, RAFAELA } from './atendimento-falso.mjs';

const agoraS = () => Math.floor(Date.now() / 1000);

async function abrir(navegador, supabase, variante, APP, sub) {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(sub, 'aal1', 'password', agoraS()), url: APP }]);
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(`${page.url()} ${String(e).slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`${page.url()} console: ${m.text().slice(0, 200)}`); });
  return { contexto, page, erros };
}

async function fluxo(a, nome, f) {
  try {
    await f();
  } catch (e) {
    a.conferir(false, `${nome}: ${String(e?.message ?? e).split('\n')[0]}`);
  }
}

export async function percorrerB2(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar } = a;
  const v = variante.nome;
  const atd = supabase.atendimento;
  supabase.reiniciar();
  const joana = await abrir(navegador, supabase, variante, APP, JOANA);
  const page = joana.page;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = () => page.getByRole('dialog');
  const menu = async (item) => {
    await page.getByRole('button', { name: 'Mais ações' }).click();
    await page.getByRole('menuitem', { name: item }).click();
    await dialogo().waitFor();
  };

  // O menu do coordenador num P3 aberto, e cada diálogo com axe.
  await ir('/incidentes/INC0004527');
  await page.getByRole('button', { name: 'Mais ações' }).click();
  for (const item of ['Ajustar prioridade', 'Escalar']) {
    conferir(await visivel(page.getByRole('menuitem', { name: item })), `${v}: o coordenador vê "${item}"`);
  }
  conferir(await page.getByRole('menuitem', { name: 'Declarar incidente grave' }).count() === 0, `${v}: P3 não oferece declarar grave`);
  await page.keyboard.press('Escape');
  await menu('Ajustar prioridade');
  await inspecionar(page, 'atd-b2-prioridade', variante);
  await dialogo().getByRole('button', { name: 'Voltar' }).click();
  await menu('Escalar');
  await inspecionar(page, 'atd-b2-escalar', variante);
  await dialogo().getByRole('button', { name: 'Voltar' }).click();

  if (fluxos) {
    await fluxo(a, `${v}: ajustar para P1`, async () => {
      await menu('Ajustar prioridade');
      await dialogo().getByLabel('Nova prioridade').selectOption('P1');
      await dialogo().getByLabel('Motivo do ajuste').fill('curto');
      await dialogo().getByRole('button', { name: 'Ajustar prioridade' }).click();
      conferir(atd.chamadas().filter((n) => n === 'ajustar_prioridade').length === 0, `${v}: motivo curto não chega ao banco`);
      await dialogo().getByLabel('Motivo do ajuste').fill('Recepção parada, cliente aguardando');
      await dialogo().getByRole('button', { name: 'Ajustar prioridade' }).click();
      await dialogo().waitFor({ state: 'detached', timeout: 10000 });
      conferir(atd.registro('INC0004527').prioridade === 'P1', `${v}: prioridade ajustada no banco`);
      await ir('/incidentes/INC0004527');
      conferir(await visivel(page.getByText('P1, ajustada por Joana Prado')), `${v}: selo da prioridade ajustada com o autor`);
    });

    await fluxo(a, `${v}: declarar incidente grave`, async () => {
      await menu('Declarar incidente grave');
      await inspecionar(page, 'atd-b2-grave', variante);
      await dialogo().getByLabel('Motivo').fill('Recepção inteira sem atendimento');
      await dialogo().getByRole('button', { name: 'Declarar incidente grave' }).click();
      await dialogo().waitFor({ state: 'detached', timeout: 10000 });
      conferir(atd.registro('INC0004527').incidente_grave === true, `${v}: grave no banco`);
      await ir('/incidentes/INC0004527');
      conferir(await visivel(page.getByText('Incidente grave', { exact: true })), `${v}: selo de incidente grave`);
    });

    await fluxo(a, `${v}: escalar à coordenação`, async () => {
      await menu('Escalar');
      await dialogo().getByLabel(/Hierárquico/).check();
      await dialogo().getByLabel('Motivo').fill('Cliente cobrando a diretoria');
      await dialogo().getByRole('button', { name: 'Escalar' }).click();
      await dialogo().waitFor({ state: 'detached', timeout: 10000 });
      await ir('/incidentes/INC0004527');
      conferir(await visivel(page.getByText('Escalado para coordenação')), `${v}: selo do escalonamento`);
    });

    await fluxo(a, `${v}: justificar sem análise de causa`, async () => {
      await menu('Justificar sem análise de causa');
      await inspecionar(page, 'atd-b2-justificar', variante);
      await dialogo().getByLabel('Justificativa').fill('Falha pontual de energia, sem causa a investigar.');
      await dialogo().getByRole('button', { name: 'Salvar justificativa' }).click();
      await dialogo().waitFor({ state: 'detached', timeout: 10000 });
      conferir(atd.registro('INC0004527').sem_analise_de_causa === true, `${v}: justificativa gravada`);
    });

    await fluxo(a, `${v}: resolver o grave justificado`, async () => {
      atd.registro('INC0004527').categoria_id = 1;
      await ir('/incidentes/INC0004527');
      await page.getByRole('button', { name: 'Mover para' }).click();
      await page.getByRole('menuitem', { name: /Resolvido/ }).click();
      await dialogo().waitFor();
      conferir(await dialogo().getByText('Este é um incidente grave sem problema vinculado.', { exact: false }).count() === 0, `${v}: justificado, sem a faixa do grave`);
      await dialogo().getByLabel('Código de resolução').selectOption({ label: 'Resolvido definitivamente' });
      await dialogo().getByLabel(/Solução/).fill('Troca do cabo de energia do monitor.');
      await dialogo().getByRole('button', { name: /Resolver/ }).click();
      await dialogo().waitFor({ state: 'detached', timeout: 10000 });
      conferir(atd.registro('INC0004527').estado === 'resolvido', `${v}: o grave justificado resolve`);
    });
  }
  conferir(joana.erros.length === 0, `${v}: B2 sem erro da página da coordenadora (${joana.erros.slice(0, 3).join(' | ')})`);
  await joana.contexto.close();

  // A agente: só "Escalar" no menu, e impacto e urgência pela aba Detalhes.
  supabase.reiniciar();
  const rafa = await abrir(navegador, supabase, variante, APP, RAFAELA);
  await rafa.page.goto(`${APP}/incidentes/INC0004527`, { waitUntil: 'load' });
  await rafa.page.getByRole('button', { name: 'Mais ações' }).click();
  conferir(await visivel(rafa.page.getByRole('menuitem', { name: 'Escalar' })), `${v}: a agente vê "Escalar"`);
  conferir(await rafa.page.getByRole('menuitem', { name: 'Ajustar prioridade' }).count() === 0, `${v}: a agente não vê "Ajustar prioridade"`);
  await rafa.page.keyboard.press('Escape');
  if (fluxos) {
    await fluxo(a, `${v}: impacto e urgência`, async () => {
      await rafa.page.goto(`${APP}/incidentes/INC0004527?aba=detalhes`, { waitUntil: 'load' });
      const salvar = rafa.page.getByRole('button', { name: 'Salvar impacto e urgência' });
      // Sem mudança o botão fica aria-disabled: o clique forçado prova que o envio se barra no onSubmit.
      conferir((await salvar.getAttribute('aria-disabled')) === 'true', `${v}: sem mudança, o botão fica desabilitado`);
      await salvar.click({ force: true });
      conferir(!atd.chamadas().includes('alterar_impacto_e_urgencia'), `${v}: sem mudança, nada vai ao banco`);
      await rafa.page.getByLabel('Impacto', { exact: true }).selectOption('alto');
      await salvar.click();
      await rafa.page.getByText(/Impacto e urgência salvos/).waitFor({ timeout: 10000 });
      conferir(atd.registro('INC0004527').impacto === 'alto' && atd.registro('INC0004527').prioridade === 'P2', `${v}: impacto salvo e a prioridade recalculada`);
    });
  }
  conferir(rafa.erros.length === 0, `${v}: B2 sem erro da página da agente (${rafa.erros.slice(0, 3).join(' | ')})`);
  await rafa.contexto.close();
}
