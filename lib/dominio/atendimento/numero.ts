/**
 * Número de registro no console (spec 0023, RF-Q06): o prefixo decide a rota
 * canônica, sem ler o banco (SD-061); a forma em maiúsculas é a canônica
 * (SD-028). O padrão é o mesmo de `public.ler_registro_do_atendimento`
 * (`^[A-Z]{3,6}[0-9]{7,19}$`). Domínio puro, sem Zod.
 */

/** Rotas de detalhe do console por tipo (nomes de `lib/rotas.ts`). */
export type RotaDoRegistro = 'incidente' | 'requisicao' | 'tarefa' | 'problema' | 'mudanca';

const PREFIXOS: ReadonlyArray<[string, RotaDoRegistro]> = [
  ['SCTASK', 'tarefa'], ['CTASK', 'tarefa'], ['ITASK', 'tarefa'], ['PTASK', 'tarefa'],
  ['RITM', 'requisicao'], ['REQ', 'requisicao'], ['INC', 'incidente'], ['PRB', 'problema'], ['CHG', 'mudanca'],
];

const FORMA = /^[A-Z]{3,6}[0-9]{7,19}$/;

/** A forma canônica (maiúsculas) do número, ou null quando não casa com o padrão. */
export function numeroCanonico(texto: string): string | null {
  const maiusculo = texto.toUpperCase();
  return FORMA.test(maiusculo) ? maiusculo : null;
}

/**
 * A rota do número pelo prefixo; null quando o número não tem um prefixo
 * conhecido seguido só de dígitos.
 *
 * @example rotaDoNumero('INC0004512') // 'incidente'
 */
export function rotaDoNumero(numero: string): RotaDoRegistro | null {
  if (!FORMA.test(numero)) return null;
  for (const [prefixo, rota] of PREFIXOS) {
    if (numero.startsWith(prefixo) && /^[0-9]+$/.test(numero.slice(prefixo.length))) return rota;
  }
  return null;
}
