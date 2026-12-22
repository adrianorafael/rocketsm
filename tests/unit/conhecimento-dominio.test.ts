// Domínio da base de conhecimento (spec 0010: RF-K01 a RF-K07, RF-K12,
// RF-K13, RF-K15, RF-K16, RF-K19; CT-K01 a CT-K12). Sem banco.
import { describe, expect, test } from 'vitest';
import { normalizarPalavrasChave, normalizarTexto, validarArtigo } from '@/lib/dominio/conhecimento/artigo';
import { referenciasDeArtigo, termoValido } from '@/lib/dominio/conhecimento/busca';
import {
  EsquemaBuscarNoPortal, EsquemaCriarArtigo, EsquemaDefinirVisibilidade, EsquemaListarArtigos, EsquemaSalvarCategoria,
  EsquemaSugerirArtigos, NumeroDeArtigo,
} from '@/lib/dominio/conhecimento/entradas';
import {
  decidirArquivamento, decidirEdicao, decidirPublicacao, decidirRestauracao, decidirVinculo, decidirVisibilidade,
  type SinaisDoArtigo, transicaoDeArtigoValida,
} from '@/lib/dominio/conhecimento/maquina';
import { escaparHtml, renderizarMarkdown, urlSegura } from '@/lib/dominio/conhecimento/markdown';
import { listaEmTexto, MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { compararTextos, TETO_DA_COMPARACAO } from '@/lib/dominio/conhecimento/versoes';

const TODAS = { editar: true, publicar: true, arquivar: true, tornarPublico: true };
const NENHUMA = { editar: false, publicar: false, arquivar: false, tornarPublico: false };
const sinais = (s: Partial<SinaisDoArtigo> = {}): SinaisDoArtigo => ({
  estado: 'rascunho', visibilidade: 'interno', erroConhecido: false, categoriaId: 1, temPortais: false,
  temProximaVersao: false, versaoPublicada: null, problema: null, permissoes: TODAS, ...s,
});
const codigo = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? 'ok' : r.erro?.codigo);
const mensagem = (r: { ok: boolean; erro?: { message: string } }) => (r.ok ? '' : r.erro?.message);

describe('mensagens', () => {
  test('lista em texto', () => {
    expect(listaEmTexto([])).toBe('');
    expect(listaEmTexto(['A'])).toBe('A');
    expect(listaEmTexto(['A', 'B', 'C'])).toBe('A, B e C');
  });
  test('frases das regras (RN-720, RN-723, RN-725, RN-728, RN-729)', () => {
    expect(M.categoriaObrigatoria).toBe('Escolha uma categoria antes de publicar');
    expect(M.arquivado).toBe('Este artigo foi arquivado');
    expect(M.confirmacaoDePublico(['TI', 'RH'])).toContain('qualquer pessoa na internet no portal TI e RH');
    expect(M.artigoIlegivelNaNota(['KB0000001'])).toContain('Este artigo é interno e o solicitante não poderá abri-lo');
    expect(M.problemaCancelado('PRB0000001')).toContain('PRB0000001');
    expect(M.erroConhecidoRepetido('PRB0000001', 'KB0000002')).toContain('KB0000002');
  });
});

describe('máquina do artigo (CT-K01)', () => {
  test('arestas', () => {
    expect(transicaoDeArtigoValida('rascunho', 'publicado')).toBe(true);
    expect(transicaoDeArtigoValida('arquivado', 'publicado')).toBe(false);
    expect(transicaoDeArtigoValida('publicado', 'rascunho')).toBe(false);
  });

  test('edição', () => {
    expect(codigo(decidirEdicao(sinais()))).toBe('ok');
    expect(mensagem(decidirEdicao(sinais({ estado: 'arquivado' })))).toBe(M.arquivadoNaoMuda);
    expect(codigo(decidirEdicao(sinais({ permissoes: NENHUMA })))).toBe('sem_permissao');
  });

  test('publicação: guardas de dados antes da permissão (RN-720, RN-725)', () => {
    expect(codigo(decidirPublicacao(sinais()))).toBe('ok');
    expect(mensagem(decidirPublicacao(sinais({ estado: 'arquivado' })))).toBe(M.arquivadoNaoMuda);
    expect(mensagem(decidirPublicacao(sinais({ estado: 'publicado' })))).toBe(M.nadaAPublicar);
    expect(codigo(decidirPublicacao(sinais({ estado: 'publicado', temProximaVersao: true })))).toBe('ok');
    expect(mensagem(decidirPublicacao(sinais({ categoriaId: null, permissoes: NENHUMA })))).toBe(M.categoriaObrigatoria);
    expect(mensagem(decidirPublicacao(sinais({ erroConhecido: true })))).toBe(M.problemaObrigatorio);
    const prb = (estado: string, erroConhecidoPublicado: string | null = null) =>
      ({ visivel: true as const, numero: 'PRB0000001', estado, erroConhecidoPublicado });
    expect(mensagem(decidirPublicacao(sinais({ erroConhecido: true, problema: prb('cancelado') })))).toBe(M.problemaCancelado('PRB0000001'));
    expect(mensagem(decidirPublicacao(sinais({ erroConhecido: true, problema: prb('em_analise', 'KB0000009') }))))
      .toBe(M.erroConhecidoRepetido('PRB0000001', 'KB0000009'));
    // A próxima versão de um erro conhecido já publicado não é "repetido".
    expect(codigo(decidirPublicacao(sinais({
      estado: 'publicado', temProximaVersao: true, erroConhecido: true, problema: prb('em_analise', 'KB0000009'),
    })))).toBe('ok');
    expect(codigo(decidirPublicacao(sinais({ erroConhecido: true, problema: { visivel: false } })))).toBe('ok');
    expect(mensagem(decidirPublicacao(sinais({ visibilidade: 'portal' })))).toBe(M.portalObrigatorio);
    expect(mensagem(decidirPublicacao(sinais({ permissoes: NENHUMA })))).toBe(M.semPermissaoParaPublicar);
    expect(mensagem(decidirPublicacao(sinais({ permissoes: NENHUMA, visibilidade: 'publico', temPortais: true }))))
      .toBe(M.semPermissaoParaPublico);
    expect(mensagem(decidirPublicacao(sinais({ permissoes: NENHUMA, erroConhecido: true, problema: prb('em_analise') }))))
      .toBe(M.semPermissaoParaErroConhecido);
  });

  test('arquivamento (RN-729)', () => {
    expect(codigo(decidirArquivamento(sinais()))).toBe('ok');
    expect(mensagem(decidirArquivamento(sinais({ estado: 'arquivado' })))).toBe(M.arquivadoNaoMuda);
    expect(mensagem(decidirArquivamento(sinais({ permissoes: NENHUMA })))).toBe(M.semPermissaoParaArquivar);
    const ec = (estado: string) => sinais({
      estado: 'publicado', erroConhecido: true, permissoes: NENHUMA,
      problema: { visivel: true, numero: 'PRB0000001', estado, erroConhecidoPublicado: null },
    });
    expect(mensagem(decidirArquivamento(ec('em_analise')))).toBe(M.semPermissaoParaArquivarErroConhecido);
    expect(mensagem(decidirArquivamento(ec('fechado')))).toBe(M.semPermissaoParaArquivar);
    expect(mensagem(decidirArquivamento(ec('cancelado')))).toBe(M.semPermissaoParaArquivar);
  });

  test('visibilidade (RN-722, RN-723)', () => {
    expect(codigo(decidirVisibilidade(sinais(), 'interno', [], false))).toBe('ok');
    expect(codigo(decidirVisibilidade(sinais({ estado: 'arquivado' }), 'interno', [], false))).toBe('regra_violada');
    expect(mensagem(decidirVisibilidade(sinais({ estado: 'publicado', permissoes: { ...TODAS, publicar: false } }), 'portal', [1], false)))
      .toBe(M.semPermissaoParaPublicar);
    expect(mensagem(decidirVisibilidade(sinais({ estado: 'publicado', visibilidade: 'publico', permissoes: { ...TODAS, publicar: false } }),
      'portal', [1], false))).toBe(M.semPermissaoParaPublico);
    expect(mensagem(decidirVisibilidade(sinais(), 'portal', [], false))).toBe(M.portalObrigatorio);
    expect(mensagem(decidirVisibilidade(sinais(), 'portal', Array.from({ length: 21 }, (_, i) => i + 1), false))).toBe(M.portaisDemais);
    expect(mensagem(decidirVisibilidade(sinais({ permissoes: { ...TODAS, tornarPublico: false } }), 'publico', [1], true)))
      .toBe(M.semPermissaoParaPublico);
    expect(codigo(decidirVisibilidade(sinais(), 'publico', [1], false))).toBe('justificativa_obrigatoria');
    expect(codigo(decidirVisibilidade(sinais(), 'publico', [1], true))).toBe('ok');
    // Já público: mudar os portais não pede a confirmação de novo.
    expect(codigo(decidirVisibilidade(sinais({ visibilidade: 'publico' }), 'publico', [2], false))).toBe('ok');
  });

  test('restauração (RF-287)', () => {
    const pub = sinais({ estado: 'publicado', versaoPublicada: 3 });
    expect(codigo(decidirRestauracao(pub, 2))).toBe('ok');
    expect(mensagem(decidirRestauracao(sinais(), 1))).toBe(M.restaurarSoPublicado);
    expect(codigo(decidirRestauracao(pub, 0))).toBe('nao_encontrado');
    expect(codigo(decidirRestauracao(pub, 4))).toBe('nao_encontrado');
    expect(codigo(decidirRestauracao(sinais({ estado: 'publicado', versaoPublicada: null }), 1))).toBe('nao_encontrado');
    expect(codigo(decidirRestauracao({ ...pub, permissoes: NENHUMA }, 2))).toBe('sem_permissao');
  });

  test('vínculo (RN-728)', () => {
    expect(codigo(decidirVinculo('publicado', 'incidente'))).toBe('ok');
    expect(codigo(decidirVinculo('publicado', 'mudanca'))).toBe('entrada_invalida');
    expect(mensagem(decidirVinculo('rascunho', 'problema'))).toBe(M.vinculoSoPublicado);
  });
});

describe('campos do artigo (CT-K02)', () => {
  test('normalizar texto', () => {
    expect(normalizarTexto(undefined)).toBeNull();
    expect(normalizarTexto('\r\n x \r\n')).toBe('x');
  });
  test('palavras-chave', () => {
    expect(normalizarPalavrasChave([' A ', 'a'])).toEqual(['a']);
  });
  test('validar: válido, com os opcionais nulos', () => {
    const r = validarArtigo({ titulo: '  Wi-Fi  ', corpo: 'Passo' });
    expect(r).toEqual({ ok: true, valor: {
      titulo: 'Wi-Fi', corpo: 'Passo', resumo: null, categoriaId: null, servicoId: null, palavrasChave: [], erroConhecido: false,
      problemaId: null, sintomas: null, causa: null, contorno: null,
    } });
  });
  test('validar: cada recusa', () => {
    expect(mensagem(validarArtigo({ titulo: 'abc', corpo: 'x' }))).toBe(M.titulo);
    expect(mensagem(validarArtigo({ titulo: 'Título', corpo: ' ' }))).toBe(M.corpo);
    expect(mensagem(validarArtigo({ titulo: 'Título', corpo: 'x', resumo: 'r'.repeat(501) }))).toBe(M.resumo);
    expect(mensagem(validarArtigo({ titulo: 'Título', corpo: 'x', palavrasChave: ['a'.repeat(41)] }))).toBe(M.palavrasChave);
    expect(mensagem(validarArtigo({ titulo: 'Título', corpo: 'x', causa: 'c'.repeat(10_001) }))).toBe(M.campoDeErro);
    expect(mensagem(validarArtigo({ titulo: 'Título', corpo: 'x', erroConhecido: true }))).toBe(M.problemaObrigatorio);
  });
  test('validar: o problema só vale para erro conhecido', () => {
    const r = validarArtigo({ titulo: 'Título', corpo: 'x', problemaId: 7 });
    expect(r.ok && r.valor.problemaId).toBeNull();
    const e = validarArtigo({ titulo: 'Título', corpo: 'x', erroConhecido: true, problemaId: 7, sintomas: 'S' });
    expect(e.ok && e.valor).toMatchObject({ erroConhecido: true, problemaId: 7, sintomas: 'S' });
  });
});

describe('termo e referências (CT-K09, CT-K10)', () => {
  test('termo', () => {
    expect(termoValido(undefined, 2)).toBeNull();
    expect(termoValido(' vpn  caindo ', 3)).toBe('vpn caindo');
  });
  test('referências: número KB e caminho do portal, sem repetição, na ordem do texto', () => {
    const texto = 'Veja /portais/ti/artigos/vpn-desconecta e kb0000002, depois KB0000002 e /conhecimento/KB0000003.';
    expect(referenciasDeArtigo(texto)).toEqual(['vpn-desconecta', 'KB0000002', 'KB0000003']);
    expect(referenciasDeArtigo('nada aqui, KB123 é curto')).toEqual([]);
  });
});

describe('Markdown seguro (CT-K11, RF-K19)', () => {
  test('escapa todo HTML gravado, inclusive o que veio direto pela Data API', () => {
    const cru = '<script>alert(1)</script>\n<img src=x onerror=alert(1)>\n<a href="javascript:alert(1)">x</a>';
    const html = renderizarMarkdown(cru);
    expect(html).not.toMatch(/<script|<img|<a /);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(escaparHtml(`"'&`)).toBe('&quot;&#39;&amp;');
  });
  test('nulo e vazio', () => {
    expect(renderizarMarkdown(null)).toBe('');
    expect(renderizarMarkdown(undefined)).toBe('');
    expect(renderizarMarkdown('\n\n')).toBe('');
  });
  test('blocos', () => {
    const md = [
      '# Título', '#### Quarto', '##### não é título', '', 'linha 1', 'linha 2', '', '---', '- a', '* b', '1. um', '2) dois',
      '> citação', '> segunda', '```', '<b>código</b>', '```', '| A | B |', '|---|:---:|', '| 1 | **2** |', '| só uma |', 'fim',
    ].join('\r\n');
    expect(renderizarMarkdown(md).split('\n')).toEqual([
      '<h2>Título</h2>', '<h5>Quarto</h5>', '<p>##### não é título</p>', '<p>linha 1<br>linha 2</p>', '<hr>',
      '<ul><li>a</li><li>b</li></ul>', '<ol><li>um</li><li>dois</li></ol>',
      '<blockquote><p>citação<br>segunda</p></blockquote>', '<pre><code>&lt;b&gt;código&lt;/b&gt;</code></pre>',
      '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td><strong>2</strong></td></tr>'
        + '<tr><td>só uma</td><td></td></tr></tbody></table>',
      '<p>fim</p>',
    ]);
  });
  test('barra vertical na última linha não é tabela', () => {
    expect(renderizarMarkdown('a | b')).toBe('<p>a | b</p>');
    expect(renderizarMarkdown('a | b\nc')).toBe('<p>a | b<br>c</p>');
  });
  test('parágrafo para antes de outro bloco; cerca sem fim vai até o fim', () => {
    expect(renderizarMarkdown('texto\n- item')).toBe('<p>texto</p>\n<ul><li>item</li></ul>');
    expect(renderizarMarkdown('```\nsem fim')).toBe('<pre><code>sem fim</code></pre>');
  });
  test('em linha: código, ênfase, link e imagem', () => {
    expect(renderizarMarkdown('`<x>` **forte** *leve* `**não**`'))
      .toBe('<p><code>&lt;x&gt;</code> <strong>forte</strong> <em>leve</em> <code>**não**</code></p>');
    expect(renderizarMarkdown('[**Doc**](https://exemplo.invalid/a?b=1&c=2)'))
      .toBe('<p><a href="https://exemplo.invalid/a?b=1&amp;c=2" rel="noopener noreferrer nofollow"><strong>Doc</strong></a></p>');
    expect(renderizarMarkdown('[Interno](/conhecimento/KB0000001)')).toBe('<p><a href="/conhecimento/KB0000001">Interno</a></p>');
    expect(renderizarMarkdown('![tela](https://exemplo.invalid/t.png)'))
      .toBe('<p><img src="https://exemplo.invalid/t.png" alt="tela" loading="lazy"></p>');
  });
  test('URL perigosa sai só como texto', () => {
    expect(renderizarMarkdown('[x](javascript:alert(1))')).toBe('<p>x)</p>');
    expect(renderizarMarkdown('[x](//outro.invalid)')).toBe('<p>x</p>');
    expect(renderizarMarkdown('![y](http://exemplo.invalid/i.png)')).toBe('<p>y</p>');
    expect(renderizarMarkdown('[x](data:text/html,oi)')).toBe('<p>x</p>');
    expect(renderizarMarkdown('[x](nao é url)')).toBe('<p>[x](nao é url)</p>');
    expect(renderizarMarkdown('[x](sem-esquema)')).toBe('<p>x</p>');
  });
  test('aspas e marcador de uso privado não escapam do atributo', () => {
    const html = renderizarMarkdown('[a](https://exemplo.invalid/"onmouseover=alert(1)) 0 *x*');
    expect(html).not.toContain('"onmouseover');
    expect(html).toContain('href="https://exemplo.invalid/%22onmouseover=alert(1"');
    expect(html).not.toContain('');
  });
  test('urlSegura', () => {
    expect(urlSegura('mailto:suporte\u0040exemplo.invalid', false)).toBe('mailto:suporte\u0040exemplo.invalid');
    expect(urlSegura('mailto:x\u0040exemplo.invalid', true)).toBeNull();
    expect(urlSegura('/a', true)).toBe('/a');
  });
  // CT-O06 (spec 0025, G0025-05 e RF-O14)
  test.each([
    '/\\host/x', '/%5Chost/x', '/%5chost/x', '/a\\b', '/a\tb', '/a\u0000b', 'https://exemplo.invalid/a\\b', '//host/x', '', 'https://[',
  ])('urlSegura recusa %j em imagem e em link', (url) => {
    expect(urlSegura(url, true)).toBeNull();
    expect(urlSegura(url, false)).toBeNull();
  });
  test('urlSegura: interno sai pelo caminho normalizado da origem fixa', () => {
    expect(urlSegura('/conhecimento/../portais/x?a=1#b', false)).toBe('/portais/x?a=1#b');
    expect(urlSegura('/a/./b', true)).toBe('/a/b');
    expect(urlSegura('https://interno.feedsm.invalid/a', false)).toBe('https://interno.feedsm.invalid/a');
  });
  // R0220-01: o caminho normalizado que começa por `//` é outro site.
  const SAEM_DA_ORIGEM = [
    '/.//evil.example/login', '/..//evil.example/p.png', '/%2e//evil.example/x', '/%2E%2E//evil.example/x',
    '/a/..//evil.example/x', '/./..//evil.example/x', '//interno.feedsm.invalid//evil.example/x', '/.//',
  ];
  test.each(SAEM_DA_ORIGEM)('urlSegura recusa %j, que normaliza para duas barras', (url) => {
    expect(urlSegura(url, true)).toBeNull();
    expect(urlSegura(url, false)).toBeNull();
  });
  test.each([
    ['o padrão do atendente', {}],
    ['o do portal', { imagensExternas: 'link', origemDeImagens: 'https://projeto.supabase.invalid' } as const],
  ])('caminho com duas barras vira texto no link e na imagem, com %s', (_, opcoes) => {
    for (const url of SAEM_DA_ORIGEM) {
      expect(renderizarMarkdown(`[a](${url})`, opcoes)).toBe('<p>a</p>');
      expect(renderizarMarkdown(`![x](${url})`, opcoes)).toBe('<p>x</p>');
      expect(renderizarMarkdown(`| t |\n| --- |\n| [a](${url}) ![x](${url}) |`, opcoes)).not.toMatch(/href=|src=/);
    }
  });
  test('o link de fora continua com o rel, e a barra dupla no meio do caminho fica', () => {
    expect(renderizarMarkdown('[a](https://exemplo.invalid/x)', { imagensExternas: 'link' }))
      .toBe('<p><a href="https://exemplo.invalid/x" rel="noopener noreferrer nofollow">a</a></p>');
    expect(urlSegura('/a//b?c=//d#//e', false)).toBe('/a//b?c=//d#//e');
  });
  test('barra invertida vira texto no link e na imagem', () => {
    expect(renderizarMarkdown('[x](/\\host/x)')).toBe('<p>x</p>');
    expect(renderizarMarkdown('![y](/%5Chost/y.png)')).toBe('<p>y</p>');
    expect(renderizarMarkdown('![y](/%5chost/y.png)', { imagensExternas: 'link' })).toBe('<p>y</p>');
  });
  test('imagensExternas: link troca só a imagem de outra origem', () => {
    const opcoes = { imagensExternas: 'link', origemDeImagens: 'https://projeto.supabase.invalid' } as const;
    expect(renderizarMarkdown('![tela](https://exemplo.invalid/t.png)', opcoes))
      .toBe('<p><a href="https://exemplo.invalid/t.png" rel="noopener noreferrer nofollow">Imagem: tela</a></p>');
    expect(renderizarMarkdown('![](https://exemplo.invalid/t.png)', opcoes))
      .toBe('<p><a href="https://exemplo.invalid/t.png" rel="noopener noreferrer nofollow">Imagem</a></p>');
    expect(renderizarMarkdown('![<b>](https://exemplo.invalid/t.png)', opcoes)).toContain('Imagem: &lt;b&gt;</a>');
    expect(renderizarMarkdown('![i](/imagens/a.png)', opcoes)).toBe('<p><img src="/imagens/a.png" alt="i" loading="lazy"></p>');
    expect(renderizarMarkdown('![s](https://projeto.supabase.invalid/storage/v1/a.png)', opcoes))
      .toBe('<p><img src="https://projeto.supabase.invalid/storage/v1/a.png" alt="s" loading="lazy"></p>');
    expect(renderizarMarkdown('![s](https://projeto.supabase.invalid/a.png)', { imagensExternas: 'link' }))
      .toContain('Imagem: s</a>');
    expect(renderizarMarkdown('| a |\n| --- |\n| ![t](https://exemplo.invalid/t.png) |', opcoes)).toContain('Imagem: t</a>');
  });
  test('sem opções, o padrão antigo não muda', () => {
    expect(renderizarMarkdown('![tela](https://exemplo.invalid/t.png)'))
      .toBe(renderizarMarkdown('![tela](https://exemplo.invalid/t.png)', { imagensExternas: 'img' }));
    expect(renderizarMarkdown('![tela](https://exemplo.invalid/t.png)')).toContain('<img src="https://exemplo.invalid/t.png"');
  });
});

describe('comparação de versões (RF-287)', () => {
  test('iguais, incluídas e removidas, com as pontas iguais fora do cálculo', () => {
    expect(compararTextos('a\nb\nc\nd', 'a\nx\nc\nd\ne')).toEqual({ grande: false, linhas: [
      { tipo: 'igual', texto: 'a' }, { tipo: 'removida', texto: 'b' }, { tipo: 'incluida', texto: 'x' },
      { tipo: 'igual', texto: 'c' }, { tipo: 'igual', texto: 'd' }, { tipo: 'incluida', texto: 'e' },
    ] });
  });
  test('vazio e nulo', () => {
    expect(compararTextos(null, undefined)).toEqual({ grande: false, linhas: [] });
    expect(compararTextos('', 'a\r\nb')).toEqual({ grande: false, linhas: [{ tipo: 'incluida', texto: 'a' }, { tipo: 'incluida', texto: 'b' }] });
    expect(compararTextos('a', '')).toEqual({ grande: false, linhas: [{ tipo: 'removida', texto: 'a' }] });
  });
  test('meio comum dentro da diferença', () => {
    const r = compararTextos('x\nm\ny', 'z\nm\nw');
    expect(r.grande === false && r.linhas.map((l) => l.tipo)).toEqual(['removida', 'incluida', 'igual', 'removida', 'incluida']);
  });
  test('fim comum fora do cálculo', () => {
    const r = compararTextos('a\nb\nfim', 'a\nc\nfim');
    expect(r.grande === false && r.linhas.map((l) => l.tipo)).toEqual(['igual', 'removida', 'incluida', 'igual']);
  });
  test('acima do teto não compara', () => {
    const lado = Math.ceil(Math.sqrt(TETO_DA_COMPARACAO)) + 1;
    const a = Array.from({ length: lado }, (_, i) => `a${i}`).join('\n');
    const b = Array.from({ length: lado }, (_, i) => `b${i}`).join('\n');
    expect(compararTextos(a, b)).toEqual({ grande: true });
  });
});

describe('entradas (CT-K12)', () => {
  test('número do artigo', () => {
    expect(NumeroDeArtigo.parse(' kb0000001 ')).toBe('KB0000001');
    expect(NumeroDeArtigo.safeParse('KB1').success).toBe(false);
  });
  test('criar: caixas, listas e opcionais', () => {
    const r = EsquemaCriarArtigo.parse({ titulo: 'Título', corpo: 'x', resumo: '', palavrasChave: 'vpn, rede', erroConhecido: 'on', problemaId: '3' });
    expect(r).toMatchObject({ resumo: null, palavrasChave: ['vpn', ' rede'], erroConhecido: true, problemaId: 3, categoriaId: null });
    expect(EsquemaCriarArtigo.parse({ titulo: 'T', corpo: 'x', palavrasChave: ['a'] }).palavrasChave).toEqual(['a']);
    expect(EsquemaCriarArtigo.parse({ titulo: 'T', corpo: 'x' }).palavrasChave).toEqual([]);
    expect(EsquemaCriarArtigo.safeParse({ titulo: 'T', corpo: 'x', palavrasChave: 5 }).success).toBe(false);
  });
  test('visibilidade: portais em lista, sem repetição', () => {
    expect(EsquemaDefinirVisibilidade.parse({ numero: 'KB0000001', versao: '2', visibilidade: 'portal', portais: '1, 2,1,' }).portais).toEqual([1, 2]);
    expect(EsquemaDefinirVisibilidade.parse({ numero: 'KB0000001', versao: '2', visibilidade: 'interno', portais: [3] }).portais).toEqual([3]);
    expect(EsquemaDefinirVisibilidade.parse({ numero: 'KB0000001', versao: '2', visibilidade: 'interno' }).portais).toEqual([]);
    expect(EsquemaDefinirVisibilidade.safeParse({ numero: 'KB0000001', versao: '2', visibilidade: 'portal', portais: 7 }).success).toBe(false);
    expect(EsquemaDefinirVisibilidade.safeParse({ numero: 'KB0000001', versao: '2', visibilidade: 'aberto' }).success).toBe(false);
  });
  test('categoria: ativo por padrão, inativa só com false', () => {
    expect(EsquemaSalvarCategoria.parse({ nome: 'Rede' })).toMatchObject({ id: null, ativo: true, ordem: 0, portais: [] });
    expect(EsquemaSalvarCategoria.parse({ nome: 'Rede', ativo: 'false', icone: 'wifi' })).toMatchObject({ ativo: false, icone: 'wifi' });
    expect(EsquemaSalvarCategoria.safeParse({ nome: 'Rede', icone: '<x>' }).success).toBe(false);
  });
  test('filtros: erro conhecido de três valores e página', () => {
    expect(EsquemaListarArtigos.parse({}).erroConhecido).toBeNull();
    expect(EsquemaListarArtigos.parse({ erroConhecido: 'true' }).erroConhecido).toBe(true);
    expect(EsquemaListarArtigos.parse({ erroConhecido: 'false', pagina: '3' })).toMatchObject({ erroConhecido: false, pagina: 3 });
    expect(EsquemaListarArtigos.parse({ erroConhecido: true }).erroConhecido).toBe(true);
    expect(EsquemaListarArtigos.parse({ erroConhecido: false }).erroConhecido).toBe(false);
    expect(EsquemaBuscarNoPortal.parse({ portalId: '1' })).toMatchObject({ termo: null, pagina: 1 });
    expect(EsquemaSugerirArtigos.safeParse({}).success).toBe(false);
  });
});
