// Reautenticação das ações que dão ou tiram conta privilegiada (spec 0021,
// RF-D20 a RF-D23; CT-D05): a pré-conferência da Server Action (o fator
// estabelecido e o `totp` há até 540 s), a falha fechada das leituras, a
// tradução de 28R01 e 28R02 e cada ação da tabela com e sem a condição.
// A barreira do banco está provada em qa/banco/administracao-telas.sql.
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { FalhaDeDependencia } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  pessoas: typeof import('@/lib/casos-de-uso/administracao/pessoas');
  importacao: typeof import('@/lib/casos-de-uso/administracao/importacao');
  reaut: typeof import('@/lib/casos-de-uso/administracao/reautenticacao');
  lgpd: typeof import('@/lib/casos-de-uso/lgpd/administracao');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    pessoas: await import('@/lib/casos-de-uso/administracao/pessoas'),
    importacao: await import('@/lib/casos-de-uso/administracao/importacao'),
    reaut: await import('@/lib/casos-de-uso/administracao/reautenticacao'),
    lgpd: await import('@/lib/casos-de-uso/lgpd/administracao'),
  };
});

const OUTRA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01';
const AGORA = Date.parse('2026-12-10T12:00:00Z') / 1000;
const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco' } });
const fator = (factor_type = 'totp', status = 'verified', id = 'f1') => ({ id, factor_type, status, created_at: '2026-01-01T00:00:00Z' });

type Cenario = {
  todos?: ReturnType<typeof fator>[] | null;
  relogio?: string | null;
  totp?: number | null;
  respostas?: Record<string, { data: unknown; error: unknown }>;
  papeisDaFicha?: string[];
  erros?: { listFactors?: string };
  relogioFalha?: boolean;
};

function contexto(c: Cenario = {}): ContextoAdministracao {
  const relogio = c.relogio === undefined ? '2026-01-01T00:00:00Z' : c.relogio;
  cliente = criarClienteFalso({
    todos: c.todos === undefined ? [fator()] : c.todos,
    erros: c.erros,
    rpcPor: (nome) => {
      if (c.respostas?.[nome]) return c.respostas[nome];
      if (nome === 'meu_relogio_de_fatores') return c.relogioFalha ? erroDb('XX000') : ok({ mudou_em: relogio });
      if (nome === 'ler_parametros') return ok({ parametros: [], fuso: 'America/Sao_Paulo', idioma: 'pt-BR', atualizado_em: 'x' });
      if (nome === 'ler_usuario') return ok(ficha(c.papeisDaFicha ?? ['agente']));
      return undefined;
    },
  });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003',
    agora: () => new Date(AGORA * 1000), usuarioId: USUARIO, papeis: ['administrador'],
    segundoFatorEm: c.totp === undefined ? AGORA - 60 : c.totp,
  };
}
function ficha(papeis: string[]) {
  return {
    id: OUTRA, nome: 'Juliana', email: 'juliana@exemplo.invalid', telefone: null, cargo: null, departamento_id: null, departamento: null, // scan-secrets:allow (fictício)
    localizacao_id: null, localidade: null, gestor: null, fuso: null, vip: false, ativo: true, estado: 'ativo', origem: 'manual',
    desativado_em: null, sessoes_encerradas_em: null, atualizado_em: '2026-12-10T10:00:00Z', papeis,
    grupos: [], convite: null, ultimo_administrador: false, registros_abertos: 0, aprovacoes_pendentes: 0,
  };
}
const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const motivo = (r: { ok: boolean; erro?: unknown }) => (r.ok ? null : (r.erro as { motivo?: string }).motivo ?? null);
const gravou = (nome: string) => chamadasDe(cliente, `rpc:${nome}`).length > 0;

describe('pré-conferência (RF-D20, CT-D05)', () => {
  test('estabelecido e código recente segue; 541 s recusa e 540 s passa (R0021-23)', async () => {
    expect(await m.reaut.conferirReautenticacao(contexto())).toBeNull();
    expect(await m.reaut.conferirReautenticacao(contexto({ totp: AGORA - 540 }))).toBeNull();
    const e = await m.reaut.conferirReautenticacao(contexto({ totp: AGORA - 541 }));
    expect([e?.codigo, e?.motivo, e?.message]).toEqual(['reautenticacao_exigida', 'codigo', M.reautenticacaoExigida]);
    expect((await m.reaut.conferirReautenticacao(contexto({ totp: null })))?.motivo).toBe('codigo');
    expect((await m.reaut.conferirReautenticacao(contexto({ totp: AGORA + 61 })))?.motivo).toBe('codigo');
  });
  test('sem fator, mais de um (outro verificado, não verificado, phone), recente com a data e relógio nulo', async () => {
    const sem = await m.reaut.conferirReautenticacao(contexto({ todos: [] }));
    expect([sem?.codigo, sem?.motivo, sem?.message]).toEqual(['fator_nao_estabelecido', 'sem_fator', M.reautenticacaoSemFator]);
    for (const todos of [[fator(), fator('totp', 'verified', 'f2')], [fator(), fator('totp', 'unverified', 'f2')], [fator(), fator('phone', 'verified', 'f2')]]) {
      const e = await m.reaut.conferirReautenticacao(contexto({ todos }));
      expect([e?.motivo, e?.message]).toEqual(['mais_de_um', M.reautenticacaoMaisDeUmFator]);
    }
    const r = await m.reaut.conferirReautenticacao(contexto({ relogio: '2026-12-10T11:00:00Z' }));
    expect([r?.motivo, r?.message]).toEqual(['recente', M.reautenticacaoFatorRecente('11/12/2026 às 08:00')]);
    const n = await m.reaut.conferirReautenticacao(contexto({ relogio: null }));
    expect([n?.motivo, n?.message]).toEqual(['recente', M.reautenticacaoFatorRecenteSemData]);
  });
  test('falha de listFactors ou do relógio sobe como falha de dependência, nunca "cadastre" (R0021-33)', async () => {
    await expect(m.reaut.conferirReautenticacao(contexto({ erros: { listFactors: 'falhou' } }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(m.reaut.conferirReautenticacao(contexto({ todos: null }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(m.reaut.conferirReautenticacao(contexto({ relogioFalha: true }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    const c = contexto({ erros: { listFactors: 'falhou' } });
    await expect(m.pessoas.redefinirMfa(c, { usuarioId: OUTRA })).rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(gravou('redefinir_mfa_usuario')).toBe(false);
  });
});

describe('tradução e refinamento da recusa do banco', () => {
  test('28R01 vira reautenticacao_exigida com o motivo do código; 28R02 ganha a mensagem pela leitura', async () => {
    const c = contexto({ respostas: { reenviar_convite: erroDb('28R01') } });
    const r = await m.pessoas.reenviarConvite(c, { conviteId: 7 });
    expect([...recusa(r), motivo(r)]).toEqual(['reautenticacao_exigida', M.reautenticacaoExigida, 'codigo']);
    const d = contexto({ todos: [fator(), fator('totp', 'unverified', 'f2')], respostas: { reenviar_convite: erroDb('28R02') } });
    const s = await m.pessoas.reenviarConvite(d, { conviteId: 7 });
    expect([...recusa(s), motivo(s)]).toEqual(['fator_nao_estabelecido', M.reautenticacaoMaisDeUmFator, 'mais_de_um']);
    const e = contexto({ erros: { listFactors: 'falhou' }, respostas: { liberar_convites: erroDb('28R02') } });
    const t = await m.importacao.liberarConvites(e, { convites: [1] });
    expect([...recusa(t), motivo(t)]).toEqual(['fator_nao_estabelecido', M.reautenticacaoFatorRecenteSemData, 'recente']);
  });
  test('anonimizar: o banco decide e a tradução vale em lib/dados/lgpd.ts', async () => {
    const c = contexto({ totp: null, respostas: { anonimizar_titular: erroDb('28R01') } });
    const r = await m.lgpd.anonimizarTitular(c, { titularId: OUTRA, confirmacao: 'juliana@exemplo.invalid', motivo: 'Pedido do titular atendido' }); // scan-secrets:allow (fictício)
    expect([...recusa(r), motivo(r)]).toEqual(['reautenticacao_exigida', M.reautenticacaoExigida, 'codigo']);
    const d = contexto({ todos: [], respostas: { anonimizar_titular: erroDb('28R02') } });
    const s = await m.lgpd.anonimizarTitular(d, { titularId: OUTRA, confirmacao: 'juliana@exemplo.invalid', motivo: 'Pedido do titular atendido' }); // scan-secrets:allow (fictício)
    expect(motivo(s)).toBe('sem_fator');
  });
});

describe('cada ação da tabela do RF-D20, com e sem a condição', () => {
  const semCodigo = { totp: null };
  test('papéis: só quando administrador ou auditor entra ou sai', async () => {
    const definido = ok({ id: OUTRA, papeis: ['agente', 'coordenador'], sessoes_encerradas: false });
    const c = contexto({ ...semCodigo, respostas: { definir_papeis_usuario: definido } });
    expect((await m.pessoas.definirPapeis(c, { usuarioId: OUTRA, papeis: ['agente', 'coordenador'], confirmacao: false })).ok).toBe(true);
    const d = contexto({ ...semCodigo, respostas: { definir_papeis_usuario: definido } });
    expect(motivo(await m.pessoas.definirPapeis(d, { usuarioId: OUTRA, papeis: ['agente', 'administrador'], confirmacao: true }))).toBe('codigo');
    expect(gravou('definir_papeis_usuario')).toBe(false);
    const e = contexto({ ...semCodigo, papeisDaFicha: ['auditor'], respostas: { definir_papeis_usuario: definido } });
    expect(motivo(await m.pessoas.definirPapeis(e, { usuarioId: OUTRA, papeis: [], confirmacao: false }))).toBe('codigo');
    expect(gravou('definir_papeis_usuario')).toBe(false);
  });
  test('trocar o e-mail, desativar e reativar: só com a pessoa privilegiada', async () => {
    const respostas = {
      trocar_email_usuario: ok({ id: 9, estado: 'pendente' }), reativar_usuario: ok({ id: OUTRA, ativo: true }),
      desativar_usuario: ok({ id: OUTRA, ativo: false, registros_abertos: 0, aprovacoes_pendentes: 0, aprovacoes_repassadas: 0, aprovacoes_sem_substituto: 0 }),
    };
    const c = contexto({ ...semCodigo, respostas });
    expect((await m.pessoas.trocarEmail(c, { usuarioId: OUTRA, email: 'nova@exemplo.invalid' })).ok).toBe(true); // scan-secrets:allow (fictício)
    expect((await m.pessoas.desativarUsuario(c, { usuarioId: OUTRA })).ok).toBe(true);
    expect((await m.pessoas.reativarUsuario(c, { usuarioId: OUTRA })).ok).toBe(true);
    for (const papel of ['administrador', 'auditor']) {
      const d = contexto({ ...semCodigo, papeisDaFicha: [papel], respostas });
      expect(motivo(await m.pessoas.trocarEmail(d, { usuarioId: OUTRA, email: 'nova@exemplo.invalid' }))).toBe('codigo'); // scan-secrets:allow (fictício)
      expect(motivo(await m.pessoas.desativarUsuario(d, { usuarioId: OUTRA }))).toBe('codigo');
      expect(motivo(await m.pessoas.reativarUsuario(d, { usuarioId: OUTRA }))).toBe('codigo');
      expect(['trocar_email_usuario', 'desativar_usuario', 'reativar_usuario'].some(gravou)).toBe(false);
    }
  });
  test('convite e importação: só com papel privilegiado pedido', async () => {
    const convite = { nome: 'Lia', telefone: null, cargo: null, departamentoId: null, localizacaoId: null, gestorId: null, fuso: null, vip: false,
      email: 'lia@exemplo.invalid', grupos: [], coordenadorDe: [], confirmacao: true }; // scan-secrets:allow (fictício)
    const c = contexto({ ...semCodigo, respostas: { convidar_usuario: ok({ id: 7, modo: 'convite', estado: 'pendente' }) } });
    expect((await m.pessoas.convidarUsuario(c, { ...convite, papeis: ['agente'] })).ok).toBe(true);
    for (const papel of ['administrador', 'auditor']) {
      const d = contexto({ ...semCodigo });
      expect(motivo(await m.pessoas.convidarUsuario(d, { ...convite, papeis: [papel] as never }))).toBe('codigo');
      expect(gravou('convidar_usuario')).toBe(false);
    }
    const cabecalho = 'nome;email;cargo;departamento;localidade;email_gestor;grupos;papeis';
    const texto = (papeis: string) => `${cabecalho}\nAna;ana@exemplo.invalid;;;;;;${papeis}`; // scan-secrets:allow (fictício)
    const e = contexto({ ...semCodigo });
    expect(motivo(await m.importacao.importarUsuarios(e, { texto: texto('administrador'), modo: 'criar', enviar: false, soValidas: false, confirmacao: true }))).toBe('codigo');
    expect(gravou('importar_usuarios')).toBe(false);
  });
  test('redefinir e desbloquear: sempre', async () => {
    const c = contexto({ ...semCodigo });
    expect(motivo(await m.pessoas.redefinirMfa(c, { usuarioId: OUTRA }))).toBe('codigo');
    expect(motivo(await m.pessoas.desbloquearSegundoFator(c, { usuarioId: OUTRA }))).toBe('codigo');
    const d = contexto({ relogio: '2026-12-10T11:00:00Z' });
    expect(motivo(await m.pessoas.desbloquearSegundoFator(d, { usuarioId: OUTRA }))).toBe('recente');
    expect(['redefinir_mfa_usuario', 'desbloquear_segundo_fator_usuario'].some(gravou)).toBe(false);
  });
});
