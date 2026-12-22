'use server';
/**
 * Server Actions de catálogo, carrinho, requisições e aprovações, sem tela
 * (spec 0007, RF-C21). As telas esperam o design; a assinatura
 * `(estadoAnterior, formulario)` serve a `useActionState` quando vierem.
 *
 * Cada ação é um adaptador fino (ADR 0025): `exigirSessao` (lib/sessao.ts),
 * Zod (R6, CTRL-010) e o caso de uso com o acesso a dados ligado ao cliente
 * da pessoa (toda gravação passa pela RLS e pelas RPCs). Nenhuma mensagem do
 * banco chega ao retorno (CTRL-045). Formulário recusado devolve `campos`
 * com o erro de cada variável (RF-C04).
 *
 * Os eventos que a submissão e as decisões gravam no outbox saem pelo tique
 * (spec 0005); o despacho imediato de `app/_acoes/registros.ts` precisa do
 * id dos registros, que a submissão não devolve (só os números).
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023).
 */
import type { z } from 'zod';
import { criarDelegacao as casoDelegacao, decidirAprovacao as casoDecidir, decidirPeloNumero as casoPeloNumero } from '@/lib/casos-de-uso/catalogo/aprovacoes';
import { acrescentarLinha as casoAcrescentar, alterarLinha as casoAlterar, removerLinha as casoRemover } from '@/lib/casos-de-uso/catalogo/carrinho';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { enviarPedido as casoEnviar } from '@/lib/casos-de-uso/catalogo/pedido';
import {
  cancelarItem as casoCancelarItem,
  cancelarRequisicao as casoCancelarRequisicao,
  informarNaoAtendido as casoNaoAtendido,
  pedirCancelamento as casoPedirCancelamento,
} from '@/lib/casos-de-uso/catalogo/requisicao';
import {
  EsquemaAcrescentarLinha, EsquemaAlterarLinha, EsquemaCancelarItem, EsquemaCancelarRequisicao, EsquemaCriarDelegacao,
  EsquemaDecidirAprovacao, EsquemaDecidirPeloNumero, EsquemaEnviarPedido, EsquemaInformarNaoAtendido, EsquemaPedirCancelamento, EsquemaRemoverLinha,
} from '@/lib/dominio/catalogo/entradas';
import { estadoDoResultadoDoCatalogo, type EstadoDaAcaoDoCatalogo } from '@/lib/dominio/catalogo/estado-da-acao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirSessao, type Sessao } from '@/lib/sessao';

/** Os campos do formulário como objeto de textos; arquivo vira undefined (o Zod recusa). */
function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

function contextoDe(sessao: Sessao): ContextoCatalogo {
  return { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId };
}

/**
 * Valida, chama o caso de uso e converte. FalhaDeDependencia vira a mensagem
 * genérica, com o evento no log; defeito segue para o erro genérico do Next.
 */
async function executar<S extends z.ZodType, T>(
  esquema: S,
  formulario: FormData,
  caso: (contexto: ContextoCatalogo, entrada: z.infer<S>) => Promise<Resultado<T>>,
  evento: string,
): Promise<EstadoDaAcaoDoCatalogo<T>> {
  const sessao = await exigirSessao();
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  try {
    return estadoDoResultadoDoCatalogo(await caso(contextoDe(sessao), r.data));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Acrescentar linha ao carrinho (RF-C06): `beneficiarios` e `respostas` em JSON. */
export async function acrescentarLinha(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaAcrescentarLinha, formulario, casoAcrescentar, 'catalogo.linha_falhou');
}

/** Alterar linha do carrinho (RF-C06). */
export async function alterarLinha(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaAlterarLinha, formulario, casoAlterar, 'catalogo.linha_falhou');
}

/** Remover linha do carrinho (RF-C06). */
export async function removerLinha(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaRemoverLinha, formulario, casoRemover, 'catalogo.linha_falhou');
}

/** Enviar o pedido (RF-C09). */
export async function enviarPedido(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaEnviarPedido, formulario, casoEnviar, 'catalogo.envio_falhou');
}

/** Aprovar ou rejeitar (RF-C12). */
/** Spec 0028 (TELA-022 e 042): decide pelo número; o id e a justificativa vêm da releitura no servidor. */
export async function decidirPeloNumero(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDecidirPeloNumero, formulario, casoPeloNumero, 'aprovacoes.decisao_falhou');
}

export async function decidirAprovacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaDecidirAprovacao, formulario, casoDecidir, 'aprovacoes.decisao_falhou');
}

/** Criar delegação (RF-C13). */
export async function criarDelegacao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaCriarDelegacao, formulario, casoDelegacao, 'aprovacoes.delegacao_falhou');
}

/** Cancelar o próprio item (RF-C17). */
export async function cancelarItem(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaCancelarItem, formulario, casoCancelarItem, 'requisicoes.cancelamento_falhou');
}

/** Cancelar o pedido inteiro (RF-C17). */
export async function cancelarRequisicao(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaCancelarRequisicao, formulario, casoCancelarRequisicao, 'requisicoes.cancelamento_falhou');
}

/** Pedir o cancelamento de item em atendimento, por nota pública (RN-121). */
export async function pedirCancelamento(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPedirCancelamento, formulario, casoPedirCancelamento, 'requisicoes.pedido_falhou');
}

/** Informar que não foi atendido (RF-C18). */
export async function informarNaoAtendido(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaInformarNaoAtendido, formulario, casoNaoAtendido, 'requisicoes.reabertura_falhou');
}
