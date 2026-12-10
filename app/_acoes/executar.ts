/**
 * O adaptador comum das Server Actions de problemas e mudanças (spec 0009,
 * RF-P27), o mesmo fluxo de app/_acoes/registros.ts: valida com Zod, chama o
 * caso de uso com o acesso a dados da pessoa, despacha os eventos dos
 * registros tocados depois do commit (spec 0005 RF-S12) e devolve o estado.
 * Fica fora dos arquivos 'use server' porque eles só exportam funções
 * assíncronas que viram ação.
 */
import 'server-only';
import { after } from 'next/server';
import type { z } from 'zod';
import { dependenciasDosJobs } from '@/lib/casos-de-uso/jobs/dependencias';
import { registrosAfetados } from '@/lib/casos-de-uso/jobs/registros-afetados';
import { despacharAposCommit } from '@/lib/casos-de-uso/jobs/tique';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import type { Gravacao } from '@/lib/dados/registros';
import { FalhaDeDependencia, type Resultado } from '@/lib/dominio/erros';
import { ESTADO_DE_FALHA, estadoDaValidacao, estadoDoResultado, type EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import type { Sessao } from '@/lib/sessao';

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

/**
 * Valida, chama o caso de uso e converte. FalhaDeDependencia vira a mensagem
 * genérica, com o evento no log; defeito segue para o erro genérico do Next.
 *
 * @param despachar - Falso para o que não é registro (modelo, congelamento): nada a despachar.
 */
export async function executarAcao<S extends z.ZodType, T extends Gravacao>(
  sessao: Sessao,
  esquema: S,
  formulario: FormData,
  caso: (contexto: ContextoRegistros, entrada: z.infer<S>) => Promise<Resultado<T>>,
  evento: string,
  despachar = true,
): Promise<EstadoDaAcaoDeRegistro<T>> {
  const r = esquema.safeParse(camposDe(formulario));
  if (!r.success) return estadoDaValidacao(r.error);
  try {
    const resultado = await caso({ dados: sessao.dados, idCorrelacao: sessao.idCorrelacao, agora: () => new Date() }, r.data);
    if (resultado.ok && despachar) {
      // A resolução do PRB também resolve os INC (RF-P07): os eventos deles saem junto.
      const resolvidos = (resultado.valor as { resolvidos?: unknown }).resolvidos;
      const extras = Array.isArray(resolvidos) ? resolvidos.filter((id): id is number => typeof id === 'number') : [];
      despacharDepois([...new Set([...registrosAfetados(r.data, resultado.valor), ...extras])], sessao.idCorrelacao);
    }
    return estadoDoResultado(resultado);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro(evento, { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return ESTADO_DE_FALHA;
  }
}
