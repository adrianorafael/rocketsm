// Supabase falso para o e2e das telas do portal (spec 0015, CT-T08).
//
// Atende, num servidor HTTP local, só o que as telas do portal e de entrada pedem:
//   - /auth/v1/.well-known/jwks.json com uma chave ES256 gerada a cada execução,
//     para o getClaims() conferir a assinatura do token como num projeto real;
//   - o mínimo do Auth das telas de entrada (spec 0018): token por senha e por
//     renovação, /user (fatores e troca de senha), desafio e verificação do
//     TOTP, /recover, /verify do link de recuperação e /logout;
//   - o do convite e do cadastro do fator (spec 0019): /verify do link de
//     convite (`invite` no `amr`), POST /factors (cadastro), DELETE
//     /factors/<id>, desafio e verificação de qualquer fator da pessoa;
//   - /rest/v1/rpc/<nome> para minha_autorizacao, portal_por_slug,
//     formulario_do_item, disponibilidade_carrinho, submeter_carrinho,
//     ler_meu_convite, registrar_aceite_da_politica e (revisão da 0019)
//     registrar_segundo_fator_cadastrado e (reconferência) registrar_teto_do_segundo_fator;
//   - /rest/v1/<tabela> para as leituras e escritas da Data API.
// Os formatos seguem os esquemas Zod de lib/dados (catalogo.ts, portal.ts,
// autenticacao.ts): um formato errado aqui derruba a página, como faria no banco.
// Não é o banco: RLS, gatilhos e RPCs reais ficam com o ensaio (qa/banco) e,
// no projeto hospedado, com o CT-T09 (a verificar).
import { createServer } from 'node:http';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import {
  estadoDaAdministracao, gravarDadosPorOutraSessao, mudarPapeisPorOutraSessao, pessoasDaAdministracao, rpcsDaAdministracao,
} from './administracao-falso.mjs';
import {
  assumirPorOutraSessao, estadoDoAtendimento, mudarItemDoPedido, mudarPorOutraSessao, perfisDoAtendimento, perfisPorNome, pessoasDoAtendimento, registroDoFalso, rpcsDoAtendimento, tabelasDaB2, tabelasDoAtendimento,
} from './atendimento-falso.mjs';
import { estadoDaBase, rpcsDaBase } from './conhecimento-falso.mjs';
import {
  estadoDasMudancas, mudancaDoFalso, mudarMudancaPorOutraSessao, pessoasDasMudancas, rpcsDasMudancas, tabelasDasMudancas, tarefaDoFalso,
} from './mudancas-falso.mjs';
import {
  estadoDoPortalSolicitante, LOTE_DEMO_E2E, REGISTROS_DE_DEMONSTRACAO, rpcsDoPortalSolicitante, tabelasDoPortalSolicitante,
} from './portal-solicitante-falso.mjs';
import { estadoDasAprovacoes, rpcsDasAprovacoes } from './aprovacoes-falso.mjs';
import { estadoDaConta, rpcsDaConta } from './conta-falso.mjs';
import { estadoDaContaSeguranca, rpcsDaContaSeguranca } from './conta-seguranca-falso.mjs';
import { estadoDoSino, rpcsDoSino } from './sino-falso.mjs';
import { estadoDoGoLive, rpcsDoGoLive, tabelasDoGoLive } from './adm-golive-falso.mjs';
import { estadoDoSla, rpcsDoSla } from './adm-sla-falso.mjs';
import { estadoDoCatalogo, rpcsDoCatalogo } from './catalogo-administracao-falso.mjs';
import { estadoDaEstrutura, rpcsDaEstrutura } from './adm-estrutura-falso.mjs';
import { estadoDasNotificacoes, rpcsDasNotificacoes } from './adm-notificacoes-falso.mjs';
import { estadoDosProblemas, rpcsDosProblemas, tabelasDosProblemas } from './problemas-falso.mjs';

export const USUARIO = 'e2e00000-0000-4000-8000-000000000001';
const PERFIL = { nome: 'Carla Mendes', nome_exibicao: null };

// Pessoas das telas de entrada (spec 0018). Senhas e código fictícios, só deste falso.
export const SENHA_E2E = 'senha de teste do e2e'; // scan-secrets:allow (fictícia, só no Supabase falso)
export const CODIGO_TOTP_E2E = '123456';
export const LINK_DE_RECUPERACAO_E2E = 'e2e-recuperacao';
/**
 * Link válido cuja sessão traz o `recovery` no `amr` com 20 minutos de idade
 * (revisão da spec 0018, achado 5): a troca dá sessão, mas não de recuperação recente.
 */
export const LINK_DE_RECUPERACAO_ANTIGO_E2E = 'e2e-recuperacao-antiga';
/** Links do convite (spec 0019): o da Letícia (TELA-005) e o da primeira administradora (TELA-006). */
export const LINK_DE_CONVITE_E2E = 'e2e-convite';
export const LINK_DO_PRIMEIRO_ADMIN_E2E = 'e2e-primeiro-admin';
/** Chave TOTP que o cadastro devolve (base32, fictícia). */
export const CHAVE_TOTP_E2E = 'JBSWY3DPEHPK3PXPJBSWY3DP';
export const LETICIA = 'e2e00000-0000-4000-8000-000000000004';
const ANA = 'e2e00000-0000-4000-8000-000000000005';
// `mfa`: segundo fator exigido; `fator`: já tem um TOTP verificado (spec 0019: Ana e Rita, exigido e sem fator).
const PESSOAS = {
  [USUARIO]: { email: 'carla\u0040e2e.invalid', perfil: PERFIL, mfa: false, fator: false, origem: 'manual' },
  'e2e00000-0000-4000-8000-000000000002': { email: 'marcos\u0040e2e.invalid', perfil: { nome: 'Marcos Oliveira', nome_exibicao: null }, mfa: true, fator: true, origem: 'manual' },
  'e2e00000-0000-4000-8000-000000000003': { email: 'pedro\u0040e2e.invalid', perfil: { nome: 'Pedro Lima', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', trocaPendente: true },
  [LETICIA]: { email: 'leticia\u0040e2e.invalid', perfil: { nome: 'Letícia Souza', nome_exibicao: null }, mfa: false, fator: false, origem: 'convite', trocaPendente: true },
  [ANA]: { email: 'ana\u0040e2e.invalid', perfil: { nome: 'Ana Ribeiro', nome_exibicao: null }, mfa: true, fator: false, origem: 'seed', trocaPendente: true, papeis: ['solicitante', 'administrador'] },
  'e2e00000-0000-4000-8000-000000000006': { email: 'rita\u0040e2e.invalid', perfil: { nome: 'Rita Alves', nome_exibicao: null }, mfa: true, fator: false, origem: 'manual' },
  // Spec 0021: Renata e Bruno (administradores, fator de 30 dias e de 1 hora), Rafael (agente) e Patrícia (auditora).
  ...pessoasDaAdministracao(),
  // Spec 0023: Rafaela e Joana (Service Desk N1) e Otávio (Infraestrutura), do console do atendimento.
  ...pessoasDoAtendimento(),
  // Spec 0026: Juliana, gestora de mudanças sem grupo.
  ...pessoasDasMudancas(),
};
export const EMAILS = Object.fromEntries(Object.values(PESSOAS).map((p) => [p.perfil.nome.split(' ')[0].toLowerCase(), JSON.parse(`"${p.email}"`)]));

const PORTAIS = {
  ti: { id: 1, slug: 'ti', nome: 'Portal de TI', descricao: null, publico: false, texto_boas_vindas: null, cor_primaria: null, cor_secundaria: null },
  lento: { id: 2, slug: 'lento', nome: 'Portal de TI', descricao: null, publico: false, texto_boas_vindas: null, cor_primaria: null, cor_secundaria: null },
  vazio: { id: 3, slug: 'vazio', nome: 'Portal de RH', descricao: null, publico: false, texto_boas_vindas: null, cor_primaria: null, cor_secundaria: null },
};

const CATEGORIAS = [
  { id: 1, portal_id: 1, nome: 'Acessos e permissões', descricao: 'Sistemas, pastas e perfis.', icone: 'key-round', ordem: 1, ativo: true },
  { id: 2, portal_id: 1, nome: 'Equipamentos', descricao: 'Notebook, monitor e periféricos.', icone: 'laptop', ordem: 2, ativo: true },
  { id: 3, portal_id: 1, nome: 'Programas', descricao: null, icone: 'package', ordem: 3, ativo: true },
  { id: 4, portal_id: 1, nome: 'Sem itens', descricao: null, icone: null, ordem: 4, ativo: true },
];
const ITENS = [
  { id: 10, nome: 'Acesso ao sistema financeiro', descricao_curta: 'Perfil de consulta ou de lançamento.', categoria_id: 1 },
  { id: 11, nome: 'Notebook', descricao_curta: 'Para quem chega ou troca de equipamento.', categoria_id: 2 },
  { id: 12, nome: 'Monitor adicional', descricao_curta: null, categoria_id: 2 },
  { id: 13, nome: 'Licença de programa de desenho', descricao_curta: null, categoria_id: 3 },
  // PEND-167: informação que o portal não coleta, sempre (14) e só com a condição (15).
  { id: 14, nome: 'Acesso a pasta de rede', descricao_curta: null, categoria_id: 3 },
  { id: 15, nome: 'Cópia de arquivos', descricao_curta: null, categoria_id: 3 },
];
const PRAZO = { minutos: 1440, minutos_por_dia: 480, vinte_quatro_sete: false };

const DEFINICAO_ACESSO = [
  {
    nome_tecnico: 'perfil', rotulo: 'Perfil de acesso', tipo: 'escolha_unica', obrigatoria: true,
    opcoes: [{ valor: 'consulta', rotulo: 'Consulta' }, { valor: 'lancamento', rotulo: 'Lançamento' }],
  },
  { nome_tecnico: 'centro_de_custo', rotulo: 'Centro de custo', tipo: 'numero', obrigatoria: true },
  { nome_tecnico: 'justificativa', rotulo: 'Justificativa', tipo: 'texto_longo', obrigatoria: true, validacao: { max_caracteres: 500 } },
  { nome_tecnico: 'urgente', rotulo: 'É urgente', tipo: 'sim_nao' },
  {
    nome_tecnico: 'motivo_da_urgencia', rotulo: 'Motivo da urgência', tipo: 'texto',
    condicao_visibilidade: [{ variavel: 'urgente', operador: 'igual', valor: true }],
    obrigatoria_quando: [{ variavel: 'urgente', operador: 'igual', valor: true }],
  },
];

const DEFINICOES = {
  10: DEFINICAO_ACESSO,
  14: [{ nome_tecnico: 'grupo_dono', rotulo: 'Grupo dono da pasta', tipo: 'grupo', obrigatoria: true }],
  15: [
    { nome_tecnico: 'de_outra_pessoa', rotulo: 'Os arquivos são de outra pessoa', tipo: 'sim_nao' },
    {
      nome_tecnico: 'dona', rotulo: 'Pessoa dona dos arquivos', tipo: 'usuario',
      condicao_visibilidade: [{ variavel: 'de_outra_pessoa', operador: 'igual', valor: true }],
      obrigatoria_quando: [{ variavel: 'de_outra_pessoa', operador: 'igual', valor: true }],
    },
  ],
};

function formulario(id) {
  const item = ITENS.find((i) => i.id === id);
  if (!item) return null;
  return {
    id, nome: item.nome, descricao_curta: item.descricao_curta,
    descricao: id === 10 ? 'Libera o acesso ao sistema financeiro no perfil escolhido. O gestor do centro de custo aprova.' : null,
    por_pessoa: false, aceita_outra_pessoa: false, quantidade_maxima: 1,
    versao_formulario_id: id * 100, versao: 1,
    definicao: DEFINICOES[id] ?? [],
    pode_solicitar: id !== 13,
    prazo: id === 13 ? null : PRAZO,
    hoje: '2026-12-11',
  };
}

const ESTADO_INICIAL = () => ({
  // Troca de senha pendente por pessoa; a conclusão no banco zera (spec 0003, RN-508).
  trocaPendente: Object.fromEntries(Object.entries(PESSOAS).map(([id, p]) => [id, Boolean(p.trocaPendente)])),
  // Fatores por pessoa (spec 0019): o cadastro acrescenta um não verificado; a verificação o marca.
  fatores: Object.fromEntries(Object.entries(PESSOAS).map(([id, p]) => [id, p.fator ? [{ id: 'f1', status: 'verified', criado_em: p.fatorDesde ?? '2026-12-01T00:00:00Z' }] : []])),
  // Spec 0021: a lista de pessoas da administração e o relógio dos fatores.
  adm: estadoDaAdministracao(),
  // Spec 0029: a base de conhecimento.
  base: estadoDaBase(),
  // Spec 0023: os registros do console.
  atd: estadoDoAtendimento(),
  // Spec 0034, seção 19: o que a política de privacidade lê de `instalacao` (só as colunas do grant).
  instalacao: { nome_empresa: 'Rocket Serviços', dpo_nome: 'Joana Prado', dpo_email: 'dpo\u0040rocket.example' },
  chg: estadoDasMudancas(),
  prb: estadoDosProblemas(),
  // Spec 0025: busca, base, relato, INC do solicitante e cancelamento do pedido.
  solicitante: estadoDoPortalSolicitante(),
  // Spec 0028: a central de aprovações, vazia até o e2e dela encher.
  aprovacoes: estadoDasAprovacoes(), conta: estadoDaConta(),
  golive: estadoDoGoLive(),
  sla: estadoDoSla(),
  catalogo: estadoDoCatalogo(),
  estrutura: estadoDaEstrutura(),
  notificacoes: estadoDasNotificacoes(),
  proximoFator: 1,
  aceites: 0,
  // Quem gravou o aceite (a conclusão do convite o exige, como o banco desde 20261218100100).
  aceitou: {},
  // Cadastros do fator registrados na trilha (revisão da 0019, achado 5).
  fatoresRegistrados: 0,
  // Spec 0030, fase B: a trilha da troca de senha.
  contaSeguranca: estadoDaContaSeguranca(),
  // Spec 0030 (fase C): os avisos do sino, vazios até o e2e do sino pôr.
  sino: estadoDoSino(),
  carrinho: null,
  linhas: [],
  proximaLinha: 500,
  pedidosEnviados: 0,
  falharProximoEnvio: false,
  // Minhas solicitações: leitura que falha (quadro 44:4465) ou demora (44:4190).
  falharSolicitacoes: false,
  atrasarSolicitacoes: false,
  tarefas: [
    { id: 9001, numero: 'REQ0001200', tipo: 'requisicao', estado: 'aberta', titulo: 'Acesso ao sistema financeiro e notebook', criado_em: '2026-12-08T13:00:00Z', pai_id: null, portal_id: 1 },
    { id: 9002, numero: 'RITM0002401', tipo: 'item_requisicao', estado: 'aguardando_aprovacao', titulo: 'Acesso ao sistema financeiro', criado_em: '2026-12-08T13:00:00Z', pai_id: 9001 },
    { id: 9003, numero: 'RITM0002402', tipo: 'item_requisicao', estado: 'em_atendimento', titulo: 'Notebook', criado_em: '2026-12-08T13:00:00Z', pai_id: 9001 },
    { id: 9004, numero: 'INC0000456', tipo: 'incidente', estado: 'em_atendimento', titulo: 'Impressora do 3º andar não imprime', criado_em: '2026-12-09T09:30:00Z', pai_id: null, portal_id: 1 },
    { id: 9005, numero: 'REQ0001100', tipo: 'requisicao', estado: 'concluida', titulo: 'Monitor adicional', criado_em: '2026-11-20T10:00:00Z', pai_id: null, portal_id: 1 },
    // Revisão da spec 0018, achado 8: REQ da Carla pedida em outro portal (não aparece nem abre em `ti`)
    // e REQ de outra pessoa que a RLS mostraria a um atendente (não abre em Minhas solicitações).
    { id: 9006, numero: 'REQ0001050', tipo: 'requisicao', estado: 'aberta', titulo: 'Pedido de outro portal', criado_em: '2026-11-10T10:00:00Z', pai_id: null, portal_id: 2 },
    { id: 9007, numero: 'REQ0001060', tipo: 'requisicao', estado: 'aberta', titulo: 'Pedido de outra pessoa', criado_em: '2026-11-11T10:00:00Z', pai_id: null, portal_id: 1, solicitante_id: 'e2e00000-0000-4000-8000-000000000002' },
  ],
});

/** Interpreta os filtros do PostgREST que as telas usam: eq, in, order e limit. */
function filtros(url) {
  const f = { eq: {}, in: {}, ilike: {}, limit: null, select: url.searchParams.get('select') ?? '*' };
  for (const [chave, valor] of url.searchParams) {
    if (['select', 'order', 'limit'].includes(chave)) continue;
    if (valor.startsWith('eq.')) f.eq[chave] = valor.slice(3);
    else if (valor.startsWith('in.(')) f.in[chave] = valor.slice(4, -1).split(',');
    else if (valor.startsWith('ilike.')) f.ilike[chave] = valor.slice(6);
  }
  if (url.searchParams.get('limit')) f.limit = Number(url.searchParams.get('limit'));
  return f;
}

const base64url = (b) => Buffer.from(b).toString('base64url');

/**
 * Sobe o Supabase falso.
 *
 * @param {number} porta
 * @returns {Promise<{ url: string, cookieDeSessao(): { name: string, value: string }, reiniciar(): void, falharProximoEnvio(): void, fechar(): Promise<void> }>}
 */
export async function subirSupabaseFalso(porta) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const kid = randomUUID();
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };
  let estado = ESTADO_INICIAL();

  // Chamadas ao /verify (o link do e-mail), para o e2e provar que o GET de /confirmar-acesso não gasta o link.
  let verificacoesDoLink = 0;

  function token(sub = USUARIO, aal = 'aal1', metodo = 'password', desde = Math.floor(Date.now() / 1000), sid = randomUUID(), vencidoHa = 0) {
    // `vencidoHa` (segundos) põe o token no passado, já vencido, para o proxy renovar (PEND-321).
    const agora = Math.floor(Date.now() / 1000) - (vencidoHa > 0 ? 6 * 3600 + vencidoHa : 0);
    const cabecalho = base64url(JSON.stringify({ alg: 'ES256', kid, typ: 'JWT' }));
    const corpo = base64url(JSON.stringify({
      sub, role: 'authenticated', aud: 'authenticated', aal,
      // Spec 0030: a troca de senha usa o `email` do token para conferir a senha atual.
      email: PESSOAS[sub] ? JSON.parse(`"${PESSOAS[sub].email}"`) : undefined,
      amr: [{ method: metodo, timestamp: desde }],
      iat: agora, exp: agora + 6 * 3600, session_id: sid,
    }));
    const assinatura = sign('sha256', Buffer.from(`${cabecalho}.${corpo}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
    return `${cabecalho}.${corpo}.${base64url(assinatura)}`;
  }

  // Renovação: o refresh token devolve a mesma identidade (sub, aal, método e o horário do método, como o Auth).
  const renovacoes = new Map();
  // Spec 0021: a sessão do Auth por `session_id` (como auth.sessions e auth.mfa_amr_claims): o `aal` e o
  // horário do `totp`, que o `verify` renova e a renovação do token não (a sonda inversa, R0021-03).
  const sessoes = new Map();
  let naoRenovarTotp = false;
  // Renovações pelo refresh token (PEND-321: a sonda inversa confere que o Auth falso atendeu a renovação;
  // o contador não diz se quem pediu foi o proxy ou a página, PEND-329).
  let renovacoesFeitas = 0;
  // Revisão R020B-03: o `verify` do fator fica parado até o e2e soltar, para a pessoa desistir no meio.
  let verifyParado = null;

  function usuarioDoAuth(sub) {
    return { id: sub, aud: 'authenticated', role: 'authenticated', email: JSON.parse(`"${PESSOAS[sub].email}"`), app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z',
      factors: estado.fatores[sub].map((f) => ({ id: f.id, factor_type: 'totp', status: f.status, friendly_name: `Autenticador ${f.id}`, created_at: f.criado_em, updated_at: f.criado_em })) };
  }

  function sessaoPara(sub, aal = 'aal1', metodo = 'password', desde = Math.floor(Date.now() / 1000), sid = randomUUID(), vencidoHa = 0) {
    const agora = Math.floor(Date.now() / 1000) - (vencidoHa > 0 ? 6 * 3600 + vencidoHa : 0);
    const renovacao = randomUUID();
    renovacoes.set(renovacao, { sub, aal, metodo, desde, sid });
    if (!sessoes.has(sid)) sessoes.set(sid, { sub, aal, totpEm: metodo === 'totp' ? desde : null });
    return { access_token: token(sub, aal, metodo, desde, sid, vencidoHa), token_type: 'bearer', expires_in: 6 * 3600, expires_at: agora + 6 * 3600, refresh_token: renovacao, user: usuarioDoAuth(sub) };
  }

  /** Os claims do token da requisição (o falso não confere a assinatura: quem confere é o getClaims do app). */
  function claimsDe(req) {
    const t = (req.headers.authorization ?? '').replace(/^Bearer /, '').split('.')[1];
    if (!t) return null;
    try {
      return JSON.parse(Buffer.from(t, 'base64url').toString());
    } catch {
      return null;
    }
  }

  /** O `sub` do token da requisição. */
  function subDe(req) {
    return claimsDe(req)?.sub ?? null;
  }

  const ERRO_AUTH = (status, codigo) => ({ status, corpo: { code: status, error_code: codigo, msg: codigo } });

  /** Rotas do Auth das telas de entrada. Devolve [status, corpo] ou null quando não é do Auth. */
  function auth(req, url, corpo) {
    const caminho = url.pathname.slice('/auth/v1'.length);
    const sub = subDe(req);
    if (req.method === 'POST' && caminho === '/token' && url.searchParams.get('grant_type') === 'password') {
      const id = Object.keys(PESSOAS).find((k) => JSON.parse(`"${PESSOAS[k].email}"`) === corpo.email);
      if (!id || corpo.password !== SENHA_E2E) throw ERRO_AUTH(400, 'invalid_credentials');
      return [200, sessaoPara(id)];
    }
    if (req.method === 'POST' && caminho === '/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const r = renovacoes.get(corpo.refresh_token);
      if (!r) throw ERRO_AUTH(400, 'refresh_token_not_found');
      renovacoesFeitas += 1;
      return [200, sessaoPara(r.sub, r.aal, r.metodo, r.desde, r.sid)];
    }
    if (caminho === '/user' && sub && PESSOAS[sub]) return [200, usuarioDoAuth(sub)];
    // Cadastro do fator (auth-js@2.120.0, `_enroll`: POST /factors; o pacote prefixa o qr_code com `data:`).
    if (req.method === 'POST' && caminho === '/factors' && sub && PESSOAS[sub]) {
      if (corpo.factor_type !== 'totp') throw ERRO_AUTH(422, 'validation_failed');
      const id = `fator-${estado.proximoFator++}`;
      estado.fatores[sub].push({ id, status: 'unverified', criado_em: new Date(Date.now() + estado.proximoFator).toISOString() });
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/><rect x="1" y="1" width="7" height="7"/><rect x="13" y="1" width="7" height="7"/><rect x="1" y="13" width="7" height="7"/></svg>';
      return [200, { id, type: 'totp', friendly_name: corpo.friendly_name, totp: { qr_code: svg, secret: CHAVE_TOTP_E2E, uri: `otpauth://totp/FeedSM?secret=${CHAVE_TOTP_E2E}` } }];
    }
    const fator = /^\/factors\/([\w-]+)(?:\/(challenge|verify))?$/.exec(caminho);
    if (fator && sub && PESSOAS[sub]) {
      const [, id, acao] = fator;
      const lista = estado.fatores[sub];
      const alvo = lista.find((f) => f.id === id);
      if (!alvo) throw ERRO_AUTH(404, 'mfa_factor_not_found');
      if (req.method === 'DELETE' && !acao) {
        estado.fatores[sub] = lista.filter((f) => f.id !== id);
        estado.adm.relogio[sub] = new Date().toISOString();
        return [200, { id }];
      }
      if (req.method === 'POST' && acao === 'challenge') return [200, { id: `desafio-${id}`, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 }];
      if (req.method === 'POST' && acao === 'verify') {
        if (corpo.code !== CODIGO_TOTP_E2E) throw ERRO_AUTH(422, 'mfa_verification_failed');
        const novo = alvo.status !== 'verified';
        alvo.status = 'verified';
        // A confirmação do cadastro muda o conjunto de fatores (o relógio, como o gatilho da spec 0021).
        if (novo) estado.adm.relogio[sub] = new Date().toISOString();
        // Como o Auth: a sessão sobe a aal2 com `totp` no `amr` (a RPC do cadastro confere os dois). Na
        // mesma sessão (`session_id`), o horário do `totp` é renovado, salvo com a chave do plano B.
        const claims = claimsDe(req);
        const sid = claims?.session_id ?? randomUUID();
        const s = sessoes.get(sid) ?? { sub, aal: 'aal1', totpEm: null };
        const totpEm = naoRenovarTotp && s.totpEm !== null ? s.totpEm : Math.floor(Date.now() / 1000);
        sessoes.set(sid, { sub, aal: 'aal2', totpEm });
        return [200, sessaoPara(sub, 'aal2', 'totp', totpEm, sid)];
      }
    }
    if (req.method === 'POST' && caminho === '/recover') return [200, {}];
    if (req.method === 'POST' && caminho === '/verify') {
      verificacoesDoLink += 1;
      if (corpo.type === 'recovery' && corpo.token_hash === LINK_DE_RECUPERACAO_ANTIGO_E2E) {
        return [200, sessaoPara(USUARIO, 'aal1', 'recovery', Math.floor(Date.now() / 1000) - 20 * 60)];
      }
      // Spec 0019: o `amr` do link de convite traz `invite` (o método real do Auth fica a verificar, PEND-212 proposta).
      if (corpo.type === 'invite' && corpo.token_hash === LINK_DE_CONVITE_E2E && estado.trocaPendente[LETICIA]) return [200, sessaoPara(LETICIA, 'aal1', 'invite')];
      if (corpo.type === 'invite' && corpo.token_hash === LINK_DO_PRIMEIRO_ADMIN_E2E && estado.trocaPendente[ANA]) return [200, sessaoPara(ANA, 'aal1', 'invite')];
      if (corpo.type !== 'recovery' || corpo.token_hash !== LINK_DE_RECUPERACAO_E2E) throw ERRO_AUTH(403, 'otp_expired');
      return [200, sessaoPara(USUARIO, 'aal1', 'recovery')];
    }
    if (req.method === 'POST' && caminho === '/logout') return [204, null];
    return null;
  }

  function linhasDoCarrinho(f) {
    return estado.linhas
      .filter((l) => f.eq.carrinho_id === undefined || String(l.carrinho_id) === f.eq.carrinho_id)
      .filter((l) => f.eq.id === undefined || String(l.id) === f.eq.id)
      .map((l) => {
        const nome = ITENS.find((i) => i.id === l.item_catalogo_id)?.nome ?? null;
        const r = { id: l.id, carrinho_id: l.carrinho_id, item_catalogo_id: l.item_catalogo_id, beneficiario_id: l.beneficiario_id, beneficiarios: l.beneficiarios, quantidade: l.quantidade, respostas: l.respostas };
        if (f.select.includes('itens_catalogo(por_pessoa)')) r.itens_catalogo = { por_pessoa: false };
        if (f.select.includes('itens_catalogo(nome)')) r.itens_catalogo = nome === null ? null : { nome };
        return r;
      });
  }

  const rpcs = {
    ...rpcsDasAprovacoes(() => estado.aprovacoes),
    // Spec 0030 (fase A): perfil, preferências e exportação; `/` e a entrada também leem.
    ...rpcsDaConta(() => estado.conta, PESSOAS),
    ...rpcsDaContaSeguranca(() => estado.contaSeguranca),
    ...rpcsDoSino(() => estado.sino),
    minha_autorizacao: (_corpo, sub) => (PESSOAS[sub] ? [{
      ativo: true, papeis: PESSOAS[sub].papeis ?? ['solicitante'], lote_demo_id: null, demo_isolado: false, mfa_exigido: PESSOAS[sub].mfa,
      troca_de_senha_pendente: estado.trocaPendente[sub], origem: PESSOAS[sub].origem,
    }] : []),
    registrar_evento_de_acesso: () => null,
    // Spec 0019: o que public.ler_meu_convite() devolve só para o convite pendente.
    ler_meu_convite: (_corpo, sub) => (PESSOAS[sub] && estado.trocaPendente[sub] && ['convite', 'seed'].includes(PESSOAS[sub].origem) ? [{
      nome: PESSOAS[sub].perfil.nome, email: JSON.parse(`"${PESSOAS[sub].email}"`), instalacao: 'Central de TI da Aurora Alimentos',
      convidado_por: sub === LETICIA ? 'Marcos Oliveira' : null, primeiro_administrador: sub === ANA,
    }] : []),
    // Como o banco desde 20261218100600 (PEND-225): também o link (`invite` ou `recovery`) dos últimos 16 minutos no `amr`.
    registrar_aceite_da_politica: (_corpo, sub, claims) => {
      if (!estado.trocaPendente[sub]) throw { status: 403, corpo: { code: '42501', message: 'aceite fora do convite', details: null, hint: null } };
      const agora = Math.floor(Date.now() / 1000);
      const doLink = (claims?.amr ?? []).some((m) => ['invite', 'recovery'].includes(m.method) && m.timestamp > agora - 960 && m.timestamp <= agora + 60);
      if (!doLink) throw { status: 403, corpo: { code: '42501', message: 'aceite sem o link recente', details: null, hint: null } };
      estado.aceites += 1;
      estado.aceitou[sub] = true;
      return true;
    },
    // Como o banco desde 20261218100100: conta de convite ou seed pendente só conclui pelo convite, com o aceite gravado.
    concluir_definicao_de_senha: ({ p_motivo }, sub) => {
      const doConvite = ['convite', 'seed'].includes(PESSOAS[sub]?.origem);
      if (estado.trocaPendente[sub] && doConvite && (p_motivo !== 'convite' || !estado.aceitou[sub])) {
        throw { status: 403, corpo: { code: '42501', message: 'senha do convite sem o aceite', details: null, hint: null } };
      }
      estado.trocaPendente[sub] = false;
      return false;
    },
    // Como o banco (20261218100400 e 20261218100700): só o token em aal2 com `totp` no `amr` e um fator
    // verificado (no falso, todo fator verificado da lista que não é o semeado `f1`); senão false, sem gravar.
    registrar_segundo_fator_cadastrado: (_corpo, sub, claims) => {
      if (claims?.aal !== 'aal2' || !claims.amr?.some((m) => m.method === 'totp')) return false;
      if (!(estado.fatores[sub] ?? []).some((f) => f.status === 'verified' && f.id !== 'f1')) return false;
      estado.fatoresRegistrados += 1;
      return true;
    },
    // Como o banco (20261218100800): o falso não guarda o limite, então nunca grava o bloqueio.
    registrar_teto_do_segundo_fator: () => false,
    portal_por_slug: ({ p_slug }) => {
      if (p_slug === 'antigo') return { redirecionar: 'ti' };
      if (p_slug === 'quebrado') throw { status: 500, corpo: { code: 'XX000', message: 'falha simulada', details: null, hint: null } };
      return PORTAIS[p_slug] ?? null;
    },
    formulario_do_item: ({ p_item_id }) => formulario(p_item_id),
    disponibilidade_carrinho: () => estado.linhas.map((l) => ({
      linha: l.id, item: l.item_catalogo_id, motivo: l.item_catalogo_id === 12 ? 'despublicado' : null, prazo: l.item_catalogo_id === 12 ? null : PRAZO,
    })),
    submeter_carrinho: ({ p_chave }) => {
      const disponiveis = estado.linhas.filter((l) => l.item_catalogo_id !== 12);
      if (estado.falharProximoEnvio && disponiveis[0]) {
        estado.falharProximoEnvio = false;
        throw { status: 400, corpo: { code: '22023', message: 'formulario', details: JSON.stringify({ linha: disponiveis[0].id, campo: 'perfil', codigo: 'obrigatoria' }), hint: null } };
      }
      if (disponiveis.length === 0) throw { status: 403, corpo: { code: '42501', message: 'nenhuma', details: null, hint: null } };
      estado.pedidosEnviados += 1;
      const req = { id: 9100 + estado.pedidosEnviados, numero: `REQ000130${estado.pedidosEnviados}`, tipo: 'requisicao', estado: 'aberta', titulo: 'Acesso ao sistema financeiro', criado_em: new Date().toISOString(), pai_id: null, portal_id: 1 };
      const itens = disponiveis.map((l, i) => ({
        id: req.id * 10 + i, numero: `RITM000250${i + 1}`, tipo: 'item_requisicao', estado: 'aguardando_aprovacao',
        titulo: ITENS.find((x) => x.id === l.item_catalogo_id).nome, criado_em: req.criado_em, pai_id: req.id,
      }));
      estado.tarefas.unshift(req, ...itens);
      const ignoradas = estado.linhas.filter((l) => l.item_catalogo_id === 12).map((l) => l.id);
      estado.linhas = estado.linhas.filter((l) => l.item_catalogo_id === 12);
      return {
        requisicao: req.numero,
        itens: itens.map((i) => i.numero),
        detalhes: itens.map((i) => ({ numero: i.numero, item: i.titulo, beneficiario: PERFIL.nome, estado: i.estado, prazo: null, proximo: 'Aprovação do gestor do centro de custo.' })),
        ignoradas,
        repetido: p_chave === undefined,
      };
    },
  };

  // Spec 0021: as RPCs da administração (e o contador de registrar_evento_de_acesso).
  Object.assign(rpcs, rpcsDaAdministracao(() => estado.adm, { fatoresDe: (sub) => estado.fatores[sub] ?? [], sessao: (sid) => sessoes.get(sid) }));
  // Spec 0025: as RPCs da terceira leva do portal.
  Object.assign(rpcs, rpcsDoPortalSolicitante(() => estado, { itens: ITENS, carla: USUARIO }));

  const tabelas = {
    GET: {
      // Spec 0034, seção 19: a política de privacidade pede só as três colunas, sem sessão.
      instalacao: (f) => (f.select === 'nome_empresa,dpo_nome,dpo_email' && f.eq.id === 'true' ? [{ ...estado.instalacao }] : []),
      // Spec 0023: `in.id` são os membros do diálogo de atribuição; sem ele, o nome de quem entrou.
      // Spec 0025 (RF-O22): o fuso da pessoa, nulo no falso (vale o da instalação).
      // Spec 0024, leva B1: `ilike` é a busca de solicitante.
      perfis: (f, _corpo, sub) => (f.ilike.nome ? perfisPorNome(f.ilike.nome)
        : f.in.id ? perfisDoAtendimento(f.in.id) : [f.select === 'fuso' ? { fuso: null } : (PESSOAS[sub]?.perfil ?? PERFIL)]),
      // Portal de entrada de `/` (o padrão primeiro).
      portais: () => [{ slug: 'ti', padrao: true }],
      carrinhos: (f) => (estado.carrinho && f.eq.portal_id === '1' ? [{ id: estado.carrinho }] : []),
      itens_carrinho: (f) => linhasDoCarrinho(f),
      categorias_catalogo: (f) => {
        // Categoria 5: a leitura falha, para o erro da TELA-013 (quadro 56:9322).
        if (f.eq.id === '5') throw { status: 500, corpo: { code: 'XX000', message: 'falha simulada', details: null, hint: null } };
        return CATEGORIAS
        .filter((c) => String(c.portal_id) === f.eq.portal_id && (f.eq.id === undefined || String(c.id) === f.eq.id))
        .map(({ id, nome, descricao, icone, ordem }) => ({ id, nome, descricao, icone, ordem }));
      },
      itens_catalogo_portais: (f) => (f.eq.portal_id === '1' || f.eq.portal_id === '2'
        ? ITENS
          .filter((i) => f.eq.item_catalogo_id === undefined || String(i.id) === f.eq.item_catalogo_id)
          .map((i) => ({ item_catalogo_id: i.id, itens_catalogo: { id: i.id, nome: i.nome, descricao_curta: i.descricao_curta, categoria_id: i.categoria_id } }))
        : []),
      tarefas: (f, _corpo, sub) => {
        if (estado.falharSolicitacoes) throw { status: 500, corpo: { code: 'XX000', message: 'falha simulada', details: null, hint: null } };
        // Spec 0025 (RF-O03): o selo de demonstração da lista.
        if (f.in.numero) return estado.tarefas.filter((t) => f.in.numero.includes(t.numero)).map((t) => ({ numero: t.numero, lote_demo_id: REGISTROS_DE_DEMONSTRACAO.has(t.numero) ? LOTE_DEMO_E2E : null }));
        // Spec 0024: as reaberturas do incidente no console.
        const doConsole = f.eq.id === undefined ? undefined : estado.atd.registros.find((t) => String(t.id) === f.eq.id);
        if (doConsole) return [{ reaberturas: doConsole.reaberturas ?? 0 }];
        if (f.in.pai_id) return estado.tarefas.filter((t) => t.pai_id !== null && f.in.pai_id.includes(String(t.pai_id))).map((t) => ({ pai_id: t.pai_id, estado: t.estado }));
        // TELA-018: a REQ pelo número e pelo portal (a RLS do falso deixa a Carla ler também a
        // REQ0001060, como a de um atendente) e os itens dela.
        if (f.eq.numero) {
          return estado.tarefas
            .filter((t) => t.numero === f.eq.numero && t.tipo === f.eq.tipo && sub === USUARIO && (f.eq.portal_id === undefined || String(t.portal_id) === f.eq.portal_id))
            .map((t) => ({ id: t.id, numero: t.numero, tipo: t.tipo, estado: t.estado, titulo: t.titulo, criado_em: t.criado_em, pai_id: t.pai_id, solicitante_id: t.solicitante_id ?? USUARIO }));
        }
        if (f.eq.pai_id) return estado.tarefas.filter((t) => String(t.pai_id) === f.eq.pai_id && t.tipo === f.eq.tipo).sort((a, b) => a.numero.localeCompare(b.numero)).map(({ id, numero, estado: e, titulo }) => ({ id, numero, estado: e, titulo }));
        return estado.tarefas
          .filter((t) => (f.in.tipo ?? []).includes(t.tipo) && (f.eq.solicitante_id === undefined || (t.solicitante_id ?? USUARIO) === f.eq.solicitante_id))
          .map((t) => ({ id: t.id, numero: t.numero, tipo: t.tipo, estado: t.estado, titulo: t.titulo, criado_em: t.criado_em, pai_id: t.pai_id, portal_id: t.portal_id ?? null }));
      },
      // Beneficiário dos itens (TELA-018): o RITM0002402 é de outra pessoa.
      itens_requisicao: (f) => (f.in.id ?? []).map((id) => {
        const t = estado.tarefas.find((x) => String(x.id) === id);
        return { id: Number(id), beneficiario_id: t?.numero === 'RITM0002402' ? 'e2e00000-0000-4000-8000-000000000002' : USUARIO };
      }),
      ...tabelasDoPortalSolicitante,
    },
    POST: {
      carrinhos: () => {
        estado.carrinho = 77;
        return [{ id: 77 }];
      },
      itens_carrinho: (_f, corpo) => {
        const linha = { ...corpo, id: estado.proximaLinha++ };
        estado.linhas.push(linha);
        return [{ id: linha.id }];
      },
    },
    DELETE: {
      itens_carrinho: (f) => {
        const antes = estado.linhas.length;
        estado.linhas = estado.linhas.filter((l) => String(l.id) !== f.eq.id);
        return antes === estado.linhas.length ? [] : [{ id: Number(f.eq.id) }];
      },
    },
  };

  // Spec 0029: a base de conhecimento.
  Object.assign(rpcs, rpcsDaBase(() => estado.base, (sub) => PESSOAS[sub]?.papeis ?? ['solicitante']));
  const doPortalEmTarefas = tabelas.GET.tarefas;
  tabelas.GET.categorias_conhecimento = () => [{ id: 1, nome: 'Acessos' }];

  // Spec 0023: as RPCs e as tabelas de referência do console. Os nomes que o
  // portal (spec 0025) também usa não se sobrescrevem: as RPCs de um registro
  // vão ao console só quando o id é dele, e as tabelas, só para quem é do
  // console; o resto segue com o falso do portal.
  const doConsole = rpcsDoAtendimento(() => estado.atd);
  for (const nome of ['contexto_de_acao', 'adicionar_nota']) {
    const doPortal = rpcs[nome];
    const doAtendimento = doConsole[nome];
    doConsole[nome] = (corpo, ...resto) => (estado.atd.registros.some((r) => r.id === corpo.p_tarefa_id) ? doAtendimento : doPortal)(corpo, ...resto);
  }
  Object.assign(rpcs, doConsole);
  const referenciasDoConsole = tabelasDoAtendimento();
  for (const nome of ['servicos', 'motivos_cancelamento']) {
    const doPortal = tabelas.GET[nome];
    const doAtendimento = referenciasDoConsole[nome];
    referenciasDoConsole[nome] = (f, corpo, sub) => (sub in pessoasDoAtendimento() ? doAtendimento : doPortal)(f, corpo, sub);
  }
  Object.assign(tabelas.GET, referenciasDoConsole);
  // Spec 0024, entrega B2: o estado do incidente que a página lê pela Data API.
  const daB2 = tabelasDaB2(() => estado.atd);
  Object.assign(tabelas.GET, { incidentes: daB2.incidentes, eventos_atividade: daB2.eventos_atividade, escalonamentos: daB2.escalonamentos });
  const perfisDosOutros = tabelas.GET.perfis;
  tabelas.GET.perfis = (f, corpo, sub) => (f.eq.id && f.select === 'nome' ? (daB2.nome(f.eq.id) ?? perfisDosOutros(f, corpo, sub)) : perfisDosOutros(f, corpo, sub));
  // Spec 0029: o registro pelo número (problema do erro conhecido e vínculo).
  const tarefasDoPortal = tabelas.GET.tarefas ?? doPortalEmTarefas;
  const tarefasDosOutros = (f, corpo, sub) => (f.select === 'sensivel' ? (daB2.sensivel(f) ?? tarefasDoPortal(f, corpo, sub)) : tarefasDoPortal(f, corpo, sub));
  tabelas.GET.tarefas = (f, corpo, sub) => (f.select.replaceAll(' ', '') === 'id,numero,titulo,tipo'
    ? ({ PRB0000041: [{ id: 2041, numero: 'PRB0000041', titulo: 'Login falha após a atualização', tipo: 'problema' }], INC0004514: [{ id: 4514, numero: 'INC0004514', titulo: 'Sem acesso à VPN', tipo: 'incidente' }] }[f.eq.numero] ?? [])
    : tarefasDosOutros(f, corpo, sub));
  // Spec 0026: as CHG vêm depois do console, e o que não é delas segue para ele.
  Object.assign(rpcs, rpcsDasMudancas(() => estado.chg, () => estado.atd, { ...rpcs }));
  Object.assign(tabelas.GET, tabelasDasMudancas(() => estado.chg, { ...tabelas.GET }, (sub) => sub in pessoasDoAtendimento() || sub in pessoasDasMudancas()));
  // Spec 0027: os problemas e a configuração de mudanças vêm por último.
  Object.assign(rpcs, rpcsDosProblemas(() => estado.prb, { ...rpcs }));
  Object.assign(tabelas.GET, tabelasDosProblemas({ ...tabelas.GET }));
  // Spec 0034: o checklist de go-live e a privacidade.
  Object.assign(rpcs, rpcsDoGoLive(() => estado.golive));
  Object.assign(rpcs, rpcsDoSla(() => estado.sla));
  // Spec 0032: o catálogo, os modelos de tarefas e os portais.
  Object.assign(rpcs, rpcsDoCatalogo(() => estado.catalogo));
  // Spec 0031: estrutura, grupos, papéis, categorias e serviços (substitui listar_grupos e os membros da administração, com o mesmo efeito).
  Object.assign(rpcs, rpcsDaEstrutura(() => estado.estrutura, () => estado.adm));
  // Spec 0034, entrega C: regras, modelos e entregas (as regras começam vazias, como no go-live).
  Object.assign(rpcs, rpcsDasNotificacoes(() => estado.notificacoes));
  Object.assign(tabelas.GET, tabelasDoGoLive(() => estado.golive));

  const servidor = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    let bruto = '';
    for await (const parte of req) bruto += parte;
    const corpo = bruto ? JSON.parse(bruto) : {};
    const responder = (status, dados) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(dados));
    };
    try {
      if (url.pathname === '/auth/v1/.well-known/jwks.json') return responder(200, { keys: [jwk] });
      if (url.pathname.startsWith('/auth/v1/')) {
        if (verifyParado && req.method === 'POST' && /^\/auth\/v1\/factors\/[\w-]+\/verify$/.test(url.pathname)) {
          const parado = verifyParado;
          verifyParado = null;
          parado.chegar();
          await parado.solto;
        }
        const r = auth(req, url, corpo);
        if (!r) return responder(404, { code: 404, error_code: 'not_found', msg: `${req.method} ${url.pathname} ausente no falso` });
        if (r[0] === 204) {
          res.writeHead(204);
          return res.end();
        }
        return responder(r[0], r[1]);
      }
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const nome = url.pathname.slice('/rest/v1/rpc/'.length);
        const rpc = rpcs[nome];
        if (!rpc) return responder(404, { code: 'PGRST202', message: `rpc ${nome} ausente no falso`, details: null, hint: null });
        return responder(200, rpc(corpo, subDe(req), claimsDe(req)));
      }
      if (url.pathname.startsWith('/rest/v1/')) {
        const tabela = url.pathname.slice('/rest/v1/'.length);
        const f = filtros(url);
        const atender = tabelas[req.method]?.[tabela];
        if (!atender) return responder(404, { code: 'PGRST205', message: `${req.method} ${tabela} ausente no falso`, details: null, hint: null });
        // Portal "lento": segura a lista de categorias para a tela de carregamento aparecer.
        if (tabela === 'categorias_catalogo' && f.eq.portal_id === '2') await new Promise((r) => setTimeout(r, 4000));
        if (tabela === 'tarefas' && estado.atrasarSolicitacoes) await new Promise((r) => setTimeout(r, 3000));
        let linhas = atender(f, corpo, subDe(req));
        if (f.limit !== null) linhas = linhas.slice(0, f.limit);
        const objeto = (req.headers.accept ?? '').includes('vnd.pgrst.object');
        if (objeto) return linhas.length === 1 ? responder(200, linhas[0]) : responder(406, { code: 'PGRST116', message: 'linhas', details: null, hint: null });
        return responder(200, linhas);
      }
      return responder(404, { message: `rota ${url.pathname} ausente no falso` });
    } catch (e) {
      if (e && typeof e === 'object' && 'corpo' in e) return responder(e.status, e.corpo);
      return responder(500, { code: 'XX000', message: String(e), details: null, hint: null });
    }
  });
  await new Promise((r) => servidor.listen(porta, '127.0.0.1', r));
  const url = `http://127.0.0.1:${porta}`;

  return {
    url,
    /** Cookie de sessão do @supabase/ssr: `sb-<primeiro rótulo do host>-auth-token`, em base64url. */
    cookieDeSessao() {
      const agora = Math.floor(Date.now() / 1000);
      const sessao = {
        access_token: token(), token_type: 'bearer', expires_in: 6 * 3600, expires_at: agora + 6 * 3600, refresh_token: 'e2e-renovacao',
        user: { id: USUARIO, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' },
      };
      return { name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`, value: `base64-${base64url(JSON.stringify(sessao))}` };
    },
    /**
     * Cookie de sessão de outra pessoa, com o método e a idade do `amr` dados
     * (a sonda da Letícia da revisão da 0019: o link do convite recente, de
     * 20 minutos ou antigo). Com `vencidoHa` (segundos), o token e o
     * `expires_at` ficam no passado e o proxy renova pelo refresh token
     * (PEND-321).
     */
    cookiePara(sub, aal = 'aal1', metodo = 'password', desde = Math.floor(Date.now() / 1000), vencidoHa = 0) {
      const sessao = sessaoPara(sub, aal, metodo, desde, randomUUID(), vencidoHa);
      return { name: `sb-${new URL(url).hostname.split('.')[0]}-auth-token`, value: `base64-${base64url(JSON.stringify(sessao))}` };
    },
    /** Se a troca de senha da pessoa continua pendente. */
    trocaPendente: (sub) => estado.trocaPendente[sub],
    /** Spec 0030: os fatores TOTP de uma pessoa (todos verificados) e as trocas de senha registradas. */
    definirFatores: (sub, ids) => {
      estado.fatores[sub] = ids.map((id, i) => ({ id, status: 'verified', criado_em: `2026-12-0${i + 1}T00:00:00Z` }));
    },
    fatoresDe: (sub) => estado.fatores[sub].map((f) => f.id),
    contaSeguranca: () => estado.contaSeguranca,
    sino: () => estado.sino,
    goLive: () => estado.golive,
    sla: () => estado.sla,
    catalogo: () => estado.catalogo,
    estrutura: () => estado.estrutura,
    notificacoes: () => estado.notificacoes,
    /** Quantos cadastros do fator foram para a trilha. */
    fatoresRegistrados: () => estado.fatoresRegistrados,
    conta: () => estado.conta,
    reiniciar() {
      estado = ESTADO_INICIAL();
    },
    /** Spec 0034, seção 19: a identificação que a política de privacidade lê. */
    definirInstalacao: (campos) => Object.assign(estado.instalacao, campos),
    /** Quantos aceites da política foram gravados (spec 0019). */
    aceites: () => estado.aceites,
    /** Quantas vezes o link do e-mail foi verificado no Auth (`POST /verify`). */
    verificacoesDoLink: () => verificacoesDoLink,
    /** Minhas solicitações sem nenhum registro, para o estado vazio. */
    esvaziarRegistros() {
      estado.tarefas = [];
    },
    falharProximoEnvio() {
      estado.falharProximoEnvio = true;
    },
    /** Minhas solicitações com a leitura falhando (`true`) ou de volta ao normal. */
    falharSolicitacoes(falhar) {
      estado.falharSolicitacoes = falhar;
    },
    /** Minhas solicitações com a leitura atrasada em 3 s, para o carregando. */
    atrasarSolicitacoes(atrasar) {
      estado.atrasarSolicitacoes = atrasar;
    },
    // Spec 0021: o que o e2e da administração lê e força.
    /** Os registros de `registrar_evento_de_acesso` (a trilha do 404). */
    eventosDeAcesso: () => [...estado.adm.eventosDeAcesso],
    /** A leitura da lista de pessoas falhando (`true`) ou de volta ao normal. */
    falharListaDePessoas(falhar) {
      estado.adm.falharLista = falhar;
    },
    /** `instalacao.convites_ativos` do falso (PEND-308): `false` põe a TELA-204 no modo cadastro. */
    definirConvitesAtivos(ativos) {
      estado.adm.convitesAtivos = ativos;
    },
    /** A pessoa da administração como o falso a guarda. */
    pessoaDaAdministracao: (id) => estado.adm.perfis.find((p) => p.id === id),
    mudarPapeisPorOutraSessao: (id, papeis) => mudarPapeisPorOutraSessao(estado.adm, id, papeis),
    gravarDadosPorOutraSessao: (id, cargo) => gravarDadosPorOutraSessao(estado.adm, id, cargo),
    /**
     * Envelhece o `totp` das sessões do Auth da pessoa, sem mexer no token: a
     * pré-conferência da Server Action passa e o "banco" do falso recusa com
     * 28R01 (o caminho da resposta parcial da ficha, RF-D22).
     */
    envelhecerTotpDasSessoes(sub) {
      for (const s of sessoes.values()) if (s.sub === sub) s.totpEm = Math.floor(Date.now() / 1000) - 3600;
    },
    /**
     * Segura o próximo `verify` do fator (R020B-03): `chegou` resolve quando o
     * pedido chega ao falso; `soltar()` deixa ele seguir (e conferir o código).
     */
    segurarVerify() {
      let chegar;
      let soltar;
      const chegou = new Promise((r) => { chegar = r; });
      const solto = new Promise((r) => { soltar = r; });
      verifyParado = { chegar, solto };
      return { chegou, soltar };
    },
    /** Quantas renovações pelo refresh token o Auth falso atendeu (PEND-321). */
    renovacoesFeitas: () => renovacoesFeitas,
    /** A chave do plano B: o `verify` em aal2 não renova o horário do `totp`. */
    naoRenovarTotp(ligado) {
      naoRenovarTotp = ligado;
    },
    // Spec 0023: o que o e2e do console lê e força.
    atendimento: {
      pedidosEmNome: () => estado.atd.pedidosEmNome,
      /** A leitura falhando (`ler_fila_do_atendimento`, `fila:<fila>`, `resumo_do_atendimento`, `minhas_aprovacoes`...). */
      falharLeitura: (nome, falhar = true) => (falhar ? estado.atd.falharLeituras.add(nome) : estado.atd.falharLeituras.delete(nome)),
      /** A próxima chamada da gravação falha com o SQLSTATE dado (`XX000`: erro do banco). */
      falharGravacao: (nome, codigo = 'XX000') => estado.atd.falharGravacoes.set(nome, codigo),
      mudarPorOutraSessao: (numero, campos) => mudarPorOutraSessao(estado.atd, numero, campos),
      assumirPorOutraSessao: (numero) => assumirPorOutraSessao(estado.atd, numero),
      registro: (numero) => registroDoFalso(estado.atd, numero),
      /** Todos os registros e os nomes das gravações chamadas (spec 0024, B1). */
      registros: () => estado.atd.registros,
      chamadas: () => estado.atd.chamadas,
      mudarItemDoPedido: (numero) => mudarItemDoPedido(estado.atd, numero),
      chamadas: () => [...estado.atd.chamadas],
    },
    // Spec 0026: o que o e2e das mudanças lê e força.
    mudancas: {
      chg: (numero) => mudancaDoFalso(estado.chg, numero),
      tarefa: (numero) => tarefaDoFalso(estado.chg, numero),
      mudarPorOutraSessao: (numero) => mudarMudancaPorOutraSessao(estado.chg, numero),
      desativarModelos: () => { estado.chg.modelos = []; },
      falharGravacao: (nome, codigo) => estado.chg.falharGravacoes.set(nome, codigo),
      chamadas: () => [...estado.chg.chamadas],
    },
    /** Spec 0029: o que o falso da base registrou. */
    base: () => estado.base,
    /** Spec 0025: o estado desta leva, para ligar a demonstração, forçar falhas e encher o limite do relato. */
    solicitante: () => estado.solicitante,
    /** Spec 0027: os problemas, os modelos e os congelamentos, e o que foi chamado. */
    problemas: () => estado.prb,
    /** Spec 0028: itens, delegações e as decisões gravadas. */
    aprovacoes: () => estado.aprovacoes,
    fechar: () => new Promise((r) => servidor.close(() => r())),
  };
}
