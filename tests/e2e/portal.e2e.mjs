// e2e das telas do portal do solicitante (spec 0015, CT-T08).
//
// Sobe o Supabase falso (tests/e2e/supabase-falso.mjs), faz `next build` com
// NEXT_PUBLIC_SUPABASE_URL apontando para ele, sobe `next start` e percorre a
// J-01 no Chromium do Playwright em 1280 e 360 px, claro e escuro:
//   início, categoria, item com erro de formulário, carrinho com linha
//   indisponível, erro de envio com a linha marcada, confirmação, minhas
//   solicitações, e os estados vazio, erro, carregando e não encontrado.
// Em cada tela: axe-core sem violação, alvo interativo de 44 px, nenhuma
// rolagem horizontal, CSP que bloqueia com nonce e nenhuma violação de CSP.
//
// Uso (o Playwright não é dependência do projeto; aponte NODE_PATH para ele):
//   NODE_PATH=<pasta com playwright> node tests/e2e/portal.e2e.mjs
//   E2E_SEM_BUILD=1 reaproveita o build anterior (só se foi feito por este script).
//   E2E_CAPTURAS=<pasta> grava as capturas de tela (padrão: .e2e-capturas/, ignorada pelo git).
// O build deste script sobrescreve .next/: rode `npm run build` de novo antes de publicar.
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { subirSupabaseFalso } from './supabase-falso.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const PORTA_SUPABASE = 54399;
const PORTA_APP = 3999;
const APP = `http://127.0.0.1:${PORTA_APP}`;
const CAPTURAS = process.env.E2E_CAPTURAS ?? '.e2e-capturas';

// Mesmos valores fictícios da CI (.github/workflows/ci.yml), com o Supabase falso.
const AMBIENTE = {
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORTA_SUPABASE}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_SUA-CHAVE-PUBLICA',
  SUPABASE_SECRET_KEY: 'sb_secret_SUA-CHAVE-SECRETA',
  POSTGRES_URL: 'postgresql://SEU-USUARIO:SUA-SENHA@SEU-HOST:6543/postgres',
  FEEDSM_INTEGRACAO_POSTGRES_URL: 'postgresql://feedsm_integracao:SUA-SENHA@SEU-HOST:6543/postgres',
  NEXT_PUBLIC_SITE_URL: APP,
  FEEDSM_INSTALACAO_SLUG: 'seu-slug',
  FEEDSM_PERMITE_DEMO: 'false',
  FEEDSM_PLANO_VERCEL: 'pro',
  FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  FEEDSM_CHAVE_DADOS: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
  NO_PROXY: '127.0.0.1,localhost',
  no_proxy: '127.0.0.1,localhost',
};

const escrever = (linha) => process.stdout.write(`${linha}\n`);
const falhas = [];
let verificacoes = 0;
function conferir(condicao, descricao) {
  verificacoes += 1;
  if (!condicao) {
    falhas.push(descricao);
    escrever(`  FALHOU: ${descricao}`);
  }
}

/** Espera o elemento aparecer (a página pode ainda estar trocando o esqueleto pelo conteúdo). */
function visivel(localizador) {
  return localizador.first().waitFor({ state: 'visible', timeout: 5000 }).then(() => true, () => false);
}

/**
 * Foco no `h1` depois de uma troca de rota pelo cliente (RF-T04, PEND-160):
 * espera o título do conteúdo novo e confere, por até 3 s, que o foco está nele.
 */
async function focoNoTitulo(page, nome) {
  const h1 = page.getByRole('heading', { level: 1, name: nome, exact: true });
  await h1.waitFor({ timeout: 10000 });
  try {
    await page.waitForFunction((n) => document.activeElement?.tagName === 'H1' && document.activeElement.textContent?.trim() === n, nome, { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

/** Abre um item da navegação principal: a 360 px, pela gaveta do menu. */
async function peloMenu(page, variante, rotulo) {
  if (variante.largura < 768) {
    await page.locator('summary', { hasText: 'Menu' }).click();
    await page.getByRole('navigation', { name: 'Principal no celular' }).getByRole('link', { name: rotulo }).click();
  } else {
    await page.getByRole('navigation', { name: 'Principal', exact: true }).getByRole('link', { name: rotulo }).click();
  }
}

function rodar(comando, argumentos, opcoes = {}) {
  return new Promise((resolver, rejeitar) => {
    const p = spawn(comando, argumentos, { stdio: 'inherit', env: { ...process.env, ...AMBIENTE }, ...opcoes });
    p.on('exit', (codigo) => (codigo === 0 ? resolver() : rejeitar(new Error(`${comando} ${argumentos.join(' ')} saiu com ${codigo}`))));
  });
}

async function esperarApp() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const r = await fetch(`${APP}/icon.svg`);
      if (r.status < 500) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('next start não respondeu em 60 s');
}

/** Confere a tela aberta: axe, alvos de 44 px, rolagem, CSP; grava a captura. */
async function inspecionar(page, nome, variante) {
  await page.waitForLoadState('networkidle');
  const rotulo = `${nome} (${variante.nome})`;

  await page.evaluate(AXE);
  const axe = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
  conferir(axe.length === 0, `${rotulo}: axe sem violação (${axe.join(' | ')})`);

  const pequenos = await page.evaluate(() => {
    const seletor = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll(seletor)]
      .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
      .map((el) => {
        // Rádio e caixa de seleção valem pelo rótulo que os envolve.
        const alvo = el.matches('input[type="radio"], input[type="checkbox"]') ? (el.closest('label') ?? el) : el;
        const r = alvo.getBoundingClientRect();
        return { r, texto: `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.getAttribute('name') || '').trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}` };
      })
      .filter(({ r }) => r.width > 0 && (r.width < 44 || r.height < 44))
      .map(({ texto }) => texto);
  });
  conferir(pequenos.length === 0, `${rotulo}: alvos de 44 px (${pequenos.join(' | ')})`);

  const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  conferir(rolagem <= 0, `${rotulo}: sem rolagem horizontal (${rolagem} px a mais)`);

  const violacoes = await page.evaluate(() => window.__violacoesCsp ?? []);
  conferir(violacoes.length === 0, `${rotulo}: nenhuma violação de CSP (${violacoes.join(' | ')})`);

  await page.screenshot({ path: join(CAPTURAS, `${nome}-${variante.nome}.png`), fullPage: true });
}

async function abrir(page, caminho) {
  const r = await page.goto(`${APP}${caminho}`, { waitUntil: 'load' });
  return r;
}

async function percorrer(navegador, supabase, variante) {
  supabase.reiniciar();
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  const cookie = supabase.cookieDeSessao();
  await contexto.addCookies([{ ...cookie, url: APP }]);
  // Registra violações de CSP antes de qualquer script da página.
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('pageerror', (e) => erros.push(String(e)));

  escrever(`\n== ${variante.nome} ==`);

  // Carrinho vazio, antes de tudo (TELA-015 vazio).
  const resposta = await abrir(page, '/portais/ti/carrinho');
  const csp = resposta.headers()['content-security-policy'] ?? '';
  conferir(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/.test(csp), `${variante.nome}: CSP que bloqueia com nonce na resposta`);
  conferir(!resposta.headers()['content-security-policy-report-only'], `${variante.nome}: sem CSP Report-Only fora do next dev`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Carrinho' })), `${variante.nome}: carrinho vazio mantém o título`);
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Seu carrinho está vazio' })), `${variante.nome}: carrinho vazio`);
  conferir(await visivel(page.getByText('Escolha um serviço no catálogo. Você pode juntar vários serviços e várias pessoas em um único pedido.')), `${variante.nome}: texto do carrinho vazio (39:5696)`);
  conferir(await visivel(page.getByRole('link', { name: 'Ver o catálogo' })), `${variante.nome}: carrinho vazio leva ao catálogo`);
  await inspecionar(page, '015-carrinho-vazio', variante);

  // TELA-010 início.
  await abrir(page, '/portais/ti');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Carla. Como podemos ajudar?' })), `${variante.nome}: boas-vindas com o primeiro nome`);
  conferir(await visivel(page.getByText('Peça um serviço do catálogo.')), `${variante.nome}: subtítulo do início sem o que a moldura não tem`);
  conferir(await visivel(page.getByRole('link', { name: /Acessos e permissões/ })), `${variante.nome}: categoria no início`);
  conferir(!(await page.getByText('Sem itens').count()), `${variante.nome}: categoria sem item visível fica de fora`);
  conferir(await visivel(page.getByRole('contentinfo').getByRole('link', { name: 'Política de privacidade' })), `${variante.nome}: rodapé com a política de privacidade`);
  await inspecionar(page, '010-inicio', variante);

  // TELA-013 categoria.
  await page.getByRole('link', { name: /Acessos e permissões/ }).click();
  conferir(await focoNoTitulo(page, 'Acessos e permissões'), `${variante.nome}: foco no h1 do início para a categoria`);
  await inspecionar(page, '013-categoria', variante);

  // TELA-014 item, envio vazio: erro por campo e faixa.
  await page.getByRole('link', { name: /Acesso ao sistema financeiro/ }).click();
  conferir(await focoNoTitulo(page, 'Acesso ao sistema financeiro'), `${variante.nome}: foco no h1 da categoria para o item`);
  conferir(await page.getByText('Pedir para outra pessoa').count() === 0, `${variante.nome}: item sem promessa de versão futura`);
  conferir(await page.getByRole('navigation', { name: 'Você está em' }).getByRole('link', { name: 'Acessos e permissões' }).getAttribute('href') === '/portais/ti/catalogo/1', `${variante.nome}: migalha do item com a categoria`);
  await inspecionar(page, '014-item', variante);
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
  const faixa = page.getByText('Faltam 3 informações para enviar o pedido: perfil de acesso, centro de custo e justificativa. Os campos estão marcados abaixo.');
  await faixa.waitFor();
  conferir(await page.locator('#campo-perfil').evaluate((el) => el === document.activeElement), `${variante.nome}: foco no primeiro campo com erro`);
  await inspecionar(page, '014-item-erro', variante);
  // A faixa fica acima do formulário e fecha pelo X; o foco volta ao primeiro campo marcado (39:4661).
  await page.getByRole('button', { name: 'Fechar o aviso' }).click();
  conferir(await faixa.count() === 0, `${variante.nome}: faixa de erro do formulário fecha`);
  conferir(await page.locator('#campo-perfil').evaluate((el) => el === document.activeElement), `${variante.nome}: foco no primeiro campo marcado depois de fechar a faixa`);

  // Condição: "É urgente" mostra o motivo.
  await page.getByLabel('Sim').check();
  await page.getByLabel('Motivo da urgência').waitFor();
  await page.getByLabel('Não').check();

  await page.locator('#campo-perfil').selectOption('consulta');
  await page.locator('#campo-centro_de_custo').fill('3120');
  await page.locator('#campo-justificativa').fill('Fechamento contábil do mês.');
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
  await page.waitForURL(`${APP}/portais/ti/carrinho`);
  conferir(await focoNoTitulo(page, 'Carrinho'), `${variante.nome}: foco no h1 do item para o carrinho`);
  conferir(await visivel(page.getByText('Perfil de acesso: Consulta. Centro de custo: 3120. É urgente: Não.')), `${variante.nome}: resumo das respostas na linha`);
  await inspecionar(page, '015-carrinho', variante);

  // Linha indisponível (item 12 despublicado no falso).
  await abrir(page, '/portais/ti/itens/12');
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
  await page.waitForURL(`${APP}/portais/ti/carrinho`);
  await page.getByText('Indisponível', { exact: true }).waitFor();
  conferir(await visivel(page.getByText('Este item não está mais disponível. Remova do carrinho. O outro serviço segue normalmente.')), `${variante.nome}: linha indisponível na concordância do que sobra`);
  conferir(await visivel(page.getByRole('button', { name: 'Enviar 1 serviço' })), `${variante.nome}: rótulo do envio com indisponível`);
  await inspecionar(page, '015-carrinho-indisponivel', variante);

  // Erro de envio com a linha marcada.
  supabase.falharProximoEnvio();
  await page.getByLabel('Comentário para a equipe (opcional)').fill('Preciso até sexta.');
  await page.getByRole('button', { name: 'Enviar 1 serviço' }).click();
  await page.getByText('O pedido não foi enviado e nada foi criado. Remova a linha marcada e peça o serviço de novo pelo catálogo.').waitFor();
  conferir(await visivel(page.getByText('As respostas desta linha não foram aceitas. Remova a linha e peça o serviço de novo.')), `${variante.nome}: linha marcada diz o que fazer`);
  conferir(await page.getByRole('link', { name: 'Pedir de novo: Acesso ao sistema financeiro' }).getAttribute('href') === '/portais/ti/itens/10', `${variante.nome}: linha marcada leva ao item`);
  conferir(await page.getByLabel('Comentário para a equipe (opcional)').inputValue() === 'Preciso até sexta.', `${variante.nome}: comentário mantido depois do erro`);
  await inspecionar(page, '015-carrinho-erro-envio', variante);

  // TELA-016 confirmação.
  await page.getByRole('button', { name: 'Enviar 1 serviço' }).click();
  await page.getByRole('heading', { level: 1, name: 'Pedido REQ0001301 enviado' }).waitFor();
  conferir(await page.getByRole('heading', { level: 1 }).evaluate((el) => el === document.activeElement), `${variante.nome}: foco no título da confirmação`);
  conferir(await visivel(page.getByText('1 serviço ficou no carrinho por estar indisponível.')), `${variante.nome}: confirmação com o serviço que ficou`);
  await inspecionar(page, '016-confirmacao', variante);
  // Até a TELA-018 existir, "Acompanhar o pedido" leva a Minhas solicitações (PEND-165).
  await page.getByRole('link', { name: 'Acompanhar o pedido' }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes`);
  conferir(await focoNoTitulo(page, 'Minhas solicitações'), `${variante.nome}: foco no h1 da confirmação para Minhas solicitações`);
  await page.getByRole('link', { name: /Abrir REQ0001301/ }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/REQ0001301`);
  conferir(await focoNoTitulo(page, 'REQ0001301'), `${variante.nome}: foco no h1 da lista para a página provisória do pedido`);
  await inspecionar(page, '018-em-construcao', variante);
  await peloMenu(page, variante, 'Minhas solicitações');
  conferir(await focoNoTitulo(page, 'Minhas solicitações'), `${variante.nome}: foco no h1 pelo menu para Minhas solicitações`);
  conferir(await page.locator('details.menu-portal[open]').count() === 0, `${variante.nome}: a gaveta do menu fecha na troca de rota`);
  await page.getByRole('link', { name: /FeedSM, Portal de TI: início/ }).click();
  conferir(await focoNoTitulo(page, 'Olá, Carla. Como podemos ajudar?'), `${variante.nome}: foco no h1 pela marca para o início`);

  // Remover: a linha indisponível que ficou no carrinho sai, e o carrinho fica vazio.
  await abrir(page, '/portais/ti/carrinho');
  await page.getByRole('button', { name: 'Remover do carrinho: Monitor adicional' }).click();
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Seu carrinho está vazio' })), `${variante.nome}: remover a última linha esvazia o carrinho`);

  // TELA-017 minhas solicitações.
  await abrir(page, '/portais/ti/minhas-solicitacoes');
  conferir(await visivel(page.getByRole('link', { name: /Abrir REQ0001301/ })), `${variante.nome}: pedido novo em Minhas solicitações`);
  conferir(await visivel(page.getByText('1 item aguardando aprovação, 1 em atendimento.')), `${variante.nome}: resumo dos itens da REQ antiga`);
  await inspecionar(page, '017-solicitacoes', variante);
  await abrir(page, '/portais/ti/minhas-solicitacoes?filtro=concluidas');
  conferir(await visivel(page.getByRole('link', { name: /Abrir REQ0001100/ })), `${variante.nome}: aba Concluídas`);

  // Carregando (44:4190): título fixo e o texto visível; o foco espera o conteúdo.
  supabase.atrasarSolicitacoes(true);
  await abrir(page, '/portais/ti');
  await peloMenu(page, variante, 'Minhas solicitações');
  await page.getByText('Carregando as suas solicitações.').waitFor({ timeout: 3000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(CAPTURAS, `017-solicitacoes-carregando-${variante.nome}.png`), fullPage: true });
  await page.getByRole('link', { name: /Abrir REQ0001301/ }).waitFor({ timeout: 10000 });
  conferir(await focoNoTitulo(page, 'Minhas solicitações'), `${variante.nome}: foco no h1 do conteúdo depois do carregando de Minhas solicitações`);
  supabase.atrasarSolicitacoes(false);

  // Erro (44:4465): o título fica e o erro ocupa o lugar da lista.
  supabase.falharSolicitacoes(true);
  await abrir(page, '/portais/ti/minhas-solicitacoes');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Não foi possível carregar as suas solicitações' })), `${variante.nome}: erro de Minhas solicitações`);
  conferir(await visivel(page.getByText('O servidor não respondeu a tempo. Os seus pedidos continuam salvos. Tente de novo em instantes.')), `${variante.nome}: texto do erro de Minhas solicitações`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Minhas solicitações' })), `${variante.nome}: erro de Minhas solicitações mantém o título`);
  await inspecionar(page, '017-solicitacoes-erro', variante);
  supabase.falharSolicitacoes(false);

  // Vazio por aba (44:4326 e o padrão dele).
  supabase.esvaziarRegistros();
  await abrir(page, '/portais/ti/minhas-solicitacoes');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Você não tem solicitações abertas' })), `${variante.nome}: Abertas vazia`);
  conferir(await visivel(page.getByText('Quando você pedir um serviço ou relatar um problema, o andamento aparece aqui.')), `${variante.nome}: texto de Abertas vazia`);
  conferir(await visivel(page.getByRole('link', { name: 'Ver o catálogo' })), `${variante.nome}: Abertas vazia leva ao catálogo`);
  await inspecionar(page, '017-solicitacoes-vazio', variante);
  await abrir(page, '/portais/ti/minhas-solicitacoes?filtro=concluidas');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Você não tem solicitações concluídas' })), `${variante.nome}: Concluídas vazia`);
  await abrir(page, '/portais/ti/minhas-solicitacoes?filtro=todas');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Você ainda não tem solicitações' })), `${variante.nome}: Todas vazia`);

  // TELA-013 vazia (56:9174) e com erro (56:9322).
  await abrir(page, '/portais/ti/catalogo/4');
  conferir(await visivel(page.getByRole('heading', { level: 2, name: 'Nenhum serviço desta categoria está disponível para você' })), `${variante.nome}: categoria vazia`);
  conferir(await visivel(page.getByText('Os serviços de Sem itens dependem da sua área. Veja as outras categorias ou relate o que você precisa.')), `${variante.nome}: texto da categoria vazia`);
  conferir(await visivel(page.getByRole('link', { name: 'Ver todas as categorias' })), `${variante.nome}: categoria vazia leva às categorias`);
  await inspecionar(page, '013-categoria-vazia', variante);
  await abrir(page, '/portais/ti/catalogo/5');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Não foi possível carregar os serviços' })), `${variante.nome}: erro da categoria`);
  conferir(await visivel(page.getByText('A conexão falhou. Nada foi perdido. Tente de novo em instantes.')), `${variante.nome}: texto do erro da categoria`);
  conferir(await visivel(page.getByRole('button', { name: 'Tentar de novo' })), `${variante.nome}: erro da categoria com Tentar de novo`);
  await inspecionar(page, '013-categoria-erro', variante);

  // Estados: portal sem itens, não encontrado, slug antigo, erro, carregando, item sem permissão.
  await abrir(page, '/portais/vazio');
  conferir(await visivel(page.getByText('Nenhum serviço disponível neste portal')), `${variante.nome}: início sem categorias`);
  await inspecionar(page, '010-inicio-vazio', variante);

  const naoExiste = await abrir(page, '/portais/nada');
  conferir(naoExiste.status() === 404, `${variante.nome}: portal inexistente dá 404 (${naoExiste.status()})`);
  await inspecionar(page, '000-nao-encontrado', variante);
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Carla. Como podemos ajudar?' })), `${variante.nome}: não encontrado tem saída para o início`);

  // notFound() da página roda depois do início do streaming (loading.tsx): o
  // Next mantém 200 e acrescenta noindex (dist/docs/app/api-reference/file-conventions/not-found.md).
  await abrir(page, '/portais/ti/itens/acesso-financeiro');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })), `${variante.nome}: item por texto dá a página não encontrada`);
  conferir(await page.locator('meta[name="robots"][content*="noindex"]').count() > 0, `${variante.nome}: página não encontrada com noindex`);

  await abrir(page, '/portais/antigo/minhas-solicitacoes');
  conferir(page.url() === `${APP}/portais/ti`, `${variante.nome}: slug antigo leva ao portal atual (${page.url()})`);

  await abrir(page, '/portais/ti/itens/13');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Licença de programa de desenho' })), `${variante.nome}: item que a pessoa não pode pedir abre`);
  conferir(await page.getByRole('button', { name: 'Adicionar ao carrinho' }).count() === 0, `${variante.nome}: sem botão para quem não pode pedir`);
  await inspecionar(page, '014-item-sem-permissao', variante);

  await abrir(page, '/portais/quebrado');
  conferir(await visivel(page.getByRole('heading', { name: 'Não foi possível carregar esta página' })), `${variante.nome}: página de erro`);
  await inspecionar(page, '000-erro', variante);
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Carla. Como podemos ajudar?' })), `${variante.nome}: erro da raiz tem saída para o início`);

  // Política de privacidade pelo rodapé (RNF-046, PEND-162).
  await page.getByRole('contentinfo').getByRole('link', { name: 'Política de privacidade' }).click();
  await page.waitForURL(`${APP}/politica-de-privacidade`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Política de privacidade' })), `${variante.nome}: página da política de privacidade`);
  await inspecionar(page, '000-politica-de-privacidade', variante);

  // Página de manutenção: fora do portal, sob a mesma CSP.
  await abrir(page, '/manutencao');
  await inspecionar(page, '000-manutencao', variante);

  await page.goto(`${APP}/portais/lento`, { waitUntil: 'commit' });
  await page.locator('[aria-busy="true"]').first().waitFor({ timeout: 3000 });
  // O esqueleto só aparece depois de 300 ms (esqueleto-atrasado), para não piscar em resposta rápida.
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(CAPTURAS, `000-carregando-${variante.nome}.png`), fullPage: true });
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10000 });

  conferir(erros.length === 0, `${variante.nome}: nenhum erro de JavaScript na página (${erros.join(' | ')})`);
  await contexto.close();
}

async function semSessao(navegador) {
  const contexto = await navegador.newContext();
  const page = await contexto.newPage();
  await page.goto(`${APP}/portais/ti`);
  conferir(new URL(page.url()).pathname === '/entrar', `sem sessão vai para /entrar (${page.url()})`);
  const politica = await page.goto(`${APP}/politica-de-privacidade`);
  conferir(politica.status() === 200 && await visivel(page.getByRole('heading', { level: 1, name: 'Política de privacidade' })), `sem sessão abre a política de privacidade (${politica.status()})`);
  await contexto.close();
}

async function temaPorCookie(navegador, supabase) {
  const contexto = await navegador.newContext({ colorScheme: 'light' });
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }, { name: 'feedsm-tema', value: 'escuro', url: APP }]);
  const page = await contexto.newPage();
  await page.goto(`${APP}/portais/ti`);
  conferir(await page.locator('html').getAttribute('data-tema') === 'escuro', 'cookie feedsm-tema=escuro põe data-tema no html');
  await contexto.close();
}

async function principal() {
  mkdirSync(CAPTURAS, { recursive: true });
  const supabase = await subirSupabaseFalso(PORTA_SUPABASE);
  let app;
  try {
    if (!process.env.E2E_SEM_BUILD) await rodar('npx', ['next', 'build']);
    // O log do servidor (inclusive os erros simulados) vai para um arquivo ao lado das capturas.
    const log = openSync(join(CAPTURAS, 'next-start.log'), 'w');
    app = spawn('npx', ['next', 'start', '-p', String(PORTA_APP), '-H', '127.0.0.1'], { stdio: ['ignore', log, log], env: { ...process.env, ...AMBIENTE }, detached: true });
    await esperarApp();
    const navegador = await chromium.launch();
    try {
      await semSessao(navegador);
      await temaPorCookie(navegador, supabase);
      for (const variante of [
        { nome: '1280-claro', largura: 1280, tema: 'light' },
        { nome: '1280-escuro', largura: 1280, tema: 'dark' },
        { nome: '360-claro', largura: 360, tema: 'light' },
        { nome: '360-escuro', largura: 360, tema: 'dark' },
      ]) {
        await percorrer(navegador, supabase, variante);
      }
    } finally {
      await navegador.close();
    }
  } finally {
    if (app) process.kill(-app.pid, 'SIGTERM');
    await supabase.fechar();
  }
  escrever(`\n${verificacoes} verificações, ${falhas.length} falha(s). Capturas em ${CAPTURAS}.`);
  if (falhas.length > 0) process.exit(1);
}

principal().catch((e) => {
  escrever(String(e?.stack ?? e));
  process.exit(1);
});
