/**
 * Nota pública e nota privada (spec 0004, RF-N11; RF-180, RF-181, RN-011,
 * RN-351, RN-368). Spec 0010 (RF-K13, RN-728): a nota pública que cita um
 * artigo que o solicitante ou o beneficiário não abriria é recusada antes
 * de gravar.
 */
import { referenciasDeArtigo } from '@/lib/dominio/conhecimento/busca';
import { MENSAGENS_DE_CONHECIMENTO } from '@/lib/dominio/conhecimento/mensagens';
import { LIMITES_DO_ARTIGO } from '@/lib/dominio/conhecimento/tipos';
import { ErroDeDominio, falha, type Resultado } from '@/lib/dominio/erros';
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
  if (!entrada.privada) {
    const referencias = referenciasDeArtigo(entrada.corpo);
    if (referencias.length > LIMITES_DO_ARTIGO.referenciasMaximo) {
      return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DE_CONHECIMENTO.referenciasDemais));
    }
    if (referencias.length > 0) {
      const ilegiveis = await dados.conhecimento.artigosIlegiveis(c.id, referencias);
      if (!ilegiveis.ok) return ilegiveis;
      if (ilegiveis.valor.length > 0) {
        return falha(new ErroDeDominio('regra_violada', MENSAGENS_DE_CONHECIMENTO.artigoIlegivelNaNota(ilegiveis.valor)));
      }
    }
  }
  return dados.registros.adicionarNota(c.id, entrada.corpo, entrada.privada, idCorrelacao);
}
