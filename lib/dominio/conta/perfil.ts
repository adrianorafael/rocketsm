/**
 * Regra do nome de exibição e do telefone (spec 0030, RF-CP06 e RF-CP07).
 * Porta gêmea de `privado.perfil_invalido`, provadas pelas fixtures de
 * `tests/fixtures/conta-casos.json`: mudar uma exige mudar a outra. Domínio
 * puro, sem Zod (também vai para o navegador). Comprimento em pontos de
 * código, como o `char_length` do banco; classes explícitas, sem `\s` nem
 * `trim`.
 */

export type CampoDoPerfil = 'nome_exibicao' | 'telefone';

export const TAMANHO_DO_NOME_DE_EXIBICAO = { minimo: 2, maximo: 60 };

const INVISIVEL = /[\u0001-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u2064\u2066-\u206F\uFEFF\u{E0000}-\u{E007F}]/u;
const ESPACOS = '\\u0020\\u00A0\\u1680\\u2000-\\u200A\\u202F\\u205F\\u3000';
const ESPACO_NA_PONTA = new RegExp(`^[${ESPACOS}]|[${ESPACOS}]$`, 'u');

export const MENSAGENS_DO_PERFIL: Record<CampoDoPerfil, string> = {
  nome_exibicao: 'Use de 2 a 60 caracteres, sem arroba, sem espaços no começo ou no fim e sem caracteres invisíveis.',
  telefone: 'Use de 8 a 30 caracteres com pelo menos 8 dígitos, por exemplo +55 (41) 98765-4321.', // scan-secrets:allow (exemplo fictício)
};

/** O campo recusado, ou `null`. Vazio (ou `null`) é aceito: apaga o valor. */
export function motivoDoPerfil(nomeExibicao: string | null, telefone: string | null): CampoDoPerfil | null {
  if (nomeExibicao && (
    [...nomeExibicao].length < TAMANHO_DO_NOME_DE_EXIBICAO.minimo || [...nomeExibicao].length > TAMANHO_DO_NOME_DE_EXIBICAO.maximo
    || nomeExibicao.includes('@') || INVISIVEL.test(nomeExibicao) || ESPACO_NA_PONTA.test(nomeExibicao)
  )) return 'nome_exibicao';
  if (telefone && (!/^[0-9 +()-]{8,30}$/.test(telefone) || telefone.replace(/[^0-9]/g, '').length < 8)) return 'telefone';
  return null;
}
