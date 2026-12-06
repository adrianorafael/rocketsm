// Regras de atribuição, nota e tarefa filha; contexto da decisão; entradas
// (spec 0004: RF-N07 a RF-N15; CT-N09 a CT-N12; RN-006 a RN-011, RN-351, RN-368, RF-163).
import { describe, expect, test } from 'vitest';
import { pontaDoVinculo, quemDe, sinaisDoRegistro } from '@/lib/dominio/registros/contexto';
import { contexto } from './apoio/registros';
import {
  EsquemaAdicionarNota,
  EsquemaAtribuir,
  EsquemaCancelar,
  EsquemaCriarTarefaFilha,
  EsquemaMudarEstado,
  EsquemaRegistrarIncidente,
  EsquemaResolverIncidente,
  EsquemaResponderSolucao,
  EsquemaVincular,
  MENSAGENS_DE_ENTRADA,
} from '@/lib/dominio/registros/entradas';
import { MENSAGENS_DE_REGISTRO as M, MENSAGENS_DE_TRANSICAO } from '@/lib/dominio/registros/mensagens';
import { decidirAtribuicao, decidirNota, decidirTarefaFilha, estadoCancelado } from '@/lib/dominio/registros/regras';


const erro = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => {
  if (r.ok) throw new Error('esperava recusa');
  return [r.erro!.codigo, r.erro!.message];
};

describe('quem pede, a partir do contexto do banco', () => {
  test('atendente: agente, coordenador, responsável e gestor só em mudança', () => {
    expect([...quemDe(contexto({ coordena: true, ehResponsavel: true, gestorDeMudancas: true }), true)].sort()).toEqual(
      ['agente_do_grupo', 'coordenador', 'responsavel'].sort(),
    );
    expect([...quemDe(contexto({ tipo: 'mudanca', gestorDeMudancas: true, podeAtender: false }), true)]).toEqual(['gestor_de_mudancas']);
    expect([...quemDe(contexto({ tipo: 'tarefa_mudanca', gestorDeMudancas: true }), true)]).toContain('gestor_de_mudancas');
    expect(quemDe(contexto({ podeAtender: false, coordena: true }), true).size).toBe(0);
  });

  test('como solicitante: só solicitante e beneficiário, nunca os papéis de atendente', () => {
    expect([...quemDe(contexto({ ehSolicitante: true, ehBeneficiario: true }), false)]).toEqual(['solicitante', 'beneficiario']);
    expect(quemDe(contexto(), false).size).toBe(0);
    expect(quemDe(contexto({ ehSolicitante: true }), true).has('solicitante')).toBe(false);
  });

  test('sinais nulos (sem leitura interna) nunca liberam guarda', () => {
    const s = sinaisDoRegistro(contexto({ grupoAtribuidoId: null, filhasAbertas: null, incidenteGrave: null, temProblemaVinculado: null, paiTerminal: null }));
    expect(s).toMatchObject({ grupoPreenchido: false, filhasAbertas: 1, incidenteGrave: false, temProblemaVinculado: false, paiTerminal: true });
    expect(sinaisDoRegistro(contexto({ paiTerminal: false, filhasAbertas: 2 }))).toMatchObject({ paiTerminal: false, filhasAbertas: 2, grupoPreenchido: true });
  });

  test('ponta do vínculo', () => {
    expect(pontaDoVinculo(contexto({ vinculoPaiId: 3, temFilhosPorVinculo: null, duplicadoDeId: 9, temProblemaVinculado: false }))).toEqual({
      id: 7, tipo: 'incidente', estado: 'em_atendimento', loteDemoId: null, paiPorVinculoId: 3, temFilhosPorVinculo: false, duplicadoDeId: 9,
      temProblemaCausador: false,
    });
    expect(pontaDoVinculo(contexto({ temProblemaVinculado: null })).temProblemaCausador).toBe(true);
    expect(pontaDoVinculo(contexto({ temProblemaVinculado: true })).temProblemaCausador).toBe(true);
  });
});

describe('atribuição (CT-N09; RN-008)', () => {
  test('troca de grupo exige motivo; primeira atribuição não', () => {
    expect(erro(decidirAtribuicao(contexto(), { grupoId: 2, responsavelId: null, motivo: '  ' }))).toEqual(['regra_violada', M.motivoDeReatribuicao]);
    expect(erro(decidirAtribuicao(contexto(), { grupoId: 2, responsavelId: null, motivo: null }))[1]).toBe(M.motivoDeReatribuicao);
    expect(decidirAtribuicao(contexto(), { grupoId: 2, responsavelId: null, motivo: 'Rede' })).toEqual({ ok: true, valor: { trocaDeGrupo: true } });
    expect(decidirAtribuicao(contexto({ grupoAtribuidoId: null }), { grupoId: 2, responsavelId: null, motivo: null })).toEqual({ ok: true, valor: { trocaDeGrupo: false } });
  });

  test('só responsável muda; nada mudando recusa; sem atender, 403', () => {
    expect(decidirAtribuicao(contexto(), { grupoId: 1, responsavelId: 'u', motivo: null }).ok).toBe(true);
    expect(erro(decidirAtribuicao(contexto(), { grupoId: 1, responsavelId: null, motivo: null }))).toEqual(['regra_violada', M.semMudancaDeAtribuicao]);
    expect(erro(decidirAtribuicao(contexto({ podeAtender: false }), { grupoId: 2, responsavelId: null, motivo: 'x' }))[0]).toBe('sem_permissao');
  });
});

describe('notas (CT-N10; RN-011, RN-351, RN-368)', () => {
  test('privada só para quem escreve no interno', () => {
    expect(decidirNota(contexto(), true).ok).toBe(true);
    expect(erro(decidirNota(contexto({ podeEscreverInterno: false }), true))).toEqual(['sem_permissao', M.notaPrivadaSemAcesso]);
  });

  test('pública: não em tarefa filha nem em encerrado', () => {
    expect(decidirNota(contexto({ podeEscreverInterno: false }), false).ok).toBe(true);
    expect(erro(decidirNota(contexto({ tipo: 'tarefa_incidente', estado: 'aberta' }), false))).toEqual(['regra_violada', M.notaPublicaEmTarefa]);
    expect(erro(decidirNota(contexto({ estado: 'fechado' }), false))).toEqual(['regra_violada', M.notaPublicaEmEncerrado]);
    expect(decidirNota(contexto({ estado: 'resolvido' }), false).ok).toBe(true);
  });
});

describe('tarefa filha (CT-N11; RF-163)', () => {
  test('tipo da filha pelo pai', () => {
    expect(decidirTarefaFilha(contexto(), null)).toEqual({ ok: true, valor: 'tarefa_incidente' });
    expect(decidirTarefaFilha(contexto({ tipo: 'problema', estado: 'em_analise' }), null)).toEqual({ ok: true, valor: 'tarefa_problema' });
    expect(decidirTarefaFilha(contexto({ tipo: 'mudanca', estado: 'rascunho' }), 'teste')).toEqual({ ok: true, valor: 'tarefa_mudanca' });
  });

  test('recusas: sem atender, pai encerrado, tipo sem tarefa, CTASK sem fase', () => {
    expect(erro(decidirTarefaFilha(contexto({ podeAtender: false }), null))).toEqual(['sem_permissao', MENSAGENS_DE_TRANSICAO.semPermissao]);
    expect(erro(decidirTarefaFilha(contexto({ estado: 'cancelado' }), null))).toEqual(['regra_violada', M.paiNaoAceitaTarefa]);
    expect(erro(decidirTarefaFilha(contexto({ tipo: 'item_requisicao', estado: 'aberto' }), null))).toEqual(['regra_violada', M.paiNaoAceitaTarefa]);
    expect(erro(decidirTarefaFilha(contexto({ tipo: 'mudanca', estado: 'rascunho' }), null))).toEqual(['regra_violada', M.faseObrigatoria]);
  });

  test('estado de cancelamento por tipo', () => {
    expect(['incidente', 'item_requisicao', 'problema'].map((t) => estadoCancelado(t as 'incidente'))).toEqual(['cancelado', 'cancelado', 'cancelado']);
    expect(estadoCancelado('mudanca')).toBe('cancelada');
    expect(estadoCancelado('tarefa_incidente')).toBe('cancelada');
  });
});

describe('entradas (CT-N12; R6)', () => {
  const PESSOA = '00000000-0000-0000-0000-000000000010';

  test('registrar incidente: obrigatórios, limites e opcionais vazios', () => {
    const ok = EsquemaRegistrarIncidente.safeParse({
      titulo: '  Impressora parada ', descricao: 'Sem toner', solicitanteId: PESSOA, impacto: 'medio', urgencia: 'alta',
      grupoId: '3', categoriaId: '', servicoId: undefined, sistemasAfetados: '', responsavelId: '',
    });
    expect(ok.success && ok.data).toMatchObject({ titulo: 'Impressora parada', grupoId: 3, categoriaId: null, servicoId: null, responsavelId: null });
    const ruim = EsquemaRegistrarIncidente.safeParse({ titulo: 'Oi', descricao: '', solicitanteId: 'x', impacto: 'enorme', urgencia: 'alta', grupoId: '-1' });
    expect(ruim.success).toBe(false);
    const mensagens = ruim.error!.issues.map((i) => i.message);
    expect(mensagens).toEqual(expect.arrayContaining([MENSAGENS_DE_ENTRADA.titulo, MENSAGENS_DE_ENTRADA.obrigatorio, MENSAGENS_DE_ENTRADA.pessoa, MENSAGENS_DE_ENTRADA.impacto, MENSAGENS_DE_ENTRADA.grupo]));
  });

  test('mudar estado, atribuir, tarefa filha, nota, vínculo, resolver, cancelar e responder', () => {
    expect(EsquemaMudarEstado.parse({ tarefaId: '7', versao: '3', para: 'em_espera', motivoEspera: 'outro', nota: '', notaPublica: 'on' })).toEqual({
      tarefaId: 7, versao: 3, para: 'em_espera', motivoEspera: 'outro', nota: null, notaPublica: true,
    });
    expect(EsquemaMudarEstado.safeParse({ tarefaId: 7, versao: 0, para: 'x' }).success).toBe(false);
    expect(EsquemaAtribuir.parse({ tarefaId: 7, versao: 1, grupoId: 2, responsavelId: PESSOA, motivo: ' Rede ' })).toMatchObject({ motivo: 'Rede' });
    expect(EsquemaCriarTarefaFilha.safeParse({ paiId: 7, titulo: 'Trocar cabo', grupoId: 2, fase: 'deploy' }).success).toBe(false);
    expect(EsquemaCriarTarefaFilha.parse({ paiId: 7, titulo: 'Trocar cabo', grupoId: 2 })).toMatchObject({ fase: null, descricao: null });
    expect(EsquemaAdicionarNota.parse({ tarefaId: 7, corpo: 'Oi', privada: false })).toEqual({ tarefaId: 7, corpo: 'Oi', privada: false });
    expect(EsquemaAdicionarNota.safeParse({ tarefaId: 7, corpo: '   ', privada: true }).success).toBe(false);
    expect(EsquemaVincular.safeParse({ origemId: 1, destinoId: 2, tipo: 'irmao' }).success).toBe(false);
    expect(EsquemaResolverIncidente.safeParse({ tarefaId: 7, versao: 1, codigo: 'resolvido_definitivo', solucao: 'curta' }).success).toBe(false);
    expect(EsquemaCancelar.parse({ tarefaId: 7, versao: 1, motivoId: '4', observacao: '' })).toMatchObject({ motivoId: 4, observacao: null });
    expect(EsquemaResponderSolucao.parse({ tarefaId: 7, versao: 1, resolvido: 'false', motivo: 'Voltou' })).toMatchObject({ resolvido: false });
  });
});

describe('estado da ação de registro (RF-N17)', () => {
  test('erro sem campo cai em formulario; repetido no mesmo campo guarda a primeira mensagem', async () => {
    const { z } = await import('zod');
    const { estadoDaValidacao } = await import('@/lib/dominio/registros/estado-da-acao');
    const r = z.object({ a: z.string().min(3, 'curta').regex(/x/, 'sem x') }).refine(() => false, 'geral').safeParse({ a: 'b' });
    const estado = estadoDaValidacao(r.error!);
    expect(estado.ok ? {} : estado.campos).toEqual({ a: 'curta', formulario: 'geral' });
    const geral = z.object({ a: z.string() }).refine(() => false, 'geral').safeParse({ a: 'ok' });
    const e2 = estadoDaValidacao(geral.error!);
    expect(e2.ok ? {} : e2.campos).toEqual({ formulario: 'geral' });
  });
});
