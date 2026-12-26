'use server';
/**
 * Server Actions da configuração da instalação e do processo, sem tela
 * (spec 0013, RF-W17). As telas (TELA-201, TELA-221, TELA-222, TELA-237,
 * TELA-242, TELA-243 e o canal do grupo) esperam o design aprovado; a
 * assinatura `(estadoAnterior, formulario)` serve a `useActionState`
 * quando vierem.
 *
 * Adaptador fino (ADR 0025): sessão, Zod (R6, CTRL-010), caso de uso e as
 * mensagens do domínio; nenhuma mensagem do banco chega ao retorno
 * (CTRL-045). `exigirAdministracao` responde 404 a quem não é
 * administrador e leva a tentativa à trilha (P-051, RN-532). O banco exige
 * de novo o papel com MFA satisfeito em cada RPC.
 *
 * Daqui saem o `FEEDSM_PERMITE_DEMO` de lib/env.ts (divergência 10) e a
 * cifragem de lib/cifragem.ts (ADR 0023) para o contexto do caso de uso.
 * A URL do Teams nunca vai para log nem para o retorno.
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import * as caso from '@/lib/casos-de-uso/administracao/configuracao';
import type { ContextoConfiguracao } from '@/lib/casos-de-uso/administracao/configuracao';
import { ErroDeReautenticacao } from '@/lib/casos-de-uso/administracao/reautenticacao';
import { cifrar } from '@/lib/cifragem';
import { conferirDestino } from '@/lib/integracoes/http/saida';
import {
  EsquemaConfirmarItem, EsquemaIdentificacao, EsquemaSalvarCalendario, EsquemaSalvarDefinicaoSla, EsquemaDefinirMfa, EsquemaDefinirCanalTeams, EsquemaDefinirEventosCanal, EsquemaDefinirMatriz, EsquemaGrupo, EsquemaNada, EsquemaRemoverCanalTeams,
  EsquemaSalvarCategoria, EsquemaSalvarCodigoResolucao, EsquemaSalvarFuso, EsquemaSalvarMotivoCancelamento, EsquemaSalvarMotivoEspera,
  EsquemaSalvarParametro, EsquemaSalvarRotuloEstado, EsquemaSalvarServico,
} from '@/lib/dominio/configuracao/entradas';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { env } from '@/lib/env';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirAdministracao } from '@/lib/sessao';

const ADMINISTRADOR: readonly Papel[] = ['administrador'];

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

async function executar<S extends z.ZodType, T>(
  esquema: S, formulario: FormData, executarCaso: (contexto: ContextoConfiguracao, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  return executarCom(esquema, camposDe(formulario), executarCaso);
}

async function executarCom<S extends z.ZodType, T>(
  esquema: S, campos: unknown, executarCaso: (contexto: ContextoConfiguracao, entrada: z.infer<S>) => Promise<Resultado<T>>,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirAdministracao(ADMINISTRADOR);
  const r = esquema.safeParse(campos);
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoConfiguracao = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
    papeis: sessao.autorizacao.papeis, segundoFatorEm: sessao.segundoFatorEm, permiteDemo: env.FEEDSM_PERMITE_DEMO,
    cifrar: (texto, aad) => cifrar(texto, aad, 'integracoes'),
    conferirDestino: async (host) => {
      const d = await conferirDestino(host);
      return d.ok ? { ok: true } : { ok: false, falha: d.falha };
    },
  };
  try {
    const resultado = await executarCaso(contexto, r.data);
    if (!resultado.ok && resultado.erro instanceof ErroDeReautenticacao) {
      return { ok: false, codigo: resultado.erro.codigo, mensagem: resultado.erro.message, reautenticacao: resultado.erro.motivo };
    }
    return estadoDoResultado(resultado);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('configuracao.acao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

// Autenticação (spec 0033, emenda 2; TELA-234). Os papéis vêm repetidos no formulário.
export async function definirMfaObrigatorio(_anterior: unknown, formulario: FormData) {
  const campos = { papeis: formulario.getAll('papel'), atualizadoEm: formulario.get('atualizadoEm') };
  return executarCom(EsquemaDefinirMfa, campos, caso.definirMfaObrigatorio);
}

// SLA e calendários (spec 0033, TELA-218 a 220).
export async function carregarSlaPadrao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.carregarSlaPadrao(contexto));
}
export async function salvarDefinicaoSla(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarDefinicaoSla, formulario, caso.salvarDefinicaoSla);
}
export async function salvarCalendario(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarCalendario, formulario, caso.salvarCalendario);
}

// Parâmetros e fuso (RF-W01, RF-W02, RF-W11)
export async function lerParametros(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerParametros(contexto));
}
export async function salvarParametro(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarParametro, formulario, caso.salvarParametro);
}
export async function salvarFusoPadrao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarFuso, formulario, caso.salvarFusoPadrao);
}

// Matriz de prioridade (RF-W03, RF-W12)
export async function lerMatrizPrioridade(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerMatrizPrioridade(contexto));
}
export async function definirMatrizPrioridade(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDefinirMatriz, formulario, caso.definirMatrizPrioridade);
}

// Estados, motivos e códigos (RF-W04 a RF-W06, RF-W13)
export async function lerEstadosEMotivos(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerEstadosEMotivos(contexto));
}
export async function salvarRotuloEstado(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarRotuloEstado, formulario, caso.salvarRotuloEstado);
}
export async function salvarMotivoEspera(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarMotivoEspera, formulario, caso.salvarMotivoEspera);
}
export async function salvarCodigoResolucao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarCodigoResolucao, formulario, caso.salvarCodigoResolucao);
}
export async function salvarMotivoCancelamento(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarMotivoCancelamento, formulario, caso.salvarMotivoCancelamento);
}

// Categorias e serviços (RF-W07, RF-W08, RF-W14)
export async function lerCategoriasEServicos(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerCategoriasEServicos(contexto));
}
export async function salvarCategoria(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarCategoria, formulario, caso.salvarCategoria);
}
export async function salvarServico(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaSalvarServico, formulario, caso.salvarServico);
}

// Identificação da instalação (spec 0034, RF-AD08)
export async function salvarIdentificacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaIdentificacao, formulario, caso.salvarIdentificacao);
}

// Checklist de go-live (RF-W09, RF-W15)
export async function lerChecklistGoLive(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.lerChecklistGoLive(contexto));
}
export async function confirmarItemGoLive(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaConfirmarItem, formulario, caso.confirmarItemGoLive);
}
export async function concluirGoLive(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaNada, formulario, (contexto) => caso.concluirGoLive(contexto));
}

// Canal do Teams por grupo (RF-W10, RF-W16)
export async function lerCanalTeamsGrupo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaGrupo, formulario, caso.lerCanalTeamsGrupo);
}
export async function definirCanalTeamsGrupo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDefinirCanalTeams, formulario, caso.definirCanalTeamsGrupo);
}
export async function removerCanalTeamsGrupo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaRemoverCanalTeams, formulario, caso.removerCanalTeamsGrupo);
}

// Eventos do canal do Teams por grupo (spec 0016, RF-Y04, RF-Y14)
export async function lerEventosCanalGrupo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaGrupo, formulario, caso.lerEventosCanalGrupo);
}
export async function definirEventosCanalGrupo(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDefinirEventosCanal, formulario, caso.definirEventosCanalGrupo);
}
