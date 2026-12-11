/**
 * Aceite da política de privacidade no convite (spec 0019, RF-G07; P-262
 * proposta). Grava na auditoria por `public.registrar_aceite_da_politica`,
 * que só aceita a própria conta de convite ou seed com a troca pendente e
 * não grava a segunda vez. A ação chama isto ANTES de definir a senha: com a
 * ordem inversa, uma falha aqui deixaria a conta sem a troca pendente e sem
 * o aceite.
 */
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { metadados, type ContextoAutenticacao } from './contexto';

/** @returns true quando o aceite está na trilha; recusa ou falha do banco vira false, com o log (sem a mensagem do banco). */
export async function registrarAceiteDaPolitica(contexto: ContextoAutenticacao): Promise<boolean> {
  try {
    if (await contexto.dados.autenticacao.registrarAceiteDaPolitica(metadados(contexto))) return true;
    log.aviso('autenticacao.aceite_nao_registrado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'recusado' });
  } catch (erro) {
    log.erro('autenticacao.aceite_nao_registrado', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'banco', pilha: pilhaSemMensagem(erro) });
  }
  return false;
}
