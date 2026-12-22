// e2e das telas de mudança do atendimento (spec 0026, CT-MU10 a CT-MU18).
//
// Chamado por tests/e2e/portal.e2e.mjs, que sobe o Supabase falso, o build e
// o navegador (este arquivo não roda sozinho). Em cada variante (1280, 360 e
// 320, claro e escuro) passa pela TELA-117, pela TELA-108 (abas e um diálogo)
// e pela TELA-110, com axe, alvos de 44 px, rolagem e CSP. Só na primeira,
// os fluxos: registro com conflito visível e oculto, emergencial, padrão sem
// modelo, avanço com justificativa, quem vê cada botão, conflito de versão,
// aprovação e visão do aprovador, tarefas, resultado, vínculo e calendário.
import { JOANA, OTAVIO, RAFAELA } from './atendimento-falso.mjs';
import { JULIANA } from './mudancas-falso.mjs';
import { USUARIO } from './supabase-falso.mjs';

const agoraS = () => Math.floor(Date.now() / 1000);
/** O valor de um `datetime-local` em Brasília (UTC-3) para o instante. */
const campo = (ms) => new Date(ms - 3 * 3600 * 1000).toISOString().slice(0, 16);
const HORA = 3600 * 1000;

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
  }
  return { contexto, page, erros };
}

async function fluxo(a, nome, f) {
  try {
    await f();
  } catch (e) {
    a.conferir(false, `${nome}: ${String(e?.message ?? e).split('\n').slice(0, 6).join(' | ')}`);
  }
}

/** CT-MU18: a guarda pelo status (403 de quem não atende, 404 de quem não vê) e sem redirecionamento escondido. */
export async function sondaDasMudancas(navegador, supabase, a) {
  const { APP, conferir, escrever } = a;
  supabase.reiniciar();
  escrever('\n== mudanças: status (CT-MU18) ==');
  const variante = { largura: 1280, tema: 'light' };
  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO);
  for (const caminho of ['/mudancas/calendario', '/mudancas/registrar-mudanca', '/mudancas/CHG0000412']) {
    const r = await carla.contexto.request.get(`${APP}${caminho}`, { maxRedirects: 0 });
    conferir(r.status() === 403, `quem não atende recebe 403 em ${caminho} (${r.status()})`);
  }
  await carla.contexto.close();
  const otavio = await abrirComo(navegador, supabase, variante, APP, OTAVIO);
  const pedir = (c) => otavio.contexto.request.get(`${APP}${c}`, { maxRedirects: 0 });
  for (const caminho of ['/mudancas/CHG0000412', '/mudancas/CHG9999999']) {
    const r = await pedir(caminho);
    conferir(r.status() === 404, `quem não vê recebe 404 em ${caminho} (${r.status()})`);
  }
  const minusculo = await pedir('/mudancas/chg0000409');
  conferir(minusculo.status() === 308 && minusculo.headers().location === '/mudancas/CHG0000409', `minúsculas dão 308 (${minusculo.status()} ${minusculo.headers().location})`);
  await otavio.contexto.close();
}

/** Percorre as três telas numa variante. */
export async function percorrerMudancas(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const mu = supabase.mudancas;
  const v = variante.nome;
  escrever(`\n== mudanças ${v} ==`);
  const { contexto, page, erros } = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const base = mu.chg('CHG0000409').inicio;

  const resposta = await ir('/mudancas/registrar-mudanca');
  conferir(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(resposta.headers()['content-security-policy'] ?? ''), `${v}: TELA-117 com a CSP que bloqueia`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Registrar mudança' })), `${v}: TELA-117 com o título`);
  await inspecionar(page, 'mu-117-normal', variante);

  await ir(`/mudancas/calendario?de=${campo(base).slice(0, 10)}`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Calendário de mudanças' })), `${v}: TELA-110 com o título`);
  conferir(await visivel(page.getByRole('link', { name: 'CHG0000409' })), `${v}: calendário com a CHG0000409`);
  await inspecionar(page, 'mu-110-semana', variante);
  await ir(`/mudancas/calendario?de=${campo(base).slice(0, 10)}&visao=lista`);
  await inspecionar(page, 'mu-110-lista', variante);

  await ir('/mudancas/CHG0000412');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Atualizar o servidor de impressão' })), `${v}: TELA-108 com o título`);
  conferir(await visivel(page.getByText('Há mais 1 mudança em conflito que você não pode ver.')), `${v}: conflito oculto sem número`);
  conferir(await page.getByText('CHG0000410').count() === 0, `${v}: o número da mudança oculta não aparece`);
  await inspecionar(page, 'mu-108-detalhes', variante);
  for (const aba of ['tarefas', 'atividade', 'vinculos', 'aprovacoes', 'sla', 'historico']) {
    await ir(`/mudancas/CHG0000412?aba=${aba}`);
    await inspecionar(page, `mu-108-${aba}`, variante);
  }
  await ir('/mudancas/CHG0000412');
  await page.getByRole('button', { name: 'Enviar para avaliação' }).click();
  await page.getByRole('dialog').waitFor();
  await inspecionar(page, 'mu-108-dialogo', variante);
  await page.getByRole('dialog').getByRole('button', { name: 'Voltar' }).click();

  if (fluxos) await percorrerFluxos(navegador, supabase, variante, page, a, mu, base);

  conferir(erros.length === 0, `${v}: nenhum erro da página (${erros.slice(0, 3).join(' | ')})`);
  await contexto.close();
}

async function percorrerFluxos(navegador, supabase, variante, page, a, mu, base) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  const ir = (p, caminho) => p.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = (p) => p.getByRole('dialog');
  const comoOutra = async (sub, f) => {
    const s = await abrirComo(navegador, supabase, variante, APP, sub);
    try {
      await f(s.page);
      conferir(s.erros.length === 0, `mudanças: sem erro na sessão de ${sub.slice(-2)} (${s.erros.slice(0, 2).join(' | ')})`);
    } finally {
      await s.contexto.close();
    }
  };
  escrever('  fluxos');

  await fluxo(a, 'CT-MU10 registro normal', async () => {
    await ir(page, '/mudancas/registrar-mudanca');
    await page.getByLabel('Título').fill('Trocar a fonte do servidor');
    await page.getByLabel('Responsável pela implementação').selectOption({ label: 'Rafaela Costa' });
    await page.getByLabel('Serviço principal').selectOption({ label: 'Impressão corporativa' });
    await page.getByLabel('Início planejado').fill(campo(base + HORA));
    await page.getByLabel('Fim planejado').fill(campo(base + 3 * HORA));
    await page.getByLabel('Fim planejado').blur();
    conferir(await visivel(page.getByText(/Conflito com CHG0000409 Troca de nobreak/)), 'CT-MU10: conflito visível no quadro');
    conferir(await visivel(page.getByText('Há mais 1 mudança em conflito que você não pode ver.')), 'CT-MU10: conflito oculto contado');
    await inspecionar(page, 'mu-117-conflito', variante);
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await page.waitForURL(/\/mudancas\/CHG0008450\?registrada=rascunho/, { timeout: 10000 });
    conferir(await visivel(page.getByText('Mudança CHG0008450 registrada como rascunho.')), 'CT-MU10: faixa no detalhe');
    conferir(mu.chg('CHG0008450')?.estado === 'rascunho', 'CT-MU10: rascunho gravado');
  });

  await fluxo(a, 'CT-MU11 emergencial', async () => {
    await ir(page, '/mudancas/registrar-mudanca?tipo=emergencial&incidente=INC0004512');
    conferir(await page.getByLabel('Incidente que motivou').inputValue() === 'INC0004512', 'CT-MU11: incidente preenchido pela URL');
    await page.getByLabel('Título').fill('Reiniciar o servidor de impressão');
    await page.getByLabel('Responsável pela implementação').selectOption({ label: 'Rafaela Costa' });
    await page.getByLabel('Serviço principal').selectOption({ label: 'Impressão corporativa' });
    await page.getByLabel('Início planejado').fill(campo(base + 40 * HORA));
    await page.getByLabel('Fim planejado').fill(campo(base + 41 * HORA));
    await page.getByLabel('Plano de implementação').fill('Reiniciar o serviço.');
    await page.getByLabel('Plano de teste').fill('Imprimir uma página.');
    await page.getByLabel('Plano de reversão').fill('Voltar o serviço anterior.');
    await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
    conferir(await visivel(page.getByRole('alert')), 'CT-MU11: sem o questionário, o servidor recusa');
    conferir(await page.getByLabel('Título').inputValue() === 'Reiniciar o servidor de impressão', 'CT-MU11: a recusa mantém os campos');
    for (const opcao of ['De 50 a 500', 'Sim', 'Sem problemas', 'Testada']) {
      const radio = page.getByRole('group', { name: 'Questionário de risco' }).getByLabel(opcao, { exact: true });
      if (await radio.count()) await radio.first().check();
    }
    // Uma resposta por pergunta, seja qual for o rótulo: a primeira de cada grupo.
    for (const nome of ['usuarios', 'indisponibilidade', 'historico', 'reversao']) await page.locator(`input[name="${nome}"]`).first().check();
    await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
    await page.waitForURL(/registrada=enviada/, { timeout: 10000 });
    conferir(mu.chg('CHG0008451')?.estado === 'aguardando_aprovacao', 'CT-MU11: vai para a aprovação');
  });

  await fluxo(a, 'CT-MU12 padrão sem modelo ativo', async () => {
    mu.desativarModelos();
    await ir(page, '/mudancas/registrar-mudanca?tipo=padrao');
    conferir(await visivel(page.getByText('Nenhum modelo de mudança padrão está ativo. Quem cadastra modelos é o gestor de mudanças.')), 'CT-MU12: estado vazio');
    const antes = mu.chamadas().filter((c) => c === 'registrar_mudanca_completa').length;
    const botao = page.getByRole('button', { name: 'Criar rascunho' });
    conferir(await botao.getAttribute('aria-disabled') === 'true', 'CT-MU12: botão desabilitado');
    await botao.click({ force: true });
    await page.waitForTimeout(500);
    conferir(mu.chamadas().filter((c) => c === 'registrar_mudanca_completa').length === antes, 'CT-MU12: nada é enviado');
  });

  await fluxo(a, 'CT-MU13 versão e justificativa', async () => {
    await ir(page, '/mudancas/CHG0000412');
    await page.getByRole('button', { name: 'Enviar para avaliação' }).click();
    await dialogo(page).getByLabel('Ciente do conflito: justifique').fill('Janela combinada com a Infraestrutura.');
    mu.mudarPorOutraSessao('CHG0000412');
    await dialogo(page).getByRole('button', { name: 'Enviar para avaliação' }).click();
    conferir(await visivel(dialogo(page).getByText('A mudança foi alterada por outra pessoa. Atualize a página e tente de novo.')), 'CT-MU13: conflito de versão');
    // O diálogo fecha na hora e a releitura chega depois: sem esperar por ela, o novo envio levaria a versão antiga.
    const releitura = page.waitForResponse((r) => r.request().method() === 'GET' && r.url().includes('/mudancas/CHG0000412'));
    await dialogo(page).getByRole('button', { name: 'Atualizar' }).click();
    await (await releitura).finished();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Enviar para avaliação' }).click();
    await dialogo(page).getByLabel('Ciente do conflito: justifique').fill('Janela combinada com a Infraestrutura.');
    await dialogo(page).getByRole('button', { name: 'Enviar para avaliação' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(mu.chg('CHG0000412').estado === 'avaliacao', 'CT-MU13: avançou com a justificativa');
    conferir(mu.chg('CHG0000412').justificativa_conflito === 'Janela combinada com a Infraestrutura.', 'CT-MU13: justificativa gravada');
  });

  await fluxo(a, 'CT-MU13 só conflito oculto', async () => {
    await ir(page, '/mudancas/CHG0000418');
    await page.getByRole('button', { name: 'Enviar para avaliação' }).click();
    await dialogo(page).getByLabel('Ciente do conflito: justifique').fill('Janela combinada com a Infraestrutura.');
    conferir(await page.getByText('CHG0000419').count() === 0, 'CT-MU13: o número oculto não aparece');
    await dialogo(page).getByRole('button', { name: 'Enviar para avaliação' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(mu.chg('CHG0000418').estado === 'avaliacao', 'CT-MU13: avançou só com o conflito oculto');
  });

  await fluxo(a, 'CT-MU13 quem vê cada botão', async () => {
    await ir(page, '/mudancas/CHG0000415');
    conferir(await page.getByRole('button', { name: 'Enviar para aprovação' }).count() === 0, 'CT-MU13: a responsável não envia para aprovação na avaliação');
    await ir(page, '/mudancas/CHG0000414');
    const iniciar = page.getByRole('button', { name: 'Iniciar implementação' });
    conferir(await iniciar.getAttribute('aria-disabled') === 'true', 'CT-MU13: antes da janela, desabilitado para a responsável');
    const antes = mu.chamadas().filter((c) => c === 'avancar_mudanca').length;
    await iniciar.click({ force: true });
    await page.waitForTimeout(500);
    conferir(mu.chamadas().filter((c) => c === 'avancar_mudanca').length === antes, 'CT-MU13: nada é enviado');
    await comoOutra(JULIANA, async (p) => {
      await ir(p, '/mudancas/CHG0000415');
      await p.getByRole('button', { name: 'Enviar para aprovação' }).click();
      conferir(await visivel(p.getByLabel('Aceite fora do prazo: justifique')), 'CT-MU13: a gestora justifica o prazo');
      await dialogo(p).getByRole('button', { name: 'Voltar' }).click();
      await ir(p, '/mudancas/CHG0000414');
      await p.getByRole('button', { name: 'Iniciar implementação' }).click();
      conferir(await visivel(p.getByLabel('Justificativa do início antecipado')), 'CT-MU13: a gestora começa antes com justificativa');
    });
  });

  await fluxo(a, 'CT-MU14 aprovação', async () => {
    await comoOutra(JULIANA, async (p) => {
      await ir(p, '/mudancas/CHG0000413?aba=aprovacoes');
      conferir(await visivel(p.getByText('Aguardando o nível anterior.')), 'CT-MU14: o segundo nível espera');
    });
    mu.chg('CHG0000413').solicitante_id = JOANA;
    await comoOutra(JOANA, async (p) => {
      await ir(p, '/mudancas/CHG0000413?aba=aprovacoes');
      conferir(await visivel(p.getByText('Você está envolvido nesta mudança e não pode aprová-la.')), 'CT-MU14: envolvida avisada');
      conferir(await p.getByRole('button', { name: 'Aprovar', exact: true }).count() === 0, 'CT-MU14: envolvida sem botões');
    });
    mu.chg('CHG0000413').solicitante_id = OTAVIO;
    await comoOutra(JOANA, async (p) => {
      await ir(p, '/mudancas/CHG0000413');
      conferir(await visivel(p.getByText('Você está vendo esta mudança como aprovador.')), 'CT-MU14: visão do aprovador');
      conferir(await p.getByRole('navigation', { name: 'Seções da mudança' }).count() === 0, 'CT-MU14: sem abas internas');
      await inspecionar(p, 'mu-108-aprovador', variante);
      await p.getByRole('button', { name: 'Rejeitar' }).click();
      await dialogo(p).getByLabel('Motivo').fill('curto');
      await dialogo(p).getByRole('button', { name: 'Rejeitar' }).click();
      conferir(await visivel(dialogo(p).getByText('Escreva o motivo, com 10 caracteres ou mais.')), 'CT-MU14: rejeição curta recusada');
      await dialogo(p).getByRole('button', { name: 'Voltar' }).click();
      await p.getByRole('button', { name: 'Aprovar com ressalva' }).click();
      await dialogo(p).getByRole('button', { name: 'Aprovar com ressalva' }).click();
      conferir(await visivel(dialogo(p).getByText('Escreva o comentário.')), 'CT-MU14: ressalva sem comentário recusada');
      await dialogo(p).getByLabel('Comentário').fill('Validar a cópia de segurança antes.');
      await dialogo(p).getByRole('button', { name: 'Aprovar com ressalva' }).click();
      await dialogo(p).waitFor({ state: 'detached', timeout: 10000 });
      const apr = mu.chg('CHG0000413').aprovacoes[0];
      conferir(apr.estado === 'aprovada' && apr.comentario === 'Validar a cópia de segurança antes.', 'CT-MU14: aprovada com o comentário');
    });
  });

  await fluxo(a, 'CT-MU15 tarefas', async () => {
    await ir(page, '/mudancas/CHG0000417?aba=tarefas');
    await inspecionar(page, 'mu-108-tarefas-com-itens', variante);
    await page.getByRole('button', { name: 'Começar CTASK0000501' }).click();
    await page.getByText('Tarefa CTASK0000501 iniciada.').first().waitFor();
    conferir(mu.tarefa('CTASK0000501').estado === 'em_atendimento', 'CT-MU15: começar');
    await page.getByRole('button', { name: 'Concluir CTASK0000502' }).click();
    await dialogo(page).getByLabel('O que foi feito (obrigatório)').fill('Driver trocado e testado.');
    await dialogo(page).getByRole('button', { name: 'Concluir' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(mu.tarefa('CTASK0000502').estado === 'concluida', 'CT-MU15: concluir com nota');
    await page.getByRole('button', { name: 'Cancelar CTASK0000501' }).click();
    await dialogo(page).getByLabel('Motivo').selectOption({ label: 'Tarefa desnecessária' });
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(mu.tarefa('CTASK0000501').estado === 'cancelada', 'CT-MU15: cancelar com motivo');
    await page.getByRole('button', { name: 'Adicionar tarefa' }).click();
    await dialogo(page).getByLabel('Título').fill('Conferir as filas');
    await dialogo(page).getByLabel('Fase').selectOption({ label: 'Teste' });
    await dialogo(page).getByRole('button', { name: 'Criar tarefa' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(await visivel(page.getByRole('link', { name: 'CTASK0008520' })), 'CT-MU15: tarefa nova na aba');
    conferir(mu.tarefa('CTASK0008520')?.fase === 'teste', 'CT-MU15: com a fase escolhida');
  });

  await fluxo(a, 'CT-MU16 resultado', async () => {
    await ir(page, '/mudancas/CHG0000416');
    const fechar = page.getByRole('button', { name: 'Fechar', exact: true });
    conferir(await fechar.getAttribute('aria-disabled') === 'true', 'CT-MU16: fechar desabilitado sem resultado');
    conferir(await visivel(page.getByText(/^Fechar: /)), 'CT-MU16: o motivo diz o que falta');
    await page.getByRole('button', { name: 'Registrar resultado' }).click();
    await dialogo(page).getByLabel('Resultado').selectOption({ value: 'revertida' });
    await dialogo(page).getByRole('button', { name: 'Registrar resultado' }).click();
    conferir(await visivel(dialogo(page).getByText(/^Descreva o que aconteceu e o que aprendemos/).first()), 'CT-MU16: revertida sem observação é recusada');
    conferir(mu.chg('CHG0000416').resultado === null, 'CT-MU16: nada gravado');
    await dialogo(page).getByLabel('Observações').fill('A impressora parou de responder e voltamos o firmware anterior.');
    await dialogo(page).getByRole('button', { name: 'Registrar resultado' }).click();
    await dialogo(page).waitFor({ state: 'detached', timeout: 10000 });
    conferir(mu.chg('CHG0000416').resultado === 'revertida', 'CT-MU16: resultado gravado');
  });

  await fluxo(a, 'RF-MU21 vínculo', async () => {
    await ir(page, '/mudancas/CHG0000417?aba=vinculos');
    await page.getByLabel('Número do incidente ou problema').fill('INC0004512');
    await page.getByRole('button', { name: 'Vincular' }).click();
    conferir(await visivel(page.getByRole('link', { name: 'INC0004512' })), 'RF-MU21: vínculo aparece');
  });

  await fluxo(a, 'CT-MU17 calendário', async () => {
    const dia = campo(base).slice(0, 10);
    await ir(page, `/mudancas/calendario?de=${dia}`);
    conferir(await visivel(page.getByRole('link', { name: 'CHG0000409' })), 'CT-MU17: semana pela URL');
    conferir(await visivel(page.getByText('Em conflito com uma mudança que você não pode ver.')), 'CT-MU17: conflito oculto sem número');
    conferir(await page.getByText('CHG0000410').count() === 0, 'CT-MU17: o número oculto não aparece');
    await ir(page, `/mudancas/calendario?de=${dia}&visao=lista&grupo=32`);
    conferir(await page.getByRole('link', { name: 'CHG0000412' }).count() === 0, 'CT-MU17: filtro de grupo pela URL');
    await ir(page, `/mudancas/calendario?de=${dia}`);
    await page.getByRole('button', { name: /^Comparar / }).first().click();
    conferir(await visivel(dialogo(page).getByText(/se sobrepõem/)), 'CT-MU17: comparar');
    await inspecionar(page, 'mu-110-comparar', variante);
    await dialogo(page).getByRole('button', { name: 'Fechar' }).first().click().catch(() => page.keyboard.press('Escape'));
  });
}
