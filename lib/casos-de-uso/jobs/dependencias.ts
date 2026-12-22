/**
 * Dependências reais dos jobs (specs 0005, 0008, 0011, 0012 e 0014): repositórios sobre `POSTGRES_URL`,
 * provedor de e-mail só quando a chave e o remetente existem (sem eles, nada
 * vai à rede), o adaptador do Auth Admin e do Storage (`lib/supabase/admin.ts`,
 * com a secret key) e o log da aplicação. Só as portas de entrada importam daqui.
 * Spec 0014: o envio conferido (lib/integracoes/http/saida.ts), a cifragem
 * de integrações e a assinatura dos webhooks de saída, para as etapas
 * `webhooks_saida` e `segredos`, e o modelo do e-mail de troca de endereço.
 * Spec 0016: a cifragem de dados para a etapa `dados_cifrados` e o canal do
 * Teams por grupo (envio conferido, limite por URL no Postgres).
 * Spec 0017: o resumo dos e-mails retidos e a marca do canal com problema.
 */
import 'server-only';
import { cifrar, decifrar, versaoAtual } from '@/lib/cifragem';
import { env } from '@/lib/env';
import { repositorioContas, repositorioFatores } from '@/lib/dados/contas';
import { repositorioFilas, repositorioIncidentes, repositorioResumos, repositorioSaida } from '@/lib/dados/filas';
import { limitador } from '@/lib/dados/limite';
import { postarConferido } from '@/lib/integracoes/http/saida';
import { assinarWebhook } from '@/lib/seguranca/assinatura-webhook';
import { repositorioRetencao } from '@/lib/dados/retencao';
import { criarClienteAdmin, criarPortaContas, criarPortaLgpd, type ClienteAuthAdmin } from '@/lib/supabase/admin';
import { criarProvedorResend } from '@/lib/integracoes/email/resend';
import type { ProvedorEmail } from '@/lib/integracoes/email/tipos';
import { log } from '@/lib/observabilidade';
import { criarCanalTeams } from './canal-teams';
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
  const saida = repositorioSaida();
  const resumos = repositorioResumos();
  const decifrarIntegracao = (cifrado: Buffer, nonce: Buffer, aad: string) => decifrar(cifrado, nonce, aad, 'integracoes');
  const postar = (url: string, corpo: string, cabecalhos: Record<string, string>) => postarConferido(url, corpo, cabecalhos);
  return {
    filas: repositorioFilas(), email, plano: env.FEEDSM_PLANO_VERCEL, log,
    resumosEmail: resumos, problemas: resumos,
    teams: criarCanalTeams({ saida, decifrar: decifrarIntegracao, postar, limite: limitador() }),
    webhooksSaida: {
      saida, decifrar: decifrarIntegracao, assinar: assinarWebhook,
      postar,
      instalacao: new URL(env.NEXT_PUBLIC_SITE_URL).host,
    },
    segredos: {
      saida, versaoAtual: versaoAtual('integracoes'), decifrar: decifrarIntegracao,
      cifrar: (texto, aad) => cifrar(texto, aad, 'integracoes'),
    },
    dadosCifrados: {
      saida, versaoAtual: versaoAtual('dados'),
      decifrar: (cifrado, nonce, aad) => decifrar(cifrado, nonce, aad, 'dados'),
      cifrar: (texto, aad) => cifrar(texto, aad, 'dados'),
    },
    retencao: { retencao: repositorioRetencao(), porta: criarPortaLgpd(admin) },
    fatores: { fatores: repositorioFatores() },
    incidentes: repositorioIncidentes(),
    contas: {
      contas,
      porta: criarPortaContas(admin, {
        contaPorEmail: (e) => contas.contaPorEmail(e), email, site: env.NEXT_PUBLIC_SITE_URL,
        modeloDeConta: (codigo) => saida.modeloDeConta(codigo),
      }),
    },
  };
}
