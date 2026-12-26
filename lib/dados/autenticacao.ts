/**
 * Acesso a dados de autenticação (spec 0003, ADR 0025): o Supabase Auth e as
 * RPCs de 20261205130000_cria_rpcs_de_autenticacao.sql, pelo cliente do
 * usuário (publishable key e cookies). Nenhuma chamada usa a secret key.
 *
 * Regras deste módulo:
 *   - a identidade vem de `getClaims()`, que confere a assinatura do JWT;
 *     nunca de `getSession()` (CTRL-024, CT-033);
 *   - papel, lote e exigência de MFA vêm de `public.minha_autorizacao()`, que
 *     lê privado.papeis_atuais() (ADR 0007, RN-506). Do claim só se usam `sub`,
 *     `aal` e `amr`; `app_metadata` e `user_metadata` não são lidos aqui;
 *   - a mensagem de erro do Auth e do banco nunca sai daqui: vira um código
 *     curto, e o texto para a pessoa é decidido no domínio (CTRL-026, CTRL-045).
 *
 * Conferido em @supabase/auth-js@2.120.0 (dist/module/GoTrueClient.d.ts e
 * lib/types.d.ts): getClaims() devolve claims com `sub` e `aal` (RequiredClaims)
 * e `amr` opcional;
 * signInWithPassword, signOut({ scope: 'global' | 'local' | 'others' }) com
 * padrão 'global'; resetPasswordForEmail(email, { redirectTo }); updateUser({
 * password }); refreshSession(); mfa.listFactors() com `totp` só dos fatores
 * verificados; mfa.challengeAndVerify({ factorId, code }); códigos
 * 'invalid_credentials', 'same_password', 'weak_password' em lib/error-codes.d.ts. scan-secrets:allow (códigos de erro do pacote)
 * 2026-12-05. Spec 0018: exchangeCodeForSession(authCode) e verifyOtp({
 * token_hash, type }) com EmailOtpType 'recovery' (GoTrueClient.d.ts e
 * lib/types.d.ts, VerifyTokenHashParams), 2026-12-11. Spec 0019: EmailOtpType
 * 'invite'; mfa.enroll({ factorType: 'totp', friendlyName, issuer }) com
 * `totp.qr_code` já prefixado por `data:image/svg+xml;utf-8,` pelo próprio
 * pacote (GoTrueClient.js, `_enroll`), `totp.secret` e `totp.uri`;
 * mfa.unenroll({ factorId }); mfa.listFactors() com `all` (inclusive os não
 * verificados, `status` e `created_at`) lido de `getUser()`
 * (GoTrueClient.js, `_listFactors`); friendlyName único entre os fatores da
 * pessoa (lib/types.d.ts). A API de MFA do Auth real (enroll em aal1,
 * unenroll de fator não verificado em aal1) fica a verificar num projeto
 * (PEND-212 proposta). 2026-12-11.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { PAPEIS, type Autorizacao, type NivelDeGarantia, nivelDoClaim, type Papel } from '@/lib/dominio/autenticacao';

type RespostaAuth = { error: { code?: string | undefined } | null };

/** Um fator como `listFactors().all` o devolve (lib/types.d.ts, `Factor`). */
type FatorBruto = { id: string; factor_type: string; status: string; created_at: string };

/**
 * O mínimo do cliente do Supabase que este módulo usa. O cliente real de
 * lib/supabase/servidor.ts satisfaz o tipo; os testes passam um falso.
 */
export type ClienteAuth = {
  auth: {
    getClaims(): Promise<{ data: { claims: { sub: string; aal?: unknown; amr?: unknown; session_id?: unknown; email?: unknown } } | null; error: unknown }>;
    signInWithPassword(credenciais: { email: string; password: string }): Promise<RespostaAuth>;
    signOut(opcoes: { scope: 'global' | 'local' | 'others' }): Promise<{ error: unknown }>;
    resetPasswordForEmail(email: string, opcoes: { redirectTo: string }): Promise<{ error: unknown }>;
    updateUser(atributos: { password: string; current_password?: string }): Promise<RespostaAuth>;
    refreshSession(): Promise<{ error: unknown }>;
    // `data` como unknown: `redirectType` vem no retorno em tempo de execução, mas não no tipo público (ver trocarCodigoPorSessao).
    exchangeCodeForSession(codigo: string): Promise<{ data: unknown; error: unknown }>;
    verifyOtp(parametros: { token_hash: string; type: 'recovery' | 'invite' }): Promise<{ error: unknown }>;
    mfa: {
      listFactors(): Promise<{ data: { totp: { id: string }[]; all?: readonly FatorBruto[] } | null; error: unknown }>;
      challengeAndVerify(parametros: { factorId: string; code: string }): Promise<RespostaAuth>;
      enroll(parametros: { factorType: 'totp'; friendlyName?: string; issuer?: string }): Promise<{
        data: { id: string; totp: { qr_code: string; secret: string } } | null; error: unknown;
      }>;
      unenroll(parametros: { factorId: string }): Promise<{ error: unknown }>;
    };
  };
  rpc(nome: string, argumentos?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

/**
 * Quem está na sessão, segundo o claim validado: o id, o nível, os métodos de
 * autenticação (`amr`) e quando o método `recovery` foi usado (segundos desde
 * 1970), que diz se a sessão veio de um link de recuperação e há quanto tempo
 * (revisão da spec 0018, achado 5). Sem o horário no claim, `null`.
 */
export type Identidade = {
  usuarioId: string;
  aal: NivelDeGarantia;
  metodos: readonly string[];
  recuperacaoEm: number | null;
  /** Horário do método `invite` no `amr` (spec 0019, RF-G03; a verificar, PEND-212 proposta). */
  conviteEm: number | null;
  /**
   * Horário do método `totp` no `amr` (spec 0021, RF-D20): a pré-conferência
   * da reautenticação na Server Action. Não é a barreira: o banco confere a
   * sessão viva e o fator estabelecido (RF-D23).
   */
  segundoFatorEm: number | null;
  /** `session_id` do claim validado (spec 0030, RF-CP26: o acesso é registrado por sessão); null sem o claim. */
  sessaoId: string | null;
  /** `email` do claim validado (spec 0030: a conferência da senha atual usa o da sessão, nunca o do formulário). */
  email: string | null;
};

/**
 * Métodos do claim `amr`, que o tipo do pacote aceita em dois formatos:
 * `['password']` (RFC 8176) ou `[{ method: 'password', timestamp }]`
 * (auth-js@2.120.0, JwtPayload.amr). Qualquer outra forma vira lista vazia.
 */
export function metodosDoClaim(amr: unknown): string[] {
  if (!Array.isArray(amr)) return [];
  return amr
    .map((item: unknown) => (typeof item === 'string' ? item : (item as { method?: unknown } | null)?.method))
    .filter((m): m is string => typeof m === 'string');
}

/**
 * Horário do método `recovery` no claim `amr`, no formato com horário
 * (`AMREntry { method, timestamp }`, auth-js@2.120.0, lib/types.d.ts). O
 * formato só com nomes (RFC 8176) não traz horário: `null`, e a sessão não
 * conta como recuperação recente (falha fechada). Com mais de uma entrada,
 * vale a mais recente.
 */
export function recuperacaoDoClaim(amr: unknown): number | null {
  return horarioDoMetodo(amr, 'recovery');
}

/**
 * Horário mais recente de um método no claim `amr`, no formato com horário;
 * `null` sem o método ou sem horário (falha fechada). Spec 0019: o mesmo
 * para o `invite` do link do convite.
 */
export function horarioDoMetodo(amr: unknown, metodo: string): number | null {
  if (!Array.isArray(amr)) return null;
  let maior: number | null = null;
  for (const item of amr as unknown[]) {
    const entrada = item as { method?: unknown; timestamp?: unknown } | null;
    if (typeof entrada !== 'object' || entrada === null || entrada.method !== metodo) continue;
    if (typeof entrada.timestamp !== 'number' || !Number.isFinite(entrada.timestamp)) continue;
    if (maior === null || entrada.timestamp > maior) maior = entrada.timestamp;
  }
  return maior;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lê a identidade validada da sessão.
 *
 * @returns O id (`sub`) e o nível (`aal`), ou null sem sessão válida.
 */
export async function lerIdentidade(cliente: ClienteAuth): Promise<Identidade | null> {
  try {
    const { data, error } = await cliente.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    return {
      usuarioId: data.claims.sub,
      aal: nivelDoClaim(data.claims.aal),
      metodos: metodosDoClaim(data.claims.amr),
      recuperacaoEm: recuperacaoDoClaim(data.claims.amr),
      conviteEm: horarioDoMetodo(data.claims.amr, 'invite'),
      segundoFatorEm: horarioDoMetodo(data.claims.amr, 'totp'),
      sessaoId: typeof data.claims.session_id === 'string' && UUID.test(data.claims.session_id) ? data.claims.session_id : null,
      email: typeof data.claims.email === 'string' && data.claims.email !== '' ? data.claims.email : null,
    };
  } catch {
    // Token ilegível, JWKS fora do ar: sem sessão, nunca com uma sessão suposta.
    return null;
  }
}

const LinhaDeAutorizacao = z.object({
  ativo: z.boolean(),
  papeis: z.array(z.string()),
  lote_demo_id: z.string().nullable(),
  demo_isolado: z.boolean(),
  mfa_exigido: z.boolean(),
  troca_de_senha_pendente: z.boolean(),
  origem: z.string(),
});
const RespostaDeAutorizacao = z.array(LinhaDeAutorizacao).max(1);
const CONJUNTO_DE_PAPEIS: ReadonlySet<string> = new Set(PAPEIS);

/**
 * Lê papéis, lote e exigências da sessão em `public.minha_autorizacao()`.
 * Papel desconhecido é descartado (allowlist), nunca promovido.
 *
 * @param cliente - Cliente do usuário.
 * @param usuarioId - O `sub` validado, para compor o resultado.
 * @returns A autorização, ou null quando a pessoa não tem perfil.
 * @throws FalhaDeDependencia quando o banco falha ou devolve formato inesperado.
 */
export async function lerAutorizacao(cliente: ClienteAuth, usuarioId: string): Promise<Autorizacao | null> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc('minha_autorizacao');
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  const r = RespostaDeAutorizacao.safeParse(resposta.data);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  const linha = r.data[0];
  if (!linha) return null;
  return {
    usuarioId,
    ativo: linha.ativo,
    papeis: linha.papeis.filter((p): p is Papel => CONJUNTO_DE_PAPEIS.has(p)),
    loteDemoId: linha.lote_demo_id,
    demoIsolado: linha.demo_isolado,
    mfaExigido: linha.mfa_exigido,
    trocaDeSenhaPendente: linha.troca_de_senha_pendente,
    origem: linha.origem,
  };
}

/**
 * Diz se a pessoa já tem um fator TOTP verificado. Falha conta como "não tem",
 * o que só muda a tela de destino (configurar em vez de confirmar).
 */
export async function temFatorVerificado(cliente: ClienteAuth): Promise<boolean> {
  try {
    const { data, error } = await cliente.auth.mfa.listFactors();
    return !error && (data?.totp.length ?? 0) > 0;
  } catch {
    return false;
  }
}

/** Resultado de uma operação do Auth, com código curto e sem a mensagem do provedor. */
export type ResultadoAuth = { ok: true } | { ok: false; codigo: string };

function resultadoDe(resposta: RespostaAuth | { error: unknown }): ResultadoAuth {
  if (!resposta.error) return { ok: true };
  const codigo = (resposta.error as { code?: unknown }).code;
  return { ok: false, codigo: typeof codigo === 'string' ? codigo : 'desconhecido' };
}

async function chamar(operacao: () => Promise<RespostaAuth | { error: unknown }>): Promise<ResultadoAuth> {
  try {
    return resultadoDe(await operacao());
  } catch {
    return { ok: false, codigo: 'sem_resposta' };
  }
}

/** Login com e-mail e senha (RN-500). Uma sessão nova é emitida pelo Auth. */
export function entrarComSenha(cliente: ClienteAuth, email: string, senha: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.signInWithPassword({ email, password: senha }));
}

/**
 * Encerra sessões. `local`: só esta (sair); `others`: todas menos esta (RN-510,
 * RF-429). Nunca o padrão do pacote, que é `global`.
 */
export function encerrarSessoes(cliente: ClienteAuth, escopo: 'local' | 'others'): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.signOut({ scope: escopo }));
}

/** Pede o link de redefinição (RN-509). O resultado não chega à pessoa (CTRL-026). */
export function pedirLinkDeRedefinicao(cliente: ClienteAuth, email: string, destino: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.resetPasswordForEmail(email, { redirectTo: destino }));
}

/** Resultado da troca do código: com sucesso, o tipo do fluxo que o pacote devolve. */
export type ResultadoDaTroca = { ok: true; tipoDoFluxo: string | null } | { ok: false; codigo: string };

/**
 * Troca o código do link de recuperação por sessão (fluxo PKCE do
 * @supabase/ssr: o verificador está no cookie gravado quando o link foi
 * pedido, então só funciona no mesmo navegador). Spec 0018, RF-E08.
 *
 * `tipoDoFluxo` é o `redirectType` que o auth-js@2.120.0 põe no retorno:
 * `'recovery'` quando o verificador foi gravado por `resetPasswordForEmail`
 * (dist/module/lib/helpers.js, `getCodeChallengeAndMethod`, sufixo
 * `/recovery`; dist/module/GoTrueClient.js, `_exchangeCodeForSession`,
 * `data.redirectType`). Não está no tipo público (`AuthTokenResponse`, só
 * no exemplo do TSDoc): a verificar a cada versão do pacote. Ele vem do
 * cookie do verificador, não do Auth, então é só um indício; quem decide é o
 * `amr` assinado (confirmar-acesso.ts).
 */
export async function trocarCodigoPorSessao(cliente: ClienteAuth, codigo: string): Promise<ResultadoDaTroca> {
  try {
    const resposta = await cliente.auth.exchangeCodeForSession(codigo);
    const resultado = resultadoDe(resposta);
    if (!resultado.ok) return resultado;
    const tipo = (resposta.data as { redirectType?: unknown } | null)?.redirectType;
    return { ok: true, tipoDoFluxo: typeof tipo === 'string' ? tipo : null };
  } catch {
    return { ok: false, codigo: 'sem_resposta' };
  }
}

/**
 * Verifica o `token_hash` do link do e-mail e grava a sessão: recuperação
 * (spec 0018, RF-E08) ou convite (spec 0019, RF-G02). O tipo é o do link,
 * já restrito pelo esquema a `recovery` ou `invite`.
 */
export function verificarLinkDoEmail(cliente: ClienteAuth, tokenHash: string, tipo: 'recovery' | 'invite'): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.verifyOtp({ token_hash: tokenHash, type: tipo }));
}

/**
 * Grava a senha nova da sessão atual (RN-547, RN-508, RN-509). Com a senha
 * atual (spec 0030), ela vai também como `current_password`, que o Auth só
 * exige se o projeto ligar a opção (lib/types.d.ts, `UserAttributes`; a
 * verificar no projeto).
 */
export function gravarSenha(cliente: ClienteAuth, senha: string, senhaAtual?: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.updateUser(senhaAtual === undefined ? { password: senha } : { password: senha, current_password: senhaAtual }));
}

/**
 * Confere a senha atual num cliente descartável, sem cookies (spec 0030,
 * RF-CP20): o login certo encerra em seguida a sessão que criou. O cliente
 * da pessoa não muda. O efeito disso nos limites do Auth e em
 * `last_sign_in_at` fica a verificar num projeto.
 */
export async function conferirSenhaAtual(cliente: ClienteAuth, email: string, senha: string): Promise<ResultadoAuth> {
  const r = await chamar(() => cliente.auth.signInWithPassword({ email, password: senha }));
  if (r.ok) await chamar(() => cliente.auth.signOut({ scope: 'local' }));
  return r;
}

/** Renova o token depois da troca de senha (RN-547). */
export function renovarSessao(cliente: ClienteAuth): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.refreshSession());
}

// ---------------------------------------------------------------------
// Cadastro do segundo fator (spec 0019, RF-G08 a RF-G10)
// ---------------------------------------------------------------------

/** Fatores da pessoa, lidos sem supor nada: só com a resposta inteira. */
export type FatorDaConta = { id: string; criadoEm: string };
export type FatoresDaConta =
  | { ok: true; verificados: number; totpVerificados: readonly FatorDaConta[]; totpNaoVerificados: readonly FatorDaConta[] }
  | { ok: false; codigo: string };

/**
 * Lista os fatores para o cadastro. Diferente de `temFatorVerificado`, a
 * falha aqui é falha (o cadastro não começa): tratar a falha como "nenhum
 * fator" deixaria cadastrar outro fator por cima de um verificado.
 */
export async function listarFatores(cliente: ClienteAuth): Promise<FatoresDaConta> {
  try {
    const { data, error } = await cliente.auth.mfa.listFactors();
    if (error || !data || !Array.isArray(data.all)) return { ok: false, codigo: error ? codigoDe(error) : 'sem_lista' };
    const verificados = data.all.filter((f) => f.status === 'verified').length;
    const totp = (verificado: boolean) => data.all!
      .filter((f) => f.factor_type === 'totp' && (f.status === 'verified') === verificado)
      .map((f) => ({ id: f.id, criadoEm: f.created_at }));
    return { ok: true, verificados, totpVerificados: totp(true), totpNaoVerificados: totp(false) };
  } catch {
    return { ok: false, codigo: 'sem_resposta' };
  }
}

/** Remove um fator (o não verificado de um cadastro abandonado). */
export function removerFator(cliente: ClienteAuth, fatorId: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.mfa.unenroll({ factorId: fatorId }));
}

/** Um item da lista crua dos fatores, só com o que a regra do fator lê (spec 0021, R0021-36). */
export type FatorCru = { factor_type: string; status: string };

/**
 * A lista crua dos fatores de quem está na sessão (`listFactors().all`:
 * todos, de qualquer tipo e situação), para `motivoDoFator` (spec 0021,
 * RF-D20). Falha do Auth nunca vira lista vazia, que diria "cadastre a
 * verificação em duas etapas" a quem tem fator (R0021-33).
 *
 * @throws FalhaDeDependencia quando o Auth falha ou devolve sem a lista.
 */
export async function listarFatoresCrus(cliente: ClienteAuth): Promise<readonly FatorCru[]> {
  let resposta: Awaited<ReturnType<ClienteAuth['auth']['mfa']['listFactors']>>;
  try {
    resposta = await cliente.auth.mfa.listFactors();
  } catch (causa) {
    throw new FalhaDeDependencia('auth', causa);
  }
  if (resposta.error || !resposta.data || !Array.isArray(resposta.data.all)) throw new FalhaDeDependencia('auth', resposta.error ?? undefined);
  // O formato inesperado de um item fica para motivoDoFator, que falha fechado.
  return resposta.data.all.map((f) => ({ factor_type: f.factor_type, status: f.status }));
}

const RelogioDosFatores = z.strictObject({ mudou_em: z.string().nullable() });

/**
 * O relógio do conjunto de fatores da própria sessão
 * (`public.meu_relogio_de_fatores()`, spec 0021, RF-D23): quando o conjunto
 * mudou pela última vez, ou null (sem registro, ou divergente: recente).
 *
 * @returns O instante, em segundos desde 1970, ou null.
 * @throws FalhaDeDependencia quando o banco falha ou responde fora do formato.
 */
export async function lerRelogioDosFatores(cliente: ClienteAuth): Promise<number | null> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc('meu_relogio_de_fatores');
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  const r = RelogioDosFatores.safeParse(resposta.data);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  if (r.data.mudou_em === null) return null;
  const ms = Date.parse(r.data.mudou_em);
  if (!Number.isFinite(ms)) throw new FalhaDeDependencia('banco');
  return Math.floor(ms / 1000);
}

/** O que a tela mostra de um cadastro novo. Nunca vai ao log (SD-080). */
export type CadastroDeFator = { ok: true; fatorId: string; qr: string; chave: string } | { ok: false; codigo: string };

/**
 * Cadastra um fator TOTP não verificado. `qr` é a imagem SVG em `data:`,
 * que o pacote já prefixa (`data:image/svg+xml;utf-8,`); aqui ela é
 * recodificada com `encodeURIComponent`, para o `src` do `<img>` não
 * depender de caracteres crus do SVG. Outro formato é recusado.
 *
 * @param nome - `friendlyName` único entre os fatores da pessoa.
 */
export async function cadastrarFatorTotp(cliente: ClienteAuth, nome: string): Promise<CadastroDeFator> {
  try {
    const { data, error } = await cliente.auth.mfa.enroll({ factorType: 'totp', friendlyName: nome, issuer: 'FeedSM' });
    if (error || !data) return { ok: false, codigo: error ? codigoDe(error) : 'sem_fator' };
    const qr = imagemDoQr(data.totp.qr_code);
    if (!qr || !/^[A-Z2-7]{16,128}$/.test(data.totp.secret)) return { ok: false, codigo: 'formato' };
    return { ok: true, fatorId: data.id, qr, chave: data.totp.secret };
  } catch {
    return { ok: false, codigo: 'sem_resposta' };
  }
}

const PREFIXO_DO_QR = 'data:image/svg+xml;utf-8,';

/** `data:` seguro para o `<img>` a partir do QR do pacote; null fora do formato esperado. */
export function imagemDoQr(qr: string): string | null {
  if (!qr.startsWith(PREFIXO_DO_QR)) return null;
  const svg = qr.slice(PREFIXO_DO_QR.length);
  if (!svg.trimStart().startsWith('<svg') || svg.length > 200_000) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Desafia e verifica o código contra um fator (o cadastro ou a confirmação). Sucesso eleva a sessão a aal2. */
export function verificarCodigoDoFator(cliente: ClienteAuth, fatorId: string, codigo: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.mfa.challengeAndVerify({ factorId: fatorId, code: codigo }));
}

function codigoDe(erro: unknown): string {
  const codigo = (erro as { code?: unknown } | null)?.code;
  return typeof codigo === 'string' ? codigo : 'desconhecido';
}

// ---------------------------------------------------------------------
// Convite (spec 0019, RF-G04 a RF-G07)
// ---------------------------------------------------------------------

const LinhaDoConvite = z.strictObject({
  nome: z.string(),
  email: z.string(),
  instalacao: z.string().nullable(),
  convidado_por: z.string().nullable(),
  primeiro_administrador: z.boolean(),
});
const RespostaDoConvite = z.array(LinhaDoConvite).max(1);

/** O que a TELA-005 e a TELA-006 mostram. */
export type Convite = { nome: string; email: string; instalacao: string | null; convidadoPor: string | null; primeiroAdministrador: boolean };

/**
 * Lê o convite da sessão em `public.ler_meu_convite()` (security definer,
 * só `auth.uid()`): o nome de quem convidou não é legível pela RLS.
 *
 * @returns O convite, ou null quando a sessão não é de convite pendente.
 * @throws FalhaDeDependencia quando o banco falha ou o formato muda.
 */
export async function lerMeuConvite(cliente: ClienteAuth): Promise<Convite | null> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc('ler_meu_convite');
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  const r = RespostaDoConvite.safeParse(resposta.data);
  if (!r.success) throw new FalhaDeDependencia('banco', r.error);
  const linha = r.data[0];
  if (!linha) return null;
  return {
    nome: linha.nome,
    email: linha.email,
    instalacao: linha.instalacao,
    convidadoPor: linha.convidado_por,
    primeiroAdministrador: linha.primeiro_administrador,
  };
}

/**
 * Registra o aceite da política de privacidade na auditoria (spec 0019,
 * RF-G07). O ator é o da sessão, decidido no banco. O IP não vai: o banco
 * ignora o `p_ip` de quem chama e grava nulo desde a migração 20261218100200
 * (revisão da spec 0019, achado 8); o parâmetro fica por R10.
 *
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function registrarAceiteDaPolitica(cliente: ClienteAuth, meta: MetadadosDeAuditoria): Promise<boolean> {
  return rpcBooleana(cliente, 'registrar_aceite_da_politica', { p_ip: null, p_id_correlacao: meta.idCorrelacao });
}

/**
 * Trilha e aviso do cadastro do segundo fator (revisão da spec 0019, achado
 * 5; migração 20261218100400). O banco confere a sessão em aal2 com o código
 * recente no `amr` e, desde a 0.18.2 (PEND-218, migração 20261218100700),
 * um fator TOTP verificado da própria pessoa criado na última hora em
 * `auth.mfa_factors`; grava uma vez por sessão e por fator; nenhum IP vai
 * (achado 8). Desde a 0.20.3 (migração 20261222100100), o aviso sai com
 * texto fixo e janela própria do tipo (`privado.avisar_seguranca_por_tipo`).
 *
 * @returns true quando gravou; false quando o banco não reconheceu o cadastro.
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function registrarSegundoFatorCadastrado(cliente: ClienteAuth, idCorrelacao: string): Promise<boolean> {
  return rpcBooleana(cliente, 'registrar_segundo_fator_cadastrado', { p_id_correlacao: idCorrelacao });
}

/**
 * Trilha e aviso do teto do dia do segundo fator (reconferência da spec
 * 0019, PEND-226; migração 20261218100800). O banco confere ele mesmo que a
 * chave `segundo_fator_dia` da sessão está cheia e grava uma vez por
 * bloqueio; nada vem de quem chama além da correlação. Desde a 0.20.3
 * (migração 20261222100200), o aviso sai com texto fixo e janela própria do
 * tipo; desde a emenda da PEND-232 (cópia vigente em 20261223200100), avisa
 * também cada administrador ativo menos a pessoa, com tipo próprio.
 *
 * @returns true quando gravou; false quando a chave não está cheia ou o bloqueio já estava na trilha.
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function registrarTetoDoSegundoFator(cliente: ClienteAuth, idCorrelacao: string): Promise<boolean> {
  return rpcBooleana(cliente, 'registrar_teto_do_segundo_fator', { p_id_correlacao: idCorrelacao });
}

/** Ações aceitas por public.registrar_evento_de_acesso (lista fechada na migração). */
export type AcaoDeAcesso = 'login' | 'acesso_negado_administracao' | 'sessoes_encerradas_outros';

/**
 * Metadados da requisição. Desde a spec 0022 (RF-J01 a RF-J03, PEND-219) só
 * o `idCorrelacao` vai às RPCs da trilha: o `p_ip` vem de quem chama (a Data
 * API aceita qualquer valor), e o banco grava IP nulo; o código manda null.
 */
export type MetadadosDeAuditoria = { ip: string | null; idCorrelacao: string };

/**
 * Grava um evento de acesso na auditoria (RN-519, RN-532). O ator é o da
 * sessão, decidido no banco.
 *
 * @returns true quando o banco gravou (login de quem não é admin nem auditor não grava).
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function registrarEventoDeAcesso(cliente: ClienteAuth, acao: AcaoDeAcesso, meta: MetadadosDeAuditoria): Promise<boolean> {
  // Spec 0022 (RF-J02): o banco ignora o `p_ip` desde 20261223100100.
  return rpcBooleana(cliente, 'registrar_evento_de_acesso', { p_acao: acao, p_ip: null, p_id_correlacao: meta.idCorrelacao });
}

/** Motivos aceitos por public.concluir_definicao_de_senha. */
export type MotivoDeSenha = 'convite' | 'primeiro_acesso' | 'recuperacao';

/**
 * Depois de gravar a senha: zera a marca de troca pendente, audita e, no
 * convite do primeiro administrador, conclui o bootstrap (RN-547).
 *
 * @returns true quando o bootstrap foi concluído nesta chamada.
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function concluirDefinicaoDeSenha(cliente: ClienteAuth, motivo: MotivoDeSenha, meta: MetadadosDeAuditoria): Promise<boolean> {
  // Spec 0022 (RF-J01): o banco ignora o `p_ip` desde 20261223100000.
  return rpcBooleana(cliente, 'concluir_definicao_de_senha', { p_motivo: motivo, p_ip: null, p_id_correlacao: meta.idCorrelacao });
}

async function rpcBooleana(cliente: ClienteAuth, nome: string, argumentos: Record<string, unknown>): Promise<boolean> {
  let resposta: { data: unknown; error: unknown };
  try {
    resposta = await cliente.rpc(nome, argumentos);
  } catch (causa) {
    throw new FalhaDeDependencia('banco', causa);
  }
  if (resposta.error) throw new FalhaDeDependencia('banco', resposta.error);
  return resposta.data === true;
}
