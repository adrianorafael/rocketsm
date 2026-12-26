/**
 * A guarda da conta (spec 0030, Emenda E3), uma função só para trocar senha,
 * trocar de aplicativo, descartar e remover. Falha fechada: lista de fatores
 * que não responde nunca vira "sem fator".
 */
import { guardaDaConta } from '@/lib/dominio/conta/guarda';
import { MENSAGENS_DA_CONTA } from '@/lib/dominio/conta/seguranca';
import type { CodigoDeErro } from '@/lib/dominio/erros';
import type { FatorDaConta, Identidade } from '@/lib/dados/autenticacao';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log } from '@/lib/observabilidade';
import type { ContextoAutenticacao } from '../autenticacao/contexto';

type Recusa = Extract<EstadoDaAcaoDeRegistro<never>, { ok: false }>;

export function recusa(codigo: CodigoDeErro | 'falha_de_dependencia', mensagem: string, campos?: Partial<Record<string, string>>): Recusa {
  return campos ? { ok: false, codigo, mensagem, campos } : { ok: false, codigo, mensagem };
}

export type GuardaConferida =
  | { ok: true; identidade: Identidade; fatores: { totpVerificados: readonly FatorDaConta[]; totpNaoVerificados: readonly FatorDaConta[] } }
  | { ok: false; estado: Recusa };

export async function conferirGuardaDaConta(contexto: ContextoAutenticacao & { agora: () => Date }): Promise<GuardaConferida> {
  const { dados, idCorrelacao } = contexto;
  const identidade = await dados.autenticacao.lerIdentidade();
  const fatores = await dados.autenticacao.listarFatores();
  if (!identidade || !fatores.ok) {
    log.aviso('conta.guarda_indisponivel', { id_correlacao: idCorrelacao, codigo_erro: fatores.ok ? 'sem_identidade' : fatores.codigo });
    return { ok: false, estado: recusa('falha_de_dependencia', MENSAGENS_DA_CONTA.naoConferido) };
  }
  const agora = Math.floor(contexto.agora().getTime() / 1000);
  if (guardaDaConta(identidade, fatores.verificados, agora) === 'codigo') {
    return {
      ok: false,
      estado: { ...recusa('reautenticacao_exigida', MENSAGENS_DA_CONTA.confirmeQueEVoce), reautenticacao: 'codigo' },
    };
  }
  return { ok: true, identidade, fatores };
}
