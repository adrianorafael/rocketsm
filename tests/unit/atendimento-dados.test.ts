// Acesso a dados do console do atendimento (spec 0023, CT-Q05): o formato
// real das RPCs (tests/fixtures/atendimento-formatos.json, tirado do ensaio)
// passa pelos esquemas estritos; chave a mais ou faltando é FalhaDeDependencia;
// o SQLSTATE vira código de domínio.
import { describe, expect, test, vi } from 'vitest';
import formatos from '../fixtures/atendimento-formatos.json';
import * as dados from '@/lib/dados/atendimento';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';

vi.mock('server-only', () => ({}));

type Resposta = { data: unknown; error: unknown };
type Operacao = { tabela: string; colunas: string; filtros: [string, string, unknown][]; ordem?: string; limite?: number };

/** Cliente mínimo: `rpc` responde por nome; `from` registra a consulta e responde por tabela. */
function cliente(rpcs: Record<string, Resposta | (() => never)>, tabelas: Record<string, unknown[]> = {}) {
  const chamadas: { nome: string; argumentos?: Record<string, unknown> }[] = [];
  const consultas: Operacao[] = [];
  const c: dados.ClienteAtendimento = {
    rpc(nome, argumentos) {
      chamadas.push({ nome, argumentos });
      const r = rpcs[nome];
      if (typeof r === 'function') return r();
      return Promise.resolve(r ?? { data: null, error: { code: 'XX000' } });
    },
    from(tabela) {
      return {
        select(colunas: string) {
          const op: Operacao = { tabela, colunas, filtros: [] };
          consultas.push(op);
          const q = {
            eq(col: string, v: unknown) { op.filtros.push(['eq', col, v]); return q; },
            in(col: string, v: unknown) { op.filtros.push(['in', col, v]); return q; },
            order(col: string) { op.ordem = col; return q; },
            limit(n: number) { op.limite = n; return q; },
            then(ok: (r: Resposta) => unknown, erro?: (e: unknown) => unknown) {
              const linhas = tabelas[tabela];
              const r: Resposta = linhas === undefined ? { data: null, error: { code: '42P01' } } : { data: linhas, error: null };
              return Promise.resolve(r).then(ok, erro);
            },
          };
          return q;
        },
      };
    },
  };
  return { c, chamadas, consultas };
}
const ok = (data: unknown): Resposta => ({ data, error: null });
const erro = (code: string): Resposta => ({ data: null, error: { code, message: 'texto do banco' } });
const PEDIDO: dados.PedidoDaFila = {
  fila: 'do_meu_grupo', grupoId: null, filtros: { estado: 'abertos' }, ordem: 'prazo', sentido: 'asc', cursor: null, limite: 50,
};

describe('formatos reais das RPCs (CT-Q05)', () => {
  test('a fila, a fila vazia fora do grupo, o resumo e a atividade passam', async () => {
    const f = cliente({ ler_fila_do_atendimento: ok(formatos.fila) });
    const r = await dados.lerFila(f.c, PEDIDO);
    expect(r.ok && r.valor.linhas.length).toBe(formatos.fila.linhas.length);
    expect(f.chamadas[0]!.argumentos).toEqual({
      p_fila: 'do_meu_grupo', p_grupo_id: null, p_filtros: { estado: 'abertos' }, p_ordem: 'prazo', p_sentido: 'asc', p_cursor: null, p_limite: 50,
    });
    const vazia = await dados.lerFila(cliente({ ler_fila_do_atendimento: ok(formatos.fila_vazia_fora) }).c, PEDIDO);
    expect(vazia.ok && vazia.valor.fora_do_grupo).toBe(true);
    const resumo = await dados.lerResumo(cliente({ resumo_do_atendimento: ok(formatos.resumo) }).c);
    expect(resumo.ok && resumo.valor).toEqual(formatos.resumo);
    const atividade = await dados.lerAtividade(cliente({ ler_atividade_do_registro: ok(formatos.atividade) }).c, 1, 'tudo', null, 30);
    expect(atividade.ok && atividade.valor?.itens.length).toBe(formatos.atividade.itens.length);
    const semRegistro = await dados.lerAtividade(cliente({ ler_atividade_do_registro: ok(null) }).c, 1, 'tudo', null, 30);
    expect(semRegistro.ok && semRegistro.valor).toBeNull();
  });

  test('a linha completa, o histórico e a tarefa passam (spec 0024)', async () => {
    const linha = await dados.lerLinhaCompleta(cliente({ ler_linha_do_tempo: ok(formatos.linha) }).c, 1, 'tudo', true, null, 3);
    expect(linha.ok && linha.valor?.itens).toHaveLength(formatos.linha.itens.length);
    const h = await dados.lerHistorico(cliente({ ler_historico_do_registro: ok(formatos.historico) }).c, 1, null, 4);
    expect(h.ok && h.valor.itens).toHaveLength(formatos.historico.itens.length);
    const t = await dados.lerTarefaDeIncidente(cliente({ ler_tarefa_de_incidente: ok(formatos.tarefa) }).c, 'ITASK0000011');
    expect(t?.pai?.numero).toBe(formatos.tarefa.pai.numero);
    expect(await dados.lerTarefaDeIncidente(cliente({ ler_tarefa_de_incidente: ok(null) }).c, 'ITASK0000011')).toBeNull();
    await expect(dados.lerHistorico(cliente({ ler_historico_do_registro: ok({ ...formatos.historico, ip: 'x' }) }).c, 1, null, 4))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('o registro: completo, de tarefa sem solicitante, sem leitura interna e inexistente', async () => {
    for (const chave of ['registro_completo', 'registro_tarefa_sem_solicitante', 'registro_sem_interno'] as const) {
      const r = await dados.lerRegistro(cliente({ ler_registro_do_atendimento: ok(formatos[chave]) }).c, 'INC10000074');
      expect(r?.numero).toBe(formatos[chave].numero);
    }
    expect(await dados.lerRegistro(cliente({ ler_registro_do_atendimento: ok(formatos.registro_inexistente) }).c, 'INC0000001')).toBeNull();
  });

  test('assumir (os três resultados) e classificar', async () => {
    for (const chave of ['assumido', 'ja_responsavel', 'ja_assumido'] as const) {
      const r = await dados.assumir(cliente({ assumir_registro: ok(formatos[chave]) }).c, 199, 'corr');
      expect(r.ok && r.valor.resultado).toBe(formatos[chave].resultado);
    }
    const f = cliente({ classificar_registro: ok(formatos.classificado) });
    const r = await dados.classificar(f.c, {
      tarefaId: 200, versao: 1, titulo: 't', descricao: null, categoriaId: 3, servicoId: null, sistemasAfetados: null,
    }, 'corr');
    expect(r.ok && r.valor).toEqual({ id: 200, versao: 2 });
    expect(f.chamadas[0]!.argumentos).toMatchObject({ p_tarefa_id: 200, p_versao: 1, p_categoria_id: 3, p_id_correlacao: 'corr' });
  });
});

describe('esquema estrito e falhas (CT-Q05)', () => {
  test('chave a mais ou faltando na resposta é FalhaDeDependencia', async () => {
    const aMais = { ...formatos.resumo, extra: 1 };
    await expect(dados.lerResumo(cliente({ resumo_do_atendimento: ok(aMais) }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const faltando: Record<string, unknown> = { ...formatos.resumo };
    delete faltando.sla_violado;
    await expect(dados.lerResumo(cliente({ resumo_do_atendimento: ok(faltando) }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const linha = { ...formatos.fila.linhas[0], senha: 'x' };
    await expect(dados.lerFila(cliente({ ler_fila_do_atendimento: ok({ ...formatos.fila, linhas: [linha] }) }).c, PEDIDO))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
    const semInterno = { ...formatos.registro_sem_interno, corpo: 'vazou' };
    await expect(dados.lerRegistro(cliente({ ler_registro_do_atendimento: ok(semInterno) }).c, 'INC1')).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerAtividade(cliente({ ler_atividade_do_registro: ok({ ...formatos.atividade, cursor: ['a'] }) }).c, 1, 'tudo', null, 30))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('o SQLSTATE vira código de domínio; o desconhecido e a exceção viram FalhaDeDependencia', async () => {
    const casos: [string, string][] = [['P0002', 'nao_encontrado'], ['42501', 'sem_permissao'], ['40001', 'conflito_de_versao'], ['23514', 'regra_violada'], ['22023', 'entrada_invalida']];
    for (const [code, codigo] of casos) {
      const r = await dados.classificar(cliente({ classificar_registro: erro(code) }).c, {
        tarefaId: 1, versao: 1, titulo: 't', descricao: null, categoriaId: null, servicoId: null, sistemasAfetados: null,
      }, 'c');
      expect(!r.ok && r.erro.codigo).toBe(codigo);
      expect(!r.ok && r.erro.message).not.toContain('texto do banco');
    }
    const semGrupo = await dados.assumir(cliente({ assumir_registro: erro('22023') }).c, 1, 'c');
    expect(!semGrupo.ok && semGrupo.erro.message).toBe(A.assumirSemGrupo);
    await expect(dados.lerResumo(cliente({ resumo_do_atendimento: erro('XX000') }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerResumo(cliente({ resumo_do_atendimento: { data: null, error: { message: 'sem código' } } }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerResumo(cliente({ resumo_do_atendimento: () => { throw new Error('rede'); } }).c)).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerRegistro(cliente({ ler_registro_do_atendimento: erro('42501') }).c, 'INC1')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('valor fora da lista fechada não chega ao banco (RF-Q11)', async () => {
    const f = cliente({});
    const r = await dados.lerFila(f.c, { ...PEDIDO, ordem: 'senha' as dados.PedidoDaFila['ordem'] });
    expect(!r.ok && r.erro.codigo).toBe('entrada_invalida');
    expect((await dados.lerFila(f.c, { ...PEDIDO, fila: 'todas' as dados.PedidoDaFila['fila'] })).ok).toBe(false);
    expect((await dados.lerFila(f.c, { ...PEDIDO, sentido: 'x' as dados.PedidoDaFila['sentido'] })).ok).toBe(false);
    expect(f.chamadas).toHaveLength(0);
  });
});

describe('referências pela Data API', () => {
  test('calendários: uma leitura por tabela, horários cortados em HH:MM', async () => {
    const f = cliente({}, {
      calendarios: [{ id: 10, fuso: 'America/Sao_Paulo', vinte_quatro_sete: false }, { id: 11, fuso: 'UTC', vinte_quatro_sete: true }],
      horarios_expediente: [{ calendario_id: 10, dia_semana: 1, inicio: '08:00:00', fim: '17:00:00' }],
      feriados: [{ calendario_id: 10, data: '2026-12-25' }],
    });
    const m = await dados.lerCalendarios(f.c, [10, 11, 10]);
    expect(m.get(10)).toEqual({ fuso: 'America/Sao_Paulo', vinteQuatroSete: false, horarios: [{ diaSemana: 1, inicio: '08:00', fim: '17:00' }], feriados: ['2026-12-25'] });
    expect(m.get(11)?.horarios).toEqual([]);
    expect(f.consultas.map((c) => c.tabela)).toEqual(['calendarios', 'horarios_expediente', 'feriados']);
    expect(f.consultas[0]!.filtros).toEqual([['in', 'id', [10, 11]]]);
    expect((await dados.lerCalendarios(f.c, [])).size).toBe(0);
    await expect(dados.lerCalendarios(cliente({}, {}).c, [1])).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('as listas do incidente: só ativas, sem os códigos do sistema e sem categoria sensível', async () => {
    const f = cliente({}, {
      motivos_espera: [{ codigo: 'aguardando_usuario', rotulo: 'Aguardando usuário', pausa_sla: true }],
      codigos_resolucao: [
        { codigo: 'resolvido_definitivo', rotulo: 'Resolvido', de_sistema: false },
        { codigo: 'duplicado', rotulo: 'Duplicado', de_sistema: false },
        { codigo: 'automatico', rotulo: 'Automático', de_sistema: true },
      ],
      motivos_cancelamento: [{ id: 1, rotulo: 'Aberto por engano', uso: 'agente', exige_texto: false }],
      categorias_registro: [{ id: 3, nome: 'Hardware' }],
      servicos: [{ id: 4, nome: 'E-mail' }],
      grupos: [{ id: 5, nome: 'Service Desk N1' }],
    });
    const r = await dados.lerReferenciasDoIncidente(f.c);
    expect(r).toEqual({
      motivosDeEspera: [{ codigo: 'aguardando_usuario', rotulo: 'Aguardando usuário', pausaSla: true }],
      codigosDeResolucao: [{ codigo: 'resolvido_definitivo', rotulo: 'Resolvido' }],
      motivosDeCancelamento: [{ id: 1, rotulo: 'Aberto por engano', exigeTexto: false }],
      categorias: [{ id: 3, nome: 'Hardware' }], servicos: [{ id: 4, nome: 'E-mail' }], grupos: [{ id: 5, nome: 'Service Desk N1' }],
    });
    const cat = f.consultas.find((c) => c.tabela === 'categorias_registro');
    expect(cat?.filtros).toEqual([['eq', 'ativo', true], ['eq', 'tipo', 'incidente'], ['eq', 'sensivel', false]]);
    expect(cat?.limite).toBe(dados.TETO_DAS_LISTAS);
  });

  test('membros ativos por nome e o grupo da rota', async () => {
    const f = cliente({}, {
      membros_grupo: [{ usuario_id: 'a' }, { usuario_id: 'b' }, { usuario_id: 'c' }],
      perfis: [{ id: 'a', nome: 'Otávio Lima', ativo: true }, { id: 'b', nome: 'Joana Prado', ativo: true }, { id: 'c', nome: 'Inativo', ativo: false }],
      grupos: [{ id: 5, nome: 'Service Desk N1', ativo: true }],
    });
    expect(await dados.lerMembrosDoGrupo(f.c, 5)).toEqual([{ id: 'b', nome: 'Joana Prado' }, { id: 'a', nome: 'Otávio Lima' }]);
    expect(await dados.lerMembrosDoGrupo(cliente({}, { membros_grupo: [] }).c, 5)).toEqual([]);
    expect(await dados.lerGrupo(f.c, 5)).toEqual({ id: 5, nome: 'Service Desk N1' });
    expect(await dados.lerGrupo(cliente({}, { grupos: [{ id: 5, nome: 'X', ativo: false }] }).c, 5)).toBeNull();
    expect(await dados.lerGrupo(cliente({}, { grupos: [] }).c, 5)).toBeNull();
  });
});
