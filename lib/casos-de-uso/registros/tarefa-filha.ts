/** Criar tarefa filha (spec 0004, RF-N10; RF-163): ITASK, PTASK ou CTASK com fase, sob pai não terminal. */
import type { Resultado } from '@/lib/dominio/erros';
import type { EntradaCriarTarefaFilha } from '@/lib/dominio/registros/entradas';
import { decidirTarefaFilha } from '@/lib/dominio/registros/regras';
import type { Gravacao } from '@/lib/dados/registros';
import { type ContextoRegistros, naoEncontrado } from './contexto';

export async function criarTarefaFilha(contexto: ContextoRegistros, entrada: EntradaCriarTarefaFilha): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao } = contexto;
  const pai = await dados.registros.lerContexto(entrada.paiId);
  if (!pai) return naoEncontrado();
  const decisao = decidirTarefaFilha(pai, entrada.fase);
  if (!decisao.ok) return decisao;
  return dados.registros.criarTarefaFilha({ ...entrada, fase: decisao.valor === 'tarefa_mudanca' ? entrada.fase : null }, idCorrelacao);
}
