// e2e da central de aprovações (spec 0028, entrega A), chamado por
// tests/e2e/portal.e2e.mjs em 1280 e 360 px, claro e escuro: o vazio sem o
// link no cabeçalho, a lista com contagem e delegação, os atalhos de teclado,
// o diálogo de rejeição, o foco no título do próximo, a APR que outra pessoa
// decidiu, a tela de uma aprovação (abrir não decide, erro do comentário,
// aprovada, já decidida, 404) e o `inspecionar` do portal em cada tela.
import { aprovacaoDeExemplo } from './aprovacoes-falso.mjs';

export async function percorrerAprovacoes(navegador, supabase, variante, a) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== aprovações, spec 0028, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const estado = () => supabase.aprovacoes();
  const h1 = (nome) => page.getByRole('heading', { level: 1, name: nome, exact: true });
  const focoEm = (numero) => page.waitForFunction((n) => document.activeElement?.getAttribute('data-titulo') === n, numero, { timeout: 5000 }).then(() => true, () => false);
  const dialogo = page.locator('dialog[open]');

  // RF-RA01 e RA11: sem aprovação, o vazio e nenhum link no cabeçalho.
  await ir('/aprovacoes');
  conferir(await visivel(h1('Aprovações')), `${v}: a central abre sem aprovação nenhuma`);
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhuma aprovação esperando por você.' })), `${v}: vazio das pendentes`);
  await ir('/portais/ti');
  conferir(await page.locator('header a[href="/aprovacoes"]').count() === 0, `${v}: sem pendência, sem o link "Aprovações"`);

  const encher = () => {
    estado().itens = [
      aprovacaoDeExemplo(1),
      aprovacaoDeExemplo(2, { delegada_por: 'Marcos Oliveira' }),
      aprovacaoDeExemplo(3),
      aprovacaoDeExemplo(4),
      aprovacaoDeExemplo(5, { formatos: ['markdown_nota'], notas: [{ autor: 'Ana Souza', em: '2026-12-01T10:00:00Z', corpo: 'Liberado **hoje** pelo financeiro.' }], estado: 'aprovada', pode_decidir: false, decidido_em: '2026-12-01T12:00:00Z', decisao: { por: 'Marcos Oliveira', minha: false, comentario: 'De acordo.' } }),
    ];
    estado().delegacoes = { concedida: [{ pessoa: 'Marcos Oliveira', fim_em: '2027-01-10T12:00:00Z' }], recebida: [] };
  };
  encher();
  await ir('/portais/ti');
  conferir(await page.locator('header a[href="/aprovacoes"]').count() > 0, `${v}: com pendência, o cabeçalho ganha o link "Aprovações"`);

  // TELA-022: lista, contagem, delegação e atalhos.
  await ir('/aprovacoes');
  conferir(await page.locator('article').count() === 4, `${v}: quatro pendentes`);
  conferir(await visivel(page.getByRole('link', { name: 'Delegadas a mim 1' })), `${v}: contagem na aba`);
  conferir(await visivel(page.getByText('Delegada por Marcos Oliveira')), `${v}: "Delegada por" no item`);
  conferir(await visivel(page.getByRole('heading', { name: 'Delegação' })), `${v}: bloco Delegação`);
  conferir(await visivel(page.getByText('J vai à próxima', { exact: false })), `${v}: atalhos descritos em texto visível`);
  await inspecionar(page, '022-aprovacoes', variante);

  await page.locator('[data-titulo="APR0000001"]').focus();
  await page.keyboard.press('j');
  conferir(await focoEm('APR0000002'), `${v}: J leva ao próximo`);
  await page.keyboard.press('k');
  conferir(await focoEm('APR0000001'), `${v}: K volta`);
  await page.keyboard.press('a');
  conferir(await visivel(dialogo.getByRole('heading', { name: 'Aprovar APR0000001?' })), `${v}: A pede confirmação`);
  conferir(await page.evaluate(() => document.activeElement?.textContent === 'Voltar'), `${v}: o foco começa em Voltar`);
  await page.keyboard.press('Escape');
  await dialogo.waitFor({ state: 'detached' }).catch(() => {});
  conferir(await focoEm('APR0000001'), `${v}: Esc devolve o foco`);
  conferir(estado().decisoes.length === 0, `${v}: nada foi decidido até aqui`);

  // RF-RA06: rejeitar com motivo curto e depois válido.
  await page.getByRole('button', { name: 'Rejeitar APR0000001' }).click();
  conferir(await visivel(dialogo.getByText('O RITM0000001 será rejeitado.')), `${v}: o diálogo diz o que acontece`);
  await dialogo.getByLabel('Motivo').fill('curto');
  await dialogo.getByRole('button', { name: 'Rejeitar', exact: true }).click();
  conferir(await visivel(dialogo.getByText('Para rejeitar, escreva o motivo', { exact: false })), `${v}: motivo curto com erro no campo`);
  await inspecionar(page, '022-rejeitar', variante);
  await dialogo.getByLabel('Motivo').fill('Sem centro de custo informado.');
  await dialogo.getByRole('button', { name: 'Rejeitar', exact: true }).click();
  conferir(await visivel(page.getByRole('status').filter({ hasText: 'Rejeição registrada: APR0000001.' })), `${v}: rejeição anunciada`);
  conferir(await focoEm('APR0000002'), `${v}: o foco vai ao título do próximo`);

  // RF-RA05: aprovar com um clique; Enter repetido não decide o seguinte.
  await page.getByRole('button', { name: 'Aprovar APR0000002' }).click();
  conferir(await visivel(page.getByRole('status').filter({ hasText: 'Aprovação registrada: APR0000002.' })), `${v}: aprovação anunciada`);
  conferir(await focoEm('APR0000003'), `${v}: depois de aprovar, o foco vai ao título, não a um botão`);
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/aprovacoes\/APR0000003$/);
  conferir(estado().decisoes.length === 2, `${v}: Enter no título abre, não decide`);

  // TELA-042: abrir não decide; erro do comentário; aprovada.
  conferir(await visivel(h1('APR0000003: Acesso ao sistema financeiro 3')), `${v}: título da aprovação`);
  conferir(await visivel(page.getByText('Abrir esta página não decide nada: a decisão só vale quando você confirma.')), `${v}: o aviso de que abrir não decide`);
  await inspecionar(page, '042-pendente', variante);
  await page.getByRole('button', { name: 'Rejeitar', exact: true }).click();
  conferir(await visivel(page.getByText('Para rejeitar, escreva o motivo', { exact: false })), `${v}: rejeitar sem comentário mostra o erro`);
  conferir(estado().decisoes.length === 2, `${v}: sem comentário nada é gravado`);
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  conferir(await visivel(page.getByText('Decisão: Aprovada por você agora.')), `${v}: estado final`);
  conferir(await visivel(page.getByRole('link', { name: 'Ver minhas aprovações' })), `${v}: a volta para a lista`);
  await inspecionar(page, '042-aprovada', variante);

  await ir('/aprovacoes/APR0000005');
  conferir(await visivel(page.getByText('Esta aprovação já foi decidida em 01/12/2026 às 09:00 por Marcos Oliveira.')), `${v}: já decidida, com data e nome`);
  conferir(await page.getByRole('button', { name: 'Aprovar', exact: true }).count() === 0, `${v}: já decidida, sem botões`);
  // PEND-513: a nota formatada sai desenhada, sem as marcas cruas.
  conferir(await visivel(page.locator('strong', { hasText: 'hoje' })), `${v}: nota formatada desenhada`);
  conferir(await page.getByText('**hoje**').count() === 0, `${v}: nota formatada sem as marcas`);

  // RF-RA08: outra pessoa decide enquanto a tela está aberta.
  await ir('/aprovacoes/APR0000004');
  Object.assign(estado().itens[3], { estado: 'aprovada', pode_decidir: false, decidido_em: '2026-12-02T12:00:00Z', decisao: { por: 'Marcos Oliveira', minha: false, comentario: null } });
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  conferir(await visivel(page.getByText('Esta aprovação já foi decidida em 02/12/2026 às 09:00 por Marcos Oliveira.')), `${v}: P0002 mostra o estado atual`);

  const fora = await ir('/aprovacoes/APR9999999');
  conferir(fora.status() === 404, `${v}: fora do alcance é 404 (${fora.status()})`);

  await ir('/aprovacoes?aba=decididas');
  conferir(await page.locator('article').count() === 5, `${v}: decididas listadas`);
  await inspecionar(page, '022-decididas', variante);

  conferir(erros.length === 0, `${v}: sem erro de página (${erros.join(' | ')})`);
  await contexto.close();
}
