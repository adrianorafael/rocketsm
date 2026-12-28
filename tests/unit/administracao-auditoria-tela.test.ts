/**
 * TELA-235 (spec 0034, entrega B): a tabela e o detalhe desenhados no
 * servidor. Links sem pré-busca, antes e depois lado a lado com os campos
 * que mudaram primeiro, a carga mascarada sem conteúdo, e "não encontrado"
 * para o evento que não se vê.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { DetalheDoEvento, TabelaDaTrilha } from '@/components/administracao/auditoria/tabela-da-trilha';

const LINHA = {
  id: 9, criado_em: '2026-12-27T10:00:00+00:00', autor: null, ator_tipo: 'sistema', tabela: 'perfis',
  operacao: 'UPDATE', acao: null, alvo: 'Bruno Alves', canal: 'app', ip: null, demonstracao: true,
};

describe('tabela', () => {
  test('linha com link do evento, sistema, demonstração e a linha aberta marcada', () => {
    const html = renderToStaticMarkup(createElement(TabelaDaTrilha, { linhas: [LINHA, { ...LINHA, id: 8, demonstracao: false, ip: '192.0.2.1' }], endereco: (l) => `/a?evento=${l.id}`, aberto: 9 }));
    expect(html).toContain('href="/a?evento=9#detalhe-do-evento"');
    expect(html).toContain('Sistema');
    expect(html).toContain('Demonstração');
    expect(html).toContain('Alteração: Perfil de pessoa');
    expect(html).toContain('192.0.2.1');
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
  });
});

describe('detalhe', () => {
  test('evento que não se vê', () => {
    expect(renderToStaticMarkup(createElement(DetalheDoEvento, { evento: null, fechar: '/a' }))).toContain('Evento não encontrado');
  });
  test('campos que mudaram primeiro, os outros em ordem', () => {
    const html = renderToStaticMarkup(createElement(DetalheDoEvento, {
      evento: { ...LINHA, antes: { nome: 'Bruno', ativo: true, z: 1 }, depois: { nome: 'Bruno Alves', ativo: true, a: null }, campos: ['nome', 'sumiu'] }, fechar: '/a',
    }));
    const ordem = ['row">nome', 'row">a<', 'row">ativo<', 'row">z<'].map((c) => html.indexOf(c));
    expect(ordem.every((p, i) => p > 0 && (i === 0 || p > (ordem[i - 1] ?? -1)))).toBe(true);
    expect(html.match(/Mudou/g)).toHaveLength(1);
    expect(html).toContain('vazio');
  });
  test('carga mascarada não mostra campos; evento sem carga também não', () => {
    const mascarado = renderToStaticMarkup(createElement(DetalheDoEvento, { evento: { ...LINHA, antes: null, depois: { lgpd: 'mascarado' }, campos: [] }, fechar: '/a' }));
    expect(mascarado).toContain('ocultado pela política de privacidade');
    expect(mascarado).not.toContain('Antes e depois');
    const vazio = renderToStaticMarkup(createElement(DetalheDoEvento, { evento: { ...LINHA, antes: null, depois: null, campos: [] }, fechar: '/a' }));
    expect(vazio).not.toContain('Antes e depois');
    expect(vazio).not.toContain('ocultado');
  });
});
