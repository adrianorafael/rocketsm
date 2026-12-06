/**
 * Catálogo de erros da API pública (07-integracoes, seção 2.6; spec 0006
 * RF-I10). `title` em português, sem detalhe técnico. Domínio puro (SD-005).
 */

export const ERROS_DA_API = {
  json_invalido: { status: 400, title: 'JSON inválido.' },
  nao_autenticado: { status: 401, title: 'Credencial ausente ou inválida.' },
  sem_escopo: { status: 403, title: 'A chave não tem permissão para esta operação.' },
  nao_encontrado: { status: 404, title: 'Registro não encontrado.' },
  idempotencia_em_andamento: { status: 409, title: 'Uma requisição com esta chave de idempotência ainda está em processamento.' },
  corpo_grande: { status: 413, title: 'O corpo da requisição passa do tamanho permitido.' },
  tipo_de_conteudo: { status: 415, title: 'Envie o corpo como application/json.' },
  invalido: { status: 422, title: 'Há campos inválidos.' },
  idempotencia_conflito: { status: 422, title: 'Chave de idempotência já usada com outro conteúdo.' },
  limite_excedido: { status: 429, title: 'Muitas requisições. Tente de novo em alguns segundos.' },
  erro_interno: { status: 500, title: 'Não foi possível concluir a operação.' },
  indisponivel: { status: 503, title: 'Serviço indisponível no momento. Tente de novo em alguns minutos.' },
} as const;
export type CodigoDaApi = keyof typeof ERROS_DA_API;

/** Erros por campo do 422 (`erros` do Problema). */
export type ErrosPorCampo = Record<string, string[]>;

/** Corpo `application/problem+json` (RFC 9457, campos de 07). */
export type Problema = {
  type: string; title: string; status: number; codigo: CodigoDaApi; id_correlacao: string; erros?: ErrosPorCampo;
};

/**
 * Monta o problema. `type` é relativo à API (`/api/v1/erros/<codigo>`): a
 * página do erro é de outra spec, e o caminho relativo não depende do domínio.
 */
export function montarProblema(codigo: CodigoDaApi, idCorrelacao: string, erros?: ErrosPorCampo): Problema {
  const e = ERROS_DA_API[codigo];
  return { type: `/api/v1/erros/${codigo}`, title: e.title, status: e.status, codigo, id_correlacao: idCorrelacao, ...(erros ? { erros } : {}) };
}
