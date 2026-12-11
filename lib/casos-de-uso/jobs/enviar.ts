/**
 * Envio da fila de saída (spec 0005 RF-S07 a RF-S09, SD-109, SD-120).
 *
 * 1. Reserva as linhas elegíveis num comando já confirmado (o banco nunca
 *    devolve `bloqueada_nota_privada`, `suprimida`, `descartado`,
 *    `dead_letter` nem `enviado`, REV-031).
 * 2. Para cada linha, chama o provedor com a chave de idempotência estável
 *    (SHA-256 de `id_evento:canal:destino`, igual em toda tentativa).
 * 3. Conclui: `enviado`; falha transitória vira `falhou` com a próxima
 *    tentativa da escada, ou `dead_letter` quando ela acaba; falha definitiva
 *    vira `dead_letter`.
 *
 * Sem provedor (variáveis ausentes) ou canal sem adaptador, nada vai à rede:
 * a linha volta a `pendente` sem gastar tentativa (`sem_provedor`). O mesmo
 * acontece com as linhas reservadas que o prazo da execução não alcançou.
 *
 * Spec 0016 (RF-Y07): a linha `teams` vai pelo canal do grupo
 * (`canal-teams.ts`), com a mesma escada; a que não teve vez no limite por
 * URL dentro do prazo volta sem gastar tentativa e conta em `devolvidos`.
 *
 * Spec 0017 (RF-Z12): o e-mail que vai para `dead_letter` por falha do
 * endereço (`falhaDoEndereco`, correção R0017-09) marca o canal do
 * destinatário como "com problema" (`problemas`); falha na marca só conta em
 * `marcas_falhas`, nunca derruba o envio. A falha do provedor ou da
 * configuração (401, 403, cota, rede, 5xx esgotado) não marca a pessoa e
 * conta em `falhas_do_provedor`. A marca sai quando um e-mail chega.
 */
import { createHash } from 'node:crypto';
import { proximaTentativa } from '@/lib/dominio/filas/atraso';
import { falhaDoEndereco } from '@/lib/dominio/notificacoes/canal-com-problema';
import type { EnvioReservado, RepositorioFilas, RepositorioResumos } from '@/lib/dados/filas';
import type { ProvedorEmail, ResultadoEnvioEmail } from '@/lib/integracoes/email/tipos';
import type { CanalTeams } from './canal-teams';

export type ContagemDeEnvio = {
  reservados: number; enviados: number; repetir: number; dead_letter: number; sem_provedor: number; devolvidos: number; perdidos: number;
  /** Spec 0017: canais marcados "com problema" e marcas que falharam (omitidos quando zero). */
  marcados?: number; marcas_falhas?: number;
  /** R0017-09: e-mails em `dead_letter` por falha do provedor ou da configuração, sem marca (omitido quando zero). */
  falhas_do_provedor?: number;
};

export type DependenciasEnvio = {
  filas: RepositorioFilas;
  /** `null` quando o provedor não está configurado. */
  email: ProvedorEmail | null;
  agora?: () => Date;
  aleatorio?: () => number;
  /** Tempo máximo de uma chamada ao provedor. Padrão 10 s. */
  tempoLimiteMs?: number;
  /** Spec 0016: o canal do Teams por grupo; ausente, a linha `teams` fica `sem_provedor`. */
  teams?: CanalTeams | null;
  /** Spec 0017 (RF-Z12): marca do canal com problema; ausente nos testes antigos. */
  problemas?: Pick<RepositorioResumos, 'marcarCanalComProblema'>;
};

/** Volta da linha sem provedor: daqui a 1 h, para não girar a cada tique. */
const ESPERA_SEM_PROVEDOR_MS = 3_600_000;

/** Chave de idempotência da linha: estável entre tentativas e sem dado pessoal legível. */
export function chaveDeIdempotencia(e: Pick<EnvioReservado, 'id_evento' | 'canal' | 'destino'>): string {
  return `feedsm-${createHash('sha256').update(`${e.id_evento}:${e.canal}:${e.destino}`).digest('hex')}`;
}

type ResultadoDaChamada = ResultadoEnvioEmail | { tipo: 'sem_vez' };

async function chamarTeams(teams: CanalTeams, e: EnvioReservado, prazo?: Date): Promise<ResultadoDaChamada> {
  try {
    const r = await teams.enviar(e, prazo);
    return r.tipo === 'enviado' ? { tipo: 'enviado', idExterno: '' } : r;
  } catch {
    return { tipo: 'falha', transitoria: true, codigo: 'teams:excecao' };
  }
}

async function chamar(email: ProvedorEmail, e: EnvioReservado, tempoLimiteMs: number): Promise<ResultadoEnvioEmail> {
  try {
    return await email.enviar({ para: e.destino, assunto: e.assunto, texto: e.corpo }, chaveDeIdempotencia(e), AbortSignal.timeout(tempoLimiteMs));
  } catch {
    return { tipo: 'falha', transitoria: true, codigo: `${email.nome}:excecao` };
  }
}

async function marcar(problemas: NonNullable<DependenciasEnvio['problemas']>, id: number, codigo: string, c: ContagemDeEnvio) {
  try {
    if (await problemas.marcarCanalComProblema(id, codigo)) c.marcados = (c.marcados ?? 0) + 1;
  } catch {
    c.marcas_falhas = (c.marcas_falhas ?? 0) + 1;
  }
}

/**
 * Envia um lote da fila.
 *
 * @param opcoes.prazo - Momento a partir do qual as linhas restantes são devolvidas sem envio.
 * @param opcoes.tarefaId - Só as linhas deste registro (caminho do `after()`).
 */
export async function enviarPendentes(
  dep: DependenciasEnvio,
  opcoes: { lote?: number; reservaSeg?: number; tarefaId?: number; prazo?: Date } = {},
): Promise<ContagemDeEnvio> {
  const agora = dep.agora ?? (() => new Date());
  const c: ContagemDeEnvio = { reservados: 0, enviados: 0, repetir: 0, dead_letter: 0, sem_provedor: 0, devolvidos: 0, perdidos: 0 };
  const reservados = await dep.filas.reservarEnvios(opcoes.lote ?? 50, opcoes.reservaSeg ?? 120, opcoes.tarefaId);
  c.reservados = reservados.length;
  for (const e of reservados) {
    let concluiu: boolean;
    if (opcoes.prazo && agora() >= opcoes.prazo) {
      concluiu = await dep.filas.concluirEnvio(e.id, 'sem_provedor', { erro: 'prazo_da_execucao', proxima: agora() });
      c.devolvidos++;
    } else if (!(e.canal === 'email' && dep.email) && !(e.canal === 'teams' && dep.teams)) {
      concluiu = await dep.filas.concluirEnvio(e.id, 'sem_provedor', {
        erro: 'sem_provedor', proxima: new Date(agora().getTime() + ESPERA_SEM_PROVEDOR_MS),
      });
      c.sem_provedor++;
    } else {
      const r: ResultadoDaChamada = e.canal === 'teams'
        ? await chamarTeams(dep.teams!, e, opcoes.prazo)
        : await chamar(dep.email!, e, dep.tempoLimiteMs ?? 10_000);
      if (r.tipo === 'sem_vez') {
        concluiu = await dep.filas.concluirEnvio(e.id, 'sem_provedor', { erro: 'limite_do_canal', proxima: agora() });
        c.devolvidos++;
      } else if (r.tipo === 'enviado') {
        concluiu = await dep.filas.concluirEnvio(e.id, 'enviado', r.idExterno ? { idExterno: r.idExterno } : {});
        c.enviados++;
      } else {
        const decisao = r.transitoria
          ? proximaTentativa(e.tentativas, agora(), { retryAfterSeg: r.retryAfterSeg, aleatorio: dep.aleatorio })
          : ({ tipo: 'dead_letter' } as const);
        if (decisao.tipo === 'repetir') {
          concluiu = await dep.filas.concluirEnvio(e.id, 'falhou', { erro: r.codigo, proxima: decisao.em });
          c.repetir++;
        } else {
          concluiu = await dep.filas.concluirEnvio(e.id, 'dead_letter', { erro: r.codigo });
          c.dead_letter++;
          if (concluiu && e.canal === 'email') {
            if (!falhaDoEndereco(r.codigo)) c.falhas_do_provedor = (c.falhas_do_provedor ?? 0) + 1;
            else if (dep.problemas) await marcar(dep.problemas, e.id, r.codigo, c);
          }
        }
      }
    }
    // Linha que saiu de 'enviando' por outra mão (painel, outra instância):
    // o resultado não sobrescreve (RF-S08), só conta.
    if (!concluiu) c.perdidos++;
  }
  return c;
}
