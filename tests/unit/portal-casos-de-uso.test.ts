// Spec 0025: leituras de forma fixa do portal (CT-O03) e casos de uso do
// relato, do INC do solicitante, da prévia, da busca e da sugestão com
// limite (CT-O04), com o cliente do Supabase simulado.
import { describe, expect, test, vi } from 'vitest';
import { criarClienteFalso, type OperacaoDeTabela, USUARIO } from './apoio/supabase-falso';
import type { ContextoCatalogo } from '@/lib/casos-de-uso/catalogo/contexto';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import { LIMITES } from '@/lib/dominio/autenticacao';
import * as portal from '@/lib/dados/portal';
import { buscarNoPortalCompleto, listarArtigosDaBase, POR_PAGINA_DA_BUSCA } from '@/lib/casos-de-uso/portal/busca';
import {
  cancelarMeuIncidenteDoPortal, enviarMensagemDoPortal, lerIncidenteParaTela, lerNotasFormatadas, lerRelatarDeNovo, previaDoCancelamento,
  relatarProblema, sugerirComLimite,
} from '@/lib/casos-de-uso/portal/solicitante';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/observabilidade', () => ({ log: { info: vi.fn(), erro: vi.fn(), aviso: vi.fn() }, pilhaSemMensagem: () => '' }));

type Resposta = { data: unknown; error: unknown };
const ok = (data: unknown): Resposta => ({ data, error: null });
const erro = (code: string): Resposta => ({ data: null, error: { code, message: 'mensagem do banco' } });

const INCIDENTE = {
  id: 7, numero: 'INC0004512', estado: 'em_atendimento', motivo_espera_do_solicitante: null, titulo: 'VPN cai', descricao: 'cai',
  urgencia: 'media', servico: 'VPN', criado_em: '2026-12-19T10:00:00+00:00', resolvido_em: null, fechado_em: null, versao: 3,
  reaberturas: 0, demonstracao: false, equipe: 'Rede', responsavel: 'Rafael', resolucao: null, cancelamento: null,
  prazo: { situacao: 'em_curso', previsto_em: '2026-12-20T10:00:00+00:00', aguardando_voce: false },
  notas: [{ id: 1, autor: 'atendimento', nome: 'Rafael', criado_em: '2026-12-19T10:05:00+00:00', editada: false, corpo: 'Olá' }],
  andamento: [{ tipo: 'aberto', texto: 'Registro aberto.', criado_em: '2026-12-19T10:00:00+00:00' }],
  acoes: { pode_escrever: true, pode_responder: false, pode_cancelar: true, pode_relatar_de_novo: false },
  fuso: 'America/Sao_Paulo',
};
const BUSCA = { servicos: [{ id: 1, nome: 'VPN', descricao_curta: null }], artigos: [], total_servicos: 1, total_artigos: 0, registro: null };

describe('lib/dados/portal: RPCs de forma fixa (CT-O03)', () => {
  test('busca: argumentos, forma estrita e o registro', async () => {
    const c = criarClienteFalso({ rpcPor: (n) => (n === 'buscar_no_portal' ? ok({ ...BUSCA, registro: { numero: 'REQ0000001' } }) : undefined) });
    const r = await portal.buscarNoPortal(c, 3, 'vpn', null, 10, 0);
    expect(r).toEqual(sucesso({ servicos: [{ id: 1, nome: 'VPN', descricaoCurta: null }], artigos: [], totalServicos: 1, totalArtigos: 0, registro: 'REQ0000001' }));
    expect(c.chamadas.find((x) => x.metodo === 'rpc:buscar_no_portal')?.argumentos).toEqual([
      { p_portal_id: 3, p_termo: 'vpn', p_tipo: null, p_limite: 10, p_deslocamento: 0 },
    ]);
    await expect(portal.buscarNoPortal(criarClienteFalso({ rpcPor: () => ok({ ...BUSCA, extra: 1 }) }), 3, 'vpn', null, 10, 0))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(await portal.buscarNoPortal(criarClienteFalso({ rpcPor: () => erro('22023') }), 3, 'vpn', null, 10, 0))
      .toMatchObject({ ok: false, erro: { codigo: 'entrada_invalida' } });
  });
  test('INC do solicitante: chave a mais e a menos, andamento e prazo fora da lista falham', async () => {
    const com = (v: unknown) => criarClienteFalso({ rpcPor: () => ok(v) });
    expect(await portal.lerIncidenteDoSolicitante(com(INCIDENTE), 'INC0004512')).toEqual(INCIDENTE);
    expect(await portal.lerIncidenteDoSolicitante(com(null), 'INC0004512')).toBeNull();
    const semFuso: Record<string, unknown> = { ...INCIDENTE };
    delete semFuso.fuso;
    for (const v of [
      { ...INCIDENTE, resumo: 'x' },
      semFuso,
      { ...INCIDENTE, andamento: [{ tipo: 'anexo', texto: 'x', criado_em: 'x' }] },
      { ...INCIDENTE, andamento: [{ tipo: 'aberto', texto: 'x', criado_em: 'x', resumo: 'segredo' }] },
      { ...INCIDENTE, prazo: { situacao: 'violado', previsto_em: null, aguardando_voce: false } },
      { ...INCIDENTE, notas: [{ ...INCIDENTE.notas[0], email: 'x' }] },
    ]) {
      await expect(portal.lerIncidenteDoSolicitante(com(v), 'INC0004512')).rejects.toBeInstanceOf(FalhaDeDependencia);
    }
    await expect(portal.lerIncidenteDoSolicitante(criarClienteFalso({ rpcPor: () => erro('XX000') }), 'INC1'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('relato: 54000, 55P03, 25000, P0002 e 23514 com e sem relacionado', async () => {
    const r = (code: string, relacionado: string | null) => portal.relatarProblema(criarClienteFalso({ rpcPor: () => erro(code) }), {
      portalId: 1, titulo: 'VPN cai', descricao: 'A VPN cai toda hora', urgencia: 'media', servicoId: null, relacionado,
    }, 'c');
    expect(await r('54000', null)).toMatchObject({ ok: false, erro: { codigo: 'limite_de_taxa', message: 'Muitas solicitações em pouco tempo. Aguarde um minuto.' } });
    expect(await r('55P03', null)).toMatchObject({ ok: false, erro: { message: 'Não foi possível enviar agora. Tente de novo em alguns segundos.' } });
    expect(await r('25000', null)).toMatchObject({ ok: false, erro: { message: 'Não foi possível enviar agora. Tente de novo em alguns segundos.' } });
    expect(await r('P0002', null)).toMatchObject({ ok: false, erro: { codigo: 'nao_encontrado', message: 'Este portal não está disponível para você.' } });
    expect(await r('P0002', 'INC1')).toMatchObject({ ok: false, erro: { codigo: 'regra_violada' } });
    expect(await r('23514', 'INC1')).toMatchObject({ ok: false, erro: { codigo: 'regra_violada' } });
    expect(await r('22023', null)).toMatchObject({ ok: false, erro: { codigo: 'entrada_invalida' } });
    await expect(r('XX000', null)).rejects.toBeInstanceOf(FalhaDeDependencia);
    const c = criarClienteFalso({ rpcPor: () => ok({ id: 9, numero: 'INC9', estado: 'novo', versao: 1, primeira_resposta_em: null, fuso: 'America/Sao_Paulo' }) });
    expect(await portal.relatarProblema(c, { portalId: 1, titulo: 't', descricao: 'd', urgencia: 'alta', servicoId: 4, relacionado: 'INC1' }, 'c9'))
      .toEqual(sucesso({ id: 9, numero: 'INC9', primeiraRespostaEm: null, fuso: 'America/Sao_Paulo' }));
    expect(c.chamadas.find((x) => x.metodo === 'rpc:relatar_problema')?.argumentos[0]).toEqual({
      p_portal_id: 1, p_titulo: 't', p_descricao: 'd', p_urgencia: 'alta', p_servico_id: 4, p_relacionado_numero: 'INC1', p_id_correlacao: 'c9',
    });
  });
  test('prévia, base e demonstração', async () => {
    const previa = { aberta: true, itens: [{ numero: 'RITM1', titulo: 'A', para_voce: true, sera_cancelado: false }] };
    expect(await portal.previaDoCancelamento(criarClienteFalso({ rpcPor: () => ok(previa) }), 5))
      .toEqual({ aberta: true, itens: [{ numero: 'RITM1', titulo: 'A', paraVoce: true, seraCancelado: false }] });
    expect(await portal.previaDoCancelamento(criarClienteFalso({ rpcPor: () => ok(null) }), 5)).toBeNull();
    const base = { artigos: [{ numero: 'KB1', slug: 'a', titulo: 'A', resumo: null, erro_conhecido: false, categoria_id: null, categoria: null, revisado_em: null, minutos_de_leitura: 2 }], total: 1 };
    expect(await portal.listarArtigosDoPortal(criarClienteFalso({ rpcPor: () => ok(base) }), 1, null, null, 20, 0)).toMatchObject({ ok: true, valor: { total: 1 } });
    expect(await portal.modoDemonstracaoAtivo(criarClienteFalso({ rpcPor: () => ok(true) }))).toBe(true);
    await expect(portal.modoDemonstracaoAtivo(criarClienteFalso({ rpcPor: () => ok('sim') }))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('motivos do solicitante pela Data API: tipo, uso e ativo', async () => {
    const c = criarClienteFalso({ tabelaPor: (op: OperacaoDeTabela) => (op.tabela === 'motivos_cancelamento' ? ok([{ id: 2, rotulo: 'Não preciso', exige_texto: false, ordem: 1 }]) : undefined) });
    expect(await portal.lerMotivosDoSolicitante(c, 'incidente')).toEqual([{ id: 2, rotulo: 'Não preciso', exigeTexto: false }]);
    const op = c.chamadas.find((x) => x.metodo === 'from:motivos_cancelamento')?.argumentos[0] as OperacaoDeTabela;
    expect(op.filtros).toMatchObject({ tipo: 'incidente', ativo: true, 'in:uso': ['solicitante', 'ambos'] });
  });
});

type Portal = Record<string, ReturnType<typeof vi.fn>>;
function contexto(p: Portal, extra: Record<string, unknown> = {}): ContextoCatalogo {
  return {
    dados: { portal: p, catalogo: { lerPortal: vi.fn(async (slug: string) => (slug === 'ti' ? { tipo: 'portal', id: 3, slug: 'ti', nome: 'TI' } : null)) }, ...extra },
    idCorrelacao: 'c', agora: () => new Date('2026-12-19T12:00:00Z'), usuarioId: USUARIO,
  } as unknown as ContextoCatalogo;
}

describe('casos de uso do portal (CT-O04)', () => {
  test('relato: o portal pelo slug, nunca do formulário', async () => {
    const relatar = vi.fn(async () => sucesso({ id: 1, numero: 'INC1', primeiraRespostaEm: null, fuso: 'x' }));
    const ctx = contexto({ relatarProblema: relatar });
    const entrada = { portal: 'ti', titulo: 'VPN cai', descricao: 'A VPN cai toda hora', urgencia: 'media' as const, servicoId: null, relacionado: null };
    expect((await relatarProblema(ctx, entrada)).ok).toBe(true);
    expect(relatar).toHaveBeenCalledWith(expect.objectContaining({ portalId: 3 }), 'c');
    expect(await relatarProblema(ctx, { ...entrada, portal: 'outro' })).toMatchObject({ ok: false, erro: { codigo: 'nao_encontrado' } });
    expect(relatar).toHaveBeenCalledTimes(1);
  });
  test('notas formatadas: sem a leitura, a conversa sai como texto', async () => {
    const lerFormatosDasNotas = vi.fn(async () => [7]);
    expect(await lerNotasFormatadas(contexto({ lerFormatosDasNotas }), 'INC0004512')).toEqual([7]);
    const falhou = vi.fn(async (): Promise<number[]> => { throw new FalhaDeDependencia('banco', new Error('fora')); });
    expect(await lerNotasFormatadas(contexto({ lerFormatosDasNotas: falhou }), 'INC0004512')).toEqual([]);
  });
  test('leitura do INC: número fora do formato não vai ao banco; null vira não encontrado na página', async () => {
    const ler = vi.fn(async () => null);
    expect(await lerIncidenteParaTela(contexto({ lerIncidente: ler }), 'REQ0000001')).toBeNull();
    expect(ler).not.toHaveBeenCalled();
    expect(await lerIncidenteParaTela(contexto({ lerIncidente: ler }), 'INC0004512')).toBeNull();
    expect(ler).toHaveBeenCalledWith('INC0004512');
  });
  test('"Relatar de novo" só para INC fechado da pessoa', async () => {
    const fechado = { ...INCIDENTE, estado: 'fechado', acoes: { ...INCIDENTE.acoes, pode_relatar_de_novo: true } };
    expect(await lerRelatarDeNovo(contexto({ lerIncidente: vi.fn(async () => fechado) }), 'INC0004512'))
      .toEqual({ numero: 'INC0004512', titulo: 'Retorno de INC0004512: VPN cai' });
    expect(await lerRelatarDeNovo(contexto({ lerIncidente: vi.fn(async () => INCIDENTE) }), 'INC0004512')).toBeNull();
    expect(await lerRelatarDeNovo(contexto({ lerIncidente: vi.fn(async () => null) }), 'INC0004512')).toBeNull();
    expect(await lerRelatarDeNovo(contexto({ lerIncidente: vi.fn() }), null)).toBeNull();
  });
  test('mensagem: sempre nota pública', async () => {
    const adicionar = vi.fn(async () => sucesso({ id: 7 }));
    const lerContexto = vi.fn(async () => ({ id: 7, tipo: 'incidente', estado: 'em_atendimento', ehSolicitante: true, versao: 1 }));
    const ctx = contexto({}, { registros: { adicionarNota: adicionar, lerContexto } });
    await enviarMensagemDoPortal(ctx, { tarefaId: 7, corpo: 'Ainda cai' });
    expect(adicionar).toHaveBeenCalledTimes(1);
    expect(adicionar.mock.calls[0]).toEqual([7, 'Ainda cai', false, 'c']);
  });
  test('cancelar o INC: motivo do servidor, o primeiro sem texto obrigatório; sem nenhum, falha de dependência', async () => {
    const motivos = vi.fn(async () => [{ id: 4, rotulo: 'Explique', exigeTexto: true }, { id: 5, rotulo: 'Não preciso mais', exigeTexto: false }]);
    const cancelar = vi.fn(async (...argumentos: unknown[]) => argumentos && sucesso({ id: 7 }));
    const lerContexto = vi.fn(async () => ({
      id: 7, tipo: 'incidente', estado: 'em_atendimento', ehSolicitante: true, versao: 2, ehResponsavel: false, papeis: [], motivoEspera: null,
    }));
    const ctx = contexto({ lerMotivos: motivos }, { registros: { cancelarMeuIncidente: cancelar, lerContexto } });
    await cancelarMeuIncidenteDoPortal(ctx, { tarefaId: 7, versao: 2, observacao: null });
    expect(motivos).toHaveBeenCalledWith('incidente');
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(cancelar.mock.calls[0]![0]).toMatchObject({ motivoId: 5, tarefaId: 7 });
    await expect(cancelarMeuIncidenteDoPortal(contexto({ lerMotivos: vi.fn(async () => []) }), { tarefaId: 7, versao: 2, observacao: null }))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  test('prévia: null vira não encontrado', async () => {
    expect(await previaDoCancelamento(contexto({ previaDoCancelamento: vi.fn(async () => null) }), { requisicaoId: 1 }))
      .toMatchObject({ ok: false, erro: { codigo: 'nao_encontrado' } });
  });
  test('busca: termo curto ou longo orienta sem consulta; registro devolvido redireciona', async () => {
    const buscar = vi.fn(async () => sucesso({ servicos: [], artigos: [], totalServicos: 0, totalArtigos: 0, registro: null }));
    const ctx = contexto({ buscarNoPortal: buscar });
    expect(await buscarNoPortalCompleto(ctx, 3, 'a', null, 1)).toEqual(sucesso({ tipo: 'orientacao' }));
    expect(await buscarNoPortalCompleto(ctx, 3, 'x'.repeat(201), null, 1)).toEqual(sucesso({ tipo: 'orientacao' }));
    expect(buscar).not.toHaveBeenCalled();
    await buscarNoPortalCompleto(ctx, 3, 'vpn', 'artigos', 3);
    expect(buscar).toHaveBeenCalledWith(3, 'vpn', 'artigos', POR_PAGINA_DA_BUSCA, 20);
    await buscarNoPortalCompleto(ctx, 3, 'vpn', 'artigos', 9999);
    expect(buscar).toHaveBeenLastCalledWith(3, 'vpn', 'artigos', POR_PAGINA_DA_BUSCA, 1000);
    const comRegistro = contexto({ buscarNoPortal: vi.fn(async () => sucesso({ servicos: [], artigos: [], totalServicos: 0, totalArtigos: 0, registro: 'INC0004512' })) });
    expect(await buscarNoPortalCompleto(comRegistro, 3, 'inc4512', null, 1)).toEqual(sucesso({ tipo: 'redirecionar', numero: 'INC0004512' }));
  });
  test('base: termo inválido lista sem ele e avisa', async () => {
    const listar = vi.fn(async () => sucesso({ artigos: [], total: 41 }));
    const r = await listarArtigosDaBase(contexto({ listarArtigos: listar }), 3, 'a', 2, 2);
    expect(listar).toHaveBeenCalledWith(3, null, 2, 20, 20);
    expect(r).toMatchObject({ ok: true, valor: { termoInvalido: true, paginas: 3, pagina: 2 } });
  });
  test('sugestão: a vaga antes do banco, chave pela pessoa; sem vaga e limitador fora dão lista vazia com aviso', async () => {
    const sugerir = vi.fn(async () => sucesso([]));
    const reservar = vi.fn(async (...argumentos: unknown[]) => argumentos && ({ cabe: true, reserva: '1' as string | null }));
    const avisos: string[] = [];
    const ctx = contexto({}, { conhecimento: { sugerirArtigos: sugerir }, limite: { reservar } });
    await sugerirComLimite(ctx, { termo: 'senha expirada', portalId: 3, servicoId: null }, (e) => avisos.push(e));
    expect(reservar).toHaveBeenCalledWith(LIMITES.sugestao, USUARIO);
    expect(LIMITES.sugestao).toEqual({ prefixo: 'sugestao', maximo: 60, janelaSegundos: 60 });
    expect(sugerir).toHaveBeenCalledTimes(1);
    expect(reservar.mock.invocationCallOrder[0]).toBeLessThan(sugerir.mock.invocationCallOrder[0]!);
    reservar.mockResolvedValueOnce({ cabe: false, reserva: null });
    expect(await sugerirComLimite(ctx, { termo: 'senha', portalId: 3, servicoId: null }, (e) => avisos.push(e))).toEqual(sucesso([]));
    reservar.mockRejectedValueOnce(new FalhaDeDependencia('banco', new Error('x')));
    expect(await sugerirComLimite(ctx, { termo: 'senha', portalId: 3, servicoId: null }, (e) => avisos.push(e))).toEqual(sucesso([]));
    expect(sugerir).toHaveBeenCalledTimes(1);
    expect(avisos).toEqual(['conhecimento.sugestao_limitada', 'conhecimento.sugestao_sem_limite']);
  });
  test('falha de domínio passa sem mudar', async () => {
    const ctx = contexto({ buscarNoPortal: vi.fn(async () => falha(new ErroDeDominio('sem_permissao', 'x'))) });
    expect(await buscarNoPortalCompleto(ctx, 3, 'vpn', null, 1)).toMatchObject({ ok: false });
  });
});
