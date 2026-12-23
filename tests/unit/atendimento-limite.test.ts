// Spec 0024, P-503 (PEND-511): as escritas novas do console gastam uma vaga
// por pessoa antes de chegar ao caso de uso, e a falta do limitador recusa.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/lib/observabilidade', () => ({ log: { erro: vi.fn(), info: vi.fn(), aviso: vi.fn() }, pilhaSemMensagem: () => '' }));
vi.mock('@/lib/casos-de-uso/jobs/tique', () => ({ despacharAposCommit: vi.fn() }));
vi.mock('@/lib/casos-de-uso/jobs/dependencias', () => ({ dependenciasDosJobs: vi.fn() }));

const casos = { assumir: vi.fn(), nota: vi.fn(), editar: vi.fn(), excluir: vi.fn(), vincular: vi.fn(), duplicado: vi.fn() };
vi.mock('@/lib/casos-de-uso/atendimento/notas', () => ({
  adicionarNotaFormatada: (...a: unknown[]) => casos.nota(...a),
  editarNota: (...a: unknown[]) => casos.editar(...a),
  excluirNota: (...a: unknown[]) => casos.excluir(...a),
}));
vi.mock('@/lib/casos-de-uso/atendimento/vinculos', () => ({
  vincularPorNumero: (...a: unknown[]) => casos.vincular(...a),
  marcarDuplicado: (...a: unknown[]) => casos.duplicado(...a),
  desfazerVinculo: vi.fn(),
}));

vi.mock('@/lib/casos-de-uso/atendimento/gravacoes', () => ({
  assumir: (...a: unknown[]) => casos.assumir(...a),
  classificar: vi.fn(), colocarEmEspera: vi.fn(), explicarConflito: vi.fn(), reabrir: vi.fn(), resolverComCategoria: vi.fn(),
}));

const reservar = vi.fn();
vi.mock('@/lib/sessao', () => ({
  exigirPapel: async () => ({ usuarioId: 'pessoa-1', idCorrelacao: 'corr', dados: { limite: { reservar } } }),
}));

const acoes = await import('@/app/_acoes/atendimento');

function formulario(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [chave, valor] of Object.entries(campos)) f.set(chave, valor);
  return f;
}

const ESCRITAS = [
  ['assumir', acoes.assumir, { numero: 'INC0000001', tarefaId: '1' }, casos.assumir],
  ['nota nova', acoes.notaNoConsole, { numero: 'INC0000001', tarefaId: '1', corpo: 'texto', privada: 'true' }, casos.nota],
  ['edição de nota', acoes.editarNotaNoConsole, { tarefaId: '1', notaId: '2', privada: 'true', corpo: 'texto' }, casos.editar],
  ['exclusão de nota', acoes.excluirNotaNoConsole, { tarefaId: '1', notaId: '2', privada: 'true' }, casos.excluir],
  ['vínculo', acoes.vincularNoConsole, { numero: 'INC0000001', tarefaId: '1', destino: 'INC0000002', tipo: 'relacionado' }, casos.vincular],
  ['duplicado', acoes.marcarDuplicadoNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', original: 'INC0000002' }, casos.duplicado],
] as const;

beforeEach(() => {
  reservar.mockReset();
  for (const c of Object.values(casos)) c.mockReset();
});

describe('limite das escritas novas do console', () => {
  test.each(ESCRITAS)('%s: sem vaga, recusa sem chamar o caso de uso', async (_nome, acao, campos, caso) => {
    reservar.mockResolvedValue({ cabe: false });
    const r = await acao(null, formulario(campos));
    expect(r).toEqual({ ok: false, codigo: 'limite_de_taxa', mensagem: A.escritasDemais });
    expect(reservar).toHaveBeenCalledWith(LIMITES.escritaDoConsole, 'pessoa-1');
    expect(caso).not.toHaveBeenCalled();
  });

  test.each(ESCRITAS)('%s: com o limitador fora, falha fechada', async (_nome, acao, campos, caso) => {
    reservar.mockRejectedValue(new Error('fora'));
    const r = await acao(null, formulario(campos));
    expect(r).toEqual({ ok: false, codigo: 'falha_de_dependencia', mensagem: A.limiteIndisponivel });
    expect(caso).not.toHaveBeenCalled();
  });
});
