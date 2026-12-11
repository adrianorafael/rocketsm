/**
 * Acesso a dados dos modelos de mensagem e das regras de notificação
 * (spec 0014, RF-X12, RF-X14, RF-X20). Tudo pelo cliente da pessoa, só
 * por RPC da migração 20261214100100; a sessão não tem grant nas tabelas.
 * O conteúdo do modelo é conferido pelo gatilho `trg_modelos_mensagem_conferir`
 * (23514) e as restrições da regra pelo esquema (23514), também para o dono.
 *
 * O SQLSTATE vira código de domínio com a mensagem do domínio (CTRL-045);
 * o formato de cada resposta é conferido pelo Zod.
 */
import 'server-only';
import { z } from 'zod';
import type { Resultado } from '@/lib/dominio/erros';
import { MENSAGENS_DE_NOTIFICACOES as M } from '@/lib/dominio/notificacoes/mensagens';
import { chamarRpc, type ClienteRpc, formato, type Traducoes, traducoesPadrao } from './rpc';

export type ClienteNotificacoes = ClienteRpc;

const PADRAO = traducoesPadrao({
  semPermissao: M.semPermissao, naoEncontrado: M.modeloNaoEncontrado, conflitoDeVersao: M.conflito,
  regraViolada: M.recusado, entradaInvalida: M.entradaInvalida,
});

async function chamar<S extends z.ZodType>(
  cliente: ClienteNotificacoes, nome: string, argumentos: Record<string, unknown>, esquema: S, traducoes: Traducoes = {},
): Promise<Resultado<z.infer<S>>> {
  const r = await chamarRpc(cliente, nome, argumentos, PADRAO, traducoes);
  return r.ok ? { ok: true, valor: formato(esquema, r.valor) } : r;
}

const Data = z.string();
const Id = z.number().int().positive();

// ---------------------------------------------------------------------
// Modelos (RF-X12, RF-X20)
// ---------------------------------------------------------------------
const Modelo = z.object({
  id: Id, codigo: z.string(), canal: z.string(), assunto: z.string().nullable(), corpo: z.string(), ativo: z.boolean(),
  de_fabrica: z.boolean(), restauravel: z.boolean(), atualizado_em: Data,
  /** Spec 0016 (RF-Y09): as variáveis da família do código. */
  variaveis: z.array(z.string()),
}).strict();
export type ModeloDeMensagem = z.infer<typeof Modelo>;

const Modelos = z.object({ modelos: z.array(Modelo), variaveis: z.array(z.string()) }).strict();
export type ModelosDeMensagem = z.infer<typeof Modelos>;

/** Os modelos e a lista de variáveis (`public.ler_modelos_mensagem`). */
export function lerModelosMensagem(cliente: ClienteNotificacoes): Promise<Resultado<ModelosDeMensagem>> {
  return chamar(cliente, 'ler_modelos_mensagem', {}, Modelos);
}

/** Assunto, corpo e ativação com a trava (`public.salvar_modelo_mensagem`). */
export function salvarModeloMensagem(
  cliente: ClienteNotificacoes, id: number, atualizadoEm: string, m: { assunto: string | null; corpo: string; ativo: boolean },
  idCorrelacao: string,
): Promise<Resultado<ModeloDeMensagem>> {
  return chamar(cliente, 'salvar_modelo_mensagem', {
    p_id: id, p_atualizado_em: atualizadoEm, p_assunto: m.assunto, p_corpo: m.corpo, p_ativo: m.ativo, p_id_correlacao: idCorrelacao,
  }, Modelo);
}

/** Volta ao texto de fábrica (`public.restaurar_modelo_mensagem`). */
export function restaurarModeloMensagem(cliente: ClienteNotificacoes, id: number, atualizadoEm: string, idCorrelacao: string) {
  return chamar(cliente, 'restaurar_modelo_mensagem', { p_id: id, p_atualizado_em: atualizadoEm, p_id_correlacao: idCorrelacao }, Modelo, {
    '22023': { codigo: 'regra_violada', mensagem: M.modeloSemFabrica },
  });
}

// ---------------------------------------------------------------------
// Regras (RF-X14, RF-X20)
// ---------------------------------------------------------------------
const Regra = z.object({
  id: Id, nome: z.string(), tipo_registro: z.string().nullable(), evento: z.string(), destinatarios: z.array(z.string()),
  canais: z.array(z.string()), ativo: z.boolean(), desativada_em: z.string().nullable(), desativada_por: z.string().nullable(),
  atualizado_em: Data,
}).strict();
export type RegraDeNotificacao = z.infer<typeof Regra>;

/** O que se grava numa regra. */
export type RegraAGravar = {
  id: number | null; atualizadoEm: string | null; nome: string; tipoRegistro: string | null; evento: string;
  destinatarios: readonly string[]; canais: readonly string[]; ativo: boolean;
};

/** As regras com quem desativou (`public.ler_regras_notificacao`). */
export function lerRegrasNotificacao(cliente: ClienteNotificacoes): Promise<Resultado<RegraDeNotificacao[]>> {
  return chamar(cliente, 'ler_regras_notificacao', {}, z.array(Regra));
}

/** Cria (sem id) ou edita com a trava (`public.salvar_regra_notificacao`). */
export function salvarRegraNotificacao(cliente: ClienteNotificacoes, r: RegraAGravar, idCorrelacao: string) {
  return chamar(cliente, 'salvar_regra_notificacao', {
    p_id: r.id, p_atualizado_em: r.atualizadoEm, p_nome: r.nome, p_tipo_registro: r.tipoRegistro, p_evento: r.evento,
    p_destinatarios: r.destinatarios, p_canais: r.canais, p_ativo: r.ativo, p_id_correlacao: idCorrelacao,
  }, Regra, { P0002: { codigo: 'nao_encontrado', mensagem: M.regraNaoEncontrada } });
}

// ---------------------------------------------------------------------
// Spec 0017: alcance da regra, teste do modelo, reenvio e canal com
// problema (RF-Z07, RF-Z09, RF-Z11, RF-Z13), pelas RPCs de 20261217100100.
// Leituras próprias: `regra_em_json` não muda (a 0.15.0 a lê por esquema
// estrito).
// ---------------------------------------------------------------------
const Nomeado = z.object({ id: z.union([Id, z.string()]), nome: z.string() }).strict();
const Alcance = z.object({
  id: Id, evento: z.string(), condicoes: z.record(z.string(), z.array(z.union([z.string(), z.number()]))),
  pessoas: z.array(Nomeado), grupos: z.array(Nomeado), dono_servico: z.boolean(), atualizado_em: Data,
}).strict();
export type AlcanceDaRegra = z.infer<typeof Alcance>;

/** O que se grava no alcance (as condições já conferidas pelo domínio). */
export type AlcanceAGravar = {
  condicoes: Record<string, unknown>; pessoas: readonly string[]; grupos: readonly number[]; donoServico: boolean;
};

/** Condições e destinatários extras (`public.ler_alcance_regra_notificacao`). */
export function lerAlcanceRegra(cliente: ClienteNotificacoes, id: number): Promise<Resultado<AlcanceDaRegra>> {
  return chamar(cliente, 'ler_alcance_regra_notificacao', { p_id: id }, Alcance, {
    P0002: { codigo: 'nao_encontrado', mensagem: M.regraNaoEncontrada },
  });
}

/** Grava o alcance com a trava (`public.definir_alcance_regra_notificacao`). */
export function definirAlcanceRegra(cliente: ClienteNotificacoes, id: number, atualizadoEm: string, a: AlcanceAGravar, idCorrelacao: string) {
  return chamar(cliente, 'definir_alcance_regra_notificacao', {
    p_id: id, p_atualizado_em: atualizadoEm, p_condicoes: a.condicoes, p_pessoas: a.pessoas, p_grupos: a.grupos,
    p_dono_servico: a.donoServico, p_id_correlacao: idCorrelacao,
  }, Alcance, {
    P0002: { codigo: 'nao_encontrado', mensagem: M.regraNaoEncontrada },
    '22023': { codigo: 'entrada_invalida', mensagem: M.alcanceInvalido },
    '23514': { codigo: 'regra_violada', mensagem: M.regra.nota_privada_destinatario },
  });
}

/** Teste para o próprio e-mail (`public.enviar_teste_modelo`). */
export function enviarTesteModelo(cliente: ClienteNotificacoes, id: number, idCorrelacao: string) {
  return chamar(cliente, 'enviar_teste_modelo', { p_id: id, p_id_correlacao: idCorrelacao },
    z.object({ enfileirado: z.boolean() }).strict(), {
      '22023': { codigo: 'regra_violada', mensagem: M.testeSemEmail },
      // R0017-01: o limite de 5 testes por hora também mora na RPC.
      '54000': { codigo: 'limite_de_taxa', mensagem: M.limiteDeTeste },
    });
}

/**
 * Tentar agora um envio que falhou (`public.reenviar_envio`). R0017-02:
 * `{ reenviado: false }` quando o destinatário não pode mais receber (o
 * banco suprimiu a linha); o e-mail reenviado passa pelo limite por hora.
 */
export function reenviarEnvio(cliente: ClienteNotificacoes, id: number, idCorrelacao: string) {
  return chamar(cliente, 'reenviar_envio', { p_id: id, p_id_correlacao: idCorrelacao }, z.object({ reenviado: z.boolean() }).strict(), {
    P0002: { codigo: 'nao_encontrado', mensagem: M.envioNaoEncontrado },
    '22023': { codigo: 'regra_violada', mensagem: M.envioNaoReenviavel },
  });
}

const ComProblema = z.object({
  usuario_id: z.string(), nome: z.string(), canal: z.string(), codigo: z.string(), desde: Data,
}).strict();
export type CanalComProblema = z.infer<typeof ComProblema>;

/** As pessoas com canal "com problema", sem endereço (`public.ler_canais_com_problema`). */
export function lerCanaisComProblema(cliente: ClienteNotificacoes): Promise<Resultado<CanalComProblema[]>> {
  return chamar(cliente, 'ler_canais_com_problema', {}, z.array(ComProblema));
}
