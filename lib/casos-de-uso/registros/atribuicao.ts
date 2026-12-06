/**
 * Atribuir grupo e responsável (spec 0004, RF-N09; RF-083, RN-006 a RN-009).
 * Transferir para um grupo de que a pessoa não é membro é permitido; depois
 * dela a pessoa pode deixar de ver o registro (a gravação diz `visivel`).
 */
import type { Resultado } from '@/lib/dominio/erros';
import type { EntradaAtribuir } from '@/lib/dominio/registros/entradas';
import { decidirAtribuicao } from '@/lib/dominio/registros/regras';
import type { Gravacao } from '@/lib/dados/registros';
import { conflitoDeVersao, type ContextoRegistros, naoEncontrado } from './contexto';

export async function atribuir(contexto: ContextoRegistros, entrada: EntradaAtribuir): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c) return naoEncontrado();
  if (c.versao !== entrada.versao) return conflitoDeVersao();
  const decisao = decidirAtribuicao(c, { grupoId: entrada.grupoId, responsavelId: entrada.responsavelId, motivo: entrada.motivo });
  if (!decisao.ok) return decisao;
  return dados.registros.atribuir(
    { ...entrada, motivo: decisao.valor.trocaDeGrupo ? entrada.motivo : null },
    idCorrelacao,
  );
}
