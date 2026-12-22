/**
 * Regras de vínculo entre registros (spec 0004, RF-N12; RN-020, RN-021,
 * RN-025, RN-027; glossário, "Vínculo"). O banco repete as combinações no
 * gatilho `privado.conferir_vinculo` (migração 20261205150000).
 *
 * Sentido: `origem` faz o vínculo com `destino`.
 *   causado_por  INC é causado por CHG ou por PRB, e PRB por CHG (spec 0027;
 *                o vínculo INC para PRB do
 *                glossário; `incidentes.problema_id` de RN-020 não existe).
 *                Um INC aponta no máximo um PRB (RN-021); CHG fora do limite.
 *                O banco repete em `privado.conferir_problema_unico`
 *                (migração 20261206100000);
 *   resolve      CHG resolve PRB;
 *   duplicado_de origem é duplicada do destino, do mesmo tipo e aberto;
 *   pai_filho    origem é pai do destino, do mesmo tipo, sem neto;
 *   relacionado  qualquer par.
 * Domínio puro (SD-005).
 */
import { ErroDeDominio, falha, sucesso, type Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_VINCULO as M } from './mensagens';
import { ehTerminal, type TipoDeRegistro, type TipoDeVinculo } from './tipos';

/** Estados em que a mudança pode ter causado um incidente (RN-023). */
const CHG_QUE_CAUSA: readonly string[] = ['em_implementacao', 'em_revisao', 'fechada'];

/** O que a regra precisa saber de cada ponta, lido pela porta de entrada no banco. */
export type PontaDoVinculo = {
  id: number;
  tipo: TipoDeRegistro;
  estado: string;
  loteDemoId: string | null;
  /** Registro pai pelo vínculo `pai_filho`, se houver. */
  paiPorVinculoId: number | null;
  /** Tem filhos pelo vínculo `pai_filho`. */
  temFilhosPorVinculo: boolean;
  /** Original de que este registro é duplicado, se houver. */
  duplicadoDeId: number | null;
  /** Já é causado por um problema (RN-021). Desconhecido conta como sim. */
  temProblemaCausador: boolean;
};

/**
 * Confere se o vínculo pode ser criado. Repetição exata é conferida pelo
 * banco (chave única), que a porta traduz para {@link MENSAGENS_DE_VINCULO}.repetido.
 */
export function validarVinculo(tipo: TipoDeVinculo, origem: PontaDoVinculo, destino: PontaDoVinculo): Resultado<true, ErroDeDominio> {
  const recusa = (mensagem: string) => falha(new ErroDeDominio('regra_violada', mensagem));
  if (origem.id === destino.id) return recusa(M.consigoMesmo);
  if (origem.loteDemoId !== destino.loteDemoId) return recusa(M.demonstracaoComReal);
  switch (tipo) {
    case 'causado_por':
      // INC causado por CHG ou PRB; PRB causado por CHG (spec 0027, RF-PB21).
      if (!(origem.tipo === 'incidente' && (destino.tipo === 'mudanca' || destino.tipo === 'problema')) &&
          !(origem.tipo === 'problema' && destino.tipo === 'mudanca')) return recusa(M.causadoPor);
      if (destino.tipo === 'problema' && origem.temProblemaCausador) return recusa(M.umProblemaPorIncidente);
      if (destino.tipo === 'mudanca' && !CHG_QUE_CAUSA.includes(destino.estado)) return recusa(M.mudancaNaoCausa);
      return sucesso(true);
    case 'resolve':
      return origem.tipo === 'mudanca' && destino.tipo === 'problema' ? sucesso(true) : recusa(M.resolve);
    case 'duplicado_de':
      if (origem.tipo !== destino.tipo) return recusa(M.mesmoTipo);
      if (destino.duplicadoDeId === origem.id) return recusa(M.ciclo);
      if (ehTerminal(origem.tipo, origem.estado) || origem.estado === 'resolvido') return recusa(M.duplicadoSoAberto);
      if (origem.duplicadoDeId !== null) return recusa(M.jaDuplicado);
      if (destino.duplicadoDeId !== null) return recusa(M.semCadeia);
      if (ehTerminal(destino.tipo, destino.estado)) return recusa(M.originalEncerrado);
      return sucesso(true);
    case 'pai_filho':
      if (origem.tipo !== destino.tipo) return recusa(M.mesmoTipo);
      if (origem.paiPorVinculoId === destino.id) return recusa(M.ciclo);
      if (destino.paiPorVinculoId !== null) return recusa(M.jaTemPai);
      if (origem.paiPorVinculoId !== null || destino.temFilhosPorVinculo) return recusa(M.semNeto);
      return sucesso(true);
    case 'relacionado':
      return sucesso(true);
  }
}
