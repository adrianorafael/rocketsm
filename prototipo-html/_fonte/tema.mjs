// Gera assets/tema.css a partir do bloco de tema de docs/11-design/handoff.md (seção 1.1).
// Transformação mecânica, para a revisora poder comparar linha a linha com o handoff:
//   1. tira o `@import "tailwindcss";` (o protótipo não passa pelo Tailwind);
//   2. troca `@theme` e `@theme inline` por `:root`, porque sem o Tailwind as variáveis
//      do tema precisam existir como variáveis CSS comuns;
//   3. tira as linhas `--x-*: initial;`, que só fazem sentido dentro do Tailwind
//      (desligam a escala padrão) e não são CSS válido fora dele;
//   4. troca `--radius-total: calc(infinity * 1px)` por 9999px, o mesmo valor que o
//      Figma mostra (o resultado visual é igual).
// Nenhum valor de cor, espaço, raio, texto, sombra ou movimento é alterado.
import { readFileSync } from 'node:fs';

export function gerarTema(caminhoHandoff) {
  const md = readFileSync(caminhoHandoff, 'utf8');
  const inicio = md.indexOf('```css');
  const fim = md.indexOf('```', inicio + 6);
  if (inicio < 0 || fim < 0) throw new Error('Bloco ```css não encontrado no handoff.');
  const bloco = md.slice(inicio + 6, fim);
  const linhas = bloco
    .split('\n')
    .filter((l) => !/^@import /.test(l.trim()))
    .filter((l) => !/^\s*--[a-z-]+-\*: initial;/.test(l))
    .filter((l) => !/^\s*--[a-z-]+: initial;/.test(l))
    .map((l) => l.replace(/^@theme inline \{/, ':root {').replace(/^@theme \{/, ':root {'))
    .map((l) => l.replace('calc(infinity * 1px)', '9999px'));
  // Bloco que ficou vazio (o de `--color-*: initial`) sai inteiro.
  const texto = linhas.join('\n').replace(/\/\* 5\.[^*]*\*\/\n:root \{\n\}\n\n/, '');
  return '/* Gerado por _fonte/tema.mjs a partir de docs/11-design/handoff.md, seção 1.1. Não editar à mão. */\n' + texto.trim() + '\n';
}
