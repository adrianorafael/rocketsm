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
import { chaveDoIp } from '@/lib/seguranca/ip';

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
  limite: Pick<Limitador, 'permitir' | 'reservar' | 'devolver'>;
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
 * Bloqueio por falhas de credencial do IP (RF-I11), atômico desde a spec
 * 0022 (RF-J06 a RF-J09, PEND-222). Antes, a rota lia a contagem e só
 * contava a falha depois da credencial: uma rajada paralela passava inteira.
 *
 * Agora, como o login (spec 0019, RF-G12):
 * - `reservar`, ANTES de conferir a credencial, grava uma vaga em
 *   `integracao_falha_ip:<chaveDoIp(ip)>` por `privado.reservar_tentativa_de_limite`
 *   (em série entre conexões; a barrada não grava). Sem vaga: o IP está
 *   bloqueado. O IPv6 conta pelo /64.
 * - `liberar`, assim que o banco autentica a credencial, devolve a vaga: a
 *   integração válida nunca se bloqueia sozinha. Também em qualquer saída
 *   que não seja o 401 da credencial (banco fora, por exemplo).
 * - `registrarFalha` não faz nada enquanto a vaga está reservada (a vaga é
 *   a falha contada); depois de liberada (a origem foi desativada entre as
 *   transações do webhook), conta uma falha por `permitir`.
 *
 * Sem IP conhecido, nada disso se aplica e o fato vai ao log
 * (`ip_desconhecido`): o balde comum deixava qualquer um bloquear todos. O
 * contador fora do ar não derruba a integração (falha aberta, com aviso): a
 * credencial no banco continua sendo a trava. A vaga ocupa o limite até o
 * banco autenticar: um IP com mais de 20 requisições válidas esperando
 * autenticação ao mesmo tempo recebe 429 transitório (spec 0022, divergência 2).
 *
 * @param ip - O IP cru de `ipDoCliente`, ou null.
 */
export function criarBloqueioPorFalhas(dep: DependenciasDaIntegracao, evento: string, base: CamposDoEvento, ip: string | null) {
  const regra = LIMITES.integracaoFalhaIp;
  const chave = ip === null ? null : chaveDoIp(ip);
  let reserva: string | null = null;
  const indisponivel = () => dep.log.aviso(evento, { ...base, codigo_erro: 'limite_indisponivel' });
  return {
    /** Reserva a vaga antes da credencial. `false`: o IP está bloqueado. */
    async reservar(): Promise<boolean> {
      if (chave === null) {
        dep.log.aviso(evento, { ...base, codigo_erro: 'ip_desconhecido' });
        return true;
      }
      try {
        const r = await dep.limite.reservar(regra, chave);
        reserva = r.reserva;
        return r.cabe;
      } catch {
        indisponivel();
        return true;
      }
    },
    /** A credencial valeu (ou a saída não é o 401 dela): devolve a vaga. */
    async liberar(): Promise<void> {
      if (chave === null || reserva === null) return;
      const id = reserva;
      reserva = null;
      try {
        await dep.limite.devolver(regra, chave, id);
      } catch {
        dep.log.aviso(evento, { ...base, codigo_erro: 'reserva_nao_devolvida' });
      }
    },
    /** A credencial foi recusada: a vaga reservada fica; sem ela, conta uma falha. */
    async registrarFalha(): Promise<void> {
      if (chave === null || reserva !== null) return;
      try {
        await dep.limite.permitir(regra, chave);
      } catch {
        indisponivel();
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
