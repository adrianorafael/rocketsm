// Registrar incidente e assumir pelo console (spec 0024, leva B1: CT-IN-B04,
// B06, B07 e B21). Chamado por atendimento.e2e.mjs com a página da Rafaela. Em
// toda variante, axe e CSP das duas telas; os fluxos, só na primeira.
import { JOANA, RAFAELA } from './atendimento-falso.mjs';

export async function percorrerRegistro(page, a, supabase, variante, fluxos) {
  const { APP, conferir, visivel, inspecionar } = a;
  const v = variante.nome;
  const atd = supabase.atendimento;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const escritas = () => atd.chamadas().filter((n) => ['registrar_incidente_atendimento', 'tomar_registro', 'assumir_registro'].includes(n)).length;
  const gravados = () => atd.registros().length;
  const urgente = page.getByRole('button', { name: 'Registrar incidente' });
  const escolherSolicitante = async () => {
    await page.getByRole('combobox', { name: 'Solicitante' }).fill('Carla');
    await page.getByRole('option', { name: 'Carla Mendes' }).click();
  };

  await ir('/incidentes/registrar-incidente');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Registrar incidente' })), `${v}: TELA-112 com o título`);
  await page.getByLabel('Serviço', { exact: true }).selectOption({ label: 'Impressão corporativa' });
  conferir(await visivel(page.getByRole('heading', { name: 'Mudança recente neste serviço' })), `${v}: faixa da mudança recente (CT-IN-B05)`);
  conferir(await visivel(page.getByText('Prioridade prevista P3. Meta de resposta: 1 h. Meta de resolução: 8 h.')), `${v}: prévia de prioridade e metas`);
  await inspecionar(page, 'atd-112-registrar', variante);

  await ir('/incidentes/INC0004527/assumir');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Monitor piscando' })), `${v}: TELA-115 com o título`);
  await inspecionar(page, 'atd-115-assumir', variante);
  conferir(escritas() === 0 && atd.registro('INC0004527').responsavel_id === null, `${v}: abrir a TELA-115 não grava (CT-IN-B07)`);

  if (!fluxos) return;

  await page.getByRole('button', { name: 'Assumir' }).click();
  conferir(await visivel(page.getByText('INC0004527 agora é seu.')), `${v}: assumir sem responsável`);
  conferir(atd.registro('INC0004527').responsavel_id === RAFAELA, `${v}: o registro ficou com a Rafaela`);

  // Com outra pessoa: confirma antes, e a confirmação vale para quem estava na tela.
  atd.registro('INC0004527').responsavel_id = JOANA;
  await ir('/incidentes/INC0004527/assumir');
  const antes = escritas();
  await page.getByRole('button', { name: 'Assumir' }).click();
  conferir(await visivel(page.getByText('Este registro está com Joana Prado. Assumir mesmo assim?')), `${v}: pede confirmação`);
  conferir(escritas() === antes, `${v}: abrir a confirmação não grava`);
  await page.getByRole('dialog').getByRole('button', { name: 'Assumir mesmo assim' }).click();
  conferir(await visivel(page.getByText('INC0004527 agora é seu.')), `${v}: tomada confirmada`);
  conferir(atd.registro('INC0004527').responsavel_id === RAFAELA, `${v}: tomado da Joana`);

  // Estados da TELA-115: já é seu, encerrado, e outra pessoa que passa na frente.
  await ir('/incidentes/INC0004527/assumir');
  conferir(await visivel(page.getByText('Você já é o responsável por este registro.')) && await page.getByRole('button', { name: 'Assumir' }).count() === 0, `${v}: já responsável não oferece Assumir`);
  const alvo = atd.registro('INC0004527');
  const estadoAntes = alvo.estado;
  alvo.estado = 'fechado';
  await ir('/incidentes/INC0004527/assumir');
  conferir(await visivel(page.getByRole('heading', { level: 1 })) && await page.getByRole('button', { name: 'Assumir' }).count() === 0, `${v}: encerrado não oferece Assumir`);
  alvo.estado = estadoAntes;
  alvo.responsavel_id = JOANA;
  await ir('/incidentes/INC0004527/assumir');
  await page.getByRole('button', { name: 'Assumir' }).click();
  alvo.responsavel_id = null;
  await page.getByRole('dialog').getByRole('button', { name: 'Assumir mesmo assim' }).click();
  await page.waitForTimeout(1500);
  conferir(alvo.responsavel_id === null && !(await page.getByText('INC0004527 agora é seu.').isVisible()), `${v}: quem mudou de mãos não é tomado`);

  const invisivel = await page.context().request.get(`${APP}/incidentes/INC0004600/assumir`, { maxRedirects: 0 });
  conferir(invisivel.status() === 404, `${v}: invisível é 404 (${invisivel.status()})`);

  // CT-IN-B04: erro sem perder o texto, atalho fora de campo e desligado, Ctrl + Enter.
  await ir('/filas/do-meu-grupo');
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await page.waitForLoadState('networkidle');
  await page.keyboard.press('n');
  await page.waitForURL('**/incidentes/registrar-incidente', { timeout: 5000 }).catch(() => {});
  conferir(page.url().endsWith('/incidentes/registrar-incidente'), `${v}: a tecla N abre o registro`);
  await page.getByLabel('Título').fill('nnn');
  conferir(page.url().endsWith('/incidentes/registrar-incidente') && await page.getByLabel('Título').inputValue() === 'nnn', `${v}: N dentro de campo é texto`);
  await escolherSolicitante();
  await page.getByLabel('Descrição').fill('Não imprime desde cedo.');
  const total = gravados();
  await page.getByLabel('Descrição').press('Control+Enter');
  conferir(await visivel(page.getByRole('alert').getByRole('link', { name: /título de 5/ })), `${v}: erro com link ao campo`);
  conferir(await page.getByLabel('Título').inputValue() === 'nnn' && await page.getByLabel('Descrição').inputValue() === 'Não imprime desde cedo.', `${v}: nada se perde`);
  conferir(gravados() === total, `${v}: recusa não grava`);

  // CT-IN-B06: a causa vinculada e a que não entrou.
  await page.getByLabel('Título').fill('Impressora parada no financeiro');
  await page.getByLabel('Canal').selectOption({ label: 'Presencial' });
  await page.getByLabel('Serviço', { exact: true }).selectOption({ label: 'Impressão corporativa' });
  await page.getByRole('button', { name: 'Marcar CHG0000009 como causa' }).click();
  conferir(await visivel(page.getByText('Possível causa marcada')), `${v}: causa marcada`);
  await urgente.click();
  await page.waitForURL('**/incidentes/INC0008*', { timeout: 10000 }).catch(() => {});
  const novo = atd.registros().at(-1);
  conferir(gravados() === total + 1 && novo.canal_abertura === 'presencial', `${v}: registrado como presencial`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Impressora parada no financeiro' })), `${v}: leva ao incidente`);
  conferir(await page.getByText('a mudança não foi vinculada').count() === 0, `${v}: sem aviso quando o vínculo entrou`);

  await ir('/incidentes/registrar-incidente');
  await escolherSolicitante();
  await page.getByLabel('Título').fill('Impressora parada no jurídico');
  await page.getByLabel('Descrição').fill('Sem papel na fila.');
  await page.getByLabel('Serviço', { exact: true }).selectOption({ label: 'Impressão corporativa' });
  await page.getByRole('button', { name: 'Marcar CHG0000010 como causa' }).click();
  await urgente.click();
  conferir(await visivel(page.getByText('Incidente registrado, mas a mudança não foi vinculada.')), `${v}: vínculo que falha não perde o incidente`);

  // Atalho desligado.
  await ir('/filas/do-meu-grupo');
  await page.getByLabel('Desligar atalhos de uma tecla').check();
  await ir('/filas/do-meu-grupo');
  await page.getByRole('heading', { level: 1 }).first().waitFor();
  await page.keyboard.press('n');
  await page.waitForTimeout(800);
  conferir(page.url().endsWith('/filas/do-meu-grupo'), `${v}: atalho desligado não navega`);
  await page.getByLabel('Desligar atalhos de uma tecla').uncheck();
}
