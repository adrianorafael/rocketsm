// e2e da terceira leva do portal (spec 0025, CT-O10), chamado por
// tests/e2e/portal.e2e.mjs em 1280 e 360 px, claro e escuro: cabeçalho com a
// busca e "Conhecimento", a tecla `/`, a faixa e o selo de demonstração, a
// busca (resultados, abas, número direto, vazio, erro, termo curto), o
// relato (rascunho de outra pessoa descartado, validação com resumo e foco,
// sugestões, rascunho que volta do artigo, limite, confirmação com foco,
// relatar de novo), a base (lista, filtro, paginação, vazio, erro), o artigo
// (corpo hostil escapado, imagem externa como link, erro conhecido,
// arquivado, não encontrado), o INC em cada estado com a mensagem, a
// resposta à solução e o cancelamento (folha em 360), e o cancelamento do
// pedido (prévia, erro com o diálogo aberto, resultado parcial). Em cada
// tela, o `inspecionar` do portal: axe, alvos de 44 px, rolagem e CSP.
//
// Fica de fora (declarado na spec, seção 13): a sugestão limitada pelo
// Postgres do limite, a REQ encerrada entre a abertura e o envio e o
// carregando com o esqueleto da busca e da base.

const agora = () => Date.now();

async function abrirComoCarla(navegador, supabase, variante, APP) {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  return { contexto, page };
}

/**
 * @param {import('playwright').Browser} navegador
 * @param {any} supabase - O Supabase falso (tests/e2e/supabase-falso.mjs).
 * @param {{ nome: string, largura: number, tema: string }} variante
 * @param {{ APP: string, conferir: Function, visivel: Function, inspecionar: Function, escrever: Function, focoNoTitulo: Function }} a
 */
export async function percorrerPortalSolicitante(navegador, supabase, variante, a) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  escrever(`\n== portal, spec 0025, ${variante.nome} ==`);
  const v = variante.nome;
  const estreita = variante.largura < 768;
  const { contexto, page } = await abrirComoCarla(navegador, supabase, variante, APP);
  const erros = [];
  page.on('pageerror', (e) => erros.push(`${new URL(page.url()).pathname}${new URL(page.url()).search}: ${String(e)}`));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const h1 = (nome) => page.getByRole('heading', { level: 1, name: nome, exact: true });

  // RF-O01, RF-O02: o cabeçalho e o início.
  await ir('/portais/ti');
  conferir(await visivel(page.getByRole('link', { name: /Relatar um problema/ })), `${v}: ação rápida "Relatar um problema" no início`);
  if (!estreita) {
    conferir(await visivel(page.getByRole('navigation', { name: 'Principal', exact: true }).getByRole('link', { name: 'Conhecimento' })), `${v}: "Conhecimento" na navegação`);
    await page.locator('body').click({ position: { x: 5, y: 400 } });
    await page.keyboard.press('/');
    conferir(await page.evaluate(() => document.activeElement?.getAttribute('name') === 'termo'), `${v}: a tecla / leva o foco à busca`);
  }
  conferir(await page.getByText('Instalação com dados de demonstração').count() === 0, `${v}: sem lote ativo, sem a faixa de demonstração`);

  // RF-O03 (TELA-036): a faixa e o selo.
  supabase.solicitante().demonstracao = true;
  await ir('/portais/ti/minhas-solicitacoes');
  conferir(await visivel(page.getByText('Instalação com dados de demonstração')), `${v}: faixa de demonstração com lote ativo`);
  conferir(await visivel(page.locator('li', { hasText: 'INC0000456' }).getByText('Demonstração', { exact: true })), `${v}: selo de demonstração na lista`);
  await inspecionar(page, '036-demonstracao', variante);
  supabase.solicitante().demonstracao = false;

  // TELA-012 Busca (RF-O04 a RF-O06).
  await ir('/portais/ti/buscar?termo=impressora');
  conferir(await visivel(h1('Resultados para "impressora"')), `${v}: título da busca com o termo`);
  conferir(await visivel(page.getByRole('link', { name: 'Impressora não imprime' })), `${v}: artigo nos resultados`);
  await inspecionar(page, '012-busca', variante);
  await page.locator('nav.abas').getByRole('link', { name: /Artigos/ }).click();
  await page.waitForURL(/tipo=artigos/);
  conferir(await page.locator('nav.abas a[aria-current="page"]').textContent().then((t) => t?.startsWith('Artigos')), `${v}: aba Artigos marcada`);
  await ir('/portais/ti/buscar?termo=inc456');
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/INC0000456`, { timeout: 5000 }).catch(() => {});
  conferir(page.url() === `${APP}/portais/ti/minhas-solicitacoes/INC0000456`, `${v}: número da pessoa vai direto ao registro (${page.url()})`);
  await ir('/portais/ti/buscar?termo=INC0000999');
  conferir(await visivel(h1('Resultados para "INC0000999"')), `${v}: número de outra pessoa segue como texto, sem revelar`);
  await ir('/portais/ti/buscar?termo=xyzxyz');
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhum resultado para "xyzxyz"' })), `${v}: busca vazia`);
  conferir(await visivel(page.getByRole('link', { name: 'Relatar um problema' }).last()), `${v}: busca vazia leva ao relato`);
  await inspecionar(page, '012-busca-vazia', variante);
  await ir('/portais/ti/buscar?termo=a');
  conferir(await visivel(h1('Buscar no portal')), `${v}: termo curto mostra a orientação, sem consulta`);
  supabase.solicitante().falhar.buscar_no_portal = true;
  await ir('/portais/ti/buscar?termo=vpn');
  conferir(await visivel(page.getByRole('heading', { name: 'Não foi possível buscar agora' })), `${v}: erro da busca`);
  await inspecionar(page, '012-busca-erro', variante);
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  conferir(await visivel(h1('Resultados para "vpn"')), `${v}: "Tentar de novo" refaz a busca`);

  // TELA-019 Relatar um problema (RF-O07 a RF-O11).
  await ir('/portais/ti/relatar-problema');
  await page.evaluate(() => sessionStorage.setItem('feedsm-relato:outra-pessoa', '{"titulo":"de outra pessoa"}'));
  await ir('/portais/ti/relatar-problema');
  // O descarte roda depois da hidratação: espera até 5 s.
  conferir(await page.waitForFunction(() => sessionStorage.getItem('feedsm-relato:outra-pessoa') === null, null, { timeout: 5000 }).then(() => true, () => false), `${v}: o rascunho de outra pessoa é apagado ao carregar`);
  conferir(await page.getByLabel('O que está acontecendo?').inputValue() === '', `${v}: o rascunho de outra pessoa não preenche o formulário`);
  conferir(await page.locator('input[name="urgencia"]:checked').count() === 0, `${v}: urgência sem resposta marcada de início`);
  await inspecionar(page, '019-relatar', variante);
  await page.getByRole('button', { name: 'Enviar' }).click();
  const resumo = page.getByText('Corrija os campos abaixo para enviar.');
  conferir(await visivel(resumo), `${v}: resumo dos erros do relato`);
  conferir(await page.waitForFunction(() => document.activeElement?.querySelector('.faixa') != null || document.activeElement?.closest('.faixa') != null, null, { timeout: 3000 }).then(() => true, () => false), `${v}: foco no resumo dos erros`);
  conferir(await page.getByLabel('O que está acontecendo?').getAttribute('aria-describedby') === 'erro-relato-titulo', `${v}: erro ligado ao título`);
  await inspecionar(page, '019-relatar-erro', variante);

  await page.getByLabel('O que está acontecendo?').fill('Impressora parou');
  const sugestoes = page.getByRole('heading', { name: /podem? ajudar/ });
  conferir(await sugestoes.first().waitFor({ timeout: 5000 }).then(() => true, () => false), `${v}: sugestões depois de digitar o título`);
  await page.getByLabel('Descreva o problema').fill('Os documentos ficam na fila e não saem.');
  await page.getByLabel('Consigo trabalhar com dificuldade').check();
  // O rascunho volta depois de abrir a sugestão e voltar pelo histórico (RF-O08).
  await page.getByRole('link', { name: 'Impressora não imprime' }).click();
  await h1('Impressora não imprime').waitFor();
  await page.goBack();
  await page.getByLabel('O que está acontecendo?').waitFor();
  await page.waitForFunction(() => document.querySelector('#relato-titulo')?.value === 'Impressora parou', null, { timeout: 3000 }).catch(() => {});
  conferir(await page.getByLabel('O que está acontecendo?').inputValue() === 'Impressora parou', `${v}: o título volta do rascunho`);
  conferir(await page.getByLabel('Descreva o problema').inputValue() === 'Os documentos ficam na fila e não saem.', `${v}: a descrição volta do rascunho`);
  await page.getByLabel('Consigo trabalhar com dificuldade').check();

  // Limite de 30 por minuto: a faixa, sem perder o que foi digitado.
  supabase.solicitante().relatos = Array.from({ length: 30 }, () => agora());
  await page.getByRole('button', { name: 'Enviar' }).click();
  conferir(await visivel(page.getByText('Muitas solicitações em pouco tempo. Aguarde um minuto.')), `${v}: limite do relato em faixa`);
  conferir(await page.getByLabel('O que está acontecendo?').inputValue() === 'Impressora parou', `${v}: o limite não apaga o que foi digitado`);
  await inspecionar(page, '019-relatar-limite', variante);
  supabase.solicitante().relatos = [];

  await page.getByRole('button', { name: 'Enviar' }).click();
  await h1('Recebemos o seu relato').waitFor();
  conferir(await h1('Recebemos o seu relato').evaluate((el) => el === document.activeElement), `${v}: foco no título da confirmação`);
  conferir(await visivel(page.getByText('INC0000701')), `${v}: número do INC na confirmação`);
  conferir(await visivel(page.getByText('Primeira resposta prevista para 21/12/2026 às 10:30.')), `${v}: primeira resposta no fuso`);
  conferir(await page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('feedsm-relato:')).length) === 0, `${v}: o rascunho some depois do envio`);
  await inspecionar(page, '019-confirmacao', variante);
  await page.getByRole('link', { name: 'Acompanhar' }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/INC0000701`);
  conferir(await visivel(h1('Impressora parou')), `${v}: "Acompanhar" abre o INC novo`);

  await ir('/portais/ti/relatar-problema?de=INC0000460');
  conferir((await page.getByLabel('O que está acontecendo?').inputValue()).startsWith('Retorno de INC0000460: '), `${v}: "Relatar de novo" preenche o título`);
  await ir('/portais/ti/relatar-problema?de=INC0000999');
  conferir(await page.getByLabel('O que está acontecendo?').inputValue() === '', `${v}: número que não serve abre o formulário vazio`);

  // "Cancelar" apaga o rascunho (R0220-03), também no "Relatar de novo".
  const rascunhos = () => page.evaluate(() => Object.keys(sessionStorage).filter((k) => k.startsWith('feedsm-relato:')).length);
  for (const consulta of ['', '?de=INC0000460']) {
    const caso = consulta || 'sem relacionado';
    await ir(`/portais/ti/relatar-problema${consulta}`);
    await page.getByLabel('Descreva o problema').fill('Texto que vai ser descartado.');
    conferir(await rascunhos() === 1, `${v}: o rascunho é gravado ao digitar (${caso})`);
    await page.getByRole('link', { name: 'Cancelar', exact: true }).click();
    await page.waitForURL(`${APP}/portais/ti`);
    conferir(await rascunhos() === 0, `${v}: "Cancelar" apaga o rascunho (${caso})`);
    await ir(`/portais/ti/relatar-problema${consulta}`);
    conferir(await page.getByLabel('Descreva o problema').inputValue() === '', `${v}: o texto descartado não volta (${caso})`);
  }

  // TELA-020 Base de conhecimento (RF-O12).
  await ir('/portais/ti/artigos');
  conferir(await visivel(h1('Base de conhecimento')), `${v}: título da base`);
  conferir(await visivel(page.getByText('25 artigos')), `${v}: total da base`);
  conferir(await visivel(page.getByText(/min de leitura/).first()), `${v}: tempo de leitura na lista`);
  if (estreita) conferir(await visivel(page.getByRole('link', { name: 'Carregar mais' })), `${v}: "Carregar mais" abaixo de 768 px`);
  else conferir(await visivel(page.getByRole('link', { name: 'Próxima' })), `${v}: paginação numerada em 1280`);
  await inspecionar(page, '020-base', variante);
  await page.getByLabel('Assunto').selectOption({ label: 'Acessos' });
  await page.getByRole('search', { name: 'Buscar na base de conhecimento' }).getByRole('button', { name: 'Buscar' }).click();
  await page.waitForURL(/categoria=1/);
  conferir(await visivel(page.getByText('2 artigos')), `${v}: filtro por assunto`);
  await ir('/portais/ti/artigos?termo=xyzxyz');
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhum artigo encontrado' })), `${v}: base sem resultados`);
  await inspecionar(page, '020-base-vazia', variante);
  supabase.solicitante().falhar.listar_artigos_do_portal = true;
  await ir('/portais/ti/artigos');
  conferir(await visivel(page.getByRole('heading', { name: 'Não foi possível carregar os artigos' })), `${v}: erro da base`);
  await inspecionar(page, '020-base-erro', variante);
  // PEND-437: a página desenha a falha; "Tentar de novo" relê sem erro no console.
  await page.getByRole('button', { name: 'Tentar de novo' }).click();
  conferir(await visivel(page.getByText('25 artigos')), `${v}: "Tentar de novo" recarrega a base`);

  // TELA-021 Artigo (RF-O13, RF-O14; G0025-05).
  await ir('/portais/ti/artigos/como-configurar-a-vpn');
  conferir(await visivel(h1('Como configurar a VPN')), `${v}: artigo publicado`);
  conferir(await visivel(page.getByRole('heading', { name: 'Não resolveu?' })), `${v}: "Não resolveu?" ao lado do artigo`);
  conferir(await visivel(page.getByRole('heading', { name: 'Na mesma categoria' })), `${v}: "Na mesma categoria"`);
  await inspecionar(page, '021-artigo', variante);
  await ir('/portais/ti/artigos/artigo-hostil');
  conferir(await page.evaluate(() => window.__hostil === undefined), `${v}: o corpo hostil não roda`);
  conferir(await page.locator('.conteudo-artigo img').count() === 0, `${v}: caminho com barra invertida não vira <img>`);
  conferir(await page.locator('.conteudo-artigo a[href^="javascript"]').count() === 0, `${v}: link javascript: não vira link`);
  // R0220-01: o caminho que normaliza para `//host` vira texto; só o link de fora vira link, com rel.
  conferir(await page.locator('.conteudo-artigo a[href^="//"], .conteudo-artigo img[src^="//"]').count() === 0, `${v}: nenhum endereço de outro site disfarçado de caminho`);
  conferir(await visivel(page.locator('.conteudo-artigo').getByText('ponto pai codificado volta')), `${v}: os caminhos com duas barras ficam como texto`);
  conferir(await page.locator('.conteudo-artigo a').count() === 1, `${v}: o único link do corpo hostil é o de fora`);
  conferir(/nofollow/.test((await page.locator('.conteudo-artigo a[href="https://outro.example/fora"]').getAttribute('rel')) ?? ''), `${v}: link de fora com nofollow`);
  await inspecionar(page, '021-artigo-hostil', variante);
  await ir('/portais/ti/artigos/imagem-externa');
  const imagemComoLink = page.getByRole('link', { name: 'Imagem: Mapa do terceiro andar' });
  conferir(await visivel(imagemComoLink), `${v}: imagem externa vira link`);
  conferir(/nofollow/.test((await imagemComoLink.getAttribute('rel')) ?? ''), `${v}: link da imagem com nofollow`);
  conferir(await page.locator('.conteudo-artigo img').count() === 1, `${v}: imagem interna continua <img>`);
  await inspecionar(page, '021-artigo-imagem', variante);
  await ir('/portais/ti/artigos/impressora-nao-imprime');
  for (const secao of ['Sintomas', 'Causa', 'Como contornar']) conferir(await visivel(page.getByRole('heading', { level: 2, name: secao })), `${v}: erro conhecido com ${secao}`);
  await ir('/portais/ti/artigos/antigo-procedimento');
  conferir(await visivel(h1('Este artigo foi arquivado')), `${v}: artigo arquivado`);
  await ir('/portais/ti/artigos/nao-existe');
  conferir(await visivel(h1('Página não encontrada')), `${v}: artigo inexistente dá não encontrado`);

  // TELA-037 INC (RF-O15 a RF-O22).
  const titulo = (n) => `Impressora do 3º andar não imprime (${n})`;
  await ir('/portais/ti/minhas-solicitacoes/INC0000456');
  conferir(await visivel(h1(titulo('INC0000456'))), `${v}: INC com o título`);
  conferir(await visivel(page.getByText(/^Previsão de atendimento: /)), `${v}: prazo em texto`);
  conferir(await visivel(page.getByText('Com a equipe Service Desk')), `${v}: equipe no resumo`);
  conferir(await visivel(page.getByText('Rafael Souza, Atendimento', { exact: false })), `${v}: quem atende com o nome`);
  conferir(await visivel(page.getByText(/^Outra pessoa/)), `${v}: outra pessoa sem o nome`);
  conferir(await visivel(page.getByText('Demonstração', { exact: true })), `${v}: selo de demonstração no detalhe`);
  conferir(await page.getByText(/Atrasad|No prazo/).count() === 0, `${v}: nada de "Atrasado" nem "No prazo"`);
  conferir(await page.locator('.mensagem-da-conversa strong', { hasText: 'driver' }).count() === 1, `${v}: resposta formatada em negrito, sem as marcas`);
  await inspecionar(page, '037-incidente', variante);
  await page.getByRole('textbox', { name: 'Mensagem' }).fill('Continua sem imprimir.');
  await page.getByRole('textbox', { name: 'Mensagem' }).press('Control+Enter');
  conferir(await visivel(page.getByText('Mensagem enviada.')), `${v}: "Mensagem enviada." depois do envio`);
  conferir(await visivel(page.getByText('Continua sem imprimir.')), `${v}: mensagem na conversa`);
  conferir(await page.getByRole('textbox', { name: 'Mensagem' }).inputValue() === '', `${v}: a caixa fica vazia`);
  conferir(await page.getByRole('textbox', { name: 'Mensagem' }).evaluate((el) => el === document.activeElement), `${v}: o foco volta à caixa`);

  await page.getByRole('button', { name: 'Não preciso mais de ajuda' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Cancelar o INC0000456?' });
  conferir(await visivel(dialogo), `${v}: diálogo de cancelar o INC`);
  if (estreita) conferir(await dialogo.evaluate((el) => Math.abs(el.getBoundingClientRect().width - window.innerWidth) <= 1), `${v}: o diálogo é folha abaixo de 768 px`);
  conferir(await page.getByRole('button', { name: 'Voltar' }).evaluate((el) => el === document.activeElement), `${v}: "Voltar" é o padrão do diálogo`);
  await inspecionar(page, '037-cancelar', variante);
  await dialogo.getByLabel('Quer contar o motivo? (opcional)').fill('Voltou a funcionar.');
  await dialogo.getByRole('button', { name: 'Cancelar registro' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Registro cancelado' })), `${v}: INC cancelado`);
  conferir(await visivel(page.getByText('Motivo: Resolvido por conta própria')), `${v}: motivo escolhido no servidor`);

  await ir('/portais/ti/minhas-solicitacoes/INC0000457');
  conferir(await visivel(page.getByText('Pausado: aguardando sua resposta')), `${v}: pausado aguardando a pessoa`);

  await ir('/portais/ti/minhas-solicitacoes/INC0000458');
  conferir(await visivel(page.getByRole('heading', { name: 'O seu problema foi resolvido?' })), `${v}: cartão do resolvido`);
  conferir(await visivel(page.getByText(/^Se não responder até /)), `${v}: prazo para responder`);
  await inspecionar(page, '037-resolvido', variante);
  await page.getByRole('button', { name: 'Não, continua' }).click();
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  conferir(await visivel(page.getByText('Conte o que continua acontecendo, com até 2.000 caracteres.')), `${v}: comentário obrigatório para reabrir`);
  await page.getByLabel('O que continua acontecendo?').fill('Ainda fica na fila.');
  await page.getByRole('button', { name: 'Enviar', exact: true }).click();
  conferir(await visivel(page.getByText('Você informou que o problema continua. A equipe voltou a atender.')), `${v}: reaberto com a faixa`);

  await ir('/portais/ti/minhas-solicitacoes/INC0000462');
  await page.getByRole('button', { name: 'Sim, resolveu' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Registro encerrado' })), `${v}: "Sim, resolveu" fecha`);

  await ir('/portais/ti/minhas-solicitacoes/INC0000460');
  const deNovo = page.getByRole('link', { name: 'Relatar de novo' });
  conferir(await visivel(deNovo) && (await deNovo.getAttribute('href')) === '/portais/ti/relatar-problema?de=INC0000460', `${v}: fechado com "Relatar de novo"`);
  await inspecionar(page, '037-fechado', variante);
  await ir('/portais/ti/minhas-solicitacoes/INC0000461');
  conferir(await visivel(page.getByRole('heading', { name: 'Registro cancelado' })), `${v}: cancelado só de leitura`);
  conferir(await page.getByRole('textbox', { name: 'Mensagem' }).count() === 0, `${v}: cancelado sem caixa de mensagem`);
  await ir('/portais/ti/minhas-solicitacoes/INC0000999');
  conferir(await visivel(h1('Página não encontrada')), `${v}: INC de outra pessoa dá não encontrado`);

  // TELA-038 Cancelar o pedido (RF-O23 a RF-O25).
  await ir('/portais/ti/minhas-solicitacoes/REQ0001200');
  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  const doPedido = page.getByRole('dialog', { name: 'Cancelar o pedido REQ0001200?' });
  conferir(await visivel(doPedido.getByText('Será cancelado')), `${v}: prévia com o item que será cancelado`);
  conferir(await visivel(doPedido.getByText('Em atendimento: só o time pode cancelar')), `${v}: prévia com o item em atendimento`);
  await inspecionar(page, '038-cancelar-pedido', variante);
  await doPedido.getByLabel('Motivo').selectOption({ label: 'Não preciso mais' });
  supabase.solicitante().falhar.cancelar_minha_requisicao = true;
  await doPedido.getByRole('button', { name: 'Cancelar pedido' }).click();
  conferir(await visivel(doPedido.getByText('Não foi possível cancelar agora. Nada foi alterado. Tente de novo em alguns minutos.')), `${v}: erro dentro do diálogo`);
  conferir(await doPedido.getByLabel('Motivo').inputValue() === '1', `${v}: o motivo fica depois do erro`);
  conferir(await page.waitForFunction(() => {
    const a = document.activeElement;
    return Boolean(a?.closest('dialog') && (a.querySelector('.faixa') || a.closest('.faixa')));
  }, null, { timeout: 3000 }).then(() => true, () => false), `${v}: foco na faixa do erro`);
  await doPedido.getByRole('button', { name: 'Cancelar pedido' }).click();
  const parcial = '1 item cancelado. O item RITM0002402 já está em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado nele.';
  conferir(await visivel(page.getByText(parcial)), `${v}: faixa do cancelamento parcial`);
  conferir(!(await doPedido.isVisible()), `${v}: o diálogo fecha depois do cancelamento`);
  await inspecionar(page, '038-cancelado', variante);

  conferir(erros.length === 0, `${v}: nenhum erro de JavaScript nas telas da spec 0025 (${erros.join(' | ')})`);
  await contexto.close();
}
