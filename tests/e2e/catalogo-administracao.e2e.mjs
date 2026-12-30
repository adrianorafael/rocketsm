// e2e do catálogo, dos modelos de tarefas e dos portais (spec 0032, entrega
// A: TELA-209 a TELA-215), chamado por tests/e2e/portal.e2e.mjs com
// E2E_SO_ADM_CATALOGO=1: a lista com filtro, as categorias com "Subir", o
// item com os requisitos para publicar, o formulário com a pergunta
// apontada e a versão nova, as aprovações sem nível com confirmação, o
// modelo com tarefa nova e o portal sem login com confirmação, e o
// `inspecionar` em cada tela.
import { RENATA } from './administracao-falso.mjs';

export async function percorrerAdmCatalogo(navegador, supabase, variante, a, fluxos) {
  const { APP, conferir, visivel, inspecionar, escrever } = a;
  supabase.reiniciar();
  const v = variante.nome;
  escrever(`\n== Catálogo, modelos e portais, spec 0032, ${v} ==`);
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const antigo = Math.floor(Date.now() / 1000) - 20 * 60;
  await contexto.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', antigo), url: APP }]);
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));
  const ir = (caminho) => page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  const dialogo = page.locator('dialog[open]');

  await ir('/administracao/catalogo');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Catálogo' })), `${v}: TELA-209 com o título`);
  conferir(await visivel(page.getByRole('link', { name: 'Notebook' })), `${v}: item na lista`);
  conferir(await visivel(page.getByText('2 itens')), `${v}: total`);
  await inspecionar(page, '209-itens', variante);
  await ir('/administracao/catalogo?aba=categorias');
  conferir(await visivel(page.getByRole('heading', { name: 'Portal de TI' })), `${v}: categorias por portal`);
  await inspecionar(page, '209-categorias', variante);
  await ir('/administracao/catalogo/itens/1');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Notebook' })), `${v}: TELA-210`);
  await inspecionar(page, '210-item', variante);
  await ir('/administracao/catalogo/itens/1/formulario');
  conferir(await visivel(page.getByText('Versão publicada: 1.')), `${v}: TELA-211 com a versão`);
  await inspecionar(page, '211-formulario', variante);
  await ir('/administracao/catalogo/itens/1/aprovacoes');
  conferir(await visivel(page.getByRole('heading', { name: 'Nível 1' })), `${v}: TELA-212 com o nível`);
  await inspecionar(page, '212-aprovacoes', variante);
  await ir('/administracao/modelos-de-tarefas/1');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Entrega de notebook' })), `${v}: TELA-213`);
  await inspecionar(page, '213-modelo', variante);
  await ir('/administracao/portais');
  conferir(await visivel(page.getByRole('link', { name: 'Portal de RH' })), `${v}: TELA-214`);
  await inspecionar(page, '214-portais', variante);
  await ir('/administracao/portais/ti');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Portal de TI' })), `${v}: TELA-215`);
  await inspecionar(page, '215-portal', variante);
  // Spec 0032, seção 17: TELA-216 e TELA-217.
  await ir('/administracao/portais/rh/identidade-visual');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Identidade visual do portal Portal de RH' })), `${v}: TELA-216`);
  await inspecionar(page, '216-identidade', variante);
  await ir('/administracao/marca');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Marca da instalação' })), `${v}: TELA-217`);
  await inspecionar(page, '217-marca', variante);

  if (fluxos) {
    // Identidade do portal: contraste baixo prende o salvar; a cor aceita grava.
    await ir('/administracao/portais/rh/identidade-visual');
    await page.getByLabel('Cor primária', { exact: true }).fill('#777777');
    conferir(await visivel(page.getByText('O texto branco sobre essa cor fica abaixo de 4,5:1.', { exact: false })), `${v}: contraste baixo avisado`);
    conferir(await page.getByRole('button', { name: 'Salvar alterações' }).getAttribute('aria-disabled') === 'true', `${v}: salvar preso no contraste baixo`);
    await page.getByLabel('Cor primária', { exact: true }).press('Enter');
    conferir(supabase.catalogo().identidade[2].cor_primaria === null, `${v}: contraste baixo não chega ao banco`);
    await page.getByLabel('Cor primária', { exact: true }).fill('#14603A');
    conferir(await visivel(page.getByText('Texto branco sobre a cor: 7,59:1', { exact: false })), `${v}: razão mostrada`);
    await page.getByLabel('Texto de boas-vindas').fill('Olá, como o RH pode ajudar?');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    conferir(await visivel(page.getByText('Identidade visual salva.').first()), `${v}: identidade salva`);
    const id2 = supabase.catalogo().identidade[2];
    conferir(id2.cor_primaria === '#14603A' && id2.texto_boas_vindas === 'Olá, como o RH pode ajudar?', `${v}: identidade no falso`);
    // Marca: grava a cor da instalação.
    await ir('/administracao/marca');
    await page.getByLabel('Cor primária', { exact: true }).fill('#1E2B47');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    conferir(await visivel(page.getByText('Marca salva.').first()), `${v}: marca salva`);
    conferir(supabase.catalogo().marca.cor_primaria === '#1E2B47', `${v}: marca no falso`);
    conferir(await visivel(page.getByRole('link', { name: 'Abrir a identificação da instalação' })), `${v}: link para a identificação`);

    // Filtro pela URL.
    await ir('/administracao/catalogo?situacao=rascunho');
    conferir(await visivel(page.getByRole('link', { name: 'Acesso à VPN' })), `${v}: filtro por situação`);
    conferir(await page.getByRole('link', { name: 'Notebook' }).count() === 0, `${v}: o publicado sai do filtro`);

    // Categorias: subir e criar.
    await ir('/administracao/catalogo?aba=categorias');
    await page.getByRole('button', { name: 'Subir Acessos' }).click();
    conferir(await visivel(page.getByText('"Acessos" mudou de posição.')), `${v}: categoria subiu`);
    conferir(supabase.catalogo().categorias.find((c) => c.nome === 'Acessos').ordem === 1, `${v}: a ordem trocou no falso`);
    await page.getByRole('button', { name: 'Nova categoria' }).first().click();
    await dialogo.getByLabel('Nome').fill('Software');
    await dialogo.getByLabel('Ícone').selectOption('package');
    await inspecionar(page, '209-nova-categoria', variante);
    await dialogo.getByRole('button', { name: 'Salvar' }).click();
    conferir(await visivel(page.getByText('Categoria criada.')), `${v}: categoria criada`);

    // Item sem grupo padrão nem formulário: os requisitos para publicar.
    await ir('/administracao/catalogo/itens/2');
    await page.getByRole('button', { name: 'Publicar' }).click();
    conferir(await visivel(page.getByText('Para publicar, falta: um grupo padrão ativo de atendimento; um formulário publicado', { exact: false }).first()), `${v}: requisitos listados`);
    await page.getByLabel('Grupo padrão de atendimento').selectOption({ label: 'Service Desk' });
    await page.getByRole('button', { name: 'Salvar item' }).click();
    conferir(await visivel(page.getByText('Item salvo.')), `${v}: item salvo`);

    // Formulário: pergunta com nome inválido é apontada; depois publica a versão.
    await page.getByRole('link', { name: 'Formulário' }).click();
    await page.getByRole('button', { name: 'Adicionar pergunta' }).click();
    await page.getByLabel('Pergunta', { exact: true }).fill('Justificativa');
    conferir(await page.getByLabel('Nome técnico').inputValue() === 'justificativa', `${v}: nome técnico sugerido`);
    await page.getByLabel('Nome técnico').fill('9x');
    await page.getByRole('button', { name: 'Publicar formulário' }).click();
    conferir(await visivel(page.getByText('O nome técnico de "Justificativa"', { exact: false })), `${v}: pergunta com problema apontada`);
    await page.getByLabel('Nome técnico').fill('justificativa');
    await page.getByRole('button', { name: 'Publicar formulário' }).click();
    conferir(await visivel(page.getByText('Versão 1 publicada.', { exact: false }).first()), `${v}: versão publicada`);
    conferir(supabase.catalogo().itens.find((i) => i.id === 2).definicao[0]?.nome_tecnico === 'justificativa', `${v}: definição gravada`);
    await page.getByRole('link', { name: 'Dados e acesso' }).click();
    await page.getByRole('button', { name: 'Publicar' }).click();
    conferir(await visivel(page.getByText('Item publicado no catálogo.')), `${v}: item publicado`);

    // Sem login: confirmação.
    await page.getByLabel('Visível sem login').check();
    await page.getByRole('button', { name: 'Salvar item' }).click();
    conferir(await visivel(dialogo.getByRole('heading', { name: 'Mostrar o item sem login?' })), `${v}: confirmação do público`);
    await inspecionar(page, '210-confirma-publico', variante);
    await dialogo.getByRole('button', { name: 'Mostrar sem login' }).click();
    conferir(await visivel(page.getByText('Item salvo.')), `${v}: item público salvo`);
    conferir(supabase.catalogo().trilha.includes('item_tornado_publico'), `${v}: trilha do público`);

    // Aprovações: tirar o único nível pede confirmação.
    await ir('/administracao/catalogo/itens/1/aprovacoes');
    await page.getByRole('button', { name: 'Remover nível' }).click();
    await page.getByRole('button', { name: 'Salvar aprovações' }).click();
    conferir(await visivel(dialogo.getByRole('heading', { name: 'Deixar o item sem aprovação?' })), `${v}: confirmação sem aprovação`);
    await dialogo.getByRole('button', { name: 'Salvar sem aprovação' }).click();
    conferir(await visivel(page.getByText('Item salvo sem aprovação.')), `${v}: sem aprovação salvo`);

    // Modelo: tarefa nova na mesma etapa.
    await ir('/administracao/modelos-de-tarefas/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Acesso a sistema');
    await page.getByLabel('Título').fill('Criar o acesso');
    await page.getByLabel('Grupo').selectOption({ label: 'Infraestrutura' });
    await page.getByRole('button', { name: 'Criar modelo' }).click();
    await page.waitForURL(/\/administracao\/modelos-de-tarefas\/\d+$/);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Acesso a sistema' })), `${v}: modelo criado`);

    // Portal: abrir sem login pede confirmação; o slug repetido é recusado.
    await ir('/administracao/portais/novo');
    await page.getByLabel('Nome', { exact: true }).fill('Portal de TI');
    conferir(await page.getByLabel('Endereço').inputValue() === 'portal-de-ti', `${v}: slug sugerido`);
    await page.getByLabel('Endereço').fill('ti');
    await page.getByRole('button', { name: 'Criar portal' }).click();
    conferir(await visivel(page.getByText('Esse endereço já é de outro portal.').first()), `${v}: slug repetido recusado`);
    await page.getByLabel('Endereço').fill('ti-publico');
    await page.getByLabel('Navegação sem login').check();
    await page.getByRole('button', { name: 'Criar portal' }).click();
    conferir(await visivel(dialogo.getByRole('heading', { name: 'Abrir o portal sem login?' })), `${v}: confirmação do portal público`);
    await inspecionar(page, '215-confirma-publico', variante);
    await dialogo.getByRole('button', { name: 'Abrir sem login' }).click();
    await page.waitForURL(`${APP}/administracao/portais/ti-publico`);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Portal de TI' })), `${v}: portal criado`);

    // Inexistente é 404.
    const r = await page.goto(`${APP}/administracao/catalogo/itens/999`);
    conferir(r?.status() === 404, `${v}: item inexistente é 404`);
    const s = await page.goto(`${APP}/administracao/portais/nao-existe`);
    conferir(s?.status() === 404, `${v}: portal inexistente é 404`);
  }

  conferir(erros.length === 0, `${v}: sem erro de página${erros.length ? `: ${erros.join(' | ')}` : ''}`);
  await contexto.close();
}
