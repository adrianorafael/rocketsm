/**
 * Adaptador do Auth Admin e do Storage com a secret key (spec 0012, RF-V01 a
 * RF-V05; ADR 0025, item 3; ADR 0036). Importado só por
 * lib/casos-de-uso/jobs/dependencias.ts: as etapas `contas` e `retencao` do
 * tique são as únicas que falam com o Auth Admin (o lint e
 * tests/unit/arquitetura.test.ts recusam outro importador).
 *
 * Chamadas conferidas em @supabase/auth-js 2.120.0 (GoTrueAdminApi.d.ts,
 * GoTrueClient.d.ts, lib/types.d.ts, lib/error-codes.d.ts) e
 * @supabase/storage-js (dist/index.d.mts), dentro de supabase-js 2.120.0:
 * `admin.inviteUserByEmail(email, { data, redirectTo })`,
 * `admin.createUser({ email, email_confirm, user_metadata })`,
 * `admin.updateUserById(id, { ban_duration, email, email_confirm, user_metadata })`,
 * `admin.generateLink({ type: 'email_change_new', email, newEmail, options })`,
 * `admin.generateLink({ type: 'invite', email, options: { data, redirectTo } })` e
 * `admin.generateLink({ type: 'recovery', email, options: { redirectTo } })`
 * (spec 0016; `GenerateInviteOrMagiclinkParams`, `GenerateRecoveryLinkParams`
 * e `GenerateLinkResponse` com `properties.action_link` e `user`),
 * `admin.mfa.listFactors({ userId })` e `admin.mfa.deleteFactor({ id, userId })`
 * (marcadas `@experimental`), `resetPasswordForEmail(email, { redirectTo })`
 * e `storage.from(bucket).remove([caminho])`. Todas devolvem
 * `{ data, error }`; o erro vira `ErroDoAuth` com o `code` curto, nunca a
 * mensagem, o e-mail ou o link (SD-080).
 *
 * A verificar num projeto (PEND-060, CT-V09): o reenvio de convite pela
 * recuperação de senha, o código `email_exists` na conta criada antes, se o
 * "secure email change" exige também o link do endereço atual, se um
 * segundo `generateLink` invalida o primeiro, e os fatores. Spec 0016
 * (RF-Y13, divergência 12): com provedor de e-mail, o convite e o link de
 * senha saem pelo `generateLink` e pelos modelos `conta_convite_email` e
 * `conta_definir_senha_email`; que o `generateLink` não manda o e-mail do
 * próprio Auth e que o `invite` cria a conta como o `inviteUserByEmail`
 * estão a verificar num projeto (PEND-060). Sem provedor, o caminho da
 * spec 0012.
 *
 * Spec 0019 (RF-G01; ADR 0044 proposta): o link do convite e o de senha
 * nunca são o `action_link` (que passa pelo `/verify` do Auth e volta com a
 * sessão no fragmento, que o servidor não vê). O FeedSM monta
 * `/confirmar-acesso?token_hash=<properties.hashed_token>&type=invite|recovery`,
 * e a página troca o `token_hash` por sessão com `verifyOtp` no POST.
 * `hashed_token` conferido em `GenerateLinkProperties` (lib/types.d.ts).
 * Sem provedor, o `redirectTo` é `/confirmar-acesso` e o modelo de e-mail do
 * projeto precisa do mesmo formato (docs/manutencao.md; a verificar).
 * Spec 0020: a montagem mora em `lib/dominio/link-de-acesso.ts`, a mesma que o
 * seed do primeiro administrador usa.
 */
import 'server-only';
import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { PortaContasExterna } from '@/lib/casos-de-uso/jobs/contas';
import type { PortaLgpdExterna } from '@/lib/casos-de-uso/jobs/retencao';
import {
  CONVITE_DE_FABRICA, DEFINIR_SENHA_DE_FABRICA, mensagemDeConta, type ModeloAtivo, type TextoDeFabrica,
} from '@/lib/dominio/notificacoes/modelos';
import { env } from '@/lib/env';
import { linkDeAcesso } from '@/lib/dominio/link-de-acesso';
import type { ProvedorEmail } from '@/lib/integracoes/email/tipos';
import { rota, urlAbsoluta } from '@/lib/rotas';

/** O erro do Auth ou do Storage como chega: só o que se lê aqui. */
type ErroBruto = { name: string; code?: string | undefined };
type RespostaDeUsuario = { data: { user: { id: string } | null }; error: ErroBruto | null };

/** O pedaço do cliente do Supabase que o adaptador usa (o cliente real cabe nele). */
export type ClienteAuthAdmin = {
  auth: {
    resetPasswordForEmail(email: string, opcoes?: { redirectTo?: string }): Promise<{ error: ErroBruto | null }>;
    admin: {
      inviteUserByEmail(email: string, opcoes?: { data?: object; redirectTo?: string }): Promise<RespostaDeUsuario>;
      createUser(atributos: { email: string; email_confirm: boolean; user_metadata: object }): Promise<RespostaDeUsuario>;
      updateUserById(id: string, atributos: {
        ban_duration?: string; email?: string; email_confirm?: boolean; user_metadata?: object;
      }): Promise<RespostaDeUsuario>;
      generateLink(p:
        | { type: 'email_change_new'; email: string; newEmail: string; options?: { redirectTo?: string } }
        | { type: 'invite'; email: string; options?: { data?: object; redirectTo?: string } }
        | { type: 'recovery'; email: string; options?: { redirectTo?: string } }): Promise<{
        data: { properties: { action_link: string; hashed_token?: string } | null; user?: { id: string } | null }; error: ErroBruto | null;
      }>;
      mfa: {
        listFactors(p: { userId: string }): Promise<{ data: { factors: { id: string }[] } | null; error: ErroBruto | null }>;
        deleteFactor(p: { id: string; userId: string }): Promise<{ error: ErroBruto | null }>;
      };
    };
  };
  storage: { from(bucket: string): { remove(caminhos: string[]): Promise<{ error: ErroBruto | null }> } };
};

/** Falha do Auth ou do Storage; `code` é curto e sem dado pessoal (vai para `ultimo_erro`). */
export class ErroDoAuth extends Error {
  override readonly name = 'ErroDoAuth';
  readonly code: string;
  constructor(codigo: string) {
    super(codigo);
    this.code = codigo.slice(0, 40);
  }
}

function lancar(erro: ErroBruto | null): void {
  if (erro) throw new ErroDoAuth(erro.code || erro.name || 'desconhecido');
}

/** "Cem anos": `ban_duration` aceita só unidades até `h` (lib/types.d.ts). */
export const BANIMENTO = '876000h';
/** Códigos do Auth para conta que já existe (lib/error-codes.d.ts). */
const CONTA_EXISTE: ReadonlySet<string> = new Set(['email_exists', 'user_already_exists']);

/** Cliente com a secret key, sem sessão guardada nem renovada. */
export function criarClienteAdmin(): ClienteAuthAdmin {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type OpcoesDaPortaDeContas = {
  /** `privado.conta_auth_por_email` pela conexão dos jobs (lib/dados/contas.ts). */
  contaPorEmail(email: string): Promise<string | null>;
  /**
   * Provedor da instalação; sem ele, a troca de e-mail falha e fica na fila,
   * e o convite e o link de senha saem pelo e-mail do próprio Auth.
   */
  email: ProvedorEmail | null;
  /** Base dos links (NEXT_PUBLIC_SITE_URL). */
  site: string;
  /** Spec 0014 (PEND-073): `privado.modelo_de_conta`; sem ele ou com erro, o texto de fábrica. */
  modeloDeConta?: (codigo: string) => Promise<ModeloAtivo | undefined>;
};

/**
 * Porta da etapa `contas` (RF-V02, RF-V03, RF-V08, RF-V09).
 *
 * @param cliente - Cliente com a secret key (`criarClienteAdmin`) ou um dublê.
 */
export function criarPortaContas(cliente: ClienteAuthAdmin, o: OpcoesDaPortaDeContas): PortaContasExterna {
  const admin = cliente.auth.admin;
  // Os links do e-mail chegam por /confirmar-acesso (spec 0019, RF-G01).
  const destinoDosLinks = urlAbsoluta(o.site, rota('confirmar-acesso'));

  /** Manda o link pelo provedor, com o modelo ativo ou o texto de fábrica; a chave é o hash do link. */
  async function enviarPeloModelo(
    provedor: ProvedorEmail, para: string, link: string, codigo: string, fabrica: TextoDeFabrica, nome: string,
  ): Promise<void> {
    const chave = `${codigo}-` + createHash('sha256').update(link).digest('hex').slice(0, 32);
    const modelo = await o.modeloDeConta?.(codigo).catch(() => undefined);
    const envio = await provedor.enviar({ para, ...mensagemDeConta(modelo, link, fabrica, nome) }, chave);
    if (envio.tipo === 'falha') throw new ErroDoAuth(`email_${envio.codigo}`);
  }

  /** Link do e-mail a partir do `hashed_token`, no formato que `/confirmar-acesso` aceita. */
  function linkDe(r: { data: { properties: { hashed_token?: string } | null }; error: ErroBruto | null }, tipo: 'invite' | 'recovery'): string {
    lancar(r.error);
    // O mesmo formato do seed do primeiro administrador (spec 0020, RF-H03).
    const link = linkDeAcesso(destinoDosLinks, r.data.properties?.hashed_token, tipo);
    if (!link) throw new ErroDoAuth('sem_link');
    return link;
  }

  async function enviarLinkDeSenha(email: string, nome: string): Promise<void> {
    if (!o.email) {
      lancar((await cliente.auth.resetPasswordForEmail(email, { redirectTo: destinoDosLinks })).error);
      return;
    }
    const link = linkDe(await admin.generateLink({ type: 'recovery', email, options: { redirectTo: destinoDosLinks } }), 'recovery');
    await enviarPeloModelo(o.email, email, link, 'conta_definir_senha_email', DEFINIR_SENHA_DE_FABRICA, nome);
  }

  /** Convite com provedor: o Auth cria a conta e devolve o link, o FeedSM manda o e-mail. */
  async function convidarPeloModelo(provedor: ProvedorEmail, email: string, nome: string): Promise<RespostaDeUsuario & { link?: string }> {
    const r = await admin.generateLink({ type: 'invite', email, options: { data: { nome }, redirectTo: destinoDosLinks } });
    if (r.error) return { data: { user: null }, error: r.error };
    const link = linkDe(r, 'invite');
    return { data: { user: r.data.user ?? null }, error: null, link };
  }

  async function removerFatores(usuarioId: string): Promise<void> {
    const r = await admin.mfa.listFactors({ userId: usuarioId });
    lancar(r.error);
    for (const f of r.data?.factors ?? []) lancar((await admin.mfa.deleteFactor({ id: f.id, userId: usuarioId })).error);
  }

  return {
    async criarConta(p) {
      // Reenvio com a conta já criada: só o link de novo.
      if (p.usuarioId) {
        await enviarLinkDeSenha(p.email, p.nome);
        return p.usuarioId;
      }
      const provedor = o.email;
      const r: RespostaDeUsuario & { link?: string } = p.modo !== 'convite'
        ? await admin.createUser({ email: p.email, email_confirm: true, user_metadata: { nome: p.nome } })
        : provedor
          ? await convidarPeloModelo(provedor, p.email, p.nome)
          : await admin.inviteUserByEmail(p.email, { data: { nome: p.nome }, redirectTo: destinoDosLinks });
      if (r.error) {
        // Conta criada numa tentativa anterior que falhou depois.
        const existente = CONTA_EXISTE.has(r.error.code ?? '') ? await o.contaPorEmail(p.email) : null;
        if (!existente) throw new ErroDoAuth(r.error.code || r.error.name);
        await enviarLinkDeSenha(p.email, p.nome);
        return existente;
      }
      const id = r.data.user?.id;
      if (!id) throw new ErroDoAuth('sem_usuario');
      if (p.modo === 'cadastro') await enviarLinkDeSenha(p.email, p.nome);
      // A conta já existe: se o e-mail falhar, a nova tentativa acha a conta e manda o link de senha.
      if (r.link && provedor) await enviarPeloModelo(provedor, p.email, r.link, 'conta_convite_email', CONVITE_DE_FABRICA, p.nome);
      return id;
    },
    async banir(usuarioId) {
      lancar((await admin.updateUserById(usuarioId, { ban_duration: BANIMENTO })).error);
    },
    async desbanir(usuarioId) {
      lancar((await admin.updateUserById(usuarioId, { ban_duration: 'none' })).error);
    },
    async trocarEmail(usuarioId, emailAtual, novoEmail) {
      if (!o.email) throw new ErroDoAuth('sem_provedor_de_email');
      const r = await admin.generateLink({ type: 'email_change_new', email: emailAtual, newEmail: novoEmail, options: { redirectTo: o.site } });
      lancar(r.error);
      const link = r.data.properties?.action_link;
      if (!link) throw new ErroDoAuth('sem_link');
      // Um e-mail por link gerado: a chave é o hash do link (nunca o endereço).
      // Se um segundo generateLink invalida o primeiro, a verificar (PEND-060).
      const chave = 'troca-email-' + createHash('sha256').update(link).digest('hex').slice(0, 32);
      const modelo = await o.modeloDeConta?.('conta_troca_email').catch(() => undefined);
      const envio = await o.email.enviar({ para: novoEmail, ...mensagemDeConta(modelo, link) }, chave);
      if (envio.tipo === 'falha') throw new ErroDoAuth(`email_${envio.codigo}`);
    },
    removerFatores,
  };
}

/**
 * Porta da etapa `retencao` (RF-V05, spec 0008 RF-L07): anonimiza a conta no
 * Auth (e-mail inválido confirmado, metadados apagados, banida e sem
 * fatores) e remove objeto do Storage.
 */
export function criarPortaLgpd(cliente: ClienteAuthAdmin): PortaLgpdExterna {
  const admin = cliente.auth.admin;
  return {
    async anonimizarConta(usuarioId) {
      lancar((await admin.updateUserById(usuarioId, {
        email: `anonimizado+${usuarioId}@feedsm.invalid`, email_confirm: true, user_metadata: {}, ban_duration: BANIMENTO,
      })).error);
      const r = await admin.mfa.listFactors({ userId: usuarioId });
      lancar(r.error);
      for (const f of r.data?.factors ?? []) lancar((await admin.mfa.deleteFactor({ id: f.id, userId: usuarioId })).error);
    },
    removerObjeto(bucket, caminho) {
      return cliente.storage.from(bucket).remove([caminho]).then((r) => lancar(r.error));
    },
  };
}
