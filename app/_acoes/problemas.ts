'use server';
/**
 * Server Actions do problema, sem tela (spec 0009, RF-P27). As telas que as
 * chamam esperam o design (P-050); a assinatura `(estadoAnterior,
 * formulario)` serve a `useActionState` quando vierem.
 *
 * Cada ação é um adaptador fino (ADR 0025): confere a sessão e o papel
 * (lib/sessao.ts), valida com Zod e chama o caso de uso pelo adaptador de
 * app/_acoes/executar.ts. Toda gravação passa pela RLS; nenhuma mensagem do
 * banco chega ao retorno (CTRL-045). CSRF: conferência de Origin do Next
 * (CTRL-023).
 */
import {
  avancarProblema as casoAvancar, fecharProblema as casoFechar, registrarAnalise as casoAnalise,
  registrarProblema as casoRegistrar, resolverProblema as casoResolver, vincularErroConhecido as casoErroConhecido,
} from '@/lib/casos-de-uso/problemas/problema';
import {
  completarErroConhecido as casoCompletar, type ProblemaRegistrado, publicarErroConhecido as casoPublicar,
  registrarProblemaDaTela as casoRegistrarDaTela, vincularNoProblema as casoVincular,
} from '@/lib/casos-de-uso/problemas/telas';
import type { PreparacaoDeProblema } from '@/lib/dados/problemas';
import { numeroCanonico } from '@/lib/dominio/atendimento/numero';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { ResolucaoGravada } from '@/lib/dados/problemas';
import type { Gravacao } from '@/lib/dados/registros';
import type { Papel } from '@/lib/dominio/autenticacao';
import {
  EsquemaAnaliseProblema, EsquemaAvancarProblema, EsquemaFecharProblema, EsquemaRegistrarProblema, EsquemaResolverProblema,
  EsquemaVincularErroConhecido, EsquemaCompletarErroConhecido, EsquemaPublicarErroConhecido, EsquemaRegistrarProblemaDaTela,
  EsquemaVincularNoProblema, LIMITES_DE_PROBLEMA,
} from '@/lib/dominio/problemas/entradas';
import {
  ESTADO_DE_FALHA, estadoDoResultado, type EstadoDaAcaoDeRegistro,
} from '@/lib/dominio/registros/estado-da-acao';
import { exigirPapel } from '@/lib/sessao';
import { executarAcao } from './executar';

type Estado = EstadoDaAcaoDeRegistro<Gravacao>;

/** Quem atende registros (RN-506). */
const ATENDENTES: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas'];

/** Registrar PRB proativo ou a partir de incidentes (RF-110, RF-090). */
export async function registrarProblema(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaRegistrarProblema, formulario, casoRegistrar, 'problemas.registrar_falhou');
}

/** Causa raiz, método, contorno e solução definitiva (RF-113). */
export async function registrarAnalise(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaAnaliseProblema, formulario, casoAnalise, 'problemas.analise_falhou');
}

/** Vincular o artigo de erro conhecido (RF-114). */
export async function vincularErroConhecido(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaVincularErroConhecido, formulario, casoErroConhecido, 'problemas.erro_conhecido_falhou');
}

/** Avançar na análise (RF-111). */
export async function avancarProblema(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaAvancarProblema, formulario, casoAvancar, 'problemas.avanco_falhou');
}

/** Resolver o PRB e os incidentes escolhidos (RF-117). */
export async function resolverProblema(
  _anterior: EstadoDaAcaoDeRegistro<ResolucaoGravada> | null, formulario: FormData,
): Promise<EstadoDaAcaoDeRegistro<ResolucaoGravada>> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaResolverProblema, formulario, casoResolver, 'problemas.resolucao_falhou');
}

/** Fechar o PRB resolvido (RN-217). */
export async function fecharProblema(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaFecharProblema, formulario, casoFechar, 'problemas.fechamento_falhou');
}

// ---------------------------------------------------------------------
// Spec 0027: as telas do atendimento
// ---------------------------------------------------------------------

/** A TELA-116: registra e, com `mudanca`, liga a causadora (RF-PB08, RF-PB08b). */
export async function registrarProblemaNaTela(
  _anterior: EstadoDaAcaoDeRegistro<ProblemaRegistrado> | null, formulario: FormData,
): Promise<EstadoDaAcaoDeRegistro<ProblemaRegistrado>> {
  return executarAcao(
    await exigirPapel(ATENDENTES), EsquemaRegistrarProblemaDaTela, formulario, casoRegistrarDaTela, 'problemas.registrar_falhou',
  );
}

/** A prévia dos incidentes pelos números (RF-PB05); só leitura. */
export async function prepararProblema(numeros: readonly string[]): Promise<EstadoDaAcaoDeRegistro<PreparacaoDeProblema>> {
  const sessao = await exigirPapel(ATENDENTES);
  const lista = Array.isArray(numeros)
    ? numeros.map((n) => numeroCanonico(String(n))).filter((n): n is string => n !== null).slice(0, LIMITES_DE_PROBLEMA.incidentesMaximo)
    : [];
  try {
    return estadoDoResultado(await sessao.dados.problemas.preparar(lista));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('problemas.preparar_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Vincular incidente, causadora ou mudança que resolve pelo número (RF-PB15). */
export async function vincularNoProblema(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaVincularNoProblema, formulario, casoVincular, 'problemas.vinculo_falhou');
}

/** Completar o rascunho do erro conhecido (RF-PB20). */
export async function completarErroConhecido(
  _anterior: EstadoDaAcaoDeRegistro<Gravacao & { corpoMantido: boolean }> | null, formulario: FormData,
): Promise<EstadoDaAcaoDeRegistro<Gravacao & { corpoMantido: boolean }>> {
  return executarAcao(
    await exigirPapel(ATENDENTES), EsquemaCompletarErroConhecido, formulario, casoCompletar, 'problemas.artigo_falhou', false,
  );
}

/** Publicar o artigo e registrar o erro conhecido (RF-PB20). */
export async function publicarErroConhecido(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaPublicarErroConhecido, formulario, casoPublicar, 'problemas.publicacao_falhou');
}
