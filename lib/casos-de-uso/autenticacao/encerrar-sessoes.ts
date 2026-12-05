/**
 * Sair (só esta sessão) e sair dos outros dispositivos (RN-510, RF-429, P-042).
 * Spec 0003, RF-A06 e RF-A07.
 *
 * O pacote encerra todas as sessões quando o escopo é omitido ('global');
 * aqui o escopo é sempre explícito.
 */
import { MENSAGENS, type EstadoDoFormulario } from '@/lib/dominio/autenticacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { metadados, type ContextoAutenticacao } from './contexto';

/**
 * Encerra a sessão atual. Falha do Auth não impede a saída: os cookies locais
 * são apagados pelo cliente mesmo assim (escopo 'local'), e a porta manda para
 * /entrar.
 */
export async function sair(contexto: ContextoAutenticacao): Promise<void> {
  const r = await contexto.dados.autenticacao.encerrarSessoes('local');
  if (!r.ok) log.aviso('autenticacao.saida_com_falha', { id_correlacao: contexto.idCorrelacao, codigo_erro: r.codigo });
}

/**
 * Encerra todas as outras sessões e mantém a atual; grava na auditoria.
 *
 * @returns `ok: true`, ou a mensagem de falha.
 */
export async function sairDosOutrosDispositivos(contexto: ContextoAutenticacao): Promise<EstadoDoFormulario> {
  const { dados, idCorrelacao } = contexto;
  const r = await dados.autenticacao.encerrarSessoes('others');
  if (!r.ok) {
    log.aviso('autenticacao.outras_sessoes_mantidas', { id_correlacao: idCorrelacao, codigo_erro: r.codigo });
    return { ok: false, mensagem: MENSAGENS.sessoesNaoEncerradas };
  }
  try {
    await dados.autenticacao.registrarEventoDeAcesso('sessoes_encerradas_outros', metadados(contexto));
  } catch (erro) {
    log.erro('autenticacao.auditoria_falhou', { id_correlacao: idCorrelacao, codigo_erro: 'sessoes_encerradas_outros', pilha: pilhaSemMensagem(erro) });
  }
  return { ok: true };
}
