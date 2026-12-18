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
  limite: Pick<Limitador, 'permitir' | 'reservar' | 'devolver' | 'assentadas'>;
  log: LogDaIntegracao;
  /** A espera antes da segunda reserva; o padrão é o relógio de verdade (os testes trocam). */
  esperar?: (ms: number) => Promise<void>;
};

/** Espera antes da segunda tentativa de reserva barrada (spec 0022, RF-J13). */
export const ESPERA_DA_NOVA_RESERVA_MS = 250;
/**
 * Idade a partir da qual uma vaga gravada conta como falha assentada: nenhuma
 * requisição em voo passa disso (a conexão de integração desiste em 5 s, e a
 * transação que autentica é a primeira; RF-J13).
 */
export const IDADE_DA_VAGA_ASSENTADA_SEGUNDOS = 30;
/** `Retry-After` do 429 transitório: vagas em voo ou trava do limite ocupada (RF-J13, RF-J14). */
export const RETRY_AFTER_TRANSITORIO_SEGUNDOS = 2;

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

/** 429 do bloqueio por falhas do IP, com o `Retry-After` que a reserva barrada decidiu (RF-J13). */
export function ipSemVaga(retryAfterSegundos: number, idCorrelacao: string): RespostaDaIntegracao {
  return problema('limite_excedido', idCorrelacao, { cabecalhos: { 'retry-after': String(retryAfterSegundos) } });
}

/**
 * A trava consultiva da chave do limite ficou ocupada além do `lock_timeout`
 * de `privado.reservar_tentativa_de_limite` (55P03). `lib/dados/limite.ts`
 * embrulha o erro numa `FalhaDeDependencia`: o SQLSTATE vem na `cause`.
 */
function ehTravaDoLimiteOcupada(erro: unknown): boolean {
  const codigo = (e: unknown) => (typeof e === 'object' && e !== null ? (e as { code?: unknown }).code : undefined);
  const causa = typeof erro === 'object' && erro !== null ? (erro as { cause?: unknown }).cause : undefined;
  return codigo(erro) === '55P03' || codigo(causa) === '55P03';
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
 *   (em série entre conexões; a barrada não grava). O IPv6 conta pelo /64.
 *   Barrada, tenta de novo uma vez depois de `ESPERA_DA_NOVA_RESERVA_MS`
 *   (RF-J13): as vagas das válidas em voo voltam quando a fila da conexão
 *   de integração anda. Barrada de novo, devolve o `Retry-After`: 300 (a
 *   janela) quando as vagas com mais de `IDADE_DA_VAGA_ASSENTADA_SEGUNDOS`
 *   enchem o teto, que é o bloqueio por falhas; 2 quando não enchem, que são
 *   vagas recentes, de requisições em voo (aviso `vagas_em_voo`); 300 se a
 *   contagem falha. A trava da chave ocupada (55P03) falha fechada, com 2
 *   (RF-J14, aviso `limite_ocupado`): a contenção numa chave de IP é o sinal
 *   da rajada.
 * - `liberar`, assim que o banco autentica a credencial, começa a devolver a
 *   vaga sem esperar a ida ao banco do limite (RF-J12): a transação de
 *   integração segue, e a conexão `max: 1` não fica presa a ela. `aguardar`,
 *   antes da resposta, espera a devolução terminar. A integração válida
 *   nunca se bloqueia sozinha. `liberar` vale também em qualquer saída que
 *   não seja o 401 da credencial (banco fora, por exemplo).
 * - `registrarFalha` não faz nada enquanto a vaga está reservada (a vaga é
 *   a falha contada); depois de liberada (a origem foi desativada entre as
 *   transações do webhook), conta uma falha por `permitir`.
 *
 * Sem IP conhecido, nada disso se aplica e o fato vai ao log
 * (`ip_desconhecido`): o balde comum deixava qualquer um bloquear todos. O
 * contador fora do ar (outro erro que não o 55P03) não derruba a integração
 * (falha aberta, com aviso `limite_indisponivel`, CT-I35): a credencial no
 * banco continua sendo a trava.
 *
 * @param ip - O IP cru de `ipDoCliente`, ou null.
 */
export function criarBloqueioPorFalhas(dep: DependenciasDaIntegracao, evento: string, base: CamposDoEvento, ip: string | null) {
  const regra = LIMITES.integracaoFalhaIp;
  const chave = ip === null ? null : chaveDoIp(ip);
  const esperar = dep.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let reserva: string | null = null;
  let devolucao: Promise<void> = Promise.resolve();
  const indisponivel = () => dep.log.aviso(evento, { ...base, codigo_erro: 'limite_indisponivel' });
  /** Uma tentativa: `true` cabe, `false` barrada, `'ocupada'` 55P03, `'fora'` contador fora do ar. */
  async function tentar(k: string): Promise<boolean | 'ocupada' | 'fora'> {
    try {
      const r = await dep.limite.reservar(regra, k);
      reserva = r.reserva;
      return r.cabe;
    } catch (erro) {
      return ehTravaDoLimiteOcupada(erro) ? 'ocupada' : 'fora';
    }
  }
  /** Reserva barrada duas vezes: o caso sai do banco, nunca da memória do processo. */
  async function retryAfterDaRecusa(k: string): Promise<number> {
    try {
      const assentadas = await dep.limite.assentadas(regra, k, IDADE_DA_VAGA_ASSENTADA_SEGUNDOS);
      if (assentadas >= regra.maximo) return regra.janelaSegundos;
      dep.log.aviso(evento, { ...base, codigo_erro: 'vagas_em_voo' });
      return RETRY_AFTER_TRANSITORIO_SEGUNDOS;
    } catch {
      return regra.janelaSegundos;
    }
  }
  return {
    /**
     * Reserva a vaga antes da credencial.
     *
     * @returns `null` quando coube (ou o limite não se aplica); sem vaga, o
     *   `Retry-After` do 429, em segundos.
     */
    async reservar(): Promise<number | null> {
      if (chave === null) {
        dep.log.aviso(evento, { ...base, codigo_erro: 'ip_desconhecido' });
        return null;
      }
      let r = await tentar(chave);
      if (r === false) {
        await esperar(ESPERA_DA_NOVA_RESERVA_MS);
        r = await tentar(chave);
      }
      if (r === true) return null;
      if (r === 'fora') {
        indisponivel();
        return null;
      }
      if (r === 'ocupada') {
        dep.log.aviso(evento, { ...base, codigo_erro: 'limite_ocupado' });
        return RETRY_AFTER_TRANSITORIO_SEGUNDOS;
      }
      return retryAfterDaRecusa(chave);
    },
    /**
     * A credencial valeu (ou a saída não é o 401 dela): começa a devolver a
     * vaga, sem esperar. `aguardar` espera o fim.
     */
    liberar(): void {
      if (chave === null || reserva === null) return;
      const id = reserva;
      reserva = null;
      devolucao = dep.limite.devolver(regra, chave, id).catch(() => {
        dep.log.aviso(evento, { ...base, codigo_erro: 'reserva_nao_devolvida' });
      });
    },
    /** Espera a devolução começada por `liberar` (antes da resposta). Nunca lança. */
    async aguardar(): Promise<void> {
      await devolucao;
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
