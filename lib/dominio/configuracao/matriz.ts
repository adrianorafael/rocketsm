/**
 * Matriz de prioridade editável (spec 0013, RF-W03; RF-350, RN-300):
 * `matrizDePrioridadeValida` é a porta TypeScript de
 * `privado.matriz_prioridade_valida`, provada pelas mesmas fixtures (bloco
 * `matriz`). Domínio puro (SD-005).
 */
import { IMPACTOS, type Impacto, PRIORIDADES, type Prioridade, URGENCIAS, type Urgencia } from '@/lib/dominio/registros/prioridade';

export type CelulaDaMatriz = { impacto: Impacto; urgencia: Urgencia; prioridade: Prioridade };

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function ehCelula(c: unknown): c is CelulaDaMatriz {
  return ehObjeto(c)
    && (IMPACTOS as readonly unknown[]).includes(c.impacto)
    && (URGENCIAS as readonly unknown[]).includes(c.urgencia)
    && (PRIORIDADES as readonly unknown[]).includes(c.prioridade);
}

/** As nove combinações de impacto e urgência, cada uma uma vez, com P1 a P4. */
export function matrizDePrioridadeValida(celulas: unknown): celulas is CelulaDaMatriz[] {
  if (!Array.isArray(celulas) || celulas.length !== IMPACTOS.length * URGENCIAS.length) return false;
  if (!celulas.every(ehCelula)) return false;
  return new Set(celulas.map((c) => `${c.impacto}:${c.urgencia}`)).size === celulas.length;
}

/** Quantas células mudam entre a matriz carregada e a nova (a tela mostra antes de gravar). */
export function celulasAlteradas(atual: readonly CelulaDaMatriz[], nova: readonly CelulaDaMatriz[]): number {
  const antes = new Map(atual.map((c) => [`${c.impacto}:${c.urgencia}`, c.prioridade]));
  return nova.filter((c) => antes.get(`${c.impacto}:${c.urgencia}`) !== c.prioridade).length;
}
