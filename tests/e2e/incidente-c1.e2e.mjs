// Aprovações e erro conhecido no incidente (spec 0024, leva C1: CT-IC07).
// Chamado por atendimento.e2e.mjs depois da B2. Em toda variante, a aba
// Aprovações e a faixa com axe; os fluxos, só na primeira: "Usar o contorno
// na resposta" põe o texto no editor sem enviar, e "Vincular" chama a base.
import { RAFAELA } from './atendimento-falso.mjs';

const agoraS = () => Math.floor(Date.now() / 1000);

export async function percorrerC1(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar } = a;
  const v = variante.nome;
  const atd = supabase.atendimento;
  supabase.reiniciar();
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addCookies([{ ...supabase.cookiePara(RAFAELA, 'aal1', 'password', agoraS()), url: APP }]);
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(`${page.url()} ${String(e).slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') erros.push(`${page.url()} console: ${m.text().slice(0, 200)}`); });
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });

  // A aba aparece só com aprovações; a lista sem o comentário da decisão.
  await ir('/incidentes/INC0004527');
  conferir(await page.getByRole('link', { name: /^Aprovações/ }).count() === 0, `${v}: sem aprovações, sem a aba`);
  conferir(await page.getByText('Erro conhecido do serviço:').count() === 0, `${v}: sem erro conhecido, sem a faixa`);
  await ir('/incidentes/INC0004527?aba=aprovacoes');
  conferir(await visivel(page.getByText('Nenhuma aprovação neste registro.')), `${v}: o endereço direto sem aprovação diz que não há`);

  await ir('/incidentes/INC0004512?aba=aprovacoes');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Aprovações' })), `${v}: a aba Aprovações abre`);
  const linhas = page.locator('table.tabela-adm tbody tr');
  conferir(await linhas.count() === 2, `${v}: duas aprovações (${await linhas.count()})`);
  conferir(await visivel(page.getByText('Bruno Alves (em nome de Renata Lima)')), `${v}: a delegação aparece`);
  conferir(await visivel(page.getByText('Erro conhecido do serviço:')), `${v}: a faixa de erro conhecido aparece no incidente aberto`);
  await inspecionar(page, 'atd-c1-aprovacoes', variante);

  if (fluxos) {
    try {
      // "Usar o contorno" leva à resposta com o texto, e nada vai ao banco.
      const antes = atd.chamadas().filter((c) => c === 'adicionar_nota_formatada').length;
      await page.getByRole('button', { name: 'Usar o contorno na resposta' }).click();
      await page.waitForURL(/aba=atividade/);
      const campo = page.getByRole('textbox').first();
      await campo.waitFor();
      conferir((await campo.inputValue()).includes('Limpar o cache.'), `${v}: o contorno vai para o editor`);
      conferir(atd.chamadas().filter((c) => c === 'adicionar_nota_formatada').length === antes, `${v}: nada é enviado sem a pessoa enviar`);
      // "Vincular" passa pela vincular_artigo da base.
      await page.getByRole('button', { name: 'Vincular KB0000002 ao incidente' }).click();
      await page.getByText('Artigo vinculado ao incidente.').first().waitFor({ timeout: 10000 });
      conferir(supabase.base().chamadas.includes('vincular_artigo'), `${v}: vincular chama a base`);
    } catch (e) {
      conferir(false, `${v}: fluxo da faixa: ${String(e?.message ?? e).split('\n')[0]}`);
    }
    try {
      // C2: incluir e retirar uma pessoa em cópia pelo diálogo do resumo; o estado volta ao fim.
      await ir('/incidentes/INC0004512');
      await page.getByRole('button', { name: 'Pessoas em cópia' }).click();
      const dialogo = page.getByRole('dialog', { name: 'Pessoas em cópia em INC0004512' });
      await dialogo.waitFor();
      conferir(await visivel(dialogo.getByRole('button', { name: 'Retirar Otávio Lima da cópia' })), `${v}: quem está em cópia aparece com Retirar`);
      // Sem escolher da lista, nada vai ao banco.
      await dialogo.getByRole('combobox', { name: 'Incluir pessoa' }).fill('Joa');
      await dialogo.getByRole('button', { name: 'Incluir em cópia' }).click();
      conferir(!atd.chamadas().includes('incluir_em_copia'), `${v}: texto sem escolha não inclui`);
      await dialogo.getByRole('option', { name: 'Joana Prado' }).click();
      await dialogo.getByRole('button', { name: 'Incluir em cópia' }).click();
      await page.getByText('Pessoa incluída em cópia.').first().waitFor({ timeout: 10000 });
      await dialogo.getByRole('button', { name: 'Retirar Joana Prado da cópia' }).waitFor({ timeout: 10000 });
      await dialogo.getByRole('button', { name: 'Retirar Joana Prado da cópia' }).click();
      await page.getByText('Pessoa retirada da cópia.').first().waitFor({ timeout: 10000 });
      conferir(atd.chamadas().includes('retirar_de_copia'), `${v}: retirar chama o banco`);
      await dialogo.getByRole('button', { name: 'Voltar' }).click();
    } catch (e) {
      conferir(false, `${v}: fluxo da cópia: ${String(e?.message ?? e).split('\n')[0]}`);
    }
    try {
      // C2b: responder aos filhos com o pai aberto; resolvê-los com o pai resolvido.
      await ir('/incidentes/INC0004512');
      conferir(await visivel(page.getByText('Este incidente tem 3 incidentes filhos abertos, 1 restrito.')), `${v}: a faixa dos filhos`);
      await page.getByRole('button', { name: 'Responder aos filhos' }).click();
      const responder = page.getByRole('dialog', { name: 'Responder aos filhos de INC0004512' });
      await responder.getByRole('textbox', { name: 'Resposta aos filhos' }).fill('Estamos tratando a causa comum.');
      await responder.getByRole('button', { name: 'Enviar aos filhos' }).click();
      await page.getByText('Resposta enviada a 2 filhos. 1 restrito ficou de fora.').first().waitFor({ timeout: 10000 });
      const pai = atd.registro('INC0004512');
      pai.estado = 'resolvido';
      await ir('/incidentes/INC0004512');
      await page.getByRole('button', { name: 'Resolver os filhos' }).click();
      const resolver = page.getByRole('dialog', { name: 'Resolver os filhos de INC0004512' });
      await resolver.getByRole('button', { name: 'Resolver os filhos' }).click();
      await page.getByText('2 filhos resolvidos.', { exact: false }).first().waitFor({ timeout: 10000 });
      conferir(atd.chamadas().includes('resolver_com_filhos'), `${v}: resolver os filhos chama o banco`);
    } catch (e) {
      conferir(false, `${v}: fluxo dos filhos: ${String(e?.message ?? e).split('\n')[0]}`);
    }
  }
  conferir(erros.length === 0, `${v}: C1 sem erro da página (${erros.slice(0, 3).join(' | ')})`);
  await contexto.close();
}
