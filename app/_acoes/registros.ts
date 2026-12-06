'use server';
/**
 * Server Actions de registros, sem tela (spec 0004, RF-N17). As telas que as
 * chamam esperam o design (P-050); a assinatura `(estadoAnterior,
 * formulario)` serve a `useActionState` quando vierem.
 *
 * Cada ação é um adaptador fino (ADR 0025): confere a sessão e o papel
 * (lib/sessao.ts), valida com Zod (R6, CTRL-010), chama o caso de uso com o
 * acesso a dados ligado ao cliente da pessoa (toda gravação passa pela RLS) e
 * devolve o estado. Nenhuma mensagem do banco chega ao retorno (CTRL-045).
 *
 * CSRF: Server Actions têm a conferência de Origin do Next (CTRL-023,
 * linha de base §4), mantida sem `allowedOrigins`.
 *
 * Depois de uma gravação aceita, `after()` despacha e envia os eventos dos
 * registros tocados (spec 0005 RF-S12, SD-102), pelas mesmas reservas do
 * tique. É melhor esforço: erro vai para o log, a resposta já saiu e o tique
 * recolhe o que sobrar.
 */
import { after } from 'next/server';
import type { z } from 'zod';
import { despacharAposCommit } from '@/lib/casos-de-uso/jobs/tique';
import { dependenciasDosJobs } from '@/lib/casos-de-uso/jobs/dependencias';
import { registrosAfetados } from '@/lib/casos-de-uso/jobs/registros-afetados';
import { atribuir as casoAtribuir } from '@/lib/casos-de-uso/registros/atribuicao';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { cancelar as casoCancelar, mudarEstado as casoMudarEstado } from '@/lib/casos-de-uso/registros/estado';
import {
  cancelarMeuIncidente as casoCancelarMeu,
  registrarIncidente as casoRegistrar,
  resolverIncidente as casoResolver,
  responderSolucao as casoResponder,
} from '@/lib/casos-de-uso/registros/incidente';
import { adicionarNota as casoNota } from '@/lib/casos-de-uso/registros/notas';
import { criarTarefaFilha as casoTarefaFilha } from '@/lib/casos-de-uso/registros/tarefa-filha';
import { vincular as casoVincular } from '@/lib/casos-de-uso/registros/vinculos';
import type { Gravacao } from '@/lib/dados/registros';
import type { Papel } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import {
  EsquemaAdicionarNota,
  EsquemaAtribuir,
  EsquemaCancelar,
  EsquemaCriarTarefaFilha,
  EsquemaMudarEstado,
  EsquemaRegistrarIncidente,
  EsquemaResolverIncidente,
  EsquemaResponderSolucao,
  EsquemaVincular,
} from '@/lib/dominio/registros/entradas';
import {
  ESTADO_DE_FALHA,
  estadoDaValidacao,
  estadoDoResultado,
  type EstadoDaAcaoDeRegistro,
} from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { exigirPapel, exigirSessao, type Sessao } from '@/lib/sessao';

type Estado = EstadoDaAcaoDeRegistro<Gravacao>;

/** Quem atende registros (RN-506): as ações do atendente exigem um destes papéis. */
const ATENDENTES: readonly Papel[] = ['agente', 'coordenador', 'gestor_de_mudancas'];

/** Os campos do formulário como objeto de textos; arquivo vira undefined (o Zod recusa). */
function camposDe(formulario: FormData): Record<string, string | undefined> {
  const campos: Record<string, string | undefined> = {};
  for (const [nome, valor] of formulario.entries()) campos[nome] = typeof valor === 'string' ? valor : undefined;
  return campos;
}

/** Agenda o despacho pós-commit dos registros tocados (RF-S12). Nunca lança. */
function despacharDepois(ids: number[], idCorrelacao: string): void {
  if (ids.length === 0) return;
  after(async () => {
    try {
      const dep = dependenciasDosJobs();
      for (const id of ids) await despacharAposCommit(dep, id);
    } catch (erro) {
      log.erro('job.pos_commit', { id_correlacao: idCorrelacao, codigo_erro: 'pos_commit_indisponivel', pilha: pilhaSemMensagem(erro) });
    }
  });
}

function contextoDe(sessao: Sessao): ContextoRegistros {
  return { dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() };
}

/**
 * Valida, chama o caso de uso e converte. FalhaDeDependencia vira a mensagem
 * genérica, com o evento no log; defeito segue para o erro genérico do Next.
 */
async function executar<S extends z.ZodType>(
  sessao: Sessao,
  esquema: S,
  formulario: FormData,
  caso: (contexto: ContextoRegistros, entrada: z.infer<S>) => Promise<Resultado<Gravacao>>,
  evento: string,
): Promise<Estado> {
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  try {
    const resultado = await caso(contextoDe(sessao), r.data);
    if (resultado.ok) despacharDepois(registrosAfetados(r.data, resultado.valor), sessao.idCorrelacao);
    return estadoDoResultado(resultado);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}

/** Registrar incidente pelo agente (RF-080). */
export async function registrarIncidente(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaRegistrarIncidente, formulario, casoRegistrar, 'registros.registrar_falhou');
}

/** Mudar estado, com motivo de espera e a nota que a transição exige (RF-081, RF-084, RF-162). */
export async function mudarEstado(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaMudarEstado, formulario, casoMudarEstado, 'registros.estado_falhou');
}

/** Atribuir grupo e responsável (RF-083, RN-006 a RN-009). */
export async function atribuir(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaAtribuir, formulario, casoAtribuir, 'registros.atribuicao_falhou');
}

/** Criar tarefa filha (RF-163). */
export async function criarTarefaFilha(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaCriarTarefaFilha, formulario, casoTarefaFilha, 'registros.tarefa_falhou');
}

/** Nota pública ou privada (RF-180, RF-181). O solicitante também escreve nota pública. */
export async function adicionarNota(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirSessao(), EsquemaAdicionarNota, formulario, casoNota, 'registros.nota_falhou');
}

/** Vincular registros (RN-020, RN-027). */
export async function vincular(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaVincular, formulario, casoVincular, 'registros.vinculo_falhou');
}

/** Resolver incidente (RF-085, RN-162). */
export async function resolverIncidente(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaResolverIncidente, formulario, casoResolver, 'registros.resolucao_falhou');
}

/** Cancelar pelo atendente, com motivo (RF-093). */
export async function cancelar(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirPapel(ATENDENTES), EsquemaCancelar, formulario, casoCancelar, 'registros.cancelamento_falhou');
}

/** O solicitante confirma a solução ou diz que não resolveu (RN-165, RN-166). */
export async function responderSolucao(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirSessao(), EsquemaResponderSolucao, formulario, casoResponder, 'registros.resposta_falhou');
}

/** O solicitante cancela o próprio incidente antes de resolvido (RN-161). */
export async function cancelarMeuIncidente(_anterior: Estado | null, formulario: FormData): Promise<Estado> {
  return executar(await exigirSessao(), EsquemaCancelar, formulario, casoCancelarMeu, 'registros.cancelamento_falhou');
}
