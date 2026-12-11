/**
 * Entradas das Server Actions da spec 0017 (RF-Z14; R6, CTRL-010): alcance
 * da regra, teste do modelo, reenvio, grupos e teste do webhook. Allowlist
 * com Zod e mensagens em pt-BR; o conteúdo das condições é de
 * `motivoDasCondicoes` e o banco confere de novo. Domínio puro (SD-005).
 */
import { z } from 'zod';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';
import { LIMITES_DO_ALCANCE, PRIORIDADES } from './alcance';

export const MENSAGENS_DE_ENTRADA_DE_ALCANCE = {
  id: 'Cadastro inválido.',
  versao: 'Atualize a página e tente de novo.',
  prioridades: 'Escolha prioridades da lista.',
  ids: 'Escolha itens da lista.',
  pessoas: `Escolha até ${LIMITES_DO_ALCANCE.pessoas} pessoas da lista.`,
  grupos: `Escolha até ${LIMITES_DO_ALCANCE.grupos} grupos da lista.`,
} as const;
const E = MENSAGENS_DE_ENTRADA_DE_ALCANCE;

/** RF-Z09, RF-Z10: 5 testes por hora por pessoa (modelo e webhook juntos). */
export const LIMITE_DE_TESTE: RegraDeLimite = { prefixo: 'envio_teste', maximo: 5, janelaSegundos: 60 * 60 };

const Id = z.coerce.number({ error: E.id }).int(E.id).positive(E.id).max(Number.MAX_SAFE_INTEGER, E.id);
const Versao = z.string({ error: E.versao }).trim().min(1, E.versao).max(40, E.versao);
const Booleano = z.preprocess((v) => v === true || v === 'true' || v === 'on', z.boolean());
/** Lista "a, b" (ou array); vazia é aceita (não filtra). */
const lista = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter((s) => s !== '') : v ?? []);
const ListaDeIds = (maximo: number, mensagem: string) =>
  z.preprocess(lista, z.array(Id, { error: mensagem }).max(maximo, mensagem).transform((v) => [...new Set(v)]));

export const EsquemaId = z.object({ id: Id });

/** Condições e destinatários extras da regra (RF-Z07). */
export const EsquemaDefinirAlcance = z.object({
  id: Id,
  atualizadoEm: Versao,
  prioridades: z.preprocess(lista, z.array(z.enum(PRIORIDADES, { error: E.prioridades }), { error: E.prioridades }).max(4, E.prioridades)),
  grupos: ListaDeIds(LIMITES_DO_ALCANCE.itensPorCondicao, E.ids),
  servicos: ListaDeIds(LIMITES_DO_ALCANCE.itensPorCondicao, E.ids),
  itensCatalogo: ListaDeIds(LIMITES_DO_ALCANCE.itensPorCondicao, E.ids),
  pessoas: z.preprocess(lista, z.array(z.uuid({ error: E.pessoas }), { error: E.pessoas }).max(LIMITES_DO_ALCANCE.pessoas, E.pessoas)
    .transform((v) => [...new Set(v.map((x) => x.toLowerCase()))])),
  gruposDestino: ListaDeIds(LIMITES_DO_ALCANCE.grupos, E.grupos),
  donoServico: Booleano,
});
export type EntradaDefinirAlcance = z.infer<typeof EsquemaDefinirAlcance>;

/** Grupos do webhook de saída (RF-Z08); vazia vale todos. */
export const EsquemaDefinirGruposWebhook = z.object({ id: Id, atualizadoEm: Versao, grupos: ListaDeIds(50, E.ids) });
export type EntradaDefinirGruposWebhook = z.infer<typeof EsquemaDefinirGruposWebhook>;
