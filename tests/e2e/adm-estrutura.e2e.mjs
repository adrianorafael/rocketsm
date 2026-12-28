// e2e da estrutura, dos grupos, dos papéis, das categorias e dos serviços
// (spec 0031: TELA-200, 206 a 208 e 241 a 243), chamado por
// tests/e2e/portal.e2e.mjs com E2E_SO_ADM_ESTRUTURA=1: a entrada com os
// atalhos, o grupo com a confirmação do restrito, os membros, os acessos que
// mandam só o tipo alterado, a explicação de acesso (e a recusa do
// sensível), departamento, categoria com o aviso do "ao menos" e serviço
// com nome repetido, e o `inspecionar` em cada tela.
import { JULIANA, RENATA } from './administracao-falso.mjs';

export async function percorrerAdmEstrutura(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== Estrutura, grupos, papéis, categorias e serviços, spec 0031, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const antigo = Math.floor(Date.now() / 1000) - 20 * 60;
  await contexto.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', antigo), url: APP }]);
  const page = await contexto.newPage();
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');

  await ir('/administracao');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Administração' })), `${v}: TELA-200 com o título`);
  conferir(await visivel(page.locator('main').getByRole('link', { name: 'Grupos', exact: true })), `${v}: atalho para os grupos`);
  conferir(await visivel(page.getByRole('link', { name: 'Convidar usuário' })), `${v}: atalho do convite`);
  await inspecionar(page, '200-inicio', variante);
  await ir('/administracao/grupos');
  conferir(await visivel(page.getByRole('link', { name: 'Servidores' })), `${v}: TELA-206 com o grupo`);
  conferir(await visivel(page.getByText('subgrupo de Rede')), `${v}: subgrupo indicado`);
  await inspecionar(page, '206-grupos', variante);
  await ir('/administracao/grupos/1');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Rede' })), `${v}: TELA-207`);
  conferir(await visivel(page.getByRole('heading', { name: 'Acesso por tipo de registro' })), `${v}: acessos do grupo de atendimento`);
  await inspecionar(page, '207-grupo', variante);
  await ir('/administracao/papeis');
  conferir(await visivel(page.getByRole('heading', { name: 'Pessoas por papel' })), `${v}: TELA-208`);
  await inspecionar(page, '208-papeis', variante);
  await ir('/administracao/estrutura-organizacional');
  conferir(await visivel(page.getByRole('cell', { name: 'Tecnologia' }).or(page.getByRole('rowheader', { name: 'Tecnologia' }))), `${v}: TELA-241`);
  conferir(await visivel(page.getByText('Sem gestor').first()), `${v}: selo sem gestor`);
  await inspecionar(page, '241-estrutura', variante);
  await ir('/administracao/categorias');
  conferir(await visivel(page.getByText('12 registros')), `${v}: TELA-242 com o uso`);
  await inspecionar(page, '242-categorias', variante);
  await ir('/administracao/servicos');
  conferir(await visivel(page.getByRole('rowheader', { name: 'E-mail' })), `${v}: TELA-243`);
  await inspecionar(page, '243-servicos', variante);

  if (fluxos) {
    // Grupo: ligar o restrito pede confirmação; o canal lido volta sem mudança.
    await ir('/administracao/grupos/1');
    await page.getByLabel('Restrito (atende registros sensíveis)').check();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    conferir(await visivel(dialogo.getByText('passará a atender registros sensíveis', { exact: false })), `${v}: confirmação do restrito`);
    await inspecionar(page, '207-confirma-restrito', variante);
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    conferir(supabase.estrutura().grupos.find((g) => g.id === 1).restrito === false, `${v}: cancelar não grava`);
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await dialogo.getByRole('button', { name: 'Confirmar' }).click();
    conferir(await visivel(page.getByText('Grupo salvo.')), `${v}: grupo salvo`);
    const rede = supabase.estrutura().grupos.find((g) => g.id === 1);
    conferir(rede.restrito === true && rede.canal_chat === 'teams' && rede.calendario_id === 1, `${v}: canal e calendário preservados`);

    // Acessos: só o tipo alterado vai.
    await page.getByRole('group', { name: 'Mudanças', exact: true }).getByLabel('Ler todos do tipo').check();
    await page.getByRole('button', { name: 'Salvar acessos' }).click();
    conferir(await visivel(page.getByText('Acesso por tipo salvo.')), `${v}: acessos salvos`);
    conferir(JSON.stringify(supabase.estrutura().ultimosAcessos) === JSON.stringify({ mudanca: 'ler_todos' }), `${v}: só o tipo alterado foi enviado`);

    // Membros: incluir pela busca e tornar coordenador.
    const pessoa = page.getByRole('combobox', { name: 'Pessoa a incluir' });
    await pessoa.fill('Pessoa 01');
    await page.getByRole('option', { name: /Pessoa 01/ }).click();
    await page.getByRole('button', { name: 'Incluir no grupo' }).click();
    conferir(await visivel(page.getByText('Pessoa incluída no grupo.')), `${v}: membro incluído`);
    await page.getByRole('button', { name: 'Tornar coordenador de Juliana Prado' }).click();
    conferir(await visivel(page.getByText('Juliana Prado passou a coordenar o grupo.')), `${v}: coordenador marcado`);
    conferir(supabase.pessoaDaAdministracao(JULIANA).grupos.some((g) => g.id === 1 && g.coordenador), `${v}: marca no falso`);

    // Grupo novo vai para a ficha.
    await ir('/administracao/grupos/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Banco de dados');
    await page.getByRole('button', { name: 'Criar grupo' }).click();
    await page.waitForURL(/\/administracao\/grupos\/\d+$/);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Banco de dados' })), `${v}: grupo criado`);

    // Explicar acesso: resposta e a recusa do sensível.
    await ir('/administracao/papeis');
    const quem = page.getByRole('combobox', { name: 'Pessoa' });
    await quem.fill('Juliana');
    await page.getByRole('option', { name: /Juliana Prado/ }).click();
    await page.getByLabel('Número do registro').fill('inc0000123');
    await page.getByRole('button', { name: 'Explicar' }).click();
    conferir(await visivel(page.getByText('A pessoa vê e atende este registro.')), `${v}: explicação mostrada`);
    await page.getByLabel('Número do registro').fill('INC0000777');
    await page.getByRole('button', { name: 'Explicar' }).click();
    conferir(await visivel(page.getByText('Este registro é sensível e a explicação não está disponível para você.').first()), `${v}: sensível recusado com a mensagem`);

    // Departamento novo e nome repetido no campo.
    await ir('/administracao/estrutura-organizacional');
    await page.getByRole('button', { name: 'Novo departamento' }).click();
    await dialogo.getByLabel('Nome').fill('Financeiro');
    await dialogo.getByRole('button', { name: 'Salvar' }).click();
    conferir(await visivel(dialogo.locator('.erro-campo')), `${v}: nome repetido no campo`);
    await dialogo.getByLabel('Nome').fill('Jurídico');
    await dialogo.getByRole('button', { name: 'Salvar' }).click();
    conferir(await visivel(page.getByText('Departamento criado.')), `${v}: departamento criado`);

    // Categoria: desativar em uso avisa com o "ao menos" (Wi-Fi: Rede tem filha ativa e o domínio recusa).
    await ir('/administracao/categorias');
    await page.getByRole('button', { name: 'Editar Wi-Fi' }).click();
    await dialogo.getByLabel('Ativa').uncheck();
    await dialogo.getByRole('button', { name: 'Salvar' }).click();
    conferir(await visivel(dialogo.getByText('Ao menos 4 registros usam esta categoria. Eles não mudam.')), `${v}: aviso de desativar em uso`);
    await inspecionar(page, '242-aviso', variante);
    await dialogo.getByRole('button', { name: 'Confirmar e salvar' }).click();
    conferir(await visivel(page.getByText('Categoria salva.')), `${v}: categoria salva`);
    conferir(supabase.estrutura().categorias.find((c) => c.id === 2).ativo === false, `${v}: desativada no falso`);
    // A contagem que falha não derruba a tela.
    supabase.estrutura().falharContagem = true;
    await ir('/administracao/categorias');
    conferir(await visivel(page.getByText('Em uso').first()), `${v}: sem a contagem, "Em uso"`);
    supabase.estrutura().falharContagem = false;

    // Serviço novo.
    await ir('/administracao/servicos');
    await page.getByRole('button', { name: 'Novo serviço' }).click();
    await dialogo.getByLabel('Nome').fill('ERP');
    await dialogo.getByLabel('Sistemas afetados (um por linha, opcional)').fill('SAP\nPortal de compras');
    await dialogo.getByRole('button', { name: 'Salvar' }).click();
    conferir(await visivel(page.getByText('Serviço criado.')), `${v}: serviço criado`);
    conferir(JSON.stringify(supabase.estrutura().servicos.find((s) => s.nome === 'ERP')?.sistemas) === JSON.stringify(['SAP', 'Portal de compras']), `${v}: sistemas gravados`);

    // Grupo inexistente é 404.
    const r = await page.goto(`${APP}/administracao/grupos/999`);
    conferir(r?.status() === 404, `${v}: grupo inexistente é 404`);
  }
  await contexto.close();
}
