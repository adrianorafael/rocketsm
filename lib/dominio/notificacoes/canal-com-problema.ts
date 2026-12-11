/**
 * Quando a falha definitiva de um e-mail marca o canal da pessoa "com
 * problema" (spec 0017 RF-Z12, RN-470; correção R0017-09 da revisão
 * independente, `docs/09-seguranca/revisao-spec-0017.md`).
 *
 * Só marca a falha atribuível ao endereço. O resto é falha do provedor ou
 * da configuração (chave da API inválida, domínio não verificado, cota,
 * resposta sem id, rede, 5xx que esgotou a escada): a linha vai a
 * `dead_letter` do mesmo jeito, mas a pessoa não é marcada, porque um
 * erro de configuração marcaria todo mundo que recebeu e-mail no período.
 *
 * Conferido na página de erros do Resend (resend.com/docs/api-reference/errors,
 * 2026-12-11): o único código de campo inválido da requisição é o 400
 * `validation_error` ("An error was found with one or more fields in the
 * request"); os 401 e 403 são de chave, permissão, domínio e plano; os 422
 * são de anexo, parâmetro e campo obrigatório, que o FeedSM monta sozinho.
 * A verificar (CT-Z09, PEND proposta): a página não nomeia o campo `to` e
 * usa o mesmo 400 `validation_error` também para "API key is invalid", e o
 * endereço inexistente costuma ser aceito e voltar depois como bounce
 * assíncrono, que só o webhook do provedor traria.
 *
 * Domínio puro (SD-005).
 */

/** Os códigos `<provedor>:<status>:<nome>` que falam do destinatário. */
const FALHAS_DO_ENDERECO: ReadonlySet<string> = new Set(['resend:400:validation_error']);

/**
 * A falha definitiva fala do endereço da pessoa?
 *
 * @param codigo - O código curto do adaptador (`resend:400:validation_error`).
 * @returns `true` só para os códigos de campo inválido; falha de
 * configuração, de cota, de rede e do provedor devolvem `false`.
 */
export function falhaDoEndereco(codigo: string): boolean {
  return FALHAS_DO_ENDERECO.has(codigo);
}
