// Leitor estendido da base (spec 0035, entrega B: RF-BC10, RF-BC11 e
// RF-BC13). A saída de antes fica igual para todo texto sem a sintaxe nova:
// tests/fixtures/markdown-referencia.json guarda a do leitor anterior.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { artigosCitados, MAXIMO_DE_ARTIGOS_CITADOS, renderizarComIndice, renderizarMarkdown } from '@/lib/dominio/conhecimento/markdown';

type Referencia = { casos: { entrada: string; saida: string; muda?: boolean }[] };
const referencia = JSON.parse(readFileSync('tests/fixtures/markdown-referencia.json', 'utf8')) as Referencia;

describe('saída de antes (RF-BC10)', () => {
  test('todo caso sem a sintaxe nova sai igual', () => {
    const iguais = referencia.casos.filter((c) => !c.muda);
    expect(iguais.length).toBeGreaterThan(20);
    for (const c of iguais) expect(renderizarMarkdown(c.entrada)).toBe(c.saida);
  });
  test('os que mudam de propósito mudam', () => {
    const mudam = referencia.casos.filter((c) => c.muda);
    expect(mudam.length).toBeGreaterThan(0);
    for (const c of mudam) expect(renderizarMarkdown(c.entrada)).not.toBe(c.saida);
  });
});

describe('avisos, tarefas e recolhível (RF-BC10)', () => {
  test('aviso pela primeira linha da citação, com o texto escapado', () => {
    expect(renderizarMarkdown('> [!warning]\n> não <b>apague</b>')).toBe(
      '<div class="aviso aviso--atencao" role="note"><p class="aviso-titulo">Atenção</p><p>não &lt;b&gt;apague&lt;/b&gt;</p></div>');
    expect(renderizarMarkdown('> [!TIP]')).toBe('<div class="aviso aviso--dica" role="note"><p class="aviso-titulo">Dica</p></div>');
    expect(renderizarMarkdown('> [!OUTRO]\n> x')).toBe('<blockquote><p>[!OUTRO]<br>x</p></blockquote>');
    for (const [k, c] of [['NOTE', 'nota'], ['IMPORTANT', 'importante'], ['CAUTION', 'cuidado']]) {
      expect(renderizarMarkdown(`> [!${k}]\n> x`)).toContain(`aviso--${c}`);
    }
  });
  test('tarefas com a marca e o texto oculto; item comum igual', () => {
    expect(renderizarMarkdown('- [x] feito\n- [ ] **falta**\n- comum')).toBe('<ul>'
      + '<li class="tarefa"><span class="tarefa-marca" aria-hidden="true">\u2611</span><span class="visualmente-oculto">Feito: </span>feito</li>'
      + '<li class="tarefa"><span class="tarefa-marca" aria-hidden="true">\u2610</span><span class="visualmente-oculto">A fazer: </span><strong>falta</strong></li>'
      + '<li>comum</li></ul>');
  });
  test('recolhível na forma exata; o de dentro e a forma solta saem como texto', () => {
    expect(renderizarMarkdown('<details>\n<summary>Mais **isto**</summary>\n\ntexto\n</details>\ndepois')).toBe(
      '<details><summary>Mais <strong>isto</strong></summary><p>texto</p></details>\n<p>depois</p>');
    expect(renderizarMarkdown('<details>\n<summary>A</summary>\n<details>\n<summary>B</summary>\nx\n</details>')).toBe(
      '<details><summary>A</summary><p>&lt;details&gt;<br>&lt;summary&gt;B&lt;/summary&gt;<br>x</p></details>');
    expect(renderizarMarkdown('<details>')).toBe('<p>&lt;details&gt;</p>');
    expect(renderizarMarkdown('<details>\nsem resumo\n</details>')).toBe('<p>&lt;details&gt;<br>sem resumo<br>&lt;/details&gt;</p>');
    expect(renderizarMarkdown('<details>\n<summary><script>x</script></summary>\nfim')).toBe(
      '<details><summary>&lt;script&gt;x&lt;/script&gt;</summary><p>fim</p></details>');
    expect(renderizarMarkdown('texto\n<details>\n<summary>S</summary>\n</details>')).toBe('<p>texto</p>\n<details><summary>S</summary></details>');
  });
});

describe('links entre artigos (RF-BC11)', () => {
  test('com o mapa: o legível vira link e o resto sai marcado igual', () => {
    const artigos = new Map([['KB0000001', '/conhecimento/KB0000001']]);
    expect(renderizarMarkdown('[VPN](kb0000001) e [Outro](KB0000009)', { artigos })).toBe(
      '<p><a href="/conhecimento/KB0000001">VPN</a> e <span class="link-indisponivel">Outro'
      + '<span class="visualmente-oculto"> (artigo indisponível)</span></span></p>');
    expect(renderizarMarkdown('[VPN](KB0000001)')).toBe('<p>VPN</p>');
  });
  test('os citados: só destino de link, maiúsculas, sem repetição, com teto', () => {
    expect(artigosCitados('[a](kb0000001) KB0000002 [b](KB0000001) [c](KB0000003)', null, '[d](KB0000004)'))
      .toEqual(['KB0000001', 'KB0000003', 'KB0000004']);
    const muitos = Array.from({ length: MAXIMO_DE_ARTIGOS_CITADOS + 5 }, (_, n) => `[x](KB${String(n).padStart(7, '0')})`).join(' ');
    expect(artigosCitados(muitos)).toHaveLength(MAXIMO_DE_ARTIGOS_CITADOS);
  });
});

describe('índice (RF-BC13)', () => {
  test('âncoras únicas com prefixo; o índice leva h2 a h4 em texto', () => {
    const r = renderizarComIndice('# Configurar a **VPN**\n## Passo [um](https://x.invalid)\n# Configurar a VPN\n#### Quinto\n#\u00a0', { ancoras: true });
    expect(r.indice).toEqual([
      { nivel: 2, texto: 'Configurar a VPN', id: 'secao-configurar-a-vpn' },
      { nivel: 3, texto: 'Passo um', id: 'secao-passo-um' },
      { nivel: 2, texto: 'Configurar a VPN', id: 'secao-configurar-a-vpn-2' },
    ]);
    expect(r.html).toContain('<h2 id="secao-configurar-a-vpn">Configurar a <strong>VPN</strong></h2>');
    expect(r.html).toContain('<h5 id="secao-quinto">Quinto</h5>');
    expect(renderizarComIndice('## Ação é ótima', { ancoras: true }).indice[0]?.id).toBe('secao-acao-e-otima');
    expect(renderizarComIndice('## !!!', { ancoras: true }).html).toBe('<h3 id="secao-titulo">!!!</h3>');
    expect(renderizarComIndice('## Título').indice).toEqual([]);
  });
});

describe('o [[ do editor (RF-BC11)', () => {
  test('acha o termo antes do cursor e troca pelo link', async () => {
    const { termoDaLigacao, inserirLigacao, rotuloDoLink } = await import('@/lib/dominio/conhecimento/ligacao');
    expect(termoDaLigacao('veja [[vp', 9)).toEqual({ inicio: 5, termo: 'vp' });
    expect(termoDaLigacao('veja [[ vpn ', 12)).toEqual({ inicio: 5, termo: 'vpn' });
    expect(termoDaLigacao('veja [[vp]] x', 13)).toBeNull();
    expect(termoDaLigacao('[[a\nb', 5)).toBeNull();
    expect(termoDaLigacao('sem nada', 8)).toBeNull();
    expect(rotuloDoLink(' [A]  b ')).toBe('A b');
    expect(rotuloDoLink('[]')).toBe('artigo');
    expect(inserirLigacao('veja [[vp fim', 5, 9, { numero: 'KB0000001', titulo: 'VPN [nova]' }))
      .toEqual({ texto: 'veja [VPN nova](KB0000001) fim', cursor: 26 });
  });
});
