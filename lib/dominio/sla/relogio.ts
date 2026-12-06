/**
 * Eventos do relógio de SLA: porta TypeScript de
 * `privado.aplicar_evento_relogio`, `privado.marcos_sla` e
 * `privado.definir_proximo_marco` (migração 20261205120200, SD-114).
 *
 * Função pura: recebe o relógio e devolve o relógio novo e se o evento teve
 * efeito (o SQL não grava evento sem efeito, como pausar o que já está
 * pausado). Violação por atraso só muda o estado aqui; a fotografia em
 * `violacoes_sla` e o evento de atividade são do banco.
 *
 * Spec: specs/0005-sla-filas-e-jobs.md (RF-S16). Paridade provada por
 * tests/fixtures/sla-casos.json contra o SQL.
 */
import { minutosUteisEntre, somarMinutosUteis, type Calendario } from './calendario';

/** Situações de RN-317 (coluna `relogios_sla.estado`). */
export type EstadoRelogio = 'em_curso' | 'pausado' | 'cumprido' | 'violado' | 'cancelado';

/** As colunas de `relogios_sla` que o cálculo usa. */
export type Relogio = {
  estado: EstadoRelogio;
  meta: number;
  consumido: number;
  iniciadoEm: Date;
  ultimoReinicioEm: Date | null;
  prazoEm: Date;
  pausadoDesde: Date | null;
  minutosPausados: number;
  concluidoEm: Date | null;
  violadoEm: Date | null;
  violadoPorReclassificacao: boolean;
  ultimoAlertaPercentual: number;
  proximoMarcoPercentual: number | null;
  proximoMarcoEm: Date | null;
};

/** Definição do SLA vista pelo relógio: calendário e marcos (alertas e regras). */
export type DefinicaoDoRelogio = {
  meta: number;
  calendario: Calendario;
  /** `alerta_percentuais` mais os percentuais das regras de escalonamento ativas. */
  percentuais: readonly number[];
};

/** Um evento do relógio. `reclassificar` traz a definição nova (RN-321). */
export type EventoRelogio =
  | { tipo: 'iniciar' | 'pausar' | 'retomar' | 'reabrir' | 'cumprir' | 'cancelar' | 'recalcular'; momento: Date }
  | { tipo: 'reclassificar'; momento: Date; nova: DefinicaoDoRelogio };

/** Resultado: o relógio depois do evento, a definição em vigor e se houve efeito. */
export type ResultadoEvento = { relogio: Relogio; definicao: DefinicaoDoRelogio; gravou: boolean };

const MINUTO = 60_000;

/** Marcos ordenados e sem repetição: os percentuais da definição e sempre 100 (SD-116). */
export function marcosDoRelogio(percentuais: readonly number[]): number[] {
  return [...new Set([...percentuais, 100])].sort((a, b) => a - b);
}

/** Relógio novo, antes do evento `iniciar` (o banco insere e chama `iniciar`). */
export function novoRelogio(meta: number, momento: Date): Relogio {
  return {
    estado: 'em_curso', meta, consumido: 0, iniciadoEm: momento, ultimoReinicioEm: null, prazoEm: momento,
    pausadoDesde: null, minutosPausados: 0, concluidoEm: null, violadoEm: null, violadoPorReclassificacao: false,
    ultimoAlertaPercentual: 0, proximoMarcoPercentual: null, proximoMarcoEm: null,
  };
}

/** `definir_proximo_marco` de SD-114. */
export function proximoMarco(r: Relogio, def: DefinicaoDoRelogio, agora: Date): Relogio {
  const p = marcosDoRelogio(def.percentuais).find((m) => m > r.ultimoAlertaPercentual) ?? null;
  if (p === null || r.ultimoReinicioEm === null || r.concluidoEm !== null) {
    return { ...r, proximoMarcoEm: null, proximoMarcoPercentual: p };
  }
  const alvo = Math.ceil((r.meta * p) / 100) - r.consumido;
  return {
    ...r,
    proximoMarcoPercentual: p,
    proximoMarcoEm: alvo <= 0 ? agora : somarMinutosUteis(def.calendario, r.ultimoReinicioEm, alvo),
  };
}

function minutosCorridos(de: Date, ate: Date): number {
  return Math.max(Math.floor((ate.getTime() - de.getTime()) / MINUTO), 0);
}

/**
 * Aplica um evento ao relógio, como `privado.aplicar_evento_relogio`.
 *
 * @param r - O relógio atual.
 * @param def - A definição em vigor (calendário, meta de referência e marcos).
 * @param e - O evento e o momento.
 * @returns O relógio novo, a definição em vigor depois do evento e se houve efeito.
 */
export function aplicarEvento(r: Relogio, def: DefinicaoDoRelogio, e: EventoRelogio): ResultadoEvento {
  const m = e.momento;
  const cal = def.calendario;
  const consumo = r.consumido + (r.ultimoReinicioEm === null ? 0 : minutosUteisEntre(cal, r.ultimoReinicioEm, m));
  const sem = { relogio: r, definicao: def, gravou: false };
  const com = (relogio: Relogio, definicao = def) => ({ relogio, definicao, gravou: true });

  switch (e.tipo) {
    case 'iniciar': // RN-311, RN-329
      return com(proximoMarco({
        ...r, consumido: 0, ultimoReinicioEm: m, iniciadoEm: m, prazoEm: somarMinutosUteis(cal, m, r.meta),
        estado: 'em_curso', pausadoDesde: null, concluidoEm: null, ultimoAlertaPercentual: 0,
      }, def, m));

    case 'pausar': // RN-314
      if (r.ultimoReinicioEm === null || r.concluidoEm !== null) return sem;
      return com({
        ...r, consumido: consumo, ultimoReinicioEm: null, pausadoDesde: m,
        estado: r.estado === 'em_curso' ? 'pausado' : r.estado, proximoMarcoEm: null,
      });

    case 'retomar': { // RN-315
      if (r.pausadoDesde === null || r.concluidoEm !== null) return sem;
      const restante = r.meta - r.consumido;
      return com(proximoMarco({
        ...r, minutosPausados: r.minutosPausados + minutosCorridos(r.pausadoDesde, m), pausadoDesde: null,
        ultimoReinicioEm: m, estado: r.estado === 'pausado' ? 'em_curso' : r.estado,
        prazoEm: restante > 0 ? somarMinutosUteis(cal, m, restante) : r.prazoEm,
      }, def, m));
    }

    case 'reabrir': { // RN-316
      if (r.concluidoEm === null || r.estado === 'cancelado') return sem;
      const restante = r.meta - r.consumido;
      return com(proximoMarco({
        ...r, concluidoEm: null, ultimoReinicioEm: m, estado: r.violadoEm === null ? 'em_curso' : 'violado',
        prazoEm: restante > 0 ? somarMinutosUteis(cal, m, restante) : r.prazoEm,
      }, def, m));
    }

    case 'cumprir':
    case 'cancelar': { // RN-312, RN-313
      if (r.concluidoEm !== null) return sem;
      // Passou da meta sem o tique ter marcado: a violação vale no prazo.
      const violadoEm = e.tipo === 'cumprir' && r.violadoEm === null && consumo > r.meta ? r.prazoEm : r.violadoEm;
      return com({
        ...r, violadoEm, consumido: consumo, ultimoReinicioEm: null, proximoMarcoEm: null,
        minutosPausados: r.minutosPausados + (r.pausadoDesde === null ? 0 : minutosCorridos(r.pausadoDesde, m)),
        pausadoDesde: null, concluidoEm: m,
        estado: e.tipo === 'cancelar' ? 'cancelado' : violadoEm === null ? 'cumprido' : 'violado',
      });
    }

    case 'reclassificar': { // RN-321, RN-322
      if (r.concluidoEm !== null) return sem;
      const nova = e.nova;
      let novo: Relogio = {
        ...r, meta: nova.meta, consumido: consumo, ultimoReinicioEm: r.ultimoReinicioEm === null ? null : m,
      };
      if (consumo >= nova.meta && r.violadoEm === null) {
        novo = { ...novo, violadoEm: m, estado: 'violado', violadoPorReclassificacao: true };
      } else if (r.ultimoReinicioEm !== null) {
        novo = { ...novo, prazoEm: somarMinutosUteis(nova.calendario, m, nova.meta - consumo) };
      }
      return com(proximoMarco(novo, nova, m), nova);
    }

    case 'recalcular': // RN-319, mesma meta
      if (r.ultimoReinicioEm !== null && r.meta > r.consumido) {
        return com(proximoMarco({
          ...r, prazoEm: somarMinutosUteis(cal, r.ultimoReinicioEm, r.meta - r.consumido),
        }, def, m));
      }
      return com(r);
  }
}
