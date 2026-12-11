/**
 * Acesso a dados dos webhooks de saída e dos registros de entrega e de
 * chamadas (spec 0014, RF-X03 a RF-X05, RF-X09, RF-X16 a RF-X19). Tudo pelo
 * cliente da pessoa, só por RPC da migração 20261214100100; a sessão não
 * tem grant nas tabelas. As RPCs conferem administrador ativo com MFA; a
 * guarda do destino é o gatilho `trg_webhooks_saida_conferir`, que vale
 * também para o dono (Prova 17).
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio (CTRL-045);
 * o formato de cada resposta é conferido pelo Zod. O segredo cifrado e o
 * nonce vão como texto `\x<hex>` (a verificar num projeto, como o Teams da
 * spec 0013); nenhuma resposta traz segredo.
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_SAIDA as M } from '@/lib/dominio/integracoes/mensagens-de-saida';
import { chamarRpc, type ClienteRpc, formato, type Traducoes, traducoesPadrao } from './rpc';

export type ClienteSaida = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: M.semPermissao, naoEncontrado: M.webhookNaoEncontrado, conflitoDeVersao: M.conflito,
  regraViolada: M.recusado, entradaInvalida: M.entradaInvalida,
});

async function chamar<S extends z.ZodType>(
  cliente: ClienteSaida, nome: string, argumentos: Record<string, unknown>, esquema: S, traducoes: Traducoes = {},
): Promise<Resultado<z.infer<S>>> {
  const r = await chamarRpc(cliente, nome, argumentos, PADRAO, traducoes);
  return r.ok ? { ok: true, valor: formato(esquema, r.valor) } : r;
}

const Data = z.string();
const DataOuNula = z.string().nullable();
const Id = z.number().int().positive();
/** O destino recusado pelo gatilho (23514) e a assinatura inválida (22023). */
const DESTINO: Traducoes = {
  '23514': { codigo: 'entrada_invalida', mensagem: M.urlDeSaida },
  '22023': { codigo: 'entrada_invalida', mensagem: M.entradaInvalida },
};

// ---------------------------------------------------------------------
// Assinaturas (RF-X03 a RF-X05, RF-X16)
// ---------------------------------------------------------------------
const Webhook = z.object({
  id: Id, identificador: z.string(), nome: z.string(), url: z.string(), eventos: z.array(z.string()), tipos_registro: z.array(z.string()),
  estado: z.enum(['ativa', 'desativada_por_falhas', 'desativada']), falhas_consecutivas: z.number().int(),
  ultimo_sucesso_em: DataOuNula, segredo_final: z.string().nullable(), versao_chave: z.number().int(),
  segredo_anterior_ate: DataOuNula, criado_em: Data, atualizado_em: Data,
}).strict();
export type Webhook = z.infer<typeof Webhook>;

/** O segredo já cifrado (lib/cifragem.ts), em hexadecimal, e os quatro últimos caracteres. */
export type SegredoCifrado = { cifradoHex: string; nonceHex: string; versaoChave: number; final: string };
/** Nome, URL normalizada, eventos e tipos de registro. */
export type AssinaturaAGravar = { nome: string; url: string; eventos: readonly string[]; tiposRegistro: readonly string[] };

const segredo = (s: SegredoCifrado) => ({
  p_cifrado: `\\x${s.cifradoHex}`, p_nonce: `\\x${s.nonceHex}`, p_versao_chave: s.versaoChave, p_final: s.final,
});

/** As assinaturas, sem segredo (`public.ler_webhooks_saida`). */
export function lerWebhooksSaida(cliente: ClienteSaida): Promise<Resultado<Webhook[]>> {
  return chamar(cliente, 'ler_webhooks_saida', {}, z.array(Webhook));
}

/** Cria a assinatura com o segredo cifrado (`public.criar_webhook_saida`). */
export function criarWebhookSaida(
  cliente: ClienteSaida, identificador: string, a: AssinaturaAGravar, s: SegredoCifrado, idCorrelacao: string,
): Promise<Resultado<Webhook>> {
  return chamar(cliente, 'criar_webhook_saida', {
    p_identificador: identificador, p_nome: a.nome, p_url: a.url, p_eventos: a.eventos, p_tipos_registro: a.tiposRegistro,
    ...segredo(s), p_id_correlacao: idCorrelacao,
  }, Webhook, DESTINO);
}

/** Edita nome, URL, eventos e tipos com a trava (`public.salvar_webhook_saida`). */
export function salvarWebhookSaida(
  cliente: ClienteSaida, id: number, atualizadoEm: string, a: AssinaturaAGravar, idCorrelacao: string,
): Promise<Resultado<Webhook>> {
  return chamar(cliente, 'salvar_webhook_saida', {
    p_id: id, p_atualizado_em: atualizadoEm, p_nome: a.nome, p_url: a.url, p_eventos: a.eventos, p_tipos_registro: a.tiposRegistro,
    p_id_correlacao: idCorrelacao,
  }, Webhook, DESTINO);
}

/** Ativa ou desativa; reativar zera as falhas (`public.definir_situacao_webhook`). */
export function definirSituacaoWebhook(cliente: ClienteSaida, id: number, atualizadoEm: string, ativa: boolean, idCorrelacao: string) {
  return chamar(cliente, 'definir_situacao_webhook', {
    p_id: id, p_atualizado_em: atualizadoEm, p_ativa: ativa, p_id_correlacao: idCorrelacao,
  }, Webhook);
}

/** Troca o segredo; o vigente vale mais 24 h (`public.trocar_segredo_webhook`). */
export function trocarSegredoWebhook(
  cliente: ClienteSaida, id: number, atualizadoEm: string, identificador: string, s: SegredoCifrado, idCorrelacao: string,
): Promise<Resultado<Webhook>> {
  return chamar(cliente, 'trocar_segredo_webhook', {
    p_id: id, p_atualizado_em: atualizadoEm, p_identificador: identificador, ...segredo(s), p_id_correlacao: idCorrelacao,
  }, Webhook);
}

// ---------------------------------------------------------------------
// Entregas (RF-X09, RF-X17)
// ---------------------------------------------------------------------
const Entrega = z.object({
  id: Id, id_evento: z.string(), evento: z.string(), numero: z.string().nullable(), estado: z.string(),
  tentativas: z.number().int(), status_http: z.number().int().nullable(), ultimo_erro: z.string().nullable(),
  criado_em: Data, proxima_tentativa_em: DataOuNula, entregue_em: DataOuNula,
}).strict();
export type EntregaDeWebhook = z.infer<typeof Entrega>;

/** As últimas entregas, sem carga nem resposta (`public.ler_entregas_webhook`). */
export function lerEntregasWebhook(cliente: ClienteSaida, webhookId: number, estado: string | null, limite = 50) {
  return chamar(cliente, 'ler_entregas_webhook', { p_webhook: webhookId, p_estado: estado, p_limite: limite }, z.array(Entrega));
}

const Reenvio = z.object({ id: Id, estado: z.string() }).passthrough();

/** Volta uma entrega à fila com o mesmo id_evento (`public.reenviar_entrega_webhook`). */
export function reenviarEntregaWebhook(cliente: ClienteSaida, entregaId: number, idCorrelacao: string) {
  return chamar(cliente, 'reenviar_entrega_webhook', { p_entrega: entregaId, p_id_correlacao: idCorrelacao }, Reenvio, {
    P0002: { codigo: 'nao_encontrado', mensagem: M.entregaNaoEncontrada },
    '23514': { codigo: 'regra_violada', mensagem: M.entregaNaoReenviavel },
  });
}

const ReenvioEmLote = z.object({ reenviadas: z.number().int() }).passthrough();

/** Volta as dead_letter do intervalo, até 500 (`public.reenviar_dead_letter_webhook`). */
export function reenviarDeadLetterWebhook(cliente: ClienteSaida, webhookId: number, desde: Date, ate: Date, idCorrelacao: string) {
  return chamar(cliente, 'reenviar_dead_letter_webhook', {
    p_webhook: webhookId, p_desde: desde.toISOString(), p_ate: ate.toISOString(), p_id_correlacao: idCorrelacao,
  }, ReenvioEmLote, { '22023': { codigo: 'entrada_invalida', mensagem: M.intervalo } });
}

// ---------------------------------------------------------------------
// Registros de entrega e de chamadas (RF-X18, RF-X19)
// ---------------------------------------------------------------------
const LinhaDeEnvio = z.object({
  id: Id, tipo_evento: z.string(), canal: z.string(), estado: z.string(), tentativas: z.number().int(),
  ultimo_erro: z.string().nullable(), motivo_supressao: z.string().nullable(), numero: z.string().nullable(),
  destinatario: z.string().nullable(), criado_em: Data, enviado_em: DataOuNula, proxima_tentativa_em: DataOuNula,
}).strict();
export type LinhaDeEnvio = z.infer<typeof LinhaDeEnvio>;

/** Linhas de `fila_envios` sem assunto, corpo nem endereço (`public.ler_registro_de_entregas`). */
export function lerRegistroDeEntregas(cliente: ClienteSaida, canal: string | null, estado: string | null, limite = 50) {
  return chamar(cliente, 'ler_registro_de_entregas', { p_canal: canal, p_estado: estado, p_limite: limite }, z.array(LinhaDeEnvio));
}

const Chamada = z.object({
  id_entrega: z.string(), estado: z.string(), tentativas: z.number().int(), erro: z.string().nullable(),
  tamanho_bytes: z.number().int().nullable(), recebida_em: Data, processada_em: DataOuNula,
}).strict();
export type ChamadaDeOrigem = z.infer<typeof Chamada>;

/** Entregas recebidas de uma origem, sem corpo nem IP (`public.ler_chamadas_de_origem`). */
export function lerChamadasDeOrigem(cliente: ClienteSaida, origemId: number, soFalhas: boolean, limite = 50) {
  return chamar(cliente, 'ler_chamadas_de_origem', { p_origem: origemId, p_so_falhas: soFalhas, p_limite: limite }, z.array(Chamada), {
    P0002: { codigo: 'nao_encontrado', mensagem: M.origemNaoEncontrada },
  });
}

// ---------------------------------------------------------------------
// Spec 0017: grupos e evento de teste do webhook (RF-Z08, RF-Z10), pelas
// RPCs de 20261217100100. Leitura própria: `Webhook` acima continua
// estrito e sem `grupos` (R10).
// ---------------------------------------------------------------------
const GruposDoWebhook = z.object({
  id: Id, grupos: z.array(z.object({ id: Id, nome: z.string() }).strict()), atualizado_em: Data,
}).strict();
export type GruposDoWebhook = z.infer<typeof GruposDoWebhook>;

/** Os grupos que filtram a assinatura (`public.ler_grupos_webhook_saida`). */
export function lerGruposWebhook(cliente: ClienteSaida, id: number): Promise<Resultado<GruposDoWebhook>> {
  return chamar(cliente, 'ler_grupos_webhook_saida', { p_id: id }, GruposDoWebhook);
}

/** Grava os grupos com a trava (`public.definir_grupos_webhook_saida`); vazia vale todos. */
export function definirGruposWebhook(cliente: ClienteSaida, id: number, atualizadoEm: string, grupos: readonly number[], idCorrelacao: string) {
  return chamar(cliente, 'definir_grupos_webhook_saida', {
    p_id: id, p_grupos: grupos, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao,
  }, GruposDoWebhook, { '22023': { codigo: 'entrada_invalida', mensagem: M.gruposInvalidos } });
}

/** Evento de teste com carga sintética (`public.enviar_evento_teste_webhook`). */
export function enviarEventoTesteWebhook(cliente: ClienteSaida, id: number, idCorrelacao: string) {
  return chamar(cliente, 'enviar_evento_teste_webhook', { p_id: id, p_id_correlacao: idCorrelacao },
    z.object({ enfileirada: z.boolean() }).strict(), {
      '22023': { codigo: 'regra_violada', mensagem: M.webhookInativo },
      // R0017-01: o limite de 5 testes por hora também mora na RPC.
      '54000': { codigo: 'limite_de_taxa', mensagem: M.limiteDeTeste },
    });
}
