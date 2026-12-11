/**
 * Entrega dos webhooks de saída (spec 0014, RF-X07, RF-X08; RN-595 a
 * RN-597, CTRL-017, CTRL-019), etapa `webhooks_saida` do tique.
 *
 * 1. Reserva as entregas num comando já confirmado
 *    (`privado.reservar_entregas_webhook`, só de assinatura ativa).
 * 2. Decifra o segredo (AAD `webhooks_saida:segredo_cifrado:<identificador>`,
 *    o mesmo para o anterior, que foi movido sem recifrar) e assina a base
 *    `v1:<timestamp>:<corpo>`; durante a troca, com as duas chaves.
 * 3. Envia pelo envio conferido (lib/integracoes/http/saida.ts), que
 *    recusa destino não público depois de resolver o nome.
 * 4. Conclui: 2xx `entregue`; 408, 429, 5xx, tempo, rede e DNS repetem pela
 *    escada de 1 min a 24 h (`ESCADA_DO_WEBHOOK_SEGUNDOS`) até virar
 *    `dead_letter`; o resto é `dead_letter` na hora. O banco desativa a
 *    assinatura pelas regras do RN-597 e avisa os administradores.
 *
 * O segredo em claro só existe na memória desta função: nunca vai para log,
 * erro gravado nem resposta. A linha que o prazo da execução não alcança
 * volta sem gastar tentativa (`devolvida`).
 */
import { lerRetryAfter, proximaTentativa } from '@/lib/dominio/filas/atraso';
import {
  baseDaAssinatura, cabecalhoDaAssinatura, cabecalhosDaEntrega, corpoDaEntrega, desfechoDaFalha, desfechoDoStatus,
  ESCADA_DO_WEBHOOK_SEGUNDOS, type DesfechoDaEntrega,
} from '@/lib/dominio/integracoes/webhooks-saida';
import type { EntregaWebhookReservada, RepositorioSaida } from '@/lib/dados/filas';
import type { ResultadoDoEnvio } from '@/lib/integracoes/http/saida';

export type ContagemDeWebhooks = {
  reservadas: number; entregues: number; repetir: number; dead_letter: number; devolvidas: number; desativadas: number; perdidas: number;
};

export type DependenciasWebhooksSaida = {
  saida: Pick<RepositorioSaida, 'reservarEntregasWebhook' | 'concluirEntregaWebhook'>;
  /** Decifra com a chave atual ou a anterior (lib/cifragem.ts); lança quando nenhuma autentica. */
  decifrar: (cifrado: Buffer, nonce: Buffer, aad: string) => string;
  /** `hex(HMAC-SHA256(segredo, base))` (lib/seguranca/assinatura-webhook.ts). */
  assinar: (segredo: string, base: string) => string;
  /** O envio conferido. */
  postar: (url: string, corpo: string, cabecalhos: Record<string, string>) => Promise<ResultadoDoEnvio>;
  /** Host da instalação (`servicos.acme.com.br`), do `NEXT_PUBLIC_SITE_URL`. */
  instalacao: string;
  agora?: () => Date;
  aleatorio?: () => number;
};

/** O AAD do segredo do webhook: o identificador, nunca o id (divergência 4). */
export function aadDoSegredoDoWebhook(identificador: string): string {
  return `webhooks_saida:segredo_cifrado:${identificador}`;
}

type Tentativa = { desfecho: DesfechoDaEntrega; status?: number; erro: string; retryAfterSeg?: number };

async function tentar(dep: DependenciasWebhooksSaida, e: EntregaWebhookReservada, agora: Date): Promise<Tentativa> {
  const aad = aadDoSegredoDoWebhook(e.identificador);
  let vigente: string;
  let anterior: string | undefined;
  try {
    vigente = dep.decifrar(e.segredo.cifrado, e.segredo.nonce, aad);
    anterior = e.anterior ? dep.decifrar(e.anterior.cifrado, e.anterior.nonce, aad) : undefined;
  } catch {
    return { desfecho: 'definitiva', erro: 'segredo_nao_decifrou' };
  }
  const timestamp = Math.floor(agora.getTime() / 1000);
  const corpo = corpoDaEntrega({ idEvento: e.idEvento, evento: e.evento, ocorridoEm: e.ocorridoEm, instalacao: dep.instalacao, dados: e.carga });
  const base = baseDaAssinatura(timestamp, corpo);
  const assinatura = cabecalhoDaAssinatura(dep.assinar(vigente, base), anterior === undefined ? undefined : dep.assinar(anterior, base));
  const r = await dep.postar(e.url, corpo, cabecalhosDaEntrega(e, e.tentativas, timestamp, assinatura));
  if (r.tipo === 'falha') return { desfecho: desfechoDaFalha(r.falha), erro: r.falha };
  return { desfecho: desfechoDoStatus(r.status), status: r.status, erro: `http_${r.status}`, retryAfterSeg: lerRetryAfter(r.retryAfter, agora) };
}

/**
 * Entrega um lote.
 *
 * @param opcoes.prazo - Momento a partir do qual as reservadas voltam sem envio.
 */
export async function entregarWebhooks(
  dep: DependenciasWebhooksSaida, opcoes: { lote?: number; reservaSeg?: number; prazo?: Date } = {},
): Promise<ContagemDeWebhooks> {
  const agora = dep.agora ?? (() => new Date());
  const c: ContagemDeWebhooks = { reservadas: 0, entregues: 0, repetir: 0, dead_letter: 0, devolvidas: 0, desativadas: 0, perdidas: 0 };
  const reservadas = await dep.saida.reservarEntregasWebhook(opcoes.lote ?? 25, opcoes.reservaSeg ?? 120);
  c.reservadas = reservadas.length;
  for (const e of reservadas) {
    let r: { concluiu: boolean; desativou: boolean };
    if (opcoes.prazo && agora() >= opcoes.prazo) {
      r = await dep.saida.concluirEntregaWebhook(e.id, 'devolvida');
      c.devolvidas++;
    } else {
      const t = await tentar(dep, e, agora());
      if (t.desfecho === 'entregue') {
        r = await dep.saida.concluirEntregaWebhook(e.id, 'entregue', { statusHttp: t.status });
        c.entregues++;
      } else {
        const decisao = t.desfecho === 'transitoria'
          ? proximaTentativa(e.tentativas, agora(), { escada: ESCADA_DO_WEBHOOK_SEGUNDOS, retryAfterSeg: t.retryAfterSeg, aleatorio: dep.aleatorio })
          : ({ tipo: 'dead_letter' } as const);
        if (decisao.tipo === 'repetir') {
          r = await dep.saida.concluirEntregaWebhook(e.id, 'falhou', { statusHttp: t.status, erro: t.erro, proxima: decisao.em });
          c.repetir++;
        } else {
          r = await dep.saida.concluirEntregaWebhook(e.id, 'dead_letter', { statusHttp: t.status, erro: t.erro });
          c.dead_letter++;
        }
      }
    }
    if (!r.concluiu) c.perdidas++;
    if (r.desativou) c.desativadas++;
  }
  return c;
}
