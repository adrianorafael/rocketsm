// e2e do SLA e dos calendários (spec 0033, parte 3: TELA-218 a TELA-220),
// chamado por tests/e2e/portal.e2e.mjs: estado vazio com "Carregar padrão",
// a lista com filtro, a definição com o exemplo de vencimento e a versão
// nova, o calendário com faixa, feriado por CSV e a confirmação do
// recálculo, e o `inspecionar` em cada tela.
import { RENATA } from './administracao-falso.mjs';

export async function percorrerAdmSla(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== SLA e calendários, spec 0033, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const antigo = Math.floor(Date.now() / 1000) - 20 * 60;
  await contexto.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', antigo), url: APP }]);
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');

  await ir('/administracao/sla');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'SLA' })), `${v}: TELA-218 com o título`);
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhuma definição de SLA' })), `${v}: estado vazio`);
  await inspecionar(page, '218-vazio', variante);
  await page.getByRole('button', { name: 'Carregar padrão FeedSM' }).click();
  conferir(await visivel(dialogo.getByRole('heading', { name: 'Carregar o padrão FeedSM?' })), `${v}: confirmação do padrão`);
  await inspecionar(page, '218-carregar', variante);
  await dialogo.getByRole('button', { name: 'Carregar padrão' }).click();
  conferir(await visivel(page.getByText('Padrão FeedSM carregado: 28 definições', { exact: false }).first()), `${v}: padrão anunciado`);
  conferir(await visivel(page.getByRole('link', { name: 'INC P2 resolução' })), `${v}: a lista aparece`);
  conferir(await visivel(page.getByText('8 h úteis').first()), `${v}: meta em horas úteis`);
  conferir(await visivel(page.getByText('15 min corridos').first()), `${v}: meta corrida`);
  await inspecionar(page, '218-lista', variante);

  if (fluxos) {
    await ir('/administracao/sla?situacao=inativas');
    conferir(await visivel(page.getByText('Nenhuma definição com esse filtro.')), `${v}: filtro por situação`);

    await ir('/administracao/sla/nova');
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Nova definição de SLA' })), `${v}: TELA-219 nova`);
    await page.getByLabel('Nome').fill('Tarefa de mudança P3');
    await page.getByLabel('Tipo de registro').selectOption('tarefa_mudanca');
    conferir(await visivel(page.getByText('Nível do relógio: tarefa.')), `${v}: nível pelo tipo`);
    await page.getByLabel('Prioridade').selectOption('P3');
    await page.getByLabel('Quantidade').fill('2');
    await page.getByLabel('Unidade').selectOption('dias');
    conferir(await visivel(page.getByText('vence em', { exact: false })), `${v}: exemplo de vencimento`);
    await page.getByLabel('Avisos em percentuais da meta').fill('75, 75');
    await page.getByRole('button', { name: 'Salvar definição' }).click();
    conferir(await visivel(page.getByText('sem repetir', { exact: false }).first()), `${v}: aviso repetido recusado`);
    conferir(await page.getByLabel('Nome').inputValue() === 'Tarefa de mudança P3', `${v}: o nome digitado fica`);
    await page.getByLabel('Avisos em percentuais da meta').fill('50, 75');
    await page.getByRole('button', { name: 'Salvar definição' }).click();
    await page.waitForURL(`${APP}/administracao/sla`);
    conferir(await visivel(page.getByRole('link', { name: 'Tarefa de mudança P3' })), `${v}: definição criada`);

    await page.getByRole('link', { name: 'INC P2 resolução' }).click();
    conferir(await visivel(page.getByText('cria uma versão nova', { exact: false }).first()), `${v}: aviso de versão`);
    await inspecionar(page, '219-editar', variante);
    await page.getByLabel('Quantidade').fill('6');
    await page.getByRole('button', { name: 'Salvar definição' }).click();
    await page.waitForURL(`${APP}/administracao/sla`);
    conferir(await visivel(page.getByText('6 h úteis').first()), `${v}: a versão nova aparece na lista`);
    conferir(supabase.sla().versoes === 1, `${v}: o falso registrou a versão nova`);

    await ir('/administracao/calendarios/1');
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Expediente padrão' })), `${v}: TELA-220`);
    conferir(await visivel(page.getByText('25/12/2026: Natal')), `${v}: feriado carregado`);
    await page.getByLabel('Importar feriados (CSV)').setInputFiles({ name: 'f.csv', mimeType: 'text/csv', buffer: Buffer.from('data;nome\n2027-01-01;Confraternização\n') });
    conferir(await visivel(page.getByText('1 feriado lido', { exact: false })), `${v}: CSV lido`);
    conferir(await visivel(page.getByText('01/01/2027: Confraternização')), `${v}: feriado do CSV na lista`);
    await page.getByLabel('Importar feriados (CSV)').setInputFiles({ name: 'g.csv', mimeType: 'text/csv', buffer: Buffer.from('2027-02-30;Nada\n') });
    conferir(await visivel(page.getByText('linha 1, data inválida', { exact: false })), `${v}: CSV inválido com a linha`);
    await page.getByRole('button', { name: 'Salvar calendário' }).click();
    conferir(await visivel(dialogo.getByRole('heading', { name: 'Recalcular os vencimentos?' })), `${v}: confirmação do recálculo`);
    await inspecionar(page, '220-recalculo', variante);
    await dialogo.getByRole('button', { name: 'Salvar e recalcular' }).click();
    conferir(await visivel(page.getByText('3 relógios serão recalculados', { exact: false }).first()), `${v}: relógios marcados`);

    await ir('/administracao/calendarios/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Plantão');
    await page.getByLabel('24x7', { exact: false }).check();
    await page.getByRole('button', { name: 'Salvar calendário' }).click();
    await page.waitForURL(`${APP}/administracao/sla`);
    conferir(await visivel(page.getByRole('link', { name: 'Plantão' })), `${v}: calendário criado`);
  } else {
    await ir('/administracao/sla/2');
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'INC P2 resolução' })), `${v}: TELA-219`);
    await inspecionar(page, '219-editar', variante);
    await ir('/administracao/calendarios/1');
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Expediente padrão' })), `${v}: TELA-220`);
    await inspecionar(page, '220-calendario', variante);
  }
  // TELA-221, 237 e 222 (partes 4 e 5).
  await ir('/administracao/prioridade');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Matriz de prioridade' })), `${v}: TELA-221`);
  conferir(await visivel(page.getByText('Nenhuma alteração gravada.')), `${v}: histórico vazio`);
  await inspecionar(page, '221-leitura', variante);
  await page.getByRole('button', { name: 'Editar' }).click();
  await inspecionar(page, '221-edicao', variante);
  if (fluxos) {
    await page.getByLabel('Impacto baixo, urgência alta').selectOption('P2');
    await page.getByRole('button', { name: 'Salvar matriz' }).click();
    conferir(await visivel(page.getByText('Matriz gravada: 1 célula mudou.').first()), `${v}: matriz gravada`);
    conferir(await visivel(page.getByText('por Renata Farias', { exact: false })), `${v}: histórico com autor`);
  }

  await ir('/administracao/parametros');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Parâmetros gerais' })), `${v}: TELA-237`);
  conferir(await visivel(page.getByText('Ainda sem efeito nesta versão', { exact: false }).first()), `${v}: parâmetros sem efeito em leitura`);
  conferir(await visivel(page.getByText('INC0001234', { exact: false })), `${v}: formato do número`);
  await inspecionar(page, '237-parametros', variante);
  if (fluxos) {
    await page.getByLabel('Janela de edição de nota (minutos)').fill('30');
    await page.getByRole('button', { name: 'Salvar', exact: true }).nth(1).click();
    conferir(await visivel(page.getByText('Janela de edição de nota: gravado.').first()), `${v}: parâmetro gravado`);
    conferir(supabase.sla().parametros.find((p) => p.chave === 'nota_janela_edicao_minutos').valor === 30, `${v}: o valor foi como número`);
    await page.getByLabel('Fuso padrão da instalação').selectOption('America/Manaus');
    await page.getByRole('button', { name: 'Salvar fuso' }).click();
    conferir(await visivel(page.getByText('Fuso gravado.').first()), `${v}: fuso gravado`);
    conferir(supabase.sla().fuso === 'America/Manaus', `${v}: o fuso chegou ao banco`);
  }

  await ir('/administracao/estados-e-motivos');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Estados e motivos' })), `${v}: TELA-222`);
  conferir(await visivel(page.getByRole('cell', { name: 'Em atendimento' })), `${v}: estados do incidente`);
  await inspecionar(page, '222-estados', variante);
  await page.getByRole('link', { name: 'Problema' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Estados de problema' })), `${v}: aba do problema`);
  if (fluxos) {
    await page.getByLabel('Rótulo (aguardando_fornecedor)').fill('Aguardando o fornecedor');
    await page.getByRole('button', { name: 'Salvar Aguardando fornecedor' }).click();
    conferir(await visivel(page.getByText('Motivo "Aguardando fornecedor" gravado.').first()), `${v}: motivo gravado`);
    const motivo = supabase.sla().motivos.find((m) => m.codigo === 'aguardando_fornecedor');
    conferir(motivo.rotulo === 'Aguardando o fornecedor' && motivo.pausa_sla === false && motivo.ativo === true, `${v}: caixas mantidas ao salvar o rótulo`);
  }

  const resposta = await page.goto(`${APP}/administracao/sla/999999`);
  conferir(resposta?.status() === 404, `${v}: definição inexistente é 404`);
  const torta = await page.goto(`${APP}/administracao/calendarios/abc`);
  conferir(torta?.status() === 404, `${v}: id fora do número é 404`);

  conferir(erros.length === 0, `${v}: sem erro de página (${erros.join(' | ')})`);
  await contexto.close();
}
