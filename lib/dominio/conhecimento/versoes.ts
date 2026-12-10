/**
 * Comparação de duas versões do artigo, linha a linha (spec 0010, RF-K07;
 * RF-287, TELA-127 "Histórico de versões"). Maior subsequência comum, com
 * teto de custo: acima dele a tela mostra as duas versões lado a lado, sem
 * marcar as linhas. Domínio puro.
 */

export type LinhaComparada = { tipo: 'igual' | 'removida' | 'incluida'; texto: string };
export type Comparacao = { grande: false; linhas: LinhaComparada[] } | { grande: true };

/** Produto de linhas acima do qual não se compara (memória da tabela). */
export const TETO_DA_COMPARACAO = 4_000_000;

function linhasDe(texto: string | null | undefined): string[] {
  return texto === null || texto === undefined || texto === '' ? [] : texto.replace(/\r\n?/g, '\n').split('\n');
}

/**
 * Diferença da versão `antes` para a `depois`. Linhas iguais no começo e no
 * fim saem do cálculo, o que mantém textos longos com poucas mudanças baratos.
 */
export function compararTextos(antes: string | null | undefined, depois: string | null | undefined): Comparacao {
  const a = linhasDe(antes);
  const b = linhasDe(depois);
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && a[inicio] === b[inicio]) inicio += 1;
  let fimA = a.length;
  let fimB = b.length;
  while (fimA > inicio && fimB > inicio && a[fimA - 1] === b[fimB - 1]) {
    fimA -= 1;
    fimB -= 1;
  }
  const meioA = a.slice(inicio, fimA);
  const meioB = b.slice(inicio, fimB);
  if (meioA.length * meioB.length > TETO_DA_COMPARACAO) return { grande: true };

  // t(i, j): tamanho da maior subsequência comum de meioA[i..] e meioB[j..],
  // numa tabela plana de (n + 1) x (m + 1).
  const largura = meioB.length + 1;
  const tabela = new Uint32Array((meioA.length + 1) * largura);
  const t = (i: number, j: number) => tabela[i * largura + j] as number;
  for (let i = meioA.length - 1; i >= 0; i -= 1) {
    for (let j = meioB.length - 1; j >= 0; j -= 1) {
      tabela[i * largura + j] = meioA[i] === meioB[j] ? t(i + 1, j + 1) + 1 : Math.max(t(i + 1, j), t(i, j + 1));
    }
  }
  const linhas: LinhaComparada[] = a.slice(0, inicio).map((texto) => ({ tipo: 'igual', texto }));
  let i = 0;
  let j = 0;
  while (i < meioA.length || j < meioB.length) {
    const deA = meioA[i];
    const deB = meioB[j];
    if (deA !== undefined && deB !== undefined && deA === deB) {
      linhas.push({ tipo: 'igual', texto: deA });
      i += 1;
      j += 1;
    } else if (deA !== undefined && (deB === undefined || t(i + 1, j) >= t(i, j + 1))) {
      // Empate: a removida antes da incluída, como num diff comum.
      linhas.push({ tipo: 'removida', texto: deA });
      i += 1;
    } else {
      linhas.push({ tipo: 'incluida', texto: deB as string });
      j += 1;
    }
  }
  for (const texto of a.slice(fimA)) linhas.push({ tipo: 'igual', texto });
  return { grande: false, linhas };
}
