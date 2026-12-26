// e2e da conta da pessoa (spec 0030, fase A), chamado por
// tests/e2e/portal.e2e.mjs: menu de conta com "Sair", perfil (recusa e
// sucesso), preferências (tema na hora, aviso desligado), meus dados (arquivo
// e contador) e o `inspecionar` do portal em cada tela.

import { RENATA } from './administracao-falso.mjs';
import { RAFAELA } from './atendimento-falso.mjs';

export async function percorrerConta(navegador, supabase, variante, a) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== conta, spec 0030, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true });
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const h1 = (nome) => page.getByRole('heading', { level: 1, name: nome, exact: true });
  const estado = () => supabase.conta();

  // RF-CP03: o menu de conta do portal, com o Esc devolvendo o foco.
  await ir('/portais/ti');
  const menu = page.locator('details.menu-conta');
  await menu.locator('summary').click();
  conferir(await visivel(menu.getByRole('button', { name: 'Sair' })), `${v}: menu de conta com "Sair"`);
  await page.keyboard.press('Escape');
  conferir(!(await menu.getAttribute('open') !== null), `${v}: Esc fecha o menu`);
  await menu.locator('summary').click();
  await menu.getByRole('link', { name: 'Meu perfil' }).click();

  // TELA-024.
  conferir(await visivel(h1('Meu perfil')), `${v}: perfil aberto pelo menu`);
  conferir(await visivel(page.getByText('Alterado pela administração.')), `${v}: dados do cadastro só de leitura`);
  await page.getByLabel('Telefone').fill('ramal 1');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  conferir(await visivel(page.locator('#erro-telefone')), `${v}: telefone recusado no campo`);
  conferir(await page.getByLabel('Telefone').inputValue() === 'ramal 1', `${v}: o que foi digitado fica`);
  await page.getByLabel('Telefone').fill('+55 (41) 98765-4321'); // scan-secrets:allow (fictício)
  await page.getByLabel('Nome de exibição').fill('Cacá');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  conferir(await visivel(page.getByText('Perfil salvo.').first()), `${v}: perfil salvo`);
  conferir(estado().perfil.nome_exibicao === 'Cacá', `${v}: o banco recebeu o nome`);
  await inspecionar(page, '024-perfil', variante);

  // Seções: abas no largo, seleção no estreito.
  const irPara = async (rotulo, caminho) => {
    if (variante.largura < 768) await page.getByLabel('Seção do perfil').selectOption(caminho);
    else await page.getByRole('navigation', { name: 'Seções do perfil' }).getByRole('link', { name: rotulo }).click();
  };

  // TELA-025.
  await irPara('Preferências', '/meu-perfil/preferencias');
  conferir(await visivel(h1('Preferências')), `${v}: preferências`);
  conferir(await page.getByRole('checkbox', { name: 'E-mail: Aprovação pedida' }).isDisabled(), `${v}: aprovação pedida não se desliga`);
  conferir(await page.getByRole('checkbox', { name: 'E-mail: SLA violado' }).count() === 0, `${v}: quem não atende não vê o SLA`);
  await inspecionar(page, '025-preferencias', variante);
  await page.getByRole('radio', { name: 'Escuro' }).check();
  await page.getByRole('checkbox', { name: 'E-mail: Nota pública' }).uncheck();
  await page.getByRole('button', { name: 'Salvar preferências' }).click();
  conferir(await visivel(page.getByText('Preferências salvas.').first()), `${v}: preferências salvas`);
  await page.waitForFunction(() => document.documentElement.getAttribute('data-tema') === 'escuro', null, { timeout: 5000 }).catch(() => {});
  conferir(await page.locator('html').getAttribute('data-tema') === 'escuro', `${v}: o tema vale na hora`);
  conferir(estado().desligados.join() === 'nota_publica', `${v}: só a nota pública desligada (${estado().desligados})`);

  // TELA-041.
  await irPara('Meus dados', '/meu-perfil/meus-dados');
  conferir(await visivel(h1('Meus dados')), `${v}: meus dados`);
  conferir(await visivel(page.getByText('Exportações nas últimas 24 horas: 0 de 3')), `${v}: contador`);
  await inspecionar(page, '041-meus-dados', variante);
  await page.getByRole('button', { name: 'Exportar meus dados' }).click();
  const baixar = page.getByRole('link', { name: /^Baixar meus-dados-/ });
  conferir(await visivel(baixar), `${v}: o arquivo fica para baixar`);
  const [arquivo] = await Promise.all([page.waitForEvent('download'), baixar.click()]);
  const conteudo = JSON.parse(await (await arquivo.createReadStream()).toArray().then((p) => Buffer.concat(p).toString('utf8')));
  conferir(conteudo.preferencias_de_notificacao?.email_desligado?.join() === 'nota_publica', `${v}: as preferências vão no arquivo`);
  conferir(conteudo.acessos?.[0]?.navegador === 'Chrome', `${v}: os acessos vão no arquivo`);
  conferir(await visivel(page.getByText('Exportações nas últimas 24 horas: 1 de 3')), `${v}: o contador anda`);
  estado().exportacoes = 3;
  await ir('/meu-perfil/meus-dados');
  conferir(await visivel(page.getByText('Uma nova exportação fica disponível em', { exact: false })), `${v}: no limite, a data da liberação`);
  conferir(await page.getByRole('button', { name: 'Exportar meus dados' }).getAttribute('aria-disabled') === 'true', `${v}: no limite, o botão desabilitado`);
  await inspecionar(page, '041-no-limite', variante);

  // "Sair" encerra e volta à entrada.
  await ir('/meu-perfil');
  await page.locator('details.menu-conta summary').click();
  await page.locator('details.menu-conta').getByRole('button', { name: 'Sair' }).click();
  await page.waitForURL(/\/entrar/, { timeout: 8000 }).catch(() => {});
  conferir(page.url().includes('/entrar'), `${v}: "Sair" leva à entrada`);

  conferir(erros.length === 0, `${v}: sem erro de página (${erros.join(' | ')})`);
  await contexto.close();

  // CT-CP17: quem atende e quem administra usam a moldura do console, com o perfil no rodapé.
  for (const [quem, sub, aal, atende] of [['atendimento', RAFAELA, 'aal1', true], ['administração', RENATA, 'aal2', false]]) {
    const outro = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
    await outro.addCookies([{ ...supabase.cookiePara(sub, aal, aal === 'aal2' ? 'totp' : 'password'), url: APP }]);
    await outro.addInitScript(() => {
      window.__violacoesCsp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    const tela = await outro.newPage();
    if (atende) {
      await tela.goto(`${APP}/meu-perfil/preferencias`, { waitUntil: 'load' });
      conferir(await visivel(tela.getByRole('heading', { level: 1, name: 'Preferências', exact: true })), `${v}: preferências de quem atende`);
      conferir(await tela.getByRole('checkbox', { name: 'E-mail: SLA violado' }).count() === 1, `${v}: quem atende vê o SLA`);
    } else {
      // Quem só administra não atende: nas telas da conta usa o portal; o rodapé é o da administração.
      await tela.goto(`${APP}/administracao/usuarios`, { waitUntil: 'load' });
    }
    conferir(await tela.locator('a.pe-conta[href="/meu-perfil"]').count() > 0, `${v}: o rodapé leva ao perfil (${quem})`);
    await inspecionar(tela, atende ? '025-atendimento' : '204-pessoas-pe-conta', variante);
    await outro.close();
  }
}
