// Spec 0024, entrega B2 (RF-IN22 a RF-IN25; TELA-119, 120 e 122): entradas,
// acesso a dados (formato estrito e tradução dos SQLSTATE), leituras pela
// Data API, casos de uso e o menu da tela.
import { describe, expect, test, vi } from 'vitest';
import * as dados from '@/lib/dados/atendimento';
import {
  ajustarPrioridade, alterarImpactoEUrgencia, definirIncidenteGrave, escalar, justificarSemAnaliseDeCausa, voltarPrioridadeCalculada,
} from '@/lib/casos-de-uso/atendimento/prioridade-e-grave';
import { acoesDaB2, graveSemCausa, type EstadoDasAcoesB2 } from '@/lib/dominio/atendimento/b2';
import {
  EsquemaAjustarPrioridade, EsquemaEscalar, EsquemaImpactoEUrgencia, EsquemaIncidenteGrave, EsquemaJustificativa,
} from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));

type Resposta = { data: unknown; error: unknown };
function cliente(resposta: Resposta, tabelas: Record<string, unknown[]> = {}) {
  const chamadas: { nome: string; argumentos?: Record<string, unknown> }[] = [];
  const lidas: string[] = [];
  const c: dados.ClienteAtendimento = {
    rpc(nome, argumentos) {
      chamadas.push({ nome, argumentos });
      return Promise.resolve(resposta);
    },
    from(nome: string) {
      lidas.push(nome);
      const q = {
        eq: () => q, order: () => q, limit: () => q,
        then: (ok: (r: Resposta) => unknown) => Promise.resolve({ data: tabelas[nome] ?? [], error: null }).then(ok),
      };
      return { select: () => q };
    },
  } as dados.ClienteAtendimento;
  return { c, chamadas, lidas };
}
const erro = (code: string): Resposta => ({ data: null, error: { code, message: 'texto do banco' } });
const PRIORIDADE = { id: 1, versao: 4, prioridade: 'P1', calculada: 'P3' };

describe('entradas', () => {
  test('ajuste: motivo de 10 a 500 e prioridade da lista', () => {
    const base = { tarefaId: '1', numero: 'INC0000001', versao: '2' };
    expect(EsquemaAjustarPrioridade.safeParse({ ...base, prioridade: 'P1', motivo: 'curto' }).success).toBe(false);
    expect(EsquemaAjustarPrioridade.safeParse({ ...base, prioridade: 'P0', motivo: 'Cliente estratégico parado' }).success).toBe(false);
    expect(EsquemaAjustarPrioridade.parse({ ...base, prioridade: 'P1', motivo: '  Cliente estratégico parado ' }).motivo).toBe('Cliente estratégico parado');
    expect(EsquemaImpactoEUrgencia.safeParse({ ...base, impacto: 'alto', urgencia: 'alto' }).success).toBe(false);
  });

  test('escalonamento: o funcional exige grupo e nível; o hierárquico não os leva', () => {
    const base = { tarefaId: '1', numero: 'INC0000001', versao: '2', motivo: 'Precisa do time de banco' };
    expect(EsquemaEscalar.safeParse({ ...base, tipo: 'funcional', nivel: 'N2' }).success).toBe(false);
    expect(EsquemaEscalar.safeParse({ ...base, tipo: 'funcional', grupoId: '5', nivel: 'N4' }).success).toBe(false);
    const h = EsquemaEscalar.parse({ ...base, tipo: 'hierarquico', grupoId: '5' });
    expect(h).not.toHaveProperty('grupoId');
    expect(EsquemaEscalar.safeParse({ ...base, tipo: 'outro' }).success).toBe(false);
  });

  test('grave e justificativa', () => {
    const base = { tarefaId: '1', numero: 'INC0000001', versao: '2' };
    expect(EsquemaIncidenteGrave.parse({ ...base, grave: 'false', motivo: 'Parada geral do faturamento' }).grave).toBe(false);
    expect(EsquemaIncidenteGrave.safeParse({ ...base, grave: 'sim', motivo: 'Parada geral do faturamento' }).success).toBe(false);
    expect(EsquemaJustificativa.safeParse({ ...base, justificativa: 'curta demais' }).success).toBe(false);
  });
});

describe('dados', () => {
  test('ajustar_prioridade manda os parâmetros e lê pelo esquema estrito', async () => {
    const f = cliente({ data: PRIORIDADE, error: null });
    const r = await dados.ajustarPrioridade(f.c, 1, 3, 'P1', 'Cliente estratégico parado', 'c');
    expect(r.ok && r.valor.prioridade).toBe('P1');
    expect(f.chamadas[0]).toEqual({
      nome: 'ajustar_prioridade', argumentos: { p_tarefa_id: 1, p_versao: 3, p_prioridade: 'P1', p_motivo: 'Cliente estratégico parado', p_id_correlacao: 'c' },
    });
    await expect(dados.ajustarPrioridade(cliente({ data: { ...PRIORIDADE, piso: 'P2' }, error: null }).c, 1, 3, 'P1', 'x', 'c'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test.each([
    ['42501', A.ajusteSemPermissao], ['22023', A.ajusteIgualACalculada], ['23514', A.acaoEmEncerrado], ['55P03', A.tenteDeNovo], ['25000', A.tenteDeNovo],
  ])('ajustar_prioridade traduz %s', async (code, mensagem) => {
    const r = await dados.ajustarPrioridade(cliente(erro(code)).c, 1, 1, 'P1', 'motivo', 'c');
    expect(!r.ok && r.erro.message).toBe(mensagem);
  });

  test('voltar e impacto: nada mudou é 22023', async () => {
    const v = await dados.voltarPrioridadeCalculada(cliente(erro('22023')).c, 1, 1, 'c');
    expect(!v.ok && v.erro.message).toBe(A.nadaMudou);
    const i = await dados.alterarImpactoEUrgencia(cliente(erro('22023')).c, 1, 1, 'alto', 'alta', 'c');
    expect(!i.ok && i.erro.message).toBe(A.nadaMudou);
    const ok = await dados.alterarImpactoEUrgencia(cliente({ data: PRIORIDADE, error: null }).c, 1, 1, 'alto', 'alta', 'c');
    expect(ok.ok).toBe(true);
  });

  test('escalar: grupo e nível só no funcional; o limite vira a mensagem própria', async () => {
    const f = cliente({ data: { id: 1, versao: 2, escalonamento_id: 9, avisados: 1, visivel: false }, error: null });
    await dados.escalarRegistro(f.c, { tipo: 'funcional', tarefaId: 1, versao: 1, grupoId: 5, nivel: 'N3', motivo: 'm' }, 'c');
    await dados.escalarRegistro(f.c, { tipo: 'hierarquico', tarefaId: 1, versao: 1, motivo: 'm' }, 'c');
    expect(f.chamadas.map((c) => [c.argumentos?.p_grupo_destino_id, c.argumentos?.p_nivel])).toEqual([[5, 'N3'], [null, null]]);
    const r = await dados.escalarRegistro(cliente(erro('54000')).c, { tipo: 'hierarquico', tarefaId: 1, versao: 1, motivo: 'm' }, 'c');
    expect(!r.ok && [r.erro.codigo, r.erro.message]).toEqual(['limite_de_taxa', A.muitosEscalonamentos]);
    const d = await dados.escalarRegistro(cliente(erro('22023')).c, { tipo: 'funcional', tarefaId: 1, versao: 1, grupoId: 5, nivel: 'N2', motivo: 'm' }, 'c');
    expect(!d.ok && d.erro.message).toBe(A.destinoInvalido);
  });

  test('grave e justificativa traduzem a recusa do coordenador e da faixa', async () => {
    const g = await dados.definirIncidenteGrave(cliente(erro('23514')).c, 1, 1, true, 'm', 'c');
    expect(!g.ok && g.erro.message).toBe(A.graveForaDaFaixa);
    const j = await dados.justificarSemAnaliseDeCausa(cliente(erro('42501')).c, 1, 1, 'j', 'c');
    expect(!j.ok && j.erro.message).toBe(A.graveSemPermissao);
    const ok = await dados.definirIncidenteGrave(cliente({ data: { id: 1, versao: 2, incidente_grave: true }, error: null }).c, 1, 1, true, 'm', 'c');
    expect(ok.ok && ok.valor.incidente_grave).toBe(true);
  });

  test('a justificativa da resolução pela Data API', async () => {
    expect(await dados.lerSemAnaliseDeCausa(cliente({ data: null, error: null }, { incidentes: [{ sem_analise_de_causa: true }] }).c, 1)).toBe(true);
    expect(await dados.lerSemAnaliseDeCausa(cliente({ data: null, error: null }).c, 1)).toBe(false);
  });

  test('estado da B2 pela Data API: ajuste só com dados.ajuste e o nome de quem fez', async () => {
    const f = cliente({ data: null, error: null }, {
      incidentes: [{ sem_analise_de_causa: true }],
      tarefas: [{ sensivel: true }],
      eventos_atividade: [{ ator_id: 'p1', dados: { de: 'P3', para: 'P1', ajuste: true } }],
      escalonamentos: [{ tipo: 'hierarquico', nivel: null }],
      perfis: [{ nome: 'Cora' }],
    });
    expect(await dados.lerEstadoDaB2(f.c, 1, true)).toEqual({
      semAnaliseDeCausa: true, sensivel: true, ajustadaPor: 'Cora', escalonamento: { tipo: 'hierarquico', nivel: null },
    });
    const sem = cliente({ data: null, error: null }, { eventos_atividade: [{ ator_id: 'p1', dados: { ajuste: false } }] });
    expect(await dados.lerEstadoDaB2(sem.c, 1, true)).toEqual({ semAnaliseDeCausa: false, sensivel: false, ajustadaPor: null, escalonamento: null });
    expect(sem.lidas).not.toContain('perfis');
    const naoAjustada = cliente({ data: null, error: null });
    await dados.lerEstadoDaB2(naoAjustada.c, 1, false);
    expect(naoAjustada.lidas).not.toContain('eventos_atividade');
  });
});

describe('casos de uso', () => {
  const contexto = (atendimento: Record<string, unknown>) =>
    ({ dados: { atendimento }, idCorrelacao: 'c', agora: () => new Date() }) as unknown as Parameters<typeof escalar>[0];
  const base = { tarefaId: 1, numero: 'INC0000001', versao: 3 };

  test('mensagens de sucesso pela resposta do banco', async () => {
    const p = () => Promise.resolve(sucesso({ ...PRIORIDADE, prioridade: 'P2' }));
    const a = await ajustarPrioridade(contexto({ ajustarPrioridade: p }), { ...base, prioridade: 'P2', motivo: 'm' });
    expect(a.ok && a.valor).toEqual({ mensagem: A.prioridadeAjustada('P2'), versao: 4 });
    const v = await voltarPrioridadeCalculada(contexto({ voltarPrioridadeCalculada: p }), base);
    expect(v.ok && v.valor.mensagem).toBe(A.prioridadeDeVolta('P2'));
    const i = await alterarImpactoEUrgencia(contexto({ alterarImpactoEUrgencia: p }), { ...base, impacto: 'alto', urgencia: 'alta' });
    expect(i.ok && i.valor.mensagem).toBe(A.impactoEUrgenciaSalvos('P2'));
  });

  test('escalonamento funcional que tira o registro do alcance avisa e marca a saída', async () => {
    const r = await escalar(contexto({ escalar: () => Promise.resolve(sucesso({ id: 1, versao: 4, escalonamento_id: 2, avisados: 1, visivel: false })) }),
      { ...base, tipo: 'funcional', grupoId: 5, nivel: 'N2', motivo: 'm' });
    expect(r.ok && r.valor).toEqual({ mensagem: A.escaladoSaiuDoAlcance, versao: 4, saiuDoAlcance: true });
    const h = await escalar(contexto({ escalar: () => Promise.resolve(sucesso({ id: 1, versao: 4, escalonamento_id: 2, avisados: 2, visivel: true })) }),
      { ...base, tipo: 'hierarquico', motivo: 'm' });
    expect(h.ok && h.valor.mensagem).toBe(A.escaladoHierarquico(2));
    expect(A.escaladoHierarquico(0)).toContain('Ninguém');
    expect(A.escaladoHierarquico(1)).toContain('1 pessoa foi avisada');
    const f = await escalar(contexto({ escalar: () => Promise.resolve(sucesso({ id: 1, versao: 4, escalonamento_id: 2, avisados: 0, visivel: true })) }),
      { ...base, tipo: 'funcional', grupoId: 5, nivel: 'N3', motivo: 'm' });
    expect(f.ok && f.valor).toEqual({ mensagem: A.escaladoFuncional('N3'), versao: 4, saiuDoAlcance: false });
  });

  test('o conflito de versão ganha o autor e a hora; outra recusa passa como veio', async () => {
    const conflito = () => Promise.resolve(falha(new ErroDeDominio('conflito_de_versao', 'x')));
    const c = contexto({
      definirIncidenteGrave: conflito,
      lerRegistro: () => Promise.resolve({ numero: 'INC0000001', pode_ler_interno: true, atualizado_em: '2026-12-28T10:00:00Z', ultimo_evento: { criado_em: '2026-12-28T10:00:00Z', ator_nome: 'Cora' } }),
    });
    const r = await definirIncidenteGrave(c, { ...base, grave: true, motivo: 'm' });
    expect(!r.ok && r.erro.message).toContain('Cora');
    const j = await justificarSemAnaliseDeCausa(contexto({ justificarSemAnaliseDeCausa: () => Promise.resolve(falha(new ErroDeDominio('sem_permissao', A.graveSemPermissao))) }),
      { ...base, justificativa: 'j' });
    expect(!j.ok && j.erro.message).toBe(A.graveSemPermissao);
    const ok = await definirIncidenteGrave(contexto({ definirIncidenteGrave: () => Promise.resolve(sucesso({ id: 1, versao: 4, incidente_grave: false })) }),
      { ...base, grave: false, motivo: 'm' });
    expect(ok.ok && ok.valor.mensagem).toBe(A.graveRetirado);
  });
});

describe('menu da tela', () => {
  const estado = (extra: Partial<EstadoDasAcoesB2> = {}): EstadoDasAcoesB2 => ({
    coordena: true, grupoNome: 'Suporte', prioridade: 'P2', ajustada: false, ajustadaPor: null, grave: false,
    semAnaliseDeCausa: false, temProblema: false, sensivel: false, ...extra,
  });
  const rotulos = (b: EstadoDasAcoesB2) => acoesDaB2(b).map((a) => a.rotulo);

  test('o agente só escala', () => {
    expect(rotulos(estado({ coordena: false }))).toEqual(['Escalar']);
  });

  test('o coordenador declara em P1 e P2, retira fora de P1 e justifica o grave sem problema', () => {
    expect(rotulos(estado())).toEqual(['Ajustar prioridade', 'Escalar', 'Declarar incidente grave']);
    expect(rotulos(estado({ prioridade: 'P3' }))).toEqual(['Ajustar prioridade', 'Escalar']);
    expect(rotulos(estado({ grave: true }))).toEqual(['Ajustar prioridade', 'Escalar', 'Retirar incidente grave', 'Justificar sem análise de causa']);
    expect(rotulos(estado({ grave: true, prioridade: 'P1', temProblema: true }))).toEqual(['Ajustar prioridade', 'Escalar']);
    expect(rotulos(estado({ grave: true, semAnaliseDeCausa: true }))).toEqual(['Ajustar prioridade', 'Escalar', 'Retirar incidente grave']);
  });

  test('o grave sem causa', () => {
    expect(graveSemCausa(undefined)).toBe(false);
    expect(graveSemCausa(estado({ grave: true }))).toBe(true);
    expect(graveSemCausa(estado({ grave: true, temProblema: true }))).toBe(false);
  });
});
