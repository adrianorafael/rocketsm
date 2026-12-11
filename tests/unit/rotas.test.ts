// lib/rotas.ts e as pastas de app/ (spec 0001: RF-F10; CT-028 a CT-030; SD-065, R15).
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { preencherModelo, rota, ROTAS, ROTAS_SEM_TELA, urlAbsoluta, type NomeDeRota } from '@/lib/rotas';

/** Caminhos de URL servidos por app/, ignorando grupos (pasta entre parênteses) e pastas privadas (_). */
function caminhosDoApp(pasta = 'app', url = ''): Map<string, string> {
  const achados = new Map<string, string>();
  for (const nome of readdirSync(pasta)) {
    const completo = join(pasta, nome);
    if (statSync(completo).isDirectory()) {
      if (nome.startsWith('_')) continue;
      const segmento = nome.startsWith('(') ? '' : `/${nome}`;
      for (const [k, v] of caminhosDoApp(completo, url + segmento)) achados.set(k, v);
    } else if (nome === 'page.tsx' || nome === 'route.ts') {
      achados.set(url || '/', completo);
    }
  }
  return achados;
}

describe('rota()', () => {
  test('rotas sem parâmetro (CT-028)', () => {
    expect(rota('manutencao')).toBe('/manutencao');
    expect(rota('entrar')).toBe('/entrar');
    expect(rota('aceitar-convite')).toBe('/aceitar-convite');
    expect(rota('api.saude')).toBe('/api/saude');
    expect(urlAbsoluta('https://seu-dominio.com.br', rota('manutencao'))).toBe('https://seu-dominio.com.br/manutencao');
  });

  test('preenche segmentos e codifica valores; recusa falta e sobra (CT-029)', () => {
    expect(preencherModelo('/incidentes/[numero]', { numero: 'INC0004512' })).toBe('/incidentes/INC0004512');
    expect(preencherModelo('/portais/[portal]/itens/[item]', { portal: 'central-de-ti', item: 'a/b?c' })).toBe('/portais/central-de-ti/itens/a%2Fb%3Fc');
    expect(() => preencherModelo('/incidentes/[numero]', {})).toThrow(/falta o parâmetro numero/);
    expect(() => preencherModelo('/incidentes/[numero]', { numero: 'x', extra: 'y' })).toThrow(/desconhecido extra/);
  });

  test('toda entrada aponta para uma pasta que existe; pastas em minúsculas, kebab-case, sem acento; nenhuma página sob /api (CT-030)', () => {
    const caminhos = caminhosDoApp();
    for (const [nome, modelo] of Object.entries(ROTAS) as [NomeDeRota, string][]) {
      // Tela pendente do design (P-050): não pode ter pasta ainda; com pasta, sai da lista.
      expect(caminhos.has(modelo), modelo).toBe(!ROTAS_SEM_TELA.has(nome));
    }
    for (const [url, arquivo] of caminhos) {
      for (const segmento of url.split('/').filter(Boolean)) {
        expect(segmento, url).toMatch(/^(\[[a-z][a-z0-9-]*\]|[a-z0-9]+(-[a-z0-9]+)*)$/);
      }
      if (url.startsWith('/api/')) expect(arquivo.endsWith('route.ts'), arquivo).toBe(true);
    }
  });
});

describe('endereço de volta depois de entrar (RF-004; spec 0018, RF-E06, CT-E01)', () => {
  test('aceita caminho interno com a busca, resolvido pelo URL', async () => {
    const { destinoDeVolta } = await import('@/lib/rotas');
    expect(destinoDeVolta('/portais/ti/carrinho')).toBe('/portais/ti/carrinho');
    expect(destinoDeVolta('/portais/ti/minhas-solicitacoes?filtro=todas')).toBe('/portais/ti/minhas-solicitacoes?filtro=todas');
    expect(destinoDeVolta('/portais/ti/./x/../carrinho#ancora')).toBe('/portais/ti/carrinho');
    expect(destinoDeVolta('/redefinir-senha')).toBe('/redefinir-senha');
    expect(destinoDeVolta('/'.padEnd(2000, 'a'))).toHaveLength(2000);
  });

  test('recusa o que levaria para fora, a tela de entrada, o início e o que não é texto', async () => {
    const { destinoDeVolta } = await import('@/lib/rotas');
    for (const ataque of [
      '//outro.exemplo', '/\\outro.exemplo', 'https://outro.exemplo/', 'javascript:alert(1)', 'portais/ti', '',
      '/portais\nti', '/portais\tti', '/x\u007f', '/'.padEnd(2001, 'a'),
      '/entrar', '/entrar?voltar=%2Fx', '/a/../entrar', '/%2e%2e/entrar', '/recuperar-acesso', '/confirmar-segundo-fator',
      '/configurar-segundo-fator', '/confirmar-acesso?code=x', '/', '/?a=1',
    ]) {
      expect(destinoDeVolta(ataque), ataque).toBeNull();
    }
    expect(destinoDeVolta(undefined)).toBeNull();
    expect(destinoDeVolta(['/portais/ti'])).toBeNull();
  });

  test('comVoltar acrescenta a volta codificada só quando há volta', async () => {
    const { comVoltar } = await import('@/lib/rotas');
    expect(comVoltar('/entrar', '/portais/ti?a=1&b=2')).toBe('/entrar?voltar=%2Fportais%2Fti%3Fa%3D1%26b%3D2');
    expect(comVoltar('/entrar', null)).toBe('/entrar');
  });
});
