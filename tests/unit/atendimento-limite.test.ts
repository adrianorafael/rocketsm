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

const casos = {
  assumir: vi.fn(), nota: vi.fn(), editar: vi.fn(), excluir: vi.fn(), vincular: vi.fn(), duplicado: vi.fn(),
  ajustar: vi.fn(), voltar: vi.fn(), impacto: vi.fn(), escalar: vi.fn(), grave: vi.fn(), justificar: vi.fn(),
};
vi.mock('@/lib/casos-de-uso/atendimento/prioridade-e-grave', () => ({
  ajustarPrioridade: (...a: unknown[]) => casos.ajustar(...a),
  voltarPrioridadeCalculada: (...a: unknown[]) => casos.voltar(...a),
  alterarImpactoEUrgencia: (...a: unknown[]) => casos.impacto(...a),
  escalar: (...a: unknown[]) => casos.escalar(...a),
  definirIncidenteGrave: (...a: unknown[]) => casos.grave(...a),
  justificarSemAnaliseDeCausa: (...a: unknown[]) => casos.justificar(...a),
}));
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
const incluirEmCopia = vi.fn();
const retirarDeCopia = vi.fn();
const responderAosFilhos = vi.fn();
const resolverComFilhos = vi.fn();
vi.mock('@/lib/sessao', () => ({
  exigirPapel: async () => ({ usuarioId: 'pessoa-1', idCorrelacao: 'corr', dados: { limite: { reservar }, atendimento: { incluirEmCopia, retirarDeCopia, responderAosFilhos, resolverComFilhos } } }),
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
  // Spec 0024, entrega B2.
  ['ajuste de prioridade', acoes.ajustarPrioridadeNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', prioridade: 'P1', motivo: 'Cliente estratégico parado' }, casos.ajustar],
  ['volta à calculada', acoes.voltarPrioridadeNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1' }, casos.voltar],
  ['impacto e urgência', acoes.alterarImpactoNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', impacto: 'alto', urgencia: 'alta' }, casos.impacto],
  ['escalonamento', acoes.escalarNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', tipo: 'hierarquico', motivo: 'Cliente cobrando o diretor' }, casos.escalar],
  ['incidente grave', acoes.incidenteGraveNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', grave: 'true', motivo: 'Parada geral do faturamento' }, casos.grave],
  ['justificativa', acoes.justificarNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '1', justificativa: 'Falha pontual de energia no prédio' }, casos.justificar],
  // Spec 0024, leva C2.
  ['inclusão em cópia', acoes.mudarCopiaNoConsole, { numero: 'INC0000001', tarefaId: '1', pessoa: '00000000-0000-4000-8000-000000000001', operacao: 'incluir' }, incluirEmCopia],
  ['retirada da cópia', acoes.mudarCopiaNoConsole, { numero: 'INC0000001', tarefaId: '1', pessoa: '00000000-0000-4000-8000-000000000001', operacao: 'retirar' }, retirarDeCopia],
  // Spec 0024, leva C2b.
  ['resposta aos filhos', acoes.responderAosFilhosNoConsole, { numero: 'INC0000001', tarefaId: '1', corpo: 'Estamos tratando a causa.' }, responderAosFilhos],
  ['resolução dos filhos', acoes.resolverFilhosNoConsole, { numero: 'INC0000001', tarefaId: '1', versao: '3' }, resolverComFilhos],
] as const;

beforeEach(() => {
  responderAosFilhos.mockReset();
  resolverComFilhos.mockReset();
  incluirEmCopia.mockReset();
  retirarDeCopia.mockReset();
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

describe('ações da B2 com vaga (spec 0024)', () => {
  test('o escalonamento que tira o registro do alcance volta com saiuDoAlcance; o erro do caso passa como veio', async () => {
    reservar.mockResolvedValue({ cabe: true });
    casos.escalar.mockResolvedValue({ ok: true, valor: { mensagem: A.escaladoSaiuDoAlcance, versao: 5, saiuDoAlcance: true } });
    const r = await acoes.escalarNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', versao: '1', tipo: 'funcional', grupoId: '7', nivel: 'N2', motivo: 'Precisa do time de banco' }));
    expect(r).toEqual({ ok: true, mensagem: A.escaladoSaiuDoAlcance, versao: 5, saiuDoAlcance: true });
    casos.grave.mockResolvedValue({ ok: false, erro: { codigo: 'conflito_de_versao', message: 'mudou' } });
    const g = await acoes.incidenteGraveNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', versao: '1', grave: 'true', motivo: 'Parada geral do faturamento' }));
    expect(g).toEqual({ ok: false, codigo: 'conflito_de_versao', mensagem: 'mudou', reler: true });
  });

  test('entrada fora da forma não gasta vaga', async () => {
    const r = await acoes.ajustarPrioridadeNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', versao: '1', prioridade: 'P1', motivo: 'curto' }));
    expect(r.ok).toBe(false);
    expect(reservar).not.toHaveBeenCalled();
  });
});

describe('cópia no console (spec 0024, leva C2)', () => {
  const P = '00000000-0000-4000-8000-000000000001';
  const campos = (operacao: string) => formulario({ numero: 'INC0000001', tarefaId: '1', pessoa: P, operacao });
  test('incluir e retirar chegam ao banco com a correlação e dizem o que aconteceu', async () => {
    reservar.mockResolvedValue({ cabe: true });
    incluirEmCopia.mockResolvedValueOnce({ ok: true, valor: { incluido: true, em_copia: 2 } })
      .mockResolvedValueOnce({ ok: true, valor: { incluido: false, em_copia: 2 } });
    retirarDeCopia.mockResolvedValue({ ok: true, valor: { retirado: true } });
    expect(await acoes.mudarCopiaNoConsole(null, campos('incluir'))).toEqual({ ok: true, mensagem: A.copiaIncluida });
    expect(await acoes.mudarCopiaNoConsole(null, campos('incluir'))).toEqual({ ok: true, mensagem: A.copiaJaIncluida });
    expect(await acoes.mudarCopiaNoConsole(null, campos('retirar'))).toEqual({ ok: true, mensagem: A.copiaRetirada });
    expect(incluirEmCopia).toHaveBeenCalledWith(1, P, 'corr');
    expect(retirarDeCopia).toHaveBeenCalledWith(1, P, 'corr');
  });

  test('a recusa do banco volta com o código e a mensagem; operação fora da lista não gasta vaga', async () => {
    reservar.mockResolvedValue({ cabe: true });
    incluirEmCopia.mockResolvedValue({ ok: false, erro: { codigo: 'regra_violada', message: A.copiaTeto } });
    retirarDeCopia.mockResolvedValue({ ok: false, erro: { codigo: 'nao_encontrado', message: A.copiaNaoEncontrada } });
    expect(await acoes.mudarCopiaNoConsole(null, campos('incluir'))).toEqual({ ok: false, codigo: 'regra_violada', mensagem: A.copiaTeto });
    expect(await acoes.mudarCopiaNoConsole(null, campos('retirar'))).toEqual({ ok: false, codigo: 'nao_encontrado', mensagem: A.copiaNaoEncontrada });
    reservar.mockClear();
    const r = await acoes.mudarCopiaNoConsole(null, campos('apagar'));
    expect(r.ok).toBe(false);
    expect(reservar).not.toHaveBeenCalled();
  });
});

describe('filhos no console (spec 0024, leva C2b)', () => {
  test('a resposta e a resolução dizem quantos filhos foram e quantos ficaram', async () => {
    reservar.mockResolvedValue({ cabe: true });
    responderAosFilhos.mockResolvedValue({ ok: true, valor: { respondidos: 2, recusados: 1 } });
    resolverComFilhos.mockResolvedValueOnce({ ok: true, valor: { resolvidos: 1, recusados: 0 } })
      .mockResolvedValueOnce({ ok: false, erro: { codigo: 'regra_violada', message: A.filhosPaiAberto } });
    expect(await acoes.responderAosFilhosNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', corpo: 'Texto' })))
      .toEqual({ ok: true, mensagem: 'Resposta enviada a 2 filhos. 1 restrito ficou de fora.' });
    expect(responderAosFilhos).toHaveBeenCalledWith(1, 'Texto', 'corr');
    expect(await acoes.resolverFilhosNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', versao: '3' })))
      .toEqual({ ok: true, mensagem: '1 filho resolvido.' });
    expect(resolverComFilhos).toHaveBeenCalledWith(1, 3, 'corr');
    expect(await acoes.resolverFilhosNoConsole(null, formulario({ numero: 'INC0000001', tarefaId: '1', versao: '3' })))
      .toEqual({ ok: false, codigo: 'regra_violada', mensagem: A.filhosPaiAberto });
  });

  test('os textos no singular e com recusas', () => {
    expect(A.filhosRespondidos(1, 0)).toBe('Resposta enviada a 1 filho.');
    expect(A.filhosResolvidos(3, 2)).toContain('2 ficaram abertos');
    expect(A.filhosResolvidos(3, 1)).toContain('1 ficou aberto');
    expect(A.filhosRespondidos(4, 2)).toBe('Resposta enviada a 4 filhos. 2 restritos ficaram de fora.');
  });
});

