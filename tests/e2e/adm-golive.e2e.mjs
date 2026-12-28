// e2e do checklist de go-live e da privacidade (spec 0034, entrega A, CT-AD20,
// CT-AD24 e CT-AD26), chamado por tests/e2e/portal.e2e.mjs: identificação e
// item manual mudam o checklist, o botão fica preso com pendência, a base
// legal, a redução de prazo com confirmação, a anonimização de conta
// privilegiada com o diálogo do código, e o `inspecionar` em cada tela.
import { RENATA } from './administracao-falso.mjs';
import { CODIGO_TOTP_E2E } from './supabase-falso.mjs';

export async function percorrerAdmGoLive(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== go-live e privacidade, spec 0034, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const antigo = Math.floor(Date.now() / 1000) - 20 * 60;
  await contexto.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', antigo), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');

  await ir('/administracao/checklist-de-go-live');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Checklist de go-live' })), `${v}: TELA-201 com o título`);
  conferir(await visivel(page.getByText('5 de 13 concluídos')), `${v}: contagem inicial`);
  conferir(await visivel(page.getByText('Nenhuma regra de notificação está ativa', { exact: false })), `${v}: aviso sem regra`);
  conferir(await visivel(page.getByText('Nenhuma definição de SLA está ativa', { exact: false })), `${v}: aviso sem SLA (PEND-607)`);
  conferir(await page.getByRole('link', { name: 'Ir para SLA' }).getAttribute('href') === '/administracao/sla', `${v}: o aviso leva ao SLA`);
  const declarar = page.getByRole('button', { name: 'Declarar em produção' });
  conferir(await declarar.getAttribute('aria-disabled') === 'true', `${v}: declarar preso com pendência`);
  await inspecionar(page, '201-checklist', variante);

  await page.getByRole('button', { name: 'Informar identificação' }).first().click();
  conferir(await visivel(dialogo.getByRole('heading', { name: 'Identificação' })), `${v}: diálogo da identificação`);
  await inspecionar(page, '201-identificacao', variante);

  if (fluxos) {
    await dialogo.getByLabel('Nome da empresa').fill('Aurora');
    await dialogo.getByLabel('Nome do encarregado').fill('Ana Prado');
    await dialogo.getByRole('button', { name: 'Salvar identificação' }).click();
    conferir(await visivel(dialogo.getByText('Informe o nome e o e-mail do encarregado', { exact: false }).first()), `${v}: encarregado incompleto`);
    await dialogo.getByLabel('E-mail do encarregado').fill('dpo\u0040e2e.invalid');
    await dialogo.getByRole('button', { name: 'Salvar identificação' }).click();
    conferir(await visivel(page.getByText('6 de 13 concluídos')), `${v}: a identificação muda o checklist`);
    await page.getByLabel('Observação (opcional)').first().fill('Backup diário às 2h.');
    await page.getByRole('button', { name: 'Confirmar item' }).first().click();
    conferir(await visivel(page.getByText('Confirmado por Renata Farias', { exact: false })), `${v}: item manual confirmado com nome`);
    conferir(await visivel(page.getByText('7 de 13 concluídos')), `${v}: a contagem sobe com o item manual`);
  } else {
    await page.keyboard.press('Escape');
  }

  await ir('/administracao/privacidade-e-retencao?aba=retencao');
  conferir(await visivel(page.getByRole('heading', { name: 'Prazos de retenção' })), `${v}: aba Retenção`);
  await inspecionar(page, '236-retencao', variante);
  if (fluxos) {
    await page.getByRole('button', { name: 'Confirmar base legal' }).click();
    await dialogo.getByRole('button', { name: 'Usar a sugestão' }).click();
    await dialogo.getByLabel('Motivo').fill('Parecer do jurídico.');
    await dialogo.getByRole('button', { name: 'Registrar base legal' }).click();
    conferir(await visivel(page.getByText('Base legal: Execução de contrato')), `${v}: base legal registrada`);
    await page.getByRole('button', { name: 'Alterar prazo' }).click();
    await dialogo.getByLabel('Prazo em anos').fill('3');
    await dialogo.getByLabel('Motivo').fill('Revisão anual da política.');
    await dialogo.getByRole('button', { name: 'Gravar prazo' }).click();
    conferir(await visivel(dialogo.getByText('é apagado ou anonimizado no próximo ciclo', { exact: false })), `${v}: redução pede confirmação`);
    await inspecionar(page, '236-reducao', variante);
    await dialogo.getByRole('button', { name: 'Reduzir o prazo' }).click();
    conferir(await visivel(page.getByRole('cell', { name: '3 anos' })), `${v}: prazo gravado`);
  }

  await ir('/administracao/privacidade-e-retencao');
  conferir(await visivel(page.getByRole('cell', { name: 'Eliminação' })), `${v}: aba Pedidos`);
  conferir(await visivel(page.getByText('Atrasado')), `${v}: "Atrasado" no pedido vencido`);
  await inspecionar(page, '236-pedidos', variante);
  await page.getByRole('button', { name: 'Anonimizar' }).click();
  conferir(await visivel(dialogo.getByRole('heading', { name: 'Anonimizar Bruno Alves?' })), `${v}: diálogo de perigo`);
  conferir(await dialogo.getByLabel('E-mail do titular').inputValue() === '', `${v}: o e-mail nunca vem preenchido`);
  conferir(await page.evaluate(() => document.activeElement?.textContent !== 'Anonimizar'), `${v}: o botão de perigo não é o foco inicial`);
  await inspecionar(page, '236-anonimizar', variante);
  if (fluxos) {
    await dialogo.getByLabel('Motivo').fill('Pedido do titular atendido.');
    await dialogo.getByLabel('E-mail do titular').fill('bruno\u0040e2e.invalid');
    await dialogo.getByRole('button', { name: 'Anonimizar' }).click();
    const reconfirmar = page.getByRole('dialog', { name: 'Confirme que é você' });
    conferir(await visivel(reconfirmar), `${v}: conta privilegiada pede o código`);
    await reconfirmar.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
    await reconfirmar.getByRole('button', { name: 'Confirmar' }).click();
    conferir(await visivel(page.getByRole('status').filter({ hasText: 'Pessoa anonimizada.' })), `${v}: anonimização anunciada`);
    conferir(await visivel(page.getByText('Nenhum pedido aberto.')), `${v}: a fila fica vazia`);
  }

  await ir('/administracao/privacidade-e-retencao?aba=encarregado');
  conferir(await visivel(page.getByRole('button', { name: 'Salvar identificação' })), `${v}: aba Encarregado`);
  await inspecionar(page, '236-encarregado', variante);

  conferir(erros.length === 0, `${v}: sem erro de página (${erros.join(' | ')})`);
  await contexto.close();
}
