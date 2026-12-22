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
  conferirJanela as casoConferirJanela, registrarMudancaCompleta as casoRegistrarCompleta,
} from '@/lib/casos-de-uso/mudancas/atendimento';
import {
  avancarMudanca as casoAvancar, concederExcecao as casoExcecao, converterEmNormal as casoConverter,
  criarCongelamento as casoCongelamento, definirSituacaoModelo as casoSituacao, elevarRisco as casoElevar,
  registrarMudanca as casoRegistrar, registrarResultado as casoResultado, registrarRevisao as casoRevisao,
  reprogramarMudanca as casoReprogramar, reverterMudanca as casoReverter, salvarModelo as casoModelo, salvarMudanca as casoSalvar,
  alterarCongelamento as casoAlterarCongelamento, removerCongelamento as casoRemoverCongelamento,
  salvarModeloConferido as casoModeloConferido,
} from '@/lib/casos-de-uso/mudancas/mudanca';
import { vincular as casoVincular } from '@/lib/casos-de-uso/registros/vinculos';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { EsquemaVincular } from '@/lib/dominio/registros/entradas';
import type { ConferenciaDaJanela, MudancaSalva } from '@/lib/dados/mudancas';
import type { Gravacao } from '@/lib/dados/registros';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import {
  EsquemaAvancarMudanca, EsquemaConferirJanela, EsquemaCriarCongelamento, EsquemaRegistrarMudancaCompleta, EsquemaElevarRisco, EsquemaExcecaoCongelamento, EsquemaRegistrarMudanca,
  EsquemaRegistroDeMudanca, EsquemaReprogramarMudanca, EsquemaResultadoMudanca, EsquemaReverterMudanca,
  EsquemaRevisaoPosImplementacao, EsquemaSalvarModelo, EsquemaSalvarMudanca, EsquemaSituacaoModelo,
  EsquemaAlterarCongelamento, EsquemaRemoverCongelamento, EsquemaSalvarModeloConferido,
} from '@/lib/dominio/mudancas/entradas';
import {
  ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro,
} from '@/lib/dominio/registros/estado-da-acao';
import { MENSAGENS_DE_MUDANCA } from '@/lib/dominio/mudancas/mensagens';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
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

/** Alterar o congelamento (spec 0027, RF-PB26). */
export async function alterarCongelamento(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(CONGELAMENTO), EsquemaAlterarCongelamento, formulario, casoAlterarCongelamento, 'mudancas.congelamento_falhou', false);
}

/** Remover o congelamento (RF-PB26). */
export async function removerCongelamento(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(CONGELAMENTO), EsquemaRemoverCongelamento, formulario, casoRemoverCongelamento, 'mudancas.congelamento_falhou', false);
}

/** Criar ou editar o modelo pela TELA-129, com a conferência de concorrência (RF-PB25). */
export async function salvarModeloConferido(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaSalvarModeloConferido, formulario, casoModeloConferido, 'mudancas.modelo_falhou', false);
}

/** Criar ou alterar o modelo de mudança padrão (RF-132). */
export async function salvarModeloMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaSalvarModelo, formulario, casoModelo, 'mudancas.modelo_falhou', false);
}

/** Ativar, suspender ou inativar o modelo (RF-132). */
export async function definirSituacaoModelo(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(await exigirPapel(GESTOR), EsquemaSituacaoModelo, formulario, casoSituacao, 'mudancas.situacao_falhou', false);
}

/**
 * Registrar a CHG com tudo da TELA-117 numa transação só (spec 0026,
 * RF-MU09, G0026-08); a emergencial com `enviar` já vai para a aprovação.
 */
export async function registrarMudancaCompleta(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executarAcao(
    await exigirPapel(ATENDENTES), EsquemaRegistrarMudancaCompleta, formulario, casoRegistrarCompleta, 'mudancas.registrar_completa',
  );
}

/**
 * Conferir a janela enquanto a pessoa preenche (spec 0026, RF-MU08). Só
 * leitura: nada a despachar. Sem limite próprio: o limite é o do banco
 * (G0026-10), e a recusa volta traduzida (`limite_de_taxa`).
 */
export async function conferirJanela(entrada: {
  servicos: readonly number[]; inicio: string; fim: string; tarefaId?: number | null;
}): Promise<EstadoDaAcaoDeRegistro<ConferenciaDaJanela>> {
  const sessao = await exigirPapel(ATENDENTES);
  const r = EsquemaConferirJanela.safeParse(entrada);
  if (!r.success) return estadoDaValidacao(r.error);
  try {
    return estadoDoResultado(await casoConferirJanela({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() }, r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.conferir_janela', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/**
 * "Vincular incidente" e "Vincular problema" da aba Vínculos (spec 0026,
 * RF-MU21): a pessoa escreve o número; o registro é achado pela leitura do
 * atendimento (quem não o vê recebe a mesma mensagem de inexistente) e o
 * vínculo é o da spec 0004, com as mesmas regras no domínio e no banco.
 */
export async function vincularNaMudanca(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  const sessao = await exigirPapel(ATENDENTES);
  const numero = numeroCanonico(String(formulario.get('numeroDoVinculo') ?? '').trim());
  const rotaDoNumeroLido = numero === null ? null : rotaDoNumero(numero);
  const invalido = { ok: false, codigo: 'entrada_invalida', mensagem: MENSAGENS_DE_MUDANCA.vinculoNaoEncontrado } as const;
  if (numero === null || (rotaDoNumeroLido !== 'incidente' && rotaDoNumeroLido !== 'problema')) return invalido;
  let destino: number;
  try {
    const lido = await sessao.dados.atendimento.lerRegistro(numero);
    if (lido === null) return invalido;
    destino = lido.id;
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.vinculo', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
  const fd = new FormData();
  fd.set('origemId', String(formulario.get('tarefaId') ?? ''));
  fd.set('destinoId', String(destino));
  fd.set('tipo', String(formulario.get('tipo') ?? ''));
  return executarAcao(sessao, EsquemaVincular, fd, casoVincular, 'mudancas.vinculo');
}
