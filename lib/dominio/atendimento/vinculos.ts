/**
 * Vínculos do incidente no console (spec 0024, RF-IN01 e RF-IN02): os tipos
 * que a tela cria, os rótulos por sentido e o que se pode desfazer. O banco
 * é quem decide. Domínio puro, sem Zod (a tela importa).
 */
import type { TipoDeVinculo } from '@/lib/dominio/registros/tipos';

/** `resolve` liga mudança a problema: não nasce no incidente. */
export const TIPOS_DE_VINCULO_DO_CONSOLE = ['relacionado', 'pai_filho', 'causado_por', 'duplicado_de'] as const satisfies readonly TipoDeVinculo[];
export type TipoDeVinculoDoConsole = (typeof TIPOS_DE_VINCULO_DO_CONSOLE)[number];

/** O rótulo do tipo, visto deste registro. */
const ROTULOS: Record<string, { saida: string; entrada: string }> = {
  relacionado: { saida: 'Relacionado a', entrada: 'Relacionado a' },
  pai_filho: { saida: 'Pai de', entrada: 'Filho de' },
  causado_por: { saida: 'Causado por', entrada: 'Causou' },
  duplicado_de: { saida: 'Duplicado de', entrada: 'Tem duplicado' },
  resolve: { saida: 'Resolve', entrada: 'Resolvido por' },
};

/**
 * Rótulo de um vínculo visto a partir do registro aberto.
 * @param tipo tipo gravado em `vinculos_tarefas` (`pai_filho`, `causado_por`, ...).
 * @param sentido `saida` quando o registro aberto é a origem, `entrada` quando é o destino.
 * @returns o rótulo em português, ou "Ligado a" para tipo desconhecido.
 */
export function rotuloDoVinculo(tipo: string, sentido: 'saida' | 'entrada'): string {
  return ROTULOS[tipo]?.[sentido] ?? 'Ligado a';
}

export const ROTULOS_DOS_TIPOS_DE_VINCULO: Record<TipoDeVinculoDoConsole, string> = {
  relacionado: 'Relacionado a',
  pai_filho: 'Pai de',
  causado_por: 'Causado por (mudança ou problema)',
  duplicado_de: 'Duplicado de',
};

/** O incidente aberto: a origem de um duplicado. */
export function estaAberto(estado: string): boolean {
  return estado === 'novo' || estado === 'em_atendimento' || estado === 'em_espera';
}

/** O "Desfazer" aparece no vínculo de saída; duplicado só enquanto a origem está aberta. */
export function podeOferecerDesfazer(vinculo: { tipo: string; sentido: 'saida' | 'entrada' }, estadoDaOrigem: string): boolean {
  if (vinculo.sentido !== 'saida') return false;
  if (!(TIPOS_DE_VINCULO_DO_CONSOLE as readonly string[]).includes(vinculo.tipo)) return false;
  return vinculo.tipo !== 'duplicado_de' || estaAberto(estadoDaOrigem);
}
