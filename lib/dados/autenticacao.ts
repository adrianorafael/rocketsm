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
 * lib/types.d.ts, VerifyTokenHashParams), 2026-12-11.
 */
import 'server-only';
import { z } from 'zod';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { PAPEIS, type Autorizacao, type NivelDeGarantia, nivelDoClaim, type Papel } from '@/lib/dominio/autenticacao';

type RespostaAuth = { error: { code?: string | undefined } | null };

/**
 * O mínimo do cliente do Supabase que este módulo usa. O cliente real de
 * lib/supabase/servidor.ts satisfaz o tipo; os testes passam um falso.
 */
export type ClienteAuth = {
  auth: {
    getClaims(): Promise<{ data: { claims: { sub: string; aal?: unknown; amr?: unknown } } | null; error: unknown }>;
    signInWithPassword(credenciais: { email: string; password: string }): Promise<RespostaAuth>;
    signOut(opcoes: { scope: 'global' | 'local' | 'others' }): Promise<{ error: unknown }>;
    resetPasswordForEmail(email: string, opcoes: { redirectTo: string }): Promise<{ error: unknown }>;
    updateUser(atributos: { password: string }): Promise<RespostaAuth>;
    refreshSession(): Promise<{ error: unknown }>;
    // `data` como unknown: `redirectType` vem no retorno em tempo de execução, mas não no tipo público (ver trocarCodigoPorSessao).
    exchangeCodeForSession(codigo: string): Promise<{ data: unknown; error: unknown }>;
    verifyOtp(parametros: { token_hash: string; type: 'recovery' }): Promise<{ error: unknown }>;
    mfa: {
      listFactors(): Promise<{ data: { totp: { id: string }[] } | null; error: unknown }>;
      challengeAndVerify(parametros: { factorId: string; code: string }): Promise<RespostaAuth>;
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
export type Identidade = { usuarioId: string; aal: NivelDeGarantia; metodos: readonly string[]; recuperacaoEm: number | null };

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
  if (!Array.isArray(amr)) return null;
  let maior: number | null = null;
  for (const item of amr as unknown[]) {
    const entrada = item as { method?: unknown; timestamp?: unknown } | null;
    if (typeof entrada !== 'object' || entrada === null || entrada.method !== 'recovery') continue;
    if (typeof entrada.timestamp !== 'number' || !Number.isFinite(entrada.timestamp)) continue;
    if (maior === null || entrada.timestamp > maior) maior = entrada.timestamp;
  }
  return maior;
}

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

/** Verifica o `token_hash` do link de recuperação e grava a sessão (spec 0018, RF-E08). */
export function verificarLinkDeRecuperacao(cliente: ClienteAuth, tokenHash: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }));
}

/** Grava a senha nova da sessão atual (RN-547, RN-508, RN-509). */
export function gravarSenha(cliente: ClienteAuth, senha: string): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.updateUser({ password: senha }));
}

/** Renova o token depois da troca de senha (RN-547). */
export function renovarSessao(cliente: ClienteAuth): Promise<ResultadoAuth> {
  return chamar(() => cliente.auth.refreshSession());
}

/**
 * Verifica um código TOTP contra o primeiro fator verificado da pessoa. Com
 * sucesso, o Auth eleva a sessão a aal2.
 *
 * @returns `sem_fator` quando não há fator verificado.
 */
export async function verificarCodigoTotp(cliente: ClienteAuth, codigo: string): Promise<ResultadoAuth> {
  try {
    const { data, error } = await cliente.auth.mfa.listFactors();
    const fator = error ? undefined : data?.totp[0];
    if (!fator) return { ok: false, codigo: 'sem_fator' };
    return resultadoDe(await cliente.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo }));
  } catch {
    return { ok: false, codigo: 'sem_resposta' };
  }
}

/** Ações aceitas por public.registrar_evento_de_acesso (lista fechada na migração). */
export type AcaoDeAcesso = 'login' | 'acesso_negado_administracao' | 'sessoes_encerradas_outros';

/** Metadados que o servidor declara na linha de auditoria. */
export type MetadadosDeAuditoria = { ip: string | null; idCorrelacao: string };

/**
 * Grava um evento de acesso na auditoria (RN-519, RN-532). O ator é o da
 * sessão, decidido no banco.
 *
 * @returns true quando o banco gravou (login de quem não é admin nem auditor não grava).
 * @throws FalhaDeDependencia quando o banco falha.
 */
export async function registrarEventoDeAcesso(cliente: ClienteAuth, acao: AcaoDeAcesso, meta: MetadadosDeAuditoria): Promise<boolean> {
  return rpcBooleana(cliente, 'registrar_evento_de_acesso', { p_acao: acao, p_ip: meta.ip, p_id_correlacao: meta.idCorrelacao });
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
  return rpcBooleana(cliente, 'concluir_definicao_de_senha', { p_motivo: motivo, p_ip: meta.ip, p_id_correlacao: meta.idCorrelacao });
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
