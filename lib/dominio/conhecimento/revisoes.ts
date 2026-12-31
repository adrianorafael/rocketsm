/**
 * Textos e regras puras das revisões, da data de rever e da avaliação dos
 * artigos (spec 0035, entrega A). Sem Zod: as telas de cliente importam.
 */

/** Origem da revisão, como o banco grava (`revisoes_artigo.origem`). */
export type OrigemDaRevisao = 'criacao' | 'gravacao' | 'restauracao' | 'herdada';

/** Como a origem aparece no histórico. */
export const ROTULOS_DAS_ORIGENS: Record<OrigemDaRevisao, string> = {
  criacao: 'Criação',
  gravacao: 'Gravação',
  restauracao: 'Restauração',
  herdada: 'Anterior ao histórico',
};

/** O resultado de "Conferir selos" (RF-BC03), em uma frase. */
export function textoDosSelos(s: { revisoes: number; quebrada_em: number | null }): string {
  if (s.quebrada_em !== null) {
    return `A revisão ${s.quebrada_em} não bate com o selo. Ela, ou uma anterior, foi alterada fora do sistema.`;
  }
  return s.revisoes === 1 ? 'O selo da única revisão confere.' : `Os selos das ${s.revisoes} revisões conferem.`;
}

/** Hoje em Brasília, `AAAA-MM-DD` (a data de rever é um dia, sem hora). */
export function hojeEmBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(agora);
}

/** A data de rever passou (RF-BC05). */
export function reverVencido(reverAte: string | null, hoje: string): boolean {
  return reverAte !== null && reverAte < hoje;
}

/** `AAAA-MM-DD` como `DD/MM/AAAA`, sem passar por `Date` (o fuso mudaria o dia). */
export function dataCurta(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : data;
}

/** Limite do comentário da avaliação (RF-BC06), igual ao do banco. */
export const COMENTARIO_DA_AVALIACAO_MAXIMO = 1000;
/** Limite do comentário da gravação (RF-BC01), igual ao do banco. */
export const COMENTARIO_DA_REVISAO_MAXIMO = 300;

/**
 * O arquivo `.md` do artigo publicado (RF-BC07): título, resumo, corpo e,
 * no erro conhecido, as três seções. O corpo sai como está guardado.
 */
export function markdownDoArtigo(a: {
  titulo: string; resumo: string | null; corpo: string; erro_conhecido: boolean;
  sintomas: string | null; causa: string | null; contorno: string | null;
}): string {
  const partes = [`# ${a.titulo.replace(/\s+/g, ' ').trim()}`];
  if (a.resumo) partes.push(a.resumo);
  partes.push(a.corpo);
  if (a.erro_conhecido) {
    for (const [titulo, texto] of [['Sintomas', a.sintomas], ['Causa', a.causa], ['Solução de contorno', a.contorno]] as const) {
      if (texto) partes.push(`## ${titulo}\n\n${texto}`);
    }
  }
  return `${partes.join('\n\n').trimEnd()}\n`;
}
