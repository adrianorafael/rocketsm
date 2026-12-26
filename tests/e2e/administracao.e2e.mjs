// e2e das telas de pessoas da administração (spec 0021, CT-D10 e CT-D11).
//
// Chamado por tests/e2e/portal.e2e.mjs, que sobe o Supabase falso, o build e
// o navegador e passa os auxiliares (este arquivo não roda sozinho, para não
// rodar o principal() de lá). Em cada variante (1280, 360 e 320, claro e
// escuro): a lista, o vazio, o erro, a ficha, o convite e o diálogo de
// reconfirmação, com axe, alvos, rolagem e CSP. Só na primeira variante, os
// fluxos: salvar, conflito da trava e dos papéis, edição não salva antes de
// encerrar sessões (Esc e foco de volta), papel de administrador com a
// reconfirmação do código (o reenvio automático, montado do estado atual),
// a resposta parcial (o banco pede o código depois de gravar os dados), o
// conjunto de fatores recente (Bruno, sem diálogo), o desbloqueio, a própria
// conta, o convite com e-mail repetido e o envio, o "Reenviar convite" de
// administrador pela lista, a sonda do 404 (agente e auditora, a trilha uma
// vez por requisição), a TELA-002 em modo reconfirmar e o "Sair" da moldura.
import { request as pedidoHttp } from 'node:http';
import { BRUNO, JULIANA, PATRICIA, RAFAEL, RENATA, SERGIO, TIAGO } from './administracao-falso.mjs';
import { CODIGO_TOTP_E2E, USUARIO } from './supabase-falso.mjs';

const agoraS = () => Math.floor(Date.now() / 1000);

/**
 * @param {any} navegador
 * @param {any} supabase
 * @param {{ nome: string, largura: number, tema: string }} variante
 * @param {{ APP: string, conferir: Function, visivel: Function, inspecionar: Function, escrever: Function, focoNoTitulo: Function }} a
 * @param {boolean} fluxos - Se roda os fluxos (só numa variante).
 */
export async function percorrerAdministracao(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  escrever(`\n== administração ${variante.nome} ==`);
  const { contexto, page } = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp', agoraS() - 20 * 60);
  const v = variante.nome;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });

  // TELA-202 lista.
  await ir('/administracao/usuarios');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Usuários' })), `${v}: TELA-202 com o título`);
  conferir(await visivel(page.getByText('Mostrando 1 a 20 de 35 usuários')), `${v}: TELA-202 mostra a contagem da página`);
  await inspecionar(page, '202-usuarios', variante);

  // Filtro inválido e página além do total: a situação vale "Todas" e a página vira a última.
  await ir('/administracao/usuarios?situacao=qualquer&pagina=999');
  await page.waitForURL(/pagina=2/, { timeout: 5000 }).catch(() => {});
  conferir(/pagina=2/.test(page.url()) && !/situacao=/.test(page.url()), `${v}: página além do total vai à última, sem a situação inválida (${page.url()})`);

  // Vazio com os filtros.
  await ir('/administracao/usuarios?situacao=desativado&papel=auditor');
  conferir(await visivel(page.getByRole('heading', { name: 'Nenhum usuário com esses filtros' })), `${v}: vazio com os filtros`);
  conferir(await visivel(page.getByRole('link', { name: 'Limpar filtros' })), `${v}: vazio com "Limpar filtros"`);
  await inspecionar(page, '202-vazio', variante);

  // Erro da leitura.
  supabase.falharListaDePessoas(true);
  await ir('/administracao/usuarios?termo=ana');
  conferir(await visivel(page.getByRole('heading', { name: 'Não foi possível carregar os usuários' })), `${v}: erro da lista`);
  conferir(await visivel(page.getByRole('link', { name: 'Tentar de novo' })), `${v}: erro da lista com "Tentar de novo"`);
  await inspecionar(page, '202-erro', variante);
  supabase.falharListaDePessoas(false);

  // TELA-203 ficha.
  await ir(`/administracao/usuarios/${JULIANA}`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Juliana Prado' })), `${v}: TELA-203 com o nome`);
  conferir(await visivel(page.getByRole('button', { name: 'Salvar alterações' })), `${v}: TELA-203 com "Salvar alterações"`);
  await inspecionar(page, '203-ficha', variante);

  // R020B-11: o diálogo de encerrar sessões com o número da ficha (Juliana tem 2), e Esc sem gravar.
  if (fluxos) {
    await page.getByRole('button', { name: 'Encerrar todas as sessões' }).click();
    conferir(await visivel(page.getByText('2 sessões abertas serão encerradas.')), `${v}: o diálogo diz quantas sessões serão encerradas`);
    await page.keyboard.press('Escape');
    conferir(supabase.pessoaDaAdministracao(JULIANA).sessoes === 2, `${v}: Esc no diálogo não encerra as sessões`);
  }

  // TELA-203 com o fator bloqueado.
  await ir(`/administracao/usuarios/${TIAGO}`);
  conferir(await visivel(page.getByText('Bloqueado por tentativas')), `${v}: selo do fator bloqueado`);
  await inspecionar(page, '203-bloqueado', variante);

  // TELA-204 convite.
  await ir('/administracao/usuarios/convidar');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Convidar usuário' })), `${v}: TELA-204 com o título`);
  conferir(await page.title() === 'Convidar usuário | Administração | FeedSM', `${v}: TELA-204 no modo convite com o título da aba`);
  conferir(await visivel(page.getByText('O convite expira no prazo do provedor de autenticação.', { exact: false })), `${v}: TELA-204 no modo convite com a faixa da validade`);
  await inspecionar(page, '204-convidar', variante);

  // TELA-234 autenticação.
  await ir('/administracao/autenticacao');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Autenticação' })), `${v}: TELA-234 com o título`);
  conferir(await visivel(page.getByRole('checkbox', { name: 'Administrador' })), `${v}: TELA-234 com os papéis`);
  await inspecionar(page, '234-autenticacao', variante);

  // O diálogo de reconfirmação aberto (marcar Administrador na ficha, com o código de 20 minutos atrás).
  await ir(`/administracao/usuarios/${JULIANA}`);
  await page.getByRole('checkbox', { name: 'Administrador' }).check();
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await page.getByRole('button', { name: 'Dar o papel' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Confirme que é você' })), `${v}: diálogo de reconfirmação`);
  await inspecionar(page, '203-reconfirmar', variante);

  if (fluxos) await percorrerFluxos(navegador, supabase, variante, a, page);
  await contexto.close();
  if (fluxos) await percorrerAutenticacao(navegador, supabase, variante, a);
}

/** TELA-234 (spec 0033): confirmação do efeito, código recente e reenvio; desligar o administrador mostra o aviso. */
async function percorrerAutenticacao(navegador, supabase, variante, a) {
  const { APP, conferir, visivel } = a;
  const v = `${variante.nome} autenticação`;
  supabase.reiniciar();
  const { contexto, page } = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp', agoraS() - 20 * 60);
  await page.goto(`${APP}/administracao/autenticacao`, { waitUntil: 'load' });
  await page.getByRole('checkbox', { name: 'Administrador' }).uncheck();
  conferir(await visivel(page.getByText('não é exigida dos administradores', { exact: false })), `${v}: aviso com o administrador desligado`);
  await page.getByRole('checkbox', { name: 'Agente' }).check();
  await page.getByRole('button', { name: 'Salvar exigência' }).click();
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Confirme que é você' })), `${v}: pede o código`);
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('dialog', { name: 'Confirme que é você' }).getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Exigência salva.')), `${v}: grava depois do código`);
  await page.reload({ waitUntil: 'load' });
  conferir(await page.getByRole('checkbox', { name: 'Agente' }).isChecked()
    && !(await page.getByRole('checkbox', { name: 'Administrador' }).isChecked()), `${v}: a leitura traz o gravado`);
  await contexto.close();
}

async function abrirComo(navegador, supabase, variante, APP, sub, aal, metodo, desde, vencidoHa = 0) {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(sub, aal, metodo, desde, vencidoHa), url: APP }]);
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  if (process.env.E2E_DEPURAR) {
    page.on('console', (m) => process.stdout.write(`  console: ${m.type()} ${m.text().slice(0, 300)}\n`));
    page.on('pageerror', (e) => process.stdout.write(`  pageerror: ${page.url()} ${String(e).slice(0, 120)}\n`));
    page.on('request', (r) => { if (r.method() === 'POST') process.stdout.write(`  POST ${r.url()} ${(r.headers()['next-action'] ?? '').slice(0, 12)}\n`); });
    page.on('response', (r) => { if (r.request().method() === 'POST') process.stdout.write(`  <- ${r.status()} ${r.url()}\n`); });
  }
  return { contexto, page };
}

async function percorrerFluxos(navegador, supabase, variante, a, page) {
  const { APP, conferir, visivel } = a;
  const v = `${variante.nome} fluxo`;
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const juliana = () => supabase.pessoaDaAdministracao(JULIANA);
  const salvar = () => page.getByRole('button', { name: 'Salvar alterações' }).click();

  // "Voltar" no diálogo do código não grava nada.
  const dialogo = page.getByRole('dialog', { name: 'Confirme que é você' });
  await dialogo.getByRole('button', { name: 'Voltar' }).click();
  await page.waitForTimeout(300);
  conferir(!(await dialogo.isVisible()) && !juliana().papeis.includes('administrador'), `${v}: "Voltar" no diálogo do código não grava`);
  // O segundo reautenticacao_exigida (o código não renovou a sessão) mostra o erro sem reabrir o diálogo.
  const pedirDeNovo = async () => {
    await salvar();
    await page.getByRole('button', { name: 'Dar o papel' }).click();
    await page.getByLabel('Código de verificação').waitFor({ timeout: 5000 }).catch(() => {});
  };
  await pedirDeNovo();
  supabase.naoRenovarTotp(true);
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Não foi possível confirmar agora. Entre de novo para continuar.')), `${v}: o segundo pedido do código mostra o erro`);
  conferir(!(await page.getByLabel('Código de verificação').isVisible()) && !juliana().papeis.includes('administrador'), `${v}: o segundo pedido não reabre o código nem grava`);
  conferir(await visivel(dialogo.getByRole('button', { name: 'Entrar de novo para confirmar' })), `${v}: o erro final oferece entrar de novo (R020B-12)`);
  supabase.naoRenovarTotp(false);
  await dialogo.getByRole('button', { name: 'Voltar' }).click();
  // R020B-04: o diálogo reabre limpo, sem o código nem o erro da vez anterior.
  await pedirDeNovo();
  conferir(await page.getByRole('textbox', { name: 'Código de verificação' }).inputValue() === '', `${v}: o diálogo reabre com o campo vazio`);
  conferir(await page.getByRole('textbox', { name: 'Código de verificação' }).getAttribute('aria-invalid') === null, `${v}: o diálogo reabre sem o erro anterior`);

  // O diálogo aberto pela parte comum: "Confirme que é você" com o código certo grava e não pede de novo.
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  if (process.env.E2E_DEPURAR) {
    await page.waitForTimeout(3000);
    await page.screenshot({ path: '.e2e-capturas/depurar-confirmar.png', fullPage: true });
    a.escrever('depois de confirmar');
  }
  conferir(await visivel(page.getByText('Alterações salvas.')), `${v}: o acerto do código reenvia sozinho e salva`);
  conferir(juliana().papeis.includes('administrador'), `${v}: o papel de administrador foi gravado`);

  // Retirar o papel logo depois: o código está recente, sem diálogo de código.
  await page.getByRole('checkbox', { name: 'Administrador' }).uncheck();
  await salvar();
  conferir(await visivel(page.getByRole('heading', { name: 'Retirar o papel de administrador de Juliana Prado?' })), `${v}: diálogo de retirar o papel`);
  await page.getByRole('button', { name: 'Retirar o papel' }).click();
  await page.waitForTimeout(500);
  conferir(!juliana().papeis.includes('administrador'), `${v}: papel retirado sem pedir o código de novo`);
  conferir(!(await page.getByRole('heading', { name: 'Confirme que é você' }).isVisible()), `${v}: sem diálogo de código com a confirmação recente`);

  // Salvar o cargo e o conflito da trava.
  await ir(`/administracao/usuarios/${JULIANA}`);
  await page.getByLabel('Cargo').fill('Coordenadora de suporte');
  await salvar();
  conferir(await visivel(page.getByText('Alterações salvas.')), `${v}: cargo salvo`);
  conferir(juliana().cargo === 'Coordenadora de suporte', `${v}: cargo gravado no falso`);
  await page.getByLabel('Cargo').fill('Outro cargo');
  await salvar();
  conferir(await visivel(page.getByText('Alterações salvas.')), `${v}: o segundo salvar não dá conflito (a trava foi adotada)`);
  supabase.gravarDadosPorOutraSessao(JULIANA, 'Cargo de outra sessão');
  await page.getByLabel('Cargo').fill('Mais um cargo');
  await salvar();
  conferir(await visivel(page.getByText('O cadastro mudou desde que você abriu. Atualize a página e tente de novo.')), `${v}: conflito da trava`);

  // Gestor digitado e não escolhido (R020B-05): Enter não salva, o erro fica no campo, com o foco nele.
  await ir(`/administracao/usuarios/${JULIANA}`);
  const antesDoGestor = JSON.stringify(juliana());
  const gestor = page.getByRole('combobox', { name: 'Gestor' });
  await gestor.fill('Pessoa que não existe');
  await gestor.press('Enter');
  conferir(await visivel(page.getByText('Escolha uma pessoa da lista.')), `${v}: gestor sem escolha mostra o erro no campo`);
  conferir(await gestor.evaluate((el) => el === document.activeElement), `${v}: o foco fica no campo do gestor`);
  await page.waitForTimeout(500);
  conferir(JSON.stringify(juliana()) === antesDoGestor && !(await page.getByText('Alterações salvas.').isVisible()), `${v}: gestor sem escolha não salva nada`);
  // A busca que falha anuncia o erro, não "0 pessoas encontradas".
  supabase.falharListaDePessoas(true);
  await gestor.fill('Ren');
  conferir(await visivel(page.getByText('Não foi possível buscar agora.')), `${v}: a busca do gestor que falha anuncia o erro`);
  supabase.falharListaDePessoas(false);

  // Conflito dos papéis (R0021-29): outra sessão tirou Agente; mexer nos papéis recusa sem gravar nem o cargo.
  await ir(`/administracao/usuarios/${JULIANA}`);
  supabase.mudarPapeisPorOutraSessao(JULIANA, []);
  await page.getByLabel('Cargo').fill('Cargo que não grava');
  await page.getByRole('checkbox', { name: 'Coordenador' }).check();
  await salvar();
  conferir(await visivel(page.getByText('O cadastro mudou desde que você abriu. Atualize a página e tente de novo.')), `${v}: conflito dos papéis`);
  conferir(juliana().cargo !== 'Cargo que não grava', `${v}: o conflito dos papéis não grava o cargo`);
  supabase.mudarPapeisPorOutraSessao(JULIANA, ['agente']);

  // Edição não salva antes de encerrar as sessões; Esc fecha e devolve o foco.
  await ir(`/administracao/usuarios/${JULIANA}`);
  await page.getByLabel('Cargo').fill('Edição não salva');
  const encerrar = page.getByRole('button', { name: 'Encerrar todas as sessões' });
  await encerrar.click();
  conferir(await visivel(page.getByText('Há alterações não salvas nos dados ou nos papéis. Se continuar, elas são descartadas.')), `${v}: aviso da edição não salva`);
  conferir(await visivel(page.getByRole('button', { name: 'Encerrar sessões' })), `${v}: o botão mantém o nome da ação`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  conferir(await encerrar.evaluate((el) => el === document.activeElement), `${v}: Esc devolve o foco ao botão`);
  await encerrar.click();
  await page.getByRole('button', { name: 'Encerrar sessões' }).click();
  conferir(await visivel(page.getByText('Sessões encerradas.')), `${v}: sessões encerradas`);
  conferir(juliana().sessoes === 0, `${v}: sessões zeradas no falso`);
  await page.waitForTimeout(800);
  conferir(await page.getByLabel('Cargo').inputValue() !== 'Edição não salva', `${v}: a ficha volta limpa depois da ação`);
  await page.getByLabel('Cargo').fill('Depois da ação');
  await salvar();
  conferir(await visivel(page.getByText('Alterações salvas.')), `${v}: o salvar depois da ação não dá conflito`);

  // Resposta parcial e desistência (R020B-06): "Voltar" no diálogo do código diz o que já foi gravado,
  // e a ficha continua suja só pelo que faltou (os papéis).
  supabase.envelhecerTotpDasSessoes(RENATA);
  await ir(`/administracao/usuarios/${JULIANA}`);
  await page.getByLabel('Cargo').fill('Cargo da desistência');
  await page.getByRole('checkbox', { name: 'Administrador' }).check();
  await salvar();
  await page.getByRole('button', { name: 'Dar o papel' }).click();
  await page.getByRole('textbox', { name: 'Código de verificação' }).waitFor({ timeout: 5000 }).catch(() => {});
  await dialogo.getByRole('button', { name: 'Voltar' }).click();
  conferir(await visivel(page.getByText(/^Os dados foram salvos\. Os papéis não/).first()), `${v}: desistir da resposta parcial diz que os dados foram salvos`);
  conferir(juliana().cargo === 'Cargo da desistência' && !juliana().papeis.includes('administrador'), `${v}: desistir grava só os dados`);
  // Sem prova no vazio: o papel marcado continua e é o que deixa a ficha suja.
  const aviso = page.getByText('Há alterações não salvas nos dados ou nos papéis. Se continuar, elas são descartadas.');
  const sujaAoEncerrar = async () => {
    await page.getByRole('button', { name: 'Encerrar todas as sessões' }).click();
    await visivel(page.getByRole('button', { name: 'Encerrar sessões' }));
    const sujo = await aviso.isVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    return sujo;
  };
  conferir(await page.getByRole('checkbox', { name: 'Administrador' }).isChecked(), `${v}: depois da desistência, o papel marcado continua`);
  conferir(await sujaAoEncerrar(), `${v}: depois da desistência, a ficha está suja pelo papel que faltou`);
  await page.getByRole('checkbox', { name: 'Administrador' }).uncheck();
  conferir(!(await sujaAoEncerrar()), `${v}: sem o papel novo, a ficha está limpa (a base é o que foi gravado)`);

  // Resposta parcial (RF-D22): o "banco" pede o código depois de gravar os dados; o reenvio sai do estado novo.
  supabase.envelhecerTotpDasSessoes(RENATA);
  await ir(`/administracao/usuarios/${JULIANA}`);
  await page.getByLabel('Cargo').fill('Cargo da resposta parcial');
  await page.getByRole('checkbox', { name: 'Administrador' }).check();
  await salvar();
  await page.getByRole('button', { name: 'Dar o papel' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Confirme que é você' })), `${v}: a resposta parcial abre o diálogo do código`);
  conferir(juliana().cargo === 'Cargo da resposta parcial', `${v}: os dados gravaram antes do código`);
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Alterações salvas.')), `${v}: o reenvio da resposta parcial salva`);
  conferir(juliana().papeis.includes('administrador'), `${v}: o reenvio leva a confirmação do papel`);

  // Desbloqueio pelo cartão com o "banco" pedindo o código (R020B-02 e R020B-03): o diálogo de uma ação do
  // cartão tem o campo com nome acessível e passa no axe; desistir (Esc) enquanto o código é conferido
  // cancela a ação, e o código já aceito continua valendo para a próxima ação.
  supabase.envelhecerTotpDasSessoes(RENATA);
  await ir(`/administracao/usuarios/${TIAGO}`);
  await page.getByRole('button', { name: 'Desbloquear segundo fator' }).click();
  conferir(await visivel(page.getByRole('textbox', { name: 'Código de verificação' })), `${v}: o campo do código do cartão tem nome acessível`);
  conferir(await page.locator('input[name="codigo"]').count() === 1, `${v}: um campo de código só na ficha (${await page.locator('input[name="codigo"]').count()})`);
  await a.inspecionar(page, '203-reconfirmar-cartao', variante);
  const parado = supabase.segurarVerify();
  await page.getByRole('textbox', { name: 'Código de verificação' }).fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await parado.chegou;
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  conferir(!(await page.getByRole('dialog', { name: 'Confirme que é você' }).isVisible()), `${v}: Esc fecha o diálogo durante a conferência do código`);
  parado.soltar();
  await page.waitForTimeout(1500);
  conferir(supabase.pessoaDaAdministracao(TIAGO).bloqueado, `${v}: desistir durante a conferência não desbloqueia`);
  conferir(!(await page.getByText('Segundo fator desbloqueado.').isVisible()), `${v}: desistir durante a conferência não anuncia sucesso`);
  // O código foi aceito: a próxima ação privilegiada nos 540 s não pede de novo.
  await page.getByRole('button', { name: 'Desbloquear segundo fator' }).click();
  conferir(await visivel(page.getByText('Segundo fator desbloqueado.')), `${v}: desbloqueio anunciado`);
  conferir(!(await page.getByRole('dialog', { name: 'Confirme que é você' }).isVisible()), `${v}: o código aceito antes vale para o desbloqueio`);
  conferir(!supabase.pessoaDaAdministracao(TIAGO).bloqueado, `${v}: desbloqueio gravado`);

  // Desativar pela ficha (R020B-11): o diálogo, "Desativar acesso", a faixa e o estado gravado.
  const pessoa01 = 'e2e00000-0000-4000-8000-000000000101';
  await ir(`/administracao/usuarios/${pessoa01}`);
  await page.getByRole('button', { name: 'Desativar acesso' }).click();
  const desativar = page.getByRole('dialog', { name: 'Desativar o acesso de Pessoa 01?' });
  conferir(await visivel(desativar), `${v}: diálogo de desativar com o nome`);
  await desativar.getByRole('button', { name: 'Desativar acesso' }).click();
  await page.waitForTimeout(800);
  conferir(supabase.pessoaDaAdministracao(pessoa01).estado === 'desativado', `${v}: desativar grava o estado`);
  conferir(!(await desativar.isVisible()), `${v}: o diálogo de desativar fecha depois da ação`);

  // Foco no h1 na troca de rota da administração (R020B-11): da ficha para a lista pela migalha.
  await page.getByRole('navigation', { name: /migalhas|Você está em/i }).getByRole('link', { name: 'Usuários' }).click();
  conferir(await a.focoNoTitulo(page, 'Usuários'), `${v}: foco no h1 da lista depois da troca de rota`);

  // A própria conta.
  await ir(`/administracao/usuarios/${RENATA}`);
  conferir(await visivel(page.getByText('Para encerrar as suas sessões ou trocar o seu segundo fator, use a sua conta.')), `${v}: a própria conta sem as ações`);

  // Convite: e-mail repetido e o envio.
  await ir('/administracao/usuarios/convidar');
  await page.getByLabel('Nome').fill('Nova Pessoa');
  await page.getByLabel('E-mail').fill(JSON.parse('"juliana\\u0040e2e.invalid"'));
  await page.getByRole('button', { name: 'Enviar convite' }).click();
  conferir(await visivel(page.getByText('Já existe um usuário com este e-mail.')), `${v}: e-mail repetido no campo`);
  conferir(await visivel(page.getByRole('link', { name: 'Abrir o cadastro de Juliana Prado' })), `${v}: link para o cadastro da pessoa`);
  conferir(await page.getByLabel('E-mail').evaluate((el) => el === document.activeElement), `${v}: foco no campo do e-mail`);
  conferir(await page.getByLabel('Nome').inputValue() === 'Nova Pessoa', `${v}: o formulário mantém o que foi digitado`);
  await page.getByLabel('E-mail').fill(JSON.parse('"nova\\u0040e2e.invalid"'));
  await page.getByRole('button', { name: 'Enviar convite' }).click();
  await page.waitForURL(/\/administracao\/usuarios$/, { timeout: 10000 }).catch(() => {});
  conferir(await visivel(page.getByText('Convite enviado para Nova Pessoa.')), `${v}: convite enviado, de volta à lista`);

  // Modo cadastro (PEND-308, divergência 13): com instalacao.convites_ativos falso, outro título, outro
  // apoio, outro botão e sem a faixa da validade; o aviso de sucesso é o do cadastro.
  supabase.definirConvitesAtivos(false);
  await ir('/administracao/usuarios/convidar');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Cadastrar usuário' })), `${v}: modo cadastro com o título`);
  conferir(await page.title() === 'Cadastrar usuário | Administração | FeedSM', `${v}: modo cadastro com o título da aba`);
  conferir(await visivel(page.getByText('A pessoa recebe um e-mail para definir a própria senha.')), `${v}: modo cadastro com o apoio`);
  conferir(await page.getByText('O convite expira no prazo do provedor de autenticação.', { exact: false }).count() === 0, `${v}: modo cadastro sem a faixa da validade`);
  conferir(await page.getByRole('button', { name: 'Enviar convite' }).count() === 0, `${v}: modo cadastro sem o botão do convite`);
  await a.inspecionar(page, '204-cadastrar', variante);
  await page.getByLabel('Nome').fill('Pessoa Cadastrada');
  await page.getByLabel('E-mail').fill(JSON.parse('"cadastrada\\u0040e2e.invalid"'));
  await page.getByRole('button', { name: 'Cadastrar usuário' }).click();
  await page.waitForURL(/\/administracao\/usuarios$/, { timeout: 10000 }).catch(() => {});
  conferir(await visivel(page.getByText('Cadastro criado para Pessoa Cadastrada.')), `${v}: cadastro criado, de volta à lista`);
  supabase.definirConvitesAtivos(true);

  // "Reenviar convite" de administrador pela lista, sem o código recente: o diálogo abre na lista.
  // Igor é a segunda linha dos convidados: o diálogo dela tem o campo com nome (R020B-02).
  supabase.envelhecerTotpDasSessoes(RENATA);
  await ir('/administracao/usuarios?situacao=convidado');
  await page.getByRole('button', { name: 'Mais ações de Igor Teles' }).click();
  await page.getByRole('menuitem', { name: 'Reenviar convite' }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Confirme que é você' })), `${v}: reenviar convite de administrador abre o diálogo`);
  conferir(await visivel(page.getByRole('textbox', { name: 'Código de verificação' })), `${v}: o campo do código da segunda linha tem nome acessível`);
  conferir(await page.locator('input[name="codigo"]').count() === 1, `${v}: um campo de código só na lista`);
  await a.inspecionar(page, '202-reconfirmar-linha', variante);
  await page.getByRole('textbox', { name: 'Código de verificação' }).fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Convite reenviado.')), `${v}: convite reenviado depois do código`);

  // "Cancelar convite" pelo menu (R020B-07 e R020B-11): a linha sai da lista e a mensagem fica na página,
  // com o foco no h1 (o item do menu que o tinha saiu da tela). Tab para fora do menu fecha (R020B-10).
  await ir('/administracao/usuarios?situacao=convidado');
  await page.getByRole('button', { name: 'Mais ações de Helena Prado' }).click();
  await page.getByRole('menu', { name: 'Ações de Helena Prado' }).waitFor({ timeout: 5000 }).catch(() => {});
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  conferir(!(await page.getByRole('menu', { name: 'Ações de Helena Prado' }).isVisible()), `${v}: Tab para fora do menu da linha fecha o menu`);
  await page.getByRole('button', { name: 'Mais ações de Helena Prado' }).click();
  await page.getByRole('menuitem', { name: 'Cancelar convite' }).click();
  await page.getByRole('dialog', { name: 'Cancelar o convite de Helena Prado?' }).getByRole('button', { name: 'Cancelar convite' }).click();
  conferir(await visivel(page.getByText('Convite cancelado.').first()), `${v}: "Convite cancelado." fica na página depois de a linha sair`);
  await page.getByRole('button', { name: 'Mais ações de Helena Prado' }).waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
  conferir(!(await page.getByRole('button', { name: 'Mais ações de Helena Prado' }).isVisible()), `${v}: a linha do convite cancelado saiu da lista`);
  conferir(await visivel(page.getByText('Convite cancelado.').first()), `${v}: "Convite cancelado." continua depois do refresh`);
  await page.waitForTimeout(500);
  conferir(await page.getByRole('heading', { level: 1, name: 'Usuários' }).evaluate((el) => el === document.activeElement), `${v}: o foco vai ao h1 depois do cancelamento`);

  // TELA-002 em modo reconfirmar (RF-D21): com o código de agora há pouco, direto à volta com reconfirmado=1.
  const volta = '/administracao/usuarios';
  const reconfirmar = `/confirmar-segundo-fator?voltar=${encodeURIComponent(volta)}&reconfirmar=1`;
  await ir(reconfirmar);
  await page.waitForURL(/reconfirmado=1/, { timeout: 10000 }).catch(() => {});
  conferir(/\/administracao\/usuarios\?reconfirmado=1/.test(page.url()), `${v}: TELA-002 com o código de até 60 s volta direto (${page.url()})`);
  // Com o código de 20 minutos atrás: o formulário; "Voltar sem confirmar" e o acerto voltam à tela.
  const antiga = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp', agoraS() - 20 * 60);
  await antiga.page.goto(`${APP}${reconfirmar}`, { waitUntil: 'load' });
  conferir(await visivel(antiga.page.getByRole('heading', { level: 1, name: 'Confirme que é você' })), `${v}: TELA-002 em modo reconfirmar`);
  conferir(await visivel(antiga.page.getByRole('link', { name: 'Voltar sem confirmar' })), `${v}: TELA-002 com "Voltar sem confirmar"`);
  await a.inspecionar(antiga.page, '002-reconfirmar', variante);
  await antiga.page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await antiga.page.getByRole('button', { name: 'Confirmar' }).click();
  await antiga.page.waitForURL(/reconfirmado=1/, { timeout: 10000 }).catch(() => {});
  conferir(/\/administracao\/usuarios\?reconfirmado=1/.test(antiga.page.url()), `${v}: TELA-002 volta com reconfirmado=1 (${antiga.page.url()})`);
  conferir(await visivel(antiga.page.getByText('Código confirmado. Refaça a alteração.')), `${v}: a faixa do código confirmado`);
  await antiga.contexto.close();
  // aal1 sem MFA exigido e com fator verificado também desenha o formulário (R0021-03); "Voltar sem confirmar" vai à volta.
  const sergio = await abrirComo(navegador, supabase, variante, APP, SERGIO, 'aal1', 'password', agoraS() - 60);
  await sergio.page.goto(`${APP}${reconfirmar}`, { waitUntil: 'load' });
  conferir(await visivel(sergio.page.getByRole('heading', { level: 1, name: 'Confirme que é você' })), `${v}: TELA-002 em aal1 sem MFA exigido desenha o formulário`);
  await sergio.page.getByRole('link', { name: 'Voltar sem confirmar' }).click();
  await sergio.page.waitForURL((u) => !u.pathname.startsWith('/confirmar-segundo-fator'), { timeout: 10000 }).catch(() => {});
  conferir(new URL(sergio.page.url()).pathname === volta && !/reconfirmado/.test(sergio.page.url()), `${v}: "Voltar sem confirmar" vai à volta (${sergio.page.url()})`);
  await sergio.contexto.close();
  // Sem fator: o modo reconfirmar manda ao cadastro, com a volta.
  const carla = await abrirComo(navegador, supabase, variante, APP, USUARIO, 'aal1', 'password', agoraS() - 60);
  await carla.page.goto(`${APP}${reconfirmar}`, { waitUntil: 'load' });
  conferir(new URL(carla.page.url()).pathname === '/configurar-segundo-fator', `${v}: TELA-002 sem fator vai ao cadastro (${carla.page.url()})`);
  await carla.contexto.close();

  // Bruno: o conjunto de fatores mudou há 1 hora; a mensagem com a data, sem o diálogo do código.
  const bruno = await abrirComo(navegador, supabase, variante, APP, BRUNO, 'aal2', 'totp', agoraS());
  await bruno.page.goto(`${APP}/administracao/usuarios/${JULIANA}`, { waitUntil: 'load' });
  await bruno.page.getByRole('checkbox', { name: 'Auditor' }).waitFor({ timeout: 5000 }).catch(() => {});
  const marcado = await bruno.page.getByRole('checkbox', { name: 'Administrador' }).isChecked();
  await bruno.page.getByRole('checkbox', { name: 'Administrador' }).setChecked(!marcado);
  await bruno.page.getByRole('button', { name: 'Salvar alterações' }).click();
  await bruno.page.getByRole('button', { name: /Dar o papel|Retirar o papel/ }).click();
  await bruno.page.waitForTimeout(1500);
  await bruno.page.screenshot({ path: '.e2e-capturas/203-bruno-conjunto-recente.png', fullPage: true });
  conferir(await visivel(bruno.page.getByText(/Os fatores da verificação em duas etapas da sua conta mudaram há pouco\. As ações que dão ou tiram acesso de administração ficam liberadas em \d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}\./)), `${v}: conjunto recente com a data`);
  conferir(!(await bruno.page.getByRole('heading', { name: 'Confirme que é você' }).isVisible()), `${v}: conjunto recente sem o diálogo do código`);
  await bruno.contexto.close();

  // Plano B (RF-D24, R020B-12): o erro final leva a entrar de novo, com a volta da ficha e reconfirmar=1.
  const planoB = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp', agoraS() - 20 * 60);
  await planoB.page.goto(`${APP}/administracao/usuarios/${JULIANA}`, { waitUntil: 'load' });
  const marcadoB = await planoB.page.getByRole('checkbox', { name: 'Administrador' }).isChecked();
  await planoB.page.getByRole('checkbox', { name: 'Administrador' }).setChecked(!marcadoB);
  await planoB.page.getByRole('button', { name: 'Salvar alterações' }).click();
  await planoB.page.getByRole('button', { name: /Dar o papel|Retirar o papel/ }).click();
  supabase.naoRenovarTotp(true);
  await planoB.page.getByRole('textbox', { name: 'Código de verificação' }).fill(CODIGO_TOTP_E2E);
  await planoB.page.getByRole('button', { name: 'Confirmar' }).click();
  await planoB.page.getByRole('button', { name: 'Entrar de novo para confirmar' }).click();
  await planoB.page.waitForURL(/\/entrar\?/, { timeout: 10000 }).catch(() => {});
  const destinoB = new URL(planoB.page.url());
  conferir(destinoB.pathname === '/entrar' && destinoB.searchParams.get('reconfirmar') === '1' && destinoB.searchParams.get('voltar') === `/administracao/usuarios/${JULIANA}`, `${v}: "Entrar de novo para confirmar" leva ao login com a volta (${planoB.page.url()})`);
  supabase.naoRenovarTotp(false);
  await planoB.contexto.close();

  // Sair pela moldura.
  await ir('/administracao/usuarios');
  await page.getByRole('button', { name: 'Sair do FeedSM' }).click();
  await page.waitForURL(/\/entrar/, { timeout: 10000 }).catch(() => {});
  conferir(/\/entrar/.test(page.url()), `${v}: "Sair do FeedSM" leva ao login`);
}

/** Pessoas do Auth falso de fora da administração, para as sondas (R0201-03). */
const MARCOS = 'e2e00000-0000-4000-8000-000000000002';
const PEDRO = 'e2e00000-0000-4000-8000-000000000003';
const ANA = 'e2e00000-0000-4000-8000-000000000005';
const RITA = 'e2e00000-0000-4000-8000-000000000006';

/** Os cabeçalhos que só a reescrita do proxy põe (resíduo (a) do desvio 23). */
const CABECALHOS_DA_REESCRITA = ['x-middleware-rewrite', 'x-nextjs-rewritten-path'];

/**
 * A sonda do 404 (RF-D01, RF-D02, RN-532; revisões R020B-01, R0201-01 e
 * R0201-03): agente e auditora recebem, na lista, no convite e na ficha,
 * também com extensão de imagem no caminho (`x.png`, `x.svg`,
 * `convidar.png`), a MESMA resposta da rota inexistente: status, cabeçalhos e
 * corpo (sem o nonce, o id de correlação e o caminho pedido, que a pessoa já
 * conhece), comparados com a rota inexistente da raiz (cabeçalhos fora os da
 * reescrita) e com a de dentro de `/administracao` (cabeçalhos inteiros),
 * também na requisição do RSC; a CSP com nonce em todas (o proxy rodou); no
 * navegador, o mesmo `document.title` e o mesmo `h1`. A trilha do acesso
 * negado sai uma vez por requisição (o proxy grava; a página não roda).
 * Depois, quem não administra e tem MFA exigido em aal1 ou a senha pendente
 * recebe o 404 antes do redirecionamento, e o administrador continua sendo
 * redirecionado.
 */
export async function sondaDoAdministracao404(navegador, supabase, a) {
  const { APP, conferir } = a;
  supabase.reiniciar();
  const rotas = [
    '/administracao/usuarios', '/administracao/usuarios/convidar', `/administracao/usuarios/${JULIANA}`,
    '/administracao/usuarios/x.png', '/administracao/usuarios/x.svg', '/administracao/usuarios/convidar.png', `/administracao/usuarios/${JULIANA}.svg`,
  ];
  const inexistentes = ['/rota-que-nao-existe', '/administracao/rota-que-nao-existe'];
  const inexistentesComExtensao = ['/rota-que-nao-existe.png', '/administracao/nao/x.png'];
  // O caminho pedido aparece no payload (`"c":["","administracao","usuarios"]`): só ele muda entre as respostas.
  const normalizarCorpo = (t, caminho) => t
    .replace(/nonce="[^"]*"/g, '')
    .replace(/\\"nonce\\":\\"[^"\\]*\\"/g, '')
    .replace(/"nonce":"[^"]*"/g, '')
    // A chave das fronteiras do metadata no RSC muda a cada resposta, até na mesma rota.
    .replace(/"(\$L[0-9a-f]+)","[A-Za-z0-9_-]{20,}"/g, '"$1","K"')
    .replace(/\\"c\\":\[[^\]]*\]/g, '"c":X')
    .split(caminho).join('CAMINHO');
  const variaveis = new Set(['date', 'x-feedsm-correlacao', 'content-security-policy', 'content-length', 'set-cookie', 'keep-alive', 'connection', 'transfer-encoding']);
  const cabecalhosFixos = (r, sem = []) => [...r.headers.entries()].filter(([k]) => !variaveis.has(k) && !sem.includes(k)).map(([k, v]) => `${k}: ${v}`).sort().join('\n');
  const pedidoDe = (sub) => {
    const cookie = supabase.cookiePara(sub, 'aal1', 'password');
    return async (caminho, rsc) => {
      const r = await fetch(`${APP}${caminho}`, { headers: { cookie: `${cookie.name}=${cookie.value}`, ...(rsc ? { rsc: '1' } : {}) }, redirect: 'manual' });
      const csp = r.headers.get('content-security-policy') ?? '';
      return {
        status: r.status, local: r.headers.get('location'), cabecalhos: cabecalhosFixos(r), semReescrita: cabecalhosFixos(r, CABECALHOS_DA_REESCRITA),
        comNonce: /script-src[^;]*'nonce-[^']+'/.test(csp) && r.headers.has('x-feedsm-correlacao'), corpo: normalizarCorpo(await r.text(), caminho),
      };
    };
  };
  for (const [nome, sub] of [['agente', RAFAEL], ['auditora', PATRICIA]]) {
    const cookie = supabase.cookiePara(sub, 'aal1', 'password');
    const pedir = pedidoDe(sub);
    for (const rsc of [false, true]) {
      const tipo = rsc ? 'RSC' : 'HTML';
      const [raiz, daArea] = [await pedir(inexistentes[0], rsc), await pedir(inexistentes[1], rsc)];
      conferir(raiz.status === 404 && daArea.status === 404, `404 ${tipo}: as rotas inexistentes dão 404 (${raiz.status}, ${daArea.status})`);
      conferir(raiz.corpo === daArea.corpo, `404 ${tipo}: a rota inexistente da administração tem o corpo da raiz (${nome})`);
      for (const caminho of inexistentesComExtensao) {
        const r = await pedir(caminho, rsc);
        conferir(r.status === 404 && r.corpo === raiz.corpo && r.comNonce, `404 ${tipo}: ${caminho} dá o 404 da raiz com a CSP com nonce (${nome}, ${r.status})`);
        conferir(r.semReescrita === raiz.semReescrita, `404 ${tipo}: ${caminho} tem os cabeçalhos da raiz, fora os da reescrita (${nome})`);
      }
      for (const caminho of rotas) {
        const antes = supabase.eventosDeAcesso().length;
        const r = await pedir(caminho, rsc);
        const depois = supabase.eventosDeAcesso().length;
        conferir(r.status === 404, `404 ${tipo}: ${nome} recebe 404 em ${caminho} (${r.status})`);
        conferir(r.corpo === raiz.corpo, `404 ${tipo}: ${nome} recebe em ${caminho} o corpo da rota inexistente da raiz`);
        conferir(r.cabecalhos === daArea.cabecalhos, `404 ${tipo}: ${nome} recebe em ${caminho} os cabeçalhos da rota inexistente da administração`);
        conferir(r.semReescrita === raiz.semReescrita, `404 ${tipo}: ${nome} recebe em ${caminho} os cabeçalhos da rota inexistente da raiz, fora os da reescrita`);
        conferir(r.comNonce, `404 ${tipo}: ${nome} recebe em ${caminho} a CSP com nonce e a correlação (o proxy rodou)`);
        conferir(!r.corpo.includes('__next_error__') && !/Administração/.test(r.corpo), `404 ${tipo}: ${nome} não recebe a casca de erro nem o título da tela em ${caminho}`);
        conferir(depois - antes === 1, `404 ${tipo}: a trilha do ${nome} gravada uma vez em ${caminho} (${depois - antes})`);
      }
    }
    // No navegador: o título e o h1 da rota inexistente, nas três rotas.
    const contexto = await navegador.newContext();
    await contexto.addCookies([{ ...cookie, url: APP }]);
    const page = await contexto.newPage();
    await page.goto(`${APP}${inexistentes[0]}`, { waitUntil: 'load' });
    const tituloDaRaiz = await page.title();
    for (const caminho of rotas) {
      await page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
      await page.getByRole('heading', { level: 1, name: 'Página não encontrada' }).waitFor({ timeout: 5000 }).catch(() => {});
      conferir(await page.title() === tituloDaRaiz, `404: ${nome} vê em ${caminho} o título da rota inexistente ("${await page.title()}")`);
      conferir(await page.getByRole('heading', { level: 1, name: 'Página não encontrada' }).isVisible(), `404: ${nome} vê "Página não encontrada" em ${caminho}`);
    }
    await contexto.close();
  }

  // Caminhos crus com `..` que começam por uma exclusão do `matcher` (`fontes/`, `marca/`, `_next/static/`), mandados
  // sem normalizar (o `fetch` resolveria o `..` no cliente): o proxy precisa rodar também neles.
  const cookieDoAgente = supabase.cookiePara(RAFAEL, 'aal1', 'password');
  const pedirCru = (caminho) => new Promise((resolver, rejeitar) => {
    const url = new URL(APP);
    const req = pedidoHttp({ host: url.hostname, port: url.port, path: caminho, headers: { cookie: `${cookieDoAgente.name}=${cookieDoAgente.value}` } }, (r) => {
      let corpo = '';
      r.setEncoding('utf8');
      r.on('data', (d) => { corpo += d; });
      r.on('end', () => resolver({ status: r.statusCode, csp: String(r.headers['content-security-policy'] ?? ''), correlacao: Boolean(r.headers['x-feedsm-correlacao']), corpo }));
    });
    req.on('error', rejeitar);
    req.end();
  });
  for (const caminho of [
    '/fontes/../administracao/usuarios', '/marca/%2e%2e/administracao/usuarios', '/_next/static/../../administracao/usuarios',
    '/fontes/..%2fadministracao/usuarios', '/marca/..%2fadministracao%2fusuarios.svg', '/_next/static/..%2f..%2fadministracao/usuarios',
  ]) {
    const antes = supabase.eventosDeAcesso().length;
    const r = await pedirCru(caminho);
    const depois = supabase.eventosDeAcesso().length;
    const comNonce = /script-src[^;]*'nonce-[^']+'/.test(r.csp) && r.correlacao;
    conferir(r.status === 404 && !r.corpo.includes('__next_error__') && !/Administração/.test(r.corpo), `404 cru: ${caminho} não sai na casca de erro (${r.status}, ${r.corpo.length} bytes, nonce: ${comNonce}, trilha: ${depois - antes})`);
    conferir(comNonce || r.corpo === '', `404 cru: ${caminho} passou pelo proxy ou não desenhou página (nonce: ${comNonce})`);
    conferir(r.status !== 200, `404 cru: ${caminho} não abre a página da administração (${r.status})`);
  }

  // R0201-03: o papel decide antes do segundo fator e da senha pendente. Marcos (fator cadastrado) e Rita
  // (sem fator), com MFA exigido em aal1, e Pedro, com a senha pendente, recebem o 404 da raiz, com a trilha.
  const raiz = await pedidoDe(RAFAEL)(inexistentes[0], false);
  for (const [nome, sub] of [['Marcos (MFA exigido, aal1)', MARCOS], ['Rita (MFA exigido sem fator, aal1)', RITA], ['Pedro (senha pendente)', PEDRO]]) {
    const pedir = pedidoDe(sub);
    for (const caminho of ['/administracao/usuarios', '/administracao/usuarios/x.png']) {
      const antes = supabase.eventosDeAcesso().length;
      const r = await pedir(caminho, false);
      const depois = supabase.eventosDeAcesso().length;
      conferir(r.status === 404 && r.corpo === raiz.corpo && r.semReescrita === raiz.semReescrita, `404: ${nome} recebe em ${caminho} o 404 da raiz, sem redirecionar (${r.status} ${r.local ?? ''})`);
      conferir(depois - antes === 1, `404: a trilha de ${nome} gravada uma vez em ${caminho} (${depois - antes})`);
    }
  }
  // Quem administra continua sendo redirecionado pela página: Renata em aal1 ao segundo fator, Ana ao convite.
  for (const [nome, sub, destino] of [['Renata', RENATA, '/confirmar-segundo-fator'], ['Ana', ANA, '/aceitar-convite']]) {
    const antes = supabase.eventosDeAcesso().length;
    const r = await pedidoDe(sub)('/administracao/usuarios', false);
    conferir(r.status === 307 && (r.local ?? '').startsWith(destino), `404: ${nome}, administradora em aal1 ou com a senha pendente, vai a ${destino} (${r.status} ${r.local ?? ''})`);
    conferir(supabase.eventosDeAcesso().length === antes, `404: nenhuma trilha de acesso negado para ${nome}`);
  }
}

/** O corpo do token de acesso guardado no cookie do `@supabase/ssr` (pedaços `.0`, `.1` juntados). */
async function claimsDoCookie(contexto) {
  const cookies = (await contexto.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name));
  cookies.sort((x, y) => Number(x.name.split('.').pop()) - Number(y.name.split('.').pop()));
  const valor = cookies.map((c) => c.value).join('');
  if (!valor.startsWith('base64-')) return null;
  const sessao = JSON.parse(Buffer.from(valor.slice('base64-'.length), 'base64url').toString());
  return JSON.parse(Buffer.from(sessao.access_token.split('.')[1], 'base64url').toString());
}

/**
 * A sonda inversa da reautenticação (PEND-321; spec 0021, desvio 31): a
 * renovação do token não renova o `totp` do `amr`. Renata abre a ficha com o
 * token vencido e o `totp` de 20 minutos atrás; o Auth falso atende a
 * renovação (o contador é dele e não diz se quem renovou foi o proxy ou o
 * `getClaims` da página; PEND-329) e, como o real, guarda o horário do
 * método: o token novo continua com o `totp` antigo, e a ação privilegiada
 * pede o código.
 */
export async function sondaInversaDaReautenticacao(navegador, supabase, a) {
  const { APP, conferir, visivel } = a;
  supabase.reiniciar();
  const totpEm = agoraS() - 20 * 60;
  const variante = { largura: 1280, tema: 'light' };
  const antes = supabase.renovacoesFeitas();
  const { contexto, page } = await abrirComo(navegador, supabase, variante, APP, RENATA, 'aal2', 'totp', totpEm, 60);
  const vencido = await claimsDoCookie(contexto);
  conferir(vencido !== null && vencido.exp < agoraS(), 'sonda inversa: o cookie começa com o token vencido');
  await page.goto(`${APP}/administracao/usuarios/${JULIANA}`, { waitUntil: 'load' });
  conferir(supabase.renovacoesFeitas() > antes, `sonda inversa: o Auth falso atendeu a renovação do token (${supabase.renovacoesFeitas() - antes} renovação(ões))`);
  const renovado = await claimsDoCookie(contexto);
  const totp = (renovado?.amr ?? []).find((m) => m.method === 'totp');
  conferir(renovado !== null && renovado.exp > agoraS(), 'sonda inversa: o cookie ficou com o token renovado');
  conferir(totp?.timestamp === totpEm, `sonda inversa: a renovação não renova o totp do amr (${totp?.timestamp} contra ${totpEm})`);
  await page.getByRole('checkbox', { name: 'Auditor' }).waitFor({ timeout: 5000 }).catch(() => {});
  const marcado = await page.getByRole('checkbox', { name: 'Administrador' }).isChecked();
  await page.getByRole('checkbox', { name: 'Administrador' }).setChecked(!marcado);
  await page.getByRole('button', { name: 'Salvar alterações' }).click();
  await page.getByRole('button', { name: /Dar o papel|Retirar o papel/ }).click();
  conferir(await visivel(page.getByRole('heading', { name: 'Confirme que é você' })), 'sonda inversa: com a sessão renovada, a ação privilegiada pede o código');
  conferir(supabase.pessoaDaAdministracao(JULIANA).papeis.includes('administrador') === marcado, 'sonda inversa: o papel não mudou sem o código');
  await contexto.close();
}

/**
 * O `matcher` do proxy (R0201-04; ADR 0046): página dinâmica com extensão de
 * imagem passa pelo proxy (CSP com nonce e correlação, com e sem sessão), e
 * os arquivos estáticos (fontes e marca de `public/`, os ícones de `app/` e
 * todos os arquivos de `_next/static` que o HTML pede, com os endereços lidos
 * do HTML) saem sem passar por ele e carregam. Um nome que não existe nas
 * pastas de `public/`, também na forma de um que existe, passa pelo proxy:
 * o 404 sai com a CSP com nonce e a correlação (PEND-327, R0202-01).
 */
export async function sondaDoMatcher(supabase, a) {
  const { APP, conferir } = a;
  const cookie = supabase.cookiePara(RAFAEL, 'aal1', 'password');
  const comNonce = (r) => /script-src[^;]*'nonce-[^']+'/.test(r.headers.get('content-security-policy') ?? '') && r.headers.has('x-feedsm-correlacao');
  for (const [quem, cabecalhos] of [['com sessão', { cookie: `${cookie.name}=${cookie.value}` }], ['sem sessão', {}]]) {
    for (const caminho of ['/portais/x.png', '/portais/ti/x.svg']) {
      const r = await fetch(`${APP}${caminho}`, { headers: cabecalhos, redirect: 'manual' });
      await r.arrayBuffer();
      conferir(comNonce(r), `matcher: ${caminho} ${quem} sai com a CSP com nonce e a correlação (${r.status})`);
    }
    for (const caminho of ['/fontes/nao-existe.woff2', '/fontes/nao-existe.txt', '/marca/nao-existe.svg', '/fontes/ibmplexsans-regular-latin1.woff2']) {
      const r = await fetch(`${APP}${caminho}`, { headers: cabecalhos, redirect: 'manual' });
      await r.arrayBuffer();
      conferir(r.status === 404 && comNonce(r), `matcher: ${caminho} ${quem} dá 404 com a CSP com nonce e a correlação (${r.status})`);
    }
  }
  const html = await (await fetch(`${APP}/entrar`)).text();
  const hrefs = [...html.matchAll(/<link[^>]+rel="(?:icon|apple-touch-icon)"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])?.[1]).filter(Boolean);
  // Todos os arquivos de `_next/static/` que o HTML pede (scripts, CSS e fontes pré-carregadas).
  const chunks = [...new Set([...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map((m) => m[1]))];
  conferir(hrefs.length >= 2 && chunks.length > 0, `matcher: o HTML tem os ícones e os arquivos de _next/static (${hrefs.join(', ')}; ${chunks.length})`);
  const estaticos = [
    ...hrefs.map((h) => h.replace(/&amp;/g, '&')), ...chunks,
    '/fontes/IBMPlexSans-Regular-Latin1.woff2', '/marca/simbolo.svg', '/marca/logotipo-horizontal-negativo.svg',
  ].filter(Boolean);
  for (const caminho of estaticos) {
    const r = await fetch(`${APP}${caminho}`, { redirect: 'manual' });
    await r.arrayBuffer();
    conferir(r.status === 200 && !r.headers.has('x-feedsm-correlacao'), `matcher: ${caminho} carrega sem passar pelo proxy (${r.status})`);
  }
}
