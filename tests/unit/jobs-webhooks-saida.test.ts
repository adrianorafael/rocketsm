// Entrega dos webhooks de saída e recifragem (spec 0014, CT-X04; RF-X07,
// RF-X08, RF-X11) com repositório, cifra e envio falsos. O SQL das mesmas
// regras (reserva, conclusão, desativação, regravação) está em
// qa/banco/saida.sql.
import { createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import type { EntregaWebhookReservada, ResultadoDeEntregaWebhook, SegredoARecifrar } from '@/lib/dados/filas';
import { aadDoSegredo, recifrarSegredos } from '@/lib/casos-de-uso/jobs/segredos';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import { entregarWebhooks, type DependenciasWebhooksSaida } from '@/lib/casos-de-uso/jobs/webhooks-saida';
import { aadDoSegredoDoWebhook } from '@/lib/dominio/integracoes/webhooks-saida';
import type { ResultadoDoEnvio } from '@/lib/integracoes/http/saida';
import { criarFilasFalsas } from './jobs-filas-falsas';

const T0 = Date.parse('2026-12-11T12:00:00Z');
const ID = 'ab000000-0000-4000-8000-000000000001';
const VIGENTE = `whsec_${'V'.repeat(43)}`;
const ANTIGO = `whsec_${'A'.repeat(43)}`;

/** "Cifra" de teste: o texto em claro dentro do buffer, preso ao AAD. */
const cifraFalsa = (texto: string, aad: string) => ({ cifrado: Buffer.from(`${aad}|${texto}`), nonce: Buffer.alloc(12, 1) });
function decifraFalsa(cifrado: Buffer, _nonce: Buffer, aad: string): string {
  const [a, ...resto] = cifrado.toString().split('|');
  if (a !== aad) throw new Error('aad');
  return resto.join('|');
}
const hmac = (segredo: string, base: string) => createHmac('sha256', segredo).update(base).digest('hex');

function entrega(sobre: Partial<EntregaWebhookReservada> = {}): EntregaWebhookReservada {
  const aad = aadDoSegredoDoWebhook(ID);
  return {
    id: 1, idEvento: 'e0000000-0000-4000-8000-000000000001', evento: 'incidente.criado', carga: { numero: 'INC0000001', titulo: 'T' },
    tentativas: 1, ocorridoEm: '2026-12-11T11:59:00.000Z', webhookId: 7, url: 'https://hooks.exemplo.com.br/x', identificador: ID,
    segredo: cifraFalsa(VIGENTE, aad), anterior: null, ...sobre,
  };
}

function cenario(respostas: ResultadoDoEnvio[], entregas: EntregaWebhookReservada[] = [entrega()]) {
  const concluidas: Array<{ id: number; resultado: ResultadoDeEntregaWebhook; extra?: Record<string, unknown> }> = [];
  const enviadas: Array<{ url: string; corpo: string; cabecalhos: Record<string, string> }> = [];
  const relogio = { agora: T0 };
  const dep: DependenciasWebhooksSaida = {
    saida: {
      reservarEntregasWebhook: async () => entregas,
      concluirEntregaWebhook: async (id, resultado, extra) => {
        concluidas.push({ id, resultado, extra });
        return { concluiu: id !== 99, desativou: resultado === 'dead_letter' && id === 3 };
      },
    },
    decifrar: decifraFalsa, assinar: hmac, instalacao: 'servicos.exemplo.com.br',
    postar: async (url, corpo, cabecalhos) => {
      enviadas.push({ url, corpo, cabecalhos });
      return respostas.shift() ?? { tipo: 'resposta', status: 200, retryAfter: null };
    },
    agora: () => new Date(relogio.agora), aleatorio: () => 0.5,
  };
  return { dep, concluidas, enviadas, relogio };
}

describe('entrega (RF-X07)', () => {
  test('2xx entrega com corpo, cabeçalhos e assinatura conferíveis', async () => {
    const { dep, concluidas, enviadas } = cenario([{ tipo: 'resposta', status: 204, retryAfter: null }]);
    expect(await entregarWebhooks(dep)).toMatchObject({ reservadas: 1, entregues: 1 });
    const [e] = enviadas;
    const ts = String(Math.floor(T0 / 1000));
    expect(JSON.parse(e!.corpo)).toEqual({
      id_evento: 'e0000000-0000-4000-8000-000000000001', tipo: 'incidente.criado', ocorrido_em: '2026-12-11T11:59:00.000Z',
      instalacao: 'servicos.exemplo.com.br', dados: { numero: 'INC0000001', titulo: 'T' },
    });
    expect(e!.cabecalhos).toMatchObject({ 'x-feedsm-tentativa': '1', 'x-feedsm-timestamp': ts, 'x-feedsm-evento': 'incidente.criado' });
    expect(e!.cabecalhos['x-feedsm-assinatura']).toBe(`v1=${hmac(VIGENTE, `v1:${ts}:${e!.corpo}`)}`);
    expect(concluidas).toEqual([{ id: 1, resultado: 'entregue', extra: { statusHttp: 204 } }]);
    expect(JSON.stringify(concluidas)).not.toContain('whsec_');
  });
  test('na troca, as duas assinaturas, a nova primeiro (CTRL-019)', async () => {
    const anterior = cifraFalsa(ANTIGO, aadDoSegredoDoWebhook(ID));
    const { dep, enviadas } = cenario([], [entrega({ anterior })]);
    await entregarWebhooks(dep);
    const base = `v1:${Math.floor(T0 / 1000)}:${enviadas[0]!.corpo}`;
    expect(enviadas[0]!.cabecalhos['x-feedsm-assinatura']).toBe(`v1=${hmac(VIGENTE, base)},v1=${hmac(ANTIGO, base)}`);
  });
  test('5xx e 429 repetem pela escada, com Retry-After', async () => {
    const { dep, concluidas } = cenario([
      { tipo: 'resposta', status: 503, retryAfter: null }, { tipo: 'resposta', status: 429, retryAfter: '3600' },
    ], [entrega(), entrega({ id: 2, tentativas: 2 })]);
    expect(await entregarWebhooks(dep)).toMatchObject({ repetir: 2 });
    expect(concluidas[0]).toMatchObject({ resultado: 'falhou', extra: { statusHttp: 503, erro: 'http_503', proxima: new Date(T0 + 60_000) } });
    expect(concluidas[1]).toMatchObject({ resultado: 'falhou', extra: { statusHttp: 429, proxima: new Date(T0 + 3_600_000) } });
  });
  test('tempo, rede e DNS repetem; a escada acaba em dead_letter', async () => {
    const { dep, concluidas } = cenario([
      { tipo: 'falha', falha: 'tempo' }, { tipo: 'falha', falha: 'dns' }, { tipo: 'falha', falha: 'rede' },
    ], [entrega(), entrega({ id: 2, tentativas: 7 }), entrega({ id: 3, tentativas: 8 })]);
    expect(await entregarWebhooks(dep)).toMatchObject({ repetir: 2, dead_letter: 1, desativadas: 1 });
    expect(concluidas.map((c) => c.resultado)).toEqual(['falhou', 'falhou', 'dead_letter']);
    expect(concluidas[1]!.extra).toMatchObject({ proxima: new Date(T0 + 86_400_000) });
  });
  test('3xx, 4xx, destino interno e segredo que não decifra são definitivos', async () => {
    const outro = entrega({ id: 4, segredo: cifraFalsa(VIGENTE, 'outra:linha') });
    const { dep, concluidas, enviadas } = cenario([
      { tipo: 'resposta', status: 302, retryAfter: null }, { tipo: 'resposta', status: 404, retryAfter: null }, { tipo: 'falha', falha: 'destino_nao_publico' },
    ], [entrega(), entrega({ id: 2 }), entrega({ id: 3 }), outro]);
    expect(await entregarWebhooks(dep)).toMatchObject({ dead_letter: 4 });
    expect(concluidas.map((c) => c.extra?.erro)).toEqual(['http_302', 'http_404', 'destino_nao_publico', 'segredo_nao_decifrou']);
    expect(enviadas).toHaveLength(3);
  });
  test('prazo vencido devolve sem enviar; linha tirada por outra mão conta perdidas', async () => {
    const { dep, concluidas, enviadas } = cenario([], [entrega({ id: 99 })]);
    expect(await entregarWebhooks(dep, { prazo: new Date(T0) })).toMatchObject({ devolvidas: 1, perdidas: 1 });
    expect(concluidas).toEqual([{ id: 99, resultado: 'devolvida', extra: undefined }]);
    expect(enviadas).toHaveLength(0);
  });
});

describe('recifragem (RF-X11)', () => {
  const linha = (sobre: Partial<SegredoARecifrar>): SegredoARecifrar => ({
    tabela: 'webhooks_saida', coluna: 'segredo_cifrado', chave: ID, cifrado: Buffer.alloc(0), nonce: Buffer.alloc(12), versao: 1, ...sobre,
  });
  test('o AAD de cada coluna, e o anterior com o AAD da vigente', () => {
    expect(aadDoSegredo({ tabela: 'grupos', coluna: 'canal_teams_url_cifrada', chave: '4' })).toBe('grupos:canal_teams_url_cifrada:4');
    expect(aadDoSegredo({ tabela: 'webhooks_saida', coluna: 'segredo_anterior_cifrado', chave: ID })).toBe(aadDoSegredoDoWebhook(ID));
    expect(aadDoSegredo({ tabela: 'perfis', coluna: 'email', chave: '1' })).toBeNull();
  });
  test('recifra, conta a troca no caminho, o que não decifra e a coluna desconhecida', async () => {
    const gravados: Array<{ s: SegredoARecifrar; versao: number; texto: string }> = [];
    const lista = [
      linha({ cifrado: cifraFalsa(VIGENTE, aadDoSegredoDoWebhook(ID)).cifrado }),
      linha({ tabela: 'grupos', coluna: 'canal_teams_url_cifrada', chave: '4', cifrado: cifraFalsa('https://teams', 'grupos:canal_teams_url_cifrada:4').cifrado }),
      linha({ coluna: 'segredo_anterior_cifrado', cifrado: cifraFalsa(ANTIGO, 'errado').cifrado }),
      linha({ tabela: 'perfis', coluna: 'email' }),
    ];
    const c = await recifrarSegredos({
      versaoAtual: 2, decifrar: decifraFalsa, cifrar: cifraFalsa,
      saida: {
        segredosARecifrar: async (versao, lote) => (versao === 2 && lote === 50 ? lista : []),
        regravarSegredo: async (s, novo) => {
          gravados.push({ s, versao: novo.versao, texto: decifraFalsa(novo.cifrado, novo.nonce, aadDoSegredo(s)!) });
          return s.tabela === 'webhooks_saida';
        },
      },
    });
    expect(c).toEqual({ lidos: 4, recifrados: 1, trocados_no_caminho: 1, sem_chave: 1, desconhecidos: 1 });
    expect(gravados.map((g) => [g.versao, g.texto])).toEqual([[2, VIGENTE], [2, 'https://teams']]);
  });
});

describe('no tique', () => {
  test('as etapas webhooks_saida e segredos rodam com as dependências', async () => {
    const banco = criarFilasFalsas({ agora: T0 });
    const { dep: web } = cenario([]);
    const dep: DependenciasTique = {
      filas: banco.filas, email: null, plano: 'pro', agora: () => new Date(T0), log: { info: () => undefined, erro: () => undefined },
      webhooksSaida: web,
      segredos: {
        versaoAtual: 1, decifrar: decifraFalsa, cifrar: cifraFalsa,
        saida: { segredosARecifrar: async () => [], regravarSegredo: async () => true },
      },
    };
    const r = await executarTique(dep);
    expect(r).toMatchObject({
      status: 'ok', etapas: { webhooks_saida: { resultado: 'ok', entregues: 1 }, segredos: { resultado: 'ok', lidos: 0 } },
    });
  });
});
