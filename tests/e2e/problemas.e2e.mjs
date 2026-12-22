// e2e das telas de problema e da configuração de mudanças (spec 0027,
// CT-PB05 a CT-PB15). Chamado por tests/e2e/portal.e2e.mjs, que sobe o
// Supabase falso, o build e o navegador (este arquivo não roda sozinho).
import { RAFAELA } from './atendimento-falso.mjs';
import { RENATA } from './administracao-falso.mjs';
import { JULIANA } from './mudancas-falso.mjs';
import { USUARIO } from './supabase-falso.mjs';

async function abrirComo(navegador, supabase, variante, APP, sub, aal = 'aal1', metodo = 'password') {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(sub, aal, metodo, Math.floor(Date.now() / 1000)), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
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
    a.conferir(false, `${nome}: ${String(e?.message ?? e).split('\n').slice(0, 6).join(' | ')}`);
  }
}

async function abrirCriarProblema(page, APP) {
  await page.goto(`${APP}/registros/INC0004512`, { waitUntil: 'load' });
  await page.getByRole('button', { name: 'Mais ações' }).click();
  await page.getByRole('menuitem', { name: 'Criar problema' }).click();
}

/** A guarda pelo status: 403 de quem não atende, 404 do que não se vê e 308 das minúsculas. */
export async function sondaDosProblemas(navegador, supabase, a) {
  const { APP, conferir, escrever } = a;
  supabase.reiniciar();
  escrever('\n== problemas: status ==');
  const variante = { largura: 1280, tema: 'light' };
  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO);
  for (const caminho of ['/problemas/registrar-problema', '/problemas/PRB0009100', '/mudancas/configuracao']) {
    const r = await carla.contexto.request.get(`${APP}${caminho}`, { maxRedirects: 0 });
    conferir(r.status() === 403, `quem não atende recebe 403 em ${caminho} (${r.status()})`);
  }
  await carla.contexto.close();
  const rafaela = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const pedir = (c) => rafaela.contexto.request.get(`${APP}${c}`, { maxRedirects: 0 });
  const nada = await pedir('/problemas/PRB9999999');
  conferir(nada.status() === 404, `problema inexistente dá 404 (${nada.status()})`);
  const minusculo = await pedir('/problemas/prb0009100');
  conferir(minusculo.status() === 308 && minusculo.headers().location === '/problemas/PRB0009100', `minúsculas dão 308 (${minusculo.status()} ${minusculo.headers().location})`);
  await rafaela.contexto.close();
}

export async function percorrerProblemas(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== problemas ${v} ==`);
  const rafaela = await abrirComo(navegador, supabase, variante, APP, RAFAELA);
  const { page } = rafaela;
  const ir = (p, caminho) => p.goto(`${APP}${caminho}`, { waitUntil: 'load' });

  const resposta = await ir(page, '/problemas/registrar-problema?incidentes=INC0004512');
  conferir(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(resposta.headers()['content-security-policy'] ?? ''), `${v}: TELA-116 com a CSP que bloqueia`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Registrar problema' })), `${v}: TELA-116 com o título`);
  await inspecionar(page, 'pb-116', variante);

  await ir(page, '/problemas/PRB0009100');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Impressora do 3º andar falha com frequência' })), `${v}: TELA-107 com o título`);
  await inspecionar(page, 'pb-107-detalhes', variante);
  for (const aba of ['atividade', 'tarefas', 'vinculos', 'sla']) {
    await ir(page, `/problemas/PRB0009100?aba=${aba}`);
    await inspecionar(page, `pb-107-${aba}`, variante);
  }

  await ir(page, '/mudancas/configuracao');
  conferir(await visivel(page.getByText('Só o gestor de mudanças configura os modelos')), `${v}: quem atende sem o papel vê o aviso`);
  await inspecionar(page, 'pb-129-atendente', variante);

  const juliana = await abrirComo(navegador, supabase, variante, APP, JULIANA);
  await ir(juliana.page, '/mudancas/configuracao');
  conferir(await visivel(juliana.page.getByRole('heading', { level: 1, name: 'Configuração de mudanças' })), `${v}: TELA-129 com o título`);
  await inspecionar(juliana.page, 'pb-129-modelos', variante);
  await ir(juliana.page, '/mudancas/configuracao?aba=janelas');
  await inspecionar(juliana.page, 'pb-129-janelas', variante);

  // CT-PB12: sem rolagem lateral também a 320 px.
  if (v === '360-claro') {
    for (const [p, caminho, nome] of [[page, '/problemas/registrar-problema', 'pb-116'], [page, '/problemas/PRB0009100', 'pb-107'],
      [juliana.page, '/mudancas/configuracao', 'pb-129']]) {
      await p.setViewportSize({ width: 320, height: 900 });
      await ir(p, caminho);
      await inspecionar(p, `${nome}-320`, { ...variante, largura: 320 });
      await p.setViewportSize({ width: variante.largura, height: 900 });
    }
  }

  if (fluxos) {
    await fluxo(a, 'CT-PB05 registrar pelo incidente', async () => {
      await ir(page, '/problemas/registrar-problema?incidentes=INC0004512');
      await page.getByRole('button', { name: 'Registrar problema' }).click();
      await page.waitForURL(/\/problemas\/PRB0009150\?registrado=1/, { timeout: 10000 });
      conferir(await visivel(page.getByText('PRB0009150 registrado.')), 'CT-PB05: mensagem no detalhe');
      conferir(supabase.problemas().chamadas.includes('registrar_problema'), 'CT-PB05: gravado pela RPC');
    });
    await fluxo(a, 'CT-PB07 análise', async () => {
      await ir(page, '/problemas/PRB0009100');
      await page.getByLabel('Causa raiz').fill('O fusor está gasto e esquenta demais em uso contínuo.');
      await page.getByRole('button', { name: 'Salvar análise' }).click();
      await page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/problemas/PRB0009100'), { timeout: 10000 }).catch(() => null);
      for (let i = 0; i < 50 && !supabase.problemas().problemas[0].causa_raiz; i += 1) await page.waitForTimeout(100);
      conferir(supabase.problemas().problemas[0].causa_raiz?.startsWith('O fusor'), 'CT-PB07: causa gravada');
      conferir(supabase.problemas().problemas[0].metodo === null, 'CT-PB07: só o campo editado vai');
    });
    await fluxo(a, 'CT-PB11 congelamento e modelo', async () => {
      const p = juliana.page;
      await ir(p, '/mudancas/configuracao?aba=janelas');
      await p.getByRole('button', { name: 'Novo congelamento' }).click();
      await p.getByRole('dialog').getByLabel('Nome').fill('Natal');
      await p.getByRole('dialog').getByLabel('Início').fill('2027-12-20T00:00');
      await p.getByRole('dialog').getByLabel('Fim').fill('2027-12-27T00:00');
      await p.getByRole('dialog').getByLabel('Motivo').fill('Período de festas.');
      await inspecionar(p, 'pb-129-dialogo', variante);
      await p.getByRole('dialog').getByRole('button', { name: 'Salvar congelamento' }).click();
      conferir(await visivel(p.getByText('Congelamento salvo.')), 'CT-PB11: congelamento salvo');
      conferir(await visivel(p.getByRole('heading', { name: 'Natal' })), 'CT-PB11: aparece na lista');
      await ir(p, '/mudancas/configuracao');
      await p.getByRole('button', { name: 'Editar modelo: Trocar o toner da impressora central' }).click();
      await p.getByRole('dialog').getByLabel('Nome', { exact: true }).fill('Trocar o toner da impressora do térreo');
      await p.getByRole('dialog').getByRole('button', { name: 'Salvar modelo' }).click();
      conferir(await visivel(p.getByText('Modelo salvo.')), 'CT-PB11: modelo salvo');
    });
    await fluxo(a, 'CT-PB06 criar pelo incidente', async () => {
      supabase.reiniciar();
      await abrirCriarProblema(page, APP);
      const dialogo = page.getByRole('dialog');
      conferir(await visivel(dialogo.getByLabel('Título')), 'CT-PB06: diálogo com o formulário');
      conferir(await dialogo.getByLabel('Título').inputValue() === 'Impressora do 3º andar não imprime', 'CT-PB06: título copiado');
      await inspecionar(page, 'pb-122', variante);
      await dialogo.getByRole('button', { name: 'Criar problema' }).click();
      conferir(await visivel(dialogo.getByRole('link', { name: 'Abrir PRB0009150' })), 'CT-PB06: sucesso com link');
    });
    await fluxo(a, 'CT-PB15 incidente restrito', async () => {
      supabase.reiniciar();
      supabase.problemas().restritos.push('INC0004512');
      await abrirCriarProblema(page, APP);
      const dialogo = page.getByRole('dialog');
      conferir(await visivel(dialogo.getByText('O INC é restrito')), 'CT-PB15: aviso do restrito');
      conferir(await dialogo.getByLabel('Título').inputValue() === '', 'CT-PB15: título vazio');
      const html = await dialogo.innerHTML();
      conferir(!html.includes('Impressora do 3º andar não imprime') && !html.includes('papel atolado'), 'CT-PB15: nada do incidente no diálogo');
    });
    await fluxo(a, 'CT-PB14 resolver', async () => {
      await ir(page, '/problemas/PRB0009100');
      conferir(await page.getByRole('button', { name: 'Cancelar problema' }).count() === 0, 'CT-PB08: quem não coordena não cancela');
      for (const [nome, desmarcar, esperado] of [['um de três', 1, [4512, 4527]], ['todos', 3, []]]) {
        supabase.reiniciar();
        Object.assign(supabase.problemas().problemas[0], { estado: 'causa_identificada', incidentes: ['INC0004512', 'INC0004514', 'INC0004527'] });
        await ir(page, '/problemas/PRB0009100');
        await page.getByRole('button', { name: 'Resolver problema' }).click();
        const dialogo = page.getByRole('dialog');
        await dialogo.getByLabel('Solução definitiva').fill('Fusor trocado e firmware da impressora atualizado.');
        await dialogo.getByLabel('Justificativa da correção sem mudança').fill('Troca de peça prevista no contrato.');
        const caixas = dialogo.getByRole('checkbox');
        if (desmarcar === 1) await caixas.nth(1).uncheck();
        else for (let i = 0; i < 3; i += 1) await caixas.nth(i).uncheck();
        await dialogo.getByRole('button', { name: 'Resolver', exact: true }).click();
        conferir(await visivel(page.getByText('Problema resolvido,')), `CT-PB14: resolvido desmarcando ${nome}`);
        conferir(JSON.stringify(supabase.problemas().resolucao?.p_incidentes) === JSON.stringify(esperado),
          `CT-PB14: ${nome}, campo enviado (${JSON.stringify(supabase.problemas().resolucao?.p_incidentes)})`);
      }
    });
    await fluxo(a, 'CT-PB13 restrito e rascunho alheio', async () => {
      supabase.reiniciar();
      Object.assign(supabase.problemas().problemas[0], { estado: 'causa_identificada', sensivel: true });
      await ir(page, '/problemas/PRB0009100');
      conferir(await visivel(page.getByRole('heading', { level: 1 })), 'CT-PB13: restrito aberto');
      conferir(await page.getByRole('button', { name: /rascunho/i }).count() === 0, 'CT-PB13: restrito sem o bloco de erro conhecido');
      supabase.reiniciar();
      Object.assign(supabase.problemas().problemas[0], { estado: 'causa_identificada', rascunho_oculto: true, sem_categorias: true });
      await ir(page, '/problemas/PRB0009100');
      conferir(await visivel(page.getByText('Há um rascunho de outra pessoa que você não vê.')), 'CT-PB13: rascunho alheio invisível');
      await page.getByRole('button', { name: 'Gerar meu rascunho' }).click();
      conferir(await visivel(page.getByText('Você não pode escolher categoria de conhecimento.')), 'CT-PB13: autor sem nível não escolhe categoria');
    });
    await fluxo(a, 'CT-PB09 erro conhecido', async () => {
      supabase.reiniciar();
      Object.assign(supabase.problemas().problemas[0], { estado: 'causa_identificada', contorno: 'Desligar e ligar a impressora.', causa_raiz: 'O fusor está gasto e esquenta demais em uso contínuo.' });
      await ir(page, '/problemas/PRB0009100');
      await page.getByRole('button', { name: 'Gerar rascunho de erro conhecido' }).click();
      conferir(await visivel(page.getByRole('button', { name: 'Completar o rascunho' })), 'CT-PB09: rascunho gerado');
      conferir(await page.getByRole('button', { name: 'Publicar e registrar erro conhecido' }).count() === 0, 'CT-PB13: quem não coordena não vê publicar');
      const formulario = page.getByRole('form', { name: 'Completar o erro conhecido' });
      await formulario.getByLabel('Categoria de conhecimento').selectOption('1');
      await formulario.getByLabel('Sintomas').fill('A impressora para e mostra papel atolado.');
      await formulario.getByLabel('Causa', { exact: true }).fill('Fusor gasto.');
      await formulario.getByRole('button', { name: 'Completar o rascunho' }).click();
      conferir(await visivel(page.getByText('Rascunho salvo.')), 'CT-PB09: rascunho completado');
      supabase.problemas().problemas[0].coordena = true;
      await ir(page, '/problemas/PRB0009100');
      await page.getByRole('button', { name: 'Publicar e registrar erro conhecido' }).click();
      conferir(await visivel(page.getByText('Erro conhecido registrado.')), 'CT-PB09: publicado e registrado');
      conferir(supabase.problemas().problemas[0].estado === 'erro_conhecido', 'CT-PB09: problema em erro conhecido');
    });
  }

  if (fluxos) await casosRestantes(navegador, supabase, variante, a, page, juliana.page);

  conferir(rafaela.erros.length === 0, `${v}: nenhum erro da página (${rafaela.erros.slice(0, 3).join(' | ')})`);
  conferir(juliana.erros.length === 0, `${v}: nenhum erro na configuração (${juliana.erros.slice(0, 3).join(' | ')})`);
  await rafaela.contexto.close();
  await juliana.contexto.close();
}

/** O que completa os CT-PB05 a CT-PB11: recusas, conflitos, coordenador e administrador. */
async function casosRestantes(navegador, supabase, variante, a, page, pagina) {
  const { APP, conferir, visivel } = a;
  const ir = (p, caminho) => p.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const problema = () => supabase.problemas().problemas[0];

  await fluxo(a, 'CT-PB05 restrito e erro na TELA-116', async () => {
    supabase.reiniciar();
    supabase.problemas().restritos.push('INC0004512');
    await ir(page, '/problemas/registrar-problema?incidentes=INC0004512');
    conferir(await visivel(page.getByText('O INC é restrito')), 'CT-PB05: aviso do restrito');
    conferir(await page.getByLabel('Título').inputValue() === '', 'CT-PB05: sem prefill do restrito');
    await page.getByLabel('Descrição').fill('Texto que precisa continuar depois do erro.');
    await page.getByRole('button', { name: 'Registrar problema' }).click();
    conferir(await visivel(page.getByText(/antes de registrar o problema/)), 'CT-PB05: resumo dos erros');
    conferir(await page.getByLabel('Descrição').inputValue() === 'Texto que precisa continuar depois do erro.', 'CT-PB05: texto mantido');
    conferir(!supabase.problemas().chamadas.includes('registrar_problema'), 'CT-PB05: nada gravado');
  });
  await fluxo(a, 'CT-PB06 item ausente com problema', async () => {
    supabase.reiniciar();
    const registro = supabase.atendimento.registro('INC0004512');
    const ligado = supabase.atendimento.registro('INC0004514');
    registro.vinculos = [{ id: 990, tipo: 'causado_por', sentido: 'saida', outro: ligado.id }];
    const antes = { numero: ligado.numero };
    ligado.numero = 'PRB0009100';
    await ir(page, '/registros/INC0004512');
    await page.getByRole('button', { name: 'Mais ações' }).click();
    conferir(await visivel(page.getByRole('menuitem', { name: 'Marcar como duplicado' })), 'CT-PB06: menu aberto');
    conferir(await page.getByRole('menuitem', { name: 'Criar problema' }).count() === 0, 'CT-PB06: item ausente com problema ligado');
    ligado.numero = antes.numero;
  });
  await fluxo(a, 'CT-PB07 ocultos e conflito de versão', async () => {
    supabase.reiniciar();
    await ir(page, '/problemas/PRB0009100?aba=vinculos');
    conferir(await visivel(page.getByText('1 incidente que você não vê.')), 'CT-PB07: ocultos só na contagem');
    await ir(page, '/problemas/PRB0009100');
    await page.getByLabel('Causa raiz').fill('Texto que o conflito não pode apagar.');
    problema().versao += 1;
    await page.getByRole('button', { name: 'Salvar análise' }).click();
    conferir(await visivel(page.getByRole('button', { name: 'Atualizar' })), 'CT-PB07: conflito com Atualizar');
    conferir(await page.getByLabel('Causa raiz').inputValue() === 'Texto que o conflito não pode apagar.', 'CT-PB07: texto mantido no conflito');
  });
  await fluxo(a, 'CT-PB08 agente, fechar e cancelar', async () => {
    supabase.reiniciar();
    Object.assign(problema(), { estado: 'resolvido' });
    await ir(page, '/problemas/PRB0009100');
    conferir(await visivel(page.getByRole('heading', { level: 1 })), 'CT-PB08: resolvido aberto');
    conferir(await page.getByRole('button', { name: /^(Fechar|Reabrir)$/ }).count() === 0, 'CT-PB08: agente sem fechar nem reabrir');
    Object.assign(problema(), { coordena: true });
    await ir(page, '/problemas/PRB0009100');
    await page.getByRole('button', { name: 'Fechar', exact: true }).click();
    const dialogo = page.getByRole('dialog');
    if (await dialogo.count() > 0) {
      await dialogo.getByLabel('Justificativa do fechamento antecipado').fill('Correção já confirmada com os usuários afetados.');
      await dialogo.getByRole('button', { name: 'Fechar problema' }).click();
    }
    conferir(await visivel(page.getByText('Problema fechado.')), 'CT-PB08: fechado pelo coordenador');
    conferir(supabase.problemas().chamadas.includes('fechar_problema'), 'CT-PB08: pela RPC de fechar');
    supabase.reiniciar();
    Object.assign(problema(), { coordena: true });
    await ir(page, '/problemas/PRB0009100');
    await page.getByRole('button', { name: 'Cancelar problema' }).click();
    await page.getByRole('dialog').getByLabel('Motivo').selectOption('31');
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar problema' }).click();
    conferir(await visivel(page.getByText('Problema cancelado.')), 'CT-PB08: cancelado pelo coordenador');
    conferir(problema().estado === 'cancelado', 'CT-PB08: estado cancelado');
  });
  await fluxo(a, 'CT-PB09 recusas do erro conhecido', async () => {
    supabase.reiniciar();
    Object.assign(problema(), { estado: 'causa_identificada', coordena: true, categoria_extra: true, contorno: 'Desligar e ligar a impressora.', causa_raiz: 'O fusor está gasto e esquenta demais em uso contínuo.' });
    await ir(page, '/problemas/PRB0009100');
    await page.getByRole('button', { name: 'Gerar rascunho de erro conhecido' }).click();
    await page.getByRole('button', { name: 'Publicar e registrar erro conhecido' }).click();
    for (let i = 0; i < 50 && !supabase.problemas().chamadas.includes('publicar_artigo'); i += 1) await page.waitForTimeout(100);
    conferir(await visivel(page.locator('.tom-critico').first()), 'CT-PB09: publicar sem categoria é recusado na tela');
    conferir(problema().artigo.estado === 'rascunho' && problema().estado === 'causa_identificada', 'CT-PB09: nada mudou sem categoria');
    await ir(page, '/problemas/PRB0009100');
    const formulario = page.getByRole('form', { name: 'Completar o erro conhecido' });
    await formulario.getByLabel('Categoria de conhecimento').selectOption('2');
    await formulario.getByLabel('Sintomas').fill('A impressora para e mostra papel atolado.');
    await formulario.getByRole('button', { name: 'Completar o rascunho' }).click();
    for (let i = 0; i < 50 && !supabase.problemas().chamadas.includes('salvar_artigo'); i += 1) await page.waitForTimeout(100);
    conferir(await visivel(formulario.locator('.tom-critico').first()), 'CT-PB09: categoria sem nível é recusada na tela');
    conferir(await formulario.getByLabel('Sintomas').inputValue() === 'A impressora para e mostra papel atolado.', 'CT-PB09: texto mantido');
    conferir(problema().artigo.categoria_id === null, 'CT-PB09: categoria não gravada');
  });
  await fluxo(a, 'CT-PB11 conflito e remover', async () => {
    supabase.reiniciar();
    await ir(pagina, '/mudancas/configuracao?aba=janelas');
    await pagina.getByRole('button', { name: 'Alterar o congelamento Fechamento do mês' }).click();
    const dialogo = pagina.getByRole('dialog');
    await dialogo.getByLabel('Nome').fill('Fechamento trimestral');
    supabase.problemas().congelamentos[0].versao += 1;
    await dialogo.getByRole('button', { name: 'Salvar congelamento' }).click();
    conferir(await visivel(dialogo.locator('.tom-critico')), 'CT-PB11: conflito avisado');
    conferir(await dialogo.getByLabel('Nome').inputValue() === 'Fechamento trimestral', 'CT-PB11: texto mantido no conflito');
    conferir(supabase.problemas().congelamentos[0].nome === 'Fechamento do mês', 'CT-PB11: nada gravado no conflito');
    await ir(pagina, '/mudancas/configuracao?aba=janelas');
    await pagina.getByRole('button', { name: 'Remover o congelamento Fechamento do mês' }).click();
    await pagina.getByRole('dialog').getByRole('button', { name: 'Remover', exact: true }).click();
    conferir(await visivel(pagina.getByText('Congelamento removido.')), 'CT-PB11: removido');
    conferir(supabase.problemas().congelamentos.length === 0, 'CT-PB11: fora do falso');
  });
  await fluxo(a, 'CT-PB10 administrador sem atendimento', async () => {
    supabase.reiniciar();
    const renata = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp');
    await ir(renata.page, '/mudancas/configuracao');
    conferir(await visivel(renata.page.getByRole('heading', { level: 1, name: 'Configuração de mudanças' })), 'CT-PB10: administrador entra');
    conferir(await renata.page.getByRole('button', { name: 'Novo modelo' }).count() === 0, 'CT-PB10: administrador não edita modelos');
    await ir(renata.page, '/mudancas/configuracao?aba=janelas');
    conferir(await visivel(renata.page.getByRole('button', { name: 'Novo congelamento' })), 'CT-PB10: administrador gere congelamentos');
    conferir(renata.erros.length === 0, `CT-PB10: nenhum erro (${renata.erros.slice(0, 2).join(' | ')})`);
    await renata.contexto.close();
  });
}
