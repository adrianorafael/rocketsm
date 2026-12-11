/**
 * Envio de uma linha `teams` da fila ao canal do grupo (spec 0016, RF-Y07;
 * PEND-095, PEND-104; RN-594, RN-595).
 *
 * Ordem: destino `grupo:<id>` → canal lido do banco (só grupo ativo com o
 * canal ligado) → decifra com o AAD do grupo → cartão → vez no limite de 3
 * por segundo por URL → envio conferido (DNS de todos os endereços, IP
 * fixado, sem redirecionamento, 10 s, 64 KB). A URL só existe em claro na
 * memória desta função: nunca vai para log, erro gravado, fila nem limite
 * (a chave do limite é o SHA-256 dela).
 *
 * Sem vez dentro do prazo da execução, a linha volta sem gastar tentativa
 * (`sem_vez`); o envio (`enviar.ts`) a devolve à fila.
 */
import { createHash } from 'node:crypto';
import { lerRetryAfter } from '@/lib/dominio/filas/atraso';
import { aadDoCanalTeams, cartaoDoTeams, grupoDoDestino, LIMITE_DO_CANAL } from '@/lib/dominio/notificacoes/canal-teams';
import { desfechoDaFalha, desfechoDoStatus } from '@/lib/dominio/integracoes/webhooks-saida';
import type { EnvioReservado, RepositorioSaida } from '@/lib/dados/filas';
import type { Limitador } from '@/lib/dados/limite';
import type { ResultadoDoEnvio } from '@/lib/integracoes/http/saida';

/** O que voltou do canal, no vocabulário do envio da fila. */
export type ResultadoDoCanal =
  | { tipo: 'enviado' }
  | { tipo: 'falha'; transitoria: boolean; codigo: string; retryAfterSeg?: number }
  | { tipo: 'sem_vez' };

/** A porta que o envio da fila usa para as linhas `teams`. */
export type CanalTeams = {
  enviar(e: Pick<EnvioReservado, 'destino' | 'assunto' | 'corpo'>, prazo?: Date): Promise<ResultadoDoCanal>;
};

export type DependenciasCanalTeams = {
  saida: Pick<RepositorioSaida, 'canalTeamsParaEnvio'>;
  /** Decifra com a chave de integrações atual ou a anterior; lança quando nenhuma autentica. */
  decifrar: (cifrado: Buffer, nonce: Buffer, aad: string) => string;
  /** O envio conferido (lib/integracoes/http/saida.ts). */
  postar: (url: string, corpo: string, cabecalhos: Record<string, string>) => Promise<ResultadoDoEnvio>;
  limite: Pick<Limitador, 'bloqueado' | 'permitir'>;
  agora?: () => Date;
  /** Espera entre duas consultas ao limite; os testes passam uma que avança o relógio falso. */
  esperar?: (ms: number) => Promise<void>;
  /** Sem prazo da execução, o máximo de espera pela vez. Padrão 5 s. */
  esperaMaximaMs?: number;
};

/** Intervalo entre duas consultas ao limite (um terço da janela de 1 s). */
export const INTERVALO_DO_LIMITE_MS = 350;

const esperarPadrao = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** O SHA-256 da URL: a chave do limite, sem a URL. */
export function chaveDoCanal(url: string): string {
  return createHash('sha256').update(url).digest('hex');
}

/** Espera a vez no limite por URL; `false` quando o prazo acaba ou o limitador falha. */
async function esperarAVez(dep: DependenciasCanalTeams, chave: string, ate: number): Promise<boolean> {
  const agora = dep.agora ?? (() => new Date());
  const esperar = dep.esperar ?? esperarPadrao;
  try {
    for (;;) {
      // Só lê antes de contar: a tentativa que não cabe não suja a janela.
      if (!(await dep.limite.bloqueado(LIMITE_DO_CANAL, chave)) && (await dep.limite.permitir(LIMITE_DO_CANAL, chave))) return true;
      if (agora().getTime() + INTERVALO_DO_LIMITE_MS > ate) return false;
      await esperar(INTERVALO_DO_LIMITE_MS);
    }
  } catch {
    return false;
  }
}

/** Liga a porta do canal às dependências. */
export function criarCanalTeams(dep: DependenciasCanalTeams): CanalTeams {
  const agora = dep.agora ?? (() => new Date());
  return {
    async enviar(e, prazo) {
      const grupo = grupoDoDestino(e.destino);
      if (grupo === null) return { tipo: 'falha', transitoria: false, codigo: 'destino_invalido' };
      const canal = await dep.saida.canalTeamsParaEnvio(grupo);
      if (!canal) return { tipo: 'falha', transitoria: false, codigo: 'canal_removido' };
      let url: string;
      try {
        url = dep.decifrar(canal.cifrado, canal.nonce, aadDoCanalTeams(grupo));
      } catch {
        return { tipo: 'falha', transitoria: false, codigo: 'canal_nao_decifrou' };
      }
      const corpo = cartaoDoTeams({ assunto: e.assunto, corpo: e.corpo });
      const ate = prazo ? prazo.getTime() : agora().getTime() + (dep.esperaMaximaMs ?? 5_000);
      if (!(await esperarAVez(dep, chaveDoCanal(url), ate))) return { tipo: 'sem_vez' };
      const r = await dep.postar(url, corpo, { 'content-type': 'application/json' });
      if (r.tipo === 'falha') return { tipo: 'falha', transitoria: desfechoDaFalha(r.falha) === 'transitoria', codigo: r.falha };
      const desfecho = desfechoDoStatus(r.status);
      if (desfecho === 'entregue') return { tipo: 'enviado' };
      return {
        tipo: 'falha', transitoria: desfecho === 'transitoria', codigo: `http_${r.status}`,
        retryAfterSeg: lerRetryAfter(r.retryAfter, agora()),
      };
    },
  };
}
