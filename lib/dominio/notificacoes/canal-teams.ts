/**
 * Canal do Teams por grupo (spec 0016, RF-Y04, RF-Y06, RF-Y07; RN-467,
 * RN-594). Domínio puro (SD-005): os eventos do canal, o destino da fila
 * (`grupo:<id>`, nunca a URL), o cartão adaptável com o Markdown básico
 * neutralizado e o corte em 24 KB, e a regra do limite por URL.
 *
 * Quem recebe o quê é decidido no banco (`privado.destinos_de_canal`); aqui
 * só o texto e a forma do envio. O formato aceito pelo fluxo do Workflows
 * (versão do cartão, resposta 202, escape com barra invertida) está a
 * verificar num canal real (spec 0016, seção 9).
 */
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';

/** Os eventos do canal (RN-467), na ordem da tela. Mesma lista do `check` de `grupos.canal_eventos`. */
export const EVENTOS_DO_CANAL = [
  'registro_criado', 'atribuido_sem_responsavel', 'sla_alerta', 'sla_violado', 'incidente_grave',
] as const;
export type EventoDoCanal = (typeof EVENTOS_DO_CANAL)[number];

/** Eventos do canal que saem na hora, sem os 2 minutos do agrupamento (RN-599). */
const IMEDIATOS: ReadonlySet<string> = new Set<EventoDoCanal>(['sla_violado', 'incidente_grave']);

/** Um grupo que recebe o evento, como `privado.destinos_de_canal` devolve. */
export type DestinoDeCanal = { grupo_id: number; eventos: string[] };

/** Diz se algum dos eventos do canal pede envio imediato. */
export function canalImediato(eventos: readonly string[]): boolean {
  return eventos.some((e) => IMEDIATOS.has(e));
}

/** O destino da fila para o grupo. A URL nunca vai para a fila. */
export function destinoDoGrupo(grupoId: number): string {
  return `grupo:${grupoId}`;
}

/** O id do grupo de um destino `grupo:<id>`; `null` quando o destino não tem essa forma. */
export function grupoDoDestino(destino: string): number | null {
  const m = /^grupo:([1-9][0-9]{0,15})$/.exec(destino);
  return m ? Number(m[1]) : null;
}

/** O AAD da URL do canal (ADR 0023; spec 0013, RF-W10). */
export function aadDoCanalTeams(grupoId: number): string {
  return `grupos:canal_teams_url_cifrada:${grupoId}`;
}

/**
 * RN-594: 3 envios por segundo por URL. A chave é o SHA-256 da URL (quem
 * chama calcula), para a URL nunca ficar em `eventos_limite`.
 */
export const LIMITE_DO_CANAL: RegraDeLimite = { prefixo: 'teams_url', maximo: 3, janelaSegundos: 1 };

/** RN-594: o cartão inteiro até 24 KB. */
export const TETO_DO_CARTAO_BYTES = 24 * 1024;

const RETICENCIAS = '…';

/**
 * Neutraliza o Markdown básico que o `TextBlock` interpreta (negrito,
 * itálico, links, listas, títulos, citação, código): cada sinal ganha a
 * barra invertida, e o marcador de lista no início da linha também. O texto
 * continua legível; nenhum link ou formatação vinda do registro é montado.
 */
export function neutralizarMarkdown(texto: string): string {
  return texto
    .replace(/[\\`*_~[\]()#>|!<]/g, (c) => `\\${c}`)
    .replace(/^(\s*)([-+])(?=\s)/gm, '$1\\$2')
    .replace(/^(\s*\d+)\.(?=\s)/gm, '$1\\.');
}

function montar(titulo: string, corpo: string): string {
  return JSON.stringify({
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard',
        version: '1.4',
        body: [
          { type: 'TextBlock', text: titulo, weight: 'Bolder', size: 'Medium', wrap: true },
          { type: 'TextBlock', text: corpo, wrap: true },
        ],
      },
    }],
  });
}

/**
 * O corpo do POST ao fluxo do Workflows: um cartão adaptável sem botões
 * (divergência 7, PEND-100), montado por `JSON.stringify`. O corpo é
 * cortado, com reticências, até o cartão caber em 24 KB.
 */
export function cartaoDoTeams(mensagem: { assunto: string; corpo: string }): string {
  const titulo = neutralizarMarkdown(mensagem.assunto.slice(0, 300));
  let corpo = neutralizarMarkdown(mensagem.corpo);
  let json = montar(titulo, corpo);
  while (Buffer.byteLength(json, 'utf8') > TETO_DO_CARTAO_BYTES) {
    const excesso = Buffer.byteLength(json, 'utf8') - TETO_DO_CARTAO_BYTES;
    // Cada caractere ocupa ao menos um byte no JSON: cortar `excesso + 1`
    // caracteres sempre avança. Barra invertida solta no fim sai junto.
    corpo = corpo.slice(0, Math.max(0, corpo.length - excesso - 1 - RETICENCIAS.length)).replace(/\\+$/, '') + RETICENCIAS;
    json = montar(titulo, corpo);
  }
  return json;
}
