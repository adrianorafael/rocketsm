// Contexto de decisão de exemplo para os testes de registros (spec 0004).
import type { ContextoDeAcao } from '@/lib/dominio/registros/contexto';

/** Um INC em atendimento que a pessoa atende e lê por dentro; `extra` ajusta. */
export function contexto(extra: Partial<ContextoDeAcao> = {}): ContextoDeAcao {
  return {
    id: 7,
    numero: 'INC0000007',
    tipo: 'incidente',
    estado: 'em_atendimento',
    versao: 3,
    motivoEspera: null,
    variante: null,
    paiId: null,
    paiTerminal: null,
    loteDemoId: null,
    categoriaPreenchida: true,
    terminoEm: null,
    diasUteisDesdeTermino: null,
    ehSolicitante: false,
    ehBeneficiario: false,
    podeAtender: true,
    coordena: false,
    gestorDeMudancas: false,
    ehResponsavel: false,
    podeLerInterno: true,
    podeEscreverInterno: true,
    grupoAtribuidoId: 1,
    responsavelId: null,
    filhasAbertas: 0,
    incidenteGrave: false,
    temProblemaVinculado: false,
    vinculoPaiId: null,
    temFilhosPorVinculo: false,
    duplicadoDeId: null,
    ...extra,
  };
}
