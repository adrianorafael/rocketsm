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

  test('rotas de pessoas da administração: com pasta, valor codificado, /administracao com tela desde a spec 0031 (CT-D01, RF-M03)', () => {
    const caminhos = caminhosDoApp();
    for (const nome of [
      'administracao', 'administracao.usuarios', 'administracao.usuarios.convidar', 'administracao.usuario', 'administracao.grupos',
      'administracao.grupos.novo', 'administracao.grupo', 'administracao.papeis', 'administracao.estrutura', 'administracao.categorias',
      'administracao.servicos',
      'administracao.notificacoes', 'administracao.notificacoes.regras', 'administracao.notificacoes.modelos', 'administracao.notificacoes.entregas',
    ] as const) {
      expect(caminhos.has(ROTAS[nome]), nome).toBe(true);
      expect(ROTAS_SEM_TELA.has(nome), nome).toBe(false);
    }
    expect(rota('administracao.usuario', { usuario: '00000000-0000-4000-8000-000000000010' })).toBe('/administracao/usuarios/00000000-0000-4000-8000-000000000010');
    expect(rota('administracao.usuario', { usuario: 'a/b?c#d' })).toBe('/administracao/usuarios/a%2Fb%3Fc%23d');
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

  test('recusa o que só vira outro site depois de normalizado (revisão da 0018, achados 1 e 13)', async () => {
    const { destinoDeVolta } = await import('@/lib/rotas');
    for (const ataque of [
      '/.//evil.example', '/a/..//evil.example', '/%2e%2e//evil.example', '/a/.%2e//evil.example', '/..///evil.example',
      '/./\\evil.example', '/%2F%2Fevil.example', '/%2f%2fevil.example', '%2F%2Fevil.example', '/%5Cevil.example', '/x/%5c%5cevil',
      '/.//evil.example/x?voltar=1', '/..//', '/.', '/%2e/', '/\u0085evil', '/x\u009b',
      '/entrar/', '/entrar//', '/recuperar-acesso/', '/confirmar-acesso/?code=x',
    ]) {
      expect(destinoDeVolta(ataque), ataque).toBeNull();
    }
  });

  test('unicode não vira barra: o caminho sai codificado e interno', async () => {
    const { destinoDeVolta } = await import('@/lib/rotas');
    expect(destinoDeVolta('/\uFF0F\uFF0Fevil.example')).toBe('/%EF%BC%8F%EF%BC%8Fevil.example');
    expect(destinoDeVolta('/\u3000/evil.example')).toBe('/%E3%80%80/evil.example');
    expect(destinoDeVolta('/portais/ti/sa\u00fade')).toBe('/portais/ti/sa%C3%BAde');
  });

  test('é idempotente: aplicar de novo não muda o resultado', async () => {
    const { destinoDeVolta } = await import('@/lib/rotas');
    for (const valor of [
      '/portais/ti/carrinho', '/portais/ti/./x/../carrinho#ancora', '/portais/ti?a=1&b=%2F', '/.//evil.example',
      '/a/..//evil.example', '/\uFF0Fx', '/redefinir-senha', '/trocar-senha?voltar=%2F.%2F%2Fevil.example', // scan-secrets:allow (caminhos de tela, não credencial)
    ]) {
      const uma = destinoDeVolta(valor);
      expect(destinoDeVolta(uma ?? undefined), valor).toBe(uma);
      if (uma !== null) expect(uma.startsWith('//'), valor).toBe(false);
    }
  });

  test('destinoOuInicio cai no início com qualquer volta recusada', async () => {
    const { destinoOuInicio } = await import('@/lib/rotas');
    expect(destinoOuInicio('/portais/ti')).toBe('/portais/ti');
    expect(destinoOuInicio('/.//evil.example')).toBe('/');
    expect(destinoOuInicio(null)).toBe('/');
  });

  test('comVoltar acrescenta a volta codificada só quando há volta', async () => {
    const { comVoltar } = await import('@/lib/rotas');
    expect(comVoltar('/entrar', '/portais/ti?a=1&b=2')).toBe('/entrar?voltar=%2Fportais%2Fti%3Fa%3D1%26b%3D2');
    expect(comVoltar('/entrar', null)).toBe('/entrar');
  });
});

describe('rotas do portal da spec 0025 (CT-O01)', () => {
  test('busca, relato, base e artigo: com pasta, fora de ROTAS_SEM_TELA, valor codificado', () => {
    const caminhos = caminhosDoApp();
    for (const nome of ['portal.buscar', 'portal.relatar-problema', 'portal.artigos', 'portal.artigo'] as const) {
      expect(caminhos.has(ROTAS[nome]), nome).toBe(true);
      expect(ROTAS_SEM_TELA.has(nome), nome).toBe(false);
    }
    expect(rota('portal.buscar', { portal: 'ti' })).toBe('/portais/ti/buscar');
    expect(rota('portal.relatar-problema', { portal: 'ti' })).toBe('/portais/ti/relatar-problema');
    expect(rota('portal.artigos', { portal: 'ti' })).toBe('/portais/ti/artigos');
    expect(rota('portal.artigo', { portal: 'ti', artigo: 'vpn/../x' })).toBe('/portais/ti/artigos/vpn%2F..%2Fx');
  });
});
