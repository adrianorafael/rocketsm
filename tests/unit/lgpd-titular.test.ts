// Direitos do titular no domínio: pedidos, prazo, atendimento, anonimização,
// esquema estrito da exportação, nome do arquivo, entradas e estado da ação
// (spec 0008: RF-L09, RF-L12, RF-L14 a RF-L16; CT-L08 a CT-L11).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ErroDeDominio, falha, sucesso } from '@/lib/dominio/erros';
import {
  EsquemaAlterarPrazo, EsquemaAnonimizarTitular, EsquemaAtenderPedido, EsquemaExportar, EsquemaFila, EsquemaPedirCorrecao,
  EsquemaPedirEliminacao, EsquemaRegistrarBaseLegal,
} from '@/lib/dominio/lgpd/entradas';
import { estadoDaAdministracao } from '@/lib/dominio/lgpd/estado-da-acao';
import {
  CAMPOS_CORRIGIVEIS, ErroDeBloqueio, EsquemaDaExportacao, FUSO_PADRAO, LIMITE_DE_EXPORTACOES, MENSAGENS_DO_TITULAR as M,
  nomeDoArquivo, PRAZO_DO_PEDIDO_DIAS, pedidoAtrasado, prazoDoPedido, registrosDoBloqueio, validarAnonimizacao,
  validarAtendimento, validarCorrecao, validarEliminacao,
} from '@/lib/dominio/lgpd/titular';

const mensagem = (r: { ok: boolean; erro?: { message: string } }) => (r.ok ? 'ok' : r.erro!.message);

describe('CT-L08 pedido de correção e eliminação (RF-L14)', () => {
  test('campos aparados; vazio fica de fora; justificativa vazia vira nula', () => {
    expect(validarCorrecao({ nome: '  Ana Souza ', cargo: '  ', departamento: undefined, localidade: null }, '   ')).toEqual({
      ok: true, valor: { tipo: 'correcao', campos: { nome: 'Ana Souza' }, justificativa: null },
    });
    expect(validarCorrecao({ localidade: 'Recife' }, ' Mudei ')).toEqual({
      ok: true, valor: { tipo: 'correcao', campos: { localidade: 'Recife' }, justificativa: 'Mudei' },
    });
  });
  test('sem campo, campo longo e justificativa longa são recusados', () => {
    expect(mensagem(validarCorrecao({}))).toBe(M.correcaoSemCampos);
    expect(mensagem(validarCorrecao({ nome: 'x'.repeat(121) }))).toBe(M.campoInvalido);
    expect(mensagem(validarCorrecao({ nome: 'Ana' }, 'x'.repeat(2001)))).toBe(M.justificativaLonga);
    expect(validarCorrecao({ nome: 'x'.repeat(120) }).ok).toBe(true);
  });
  test('eliminação sem campos', () => {
    expect(validarEliminacao()).toEqual({ ok: true, valor: { tipo: 'eliminacao', campos: null, justificativa: null } });
    expect(validarEliminacao(' Saí ')).toEqual({ ok: true, valor: { tipo: 'eliminacao', campos: null, justificativa: 'Saí' } });
    expect(mensagem(validarEliminacao('x'.repeat(2001)))).toBe(M.justificativaLonga);
  });
  test('a lista de campos é a da RPC', () => {
    expect(CAMPOS_CORRIGIVEIS).toEqual(['nome', 'cargo', 'departamento', 'localidade']);
  });
});

describe('CT-L09 prazo e atendimento (RF-L14, RF-L15)', () => {
  test('15 dias corridos; atrasado depois do prazo', () => {
    expect(PRAZO_DO_PEDIDO_DIAS).toBe(15);
    const prazo = prazoDoPedido(new Date('2026-12-06T10:00:00Z'));
    expect(prazo.toISOString()).toBe('2026-12-21T10:00:00.000Z');
    expect(pedidoAtrasado(prazo, new Date('2026-12-21T09:59:59Z'))).toBe(false);
    expect(pedidoAtrasado(prazo, new Date('2026-12-21T10:00:01Z'))).toBe(true);
    expect(LIMITE_DE_EXPORTACOES).toEqual({ quantidade: 3, janelaHoras: 24 });
  });
  test('em análise sem resposta; fechar exige 10 a 2.000 caracteres', () => {
    expect(validarAtendimento('em_analise')).toEqual({ ok: true, valor: { estado: 'em_analise', resposta: null } });
    expect(validarAtendimento('atendida', '  Nome corrigido.  ')).toEqual({ ok: true, valor: { estado: 'atendida', resposta: 'Nome corrigido.' } });
    expect(mensagem(validarAtendimento('negada', 'curta'))).toBe(M.respostaObrigatoria);
    expect(mensagem(validarAtendimento('negada', null))).toBe(M.respostaObrigatoria);
    expect(mensagem(validarAtendimento('em_analise', 'x'.repeat(2001)))).toBe(M.respostaObrigatoria);
  });
});

describe('CT-L10 anonimização pelo administrador (RF-L09)', () => {
  test('motivo e confirmação', () => {
    expect(validarAnonimizacao('  Desligamento confirmado ', ' a@b ')).toEqual({ ok: true, valor: { motivo: 'Desligamento confirmado', confirmacao: 'a@b' } });
    expect(mensagem(validarAnonimizacao('curto', 'a@b'))).toBe(M.motivoObrigatorio);
    expect(mensagem(validarAnonimizacao('x'.repeat(301), 'a@b'))).toBe(M.motivoObrigatorio);
    expect(mensagem(validarAnonimizacao('Desligamento confirmado', '  '))).toBe(M.confirmacaoNaoConfere);
  });
  test('números do bloqueio lidos do detalhe JSON', () => {
    expect(registrosDoBloqueio('["INC0000003","APR0000001"]')).toEqual(['INC0000003', 'APR0000001']);
    expect(registrosDoBloqueio('[1]')).toEqual([]);
    expect(registrosDoBloqueio('{"a":1}')).toEqual([]);
    expect(registrosDoBloqueio('não é json')).toEqual([]);
    expect(registrosDoBloqueio(undefined)).toEqual([]);
  });
  test('ErroDeBloqueio é regra violada com os números', () => {
    const e = new ErroDeBloqueio(['INC0000003']);
    expect(e).toBeInstanceOf(ErroDeDominio);
    expect([e.codigo, e.message, e.name, e.registros]).toEqual(['regra_violada', M.bloqueado, 'ErroDeBloqueio', ['INC0000003']]);
  });
});

function exportacao(extra: Record<string, unknown> = {}) {
  return {
    formato: 'feedsm.meus-dados.v1',
    gerado_em: '2026-12-06T12:00:00+00:00',
    perfil: {
      id: '00000000-0000-4000-8000-000000000001', nome: 'Ana', email: 'ana@exemplo.test', telefone: null, cargo: null, // scan-secrets:allow (fictício)
      departamento: null, localidade: null, nome_exibicao: null, tem_gestor: true, vip: false, criado_em: '2026-01-01T00:00:00+00:00',
    },
    preferencias: { pagina_inicial: null, painel_inicial: null, tema: 'claro', densidade: null, fuso: null },
    papeis: ['solicitante'],
    grupos: [],
    registros: [{
      numero: 'INC0000001', tipo: 'incidente', estado: 'novo', titulo: 'Impressora', descricao: null, prioridade: 'P3',
      criado_em: '2026-12-01T00:00:00+00:00', resolvido_em: null, fechado_em: null, seu_papel: ['solicitante'],
      solicitante: 'voce', beneficiario: null, item: null, respostas: null,
      notas_publicas: [{ criado_em: '2026-12-01T01:00:00+00:00', corpo: 'Oi', autoria: 'atendimento' }],
    }],
    pedidos: [{
      tipo: 'correcao', estado: 'recebida', campos: { nome: 'Ana S.' }, justificativa: null, resposta: null,
      criado_em: '2026-12-01T00:00:00+00:00', prazo_em: '2026-12-16T00:00:00+00:00', atendida_em: null,
    }],
    acessos_de_terceiros: [{ recurso: 'perfil_completo', acessado_em: '2026-11-01T00:00:00+00:00' }],
    ...extra,
  };
}

describe('CT-L11 esquema estrito da exportação e nome do arquivo (RF-L12)', () => {
  test('o formato v1 passa', () => {
    expect(EsquemaDaExportacao.safeParse(exportacao()).success).toBe(true);
  });
  test('a saída real da função no ensaio passa pelo esquema (paridade com o SQL)', () => {
    const real = (JSON.parse(readFileSync('tests/fixtures/lgpd-exportacao.json', 'utf8')) as { exportacao: unknown }).exportacao;
    const r = EsquemaDaExportacao.safeParse(real);
    expect(r.error?.issues ?? []).toEqual([]);
    expect(r.data?.registros.some((x) => x.notas_publicas.length > 0)).toBe(true);
    expect(r.data?.acessos_de_terceiros).toHaveLength(1);
  });
  test('chave a mais em qualquer nível é recusada (nada de dado não previsto)', () => {
    expect(EsquemaDaExportacao.safeParse(exportacao({ notas_privadas: [] })).success).toBe(false);
    const comAutor = exportacao();
    (comAutor.registros[0]!.notas_publicas[0] as Record<string, unknown>).autor_id = 'x';
    expect(EsquemaDaExportacao.safeParse(comAutor).success).toBe(false);
    const comGestor = exportacao();
    (comGestor.perfil as Record<string, unknown>).gestor_id = 'x';
    expect(EsquemaDaExportacao.safeParse(comGestor).success).toBe(false);
    const comLeitor = exportacao();
    (comLeitor.acessos_de_terceiros[0] as Record<string, unknown>).leitor_id = 'x';
    expect(EsquemaDaExportacao.safeParse(comLeitor).success).toBe(false);
  });
  test('autoria e pessoa só nos valores previstos', () => {
    const r = exportacao();
    (r.registros[0] as Record<string, unknown>).solicitante = 'Bia';
    expect(EsquemaDaExportacao.safeParse(r).success).toBe(false);
  });
  test('arquivo pelo dia local; fuso nulo ou inválido usa o padrão', () => {
    const t = new Date('2026-12-07T01:30:00Z');
    expect(nomeDoArquivo(t, 'UTC')).toBe('meus-dados-2026-12-07.json');
    expect(nomeDoArquivo(t, null)).toBe('meus-dados-2026-12-06.json');
    expect(nomeDoArquivo(t, 'Lugar/Nenhum')).toBe('meus-dados-2026-12-06.json');
    expect(FUSO_PADRAO).toBe('America/Sao_Paulo');
  });
});

describe('entradas das ações e estado da administração (RF-L16)', () => {
  test('correção e eliminação: vazio vira ausente', () => {
    expect(EsquemaPedirCorrecao.parse({ nome: ' Ana ', cargo: '' })).toEqual({ nome: ' Ana ' });
    expect(EsquemaPedirEliminacao.parse({})).toEqual({});
    expect(EsquemaExportar.parse({ qualquer: 'x' })).toEqual({});
    expect(EsquemaFila.parse({})).toEqual({});
  });
  test('atendimento, anonimização, prazo e base legal', () => {
    expect(EsquemaAtenderPedido.parse({ id: '3', estado: 'negada', resposta: 'Sem base' })).toEqual({ id: 3, estado: 'negada', resposta: 'Sem base' });
    expect(EsquemaAtenderPedido.safeParse({ id: '3', estado: 'apagada' }).success).toBe(false);
    const id = '00000000-0000-4000-8000-000000000001';
    expect(EsquemaAnonimizarTitular.parse({ titularId: id, confirmacao: 'a', motivo: 'b', pedidoId: '' })).toEqual({ titularId: id, confirmacao: 'a', motivo: 'b' });
    expect(EsquemaAnonimizarTitular.parse({ titularId: id, confirmacao: 'a', motivo: 'b', pedidoId: '7' }).pedidoId).toBe(7);
    expect(EsquemaAnonimizarTitular.safeParse({ titularId: 'x', confirmacao: 'a', motivo: 'b' }).success).toBe(false);
    expect(EsquemaAlterarPrazo.parse({ categoria: 'notificacoes', prazo: '90', motivo: 'm' })).toEqual({ categoria: 'notificacoes', prazo: 90, motivo: 'm' });
    expect(EsquemaAlterarPrazo.safeParse({ categoria: 'X;drop', prazo: '90', motivo: 'm' }).success).toBe(false);
    expect(EsquemaRegistrarBaseLegal.parse({ codigo: 'prestar_servico', baseLegal: 'Contrato', motivo: 'm' }).codigo).toBe('prestar_servico');
  });
  test('bloqueio leva os números em campos; o resto segue o padrão', () => {
    expect(estadoDaAdministracao(falha(new ErroDeBloqueio(['INC1', 'APR2'])))).toEqual({
      ok: false, codigo: 'regra_violada', mensagem: M.bloqueado, campos: { registros: 'INC1, APR2' },
    });
    expect(estadoDaAdministracao(falha(new ErroDeDominio('nao_encontrado', M.naoEncontrado)))).toEqual({ ok: false, codigo: 'nao_encontrado', mensagem: M.naoEncontrado });
    expect(estadoDaAdministracao(sucesso(1))).toEqual({ ok: true, valor: 1 });
  });
});
