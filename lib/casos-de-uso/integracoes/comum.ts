/**
 * Peças comuns da API pública e do webhook de entrada (spec 0006): a forma
 * da resposta, as dependências injetadas e o bloqueio por falhas do IP
 * (RF-I11). Os casos de uso não leem ambiente nem abrem conexão: recebem o
 * repositório, o limitador e o log de quem chama (a rota, ou o teste).
 */
import type { RepositorioIntegracao } from '@/lib/dados/integracao';
import type { Limitador } from '@/lib/dados/limite';
import { LIMITES, type RegraDeLimite } from '@/lib/dominio/autenticacao';
import { montarProblema, type CodigoDaApi, type ErrosPorCampo } from '@/lib/dominio/integracoes/erros-da-api';
import type { CamposDoEvento } from '@/lib/observabilidade/log';

/** O que a rota transforma em `Response`. Corpo `null` é resposta sem corpo. */
export type RespostaDaIntegracao = {
  status: number;
  corpo: unknown;
  cabecalhos: Record<string, string>;
  /** `application/problem+json` (RF-I10). */
  problema?: true;
};

/** O corpo como a rota o leu: o texto, ou o motivo de não ter lido. */
export type CorpoLido =
  | { tipo: 'texto'; texto: string; bytes: number }
  | { tipo: 'grande' }
  | { tipo: 'tipo_de_conteudo' };

type LogDaIntegracao = {
  aviso: (evento: string, campos?: CamposDoEvento) => void;
  erro: (evento: string, campos?: CamposDoEvento) => void;
};

export type DependenciasDaIntegracao = {
  repo: RepositorioIntegracao;
  limite: Pick<Limitador, 'permitir' | 'bloqueado'>;
  log: LogDaIntegracao;
};

/** Monta a resposta de erro no formato de 07, seção 2.6. */
export function problema(codigo: CodigoDaApi, idCorrelacao: string, opcoes: { erros?: ErrosPorCampo; cabecalhos?: Record<string, string> } = {}):
  RespostaDaIntegracao {
  const p = montarProblema(codigo, idCorrelacao, opcoes.erros);
  return { status: p.status, corpo: p, cabecalhos: opcoes.cabecalhos ?? {}, problema: true };
}

/** 429 com `Retry-After` da janela da regra. */
export function limiteExcedido(regra: RegraDeLimite, idCorrelacao: string): RespostaDaIntegracao {
  return problema('limite_excedido', idCorrelacao, { cabecalhos: { 'retry-after': String(regra.janelaSegundos) } });
}

/** Erro de banco com SQLSTATE de permissão (a RLS ou a função recusou). */
export function ehRecusaDoBanco(erro: unknown): boolean {
  return typeof erro === 'object' && erro !== null && (erro as { code?: unknown }).code === '42501';
}

/**
 * Falha do banco que não é SQLSTATE (conexão recusada, tempo esgotado):
 * 503 em vez de 500.
 */
export function ehIndisponibilidade(erro: unknown): boolean {
  const code = typeof erro === 'object' && erro !== null ? (erro as { code?: unknown }).code : undefined;
  return typeof code === 'string' && !/^[0-9A-Z]{5}$/.test(code);
}

/**
 * Bloqueio por falhas de credencial do IP (RF-I11). O contador fora do ar
 * não derruba a integração (falha aberta, com aviso): a credencial no banco
 * continua sendo a trava.
 */
export function criarBloqueioPorFalhas(dep: DependenciasDaIntegracao, evento: string, base: CamposDoEvento) {
  const regra = LIMITES.integracaoFalhaIp;
  return {
    async bloqueado(ip: string): Promise<boolean> {
      try {
        return await dep.limite.bloqueado(regra, ip);
      } catch {
        dep.log.aviso(evento, { ...base, codigo_erro: 'limite_indisponivel' });
        return false;
      }
    },
    async registrarFalha(ip: string): Promise<void> {
      try {
        await dep.limite.permitir(regra, ip);
      } catch {
        dep.log.aviso(evento, { ...base, codigo_erro: 'limite_indisponivel' });
      }
    },
  };
}

/**
 * Conta uma requisição no limite da origem. `true` quando cabe; contador
 * fora do ar deixa passar, com aviso.
 */
export async function cabeNoLimite(dep: DependenciasDaIntegracao, regra: RegraDeLimite, valor: string,
  evento: string, base: CamposDoEvento): Promise<boolean> {
  try {
    return await dep.limite.permitir(regra, valor);
  } catch {
    dep.log.aviso(evento, { ...base, codigo_erro: 'limite_indisponivel' });
    return true;
  }
}
