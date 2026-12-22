// Spec 0029, fase B (CT-CO10, CT-CO12, CT-CO15, CT-CO20 e a parte de
// unidade do CT-CO09): o número direto pelas fixtures comuns ao banco, a
// consulta da URL, o esquema da resposta, o limite e as falhas, a guarda da
// ação e o termo fora do log.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import fixtures from '../fixtures/busca-casos.json';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ env: {} }));
const estado = vi.hoisted(() => ({
  papeis: [] as string[], resposta: null as unknown, erro: null as unknown, chamadas: [] as unknown[], logs: [] as unknown[],
}));
vi.mock('@/lib/observabilidade', () => ({
  log: { erro: (...a: unknown[]) => estado.logs.push(a), aviso: (...a: unknown[]) => estado.logs.push(a), info: (...a: unknown[]) => estado.logs.push(a) },
  pilhaSemMensagem: () => undefined,
}));
vi.mock('@/lib/sessao', () => ({
  exigirPapel: async (papeis: string[]) => {
    if (!estado.papeis.some((p) => papeis.includes(p))) throw new Error('403');
    const { criarAcessoDados } = await import('@/lib/dados');
    const rpc = async (nome: string, args: unknown) => {
      estado.chamadas.push([nome, args]);
      return { data: estado.resposta, error: estado.erro };
    };
    return { idCorrelacao: 'c1', usuarioId: 'u1', dados: criarAcessoDados({ rpc } as never) };
  },
}));

const { numeroDaBusca, rotaDoItem, lerConsultaDaBusca, queryDaBusca, termoValido, textoDaContagem, MENSAGENS_DA_BUSCA: M } =
  await import('@/lib/dominio/busca/busca');
const { ESTADOS } = await import('@/lib/dominio/registros/tipos');
const { buscar, RespostaDoBanco } = await import('@/lib/dados/busca');
const { buscarNoPainelAcao } = await import('@/app/_acoes/busca');

const vazio = { total: 0, mais: false, itens: [] };
const resposta = { registros: vazio, artigos: vazio, pessoas: vazio };
const parametros = { termo: 'vpn', grupo: null, tipo: null, estado: null, dias: null, limite: 10, deslocamento: 0 };
const cliente = (data: unknown, error: unknown = null) => ({ rpc: async () => ({ data, error }) });

beforeEach(() => {
  Object.assign(estado, { papeis: ['agente'], resposta, erro: null, chamadas: [], logs: [] });
});

describe('número direto (CT-CO10)', () => {
  test.each(fixtures.numeros.map((c) => [c.termo, c.numero]))('%s', (termo, numero) => {
    expect(numeroDaBusca(termo!)).toBe(numero);
  });
});

describe('termo, contagem e URL', () => {
  test('de 2 a 200 caracteres depois de aparado', () => {
    expect([' a ', 'ab', 'a'.repeat(200), 'a'.repeat(201)].map(termoValido)).toEqual([false, true, true, false]);
    expect([0, 100, 101].map(textoDaContagem)).toEqual(['0', '100', '100+']);
  });
  test('o desconhecido cai no padrão; estado só com tipo; página só com grupo', () => {
    const c = lerConsultaDaBusca({ termo: ' vpn ', grupo: 'xx', tipo: 'aprovacao', estado: 'novo', dias: '15', pagina: '3' }, (t) => ESTADOS[t]);
    expect(c).toEqual({ termo: 'vpn', grupo: null, tipo: null, estado: null, dias: null, pagina: 1 });
    const d = lerConsultaDaBusca({ termo: 'vpn', tipo: 'incidente', estado: 'agendada', dias: '30', pagina: '99' }, (t) => ESTADOS[t]);
    expect(d).toEqual({ termo: 'vpn', grupo: 'registros', tipo: 'incidente', estado: null, dias: 30, pagina: 4 });
    expect(queryDaBusca(d)).toBe('?termo=vpn&tipo=incidente&dias=30&pagina=4');
  });
});

describe('rota do registro e valores da URL', () => {
  test('a rota sai do prefixo do número; sem rota conhecida, nulo', () => {
    expect(rotaDoItem('INC0000001')).not.toBeNull();
    expect(rotaDoItem('XYZ1')).toBeNull();
  });
  test('sem parâmetro, repetido e todos os filtros de ida e volta', () => {
    const estados = (t: keyof typeof ESTADOS) => ESTADOS[t];
    expect(queryDaBusca(lerConsultaDaBusca({}, estados))).toBe('');
    expect(lerConsultaDaBusca({ termo: ['vpn', 'outro'], grupo: 'pessoas', pagina: '2' }, estados))
      .toEqual({ termo: 'vpn', grupo: 'pessoas', tipo: null, estado: null, dias: null, pagina: 2 });
    const c = lerConsultaDaBusca({ termo: 'vpn', tipo: 'incidente', estado: 'novo', pagina: '1.5' }, estados);
    expect(queryDaBusca(c)).toBe('?termo=vpn&tipo=incidente&estado=novo');
    expect(queryDaBusca({ ...c, tipo: null, estado: null, grupo: 'artigos' })).toBe('?termo=vpn&grupo=artigos');
  });
});

describe('resposta do banco (CT-CO12, CT-CO20)', () => {
  test('o esquema é estrito: chave a mais, em qualquer nível, é defeito', async () => {
    expect(RespostaDoBanco.safeParse(resposta).success).toBe(true);
    for (const ruim of [
      { ...resposta, extra: 1 },
      { ...resposta, registros: { ...vazio, ids: [] } },
      { ...resposta, pessoas: { ...vazio, itens: [{ id: null, nome: 'a', email: 'b', departamento: null, cargo: null, inativa: false, telefone: '1' }] } },
    ]) {
      await expect(buscar(cliente(ruim), parametros)).rejects.toThrow();
    }
  });
  test('limitado, trava ocupada e isolamento', async () => {
    const limitado = await buscar(cliente({ limitado: true }), parametros);
    expect(limitado.ok && limitado.valor).toEqual({ limitado: true });
    for (const code of ['55P03', '25000']) {
      const r = await buscar(cliente(null, { code }), parametros);
      expect(r.ok ? '' : r.erro.message).toBe(M.falha);
    }
    await expect(buscar(cliente(null, { code: 'XX000' }), parametros)).rejects.toThrow();
  });
});

describe('a ação do painel (CT-CO15, CT-CO12)', () => {
  test('solicitante é recusado antes de qualquer chamada ao banco', async () => {
    estado.papeis = [];
    await expect(buscarNoPainelAcao('vpn')).rejects.toThrow('403');
    expect(estado.chamadas).toEqual([]);
  });
  test('os cinco papéis buscam, com os três grupos e 10 por grupo', async () => {
    for (const papel of ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']) {
      estado.papeis = [papel];
      expect((await buscarNoPainelAcao(' vpn ')).tipo).toBe('resultado');
    }
    expect(estado.chamadas[0]).toEqual(['buscar_global', {
      p_termo: 'vpn', p_grupo: null, p_tipo: null, p_estado: null, p_dias: null, p_limite: 10, p_deslocamento: 0,
    }]);
  });
  test('termo curto e entrada que não é texto não chegam ao banco', async () => {
    expect(await buscarNoPainelAcao('a')).toEqual({ tipo: 'aviso', mensagem: M.curto });
    expect(await buscarNoPainelAcao({} as never)).toEqual({ tipo: 'aviso', mensagem: M.falha });
    expect(estado.chamadas).toEqual([]);
  });
  test('limite, falha do banco: mensagem do domínio, sem o termo no log', async () => {
    estado.resposta = { limitado: true };
    expect(await buscarNoPainelAcao('segredo do termo')).toEqual({ tipo: 'aviso', mensagem: M.limitado });
    estado.erro = { code: 'XX000', message: 'segredo do termo' };
    expect(await buscarNoPainelAcao('segredo do termo')).toEqual({ tipo: 'aviso', mensagem: M.falha });
    expect(estado.logs.length).toBe(1);
    expect(JSON.stringify(estado.logs)).not.toContain('segredo');
  });
  test('nenhum arquivo da busca passa o termo ao log', () => {
    for (const a of ['app/_acoes/busca.ts', 'app/(consulta)/buscar/page.tsx', 'lib/casos-de-uso/busca/busca.ts', 'lib/dados/busca.ts']) {
      const fonte = readFileSync(join(__dirname, '..', '..', a), 'utf8');
      for (const chamada of fonte.match(/log\.\w+\([^;]*;/g) ?? []) expect(chamada, a).not.toMatch(/termo|entrada|consulta/);
    }
  });
});
