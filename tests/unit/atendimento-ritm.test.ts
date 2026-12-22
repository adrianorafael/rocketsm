// RITM no console e cancelamento do pedido (spec 0028, entrega B): o formato
// real das RPCs (tests/fixtures/requisicoes-formatos.json, tirado do ensaio)
// passa pelos esquemas estritos; as ações do RITM seguem a spec 0004; o motivo
// e a resposta do cancelamento têm limites; os conflitos viram mensagem.
import { describe, expect, test, vi } from 'vitest';
import formatos from '../fixtures/requisicoes-formatos.json';
import * as dados from '@/lib/dados/atendimento';
import { EsquemaCancelarPedido, EsquemaNaoConcluir, MENSAGENS_DAS_ENTRADAS as M } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { acoesDoRitm, aguardando, rotuloDoCancelamento } from '@/lib/dominio/atendimento/ritm';
import { cancelarMeuItem, cancelarMinhaRequisicao } from '@/lib/dados/catalogo';
import { MENSAGENS_DE_APROVACAO } from '@/lib/dominio/aprovacoes/decisao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import type { ContextoDeAcao } from '@/lib/dominio/registros/contexto';

vi.mock('server-only', () => ({}));

const resposta = (r: { data?: unknown; error?: unknown }) => {
  const chamadas: { nome: string; argumentos?: Record<string, unknown> }[] = [];
  const cliente: dados.ClienteAtendimento = {
    rpc(nome, argumentos) {
      chamadas.push({ nome, argumentos });
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null });
    },
    from() {
      throw new Error('sem tabelas');
    },
  };
  return { cliente, chamadas };
};

describe('formato das RPCs do RITM', () => {
  test.each([['ritm_de_quem_atende'], ['ritm_de_quem_so_tem_a_sctask']] as const)('%s passa pelo esquema estrito', async (chave) => {
    const { cliente } = resposta({ data: formatos[chave] });
    await expect(dados.lerRitm(cliente, 'RITM0000072')).resolves.toMatchObject({ numero: formatos[chave].numero });
  });

  test('a tarefa resumida não traz responsável nem prazo; chave a mais é falha de dependência', async () => {
    const lido = dados.Ritm.parse(formatos.ritm_de_quem_so_tem_a_sctask);
    expect(lido.tarefas.filter((t) => !t.completa).every((t) => !('responsavel_nome' in t) && !('prazo_em' in t))).toBe(true);
    const { cliente } = resposta({ data: { ...formatos.ritm_de_quem_atende, contagem_de_itens: 3 } });
    await expect(dados.lerRitm(cliente, 'RITM0000072')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('null quando a pessoa não atende; a prévia e o cancelamento passam pelos esquemas', async () => {
    await expect(dados.lerRitm(resposta({}).cliente, 'RITM0000001')).resolves.toBeNull();
    await expect(dados.lerPreviaDoCancelamento(resposta({ data: formatos.previa }).cliente, 'RITM0000072')).resolves.toMatchObject({ ok: true, valor: formatos.previa });
    expect(dados.PedidoCancelado.parse(formatos.cancelado)).toEqual(formatos.cancelado);
  });

  test('o cancelamento manda o conjunto e traduz 40001 e 40P01', async () => {
    const pedido = { numero: 'RITM0000072', itens: [{ numero: 'RITM0000072', versao: 1 }], motivoId: 4, resposta: 'Pedido em duplicidade.' };
    const ok = resposta({ data: formatos.cancelado });
    await dados.cancelarPedido(ok.cliente, pedido, '00000000-0000-4000-8000-000000000001');
    expect(ok.chamadas[0]).toEqual({
      nome: 'cancelar_pedido_pelo_agente',
      argumentos: { p_numero: pedido.numero, p_itens: pedido.itens, p_motivo_id: 4, p_resposta: pedido.resposta, p_id_correlacao: '00000000-0000-4000-8000-000000000001' },
    });
    for (const [codigo, mensagem] of [['40001', A.pedidoMudou], ['40P01', A.pedidoOcupado]] as const) {
      const r = await dados.cancelarPedido(resposta({ error: { code: codigo } }).cliente, pedido, 'x');
      expect(r).toMatchObject({ ok: false, erro: { codigo: 'conflito_de_versao', message: mensagem } });
    }
  });
});

const CONTEXTO: ContextoDeAcao = {
  id: 1311, numero: 'RITM0001311', tipo: 'item_requisicao', estado: 'em_atendimento', versao: 1, motivoEspera: null, variante: null,
  paiId: null, paiTerminal: null, loteDemoId: null, categoriaPreenchida: false, terminoEm: null, diasUteisDesdeTermino: null,
  ehSolicitante: false, ehBeneficiario: false, podeAtender: true, coordena: false, gestorDeMudancas: false, ehResponsavel: true,
  podeLerInterno: true, podeEscreverInterno: true, grupoAtribuidoId: 10, responsavelId: 'x', filhasAbertas: 0, incidenteGrave: false,
  temProblemaVinculado: false, vinculoPaiId: null, temFilhosPorVinculo: false, duplicadoDeId: null,
};

describe('ações do RITM (RF-RA16)', () => {
  const AGORA = new Date('2026-12-22T12:00:00Z');

  test('sem tarefa aberta conclui; com tarefa aberta, não', () => {
    expect(acoesDoRitm(CONTEXTO, AGORA)).toMatchObject({ concluir: true, naoConcluir: true, esperar: true, retomar: false });
    expect(acoesDoRitm({ ...CONTEXTO, filhasAbertas: 1 }, AGORA).concluir).toBe(false);
  });

  test('em espera oferece retomar; encerrado não oferece nada', () => {
    expect(acoesDoRitm({ ...CONTEXTO, estado: 'em_espera', motivoEspera: 'outro' }, AGORA).retomar).toBe(true);
    for (const estado of ['concluido', 'cancelado', 'nao_concluido']) {
      expect(acoesDoRitm({ ...CONTEXTO, estado }, AGORA)).toEqual({ concluir: false, naoConcluir: false, esperar: false, retomar: false });
    }
  });

  test('quem não atende não recebe ação', () => {
    expect(acoesDoRitm({ ...CONTEXTO, podeAtender: false, ehResponsavel: false }, AGORA)).toEqual({ concluir: false, naoConcluir: false, esperar: false, retomar: false });
  });

  test('textos da tela', () => {
    expect([aguardando('SCTASK0000001'), aguardando(null)]).toEqual(['Aguardando SCTASK0000001', null]);
    expect([rotuloDoCancelamento(1), rotuloDoCancelamento(3)]).toEqual(['Cancelar 1 item', 'Cancelar 3 itens']);
  });
});

describe('entradas do cancelamento e do não concluído (CT-RA04)', () => {
  const base = {
    numero: 'RITM0000072', itens: JSON.stringify([{ numero: 'RITM0000072', versao: 1 }]), motivoId: '4', resposta: 'x'.repeat(10),
  };
  const erro = (entrada: Record<string, string>) => {
    const r = EsquemaCancelarPedido.safeParse(entrada);
    return r.success ? null : r.error.issues[0]?.message;
  };

  test('a resposta vai de 10 a 2.000 caracteres, sem contar os espaços das pontas', () => {
    expect(erro(base)).toBeNull();
    expect(erro({ ...base, resposta: 'x'.repeat(2000) })).toBeNull();
    expect(erro({ ...base, resposta: ` ${'x'.repeat(9)} ` })).toBe(M.respostaAoSolicitante);
    expect(erro({ ...base, resposta: 'x'.repeat(2001) })).toBe(M.respostaAoSolicitante);
  });

  test('motivo vazio e lista de itens ruim são recusados', () => {
    expect(erro({ ...base, motivoId: '' })).toBe(M.motivoDoCancelamento);
    for (const itens of ['[]', 'x', '[{"numero":"INC0000001","versao":1}]', '[{"numero":"RITM0000001","versao":0}]']) {
      expect(erro({ ...base, itens })).not.toBeNull();
    }
  });

  test('o não concluído pede pelo menos 10 caracteres', () => {
    const e = { tarefaId: '1', numero: 'RITM0000072', versao: '1' };
    expect(EsquemaNaoConcluir.safeParse({ ...e, motivo: 'curto' }).success).toBe(false);
    expect(EsquemaNaoConcluir.safeParse({ ...e, motivo: 'O item saiu de linha.' }).success).toBe(true);
  });
});

describe('cancelamento que cruzou com uma decisão (R0231-07)', () => {
  test('o 40P01 do cancelamento do solicitante pede para tentar de novo', async () => {
    const rpc = () => Promise.resolve({ data: null, error: { code: '40P01' } });
    const cliente = { rpc } as unknown as Parameters<typeof cancelarMeuItem>[0];
    const esperado = { ok: false, erro: { codigo: 'conflito_de_versao', message: MENSAGENS_DE_APROVACAO.simultanea } };
    await expect(cancelarMeuItem(cliente, 1, 1, 1, null, 'x')).resolves.toMatchObject(esperado);
    await expect(cancelarMinhaRequisicao(cliente, 1, 1, null, 'x')).resolves.toMatchObject(esperado);
  });
});
