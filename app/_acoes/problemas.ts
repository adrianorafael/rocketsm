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
import type { ResolucaoGravada } from '@/lib/dados/problemas';
import type { Gravacao } from '@/lib/dados/registros';
import type { Papel } from '@/lib/dominio/autenticacao';
import {
  EsquemaAnaliseProblema, EsquemaAvancarProblema, EsquemaFecharProblema, EsquemaRegistrarProblema, EsquemaResolverProblema,
  EsquemaVincularErroConhecido,
} from '@/lib/dominio/problemas/entradas';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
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
