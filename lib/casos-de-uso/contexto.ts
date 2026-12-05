/**
 * Contexto de execução que toda porta de entrada monta e todo caso de uso
 * recebe como primeiro argumento (SD-006, ADR 0025). O caso de uso nunca
 * escolhe cliente, nunca lê sessão, cabeçalho nem variável de ambiente.
 */
import type { AcessoDados } from '@/lib/dados';

/**
 * Quem age. `anonimo` acrescentado ao esboço da SD-006 para as rotas públicas
 * (SD-080 já prevê `ator_tipo = anonimo`).
 */
export type Ator =
  | { tipo: 'anonimo'; canal: 'publico' }
  | { tipo: 'usuario'; usuarioId: string; canal: 'interface' | 'portal' | 'slack' | 'teams' }
  | { tipo: 'integracao'; origemId: number; escopos: readonly string[]; canal: 'api' | 'webhook' | 'email' }
  | { tipo: 'sistema'; job: 'sla' | 'despacho' | 'eventos_recebidos' | 'retencao' | 'demo' };

export type ContextoExecucao = {
  ator: Ator;
  /** Acesso a dados já ligado ao cliente da porta. */
  dados: AcessoDados;
  /** SD-081. */
  idCorrelacao: string;
  /** Relógio injetável, para testes determinísticos. */
  agora: () => Date;
};
