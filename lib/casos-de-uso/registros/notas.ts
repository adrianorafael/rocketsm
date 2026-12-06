/** Nota pública e nota privada (spec 0004, RF-N11; RF-180, RF-181, RN-011, RN-351, RN-368). */
import type { Resultado } from '@/lib/dominio/erros';
import type { EntradaAdicionarNota } from '@/lib/dominio/registros/entradas';
import { decidirNota } from '@/lib/dominio/registros/regras';
import type { Gravacao } from '@/lib/dados/registros';
import { type ContextoRegistros, naoEncontrado } from './contexto';

/**
 * Adiciona nota pública ou privada depois de conferir quem escreve e o estado do registro.
 *
 * @param contexto - Acesso a dados e id de correlação da requisição.
 * @param entrada - Entrada já validada pelo Zod.
 * @returns Gravação ou recusa (404, 403, 422).
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function adicionarNota(contexto: ContextoRegistros, entrada: EntradaAdicionarNota): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao } = contexto;
  const c = await dados.registros.lerContexto(entrada.tarefaId);
  if (!c) return naoEncontrado();
  const decisao = decidirNota(c, entrada.privada);
  if (!decisao.ok) return decisao;
  return dados.registros.adicionarNota(c.id, entrada.corpo, entrada.privada, idCorrelacao);
}
