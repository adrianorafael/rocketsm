/**
 * Etapa `fatores` do tique (spec 0021, RF-D25): regrava o relógio do conjunto
 * de fatores de quem o gatilho em `auth.mfa_factors` não marcou, consolida as
 * marcas de troca de senha e manda o e-mail de texto fixo pela janela de 10
 * minutos. Tudo no banco, numa transação por função, sem chamada externa: a
 * etapa só repassa o lote e soma as contagens. Roda sempre, com ou sem os
 * gatilhos; o e-mail entra em `fila_envios` e sai na etapa `envios`.
 *
 * As duas funções são independentes (revisão R020B-09): a falha de uma vai ao
 * log e não impede a outra; depois das duas, a primeira falha sobe, e a etapa
 * fica com erro (o tique sai `parcial`). O que a outra fez já está gravado.
 *
 * Sem prazo do tique, ao contrário de `envios` e `webhooks_saida`: cada
 * função é um comando só sobre um lote limitado (`LOTE_DOS_FATORES`), com a
 * trava da pessoa sem espera e `for update skip locked`, e nada sai para fora
 * do banco. O pior caso é atrasar `envios` pelo tempo de dois comandos.
 */
import type { RepositorioFatores } from '@/lib/dados/contas';
import type { LogDeJob } from './tique';

export type DependenciasFatores = { fatores: RepositorioFatores };

/** Lote de pessoas por função em cada passada. */
export const LOTE_DOS_FATORES = 100;

function codigoDe(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'code' in erro && typeof erro.code === 'string') return erro.code.slice(0, 40);
  return erro instanceof Error ? erro.name.slice(0, 40) : 'desconhecido';
}

/**
 * Uma passada: primeiro os fatores, depois as senhas, cada uma por si.
 *
 * @param opcoes.log - Onde vai a falha de cada função (o tique passa o dele).
 * @param opcoes.execucaoId - A execução do tique, para o log.
 * @returns As contagens das duas funções e o total de avisos como itens.
 * @throws A primeira falha, depois de as duas terem rodado.
 */
export async function processarFatores(
  dep: DependenciasFatores, opcoes: { lote?: number; log?: LogDeJob; execucaoId?: number } = {},
) {
  const lote = opcoes.lote ?? LOTE_DOS_FATORES;
  const falhas: unknown[] = [];
  const tentar = async <T>(nome: string, fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch (erro) {
      falhas.push(erro);
      opcoes.log?.erro('job.etapa', {
        job: `tique.fatores.${nome}`, ...(opcoes.execucaoId === undefined ? {} : { execucao_id: opcoes.execucaoId }), codigo_erro: codigoDe(erro),
      });
      return null;
    }
  };
  const f = await tentar('fatores', () => dep.fatores.conferirFatoresConhecidos(lote));
  const s = await tentar('senhas', () => dep.fatores.avisarTrocasDeSenha(lote));
  if (falhas.length > 0) throw falhas[0];
  const fv = f!;
  const sv = s!;
  return {
    itens: fv.regravadas + fv.avisadas + sv.consolidadas + sv.avisadas,
    contagem: {
      fatores_regravados: fv.regravadas, fatores_avisados: fv.avisadas, fatores_adiados: fv.adiadas,
      senhas_consolidadas: sv.consolidadas, senhas_avisadas: sv.avisadas, senhas_adiadas: sv.adiadas,
    },
  };
}
