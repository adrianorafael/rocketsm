/**
 * Spec 0030, fase B: o domínio da conta (CT-CP02, CT-CP03 e a regra da
 * guarda, CT-CP08).
 */
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';

vi.mock('server-only', () => ({}));
beforeAll(() => aplicarAmbiente(vi.stubEnv));
import { NAVEGADORES, SISTEMAS, navegadorDo, redeTruncada, sistemaDo } from '@/lib/dominio/conta/acesso';
import { guardaDaConta } from '@/lib/dominio/conta/guarda';

const WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

describe('navegador e sistema (CT-CP02)', () => {
  test.each([
    [WIN, 'Chrome', 'Windows'],
    [`${WIN} Edg/130.0`, 'Edge', 'Windows'],
    [`${WIN} OPR/115.0`, 'Opera', 'Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 14_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15', 'Safari', 'macOS'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1', 'Safari', 'iOS'],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1', 'Chrome', 'iOS'],
    ['Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/115.0 Mobile Safari/537.36', 'Samsung Internet', 'Android'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0', 'Firefox', 'Linux'],
    ['Mozilla/5.0 (X11; CrOS x86_64 1.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', 'Chrome', 'ChromeOS'],
    ['curl/8.0', 'Outro', 'Outro'],
    ['<script>alert(1)</script>', 'Outro', 'Outro'],
    [`${'x'.repeat(600)} Firefox/1 Linux`, 'Outro', 'Outro'],
    ['', 'Outro', 'Outro'],
  ])('%s', (agente, navegador, sistema) => {
    expect(navegadorDo(agente)).toBe(navegador);
    expect(sistemaDo(agente)).toBe(sistema);
  });

  test('sem cabeçalho: Outro; as categorias são de listas fechadas', () => {
    expect([navegadorDo(null), sistemaDo(null)]).toEqual(['Outro', 'Outro']);
    expect(NAVEGADORES).toContain('Outro');
    expect(SISTEMAS).toContain('Outro');
  });
});

describe('rede aproximada (CT-CP03)', () => {
  // scan-secrets:allow (faixas de documentação)
  test.each([
    ['203.0.113.77', '203.0.113.0/24'], // scan-secrets:allow (faixa de documentação)
    ['2001:db8:12:3456:7890::1', '2001:db8:12::/48'], // scan-secrets:allow (faixa de documentação)
    ['::ffff:203.0.113.77', '203.0.113.0/24'], // scan-secrets:allow (faixa de documentação)
    ['::203.0.113.77', '203.0.113.0/24'], // scan-secrets:allow (faixa de documentação)
    ['64:ff9b::203.0.113.77', '203.0.113.0/24'], // scan-secrets:allow (faixa de documentação)
    ['2002:cb00:714d::1', '203.0.113.0/24'], // scan-secrets:allow (faixa de documentação)
    ['64:ff9b:0:1::1', null],
    ['0:0:0:1::1', null],
    ['fe80::1%eth0', null],
    ['nao-e-ip', null],
    ['999.1.1.1', null],
  ])('%s', (ip, rede) => {
    expect(redeTruncada(ip)).toBe(rede);
  });

  test('sem IP: nulo', () => expect(redeTruncada(null)).toBeNull());
});

describe('guarda da conta (E3)', () => {
  const agora = 1_000_000;
  test('sem fator verificado segue, em qualquer nível', () => {
    expect(guardaDaConta({ aal: 'aal1', segundoFatorEm: null }, 0, agora)).toBe('seguir');
  });
  test('com fator: aal2 e o totp há até 540 s', () => {
    expect(guardaDaConta({ aal: 'aal2', segundoFatorEm: agora - 540 }, 1, agora)).toBe('seguir');
    expect(guardaDaConta({ aal: 'aal2', segundoFatorEm: agora - 541 }, 1, agora)).toBe('codigo');
    expect(guardaDaConta({ aal: 'aal1', segundoFatorEm: agora }, 1, agora)).toBe('codigo');
    expect(guardaDaConta({ aal: 'aal2', segundoFatorEm: null }, 2, agora)).toBe('codigo');
  });
});

describe('repositórios da conexão direta (spec 0030)', () => {
  test('o acesso vai parametrizado para privado.registrar_acesso e a limpeza devolve a contagem', async () => {
    const chamadas: { texto: string; valores: unknown[] }[] = [];
    const sql = <T>(partes: TemplateStringsArray, ...valores: unknown[]) => {
      chamadas.push({ texto: partes.join('?'), valores });
      return Promise.resolve([{ r: 7 }] as T);
    };
    const { criarRepositorioAcessos } = await import('@/lib/dados/acessos');
    await criarRepositorioAcessos(sql).registrar({ usuarioId: 'u', sessaoId: 's', navegador: 'Outro', sistema: 'Outro', rede: null });
    const { criarRepositorioRetencao } = await import('@/lib/dados/retencao');
    expect(await criarRepositorioRetencao(sql).limparAcessosVencidos()).toBe(7);
    expect(await criarRepositorioRetencao(<T>() => Promise.resolve([] as T)).limparAcessosVencidos()).toBe(0);
    expect(chamadas[0]!.texto).toContain('privado.registrar_acesso(?, ?, ?, ?, ?::cidr)');
    expect(chamadas[0]!.valores).toEqual(['u', 's', 'Outro', 'Outro', null]);
    expect(chamadas[1]!.texto).toContain('privado.limpar_acessos_vencidos()');
  });
});
