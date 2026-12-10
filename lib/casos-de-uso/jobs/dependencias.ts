/**
 * Dependências reais dos jobs (specs 0005, 0008 e 0011): repositórios sobre `POSTGRES_URL`,
 * provedor de e-mail só quando a chave e o remetente existem (sem eles, nada
 * vai à rede) e o log da aplicação. Só as portas de entrada importam daqui.
 */
import 'server-only';
import { env } from '@/lib/env';
import { repositorioContas } from '@/lib/dados/contas';
import { repositorioFilas } from '@/lib/dados/filas';
import { repositorioRetencao } from '@/lib/dados/retencao';
import { criarProvedorResend } from '@/lib/integracoes/email/resend';
import type { ProvedorEmail } from '@/lib/integracoes/email/tipos';
import { log } from '@/lib/observabilidade';
import type { DependenciasTique } from './tique';

let email: ProvedorEmail | null | undefined;

/** Monta as dependências na primeira chamada (importar não abre conexão). */
export function dependenciasDosJobs(): DependenciasTique {
  if (email === undefined) {
    email = env.EMAIL_PROVEDOR_CHAVE_API && env.EMAIL_REMETENTE_PADRAO
      ? criarProvedorResend({ chaveApi: env.EMAIL_PROVEDOR_CHAVE_API, remetente: env.EMAIL_REMETENTE_PADRAO })
      : null;
  }
  // Spec 0008 e 0011: sem adaptador do Auth Admin e do Storage (a
  // verificar), as pendências externas e os pedidos de conta esperam na
  // fila; a retenção roda.
  return {
    filas: repositorioFilas(), email, plano: env.FEEDSM_PLANO_VERCEL, log,
    retencao: { retencao: repositorioRetencao(), porta: null },
    contas: { contas: repositorioContas(), porta: null },
  };
}
