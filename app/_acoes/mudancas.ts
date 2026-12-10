'use server';
/**
 * Server Actions da mudança, do modelo e do congelamento, sem tela (spec
 * 0009, RF-P27). As telas esperam o design (P-050); a assinatura
 * `(estadoAnterior, formulario)` serve a `useActionState` quando vierem.
 *
 * Cada ação é um adaptador fino (ADR 0025): confere a sessão e o papel
 * (lib/sessao.ts), valida com Zod e chama o caso de uso pelo adaptador de
 * app/_acoes/executar.ts. As ações do gestor exigem o papel aqui e a RPC
 * `security definer` confere de novo (ADR 0034 proposta). Nenhuma mensagem
 * do banco chega ao retorno (CTRL-045). CSRF: conferência de Origin do Next
 * (CTRL-023).
 */
import {
  avancarMudanca as casoAvancar, concederExcecao as casoExcecao, converterEmNormal as casoConverter,
  criarCongelamento as casoCongelamento, definirSituacaoModelo as casoSituacao, elevarRisco as casoElevar,
  registrarMudanca as casoRegistrar, registrarResultado as casoResultado, registrarRevisao as casoRevisao,
  reprogramarMudanca as casoReprogramar, reverterMudanca as casoReverter, salvarModelo as casoModelo, salvarMudanca as casoSalvar,
} from '@/lib/casos-de-uso/mudancas/mudanca';
import type { MudancaSalva } from '@/lib/dados/mudancas';
import type { Gravacao } from '@/lib/dados/registros';
import type { Papel } from '@/lib/dominio/autenticacao';
import {
  EsquemaAvancarMudanca, EsquemaCriarCongelamento, EsquemaElevarRisco, EsquemaExcecaoCongelamento, EsquemaRegistrarMudanca,
  EsquemaRegistroDeMudanca, EsquemaReprogramarMudanca, EsquemaResultadoMudanca, EsquemaReverterMudanca,
  EsquemaRevisaoPosImplementacao, EsquemaSalvarModelo, EsquemaSalvarMudanca, EsquemaSituacaoModelo,
} from '@/lib/dominio/mudancas/entradas';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { exigirPapel } from '@/lib/sessao';
import { executarAcao } from './executar';

type Estado = EstadoDaAcaoDeRegistro<Gravacao>;

/** Quem atende registros (RN-506). */
const ATENDENTES: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas'];
const GESTOR: readonly Papel[] = ['gestor_de_mudancas'];
/** Congelamento: gestor de mudanças ou administrador (RF-139). */
const CONGELAMENTO: readonly Papel[] = ['gestor_de_mudancas', 'administrador'];

/** Registrar CHG padrão, normal ou emergencial (RF-130). */
export async function registrarMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaRegistrarMudanca, formulario, casoRegistrar, 'mudancas.registrar_falhou');
}

/** Editar os campos da CHG; devolve as CHG em conflito (RF-130, RF-133, RF-138). */
export async function salvarMudanca(
  _anterior: EstadoDaAcaoDeRegistro<MudancaSalva> | null, formulario: FormData,
): Promise<EstadoDaAcaoDeRegistro<MudancaSalva>> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaSalvarMudanca, formulario, casoSalvar, 'mudancas.salvar_falhou');
}

/** Avançar a CHG por uma aresta do grafo (RF-131, RF-134, RF-136). */
export async function avancarMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaAvancarMudanca, formulario, casoAvancar, 'mudancas.avanco_falhou');
}

/** Reprogramar a CHG agendada (RN-272). */
export async function reprogramarMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaReprogramarMudanca, formulario, casoReprogramar, 'mudancas.reprogramar_falhou');
}

/** Elevar o risco na avaliação, pelo gestor (RF-133). */
export async function elevarRisco(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaElevarRisco, formulario, casoElevar, 'mudancas.risco_falhou');
}

/** Converter a padrão em normal no rascunho (RF-132). */
export async function converterEmNormal(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaRegistroDeMudanca, formulario, casoConverter, 'mudancas.converter_falhou');
}

/** Exceção ao congelamento, pelo gestor (RF-139). */
export async function concederExcecaoCongelamento(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaExcecaoCongelamento, formulario, casoExcecao, 'mudancas.excecao_falhou');
}

/** Reverter a CHG em implementação (RN-283). */
export async function reverterMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaReverterMudanca, formulario, casoReverter, 'mudancas.reverter_falhou');
}

/** Resultado e lições na revisão (RF-140). */
export async function registrarResultadoMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(ATENDENTES), EsquemaResultadoMudanca, formulario, casoResultado, 'mudancas.resultado_falhou');
}

/** Revisão pós-implementação da emergencial, pelo gestor (RF-135). */
export async function registrarRevisaoPosImplementacao(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaRevisaoPosImplementacao, formulario, casoRevisao, 'mudancas.revisao_falhou');
}

/** Cadastrar congelamento (RF-139). */
export async function criarCongelamento(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(CONGELAMENTO), EsquemaCriarCongelamento, formulario, casoCongelamento, 'mudancas.congelamento_falhou', false);
}

/** Criar ou alterar o modelo de mudança padrão (RF-132). */
export async function salvarModeloMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaSalvarModelo, formulario, casoModelo, 'mudancas.modelo_falhou', false);
}

/** Ativar, suspender ou inativar o modelo (RF-132). */
export async function definirSituacaoModelo(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaSituacaoModelo, formulario, casoSituacao, 'mudancas.situacao_falhou', false);
}
