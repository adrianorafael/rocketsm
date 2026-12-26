// e2e da segurança da conta (spec 0030, fase B, CT-CP20), chamado por
// tests/e2e/portal.e2e.mjs em 1280 e 360 px, claro e escuro: senha, segundo
// fator (ativar, trocar de aplicativo, dois aplicativos, remover, reconfirmar),
// outros dispositivos e acessos, com o `inspecionar` em cada estado.
import { CODIGO_TOTP_E2E, SENHA_E2E } from './supabase-falso.mjs';

const CARLA = 'e2e00000-0000-4000-8000-000000000001';
const NOVA = 'senha nova do e2e 2026'; // scan-secrets:allow (fictícia, só no Supabase falso)

export async function percorrerContaSeguranca(navegador, supabase, variante, a) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== segurança da conta, spec 0030, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(CARLA), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const abrir = () => page.goto(`${APP}/meu-perfil/seguranca`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');
  const confirmeQueEVoce = page.getByRole('dialog', { name: 'Confirme que é você' });
  const status = (texto) => visivel(page.getByRole('status').filter({ hasText: texto }));

  await abrir();
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Segurança da conta', exact: true })), `${v}: a tela abre`);
  conferir(await visivel(page.getByText('Acesso sem detalhe').locator('visible=true')), `${v}: sessão sem registro aparece`);
  conferir(await visivel(page.getByText('Esta sessão').locator('visible=true')), `${v}: a sessão atual é marcada`);
  conferir(await visivel(page.getByRole('link', { name: 'Ativar' })), `${v}: sem fator, o botão Ativar`);
  await inspecionar(page, '026-seguranca', variante);

  // RF-CP20: senha atual errada e depois certa.
  const senhas = async (atual) => {
    await page.getByLabel('Senha atual').fill(atual);
    await page.getByLabel('Nova senha', { exact: true }).fill(NOVA);
    await page.getByLabel('Repetir a nova senha').fill(NOVA);
    await page.getByRole('button', { name: 'Trocar senha' }).click();
  };
  await senhas('senha errada de teste'); // scan-secrets:allow (fictícia)
  conferir(await visivel(page.getByText('A senha atual não confere.')), `${v}: senha atual errada`);
  conferir(supabase.contaSeguranca().trocas === 0, `${v}: nada foi registrado`);
  await senhas(SENHA_E2E);
  conferir(await status('Senha trocada.'), `${v}: senha trocada`);
  conferir(supabase.contaSeguranca().trocas === 1, `${v}: a trilha foi gravada`);
  conferir(await page.getByLabel('Senha atual').inputValue() === '', `${v}: os campos são limpos`);

  // RF-CP24: outros dispositivos, com o foco em "Voltar".
  await page.getByRole('button', { name: 'Sair dos outros dispositivos' }).click();
  conferir(await page.evaluate(() => document.activeElement?.textContent === 'Voltar'), `${v}: o foco começa em Voltar`);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sair dos outros dispositivos' }).click();
  await dialogo.getByRole('button', { name: 'Sair dos outros' }).click();
  conferir(await status('desconectados'), `${v}: saída anunciada`);

  // RF-CP22: trocar de aplicativo, com código recente.
  supabase.definirFatores(CARLA, ['antigo']);
  await contexto.addCookies([{ ...supabase.cookiePara(CARLA, 'aal2', 'totp'), url: APP }]);
  await abrir();
  await page.getByRole('button', { name: 'Trocar de aplicativo' }).click();
  await dialogo.getByRole('button', { name: 'Começar' }).click();
  conferir(await visivel(dialogo.getByAltText('QR code para o aplicativo autenticador')), `${v}: o QR do aplicativo novo`);
  await inspecionar(page, '026-trocar', variante);
  await dialogo.getByLabel('Código do aplicativo novo').fill('000000');
  await dialogo.getByRole('button', { name: 'Confirmar o aplicativo novo' }).click();
  conferir(await visivel(dialogo.getByText('Código incorreto ou vencido.', { exact: false })), `${v}: código errado no campo`);
  conferir(supabase.fatoresDe(CARLA).includes('antigo'), `${v}: o antigo continua`);
  await dialogo.getByLabel('Código do aplicativo novo').fill(CODIGO_TOTP_E2E);
  await dialogo.getByRole('button', { name: 'Confirmar o aplicativo novo' }).click();
  conferir(await status('Aplicativo trocado.'), `${v}: trocado`);
  conferir(!supabase.fatoresDe(CARLA).includes('antigo') && supabase.fatoresDe(CARLA).length === 1, `${v}: só o novo ficou`);

  // Emenda E3: fator e sessão só com a senha; o diálogo pede o código e reenvia.
  await contexto.addCookies([{ ...supabase.cookiePara(CARLA, 'aal1', 'password'), url: APP }]);
  await abrir();
  await page.getByRole('button', { name: 'Remover verificação' }).click();
  await dialogo.getByRole('button', { name: 'Remover', exact: true }).click();
  conferir(await visivel(confirmeQueEVoce), `${v}: pede o código antes de remover`);
  await confirmeQueEVoce.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await confirmeQueEVoce.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await status('removida'), `${v}: removida depois do código`);
  conferir(supabase.fatoresDe(CARLA).length === 0, `${v}: nenhum fator`);

  // Emenda E2: dois aplicativos.
  supabase.definirFatores(CARLA, ['primeiro', 'segundo']);
  await contexto.addCookies([{ ...supabase.cookiePara(CARLA, 'aal2', 'totp'), url: APP }]);
  await abrir();
  conferir(await visivel(page.getByRole('heading', { name: 'Há dois aplicativos' })), `${v}: dois aplicativos`);
  await inspecionar(page, '026-dois', variante);
  await page.getByRole('button', { name: 'Remover o aplicativo antigo' }).click();
  await dialogo.getByLabel('Código do aplicativo novo').fill(CODIGO_TOTP_E2E);
  await dialogo.getByRole('button', { name: 'Remover', exact: true }).click();
  conferir(await status('Aplicativo removido.'), `${v}: o antigo saiu`);
  conferir(supabase.fatoresDe(CARLA).join() === 'segundo', `${v}: ficou o mais novo`);

  conferir((await page.evaluate(() => window.__violacoesCsp ?? [])).length === 0, `${v}: nenhuma violação de CSP`);
  conferir(erros.length === 0, `${v}: nenhum erro de página (${erros.join(' | ')})`);
  await contexto.close();
}
