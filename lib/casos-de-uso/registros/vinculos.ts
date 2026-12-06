/**
 * Vincular registros (spec 0004, RF-N12; RN-020, RN-024, RN-025, RN-027).
 * Quem vincula atende a origem e vê o destino; as regras de combinação valem
 * aqui e no gatilho do banco.
 */
import type { Resultado } from '@/lib/dominio/erros';
import { pontaDoVinculo } from '@/lib/dominio/registros/contexto';
import type { EntradaVincular } from '@/lib/dominio/registros/entradas';
import { MENSAGENS_DE_VINCULO } from '@/lib/dominio/registros/mensagens';
import { validarVinculo } from '@/lib/dominio/registros/vinculos';
import type { Gravacao } from '@/lib/dados/registros';
import { type ContextoRegistros, naoEncontrado } from './contexto';
import { semPermissao } from './estado';

/**
 * Vincula dois registros: lê as duas pontas, confere quem vincula e a combinação.
 *
 * @param contexto - Acesso a dados e id de correlação da requisição.
 * @param entrada - Entrada já validada pelo Zod.
 * @returns Gravação ou recusa (404, 403, 422).
 * @throws FalhaDeDependencia quando o banco está fora do ar.
 */
export async function vincular(contexto: ContextoRegistros, entrada: EntradaVincular): Promise<Resultado<Gravacao>> {
  const { dados, idCorrelacao } = contexto;
  const [origem, destino] = await Promise.all([dados.registros.lerContexto(entrada.origemId), dados.registros.lerContexto(entrada.destinoId)]);
  if (!origem || !destino) return naoEncontrado();
  if (!origem.podeAtender) return semPermissao();
  const decisao = validarVinculo(entrada.tipo, pontaDoVinculo(origem), pontaDoVinculo(destino));
  if (!decisao.ok) return decisao;
  return dados.registros.vincular(origem.id, destino.id, entrada.tipo, idCorrelacao, MENSAGENS_DE_VINCULO.repetido);
}
