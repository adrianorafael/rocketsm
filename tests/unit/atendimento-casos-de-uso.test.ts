// Casos de uso do console do atendimento (spec 0023, CT-Q06 e CT-Q17):
// a leitura sem o interno, o assumir, o conflito com o autor e as respostas
// parciais das gravações em dois passos.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import formatos from '../fixtures/atendimento-formatos.json';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { MENSAGENS_DE_REGISTRO as R } from '@/lib/dominio/registros/mensagens';

vi.mock('server-only', () => ({}));
const mudarEstado = vi.fn();
const resolverIncidente = vi.fn();
const adicionarNota = vi.fn();
vi.mock('@/lib/casos-de-uso/registros/estado', () => ({ mudarEstado: (...a: unknown[]) => mudarEstado(...a) }));
vi.mock('@/lib/casos-de-uso/registros/incidente', () => ({ resolverIncidente: (...a: unknown[]) => resolverIncidente(...a) }));
vi.mock('@/lib/casos-de-uso/registros/notas', () => ({ adicionarNota: (...a: unknown[]) => adicionarNota(...a) }));

const { assumir, classificar, colocarEmEspera, explicarConflito, reabrir, resolverComCategoria } = await import('@/lib/casos-de-uso/atendimento/gravacoes');
const { lerLinhaDoTempo, lerRegistroDoAtendimento, relogioPrincipal } = await import('@/lib/casos-de-uso/atendimento/registro');
const { lerPaginaDaFila, lerResumo } = await import('@/lib/casos-de-uso/atendimento/fila');
const { CONSULTA_PADRAO } = await import('@/lib/dominio/atendimento/fila');

const COMPLETO = formatos.registro_completo;
const AGORA = new Date('2026-12-19T13:00:00Z');

function contexto(atendimento: Record<string, unknown>) {
  return { dados: { atendimento }, idCorrelacao: 'corr', agora: () => AGORA } as never;
}
const conflito = () => falha(new ErroDeDominio('conflito_de_versao', R.conflitoDeVersao));
const recusa = (codigo: 'regra_violada' | 'entrada_invalida' | 'sem_permissao', m = 'recusado') => falha(new ErroDeDominio(codigo, m));

beforeEach(() => {
  mudarEstado.mockReset();
  resolverIncidente.mockReset();
  adicionarNota.mockReset();
});

describe('leituras (CT-Q06)', () => {
  test('sem leitura interna, só a identificação sai', async () => {
    const lerCalendarios = vi.fn();
    const r = await lerRegistroDoAtendimento(contexto({ lerRegistro: async () => formatos.registro_sem_interno, lerCalendarios }), 'INC10000074');
    expect(r).toEqual({ podeLerInterno: false, id: 201, numero: 'INC10000074', tipo: 'incidente', titulo: 'ATD a5', estado: 'novo', ehSolicitante: true });
    expect(lerCalendarios).not.toHaveBeenCalled();
    expect(await lerRegistroDoAtendimento(contexto({ lerRegistro: async () => null }), 'INC1')).toBeNull();
  });

  test('com leitura interna, os calendários dos relógios e o relógio principal', async () => {
    const lerCalendarios = vi.fn(async () => new Map());
    const r = await lerRegistroDoAtendimento(contexto({ lerRegistro: async () => COMPLETO, lerCalendarios }), COMPLETO.numero);
    expect(r?.podeLerInterno).toBe(true);
    expect(lerCalendarios).toHaveBeenCalledWith(COMPLETO.relogios.map((x) => x.calendario_id).filter((x) => x !== null));
    const tela = r as Exclude<typeof r, null | { podeLerInterno: false }>;
    const rel = (estado: string, prazo: string | null) => ({ ...COMPLETO.relogios[0], estado, prazo_em: prazo, calendario_id: null });
    const com = (relogios: unknown[]) => ({ ...tela, registro: { ...tela.registro, relogios } }) as typeof tela;
    expect(relogioPrincipal(com([rel('em_curso', '2026-12-19T15:00:00Z'), rel('em_curso', '2026-12-19T14:00:00Z')]), AGORA, null).texto).toBe('Vence em 1 h');
    expect(relogioPrincipal(com([rel('cumprido', null), rel('pausado', null)]), AGORA, 'Aguardando usuário').texto).toBe('Em pausa: Aguardando usuário');
    expect(relogioPrincipal(com([rel('cumprido', null)]), AGORA, null).texto).toBe('Cumprido no prazo');
    expect(relogioPrincipal(com([]), AGORA, null).texto).toBe('Sem prazo');
  });

  test('a linha do tempo passa por notaVisivel: sem o interno, a nota privada e a excluída não saem; o marcador vem sem corpo', async () => {
    const base = formatos.linha.itens[0]!;
    const itens = [
      { ...base, tipo: 'nota_privada', privada: true, texto: 'segredo', tarefa_numero: 'ITASK0000011' },
      { ...base, id: 2, texto: 'oi', excluida_em: '2026-12-19T12:00:00Z' },
      { ...base, id: 3, tipo: 'evento', nota_id: null, minha: false, formato: 'texto', texto: 'Estado: Novo para Em atendimento' },
    ];
    const lerLinhaCompleta = vi.fn(async () => sucesso({ itens, proximo: null }));
    const sem = await lerLinhaDoTempo(contexto({ lerLinhaCompleta }), 1, 'tudo', null, false);
    // Sem o interno, a privada e a excluída não saem (o marcador é só de quem lê o interno).
    expect(sem.ok && sem.valor.itens.map((i) => i.tipo)).toEqual(['evento']);
    expect(lerLinhaCompleta).toHaveBeenLastCalledWith(1, 'tudo', false, null, 30);
    const com = await lerLinhaDoTempo(contexto({ lerLinhaCompleta }), 1, 'tudo', null, true, { notasDasTarefas: true });
    expect(com.ok && com.valor.itens.map((i) => i.corpo)).toEqual(['segredo', null, null]);
    expect(com.ok && com.valor.itens.map((i) => i.resumo)).toEqual([null, null, 'Estado: Novo para Em atendimento']);
    expect(com.ok && com.valor.itens[0]!.tarefaNumero).toBe('ITASK0000011');
    expect(lerLinhaCompleta).toHaveBeenLastCalledWith(1, 'tudo', true, null, 30);
    const vazio = await lerLinhaDoTempo(contexto({ lerLinhaCompleta: async () => sucesso(null) }), 1, 'tudo', null, true);
    expect(vazio.ok && vazio.valor).toEqual({ itens: [], cursor: null });
    const erro = await lerLinhaDoTempo(contexto({ lerLinhaCompleta: async () => recusa('sem_permissao') }), 1, 'tudo', null, true);
    expect(erro.ok).toBe(false);
  });

  test('a fila: "Sem responsável" é a fila própria no banco; sem o interno, linha sem prioridade e sem relógio', async () => {
    const lerFila = vi.fn(async (pedido: unknown) => { void pedido; return sucesso(formatos.fila); });
    const lerCalendarios = vi.fn(async () => new Map());
    const r = await lerPaginaDaFila(contexto({ lerFila, lerCalendarios }), 'do_meu_grupo', null, CONSULTA_PADRAO, null, true);
    expect(lerFila.mock.calls[0]![0]).toMatchObject({ fila: 'sem_responsavel', limite: 50 });
    expect(lerCalendarios).toHaveBeenCalledTimes(1);
    expect(r.ok && r.valor.linhas).toHaveLength(formatos.fila.linhas.length);
    const semInterno = { ...formatos.fila, linhas: [{ ...formatos.fila.linhas[0], pode_ler_interno: false, prioridade: 'P1' }] };
    const s = await lerPaginaDaFila(contexto({ lerFila: async () => sucesso(semInterno), lerCalendarios }), 'grupo', 53, CONSULTA_PADRAO, null);
    expect(s.ok && s.valor.linhas[0]).toMatchObject({ prioridade: null, relogio: null, podeLerInterno: false });
    const erro = await lerPaginaDaFila(contexto({ lerFila: async () => recusa('entrada_invalida') }), 'atribuidos_a_mim', null, CONSULTA_PADRAO, null);
    expect(erro.ok).toBe(false);
    expect(await lerResumo(contexto({ lerResumo: async () => sucesso(formatos.resumo) }))).toEqual(sucesso(formatos.resumo));
  });
});

describe('assumir e conflito (CT-Q06)', () => {
  test('assumido, já responsável e já assumido com o nome', async () => {
    const base = { lerRegistro: async () => COMPLETO };
    const a = await assumir(contexto({ ...base, assumir: async () => sucesso(formatos.assumido) }), COMPLETO.id, COMPLETO.numero);
    expect(a.ok && a.valor).toEqual({ mensagem: A.assumido('INC10000072'), versao: 2, reler: false });
    const j = await assumir(contexto({ ...base, assumir: async () => sucesso(formatos.ja_responsavel) }), COMPLETO.id, COMPLETO.numero);
    expect(j.ok && j.valor.mensagem).toBe(A.jaResponsavel);
    const o = await assumir(contexto({ ...base, assumir: async () => sucesso(formatos.ja_assumido) }), COMPLETO.id, COMPLETO.numero);
    expect(o.ok && o.valor).toEqual({ mensagem: A.jaAssumido('Rafaela Costa'), versao: 2, reler: true });
    const semNome = await assumir(contexto({ ...base, assumir: async () => sucesso({ ...formatos.ja_assumido, responsavel_nome: null }) }), COMPLETO.id, COMPLETO.numero);
    expect(semNome.ok && semNome.valor.mensagem).toBe(A.jaAssumido('outra pessoa'));
  });

  test('fora do grupo leva o nome do grupo; o registro sumido ou de outro id é 404', async () => {
    const r = await assumir(contexto({ lerRegistro: async () => COMPLETO, assumir: async () => recusa('sem_permissao') }), COMPLETO.id, COMPLETO.numero);
    expect(!r.ok && r.erro.message).toBe(A.assumirForaDoGrupo(COMPLETO.grupo_nome!));
    const semInterno = await assumir(contexto({ lerRegistro: async () => ({ ...formatos.registro_sem_interno }), assumir: async () => recusa('sem_permissao', 'x') }), 201, 'INC10000074');
    expect(!semInterno.ok && semInterno.erro.message).toBe('x');
    const sumiu = await assumir(contexto({ lerRegistro: async () => null }), 1, 'INC1');
    expect(!sumiu.ok && sumiu.erro.codigo).toBe('nao_encontrado');
    const outro = await assumir(contexto({ lerRegistro: async () => COMPLETO }), 999, COMPLETO.numero);
    expect(!outro.ok && outro.erro.codigo).toBe('nao_encontrado');
  });

  test('conflito de versão relê e diz o autor; outras recusas passam como vieram', async () => {
    const ultimo = { ...COMPLETO.ultimo_evento!, criado_em: COMPLETO.atualizado_em, ator_nome: 'Juliana Prado' };
    const ctx = contexto({ lerRegistro: async () => ({ ...COMPLETO, ultimo_evento: ultimo }) });
    const r = await explicarConflito(ctx, COMPLETO.numero, conflito());
    expect(!r.ok && r.erro.message).toMatch(/foi alterado por Juliana Prado às/);
    expect(await explicarConflito(ctx, COMPLETO.numero, recusa('regra_violada'))).toEqual(recusa('regra_violada'));
    expect(await explicarConflito(contexto({ lerRegistro: async () => null }), 'INC1', conflito())).toEqual(conflito());
  });
});

describe('classificar', () => {
  const entrada = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, titulo: COMPLETO.titulo, descricao: COMPLETO.descricao,
    categoriaId: COMPLETO.categoria_id, servicoId: COMPLETO.servico_id, sistemasAfetados: COMPLETO.sistemas_afetados };

  test('nada mudou não chama o banco; só a categoria recusada vira o texto da sensível', async () => {
    const classificarDados = vi.fn(async () => recusa('entrada_invalida'));
    const ctx = contexto({ lerRegistro: async () => COMPLETO, classificar: classificarDados });
    const nada = await classificar(ctx, entrada);
    expect(!nada.ok && nada.erro.message).toBe(A.nadaMudou);
    expect(classificarDados).not.toHaveBeenCalled();
    const cat = await classificar(ctx, { ...entrada, categoriaId: 77 });
    expect(!cat.ok && cat.erro.message).toBe(A.categoriaSensivel);
    const junto = await classificar(ctx, { ...entrada, categoriaId: 77, servicoId: 5 });
    expect(!junto.ok && junto.erro.message).toBe('recusado');
    const ok = await classificar(contexto({ lerRegistro: async () => COMPLETO, classificar: async () => sucesso({ id: COMPLETO.id, versao: 9 }) }), { ...entrada, titulo: 'Novo' });
    expect(ok.ok && ok.valor.versao).toBe(9);
    const sumiu = await classificar(contexto({ lerRegistro: async () => formatos.registro_sem_interno }), entrada);
    expect(!sumiu.ok && sumiu.erro.codigo).toBe('nao_encontrado');
  });

  // R0231-01: a entrada traz só o que a pessoa mudou.
  const soSistema = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, sistemasAfetados: 'Impressora do financeiro' };

  test('os campos não mandados vão com o valor relido, nunca com o antigo', async () => {
    const classificarDados = vi.fn(async () => sucesso({ id: COMPLETO.id, versao: COMPLETO.versao + 1 }));
    const relido = { ...COMPLETO, titulo: 'Titulo corrigido pela Joana', descricao: 'Descrição nova' };
    const r = await classificar(contexto({ lerRegistro: async () => relido, classificar: classificarDados }), soSistema as never);
    expect(r.ok).toBe(true);
    expect((classificarDados.mock.calls[0] as unknown[])[0]).toEqual({
      tarefaId: COMPLETO.id, versao: COMPLETO.versao, titulo: 'Titulo corrigido pela Joana', descricao: 'Descrição nova',
      categoriaId: COMPLETO.categoria_id, servicoId: COMPLETO.servico_id, sistemasAfetados: 'Impressora do financeiro',
    });
  });

  test('versão diferente da que a pessoa viu é conflito, sem gravar', async () => {
    const classificarDados = vi.fn();
    const ctx = contexto({ lerRegistro: async () => ({ ...COMPLETO, versao: COMPLETO.versao + 1 }), classificar: classificarDados });
    const r = await classificar(ctx, soSistema as never);
    expect(!r.ok && r.erro.codigo).toBe('conflito_de_versao');
    expect(!r.ok && r.erro.message).toMatch(/foi alterado/);
    expect(classificarDados).not.toHaveBeenCalled();
  });
});

describe('respostas parciais (CT-Q17)', () => {
  const espera = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, motivoEspera: 'aguardando_usuario' as const, outro: null as string | null, pergunta: 'A impressora liga?' as string | null };
  const gravacao = { id: COMPLETO.id, versao: 7 };

  test('espera: com a pergunta falhando, a espera fica gravada e a resposta é parcial', async () => {
    mudarEstado.mockResolvedValue(sucesso(gravacao));
    adicionarNota.mockResolvedValue(recusa('regra_violada', 'sem vaga'));
    const r = await colocarEmEspera(contexto({}), espera);
    expect(r).toEqual({ ok: false, erro: new ErroDeDominio('regra_violada', A.esperaSemPergunta), parcial: { gravado: 'espera', versao: 7, faltou: 'sem vaga' } });
    expect(adicionarNota.mock.calls[0]![1]).toEqual({ tarefaId: COMPLETO.id, corpo: 'A impressora liga?', privada: false });
  });

  test('espera: o Outro vai como nota privada; sem pergunta, uma gravação só; a pergunta entregue é sucesso', async () => {
    mudarEstado.mockResolvedValue(sucesso(gravacao));
    const s = await colocarEmEspera(contexto({}), { ...espera, motivoEspera: 'outro', outro: 'fornecedor externo', pergunta: null });
    expect(s).toEqual({ ok: true, gravacao });
    expect(mudarEstado.mock.calls[0]![1]).toMatchObject({ para: 'em_espera', nota: 'Motivo da espera: fornecedor externo', notaPublica: false });
    expect(adicionarNota).not.toHaveBeenCalled();
    adicionarNota.mockResolvedValue(sucesso({ id: 1 }));
    expect(await colocarEmEspera(contexto({}), espera)).toEqual({ ok: true, gravacao });
    mudarEstado.mockResolvedValue(recusa('regra_violada'));
    expect(await colocarEmEspera(contexto({}), espera)).toEqual({ ok: false, erro: new ErroDeDominio('regra_violada', 'recusado') });
  });

  test('resolução: a categoria gravada e a resolução recusada dão resposta parcial com a versão nova', async () => {
    const semCategoria = { ...COMPLETO, categoria_id: null };
    const classificarDados = vi.fn(async () => sucesso({ id: COMPLETO.id, versao: 8 }));
    resolverIncidente.mockResolvedValue(recusa('regra_violada', 'há tarefas abertas'));
    const ctx = contexto({ lerRegistro: async () => semCategoria, classificar: classificarDados });
    const e = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, codigo: 'resolvido_definitivo', solucao: 'Troquei o cabo de rede.', categoriaId: 3 };
    const r = await resolverComCategoria(ctx, e);
    expect(r).toEqual({
      ok: false, erro: new ErroDeDominio('regra_violada', A.categoriaSemResolucao('há tarefas abertas')),
      parcial: { gravado: 'categoria', versao: 8, faltou: 'há tarefas abertas' },
    });
    expect(resolverIncidente.mock.calls[0]![1]).toMatchObject({ versao: 8 });
    resolverIncidente.mockResolvedValue(sucesso(gravacao));
    expect(await resolverComCategoria(ctx, e)).toEqual({ ok: true, gravacao });
  });

  test('resolução sem categoria nova: um passo só; a recusa da categoria para tudo', async () => {
    resolverIncidente.mockResolvedValue(recusa('regra_violada', 'falta categoria'));
    const e = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, codigo: 'resolvido_definitivo', solucao: 'Troquei o cabo de rede.', categoriaId: null };
    expect(await resolverComCategoria(contexto({ lerRegistro: async () => COMPLETO }), e)).toEqual({ ok: false, erro: new ErroDeDominio('regra_violada', 'falta categoria') });
    const mesma = { ...e, categoriaId: COMPLETO.categoria_id };
    const classificarDados = vi.fn();
    await resolverComCategoria(contexto({ lerRegistro: async () => COMPLETO, classificar: classificarDados }), mesma);
    expect(classificarDados).not.toHaveBeenCalled();
    const recusada = await resolverComCategoria(contexto({ lerRegistro: async () => ({ ...COMPLETO, categoria_id: null }), classificar: async () => recusa('entrada_invalida') }), { ...e, categoriaId: 99 });
    expect(recusada).toEqual({ ok: false, erro: new ErroDeDominio('entrada_invalida', A.categoriaSensivel) });
    const sumiu = await resolverComCategoria(contexto({ lerRegistro: async () => null }), { ...e, categoriaId: 99 });
    expect(!sumiu.ok && sumiu.erro.codigo).toBe('nao_encontrado');
  });

  test('a segunda gravação com o banco fora também é parcial, nunca erro total, e leva a causa', async () => {
    const queda = new FalhaDeDependencia('banco', new Error('XX000'));
    mudarEstado.mockResolvedValue(sucesso(gravacao));
    adicionarNota.mockRejectedValue(queda);
    const r = await colocarEmEspera(contexto({}), espera);
    expect(r).toEqual({
      ok: false, erro: new ErroDeDominio('regra_violada', A.esperaSemPergunta),
      parcial: { gravado: 'espera', versao: 7, faltou: R.falhaDoBanco, falhaDoBanco: queda },
    });
    const semCategoria = { ...COMPLETO, categoria_id: null };
    resolverIncidente.mockRejectedValue(queda);
    const ctx = contexto({ lerRegistro: async () => semCategoria, classificar: async () => sucesso({ id: COMPLETO.id, versao: 8 }) });
    const e = { tarefaId: COMPLETO.id, numero: COMPLETO.numero, versao: COMPLETO.versao, codigo: 'resolvido_definitivo', solucao: 'Troquei o cabo de rede.', categoriaId: 3 };
    expect(await resolverComCategoria(ctx, e)).toEqual({
      ok: false, erro: new ErroDeDominio('regra_violada', A.categoriaSemResolucao(R.falhaDoBanco)),
      parcial: { gravado: 'categoria', versao: 8, faltou: R.falhaDoBanco, falhaDoBanco: queda },
    });
    // Na primeira gravação, a queda continua erro total (nada foi gravado).
    mudarEstado.mockRejectedValue(queda);
    await expect(colocarEmEspera(contexto({}), espera)).rejects.toBe(queda);
  });

  test('reabrir manda o motivo como nota privada', async () => {
    mudarEstado.mockResolvedValue(sucesso(gravacao));
    const r = await reabrir(contexto({}), { tarefaId: 1, numero: 'INC1', versao: 3, motivo: 'voltou a falhar hoje' });
    expect(r.ok).toBe(true);
    expect(mudarEstado.mock.calls[0]![1]).toEqual({ tarefaId: 1, versao: 3, para: 'em_atendimento', motivoEspera: null, nota: 'voltou a falhar hoje', notaPublica: false });
  });
});
