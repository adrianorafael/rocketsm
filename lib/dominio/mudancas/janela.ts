/**
 * Janela da mudança (spec 0009, RF-P10, RF-P12, RF-P19; RN-255, RN-262,
 * RN-273, RN-274). Domínio puro.
 *
 * `janelasSobrepoem` é a porta de `privado.janelas_sobrepoem`, provada pelas
 * fixtures `sobreposicao` de tests/fixtures/mudancas-casos.json.
 */

/** Duração máxima da janela (RN-255). */
export const JANELA_MAXIMA_HORAS = 72;
/** Tolerância antes do início para começar a implementação (RN-273). */
export const TOLERANCIA_DE_INICIO_MINUTOS = 15;
/** Intervalo máximo do calendário (RF-P25). */
export const CALENDARIO_MAXIMO_DIAS = 92;

const MINUTO = 60_000;

export type Janela = { inicio: Date | null; fim: Date | null };

/** Início de uma antes do fim da outra e vice-versa; janela incompleta nunca sobrepõe. */
export function janelasSobrepoem(a: Janela, b: Janela): boolean {
  if (!a.inicio || !a.fim || !b.inicio || !b.fim) return false;
  return a.inicio < b.fim && b.inicio < a.fim;
}

/** Duração em minutos; nula com janela incompleta. */
export function duracaoEmMinutos(j: Janela): number | null {
  return j.inicio && j.fim ? (j.fim.getTime() - j.inicio.getTime()) / MINUTO : null;
}

export type ProblemaDeJanela = 'incompleta' | 'fim_antes_do_inicio' | 'longa_demais';

/** Confere a janela gravada pela pessoa: as duas pontas, fim depois do início, até 72 horas. */
export function conferirJanela(j: Janela): ProblemaDeJanela | null {
  const minutos = duracaoEmMinutos(j);
  if (minutos === null) return 'incompleta';
  if (minutos <= 0) return 'fim_antes_do_inicio';
  return minutos > JANELA_MAXIMA_HORAS * 60 ? 'longa_demais' : null;
}

export type MomentoDeInicio = 'permitido' | 'antecipado' | 'cedo' | 'expirada';

/**
 * Quando a implementação pode começar (RN-273, RN-274): de 15 minutos antes
 * do início até o fim; antes, só o gestor com justificativa (`antecipado`);
 * depois do fim, nunca.
 *
 * @param podeAntecipar - Quem pede é gestor de mudanças e trouxe a justificativa.
 */
export function momentoDeInicio(j: Janela, agora: Date, podeAntecipar: boolean): MomentoDeInicio {
  if (!j.inicio || !j.fim || agora > j.fim) return 'expirada';
  if (agora.getTime() >= j.inicio.getTime() - TOLERANCIA_DE_INICIO_MINUTOS * MINUTO) return 'permitido';
  return podeAntecipar ? 'antecipado' : 'cedo';
}

/** O intervalo do calendário: fim depois do início e até 92 dias. */
export function intervaloDeCalendarioValido(de: Date, ate: Date): boolean {
  const dias = (ate.getTime() - de.getTime()) / (1440 * MINUTO);
  return dias > 0 && dias <= CALENDARIO_MAXIMO_DIAS;
}
