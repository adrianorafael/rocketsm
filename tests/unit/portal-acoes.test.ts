// Spec 0025, CT-O05: as Server Actions do portal exigem a sessão, nunca
// aceitam `privada` nem o motivo do cancelamento do formulário, e a
// sugestão passa pelo limite `sugestao`.
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { sucesso } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('@/lib/casos-de-uso/jobs/tique', () => ({ despacharAposCommit: vi.fn() }));
vi.mock('@/lib/casos-de-uso/jobs/dependencias', () => ({ dependenciasDosJobs: vi.fn() }));

const sessao = vi.hoisted(() => ({ atual: null as null | Record<string, unknown>, chamadas: 0 }));
vi.mock('@/lib/sessao', () => ({
  exigirSessao: vi.fn(async () => {
    sessao.chamadas += 1;
    return sessao.atual;
  }),
  exigirPapel: vi.fn(),
  contextoDaRequisicao: vi.fn(),
}));

aplicarAmbiente(vi.stubEnv);
const { cancelarMeuIncidenteDoPortal, enviarMensagemDoPortal, previaDoCancelamentoDoPedido, relatarProblema } = await import('@/app/_acoes/portal');
const { sugerirArtigos } = await import('@/app/_acoes/conhecimento');

function form(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

let dados: Record<string, Record<string, ReturnType<typeof vi.fn>>>;
beforeEach(() => {
  sessao.chamadas = 0;
  dados = {
    catalogo: { lerPortal: vi.fn(async () => ({ tipo: 'portal', id: 3, slug: 'ti', nome: 'TI' })) },
    portal: {
      relatarProblema: vi.fn(async () => sucesso({ id: 9, numero: 'INC9', primeiraRespostaEm: null, fuso: 'x' })),
      lerMotivos: vi.fn(async () => [{ id: 5, rotulo: 'Não preciso mais', exigeTexto: false }]),
      previaDoCancelamento: vi.fn(async () => ({ aberta: true, itens: [] })),
    },
    registros: {
      lerContexto: vi.fn(async () => ({ id: 7, tipo: 'incidente', estado: 'em_atendimento', ehSolicitante: true, versao: 2, papeis: [] })),
      adicionarNota: vi.fn(async () => sucesso({ id: 7 })),
      cancelarMeuIncidente: vi.fn(async () => sucesso({ id: 7 })),
    },
    conhecimento: { sugerirArtigos: vi.fn(async () => sucesso([])) },
    limite: { reservar: vi.fn(async () => ({ cabe: true, reserva: '1' })) },
  };
  sessao.atual = { usuarioId: 'u1', idCorrelacao: 'c1', dados };
});

describe('ações do portal (CT-O05)', () => {
  test('toda ação passa por exigirSessao', async () => {
    await relatarProblema(null, form({ portal: 'ti', titulo: 'VPN cai sempre', descricao: 'A VPN cai toda hora', urgencia: 'media' }));
    await enviarMensagemDoPortal(null, form({ tarefaId: '7', corpo: 'oi' }));
    await previaDoCancelamentoDoPedido(null, form({ requisicaoId: '1' }));
    await cancelarMeuIncidenteDoPortal(null, form({ tarefaId: '7', versao: '2' }));
    expect(sessao.chamadas).toBe(4);
  });
  test('mensagem com privada=true no formulário sai pública', async () => {
    await enviarMensagemDoPortal(null, form({ tarefaId: '7', corpo: 'oi', privada: 'true' }));
    expect(dados.registros!.adicionarNota).toHaveBeenCalledWith(7, 'oi', false, 'c1');
  });
  test('cancelar o INC ignora o motivo do formulário', async () => {
    await cancelarMeuIncidenteDoPortal(null, form({ tarefaId: '7', versao: '2', motivoId: '99' }));
    expect(dados.registros!.cancelarMeuIncidente).toHaveBeenCalledWith(expect.objectContaining({ motivoId: 5 }), 'c1', expect.any(String));
  });
  test('relato: o portal vem do slug; portalId do formulário não conta', async () => {
    await relatarProblema(null, form({ portal: 'ti', portalId: '42', titulo: 'VPN cai sempre', descricao: 'A VPN cai toda hora', urgencia: 'alta' }));
    expect(dados.catalogo!.lerPortal).toHaveBeenCalledWith('ti');
    expect(dados.portal!.relatarProblema).toHaveBeenCalledWith(expect.objectContaining({ portalId: 3 }), 'c1');
    const invalido = await relatarProblema(null, form({ portal: 'ti', titulo: 'a', descricao: 'b', urgencia: 'x' }));
    expect(invalido).toMatchObject({ ok: false, codigo: 'entrada_invalida' });
    expect(Object.keys((invalido as { campos: object }).campos).sort()).toEqual(['descricao', 'titulo', 'urgencia']);
  });
  test('sugerirArtigos passa pelo limite sugestao', async () => {
    await sugerirArtigos(null, form({ termo: 'senha expirada', portalId: '3' }));
    expect(dados.limite!.reservar).toHaveBeenCalledWith(LIMITES.sugestao, 'u1');
    expect(dados.conhecimento!.sugerirArtigos).toHaveBeenCalledTimes(1);
    dados.limite!.reservar!.mockResolvedValueOnce({ cabe: false, reserva: null });
    expect(await sugerirArtigos(null, form({ termo: 'senha expirada', portalId: '3' }))).toEqual({ ok: true, valor: [] });
    expect(dados.conhecimento!.sugerirArtigos).toHaveBeenCalledTimes(1);
  });
});
