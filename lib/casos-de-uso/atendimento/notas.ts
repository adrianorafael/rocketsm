/**
 * Notas do console (spec 0024, leva A2): escrever com formatação, editar e
 * excluir. As regras de quem, quando e o quê são do banco; aqui fica o que o
 * banco não vê, a conferência dos artigos citados numa resposta (RN-728).
 */
import { conferirArtigosDaNota } from '@/lib/casos-de-uso/registros/notas';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';
import { decidirNota } from '@/lib/dominio/registros/regras';
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import type { Gravacao } from '@/lib/dados/registros';
import type { ContextoDoAtendimento } from './fila';

type Contexto = ContextoDoAtendimento & Pick<ContextoRegistros, 'dados'>;

/** Nota de quem atende, gravada com o formato `markdown_nota` (RF-IN13). */
export async function adicionarNotaFormatada(
  contexto: Contexto, entrada: { tarefaId: number; corpo: string; privada: boolean },
): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c) return falha(new ErroDeDominio('nao_encontrado', R.naoEncontrado));
  const decisao = decidirNota(c, entrada.privada);
  if (!decisao.ok) return decisao;
  if (!entrada.privada) {
    const artigos = await conferirArtigosDaNota(dados, c.id, entrada.corpo);
    if (!artigos.ok) return artigos;
  }
  return dados.atendimento.adicionarNotaFormatada(c.id, entrada.corpo, entrada.privada, idCorrelacao);
}

/** Edita a própria nota (RF-IN15); resposta ao solicitante refaz a conferência dos artigos. */
export async function editarNota(
  contexto: Contexto, entrada: { tarefaId: number; notaId: number; privada: boolean; corpo: string },
): Promise<Resultado<null>> {
  if (!entrada.privada) {
    const artigos = await conferirArtigosDaNota(contexto.dados, entrada.tarefaId, entrada.corpo);
    if (!artigos.ok) return artigos;
  }
  const r = await contexto.dados.atendimento.editarNota(entrada.notaId, entrada.privada, entrada.corpo, contexto.idCorrelacao);
  return r.ok ? sucesso(null) : r;
}

/** Exclui (logicamente) a própria nota. */
export async function excluirNota(contexto: Contexto, entrada: { notaId: number; privada: boolean }): Promise<Resultado<null>> {
  const r = await contexto.dados.atendimento.excluirNota(entrada.notaId, entrada.privada, contexto.idCorrelacao);
  return r.ok ? sucesso(null) : r;
}
