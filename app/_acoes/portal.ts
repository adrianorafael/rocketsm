'use server';
/**
 * Server Actions das telas novas do portal (spec 0025, seção 7). Adaptadores
 * finos (ADR 0025): `exigirSessao`, Zod, o caso de uso com o acesso a dados
 * ligado ao cliente da pessoa e o estado da ação. O portal vem do slug, nunca
 * de um id do formulário; `privada` da mensagem e o motivo do cancelamento do
 * INC nunca vêm do formulário.
 *
 * Depois de uma gravação aceita, `after()` despacha os eventos do registro,
 * como as ações de registros (spec 0005, RF-S12): melhor esforço, o tique
 * recolhe o que sobrar.
 */
import { after } from 'next/server';
import type { z } from 'zod';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { despacharAposCommit } from '@/lib/casos-de-uso/jobs/tique';
import { dependenciasDosJobs } from '@/lib/casos-de-uso/jobs/dependencias';
import {
  cancelarMeuIncidenteDoPortal as casoCancelarIncidente,
  enviarMensagemDoPortal as casoMensagem,
  previaDoCancelamento as casoPrevia,
  relatarProblema as casoRelatar,
} from '@/lib/casos-de-uso/portal/solicitante';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import {
  EsquemaCancelarMeuIncidenteDoPortal, EsquemaMensagemDoPortal, EsquemaPreviaDoCancelamento, EsquemaRelatarProblema,
} from '@/lib/dominio/portal/entradas';
import {
  ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro,
} from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirSessao } from '@/lib/sessao';

function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

/** Agenda o despacho pós-commit do registro tocado (RF-S12). Nunca lança. */
function despacharDepois(id: number, idCorrelacao: string): void {
  after(async () => {
    try {
      await despacharAposCommit(dependenciasDosJobs(), id);
    } catch (erro) {
      log.erro('job.pos_commit', { id_correlacao: idCorrelacao, codigo_erro: 'pos_commit_indisponivel', pilha: pilhaSemMensagem(erro) });
    }
  });
}

async function executar<S extends z.ZodType, T>(
  esquema: S,
  formulario: FormData,
  caso: (contexto: ContextoCatalogo, entrada: z.infer<S>) => Promise<Resultado<T>>,
  evento: string,
  tocado?: (entrada: z.infer<S>, valor: T) => number,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const sessao = await exigirSessao();
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  const contexto: ContextoCatalogo = {
    dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date(), usuarioId: sessao.usuarioId,
  };
  try {
    const resultado = await caso(contexto, r.data);
    if (resultado.ok && tocado) despacharDepois(tocado(r.data, resultado.valor), sessao.idCorrelacao);
    return estadoDoResultado(resultado);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Relatar um problema (TELA-019, RF-O07): o slug do portal, nunca o id. */
export async function relatarProblema(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaRelatarProblema, formulario, casoRelatar, 'portal.relato_falhou', (_e, v) => v.id);
}

/** Mensagem do solicitante no INC (RF-O18): sempre nota pública. */
export async function enviarMensagemDoPortal(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaMensagemDoPortal, formulario, casoMensagem, 'portal.mensagem_falhou', (e) => e.tarefaId);
}

/** O que o cancelamento do pedido faria em cada item (TELA-038, RF-O23). */
export async function previaDoCancelamentoDoPedido(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaPreviaDoCancelamento, formulario, casoPrevia, 'portal.previa_falhou');
}

/** Cancelar o próprio INC pelo portal (RF-O21): o motivo é escolhido no servidor. */
export async function cancelarMeuIncidenteDoPortal(_anterior: unknown, formulario: FormData) {
  return executar(EsquemaCancelarMeuIncidenteDoPortal, formulario, casoCancelarIncidente, 'portal.cancelamento_falhou', (e) => e.tarefaId);
}
