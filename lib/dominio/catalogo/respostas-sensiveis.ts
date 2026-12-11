/**
 * AAD das respostas sensíveis do catálogo (spec 0016, RF-Y02; ADR 0023,
 * RN-625, divergência 13): `respostas_sensiveis` tem chave composta (o item
 * da requisição e o nome técnico da variável), então o AAD da ADR 0023
 * (`<tabela>:<coluna>:<id>`) leva os dois, separados por `:`. O nome técnico
 * segue `^[a-z][a-z0-9_]{0,59}$` (check da tabela) e nunca tem `:`.
 *
 * Quem gravar a tabela (a submissão com variável sensível, spec futura) usa
 * esta função; a etapa `dados_cifrados` do tique usa a mesma para recifrar.
 * Domínio puro (SD-005).
 */

/** O formato do nome técnico (check de `respostas_sensiveis.nome_tecnico`). */
export const NOME_TECNICO = /^[a-z][a-z0-9_]{0,59}$/;

/** AAD da resposta sensível de um item. */
export function aadDaRespostaSensivel(itemRequisicaoId: number, nomeTecnico: string): string {
  return `respostas_sensiveis:valor_cifrado:${itemRequisicaoId}:${nomeTecnico}`;
}

/**
 * Lê a chave `<item>:<nome>` que o banco devolve na recifragem
 * (`privado.dados_a_recifrar`); nula quando fora do formato.
 */
export function chaveDaRespostaSensivel(chave: string): { itemRequisicaoId: number; nomeTecnico: string } | null {
  const m = /^([1-9][0-9]{0,18}):(.+)$/.exec(chave);
  if (!m || !NOME_TECNICO.test(m[2] as string)) return null;
  const item = Number(m[1]);
  return Number.isSafeInteger(item) ? { itemRequisicaoId: item, nomeTecnico: m[2] as string } : null;
}
