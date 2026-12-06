/**
 * Subconjunto de JSONPath do mapeador de webhooks (ADR 0016, CTRL-011,
 * spec 0006 RF-I14; 07-integracoes, seção 3.3). Inspirado na sintaxe da
 * RFC 9535 (https://www.rfc-editor.org/rfc/rfc9535), sem a pretensão de
 * cumpri-la: só o que o mapeador precisa.
 *
 * Aceito: raiz `$` (o item da iteração) ou `$$` (a mensagem inteira); filho
 * por ponto (`$.labels.alertname`, nome `[A-Za-z_][A-Za-z0-9_-]*`); filho por
 * colchete com aspas simples (`$.labels['app.kubernetes.io/name']`, sem
 * escape, sem aspas dentro); índice não negativo (`$.alerts[0]`); curinga
 * `[*]` só quando o chamador permite (a expressão `iterar_em`).
 * Recusado: filtro `?()`, descida `..`, fatia, função, aspas duplas, índice
 * negativo, curinga fora de `iterar_em`, caminho acima de 256 caracteres e
 * mais de 16 segmentos.
 *
 * A leitura é um analisador por caractere, sem expressão regular sobre o
 * caminho inteiro (nada de retrocesso). A descida só segue propriedade
 * própria (`Object.hasOwn`): `__proto__`, `constructor` e afins nunca
 * alcançam o protótipo. Domínio puro (SD-005).
 */

export const TAMANHO_MAXIMO_DO_CAMINHO = 256;
export const PROFUNDIDADE_MAXIMA = 16;

export type Segmento = { tipo: 'nome'; nome: string } | { tipo: 'indice'; indice: number } | { tipo: 'curinga' };
export type Caminho = { raiz: 'item' | 'mensagem'; segmentos: readonly Segmento[] };
export type ErroDeCaminho = { erro: string };

const NOME_INICIO = /[A-Za-z_]/;
const NOME_RESTO = /[A-Za-z0-9_-]/;
const DIGITO = /[0-9]/;

/**
 * Lê um caminho.
 *
 * @param texto - O caminho, por exemplo `$.labels.severity`.
 * @param permitirCuringa - Só `iterar_em` aceita `[*]`.
 * @returns O caminho lido ou `{ erro }` com o motivo, em português.
 */
export function lerCaminho(texto: string, permitirCuringa = false): Caminho | ErroDeCaminho {
  if (typeof texto !== 'string' || texto.length === 0) return { erro: 'caminho vazio' };
  if (texto.length > TAMANHO_MAXIMO_DO_CAMINHO) return { erro: 'caminho acima de 256 caracteres' };
  if (texto[0] !== '$') return { erro: 'caminho precisa começar por $' };
  let i = 1;
  let raiz: Caminho['raiz'] = 'item';
  if (texto[1] === '$') {
    raiz = 'mensagem';
    i = 2;
  }
  const segmentos: Segmento[] = [];
  while (i < texto.length) {
    if (segmentos.length >= PROFUNDIDADE_MAXIMA) return { erro: 'caminho com mais de 16 níveis' };
    const c = texto[i];
    if (c === '.') {
      if (texto[i + 1] === '.') return { erro: 'descida recursiva não é permitida' };
      let j = i + 1;
      if (j >= texto.length || !NOME_INICIO.test(texto[j]!)) return { erro: 'nome inválido depois do ponto' };
      j++;
      while (j < texto.length && NOME_RESTO.test(texto[j]!)) j++;
      segmentos.push({ tipo: 'nome', nome: texto.slice(i + 1, j) });
      i = j;
    } else if (c === '[') {
      const d = texto[i + 1];
      if (d === "'") {
        const fim = texto.indexOf("'", i + 2);
        if (fim < 0 || texto[fim + 1] !== ']') return { erro: 'colchete com aspas sem fechamento' };
        const nome = texto.slice(i + 2, fim);
        if (nome.length === 0 || nome.includes('\\')) return { erro: 'nome entre aspas inválido' };
        segmentos.push({ tipo: 'nome', nome });
        i = fim + 2;
      } else if (d === '*') {
        if (texto[i + 2] !== ']') return { erro: 'curinga inválido' };
        if (!permitirCuringa) return { erro: 'curinga só é permitido em iterar_em' };
        segmentos.push({ tipo: 'curinga' });
        i += 3;
      } else if (d !== undefined && DIGITO.test(d)) {
        let j = i + 1;
        while (j < texto.length && DIGITO.test(texto[j]!)) j++;
        if (texto[j] !== ']' || j - (i + 1) > 6) return { erro: 'índice inválido' };
        segmentos.push({ tipo: 'indice', indice: Number(texto.slice(i + 1, j)) });
        i = j + 1;
      } else {
        return { erro: 'filtro, fatia, índice negativo e aspas duplas não são permitidos' };
      }
    } else {
      return { erro: 'caractere inesperado no caminho' };
    }
  }
  if (permitirCuringa && (segmentos.length === 0 || segmentos[segmentos.length - 1]!.tipo !== 'curinga'
      || segmentos.slice(0, -1).some((s) => s.tipo === 'curinga'))) {
    return { erro: 'iterar_em precisa terminar em [*], com um curinga só' };
  }
  return { raiz, segmentos };
}

/** Diz se o resultado de `lerCaminho` é erro. */
export function ehErroDeCaminho(c: Caminho | ErroDeCaminho): c is ErroDeCaminho {
  return 'erro' in c;
}

function filho(atual: unknown, s: Segmento): unknown {
  if (s.tipo === 'nome') {
    if (atual === null || typeof atual !== 'object' || Array.isArray(atual)) return undefined;
    return Object.hasOwn(atual, s.nome) ? (atual as Record<string, unknown>)[s.nome] : undefined;
  }
  if (s.tipo === 'indice') return Array.isArray(atual) ? atual[s.indice] : undefined;
  return undefined;
}

/**
 * Avalia um caminho sem curinga.
 *
 * @param caminho - Lido por `lerCaminho`.
 * @param item - O valor de `$`.
 * @param mensagem - O valor de `$$`.
 * @returns O valor encontrado, ou `undefined`.
 */
export function avaliar(caminho: Caminho, item: unknown, mensagem: unknown): unknown {
  let atual = caminho.raiz === 'mensagem' ? mensagem : item;
  for (const s of caminho.segmentos) {
    atual = filho(atual, s);
    if (atual === undefined) return undefined;
  }
  return atual;
}

/**
 * Avalia `iterar_em` (termina em `[*]`) e devolve os itens da lista.
 * Valor que não é lista vira lista vazia.
 */
export function avaliarLista(caminho: Caminho, mensagem: unknown): unknown[] {
  const lista = avaliar({ raiz: caminho.raiz, segmentos: caminho.segmentos.slice(0, -1) }, mensagem, mensagem);
  return Array.isArray(lista) ? lista : [];
}
