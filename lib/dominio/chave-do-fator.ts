/**
 * A chave do TOTP em grupos de quatro, como o quadro 73:10009 (revisão da
 * spec 0019, achado 7): só para ler e digitar; o botão copia sem espaços.
 *
 * Fica fora de `lib/dominio/autenticacao.ts` porque o formulário da TELA-007
 * é Client Component: importar aquele módulo leva o Zod ao navegador, e o
 * Zod 4 testa `Function("")` ao carregar, o que a CSP recusa (`script-src`
 * sem `unsafe-eval`).
 *
 * @param chave - A chave base32 que o Auth devolveu.
 * @returns A chave com um espaço a cada quatro caracteres.
 */
export function chaveEmGrupos(chave: string): string {
  return chave.match(/.{1,4}/g)?.join(' ') ?? chave;
}
