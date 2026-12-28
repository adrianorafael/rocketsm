// e2e das notificações da administração (spec 0034, entrega C: TELA-224,
// 225 e 244), chamado por tests/e2e/portal.e2e.mjs com
// E2E_SO_ADM_NOTIFICACOES=1: a entrada que leva às regras, a regra que
// recusa e-mail na nota privada antes de enviar e a que salva mandando os
// campos lidos, o modelo com a variável desconhecida apontada no campo, a
// prévia, o teste com o endereço antes e a restauração com confirmação, e
// as entregas com o filtro, a faixa do canal com problema e "Tentar agora".
import { regrasDeExemplo } from './adm-notificacoes-falso.mjs';
import { RENATA } from './administracao-falso.mjs';

export async function percorrerAdmNotificacoes(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  supabase.notificacoes().regras = regrasDeExemplo();
  const v = variante.nome;
  escrever(`\n== Notificações da administração, spec 0034 entrega C, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const antigo = Math.floor(Date.now() / 1000) - 20 * 60;
  await contexto.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', antigo), url: APP }]);
  const page = await contexto.newPage();
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');

  await ir('/administracao/notificacoes');
  conferir(page.url().endsWith('/administracao/notificacoes/regras'), `${v}: a entrada leva às regras`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Notificações' })), `${v}: TELA-224 com o título`);
  conferir(await visivel(page.getByRole('heading', { name: 'Nota privada' })), `${v}: regras agrupadas por evento`);
  conferir(await visivel(page.getByText('Desativada por Bruno Alves', { exact: false })), `${v}: quem desativou`);
  await inspecionar(page, '224-regras', variante);
  await ir('/administracao/notificacoes/modelos');
  conferir(await visivel(page.getByRole('heading', { name: 'Estado alterado (E-mail)' })), `${v}: TELA-225 com o primeiro modelo em ordem alfabética`);
  conferir(await visivel(page.getByText('Prévia com um registro de exemplo')), `${v}: prévia`);
  await inspecionar(page, '225-modelos', variante);
  await ir('/administracao/notificacoes/entregas');
  conferir(await visivel(page.getByText('Canal com problema: Rafael Souza (E-mail)', { exact: false })), `${v}: TELA-244 com a faixa do canal com problema`);
  conferir(await visivel(page.locator('tbody').getByText('Falhou', { exact: true })), `${v}: resultado em texto`);
  await inspecionar(page, '244-entregas', variante);

  if (fluxos) {
    // Regra: e-mail na nota privada é recusado na tela, sem chamar o servidor.
    await ir('/administracao/notificacoes/regras');
    const nota = page.getByRole('form', { name: 'Regra Nota privada para quem atende' });
    await nota.getByRole('checkbox', { name: 'E-mail' }).check();
    await nota.getByRole('button', { name: /Salvar regra/ }).click();
    conferir(await visivel(nota.getByText('Aviso de nota privada nunca vai por e-mail.')), 'regra: nota privada sem e-mail recusada na tela');
    conferir(supabase.notificacoes().regras.find((r) => r.id === 12).canais.join() === 'app', 'regra: nada gravado');
    // Regra: ligar o Teams na abertura manda os campos como foram lidos.
    const abertura = page.getByRole('form', { name: 'Regra Aviso de abertura ao solicitante' });
    await abertura.getByRole('checkbox', { name: 'Teams' }).check();
    await abertura.getByRole('button', { name: /Salvar regra/ }).click();
    conferir(await visivel(page.getByText('Regra "Aviso de abertura ao solicitante" salva.')), 'regra: salva');
    const gravada = supabase.notificacoes().regras.find((r) => r.id === 11);
    conferir(gravada.canais.includes('teams') && gravada.destinatarios.join() === 'solicitante' && gravada.tipo_registro === null, 'regra: canais novos, o resto como lido');

    // Modelo: variável desconhecida apontada no campo, sem chamar o servidor.
    await ir('/administracao/notificacoes/modelos?modelo=1');
    const corpo = page.getByLabel('Texto da mensagem');
    await corpo.fill('Olá {{desconhecida}} {{link}}');
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    conferir(await visivel(page.getByText('Variável inexistente. Use uma das variáveis da lista.')), 'modelo: variável desconhecida apontada');
    conferir(await corpo.evaluate((el) => el === document.activeElement), 'modelo: foco no campo com erro');
    await corpo.fill('Aberto: {{registro.numero}}. Veja {{link}}');
    conferir(await visivel(page.getByText('Aberto: INC', { exact: false })), 'modelo: prévia acompanha o texto');
    await page.getByRole('button', { name: 'Salvar modelo' }).click();
    conferir(await visivel(page.getByText('Modelo salvo.')), 'modelo: salvo');
    // Teste: o endereço aparece antes de enviar.
    await page.getByRole('button', { name: 'Enviar teste para mim' }).click();
    conferir(await visivel(dialogo.getByText('O teste vai para', { exact: false })), 'teste: endereço antes de enviar');
    await dialogo.getByRole('button', { name: 'Enviar teste' }).click();
    conferir(await visivel(page.getByText('O teste vai para o seu e-mail nos próximos minutos.')), 'teste: enfileirado');
    conferir(supabase.notificacoes().testes === 1, 'teste: uma chamada');
    // Restauração com confirmação.
    await ir('/administracao/notificacoes/modelos?modelo=2');
    await page.getByRole('button', { name: 'Restaurar o modelo de fábrica' }).click();
    conferir(await visivel(dialogo.getByText('O texto atual é perdido.')), 'restaurar: confirmação');
    await dialogo.getByRole('button', { name: 'Restaurar', exact: true }).click();
    conferir(await visivel(page.getByText('Modelo restaurado ao texto de fábrica.')), 'restaurar: feito');
    conferir(supabase.notificacoes().modelos.find((m) => m.id === 2).de_fabrica === true, 'restaurar: de fábrica no servidor');

    // Entregas: filtro e "Tentar agora".
    await ir('/administracao/notificacoes/entregas?resultado=dead_letter');
    conferir(await page.locator('tbody tr').count() === 1, 'entregas: filtro por resultado');
    await page.getByRole('button', { name: /Detalhes/ }).first().click();
    conferir(await visivel(dialogo.getByText('Caixa de correio inexistente (550)')), 'entregas: último erro no detalhe');
    await dialogo.getByRole('button', { name: 'Tentar agora' }).click();
    conferir(await visivel(page.getByText('O envio voltou para a fila', { exact: false })), 'entregas: reenviado');
    conferir(supabase.notificacoes().reenvios.join() === '502', 'entregas: reenvio da linha certa');
    await ir('/administracao/notificacoes/entregas?resultado=enviado');
    await page.getByRole('button', { name: /Detalhes/ }).first().click();
    conferir(!(await visivel(dialogo.getByRole('button', { name: 'Tentar agora' }))), 'entregas: enviado sem "Tentar agora"');
  }
  await contexto.close();
}
