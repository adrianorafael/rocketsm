/**
 * Vínculos e duplicado no console (spec 0024, RF-IN01 a RF-IN06): o número
 * digitado vira o registro pela leitura do console (a RLS decide o que a
 * pessoa vê) e o vínculo passa pelo caso de uso da spec 0004. Fechar como
 * duplicado é uma transação do banco (`marcar_duplicado`).
 */
import { vincular } from '@/lib/casos-de-uso/registros/vinculos';
import type { ResultadoDoDuplicado } from '@/lib/dados/atendimento';
import type { Gravacao } from '@/lib/dados/registros';
import type { EntradaDuplicado, EntradaVincularPorNumero } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import type { ContextoDoAtendimento } from './fila';
import { explicarConflito } from './gravacoes';

/** Vincula o incidente ao registro do número digitado. */
export async function vincularPorNumero(contexto: ContextoDoAtendimento, e: EntradaVincularPorNumero): Promise<Resultado<Gravacao>> {
  const destino = await contexto.dados.atendimento.lerRegistro(e.destino);
  if (destino === null) return falha(new ErroDeDominio('nao_encontrado', A.destinoNaoEncontrado));
  return vincular(contexto, { origemId: e.tarefaId, destinoId: destino.id, tipo: e.tipo });
}

/** Desfaz um vínculo de saída do incidente. */
export function desfazerVinculo(contexto: ContextoDoAtendimento, vinculoId: number): Promise<Resultado<{ id: number; tipo: string }>> {
  return contexto.dados.atendimento.desfazerVinculo(vinculoId, contexto.idCorrelacao);
}

/** Fecha como duplicado; o conflito de versão ganha o autor e a hora (RF-Q23). */
export async function marcarDuplicado(contexto: ContextoDoAtendimento, e: EntradaDuplicado): Promise<Resultado<ResultadoDoDuplicado>> {
  if (e.original === e.numero) return falha(new ErroDeDominio('entrada_invalida', A.originalNaoEncontrado));
  const r = await contexto.dados.atendimento.marcarDuplicado(e.tarefaId, e.versao, e.original, contexto.idCorrelacao);
  if (!r.ok && r.erro.codigo === 'nao_encontrado') {
    const lido = await contexto.dados.atendimento.lerRegistro(e.numero);
    if (lido === null) return falha(new ErroDeDominio('nao_encontrado', R.naoEncontrado));
  }
  // O 42501 também cobre sessão sem permissão: só o reaberto ganha o texto do coordenador (RF-IN47).
  if (!r.ok && r.erro.codigo === 'sem_permissao' && (await contexto.dados.atendimento.lerReaberturas(e.tarefaId)) > 0) {
    return falha(new ErroDeDominio('sem_permissao', A.duplicadoReaberto));
  }
  return explicarConflito(contexto, e.numero, r);
}
