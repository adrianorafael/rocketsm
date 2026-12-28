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
// Telas de entrada (spec 0018, CT-E08): o laço sem sessão, entrar com erro e
// com volta ao endereço de origem, o segundo fator, recuperar acesso, o link
// de recuperação válido e inválido, criar a senha pelo link e a troca do
// primeiro acesso. Spec 0019 (CT-G07): o link do convite (válido, malformado
// e vencido), a TELA-005, a TELA-006 com o cadastro do fator (TELA-007),
// quem tem o segundo fator exigido e nenhum fator, e os limites por IP e
// de código, também em 320 px. Revisão da spec 0019: a sonda da Letícia
// (a conta de convite não define senha por /trocar-senha nem
// /redefinir-senha), o "Começar" do cadastro (o GET não cadastra), a chave em
// grupos e o limite de 100 falhas por IP. O limite de taxa do login é contado
// num Postgres local temporário só com `public.eventos_limite` e a função
// `privado.reservar_tentativa_de_limite` (o initdb do sistema, como o ensaio
// do banco); o resto do Auth é o Supabase falso.
//
// Uso (o Playwright não é dependência do projeto; aponte NODE_PATH para ele):
//   NODE_PATH=<pasta com playwright> node tests/e2e/portal.e2e.mjs
//   E2E_SEM_BUILD=1 reaproveita o build anterior (só se foi feito por este script).
//   E2E_SO_ADMINISTRACAO=1 roda só as telas de pessoas da administração (spec 0021, tests/e2e/administracao.e2e.mjs).
//   E2E_SO_ATENDIMENTO=1 roda só o console do atendimento (spec 0023, tests/e2e/atendimento.e2e.mjs).
//   E2E_SO_MUDANCAS=1 roda só as telas de mudança do atendimento (spec 0026, tests/e2e/mudancas.e2e.mjs).
//   E2E_SO_CONHECIMENTO=1 roda só a base de conhecimento (spec 0029, tests/e2e/conhecimento.e2e.mjs).
//   E2E_SO_PORTAL_0025=1 roda só a terceira leva do portal (spec 0025, tests/e2e/portal-solicitante.e2e.mjs).
//   E2E_SO_PROBLEMAS=1 roda só os problemas e a configuração de mudanças (spec 0027, tests/e2e/problemas.e2e.mjs).
//   E2E_SO_APROVACOES=1 roda só a central de aprovações (spec 0028, tests/e2e/aprovacoes.e2e.mjs).
//   E2E_SO_CONTA=1 roda só a conta da pessoa (spec 0030, tests/e2e/conta.e2e.mjs e conta-seguranca.e2e.mjs).
//   E2E_SO_ADM_GOLIVE=1 roda só o go-live e a privacidade (spec 0034, tests/e2e/adm-golive.e2e.mjs).
//   E2E_SO_ADM_PROCESSO=1 roda só o SLA e os calendários (spec 0033, tests/e2e/adm-sla.e2e.mjs).
//   E2E_SO_ADM_CATALOGO=1 roda só o catálogo, os modelos e os portais (spec 0032, tests/e2e/catalogo-administracao.e2e.mjs).
//   E2E_SO_ADM_ESTRUTURA=1 roda só a estrutura, os grupos, os papéis, as categorias e os serviços (spec 0031, tests/e2e/adm-estrutura.e2e.mjs).
//   E2E_SO_ADM_NOTIFICACOES=1 roda só as regras, os modelos e as entregas de notificação (spec 0034, entrega C, tests/e2e/adm-notificacoes.e2e.mjs).
//   As portas são livres a cada execução (tests/e2e/portas.mjs; E2E_PORTA_* fixa uma).
//   E2E_CAPTURAS=<pasta> grava as capturas de tela (padrão: .e2e-capturas/, ignorada pelo git).
// O build deste script sobrescreve .next/: rode `npm run build` de novo antes de publicar.
import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CHAVE_TOTP_E2E, CODIGO_TOTP_E2E, EMAILS, LETICIA, LINK_DE_CONVITE_E2E, LINK_DE_RECUPERACAO_ANTIGO_E2E, LINK_DE_RECUPERACAO_E2E, LINK_DO_PRIMEIRO_ADMIN_E2E, SENHA_E2E,
  subirSupabaseFalso,
} from './supabase-falso.mjs';
import { RENATA } from './administracao-falso.mjs';
import { percorrerAdministracao, sondaDoAdministracao404, sondaDoMatcher, sondaInversaDaReautenticacao } from './administracao.e2e.mjs';
import { percorrerAtendimento, sondaDoAtendimento } from './atendimento.e2e.mjs';
import { percorrerMudancas, sondaDasMudancas } from './mudancas.e2e.mjs';
import { percorrerBase, sondaDaBase } from './conhecimento.e2e.mjs';
import { percorrerPortalSolicitante } from './portal-solicitante.e2e.mjs';
import { percorrerAdmGoLive } from './adm-golive.e2e.mjs';
import { percorrerAdmSla } from './adm-sla.e2e.mjs';
import { percorrerAdmCatalogo } from './catalogo-administracao.e2e.mjs';
import { percorrerAdmEstrutura } from './adm-estrutura.e2e.mjs';
import { percorrerAdmNotificacoes } from './adm-notificacoes.e2e.mjs';
import { percorrerAprovacoes } from './aprovacoes.e2e.mjs';
import { percorrerConta } from './conta.e2e.mjs';
import { percorrerContaSeguranca } from './conta-seguranca.e2e.mjs';
import { percorrerSino } from './sino.e2e.mjs';
import { percorrerProblemas, sondaDosProblemas } from './problemas.e2e.mjs';
import { escolherPortas, guardarPortasDoBuild } from './portas.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const PORTAS = await escolherPortas();
const PORTA_SUPABASE = PORTAS.supabase;
const PORTA_POSTGRES = PORTAS.postgres;
const PORTA_APP = PORTAS.app;
const APP = `http://127.0.0.1:${PORTA_APP}`;
const CAPTURAS = process.env.E2E_CAPTURAS ?? '.e2e-capturas';

// Mesmos valores fictícios da CI (.github/workflows/ci.yml), com o Supabase falso.
const AMBIENTE = {
  NEXT_TELEMETRY_DISABLED: '1',
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${PORTA_SUPABASE}`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_SUA-CHAVE-PUBLICA',
  SUPABASE_SECRET_KEY: 'sb_secret_SUA-CHAVE-SECRETA',
  // Postgres local do limite de taxa (subirPostgresDoLimite), sem senha, só neste processo.
  POSTGRES_URL: `postgresql://postgres@127.0.0.1:${PORTA_POSTGRES}/postgres`,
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

/**
 * Sobe um Postgres temporário só com a tabela do limite de taxa
 * (migração 20261205120400) e a reserva atômica (a própria migração
 * 20261218100300, que não depende de outra função do FeedSM). O initdb não
 * roda como root: aí o cluster é do usuário postgres, como em qa/banco/rodar.sh.
 */
function subirPostgresDoLimite() {
  const bin = ['/usr/lib/postgresql'].filter(existsSync).flatMap((d) => readdirSync(d).map((v) => join(d, v, 'bin'))).sort().pop();
  if (!bin) throw new Error('initdb não encontrado (Postgres 16 do sistema)');
  const pasta = mkdtempSync(join(tmpdir(), 'feedsm-e2e-pg-'));
  chmodSync(pasta, 0o755);
  const como = process.getuid?.() === 0 ? ['runuser', '-u', 'postgres', '--'] : [];
  if (como.length) execFileSync('chown', ['postgres', pasta]);
  const rodarPg = (programa, args) => execFileSync(como[0] ?? join(bin, programa), como.length ? [...como.slice(1), join(bin, programa), ...args] : args, { stdio: 'ignore' });
  rodarPg('initdb', ['-D', join(pasta, 'dados'), '-A', 'trust', '-U', 'postgres', '-E', 'UTF8', '--locale=C']);
  rodarPg('pg_ctl', ['-D', join(pasta, 'dados'), '-l', join(pasta, 'postgres.log'), '-w', '-o', `-p ${PORTA_POSTGRES} -k ${pasta} -c listen_addresses=127.0.0.1`, 'start']);
  execFileSync('psql', ['-X', '-q', '-h', '127.0.0.1', '-p', String(PORTA_POSTGRES), '-U', 'postgres', '-d', 'postgres', '-c',
    ['create role anon nologin; create role authenticated nologin; create schema privado;',
      'create table public.eventos_limite (id bigint generated always as identity primary key, chave text not null check (char_length(chave) <= 200), criado_em timestamptz not null default now())'].join(' ')]);
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', String(PORTA_POSTGRES), '-U', 'postgres', '-d', 'postgres', '-f',
    'supabase/migrations/20261218100300_cria_reserva_atomica_do_limite.sql'], { stdio: 'ignore' });
  return () => {
    try {
      rodarPg('pg_ctl', ['-D', join(pasta, 'dados'), '-m', 'immediate', '-w', 'stop']);
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  };
}

/** Comando SQL no Postgres do limite (semente das falhas do IP). */
function psqlDoLimite(sql) {
  execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', String(PORTA_POSTGRES), '-U', 'postgres', '-d', 'postgres', '-c', sql], { stdio: 'ignore' });
}

/** A chave TOTP como a TELA-007 mostra: grupos de quatro (lib/dominio/chave-do-fator.ts, chaveEmGrupos). */
const CHAVE_EM_GRUPOS = CHAVE_TOTP_E2E.match(/.{1,4}/g).join(' ');

/** Confere a tela aberta: axe, alvos de 44 px, rolagem, CSP; grava a captura. */
async function inspecionar(page, nome, variante) {
  await page.waitForLoadState('networkidle');
  const rotulo = `${nome} (${variante.nome})`;
  // PEND-169: na troca de rota pelo cliente, o Next troca o <title> depois do
  // conteúdo (metadados em streaming), e por um instante a página fica sem
  // nenhum. O axe só roda com o título presente e parado por 600 ms.
  const comTitulo = await page
    .waitForFunction(() => {
      const t = document.title.trim();
      const w = /** @type {any} */ (window);
      const agora = performance.now();
      if (!t || w.__tituloVisto !== t) {
        w.__tituloVisto = t;
        w.__tituloDesde = agora;
        return false;
      }
      return agora - w.__tituloDesde >= 600;
    }, null, { timeout: 8000, polling: 100 })
    .then(() => true, () => false);
  conferir(comTitulo, `${rotulo}: a página tem título`);

  await page.evaluate(AXE);
  const rodarAxe = () => page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  });
  let axe = await rodarAxe();
  if (axe.length === 1 && axe[0].startsWith('document-title:')) {
    // Só a corrida do título: confere de novo uma vez e registra. Uma página sem título falha nas duas.
    escrever(`  aviso: ${rotulo}: document-title na primeira passada do axe; conferindo de novo`);
    await page.waitForTimeout(1000);
    axe = await rodarAxe();
  }
  conferir(axe.length === 0, `${rotulo}: axe sem violação (${axe.join(' | ')})`);

  const pequenos = await page.evaluate(() => {
    const seletor = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [tabindex]:not([tabindex="-1"])';
    return [...document.querySelectorAll(seletor)]
      .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
      // Link no meio do texto do artigo (spec 0025): a exceção "em linha" do critério 2.5.8 da WCAG 2.2.
      .filter((el) => !(el.closest('.conteudo-artigo') && getComputedStyle(el).display === 'inline'))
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
  conferir(await visivel(page.getByText('Peça um serviço do catálogo ou relate um problema.')), `${variante.nome}: subtítulo do início com o relato (spec 0025, RF-O02)`);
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
  // "Acompanhar o pedido" abre a TELA-018 do pedido novo (PEND-165).
  await page.getByRole('link', { name: 'Acompanhar o pedido' }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/REQ0001301`);
  conferir(await focoNoTitulo(page, 'Pedido REQ0001301'), `${variante.nome}: foco no h1 da confirmação para o pedido`);
  conferir(await visivel(page.getByRole('heading', { level: 3, name: 'Acesso ao sistema financeiro' })), `${variante.nome}: item do pedido novo no detalhe`);
  await peloMenu(page, variante, 'Minhas solicitações');
  conferir(await focoNoTitulo(page, 'Minhas solicitações'), `${variante.nome}: foco no h1 do pedido para Minhas solicitações`);

  // TELA-018 só de leitura: a REQ antiga, com um item de outra pessoa.
  await page.getByRole('link', { name: /Abrir REQ0001200/ }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes/REQ0001200`);
  conferir(await focoNoTitulo(page, 'Pedido REQ0001200'), `${variante.nome}: foco no h1 da lista para o detalhe do pedido`);
  conferir(await page.getByRole('heading', { level: 3 }).count() === 2, `${variante.nome}: os dois itens do pedido`);
  conferir(await visivel(page.getByText('Para: Carla Mendes (você)')), `${variante.nome}: item para a própria pessoa`);
  conferir(await visivel(page.getByText('Para: Outra pessoa')), `${variante.nome}: item de outra pessoa sem o nome`);
  conferir(await visivel(page.getByText('2 itens: 1 aguardando aprovação, 1 em atendimento.')), `${variante.nome}: resumo dos itens do pedido`);
  conferir(await visivel(page.getByText('08/12/2026 às 10:00')), `${variante.nome}: enviado em, no horário de Brasília`);
  const sobrepostos = await page.evaluate(() => [...document.querySelectorAll('main li')].filter((li) => {
    const h3 = li.querySelector('h3');
    const etiqueta = li.querySelector('.etiqueta');
    if (!h3 || !etiqueta) return false;
    // O texto pode transbordar a caixa do h3: mede cada linha do texto.
    const faixa = document.createRange();
    faixa.selectNodeContents(h3);
    const b = etiqueta.getBoundingClientRect();
    return [...faixa.getClientRects()].some((a) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
  }).length);
  conferir(sobrepostos === 0, `${variante.nome}: título do item não passa por baixo da etiqueta (${sobrepostos})`);
  await inspecionar(page, '018-detalhe-do-pedido', variante);

  // Pedido de outra pessoa ou inexistente: a mesma página de não encontrado.
  // Sob o loading.tsx do portal, o notFound() sai com status 200 e noindex (AGENTS.md).
  await abrir(page, '/portais/ti/minhas-solicitacoes/REQ0009999');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })), `${variante.nome}: pedido fora do alcance dá a página de não encontrado`);
  conferir(await page.locator('meta[name="robots"][content*="noindex"]').count() > 0, `${variante.nome}: não encontrado do pedido com noindex`);

  // Achado 8: "Minhas solicitações" só abre a REQ deste portal e da própria pessoa.
  for (const [numero, motivo] of [['REQ0001050', 'de outro portal'], ['REQ0001060', 'de outra pessoa, que a RLS mostraria a um atendente']]) {
    await abrir(page, `/portais/ti/minhas-solicitacoes/${numero}`);
    conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Página não encontrada' })), `${variante.nome}: pedido ${motivo} dá não encontrado`);
  }

  // Achado 2: sessão comum em /redefinir-senha recebe o 403 em português, com saída e sem estilo inline.
  // Spec 0019 (RF-G14, PEND-208): o texto do link mora só no 403 desta página.
  const proibido = await abrir(page, '/redefinir-senha');
  conferir(proibido.status() === 403, `${variante.nome}: sessão sem o link recente recebe 403 em /redefinir-senha (${proibido.status()})`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Este link não vale mais' })), `${variante.nome}: 403 do link de senha em português`);
  conferir(await visivel(page.getByRole('link', { name: 'Pedir um novo link' })), `${variante.nome}: 403 com saída para pedir outro link`);
  const html403 = await (await page.request.get(`${APP}/redefinir-senha`)).text();
  conferir(!/\sstyle=/.test(html403) && !html403.includes('could not be accessed'), `${variante.nome}: 403 sem estilo inline nem o texto padrão do Next`);
  await inspecionar(page, '000-acesso-nao-permitido', variante);

  // Achado 12: o link aberto com uma sessão já aberta avisa a troca.
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DE_RECUPERACAO_E2E}&type=recovery`);
  conferir(await visivel(page.getByText('Este navegador já está conectado a uma conta. Ao continuar, essa sessão é trocada pela do link.')), `${variante.nome}: aviso de troca da sessão aberta`);
  await inspecionar(page, '004-confirmar-acesso-com-sessao', variante);

  // RITM ainda sem tela: o aviso provisório continua (o INC tem a TELA-037 desde a spec 0025).
  await abrir(page, '/portais/ti/minhas-solicitacoes/RITM0002401');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'RITM0002401' })), `${variante.nome}: item de pedido abre o aviso provisório`);
  await inspecionar(page, '018-em-construcao', variante);
  await abrir(page, '/portais/ti');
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
  await abrir(page, '/portais/ti/minhas-solicitacoes?filtro=todas');
  // Espera a lista chegar (o loading.tsx desenha o esqueleto antes) e só então conta.
  conferir(await visivel(page.getByRole('link', { name: /Abrir REQ0001200/ })) && await page.getByRole('link', { name: /Abrir REQ0001200/ }).count() === 1 && await page.getByRole('link', { name: /Abrir REQ0001050|Abrir REQ0001060/ }).count() === 0, `${variante.nome}: a lista só tem as REQ deste portal e da pessoa (achado 8)`);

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

  // PEND-167: o aviso vem antes, no lugar do formulário ou no envio.
  const avisoNaoColetada = 'Este serviço ainda não pode ser pedido pelo portal, porque precisa de uma informação que o portal não coleta. Fale com a equipe de atendimento.';
  await abrir(page, '/portais/ti/itens/14');
  conferir(await visivel(page.getByText(avisoNaoColetada)), `${variante.nome}: item com informação que o portal não coleta avisa antes`);
  conferir(await page.getByRole('button', { name: 'Adicionar ao carrinho' }).count() === 0, `${variante.nome}: sem formulário quando o portal nunca coleta a informação`);
  await inspecionar(page, '014-item-nao-coletado', variante);
  await abrir(page, '/portais/ti/itens/15');
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
  await page.waitForURL(`${APP}/portais/ti/carrinho`);
  conferir(true, `${variante.nome}: sem a condição, o item com informação não coletada vai ao carrinho`);
  await abrir(page, '/portais/ti/itens/15');
  await page.getByRole('radio', { name: 'Sim' }).check();
  await page.getByRole('button', { name: 'Adicionar ao carrinho' }).click();
  const avisoNoEnvio = page.locator('.faixa').filter({ hasText: avisoNaoColetada });
  conferir(await visivel(avisoNoEnvio), `${variante.nome}: a condição que pede informação não coletada barra o envio com aviso`);
  conferir(await page.evaluate(() => document.activeElement?.contains(document.querySelector('.faixa')) ?? false), `${variante.nome}: foco no aviso do envio barrado`);
  conferir(page.url() === `${APP}/portais/ti/itens/15`, `${variante.nome}: o envio barrado não sai da página`);
  await inspecionar(page, '014-item-nao-coletado-envio', variante);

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

/** Foco no elemento de id dado (foco inicial das telas de entrada, quadros 33:120 e 33:362). */
function focoEm(page, id) {
  return page.waitForFunction((i) => document.activeElement?.id === i, id, { timeout: 3000 }).then(() => true, () => false);
}

/** Contexto sem sessão, com o registro de violações de CSP. */
async function contextoSemSessao(navegador, variante) {
  const contexto = await navegador.newContext({ viewport: { width: variante.largura, height: 900 }, colorScheme: variante.tema, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' });
  await contexto.addInitScript(() => {
    window.__violacoesCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return contexto;
}

/** Telas de entrada (spec 0018, CT-E08), numa variante. */
async function percorrerEntrada(navegador, supabase, variante) {
  supabase.reiniciar();
  escrever(`\n== entrada ${variante.nome} ==`);
  const erros = [];

  // Laço da PEND-147: 404 sem sessão, "Ir para o início", `/`, `/entrar` com o formulário.
  let contexto = await contextoSemSessao(navegador, variante);
  let page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  const resposta404 = await abrir(page, '/pagina-que-nao-existe');
  conferir(resposta404.status() === 404, `${variante.nome}: endereço inexistente sem sessão responde 404`);
  await page.getByRole('link', { name: 'Ir para o início' }).click();
  await page.waitForURL(`${APP}/entrar`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Entrar' })), `${variante.nome}: sem sessão, o 404 leva ao login, não ao 404 (PEND-147)`);
  const entrarDireto = await abrir(page, '/entrar');
  conferir(entrarDireto.status() === 200, `${variante.nome}: /entrar responde 200 (${entrarDireto.status()})`);

  // TELA-001 com a volta: o carrinho sem sessão manda para /entrar?voltar=...
  await abrir(page, '/portais/ti/carrinho');
  conferir(page.url() === `${APP}/entrar?voltar=%2Fportais%2Fti%2Fcarrinho`, `${variante.nome}: o portal sem sessão leva ao login com a volta (${page.url()})`);
  conferir(await focoEm(page, 'email'), `${variante.nome}: foco inicial no e-mail`);
  conferir(await page.getByRole('button', { name: /Google|Microsoft/ }).count() === 0, `${variante.nome}: sem botões de SSO desligado`);
  await inspecionar(page, '001-entrar', variante);
  await page.getByLabel('E-mail').fill(EMAILS.carla);
  await page.getByLabel('Senha').fill('senha errada de propósito');
  await page.getByRole('button', { name: 'Entrar' }).click();
  const erroLogin = page.getByText('E-mail ou senha não conferem. Confira os dois campos ou redefina a senha.');
  conferir(await visivel(erroLogin), `${variante.nome}: erro de credenciais na faixa`);
  conferir(await page.getByRole('alert').filter({ hasText: 'E-mail ou senha não conferem' }).count() === 1, `${variante.nome}: a faixa é um alerta`);
  conferir(await page.waitForFunction(() => document.activeElement?.querySelector('[role="alert"]') != null, null, { timeout: 3000 }).then(() => true, () => false), `${variante.nome}: foco na faixa do erro de credenciais`);
  conferir(await page.getByLabel('E-mail').inputValue() === EMAILS.carla, `${variante.nome}: o e-mail fica depois do erro`);
  conferir(await page.getByLabel('Senha').inputValue() === '', `${variante.nome}: a senha é apagada depois do erro`);
  conferir(await page.getByPlaceholder('Digite a senha de novo').count() === 1, `${variante.nome}: placeholder pede a senha de novo`);
  await inspecionar(page, '001-entrar-erro', variante);
  await page.getByRole('button', { name: 'Fechar o aviso' }).click();
  conferir(await erroLogin.count() === 0 && await focoEm(page, 'senha'), `${variante.nome}: a faixa fecha e o foco vai para a senha`);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/portais/ti/carrinho`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Carrinho' })), `${variante.nome}: depois de entrar, volta ao endereço de origem (RF-004)`);
  await contexto.close();

  // TELA-003 e o link: recuperar, link inválido, link válido e TELA-004.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/entrar');
  await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
  await page.waitForURL(`${APP}/recuperar-acesso`);
  conferir(await focoEm(page, 'email'), `${variante.nome}: foco inicial no e-mail da recuperação`);
  await inspecionar(page, '003-recuperar-acesso', variante);
  await page.getByLabel('E-mail').fill('x');
  await page.getByRole('button', { name: 'Enviar link' }).click();
  conferir(await visivel(page.getByText('Informe um e-mail válido.')), `${variante.nome}: e-mail inválido no campo`);
  conferir(await page.getByLabel('E-mail').getAttribute('aria-describedby') === 'erro-email', `${variante.nome}: erro ligado ao campo`);
  await page.getByLabel('E-mail').fill('ninguem\u0040e2e.invalid');
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await page.getByRole('heading', { level: 1, name: 'Confira o seu e-mail' }).waitFor();
  conferir(await page.getByRole('heading', { level: 1 }).evaluate((el) => el === document.activeElement), `${variante.nome}: foco no título do link enviado`);
  conferir(await visivel(page.getByText('Se ninguem\u0040e2e.invalid estiver cadastrado, o link para criar uma nova senha chega em alguns minutos.')), `${variante.nome}: resposta neutra com o e-mail`);
  await inspecionar(page, '003-link-enviado', variante);

  // Link malformado: direto ao aviso, sem botão e sem chamar o Auth.
  const verificacoesAntes = supabase.verificacoesDoLink();
  await abrir(page, '/confirmar-acesso?type=recovery');
  conferir(page.url() === `${APP}/recuperar-acesso?link=invalido`, `${variante.nome}: link malformado vai ao aviso (${page.url()})`);

  // Achado 4: o GET do link só desenha "Continuar"; o link é gasto no POST.
  await abrir(page, '/confirmar-acesso?token_hash=vencido&type=recovery');
  conferir(await visivel(page.getByRole('button', { name: 'Continuar' })), `${variante.nome}: o link do e-mail abre a página com Continuar`);
  conferir(supabase.verificacoesDoLink() === verificacoesAntes, `${variante.nome}: o GET do link não chama o Auth (${supabase.verificacoesDoLink() - verificacoesAntes} chamadas)`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/recuperar-acesso?link=invalido`);
  conferir(supabase.verificacoesDoLink() === verificacoesAntes + 1, `${variante.nome}: o link é verificado só no Continuar`);
  conferir(await visivel(page.getByText('O link para criar a senha não vale mais. Peça um novo abaixo.')), `${variante.nome}: aviso do link vencido`);
  // Achado 9: a faixa presente no carregamento não é anunciada; ela descreve o campo que recebe o foco.
  conferir((await page.getByLabel('E-mail').getAttribute('aria-describedby')) === 'aviso-link' && await focoEm(page, 'email'), `${variante.nome}: o aviso do link inválido descreve o campo E-mail`);
  await inspecionar(page, '003-link-invalido', variante);

  // Achado 5: link válido, mas a sessão dele traz o recovery de 20 minutos atrás.
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DE_RECUPERACAO_ANTIGO_E2E}&type=recovery`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/recuperar-acesso?link=invalido`);
  await abrir(page, '/portais/ti');
  conferir(new URL(page.url()).pathname === '/entrar', `${variante.nome}: a sessão de recuperação antiga é encerrada na hora (${page.url()})`);

  const verificacoesDoBom = supabase.verificacoesDoLink();
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DE_RECUPERACAO_E2E}&type=recovery`);
  conferir(await page.getByText('Este navegador já está conectado').count() === 0, `${variante.nome}: sem sessão, sem o aviso de troca de sessão`);
  await inspecionar(page, '004-confirmar-acesso', variante);
  conferir(supabase.verificacoesDoLink() === verificacoesDoBom, `${variante.nome}: abrir o link válido não o gasta`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/redefinir-senha`);
  conferir(page.url() === `${APP}/redefinir-senha`, `${variante.nome}: Continuar no link válido leva a criar a senha (${page.url()})`);
  conferir(await focoEm(page, 'senha'), `${variante.nome}: foco inicial na nova senha`);
  conferir(await page.getByPlaceholder('Digite a nova senha').count() === 1 && await page.getByPlaceholder('Digite a senha de novo').count() === 1, `${variante.nome}: placeholders do quadro 33:625`);
  conferir(await visivel(page.getByText('Mínimo de 12 caracteres.', { exact: true })), `${variante.nome}: ajuda da senha igual ao quadro`);
  await inspecionar(page, '004-redefinir-senha', variante);
  // Achado 11: sem maxLength, a frase colada além de 72 bytes recebe o aviso do servidor.
  const longa = 'uma frase longa '.repeat(5).slice(0, 72);
  await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).fill(`${longa}x`);
  await page.getByLabel('Repetir a nova senha').fill(`${longa}x`);
  conferir((await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).inputValue()).length === 73, `${variante.nome}: o campo não corta a senha colada`);
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  conferir(await visivel(page.getByText('A senha pode ter no máximo 72 caracteres. Letras com acento e símbolos contam como dois ou mais.')), `${variante.nome}: senha acima de 72 bytes avisa no campo`);
  await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).fill('curta');
  await page.getByLabel('Repetir a nova senha').fill('curta');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  conferir(await visivel(page.getByText('A senha precisa ter pelo menos 12 caracteres.')), `${variante.nome}: senha curta no campo`);
  conferir(await focoEm(page, 'senha'), `${variante.nome}: foco no campo com erro`);
  // Achado 10: a regra continua visível e ligada ao campo junto com o erro.
  conferir((await page.locator('#senha').getAttribute('aria-describedby')) === 'erro-senha regra-senha' && await visivel(page.getByText('Mínimo de 12 caracteres.', { exact: true })), `${variante.nome}: a regra fica embaixo do erro`);
  await inspecionar(page, '004-redefinir-senha-erro', variante);
  await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a nova senha').fill('uma frase longa de teste');
  await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Carla. Como podemos ajudar?' })), `${variante.nome}: senha criada pelo link abre o portal`);
  await contexto.close();

  // TELA-002: Marcos tem segundo fator exigido.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/portais/ti/minhas-solicitacoes');
  await page.getByLabel('E-mail').fill(EMAILS.marcos);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/confirmar-segundo-fator?voltar=%2Fportais%2Fti%2Fminhas-solicitacoes`);
  conferir(await focoEm(page, 'codigo'), `${variante.nome}: foco inicial no código`);
  conferir(await page.getByLabel('Código de verificação').getAttribute('inputmode') === 'numeric', `${variante.nome}: teclado numérico no código`);
  await inspecionar(page, '002-segundo-fator', variante);
  await page.getByLabel('Código de verificação').fill('000000');
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.')), `${variante.nome}: código errado no campo`);
  conferir(await page.getByLabel('Código de verificação').getAttribute('aria-describedby') === 'erro-codigo' && await focoEm(page, 'codigo'), `${variante.nome}: erro do código ligado ao campo, com o foco`);
  await inspecionar(page, '002-segundo-fator-erro', variante);
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.waitForURL(`${APP}/portais/ti/minhas-solicitacoes`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Minhas solicitações' })), `${variante.nome}: código certo volta ao endereço de origem`);
  await contexto.close();

  // "Voltar para o login" do segundo fator encerra a sessão.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/entrar');
  await page.getByLabel('E-mail').fill(EMAILS.marcos);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/confirmar-segundo-fator`);
  await page.getByRole('button', { name: 'Voltar para o login' }).click();
  await page.waitForURL(`${APP}/entrar`);
  await abrir(page, '/portais/ti');
  conferir(new URL(page.url()).pathname === '/entrar', `${variante.nome}: voltar para o login encerra a sessão (${page.url()})`);
  await contexto.close();

  // TELA-008: Pedro entra com a senha provisória.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/entrar');
  await page.getByLabel('E-mail').fill(EMAILS.pedro);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/trocar-senha`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Crie a sua senha' })), `${variante.nome}: senha provisória leva à troca`);
  conferir(await page.getByPlaceholder('Digite a nova senha').count() === 1 && await page.getByPlaceholder('Digite de novo').count() === 1, `${variante.nome}: placeholders do quadro 73:10480`);
  await inspecionar(page, '008-trocar-senha', variante);
  await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a nova senha').fill('outra frase longa de teste');
  await page.getByRole('button', { name: 'Salvar e continuar' }).click();
  conferir(await visivel(page.getByText('As duas senhas precisam ser iguais.')), `${variante.nome}: confirmação diferente no campo`);
  conferir(await focoEm(page, 'confirmacao'), `${variante.nome}: foco na confirmação com erro`);
  await inspecionar(page, '008-trocar-senha-erro', variante);
  await page.getByLabel('Nova senha', { exact: true }).and(page.locator('input')).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a nova senha').fill('uma frase longa de teste');
  await page.getByRole('button', { name: 'Salvar e continuar' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Pedro. Como podemos ajudar?' })), `${variante.nome}: senha trocada abre o portal`);
  await contexto.close();

  conferir(erros.length === 0, `${variante.nome}: nenhum erro de JavaScript nas telas de entrada (${erros.join(' | ')})`);
}

/** Spec 0019 (CT-G07): convite, primeiro administrador, cadastro do fator e quem não pode ficar preso. */
async function percorrerConvite(navegador, supabase, variante) {
  supabase.reiniciar();
  escrever(`\n== convite ${variante.nome} ==`);
  const erros = [];

  // Link de convite malformado e vencido: o aviso do convite (quadro 33:862), não o da senha.
  let contexto = await contextoSemSessao(navegador, variante);
  let page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/confirmar-acesso?type=invite');
  conferir(page.url() === `${APP}/aceitar-convite?convite=invalido`, `${variante.nome}: convite malformado vai ao aviso do convite (${page.url()})`);
  const antes = supabase.verificacoesDoLink();
  await abrir(page, '/confirmar-acesso?token_hash=vencido&type=invite');
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Aceitar o convite' })), `${variante.nome}: o link do convite abre "Aceitar o convite"`);
  conferir(supabase.verificacoesDoLink() === antes, `${variante.nome}: o GET do convite não gasta o link`);
  await inspecionar(page, '005-confirmar-convite', variante);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/aceitar-convite?convite=invalido`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Este convite não vale mais' })), `${variante.nome}: convite vencido mostra o aviso do quadro 33:862`);
  await inspecionar(page, '005-convite-invalido', variante);
  await page.getByRole('button', { name: 'Voltar para o login' }).click();
  await page.waitForURL(`${APP}/entrar`);
  await contexto.close();

  // TELA-005: Letícia aceita o convite.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DE_CONVITE_E2E}&type=invite`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/aceitar-convite`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Boas-vindas, Letícia' })), `${variante.nome}: TELA-005 com o nome do convite`);
  conferir(await visivel(page.getByText('Marcos Oliveira convidou você para a Central de TI da Aurora Alimentos.', { exact: false })), `${variante.nome}: quem convidou e a instalação`);
  conferir(await page.getByLabel('E-mail').isDisabled() && await page.getByLabel('E-mail').inputValue() === EMAILS['letícia'], `${variante.nome}: e-mail do convite, desabilitado`);
  // Reconferência da 0019 (PEND-227, N5): o e-mail travado tem o fundo rebaixado do quadro 33:827, não o do campo editável.
  const fundoDe = (rotulo) => page.getByLabel(rotulo, { exact: true }).evaluate((e) => getComputedStyle(e).backgroundColor);
  conferir(await fundoDe('E-mail') !== await fundoDe('Senha'), `${variante.nome}: o e-mail travado com a aparência de travado`);
  conferir(await focoEm(page, 'senha'), `${variante.nome}: foco inicial na senha do convite`);
  conferir(await page.getByLabel('Ativar a verificação em duas etapas agora').count() === 0, `${variante.nome}: a caixa do segundo fator é só da TELA-006`);
  await inspecionar(page, '005-aceitar-convite', variante);
  await page.getByLabel('Senha', { exact: true }).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a senha').fill('uma frase longa de teste');
  await page.getByRole('button', { name: 'Criar senha e entrar' }).click();
  conferir(await visivel(page.getByText('Para criar a conta, aceite a política de privacidade.')), `${variante.nome}: sem a política, o erro no campo`);
  conferir(await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'politica', null, { timeout: 3000 }).then(() => true, () => false), `${variante.nome}: foco na caixa da política`);
  conferir(supabase.aceites() === 0, `${variante.nome}: nada gravado sem a política`);
  await inspecionar(page, '005-aceitar-convite-erro', variante);
  await page.getByLabel('Senha', { exact: true }).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a senha').fill('uma frase longa de teste');
  await page.getByLabel('Li e aceito a política de privacidade').check();
  await page.getByRole('button', { name: 'Criar senha e entrar' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Letícia. Como podemos ajudar?' })), `${variante.nome}: convite aceito abre o portal`);
  conferir(supabase.aceites() === 1, `${variante.nome}: o aceite da política foi gravado`);
  // O link já usado não vale de novo.
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DE_CONVITE_E2E}&type=invite`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/aceitar-convite?convite=invalido`);
  await contexto.close();

  // TELA-006 e TELA-007: a primeira administradora cria a senha e cadastra o fator.
  contexto = await contextoSemSessao(navegador, variante);
  await contexto.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: APP });
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, `/confirmar-acesso?token_hash=${LINK_DO_PRIMEIRO_ADMIN_E2E}&type=invite`);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.waitForURL(`${APP}/aceitar-convite`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Configure o acesso de administrador' })), `${variante.nome}: TELA-006 para a primeira administradora`);
  conferir(await page.getByLabel('Ativar a verificação em duas etapas agora').isChecked(), `${variante.nome}: segundo fator marcado por padrão`);
  conferir(await visivel(page.getByText('Recomendado: ative a verificação em duas etapas.', { exact: false })), `${variante.nome}: o aviso do quadro 33:949`);
  await inspecionar(page, '006-primeiro-admin', variante);
  await page.getByRole('button', { name: 'Fechar o aviso' }).click();
  conferir(await page.getByText('Recomendado: ative a verificação em duas etapas.', { exact: false }).count() === 0, `${variante.nome}: o aviso fecha`);
  await page.getByLabel('Senha', { exact: true }).fill('uma frase longa de teste');
  await page.getByLabel('Repetir a senha').fill('uma frase longa de teste');
  await page.getByLabel('Li e aceito a política de privacidade').check();
  await page.getByRole('button', { name: 'Criar senha e continuar' }).click();
  await page.waitForURL(`${APP}/configurar-segundo-fator`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Configure a verificação em duas etapas' })), `${variante.nome}: a caixa marcada leva ao cadastro do fator`);
  // Revisão da 0019, achado 4: o GET só mostra o "Começar"; nenhum fator nasce sem o POST.
  conferir(await page.getByRole('img', { name: 'QR code para o aplicativo autenticador' }).count() === 0, `${variante.nome}: o GET do cadastro não mostra QR`);
  const recarregada = await contexto.request.get(`${APP}/configurar-segundo-fator`, { maxRedirects: 0 });
  conferir(recarregada.status() === 200 && !(await recarregada.text()).includes(CHAVE_TOTP_E2E), `${variante.nome}: o GET do cadastro não traz a chave (${recarregada.status()})`);
  await inspecionar(page, '007-configurar-segundo-fator-comecar', variante);
  await page.getByRole('button', { name: 'Começar' }).click();
  conferir(await visivel(page.getByRole('img', { name: 'QR code para o aplicativo autenticador' })), `${variante.nome}: QR code visível depois do "Começar"`);
  conferir(await visivel(page.getByText(CHAVE_EM_GRUPOS, { exact: true })), `${variante.nome}: a chave para digitar, em grupos de quatro`);
  conferir(await page.getByLabel('Código de verificação').getAttribute('placeholder') === '000 000', `${variante.nome}: o código com o exemplo "000 000"`);
  conferir(await visivel(page.getByText('O código muda a cada 30 segundos.', { exact: true })), `${variante.nome}: a ajuda do código`);
  conferir(await page.getByLabel('Código de verificação').getAttribute('aria-describedby') === 'ajuda-codigo', `${variante.nome}: a ajuda ligada ao campo`);
  conferir(await page.waitForFunction(() => document.activeElement?.getAttribute('name') === 'codigo', null, { timeout: 3000 }).then(() => true, () => false), `${variante.nome}: foco no código depois do "Começar"`);
  await inspecionar(page, '007-configurar-segundo-fator', variante);
  // Reconferência da 0019 (PEND-227, N3): "Copiar chave" ao lado da chave a partir de 768 px (quadros 73:10009 e 73:10182), abaixo a 360.
  const caixaDaChave = await page.locator('#chave-do-fator').boundingBox();
  const caixaDoCopiar = await page.getByRole('button', { name: 'Copiar chave' }).boundingBox();
  const copiarAoLado = Boolean(caixaDaChave && caixaDoCopiar) && caixaDoCopiar.x > caixaDaChave.x + caixaDaChave.width - 1
    && Math.abs((caixaDaChave.y + caixaDaChave.height / 2) - (caixaDoCopiar.y + caixaDoCopiar.height / 2)) < 8;
  conferir(copiarAoLado === (variante.largura >= 768), `${variante.nome}: "Copiar chave" ${variante.largura >= 768 ? 'ao lado da' : 'abaixo da'} chave`);
  // Entre 768 e 1279 px a chave e o botão dividem a linha: a chave quebra (overflow-wrap) e nada rola de lado.
  if (variante.largura === 1280 && variante.tema === 'light') {
    for (const largura of [768, 1024]) {
      await page.setViewportSize({ width: largura, height: 900 });
      const semRolagem = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      conferir(semRolagem, `${variante.nome}: TELA-007 com a chave sem rolagem lateral a ${largura} px`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await page.getByRole('button', { name: 'Copiar chave' }).click();
  conferir(await visivel(page.getByText('Chave copiada.')), `${variante.nome}: a chave vai para a área de transferência`);
  await page.getByLabel('Código de verificação').fill('000000');
  await page.getByRole('button', { name: 'Ativar verificação em duas etapas' }).click();
  conferir(await visivel(page.getByText('Código incorreto ou vencido. Digite o código que aparece agora no aplicativo.')), `${variante.nome}: código errado no cadastro`);
  // PEND-227, N4: o código digitado fica no campo depois do erro (quadros 73:10182 e 73:10274).
  conferir(await page.getByLabel('Código de verificação').inputValue() === '000000', `${variante.nome}: o código digitado fica depois do erro`);
  conferir(await page.getByLabel('Código de verificação').getAttribute('aria-describedby') === 'erro-codigo ajuda-codigo' && await focoEm(page, 'codigo'), `${variante.nome}: erro do cadastro ligado ao campo, com o foco`);
  await inspecionar(page, '007-configurar-segundo-fator-erro', variante);
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Ativar verificação em duas etapas' }).click();
  await page.waitForURL(`${APP}/portais/ti`);
  conferir(await visivel(page.getByRole('heading', { level: 1, name: 'Olá, Ana. Como podemos ajudar?' })), `${variante.nome}: fator cadastrado abre o portal em aal2`);
  conferir(supabase.fatoresRegistrados() === 1, `${variante.nome}: o cadastro do fator foi para a trilha, com o aviso (achado 5)`);
  await contexto.close();

  // Revisão da 0019, achado 1 (a sonda da Letícia): com a sessão do link do convite,
  // recente, de 20 minutos ou de 30 dias, /trocar-senha e /redefinir-senha mandam ao
  // aceite; nenhuma senha é gravada sem a política.
  if (variante.largura === 1280 && variante.tema === 'light') {
    const agoraS = Math.floor(Date.now() / 1000);
    for (const [nome, desde] of [['recente', agoraS], ['de 20 minutos', agoraS - 20 * 60], ['de 30 dias', agoraS - 30 * 86_400]]) {
      supabase.reiniciar();
      const c = await navegador.newContext();
      await c.addCookies([{ ...supabase.cookiePara(LETICIA, 'aal1', 'invite', desde), url: APP }]);
      for (const pagina of ['/trocar-senha', '/redefinir-senha']) { // scan-secrets:allow (caminhos de tela)
        const r = await c.request.get(`${APP}${pagina}`, { maxRedirects: 0 });
        conferir(r.status() === 307 && r.headers().location === '/aceitar-convite', `${variante.nome}: convite ${nome} em ${pagina} vai ao aceite (${r.status()} ${r.headers().location})`);
      }
      const p = await c.newPage();
      await p.goto(`${APP}/trocar-senha`);
      conferir(new URL(p.url()).pathname === '/aceitar-convite' && await p.getByLabel('Nova senha').count() === 0, `${variante.nome}: convite ${nome} não vê o formulário da troca (${p.url()})`);
      conferir(supabase.trocaPendente(LETICIA) === true && supabase.aceites() === 0, `${variante.nome}: convite ${nome}: nada gravado`);
      await c.close();
    }
    supabase.reiniciar();
  }

  // RF-G11: Rita tem o segundo fator exigido e nenhum fator; não fica presa.
  contexto = await contextoSemSessao(navegador, variante);
  page = await contexto.newPage();
  page.on('pageerror', (e) => erros.push(String(e)));
  await abrir(page, '/entrar');
  await page.getByLabel('E-mail').fill(EMAILS.rita);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/configurar-segundo-fator`);
  conferir(await visivel(page.getByText('A sua empresa exige um segundo fator para o seu acesso.', { exact: false })), `${variante.nome}: MFA exigido sem fator leva ao cadastro`);
  await abrir(page, '/confirmar-segundo-fator');
  conferir(new URL(page.url()).pathname === '/configurar-segundo-fator', `${variante.nome}: a confirmação sem fator manda ao cadastro (${page.url()})`);
  await page.getByRole('button', { name: 'Sair e voltar para o login' }).click();
  await page.waitForURL(`${APP}/entrar`);
  await contexto.close();

  conferir(erros.length === 0, `${variante.nome}: nenhum erro de JavaScript no convite e no cadastro (${erros.join(' | ')})`);
}

/**
 * Limites da spec 0019 (RF-G12 e RF-G13), uma vez, no fim: 100 falhas pelo
 * mesmo IP bloqueiam até a senha certa (revisão da 0019, achado 3); a rajada
 * paralela não passa das vagas (achado 2); 10 códigos errados bloqueiam o
 * 11º, mesmo certo. O IP vem do cabeçalho que a Vercel grava (o falso não
 * é a Vercel: fora dela o cabeçalho é do cliente, ver lib/seguranca/ip.ts).
 */
async function limitesDeEntrada(navegador) {
  escrever('\n== limites de entrada ==');
  const variante = { nome: 'limites', largura: 1280, tema: 'light' };
  const comIp = async (ip) => {
    const c = await navegador.newContext({ extraHTTPHeaders: { 'x-vercel-forwarded-for': ip } });
    await c.addInitScript(() => {
      window.__violacoesCsp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__violacoesCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    return c;
  };
  // 98 falhas já registradas para o IP (semente direta no banco); a 99ª e a 100ª pela tela.
  psqlDoLimite("insert into public.eventos_limite (chave) select 'login_falha_ip:198.51.100.77' from generate_series(1, 98)");
  let contexto = await comIp('198.51.100.77');
  let page = await contexto.newPage();
  await abrir(page, '/entrar');
  for (let i = 0; i < 2; i += 1) {
    await page.getByLabel('E-mail').fill(`limite${i}\u0040e2e.invalid`);
    await page.getByLabel('Senha').fill('senha errada de propósito');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await page.getByText('E-mail ou senha não conferem', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Fechar o aviso' }).click();
  }
  await page.getByLabel('E-mail').fill(EMAILS.carla);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  conferir(await visivel(page.getByText('Muitas tentativas. Tente de novo em 15 minutos.')), 'limites: 100 falhas pelo mesmo IP bloqueiam até a senha certa');
  await contexto.close();

  // Achado 2: rajada paralela pelo mesmo IP, com 5 vagas, não passa do limite (a reserva é feita antes do Auth).
  psqlDoLimite("insert into public.eventos_limite (chave) select 'login_falha_ip:198.51.100.79' from generate_series(1, 95)");
  contexto = await comIp('198.51.100.79');
  const paginas = await Promise.all(Array.from({ length: 12 }, () => contexto.newPage()));
  await Promise.all(paginas.map((p) => abrir(p, '/entrar')));
  await Promise.all(paginas.map(async (p, i) => {
    await p.getByLabel('E-mail').fill(`rajada${i}\u0040e2e.invalid`);
    await p.getByLabel('Senha').fill('senha errada de propósito');
  }));
  await Promise.all(paginas.map((p) => p.getByRole('button', { name: 'Entrar' }).click()));
  let barradas = 0;
  for (const p of paginas) {
    await p.getByText(/E-mail ou senha não conferem|Muitas tentativas/).first().waitFor();
    if (await p.getByText('Muitas tentativas. Tente de novo em 15 minutos.').count()) barradas += 1;
  }
  conferir(barradas === 7, `limites: na rajada de 12 com 5 vagas, 7 barradas (${barradas})`);
  await contexto.close();
  contexto = await comIp('198.51.100.78');
  page = await contexto.newPage();
  await abrir(page, '/entrar');
  await page.getByLabel('E-mail').fill(EMAILS.marcos);
  await page.getByLabel('Senha').fill(SENHA_E2E);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(`${APP}/confirmar-segundo-fator`);
  conferir(true, 'limites: outro IP entra');
  for (let i = 0; i < 10; i += 1) {
    await page.getByLabel('Código de verificação').fill('000000');
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/confirmar-segundo-fator'),
      page.getByRole('button', { name: 'Confirmar' }).click(),
    ]);
    const erro = page.locator('#erro-codigo');
    await erro.waitFor();
    const texto = await erro.textContent();
    if (!texto.includes('Código incorreto ou vencido.')) {
      conferir(false, `limites: o código errado ${i + 1} deveria ser só recusado (${texto})`);
      break;
    }
  }
  await page.getByLabel('Código de verificação').fill(CODIGO_TOTP_E2E);
  await page.getByRole('button', { name: 'Confirmar' }).click();
  conferir(await visivel(page.getByText('Muitas tentativas. Espere 15 minutos e digite o código que aparece agora no aplicativo.')), 'limites: o 11º código, mesmo certo, é recusado');
  conferir(new URL(page.url()).pathname === '/confirmar-segundo-fator', `limites: continua na confirmação (${page.url()})`);
  await inspecionar(page, '002-segundo-fator-limite', variante);
  await contexto.close();
}

async function semSessao(navegador, supabase) {
  const contexto = await navegador.newContext();
  const page = await contexto.newPage();
  await page.goto(`${APP}/portais/ti`);
  conferir(new URL(page.url()).pathname === '/entrar', `sem sessão vai para /entrar (${page.url()})`);
  const politica = await page.goto(`${APP}/politica-de-privacidade`);
  conferir(politica.status() === 200 && await visivel(page.getByRole('heading', { level: 1, name: 'Política de privacidade' })), `sem sessão abre a política de privacidade (${politica.status()})`);
  // Spec 0034, seção 19 (CT-AD31): a empresa e o encarregado da instalação, com o e-mail como link.
  conferir(await visivel(page.getByText('Quem trata os seus dados neste portal é Rocket Serviços.')), 'a política mostra a empresa');
  const email = page.getByRole('link', { name: 'dpo\u0040rocket.example' });
  conferir(await visivel(email) && (await email.getAttribute('href')) === 'mailto:dpo\u0040rocket.example' && await visivel(page.getByText('encarregado de dados: Joana Prado', { exact: false })), 'a política mostra o encarregado com o mailto');
  supabase.definirInstalacao({ nome_empresa: 'Empresa não configurada', dpo_nome: null, dpo_email: null });
  await page.goto(`${APP}/politica-de-privacidade`);
  conferir(await page.getByText('Quem trata os seus dados').count() === 0 && await visivel(page.getByText('encarregado de dados da sua empresa', { exact: false })), 'sem identificação, a política volta ao texto genérico');
  supabase.reiniciar();
  await contexto.close();
}

/**
 * Achado 1 (revisão da spec 0018): sonda HTTP, sem seguir o redirecionamento,
 * das páginas que mandam para a volta. Com a sessão da Carla (sem troca
 * pendente e sem segundo fator), `/trocar-senha` e `/confirmar-segundo-fator`
 * redirecionam na hora: a volta normalizada para `//host` precisa virar `/`.
 */
async function sondaDaVolta(navegador, supabase) {
  const contexto = await navegador.newContext();
  await contexto.addCookies([{ ...supabase.cookieDeSessao(), url: APP }]);
  const ataques = ['/.//evil.example/x', '/a/..//evil.example', '/%2e%2e//evil.example', '/a/.%2e//evil.example', '/..///evil.example', '/%2F%2Fevil.example', '/\\evil.example', '/entrar/'];
  for (const pagina of ['/trocar-senha', '/confirmar-segundo-fator']) { // scan-secrets:allow (caminhos de tela)
    for (const ataque of ataques) {
      const r = await contexto.request.get(`${APP}${pagina}?voltar=${encodeURIComponent(ataque)}`, { maxRedirects: 0 });
      const destino = r.headers().location ?? '';
      conferir(r.status() === 307 && destino === '/', `${pagina} com a volta ${ataque} vai ao início (${r.status()} ${destino})`);
    }
    const bom = await contexto.request.get(`${APP}${pagina}?voltar=${encodeURIComponent('/portais/ti/carrinho')}`, { maxRedirects: 0 });
    conferir(bom.status() === 307 && bom.headers().location === '/portais/ti/carrinho', `${pagina} com a volta interna vai a ela (${bom.headers().location})`);
  }
  // Modo reconfirmar (spec 0021, RF-D21; R020B-11): sem fator, vai ao cadastro sem levar a volta atacada.
  for (const ataque of ataques) {
    const r = await contexto.request.get(`${APP}/confirmar-segundo-fator?voltar=${encodeURIComponent(ataque)}&reconfirmar=1`, { maxRedirects: 0 });
    const destino = r.headers().location ?? '';
    const alvo = new URL(destino, APP);
    conferir(r.status() === 307 && alvo.origin === new URL(APP).origin && alvo.pathname === '/configurar-segundo-fator' && !/evil/.test(decodeURIComponent(destino)),
      `reconfirmar sem fator com a volta ${ataque} vai ao cadastro sem ela (${r.status()} ${destino})`);
  }
  await contexto.close();
  // Com o código de agora há pouco, reconfirmado=1 vai à volta saneada: o ataque cai no início.
  const recente = await navegador.newContext();
  await recente.addCookies([{ ...supabase.cookiePara(RENATA, 'aal2', 'totp', Math.floor(Date.now() / 1000)), url: APP }]);
  for (const ataque of ataques) {
    const r = await recente.request.get(`${APP}/confirmar-segundo-fator?voltar=${encodeURIComponent(ataque)}&reconfirmar=1`, { maxRedirects: 0 });
    const destino = r.headers().location ?? '';
    conferir(r.status() === 307 && destino === '/?reconfirmado=1', `reconfirmado com a volta ${ataque} vai ao início (${r.status()} ${destino})`);
  }
  const bom = await recente.request.get(`${APP}/confirmar-segundo-fator?voltar=${encodeURIComponent('/administracao/usuarios')}&reconfirmar=1`, { maxRedirects: 0 });
  conferir(bom.status() === 307 && bom.headers().location === '/administracao/usuarios?reconfirmado=1', `reconfirmado com a volta interna vai a ela (${bom.headers().location})`);
  await recente.close();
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
  const pararPostgres = subirPostgresDoLimite();
  const supabase = await subirSupabaseFalso(PORTA_SUPABASE);
  let app;
  try {
    if (!process.env.E2E_SEM_BUILD) {
      await rodar('npx', ['next', 'build']);
      guardarPortasDoBuild(PORTAS);
    }
    // O log do servidor (inclusive os erros simulados) vai para um arquivo ao lado das capturas.
    const log = openSync(join(CAPTURAS, 'next-start.log'), 'w');
    // `-H localhost`, não 127.0.0.1: o NextURL do proxy troca 127.0.0.1 por
    // localhost, e com o servidor em 127.0.0.1 toda reescrita do proxy (o 404
    // da administração, a manutenção) parecia externa ("Failed to proxy").
    // Em produção o host do proxy é o do próprio domínio (R020B-01).
    app = spawn('npx', ['next', 'start', '-p', String(PORTA_APP), '-H', 'localhost'], { stdio: ['ignore', log, log], env: { ...process.env, ...AMBIENTE }, detached: true });
    await esperarApp();
    const navegador = await chromium.launch();
    // Spec 0021 (CT-D10): as telas de pessoas da administração, em 1280, 360 e 320, claro e escuro.
    const auxiliares = { APP, conferir, visivel, inspecionar, escrever, focoNoTitulo };
    // Spec 0025 (CT-O10): a terceira leva do portal, em 1280 e 360, claro e escuro.
    const portal0025 = async () => {
      for (const nome of ['1280-claro', '1280-escuro', '360-claro', '360-escuro']) {
        await percorrerPortalSolicitante(navegador, supabase, { nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }, auxiliares);
      }
    };
    // Spec 0028 (CT-RA09 e CT-RA15): a central de aprovações, em 1280 e 360, claro e escuro.
    const aprovacoes = async () => {
      for (const nome of ['1280-claro', '1280-escuro', '360-claro', '360-escuro']) {
        await percorrerAprovacoes(navegador, supabase, { nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }, auxiliares);
      }
    };
    // Spec 0030 (fase A): perfil, preferências e meus dados, em 1280, 360 e 320, claro e escuro.
    const conta = async () => {
      for (const nome of ['1280-claro', '1280-escuro', '360-claro', '360-escuro', '320-claro', '320-escuro']) {
        await percorrerConta(navegador, supabase, { nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }, auxiliares);
      }
    };
    // Spec 0030, fase B: a segurança da conta (TELA-026), em 1280 e 360, claro e escuro.
    const contaSeguranca = async () => {
      for (const nome of ['1280-claro', '1280-escuro', '360-claro', '360-escuro']) {
        await percorrerContaSeguranca(navegador, supabase, { nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }, auxiliares);
      }
    };
    // Spec 0030, fase C: o sino (TELA-114); os fluxos só na primeira variante.
    const sino = async () => {
      for (const [i, nome] of ['1280-claro', '1280-escuro', '360-claro', '320-escuro'].entries()) {
        await percorrerSino(navegador, supabase, { nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }, auxiliares, i === 0);
      }
    };
    // Spec 0034, entrega A (CT-AD20, 24 e 26): os fluxos só na primeira variante.
    const admGoLive = async () => {
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdmGoLive(navegador, supabase, variante, auxiliares, i === 0);
    };
    // Spec 0033, parte 3 (TELA-218 a 220): os fluxos só na primeira variante.
    const admProcesso = async () => {
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdmSla(navegador, supabase, variante, auxiliares, i === 0);
    };
    const admCatalogo = async () => {
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdmCatalogo(navegador, supabase, variante, auxiliares, i === 0);
    };
    const admEstrutura = async () => {
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdmEstrutura(navegador, supabase, variante, auxiliares, i === 0);
    };
    const admNotificacoes = async () => {
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdmNotificacoes(navegador, supabase, variante, auxiliares, i === 0);
    };
    const administracao = async () => {
      await sondaDoAdministracao404(navegador, supabase, auxiliares);
      await sondaDoMatcher(supabase, auxiliares);
      await sondaInversaDaReautenticacao(navegador, supabase, auxiliares);
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro', '320-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAdministracao(navegador, supabase, variante, auxiliares, i === 0);
    };
    // Spec 0023 (CT-Q10 a CT-Q15, CT-Q17, CT-Q18): o console do atendimento, em 1280 e 360, claro e escuro.
    const atendimento = async () => {
      await sondaDoAtendimento(navegador, supabase, auxiliares);
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerAtendimento(navegador, supabase, variante, auxiliares, i === 0);
    };
    // Spec 0026 (CT-MU10 a CT-MU18): as telas de mudança, em 1280, 360 e 320, claro e escuro.
    const mudancas = async () => {
      await sondaDasMudancas(navegador, supabase, auxiliares);
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro', '320-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerMudancas(navegador, supabase, variante, auxiliares, i === 0);
    };
    // Spec 0029 (fase A): a base de conhecimento, em 1280, 360 e 320, claro e escuro.
    const conhecimento = async () => {
      await sondaDaBase(navegador, supabase, auxiliares);
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro', '320-claro', '320-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerBase(navegador, supabase, variante, auxiliares, i === 0);
    };
    // Spec 0027: problemas e configuração de mudanças, em 1280 e 360, claro e escuro.
    const problemas = async () => {
      await sondaDosProblemas(navegador, supabase, auxiliares);
      const variantes = ['1280-claro', '1280-escuro', '360-claro', '360-escuro']
        .map((nome) => ({ nome, largura: Number(nome.split('-')[0]), tema: nome.endsWith('claro') ? 'light' : 'dark' }));
      for (const [i, variante] of variantes.entries()) await percorrerProblemas(navegador, supabase, variante, auxiliares, i === 0);
    };
    try {
      if (process.env.E2E_SO_ADM_GOLIVE) {
        await admGoLive();
      } else if (process.env.E2E_SO_ADM_PROCESSO) {
        await admProcesso();
      } else if (process.env.E2E_SO_ADM_CATALOGO) {
        await admCatalogo();
      } else if (process.env.E2E_SO_ADM_ESTRUTURA) {
        await admEstrutura();
      } else if (process.env.E2E_SO_ADM_NOTIFICACOES) {
        await admNotificacoes();
      } else if (process.env.E2E_SO_ADMINISTRACAO) {
        await administracao();
      } else if (process.env.E2E_SO_ATENDIMENTO) {
        await atendimento();
      } else if (process.env.E2E_SO_MUDANCAS) {
        await mudancas();
      } else if (process.env.E2E_SO_CONHECIMENTO) {
        await conhecimento();
      } else if (process.env.E2E_SO_PORTAL_0025) {
        await portal0025();
      } else if (process.env.E2E_SO_PROBLEMAS) {
        await problemas();
      } else if (process.env.E2E_SO_APROVACOES) {
        await aprovacoes();
      } else if (process.env.E2E_SO_CONTA) {
        await conta();
        await contaSeguranca();
        await sino();
      } else {
        await semSessao(navegador, supabase);
        await sondaDaVolta(navegador, supabase);
        await temaPorCookie(navegador, supabase);
        for (const variante of [
          { nome: '1280-claro', largura: 1280, tema: 'light' },
          { nome: '1280-escuro', largura: 1280, tema: 'dark' },
          { nome: '360-claro', largura: 360, tema: 'light' },
          { nome: '360-escuro', largura: 360, tema: 'dark' },
        ]) {
          await percorrerEntrada(navegador, supabase, variante);
          await percorrerConvite(navegador, supabase, variante);
          await percorrer(navegador, supabase, variante);
        }
        // Spec 0019: as telas novas também em 320 px.
        for (const variante of [
          { nome: '320-claro', largura: 320, tema: 'light' },
          { nome: '320-escuro', largura: 320, tema: 'dark' },
        ]) {
          await percorrerConvite(navegador, supabase, variante);
        }
        await portal0025();
        await aprovacoes();
        await conta();
        await contaSeguranca();
        await sino();
        await administracao();
        await admGoLive();
        await admProcesso();
        await admCatalogo();
        await admEstrutura();
        await admNotificacoes();
        await atendimento();
        await mudancas();
        await conhecimento();
        await problemas();
        // Por último: o bloqueio do código dura 15 minutos para o Marcos.
        await limitesDeEntrada(navegador);
      }
    } finally {
      await navegador.close();
    }
  } finally {
    if (app) process.kill(-app.pid, 'SIGTERM');
    await supabase.fechar();
    pararPostgres();
  }
  escrever(`\n${verificacoes} verificações, ${falhas.length} falha(s). Capturas em ${CAPTURAS}.`);
  if (falhas.length > 0) process.exit(1);
}

principal().catch((e) => {
  escrever(String(e?.stack ?? e));
  process.exit(1);
});
