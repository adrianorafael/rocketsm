/**
 * Sinais da decisão sobre um registro, como `public.contexto_de_acao` os
 * devolve (spec 0004, RF-N01), e a tradução deles para quem pede e para a
 * ponta de um vínculo. Domínio puro (SD-005): lib/dados/registros.ts valida o
 * formato e entrega este tipo.
 *
 * Sem leitura interna, o banco devolve nulos nos sinais internos (grupo,
 * responsável, filhas, vínculos, grave). Aqui nulo nunca vira permissão.
 */
import type { PedidoDeTransicao, Quem } from './maquina';
import type { TipoDeRegistro, VarianteDeMudanca } from './tipos';
import type { PontaDoVinculo } from './vinculos';

export type ContextoDeAcao = {
  id: number;
  numero: string;
  tipo: TipoDeRegistro;
  estado: string;
  versao: number;
  motivoEspera: string | null;
  variante: VarianteDeMudanca | null;
  paiId: number | null;
  paiTerminal: boolean | null;
  loteDemoId: string | null;
  categoriaPreenchida: boolean;
  terminoEm: Date | null;
  /** Dias úteis desde o término pelo calendário do registro (spec 0007, RF-C19); nulo sem término. */
  diasUteisDesdeTermino: number | null;
  ehSolicitante: boolean;
  ehBeneficiario: boolean;
  podeAtender: boolean;
  coordena: boolean;
  gestorDeMudancas: boolean;
  ehResponsavel: boolean;
  podeLerInterno: boolean;
  podeEscreverInterno: boolean;
  grupoAtribuidoId: number | null;
  responsavelId: string | null;
  filhasAbertas: number | null;
  incidenteGrave: boolean | null;
  /** Lido à parte (`incidentes.sem_analise_de_causa`); ausente vale falso. */
  semAnaliseDeCausa?: boolean | null;
  temProblemaVinculado: boolean | null;
  vinculoPaiId: number | null;
  temFilhosPorVinculo: boolean | null;
  duplicadoDeId: number | null;
};

/**
 * Relações de quem pede com o registro. `comoAtendente` deixa de fora
 * solicitante e beneficiário: as ações do atendente não valem pelo vínculo
 * de quem pediu, e as do solicitante têm caminho próprio no banco.
 */
export function quemDe(c: ContextoDeAcao, comoAtendente: boolean): Set<Quem> {
  const quem = new Set<Quem>();
  if (!comoAtendente) {
    if (c.ehSolicitante) quem.add('solicitante');
    if (c.ehBeneficiario) quem.add('beneficiario');
    return quem;
  }
  if (c.podeAtender) quem.add('agente_do_grupo');
  if (c.podeAtender && c.coordena) quem.add('coordenador');
  if (c.gestorDeMudancas && (c.tipo === 'mudanca' || c.tipo === 'tarefa_mudanca')) quem.add('gestor_de_mudancas');
  if (c.ehResponsavel) quem.add('responsavel');
  return quem;
}

/** Sinais do registro que as guardas leem, a completar com o que o pedido traz. */
export function sinaisDoRegistro(
  c: ContextoDeAcao,
): Pick<
  PedidoDeTransicao,
  'tipo' | 'variante' | 'de' | 'grupoPreenchido' | 'categoriaPreenchida' | 'filhasAbertas' | 'incidenteGrave' | 'semAnaliseDeCausa' | 'temProblemaVinculado' | 'terminoEm' | 'diasUteisDesdeTermino' | 'paiTerminal'
> {
  return {
    tipo: c.tipo,
    variante: c.variante,
    de: c.estado,
    grupoPreenchido: c.grupoAtribuidoId !== null,
    categoriaPreenchida: c.categoriaPreenchida,
    // Sem o número, a guarda conta como aberta: o banco não deixou ler.
    filhasAbertas: c.filhasAbertas ?? 1,
    incidenteGrave: c.incidenteGrave ?? false,
    semAnaliseDeCausa: c.semAnaliseDeCausa ?? false,
    temProblemaVinculado: c.temProblemaVinculado ?? false,
    terminoEm: c.terminoEm,
    diasUteisDesdeTermino: c.diasUteisDesdeTermino,
    paiTerminal: c.paiTerminal ?? true,
  };
}

/** A ponta de um vínculo a partir do contexto. */
export function pontaDoVinculo(c: ContextoDeAcao): PontaDoVinculo {
  return {
    id: c.id,
    tipo: c.tipo,
    estado: c.estado,
    loteDemoId: c.loteDemoId,
    paiPorVinculoId: c.vinculoPaiId,
    temFilhosPorVinculo: c.temFilhosPorVinculo ?? false,
    duplicadoDeId: c.duplicadoDeId,
    // Sem leitura interna o sinal vem nulo: conta como já vinculado (recusa).
    temProblemaCausador: c.temProblemaVinculado ?? true,
  };
}
