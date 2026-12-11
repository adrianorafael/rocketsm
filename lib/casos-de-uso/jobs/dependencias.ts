/**
 * Dependências reais dos jobs (specs 0005, 0008, 0011 e 0012): repositórios sobre `POSTGRES_URL`,
 * provedor de e-mail só quando a chave e o remetente existem (sem eles, nada
 * vai à rede), o adaptador do Auth Admin e do Storage (`lib/supabase/admin.ts`,
 * com a secret key) e o log da aplicação. Só as portas de entrada importam daqui.
 */
import 'server-only';
import { env } from '@/lib/env';
import { repositorioContas } from '@/lib/dados/contas';
import { repositorioFilas } from '@/lib/dados/filas';
import { repositorioRetencao } from '@/lib/dados/retencao';
import { criarClienteAdmin, criarPortaContas, criarPortaLgpd, type ClienteAuthAdmin } from '@/lib/supabase/admin';
import { criarProvedorResend } from '@/lib/integracoes/email/resend';
import type { ProvedorEmail } from '@/lib/integracoes/email/tipos';
import { log } from '@/lib/observabilidade';
import type { DependenciasTique } from './tique';

let email: ProvedorEmail | null | undefined;
let admin: ClienteAuthAdmin | undefined;

/** Monta as dependências na primeira chamada (importar não abre conexão). */
export function dependenciasDosJobs(): DependenciasTique {
  if (email === undefined) {
    email = env.EMAIL_PROVEDOR_CHAVE_API && env.EMAIL_REMETENTE_PADRAO
      ? criarProvedorResend({ chaveApi: env.EMAIL_PROVEDOR_CHAVE_API, remetente: env.EMAIL_REMETENTE_PADRAO })
      : null;
  }
  // Spec 0012: o cliente com a secret key nasce aqui, na primeira volta do
  // tique, e só as etapas `retencao` e `contas` o recebem.
  admin ??= criarClienteAdmin();
  const contas = repositorioContas();
  return {
    filas: repositorioFilas(), email, plano: env.FEEDSM_PLANO_VERCEL, log,
    retencao: { retencao: repositorioRetencao(), porta: criarPortaLgpd(admin) },
    contas: {
      contas,
      porta: criarPortaContas(admin, {
        contaPorEmail: (e) => contas.contaPorEmail(e), email, site: env.NEXT_PUBLIC_SITE_URL,
      }),
    },
  };
}
