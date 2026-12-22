/**
 * O que as telas da base de conhecimento decidem sem o servidor (spec 0029,
 * fase A, TELA-126 a TELA-128): quem entra, os rótulos, o número canônico do
 * artigo, a barra de formatação e o tamanho máximo da prévia. Sem Zod: os
 * componentes do cliente importam daqui.
 */
import type { Papel } from '@/lib/dominio/autenticacao';
import { PAPEIS_DO_ATENDIMENTO } from '@/lib/dominio/atendimento/papeis';
import type { EstadoDeArtigo, Visibilidade } from './tipos';

/** Quem vê a base (RF-CO01). O solicitante lê pelo portal. */
export const PAPEIS_DA_BASE: readonly Papel[] = [...PAPEIS_DO_ATENDIMENTO, 'administrador', 'auditor'];
/** Quem escreve (RF-327): o auditor só lê. O grupo da categoria decide no banco. */
export const PAPEIS_QUE_ESCREVEM: readonly Papel[] = [...PAPEIS_DO_ATENDIMENTO, 'administrador'];

/** Decide o que a tela mostra; quem autoriza a escrita é a guarda da ação e o banco. */
export function podeEscreverNaBase(papeis: readonly string[]): boolean {
  return PAPEIS_QUE_ESCREVEM.some((p) => papeis.includes(p));
}

export const ARTIGOS_POR_PAGINA = 25;
/** Teto do corpo na prévia (RF-CO05): acima disso o servidor não renderiza. */
export const TETO_DA_PREVIA = 30_000;
export const MENSAGEM_DO_TETO_DA_PREVIA = 'A prévia vai até 30.000 caracteres.';

export const ROTULOS_DOS_ESTADOS_DE_ARTIGO: Record<EstadoDeArtigo, string> = {
  rascunho: 'Rascunho', publicado: 'Publicado', arquivado: 'Arquivado',
};
export const ROTULOS_DAS_VISIBILIDADES: Record<Visibilidade, string> = {
  interno: 'Só quem atende', portal: 'Portal', publico: 'Público',
};

/** O número do artigo em maiúsculas (KB e de 7 a 12 dígitos), ou null. */
export function numeroDeArtigoCanonico(texto: string): string | null {
  const n = texto.trim().toUpperCase();
  return /^KB\d{7,12}$/.test(n) ? n : null;
}

export type Formatacao = 'titulo' | 'negrito' | 'item' | 'numeracao' | 'link';
export type TrechoFormatado = { texto: string; inicio: number; fim: number };

const PREFIXOS_DE_LINHA = { titulo: '# ', item: '- ', numeracao: '1. ' } as const;
const EXEMPLOS = { titulo: 'Título da seção', item: 'Item', numeracao: 'Passo', negrito: 'texto', link: 'texto do link' } as const;

/**
 * Insere o Markdown de um botão da barra na seleção (RF-CO05). Devolve o
 * texto novo e o trecho a selecionar: a pessoa digita por cima do exemplo.
 */
export function formatar(texto: string, inicio: number, fim: number, como: Formatacao): TrechoFormatado {
  const antes = texto.slice(0, inicio);
  const escolhido = texto.slice(inicio, fim) || EXEMPLOS[como];
  const depois = texto.slice(fim);
  if (como === 'negrito') {
    return { texto: `${antes}**${escolhido}**${depois}`, inicio: inicio + 2, fim: inicio + 2 + escolhido.length };
  }
  if (como === 'link') {
    const novo = `${antes}[${escolhido}](https://)${depois}`;
    const url = inicio + escolhido.length + 3;
    return { texto: novo, inicio: url, fim: url + 'https://'.length };
  }
  // Título e listas valem para as linhas inteiras que a seleção toca; numa
  // linha vazia entra o texto de exemplo.
  const de = texto.lastIndexOf('\n', inicio - 1) + 1;
  const ate = texto.indexOf('\n', fim);
  const final = ate === -1 ? texto.length : ate;
  const trecho = texto.slice(inicio === 0 ? 0 : de, final) || EXEMPLOS[como];
  const comecaEm = inicio === 0 ? 0 : de;
  const prefixo = PREFIXOS_DE_LINHA[como];
  const linhas = trecho.split('\n').map((l) => `${prefixo}${l}`).join('\n');
  return {
    texto: `${texto.slice(0, comecaEm)}${linhas}${texto.slice(final)}`,
    inicio: comecaEm + prefixo.length, fim: comecaEm + linhas.length,
  };
}
