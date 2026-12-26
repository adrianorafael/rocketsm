// e2e do sino (spec 0030, fase C, TELA-114), chamado por
// tests/e2e/portal.e2e.mjs com E2E_SO_CONTA: contagem no nome do botão, painel
// com o título, aviso sem tela, "Marcar todas como lidas" e o aviso que leva
// ao pedido; o `inspecionar` no painel aberto.
import { USUARIO } from './supabase-falso.mjs';

export async function percorrerSino(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== sino, spec 0030, ${v} ==`);
  const agora = Date.now();
  supabase.sino().avisos[USUARIO] = [
    { id: 1, titulo: 'Aviso da administração', texto: 'Manutenção no sábado.', criado_em: new Date(agora - 3 * 3600e3).toISOString(), lida: false, destino: null },
    { id: 2, titulo: 'INC0000456 mudou de estado', texto: 'Em atendimento.', criado_em: new Date(agora - 5 * 60e3).toISOString(), lida: false,
      destino: { tela: 'solicitacao', numero: 'INC0000456', portal: 'ti' } },
  ];
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));

  await page.goto(`${APP}/portais/ti`, { waitUntil: 'load' });
  const sino = page.getByRole('button', { name: 'Notificações, 2 não lidas' });
  conferir(await visivel(sino), `${v}: o sino diz quantas não lidas`);
  await sino.click();
  conferir(await visivel(page.getByRole('heading', { name: '2 não lidas' })), `${v}: painel com o título`);
  conferir(await visivel(page.getByText('Manutenção no sábado.')), `${v}: aviso no painel`);
  await inspecionar(page, '114-sino', variante);

  if (fluxos) {
    await page.getByRole('button', { name: /Aviso da administração/ }).click();
    conferir(await visivel(page.getByText('Não há uma tela para este aviso no seu perfil')), `${v}: aviso sem tela`);
    conferir(await visivel(page.getByRole('heading', { name: '1 não lida' })), `${v}: aberto conta como lido`);
    await page.getByRole('button', { name: 'Marcar todas como lidas' }).click();
    conferir(await visivel(page.getByRole('heading', { name: 'Nenhuma não lida' })), `${v}: marcar todas`);
    conferir(supabase.sino().marcacoes === 1, `${v}: uma marcação no banco`);
    await page.getByRole('button', { name: /INC0000456 mudou de estado/ }).click();
    await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/INC0000456`, { timeout: 5000 }).catch(() => {});
    conferir(page.url() === `${APP}/portais/ti/minhas-solicitacoes/INC0000456`, `${v}: o aviso leva ao pedido (${page.url()})`);
  }

  conferir(erros.length === 0, `${v}: sem erro de página (${erros.join(' | ')})`);
  await contexto.close();
}
