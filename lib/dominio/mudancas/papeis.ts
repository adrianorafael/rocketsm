/**
 * Quem entra na configuração de mudanças (spec 0027, RF-PB22 e RF-PB23) e
 * quem a lê (o banco confere em `ler_configuracao_de_mudancas`). Domínio puro.
 */
import type { Papel } from '@/lib/dominio/autenticacao';

export const PAPEIS_DA_CONFIGURACAO: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador'];

/** Gestor de mudanças ou administrador (RF-PB23). */
export function leAConfiguracao(papeis: readonly string[]): boolean {
  return papeis.includes('gestor_de_mudancas') || papeis.includes('administrador');
}
