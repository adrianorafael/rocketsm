/**
 * Estado que as Server Actions de registros devolvem (spec 0004, RF-N17), a
 * partir do Resultado do caso de uso ou do erro do Zod. Um arquivo
 * 'use server' só exporta funções assíncronas; por isso o tipo e os
 * conversores moram aqui. Domínio puro (SD-005).
 */
import type { z } from 'zod';
import type { CodigoDeErro, ErroDeDominio, Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_REGISTRO } from './mensagens';

export type EstadoDaAcaoDeRegistro<T> =
  | { ok: true; valor: T }
  | {
    ok: false; codigo: CodigoDeErro | 'falha_de_dependencia'; mensagem: string; campos?: Partial<Record<string, string>>;
    /**
     * Por que a ação pediu a reautenticação (spec 0021, RF-D20): `codigo` abre
     * o diálogo de reconfirmação; `sem_fator` leva ao cadastro; `recente` e
     * `mais_de_um` só mostram a mensagem.
     */
    reautenticacao?: 'sem_fator' | 'mais_de_um' | 'recente' | 'codigo';
    /** A pessoa que já tem o e-mail do convite (spec 0021, RF-D18), para o link "Abrir o cadastro". */
    existente?: { id: string; nome: string };
  };

/** Resultado do caso de uso para o estado da ação; a mensagem é a do domínio, nunca a do banco. */
export function estadoDoResultado<T>(r: Resultado<T, ErroDeDominio>): EstadoDaAcaoDeRegistro<T> {
  return r.ok ? { ok: true, valor: r.valor } : { ok: false, codigo: r.erro.codigo, mensagem: r.erro.message };
}

/** Erro do Zod: a primeira mensagem de cada campo; a geral pede para conferir os campos. */
export function estadoDaValidacao(erro: z.ZodError): EstadoDaAcaoDeRegistro<never> {
  const campos: Record<string, string> = {};
  for (const problema of erro.issues) campos[String(problema.path[0] ?? 'formulario')] ??= problema.message;
  return { ok: false, codigo: 'entrada_invalida', mensagem: MENSAGENS_DE_REGISTRO.entradaInvalida, campos };
}

/** Dependência fora do ar (banco): mensagem genérica, o detalhe fica no log do servidor. */
export const ESTADO_DE_FALHA: EstadoDaAcaoDeRegistro<never> = {
  ok: false,
  codigo: 'falha_de_dependencia',
  mensagem: MENSAGENS_DE_REGISTRO.falhaDoBanco,
};
