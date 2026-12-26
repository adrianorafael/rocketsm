// Limite de taxa no Postgres e IP do cliente (spec 0003: RF-A13 e RF-A14;
// CT-A25 a CT-A28; CTRL-009, PEND-021, SD-137). Aqui, a chave, a fronteira
// e a parametrização, com executor falso. Desde a 0.18.1 a contagem é a
// função privado.reservar_tentativa_de_limite, provada no banco por
// qa/banco/entrada.sql (ENT01 e ENT02, a corrida em duas conexões); o
// qa/banco/autenticacao.sql prova a tabela fechada e o check de 200
// caracteres.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { chaveDoIp, ipDoCliente } from '@/lib/seguranca/ip';

vi.mock('server-only', () => ({}));

let limite: typeof import('@/lib/dados/limite');
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  limite = await import('@/lib/dados/limite');
});

/**
 * Executor falso: guarda o texto e os valores e simula a tabela por chave
 * (ids por chave). A reserva imita `privado.reservar_tentativa_de_limite`:
 * conta a janela mais esta; grava se cabe ou se conta o excedente.
 */
function criarSqlFalso(opcoes: { falhar?: boolean; resposta?: unknown[] } = {}) {
  const tabela = new Map<string, string[]>();
  const consultas: { texto: string; valores: unknown[] }[] = [];
  let proximo = 0;
  const sql = (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = partes.join('$');
    consultas.push({ texto, valores });
    if (opcoes.falhar) return Promise.reject(new Error('connect ECONNREFUSED segredo@host'));
    if (opcoes.resposta) return Promise.resolve(opcoes.resposta);
    if (texto.includes('privado.reservar_tentativa_de_limite')) {
      const [chave, , maximo, contaExcedente] = valores as [string, number, number, boolean];
      const ids = tabela.get(chave) ?? [];
      const total = ids.length + 1;
      const cabe = total <= maximo;
      let reserva: string | null = null;
      if (cabe || contaExcedente) {
        reserva = String(++proximo);
        tabela.set(chave, [...ids, reserva]);
      }
      return Promise.resolve([{ reserva, total, cabe }]);
    }
    if (texto.includes('delete from public.eventos_limite where id')) {
      const [reserva, chave] = valores as [string, string];
      tabela.set(chave, (tabela.get(chave) ?? []).filter((id) => id !== reserva));
      return Promise.resolve([]);
    }
    if (texto.includes('delete from public.eventos_limite')) tabela.delete(String(valores[0]));
    if (texto.includes('select count(*)::int as total')) return Promise.resolve([{ total: tabela.get(String(valores[0]))?.length ?? 0 }]);
    return Promise.resolve([]);
  };
  return { sql: sql as unknown as import('@/lib/dados/limite').ExecutorSql, tabela, consultas };
}

describe('chave de limite', () => {
  test('prefixo, minúsculas e espaços aparados (CT-A25)', () => {
    expect(limite.chaveDeLimite('login', '  Ana@Exemplo.COM.br ')).toBe('login:ana@exemplo.com.br');
    expect(limite.chaveDeLimite('recuperar_ip', '2001:DB8::1')).toBe('recuperar_ip:2001:db8::1');
  });

  test('chave longa vira hash, cabe em 200 e não mistura valores diferentes (CT-A25)', () => {
    const a = limite.chaveDeLimite('login', `${'a'.repeat(250)}@x.com`);
    const b = limite.chaveDeLimite('login', `${'a'.repeat(250)}@y.com`);
    expect(a).toMatch(/^login:h:[0-9a-f]{64}$/);
    expect(a.length).toBeLessThanOrEqual(limite.TAMANHO_MAXIMO_DA_CHAVE);
    expect(a).not.toBe(b);
  });
});

describe('limitador', () => {
  test('login: 5 passam, a sexta é recusada, e zerar libera de novo (CT-A26)', async () => {
    const { sql } = criarSqlFalso();
    const l = limite.criarLimitador(sql);
    const resultados = [];
    for (let i = 0; i < 6; i++) resultados.push(await l.permitir(LIMITES.login, 'ana@exemplo.com.br'));
    expect(resultados).toEqual([true, true, true, true, true, false]);
    expect(await l.permitir(LIMITES.login, 'outra@exemplo.com.br')).toBe(true);
    await l.zerar(LIMITES.login, 'ANA@exemplo.com.br');
    expect(await l.permitir(LIMITES.login, 'ana@exemplo.com.br')).toBe(true);
  });

  test('bloqueado só lê: conta as falhas registradas e não gasta o balde (CT-A27)', async () => {
    const { sql, tabela } = criarSqlFalso();
    const l = limite.criarLimitador(sql);
    const regra = { prefixo: 'falha', maximo: 2, janelaSegundos: 60 };
    expect(await l.bloqueado(regra, '203.0.113.7')).toBe(false);
    expect(tabela.size).toBe(0);
    await l.permitir(regra, '203.0.113.7');
    expect(await l.bloqueado(regra, '203.0.113.7')).toBe(false);
    await l.permitir(regra, '203.0.113.7');
    expect(await l.bloqueado(regra, '203.0.113.7')).toBe(true);
    const falho = limite.criarLimitador(criarSqlFalso({ falhar: true }).sql);
    await expect(falho.bloqueado(regra, 'x')).rejects.toBeInstanceOf(FalhaDeDependencia);
    const vazio = limite.criarLimitador((() => Promise.resolve([])) as unknown as import('@/lib/dados/limite').ExecutorSql);
    await expect(vazio.bloqueado(regra, 'x')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('assentadas só lê, com a chave, a janela e a idade como parâmetros (spec 0022, CT-J13)', async () => {
    const { sql, tabela, consultas } = criarSqlFalso();
    const l = limite.criarLimitador(sql);
    const regra = { prefixo: 'integracao_falha_ip', maximo: 20, janelaSegundos: 300 };
    await l.permitir(regra, '203.0.113.7');
    const antes = tabela.get('integracao_falha_ip:203.0.113.7')?.length;
    expect(await l.assentadas(regra, '203.0.113.7', 30)).toBe(1);
    expect(tabela.get('integracao_falha_ip:203.0.113.7')?.length).toBe(antes);
    const consulta = consultas.at(-1)!;
    expect(consulta.texto).toContain('criado_em <= now() - make_interval(secs => $)');
    expect(consulta.valores).toEqual(['integracao_falha_ip:203.0.113.7', 300, 30]);
    const falho = limite.criarLimitador(criarSqlFalso({ falhar: true }).sql);
    await expect(falho.assentadas(regra, 'x', 30)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('55P03 do banco chega à integração na cause da FalhaDeDependencia, com o código intacto (spec 0022, CT-J14)', async () => {
    // A rota reconhece a trava ocupada pelo `code` do erro ou da `cause`
    // (`ehTravaDoLimiteOcupada`, lib/casos-de-uso/integracoes/comum.ts).
    const travado = (() =>
      Promise.reject(Object.assign(new Error('canceling statement due to lock timeout'), { code: '55P03' }))) as unknown as import('@/lib/dados/limite').ExecutorSql;
    const regra = { prefixo: 'integracao_falha_ip', maximo: 20, janelaSegundos: 900 };
    const erro = await limite.criarLimitador(travado).reservar(regra, '203.0.113.7').catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(FalhaDeDependencia);
    expect(((erro as Error).cause as { code?: unknown }).code).toBe('55P03');
  });

  test('valores vão como parâmetros, nunca no texto do SQL (CT-A27)', async () => {
    const { sql, consultas } = criarSqlFalso();
    const malicioso = "x'); drop table public.auditoria; --";
    await limite.criarLimitador(sql).permitir(LIMITES.recuperar, malicioso);
    const [consulta] = consultas;
    expect(consulta!.texto).not.toContain('drop table');
    expect(consulta!.texto).toContain('privado.reservar_tentativa_de_limite');
    expect(consulta!.valores).toEqual([`recuperar:${malicioso}`, 3600, 3, true]);
  });

  test('reservar: só a que cabe grava; devolver apaga só a própria reserva (revisão da 0019, achado 2)', async () => {
    const { sql, tabela, consultas } = criarSqlFalso();
    const l = limite.criarLimitador(sql);
    const regra = { prefixo: 'r', maximo: 2, janelaSegundos: 60 };
    const a = await l.reservar(regra, 'x');
    const b = await l.reservar(regra, 'x');
    expect([a, b]).toEqual([{ cabe: true, reserva: '1' }, { cabe: true, reserva: '2' }]);
    expect(await l.reservar(regra, 'x')).toEqual({ cabe: false, reserva: null });
    expect(consultas.at(-1)!.valores).toEqual(['r:x', 60, 2, false]);
    expect(tabela.get('r:x')).toEqual(['1', '2']);
    await l.devolver(regra, 'X', '1');
    expect(consultas.at(-1)!.valores).toEqual(['1', 'r:x']);
    expect(tabela.get('r:x')).toEqual(['2']);
    expect(await l.reservar(regra, 'x')).toEqual({ cabe: true, reserva: '3' });
  });

  test('resposta fora do formato ou banco fora: FalhaDeDependencia; o total acima do máximo nunca cabe', async () => {
    const regra = { prefixo: 'r', maximo: 2, janelaSegundos: 60 };
    for (const resposta of [[], [{ reserva: null, total: 'x', cabe: true }], [{ reserva: null, total: 1, cabe: 'sim' }]]) {
      await expect(limite.criarLimitador(criarSqlFalso({ resposta }).sql).reservar(regra, 'x')).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
    expect(await limite.criarLimitador(criarSqlFalso({ resposta: [{ reserva: 7, total: 3, cabe: true }] }).sql).reservar(regra, 'x')).toEqual({ cabe: false, reserva: null });
    expect(await limite.criarLimitador(criarSqlFalso({ resposta: [{ reserva: 7, total: 1, cabe: true }] }).sql).reservar(regra, 'x')).toEqual({ cabe: true, reserva: '7' });
    await expect(limite.criarLimitador(criarSqlFalso({ falhar: true }).sql).devolver(regra, 'x', '1')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('a contagem e a gravação são um comando só, na função com a trava (nenhum count antes do insert)', () => {
    const fonte = readFileSync('lib/dados/limite.ts', 'utf8');
    expect(fonte).not.toMatch(/insert into public\.eventos_limite/);
    const migracao = readFileSync('supabase/migrations/20261218100300_cria_reserva_atomica_do_limite.sql', 'utf8');
    expect(migracao).toContain('pg_advisory_xact_lock');
  });

  test('banco fora do ar: FalhaDeDependencia, sem a mensagem do driver (CT-A27)', async () => {
    const l = limite.criarLimitador(criarSqlFalso({ falhar: true }).sql);
    await expect(l.permitir(LIMITES.login, 'ana@exemplo.com.br')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(l.zerar(LIMITES.login, 'ana@exemplo.com.br')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(l.permitir(LIMITES.login, 'ana@exemplo.com.br')).rejects.not.toThrow(/segredo/);
  });

  test('regras de CTRL-009 e SD-087 (CT-A27)', () => {
    expect(LIMITES).toEqual({
      login: { prefixo: 'login', maximo: 5, janelaSegundos: 900 },
      // Spec 0019, RF-G12 e RF-G13 (PEND-197).
      // Revisão da spec 0019, achados 3 e 6 (P-264 e P-266 propostas).
      loginFalhaIp: { prefixo: 'login_falha_ip', maximo: 100, janelaSegundos: 900 },
      segundoFator: { prefixo: 'segundo_fator', maximo: 10, janelaSegundos: 900 },
      segundoFatorDia: { prefixo: 'segundo_fator_dia', maximo: 50, janelaSegundos: 86400 },
      // Spec 0030, RF-CP20: a senha atual na troca.
      senhaAtual: { prefixo: 'senha_atual', maximo: 5, janelaSegundos: 900 },
      recuperar: { prefixo: 'recuperar', maximo: 3, janelaSegundos: 3600 },
      recuperarIp: { prefixo: 'recuperar_ip', maximo: 20, janelaSegundos: 3600 },
      saude: { prefixo: 'saude_ip', maximo: 300, janelaSegundos: 300 },
      tique: { prefixo: 'tique_ip', maximo: 30, janelaSegundos: 300 },
      apiLeitura: { prefixo: 'api_leitura', maximo: 120, janelaSegundos: 60 },
      apiEscrita: { prefixo: 'api_escrita', maximo: 60, janelaSegundos: 60 },
      integracaoFalhaIp: { prefixo: 'integracao_falha_ip', maximo: 20, janelaSegundos: 300 },
      webhook: { prefixo: 'webhook', maximo: 600, janelaSegundos: 60 },
      // Spec 0025, RF-O08 (decisão 6): sugestão de artigos por pessoa.
      sugestao: { prefixo: 'sugestao', maximo: 60, janelaSegundos: 60 },
      // Spec 0029, C7: a prévia do artigo.
      previaArtigo: { prefixo: 'previa_artigo', maximo: 20, janelaSegundos: 60 },
      // Spec 0024, P-503 (PEND-511): as escritas novas do console.
      escritaDoConsole: { prefixo: 'console_escrita', maximo: 60, janelaSegundos: 60 },
      // Spec 0028, entrega C (RN-772): o pedido em nome.
      pedidoBuscaDePessoas: { prefixo: 'pedido_pessoas', maximo: 30, janelaSegundos: 60 },
      pedidoItensDoSolicitante: { prefixo: 'pedido_itens', maximo: 60, janelaSegundos: 60 },
    });
  });

  test('nenhum contador em memória do processo (P15 da linha de base) (CT-A27)', () => {
    const fonte = readFileSync('lib/dados/limite.ts', 'utf8');
    expect(fonte).not.toMatch(/new Map|new Set|\{\s*\}\s*as Record/);
    expect(fonte).toContain('public.eventos_limite');
  });
});

describe('IP do cliente', () => {
  const h = (c: Record<string, string>) => new Headers(c);
  test('ordem x-vercel-forwarded-for, x-real-ip, x-forwarded-for; primeiro da lista (CT-A28)', () => {
    expect(ipDoCliente(h({ 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '192.0.2.10' }))).toBe('203.0.113.7');
    expect(ipDoCliente(h({ 'x-real-ip': '2001:db8::1', 'x-forwarded-for': '192.0.2.10' }))).toBe('2001:db8::1');
    expect(ipDoCliente(h({ 'x-forwarded-for': '198.51.100.2, 192.0.2.10' }))).toBe('198.51.100.2');
  });

  test('valor que não é IP é ignorado; sem cabeçalho, null (CT-A28)', () => {
    expect(ipDoCliente(h({ 'x-vercel-forwarded-for': "1.2.3.4'; drop", 'x-real-ip': '198.51.100.3' }))).toBe('198.51.100.3');
    expect(ipDoCliente(h({ 'x-forwarded-for': 'desconhecido' }))).toBeNull();
    expect(ipDoCliente(h({}))).toBeNull();
  });
});

describe('chave do IP no limite (revisão da 0019, achado 3)', () => {
  test('IPv4 como está; IPv6 pelo /64; IPv4 mapeado vira o IPv4; zona some; texto que não é IP volta em minúsculas', () => {
    expect(chaveDoIp('203.0.113.7')).toBe('203.0.113.7');
    expect(chaveDoIp('2001:db8:0:1::a')).toBe('2001:db8:0:1::/64');
    expect(chaveDoIp('2001:DB8:0:1:ffff:1:2:3')).toBe('2001:db8:0:1::/64');
    expect(chaveDoIp('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(chaveDoIp('::1')).toBe('0:0:0:0::/64');
    expect(chaveDoIp('::ffff:198.51.100.2')).toBe('198.51.100.2');
    expect(chaveDoIp('fe80::1%eth0')).toBe('fe80:0:0:0::/64');
    expect(chaveDoIp('Desconhecido')).toBe('desconhecido');
  });
});
