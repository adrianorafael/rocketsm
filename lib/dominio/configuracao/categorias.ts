/**
 * Árvore de categorias por tipo de registro (spec 0013, RF-W07; RF-338,
 * divergências 2 e 16): `hierarquiaDeCategoriaValida` é a porta TypeScript
 * de `privado.hierarquia_de_categoria_valida`, provada pelas mesmas
 * fixtures (bloco `hierarquia`). `avaliarCategoria` monta os fatos a partir
 * da árvore lida, para a mensagem; o gatilho do banco confere de novo.
 * Domínio puro (SD-005).
 */
import { LIMITES_DA_CONFIGURACAO as L } from './tipos';

/** Ciclo, pai de outro tipo, pai inativo ou mais de três níveis contando a subárvore. */
export type MotivoDaHierarquia = 'ciclo' | 'tipo' | 'pai_inativo' | 'profundidade';

/**
 * Nulo quando a posição vale; senão o motivo, na ordem do banco.
 * @param nivelDoPai - 0 sem pai; 1 quando o pai é raiz.
 * @param alturaAbaixo - 0 para a folha; 1 quando há filhas sem netas.
 */
export function hierarquiaDeCategoriaValida(
  nivelDoPai: number, alturaAbaixo: number, paiMesmoTipo: boolean, paiAtivo: boolean, criaCiclo: boolean,
): MotivoDaHierarquia | null {
  if (criaCiclo) return 'ciclo';
  if (nivelDoPai > 0 && !paiMesmoTipo) return 'tipo';
  if (nivelDoPai > 0 && !paiAtivo) return 'pai_inativo';
  if (nivelDoPai + 1 + alturaAbaixo > L.niveisDeCategoria) return 'profundidade';
  return null;
}

/** A categoria como a leitura devolve. */
export type NoDeCategoria = { id: number; tipo: string; paiId: number | null; ativo: boolean };

/** O que se quer gravar: `id` nulo cria. */
export type CategoriaPedida = { id: number | null; tipo: string; paiId: number | null; ativo: boolean };

/** Motivo da hierarquia ou da desativação com filha ativa (divergência 16). */
export type MotivoDaCategoria = MotivoDaHierarquia | 'filha_ativa' | 'pai_inexistente';

function alturaAbaixo(arvore: readonly NoDeCategoria[], id: number, visitados: Set<number>): number {
  let altura = 0;
  for (const filha of arvore) {
    if (filha.paiId !== id || visitados.has(filha.id)) continue;
    visitados.add(filha.id);
    altura = Math.max(altura, 1 + alturaAbaixo(arvore, filha.id, visitados));
  }
  return altura;
}

/**
 * Avalia a gravação contra a árvore carregada, na ordem do gatilho
 * `privado.conferir_categoria`: sobe pelos pais para o nível e o ciclo,
 * desce pelas filhas para a altura da subárvore e, por fim, a desativação
 * com filha ativa. Pai que não mudou não precisa estar ativo (o dado antigo
 * continua valendo).
 */
export function avaliarCategoria(arvore: readonly NoDeCategoria[], pedida: CategoriaPedida): MotivoDaCategoria | null {
  const porId = new Map(arvore.map((c) => [c.id, c]));
  const atual = pedida.id === null ? undefined : porId.get(pedida.id);
  const altura = pedida.id === null ? 0 : alturaAbaixo(arvore, pedida.id, new Set([pedida.id]));
  let motivo: MotivoDaHierarquia | null;
  if (pedida.paiId === null) {
    motivo = hierarquiaDeCategoriaValida(0, altura, true, true, false);
  } else {
    const pai = porId.get(pedida.paiId);
    if (!pai) return 'pai_inexistente';
    let nivel = 0;
    let criaCiclo = false;
    const vistos = new Set<number>();
    for (let no: NoDeCategoria | undefined = pai; no !== undefined && !vistos.has(no.id); no = no.paiId === null ? undefined : porId.get(no.paiId)) {
      if (no.id === pedida.id) { criaCiclo = true; break; }
      vistos.add(no.id);
      nivel += 1;
    }
    const paiMantido = atual !== undefined && atual.paiId === pedida.paiId;
    motivo = hierarquiaDeCategoriaValida(nivel, altura, pai.tipo === pedida.tipo, pai.ativo || paiMantido, criaCiclo);
  }
  if (motivo !== null) return motivo;
  if (atual !== undefined && atual.ativo && !pedida.ativo && arvore.some((c) => c.paiId === pedida.id && c.ativo)) return 'filha_ativa';
  return null;
}
