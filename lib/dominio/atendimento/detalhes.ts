/**
 * Edição dos campos do incidente na aba Detalhes (spec 0023, RF-Q24 e
 * CT-Q14; R0231-01 da revisão da 0.24.0). O formulário guarda a base (os
 * valores e a versão de quando a edição começou) e o que a pessoa digitou.
 * Só o que difere da base é enviado. Quando o registro é relido com versão
 * nova, a base avança: o campo que a pessoa não tocou recebe o valor atual,
 * o que ela tocou fica como está, e a tela diz o que mudou. Domínio puro,
 * sem Zod (o Client Component importa valores daqui).
 */
export const CAMPOS_DOS_DETALHES = ['titulo', 'descricao', 'categoriaId', 'servicoId', 'sistemasAfetados'] as const;
export type CampoDosDetalhes = (typeof CAMPOS_DOS_DETALHES)[number];

/** Os valores como o formulário os guarda: texto, com vazio no lugar de nulo. */
export type ValoresDosDetalhes = Record<CampoDosDetalhes, string>;

export type Edicao = {
  versao: number;
  base: ValoresDosDetalhes;
  valores: ValoresDosDetalhes;
  /** Campos que outra gravação mudou desde o começo da edição. */
  mudados: readonly CampoDosDetalhes[];
};

/** O `textarea` devolve só `\n`; o texto gravado pode ter `\r\n`. */
const linhas = (texto: string) => texto.replace(/\r\n?/g, '\n');

/** Do registro lido para o texto do formulário. */
export function valoresDosDetalhes(campos: {
  titulo: string; descricao: string | null; categoria: { id: number } | null; servico: { id: number } | null; sistemasAfetados: string | null;
}): ValoresDosDetalhes {
  return {
    titulo: campos.titulo,
    descricao: linhas(campos.descricao ?? ''),
    categoriaId: campos.categoria ? String(campos.categoria.id) : '',
    servicoId: campos.servico ? String(campos.servico.id) : '',
    sistemasAfetados: campos.sistemasAfetados ?? '',
  };
}

/** A edição sobre a versão que a tela mostrou, ainda sem campo tocado. */
export function iniciarEdicao(versao: number, atual: ValoresDosDetalhes): Edicao {
  return { versao, base: atual, valores: atual, mudados: [] };
}

/** Os campos que a pessoa mudou: os únicos que o salvamento manda. */
export function camposTocados(edicao: Edicao): CampoDosDetalhes[] {
  return CAMPOS_DOS_DETALHES.filter((c) => linhas(edicao.valores[c]) !== linhas(edicao.base[c]));
}

/** Avança a base para a versão relida, sem perder o que a pessoa digitou. */
export function rebasear(edicao: Edicao, versao: number, atual: ValoresDosDetalhes): Edicao {
  const tocados = new Set(camposTocados(edicao));
  const valores = { ...atual };
  for (const c of tocados) valores[c] = edicao.valores[c];
  const mudados = CAMPOS_DOS_DETALHES.filter((c) => edicao.mudados.includes(c) || linhas(atual[c]) !== linhas(edicao.base[c]));
  return { versao, base: atual, valores, mudados };
}
