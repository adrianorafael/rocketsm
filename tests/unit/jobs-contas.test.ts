// Etapa `contas` do tique e repositório da fila de contas (spec 0011:
// RF-U12; CT-U13; spec 0012: RF-V02, troca de e-mail e fatores). Repositório em memória com a semântica das funções de
// privado; as regras do SQL em si estão provadas em qa/banco/administracao.sql
// (ADM06 e ADM07).
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { criarFilasFalsas } from './jobs-filas-falsas';
import { LIMITES_DAS_CONTAS, processarContas, type PortaContasExterna } from '@/lib/casos-de-uso/jobs/contas';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import type { ConviteReservado, PedidoDeConta, RepositorioContas } from '@/lib/dados/contas';

vi.mock('server-only', () => ({}));
beforeAll(() => aplicarAmbiente(vi.stubEnv));

function contasFalsas() {
  const convites: (ConviteReservado & { estado: string; erro?: string })[] = [
    { id: 1, email: 'ana@exemplo.invalid', nome: 'Ana', modo: 'cadastro', usuarioId: null, tentativas: 0, estado: 'pendente' }, // scan-secrets:allow (fictício)
    { id: 2, email: 'bia@exemplo.invalid', nome: 'Bia', modo: 'convite', usuarioId: null, tentativas: 0, estado: 'pendente' }, // scan-secrets:allow (fictício)
  ];
  const pedidos: (PedidoDeConta & { estado: string; erro?: string })[] = [
    { id: 10, tipo: 'banir', usuarioId: 'u-1', emailAtual: null, novoEmail: null, tentativas: 0, estado: 'pendente' },
    { id: 11, tipo: 'desbanir', usuarioId: 'u-2', emailAtual: null, novoEmail: null, tentativas: 0, estado: 'pendente' },
  ];
  const reservas: [string, number, number][] = [];
  const repo: RepositorioContas = {
    async reservarConvites(lote, reserva) {
      reservas.push(['convites', lote, reserva]);
      return convites.filter((c) => c.estado === 'pendente').map((c) => ({ id: c.id, email: c.email, nome: c.nome, modo: c.modo, usuarioId: c.usuarioId, tentativas: c.tentativas }));
    },
    async concluirConvite(id, usuarioId) {
      Object.assign(convites.find((c) => c.id === id)!, { estado: 'enviado', usuarioId });
    },
    async falharConvite(id, erro) {
      const c = convites.find((x) => x.id === id)!;
      c.tentativas++;
      c.erro = erro;
    },
    async reservarPedidos(lote, reserva) {
      reservas.push(['pedidos', lote, reserva]);
      return pedidos.filter((p) => p.estado === 'pendente').map((p) => ({
        id: p.id, tipo: p.tipo, usuarioId: p.usuarioId, emailAtual: p.emailAtual, novoEmail: p.novoEmail, tentativas: p.tentativas,
      }));
    },
    async contaPorEmail() { return null; },
    async concluirPedido(id, ok, erro) {
      const p = pedidos.find((x) => x.id === id)!;
      if (ok) p.estado = 'concluida';
      else { p.tentativas++; p.erro = erro; }
      return true;
    },
  };
  return { repo, convites, pedidos, reservas };
}

function portaFalsa(falhas: { criar?: unknown; banir?: unknown } = {}) {
  const chamadas: string[] = [];
  const porta: PortaContasExterna = {
    async criarConta(p) {
      chamadas.push(`criar:${p.email}:${p.modo}`);
      if (falhas.criar && p.email.startsWith('bia')) throw falhas.criar;
      return `auth-${p.nome.toLowerCase()}`;
    },
    async banir(id) {
      chamadas.push(`banir:${id}`);
      if (falhas.banir) throw falhas.banir;
    },
    async desbanir(id) { chamadas.push(`desbanir:${id}`); },
    async trocarEmail(id, atual, novo) { chamadas.push(`trocar:${id}:${atual}:${novo}`); },
    async removerFatores(id) { chamadas.push(`fatores:${id}`); },
  };
  return { porta, chamadas };
}

describe('processarContas (CT-U13)', () => {
  test('sem a porta nada é reservado e os pedidos esperam', async () => {
    const c = contasFalsas();
    expect(await processarContas({ contas: c.repo, porta: null })).toEqual({ itens: 0, contagem: { situacao: 'sem_adaptador' } });
    expect(await processarContas({ contas: c.repo })).toEqual({ itens: 0, contagem: { situacao: 'sem_adaptador' } });
    expect(c.reservas).toEqual([]);
  });
  test('com a porta cria as contas, bane e desbane, e conclui cada linha', async () => {
    const c = contasFalsas();
    const p = portaFalsa();
    const r = await processarContas({ contas: c.repo, porta: p.porta });
    expect(r).toEqual({ itens: 4, contagem: { convites_ok: 2, convites_falha: 0, pedidos_ok: 2, pedidos_falha: 0 } });
    expect(p.chamadas).toEqual(['criar:ana@exemplo.invalid:cadastro', 'criar:bia@exemplo.invalid:convite', 'banir:u-1', 'desbanir:u-2']); // scan-secrets:allow (fictício)
    expect(c.convites.map((x) => [x.estado, x.usuarioId])).toEqual([['enviado', 'auth-ana'], ['enviado', 'auth-bia']]);
    expect(c.pedidos.every((x) => x.estado === 'concluida')).toBe(true);
    expect(c.reservas).toEqual([['convites', LIMITES_DAS_CONTAS.lote, LIMITES_DAS_CONTAS.reservaSeg], ['pedidos', 20, 120]]);
  });
  test('a falha numa linha conta tentativa com o código e não para as outras', async () => {
    const c = contasFalsas();
    const p = portaFalsa({ criar: Object.assign(new Error('x'), { code: 'email_exists' }), banir: new TypeError('rede') });
    const r = await processarContas({ contas: c.repo, porta: p.porta });
    expect(r).toEqual({ itens: 2, contagem: { convites_ok: 1, convites_falha: 1, pedidos_ok: 1, pedidos_falha: 1 } });
    expect(c.convites[1]).toMatchObject({ estado: 'pendente', tentativas: 1, erro: 'email_exists' });
    expect(c.pedidos[0]).toMatchObject({ estado: 'pendente', tentativas: 1, erro: 'TypeError' });
  });
  test('troca de e-mail e remoção de fatores (spec 0012); troca sem endereço falha como PedidoIncompleto', async () => {
    const c = contasFalsas();
    c.pedidos.push(
      { id: 12, tipo: 'trocar_email', usuarioId: 'u-3', emailAtual: 'a@x.invalid', novoEmail: 'b@x.invalid', tentativas: 0, estado: 'pendente' }, // scan-secrets:allow (fictício)
      { id: 13, tipo: 'remover_fatores', usuarioId: 'u-4', emailAtual: null, novoEmail: null, tentativas: 0, estado: 'pendente' },
      { id: 14, tipo: 'trocar_email', usuarioId: 'u-5', emailAtual: null, novoEmail: 'c@x.invalid', tentativas: 0, estado: 'pendente' }, // scan-secrets:allow (fictício)
    );
    const p = portaFalsa();
    const r = await processarContas({ contas: c.repo, porta: p.porta });
    expect(r.contagem).toMatchObject({ pedidos_ok: 4, pedidos_falha: 1 });
    expect(p.chamadas).toContain('trocar:u-3:a@x.invalid:b@x.invalid'); // scan-secrets:allow (fictício)
    expect(p.chamadas).toContain('fatores:u-4');
    expect(c.pedidos[4]).toMatchObject({ estado: 'pendente', tentativas: 1, erro: 'PedidoIncompleto' });
  });
  test('erro sem código nem classe vira desconhecido', async () => {
    const c = contasFalsas();
    const p = portaFalsa({ criar: 'texto' });
    await processarContas({ contas: c.repo, porta: p.porta });
    expect(c.convites[1]!.erro).toBe('desconhecido');
  });
});

describe('etapa contas no tique', () => {
  function tique(contas?: DependenciasTique['contas']) {
    const banco = criarFilasFalsas({ agora: Date.parse('2026-12-10T12:00:00Z') });
    const dep: DependenciasTique = {
      filas: banco.filas, email: null, plano: 'pro', agora: () => new Date('2026-12-10T12:00:00Z'),
      log: { info: () => undefined, erro: () => undefined }, ...(contas ? { contas } : {}),
    };
    return { banco, dep };
  }
  test('roda e grava a contagem; sem dependência fica desligada', async () => {
    const c = contasFalsas();
    const { dep } = tique({ contas: c.repo, porta: portaFalsa().porta });
    expect(await executarTique(dep)).toMatchObject({ status: 'ok', etapas: { contas: { resultado: 'ok', convites_ok: 2, pedidos_ok: 2 } } });
    expect(await executarTique(tique().dep)).toMatchObject({ etapas: { contas: { resultado: 'desligada' } } });
  });
  test('erro do banco na etapa deixa o tique parcial', async () => {
    const c = contasFalsas();
    c.repo.reservarConvites = async () => { throw Object.assign(new Error('x'), { code: '08006' }); };
    const { dep } = tique({ contas: c.repo, porta: portaFalsa().porta });
    expect(await executarTique(dep)).toMatchObject({ status: 'parcial', etapas: { contas: { resultado: 'erro', codigo: '08006' } } });
  });
});

describe('repositório da fila de contas', () => {
  function sqlFalso(respostas: (texto: string) => unknown[]) {
    const consultas: { texto: string; valores: unknown[] }[] = [];
    const sql = ((partes: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = partes.join('$');
      consultas.push({ texto, valores });
      return Promise.resolve(respostas(texto));
    }) as unknown as import('@/lib/dados/limite').ExecutorSql;
    return { sql, consultas };
  }
  test('chama as funções de privado com os parâmetros e converte', async () => {
    const { criarRepositorioContas } = await import('@/lib/dados/contas');
    const { sql, consultas } = sqlFalso((t) => {
      if (t.includes('reservar_convites')) return [{ id: '3', email: 'a@b.co', nome: 'A', modo: 'convite', usuario_id: null, tentativas: 1 }]; // scan-secrets:allow (fictício)
      if (t.includes('reservar_pedidos_de_conta')) return [{ id: '9', tipo: 'banir', usuario_id: 'u', email_atual: null, novo_email: null, tentativas: 0 }];
      if (t.includes('conta_auth_por_email')) return [{ id: 'u-7' }];
      if (t.includes('concluir_pendencia_conta')) return [{ r: true }];
      return [{}];
    });
    const repo = criarRepositorioContas(sql);
    expect(await repo.reservarConvites(20, 120)).toEqual([{ id: 3, email: 'a@b.co', nome: 'A', modo: 'convite', usuarioId: null, tentativas: 1 }]); // scan-secrets:allow (fictício)
    await repo.concluirConvite(3, 'u-3');
    await repo.falharConvite(3, 'rede');
    expect(await repo.reservarPedidos(20, 120)).toEqual([{ id: 9, tipo: 'banir', usuarioId: 'u', emailAtual: null, novoEmail: null, tentativas: 0 }]);
    expect(await repo.contaPorEmail('z@x.invalid')).toBe('u-7'); // scan-secrets:allow (fictício)
    expect(await repo.concluirPedido(9, false, 'rede')).toBe(true);
    expect(await repo.concluirPedido(9, true)).toBe(true);
    expect(consultas.map((c) => c.valores)).toEqual([[20, 120], [3, 'u-3'], [3, 'rede'], [20, 120], ['z@x.invalid'], [9, false, 'rede'], [9, true, null]]); // scan-secrets:allow (fictício)
  });
  test('linha já concluída devolve falso', async () => {
    const { criarRepositorioContas } = await import('@/lib/dados/contas');
    const repo = criarRepositorioContas(sqlFalso(() => []).sql);
    expect(await repo.concluirPedido(1, true)).toBe(false);
    expect(await repo.contaPorEmail('z@x.invalid')).toBeNull(); // scan-secrets:allow (fictício)
  });
});
