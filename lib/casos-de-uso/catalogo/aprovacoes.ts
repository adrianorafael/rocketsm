/**
 * Aprovações e delegação (spec 0007, RF-C12, RF-C13; RN-405 a RN-422).
 * O domínio recusa com a mensagem; o banco é a barreira (quem pode decidir,
 * envolvido no registro, escopo da delegação).
 */
import { APROVACAO_INDISPONIVEL, textoDaDecisaoAnterior } from '@/lib/dominio/aprovacoes/central';
import { validarDecisao, validarDelegacao } from '@/lib/dominio/aprovacoes/decisao';
import type { EntradaCriarDelegacao, EntradaDecidirAprovacao, EntradaDecidirPeloNumero } from '@/lib/dominio/catalogo/entradas';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import type { AprovacaoPendente } from '@/lib/dados/catalogo';
import type { ContextoCatalogo } from './contexto';

/**
 * Aprova ou rejeita. Rejeição pede motivo de pelo menos 10 caracteres
 * (RN-408); o efeito no RITM vem do gatilho do banco.
 */
export async function decidirAprovacao(contexto: ContextoCatalogo, entrada: EntradaDecidirAprovacao): Promise<Resultado<{ id: number }>> {
  const d = validarDecisao(entrada.decisao, entrada.comentario, entrada.exigeJustificativa);
  if (!d.ok) return d;
  return contexto.dados.catalogo.decidirAprovacao(entrada.aprovacaoId, d.valor.decisao, d.valor.comentario);
}

/**
 * A decisão das telas (spec 0028, emenda, E3): relê a APR pelo número e só
 * então decide, com o id e a exigência de justificativa do servidor. A que
 * já não se decide volta com o estado atual na mensagem (RF-RA08).
 */
export async function decidirPeloNumero(contexto: ContextoCatalogo, entrada: EntradaDecidirPeloNumero): Promise<Resultado<{ numero: string; decisao: 'aprovada' | 'rejeitada' }>> {
  const a = await contexto.dados.aprovacoes.ler(entrada.numero);
  if (!a || !a.podeDecidir) {
    const mensagem = a?.decisao ? textoDaDecisaoAnterior(a.decididoEm === null ? null : dataEHora(a.decididoEm), a.decisao.por) : APROVACAO_INDISPONIVEL;
    return falha(new ErroDeDominio('nao_encontrado', mensagem));
  }
  const r = await decidirAprovacao(contexto, {
    aprovacaoId: a.id, decisao: entrada.decisao, comentario: entrada.comentario, exigeJustificativa: a.exigeJustificativa,
  });
  return r.ok ? sucesso({ numero: a.numero, decisao: entrada.decisao }) : r;
}

/** Cria a delegação do próprio delegante (RN-418 a RN-421). */
export async function criarDelegacao(contexto: ContextoCatalogo, entrada: EntradaCriarDelegacao): Promise<Resultado<{ id: number }>> {
  const d = validarDelegacao(
    { delegadoId: entrada.delegadoId, inicio: entrada.inicio, fim: entrada.fim, escopo: entrada.escopo, itens: entrada.itens, incluiPendentes: entrada.incluiPendentes },
    contexto.usuarioId,
    contexto.agora(),
  );
  if (!d.ok) return d;
  return contexto.dados.catalogo.criarDelegacao({ ...d.valor, motivo: entrada.motivo });
}

/** "Minhas aprovações": próprias e delegadas, sem as de registro em que a pessoa está envolvida (RN-420). */
export async function listarMinhasAprovacoes(contexto: ContextoCatalogo): Promise<Resultado<AprovacaoPendente[]>> {
  return contexto.dados.catalogo.minhasAprovacoes();
}
