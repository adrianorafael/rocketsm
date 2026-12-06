// Mapeador declarativo e predefinição Alertmanager (spec 0006, RF-I14,
// RF-I15, RF-I20, CT-I09 a CT-I20; ADR 0016): modelo sem reexpansão,
// conversão por propriedade própria, padrão, limites e o payload de 07.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  compilarMapeamento, mapearEntrega, previaDosIncidentes, MAXIMO_DE_ALERTAS, type Mapeamento,
} from '@/lib/dominio/integracoes/mapeador';
import { MAPEAMENTO_ALERTMANAGER, regrasDaPredefinicao } from '@/lib/dominio/integracoes/predefinicoes';

const AM = JSON.parse(readFileSync('tests/fixtures/alertmanager-payload.json', 'utf8'));
const ok = (r: ReturnType<typeof mapearEntrega>) => {
  if (!r.ok) throw new Error(r.erros.join('; '));
  return r.alertas;
};

describe('predefinição Alertmanager', () => {
  test('CT-I09 o payload da seção 3.4 de 07 vira o alerta da tabela de resultado', () => {
    const [a] = ok(mapearEntrega(AM, regrasDaPredefinicao('alertmanager')));
    expect(a).toMatchObject({
      status: 'disparado', titulo: '[critical] PostgresReplicationLag em srv-db-02:9187',
      impacto: 'alto', urgencia: 'alta', grupo: 'Banco de Dados', servico_afetado: 'Pagamentos',
      chave_deduplicacao: 'am:b7c1e2a94f3d0a11', chave_correlacao: 'am:{}:{alertname="PostgresReplicationLag"}',
      ocorrido_em: '2026-12-05T03:10:00Z', detalhes: { instance: 'srv-db-02:9187' },
    });
    expect(a!.descricao).toBe('Réplica atrasada mais de 60 s\n\nAtraso atual de 184 segundos na réplica srv-db-02.');
    expect(previaDosIncidentes([a!])[0]).toMatchObject({ prioridade: 'P1', grupo: 'Banco de Dados' });
  });

  test('CT-I10 resolved vira resolvido; severidade desconhecida cai no padrão; sem team vai ao grupo padrão', () => {
    const msg = structuredClone(AM);
    msg.alerts[0].status = 'resolved';
    msg.alerts[0].labels.severity = 'page';
    delete msg.alerts[0].labels.team;
    const [a] = ok(mapearEntrega(msg, MAPEAMENTO_ALERTMANAGER));
    expect(a).toMatchObject({ status: 'resolvido', impacto: 'medio', urgencia: 'media', grupo: 'Service Desk N1' });
    expect(regrasDaPredefinicao('generico')).toBeNull();
  });

  test('CT-I11 status fora da lista sem padrão: erro, nada criado', () => {
    const msg = structuredClone(AM);
    msg.alerts[0].status = 'silenced';
    expect(mapearEntrega(msg, MAPEAMENTO_ALERTMANAGER)).toEqual({ ok: false, erros: ['alerta 0: status: valor fora da lista'] });
  });
});

describe('mapeador', () => {
  const base = (campos: Mapeamento['campos'], iterar_em?: string): Mapeamento => ({ ...(iterar_em ? { iterar_em } : {}), campos: {
    status: { valor: 'disparado' }, chave_deduplicacao: { valor: 'k' }, titulo: { valor: 't' }, ...campos } });

  test('CT-I12 modelo em passada única: marcador vindo do payload não é expandido', () => {
    const [a] = ok(mapearEntrega({ x: '{{ $.segredo }}', segredo: 'NAO', n: 3, b: true, o: { z: 1 } },
      base({ titulo: { modelo: 'A {{ $.x }} {{ $.n }} {{ $.b }} {{ $.o }} {{ $.falta }} Z' } })));
    expect(a!.titulo).toBe('A {{ $.segredo }} 3 true {"z":1}  Z');
  });

  test('CT-I13 conversão só por chave própria: constructor e __proto__ não casam', () => {
    for (const v of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      const r = mapearEntrega({ s: v }, base({ impacto: { caminho: '$.s', converter: { critical: 'alto' }, padrao: 'baixo' } }));
      expect(ok(r)[0]!.impacto, v).toBe('baixo');
    }
    const r = mapearEntrega({ s: 'constructor' }, base({ grupo: { caminho: '$.s', converter: { x: 'y' } } }));
    expect(ok(r)[0]!.grupo).toBe('constructor');
  });

  test('CT-I14 valor extraído truncado em 20.000 e título em 200', () => {
    const grande = 'x'.repeat(30_000);
    const [a] = ok(mapearEntrega({ g: grande }, base({ titulo: { caminho: '$.g' }, descricao: { caminho: '$.g' } })));
    expect(a!.titulo).toHaveLength(200);
    expect(a!.descricao).toHaveLength(20_000);
    const [b] = ok(mapearEntrega({ g: grande }, base({ descricao: { modelo: '{{ $.g }}{{ $.g }}' } })));
    expect(b!.descricao).toHaveLength(20_000);
    const [c] = ok(mapearEntrega({ o: { g: grande } }, base({ descricao: { caminho: '$.o' } })));
    expect(c!.descricao).toHaveLength(20_000);
  });

  test('CT-I15 mais de 500 alertas recusado; lista vazia é erro', () => {
    const muitos = { alerts: Array.from({ length: MAXIMO_DE_ALERTAS + 1 }, () => ({})) };
    expect(mapearEntrega(muitos, base({}, '$.alerts[*]'))).toEqual({ ok: false, erros: ['entrega com mais de 500 alertas'] });
    expect(mapearEntrega({ alerts: [] }, base({}, '$.alerts[*]'))).toEqual({ ok: false, erros: ['nenhum alerta na entrega'] });
    expect(ok(mapearEntrega({ alerts: [{}, {}] }, base({}, '$.alerts[*]')))).toHaveLength(2);
  });

  test('CT-I16 regras inválidas: JSONPath malicioso, campo desconhecido, dois modos, modelo aberto', () => {
    const casos: Array<[unknown, string]> = [
      [base({ titulo: { caminho: '$..senha' } }), 'titulo: descida recursiva não é permitida'],
      [base({ titulo: { caminho: '$.a[?(@.x == 1)]' } }), 'titulo: filtro'],
      [base({ titulo: { modelo: 'a {{ $.x' } }), 'titulo: marcador {{ sem fechamento'],
      [base({ titulo: { modelo: '{{ $..x }}' } }), 'titulo: descida'],
      [base({}, '$.alerts'), 'iterar_em: iterar_em precisa terminar'],
      [{ campos: { titulo: { caminho: '$.a', valor: 'b' } } }, 'use só um'],
      [{ campos: { comando: { valor: 'x' } } }, 'mapeamento'],
      [{ campos: {}, script: 'x' }, 'mapeamento'],
      [{ campos: { titulo: { converter: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, 'v'])) } } }, '100 conversões'],
      ['nao sou objeto', 'mapeamento'],
    ];
    for (const [regras, trecho] of casos) {
      const r = compilarMapeamento(regras);
      expect(r.ok, trecho).toBe(false);
      if (!r.ok) expect(r.erros.join(' | '), trecho).toContain(trecho);
      expect(mapearEntrega({}, regras).ok).toBe(false);
    }
  });

  test('CT-I17 saída validada pelo payload genérico: sem título ou chave, erro por alerta', () => {
    const r = mapearEntrega({ alerts: [{ t: 'ok' }, {}] }, { iterar_em: '$.alerts[*]', campos: {
      status: { valor: 'disparado' }, chave_deduplicacao: { valor: 'k' }, titulo: { caminho: '$.t' } } });
    expect(r).toEqual({ ok: false, erros: [expect.stringContaining('alerta 1: titulo')] });
    const sem = mapearEntrega({}, { campos: { titulo: { valor: 't' } } });
    expect(sem.ok).toBe(false);
  });

  test('CT-I18 payload genérico aceito como está; campo a mais e detalhes acima de 32 KB recusados', () => {
    const generico = { versao: '1', evento: 'alerta', status: 'resolvido', chave_deduplicacao: 'zbx:1', titulo: 'Disco', detalhes: { v: 1 } };
    expect(ok(mapearEntrega(generico, null))[0]).toMatchObject({ status: 'resolvido', chave_deduplicacao: 'zbx:1' });
    expect(mapearEntrega({ ...generico, prioridade: 'P1' }, null).ok).toBe(false);
    expect(mapearEntrega({ ...generico, detalhes: { g: 'x'.repeat(33 * 1024) } }, null).ok).toBe(false);
    expect(mapearEntrega({ ...generico, impacto: 'enorme' }, null).ok).toBe(false);
  });

  test('CT-I19 detalhes vazios e valor vazio caem no padrão; padrão fora da lista não salva', () => {
    const [a] = ok(mapearEntrega({ s: '' }, base({ servico_afetado: { caminho: '$.s', padrao: 'Não informado' }, detalhes: { caminho: '$.falta' } })));
    expect(a!.servico_afetado).toBe('Não informado');
    expect(a!.detalhes).toBeUndefined();
    expect(mapearEntrega({ s: 'x' }, base({ impacto: { caminho: '$.s', padrao: 'gigante' } })).ok).toBe(false);
    const [b] = ok(mapearEntrega({}, base({ link_origem: {} })));
    expect(b!.link_origem).toBeUndefined();
  });

  test('CT-I20 prévia com padrões medio e media (P3) e campos nulos', () => {
    const [p] = previaDosIncidentes([{ status: 'disparado', chave_deduplicacao: 'k', titulo: 't' }]);
    expect(p).toEqual({ status: 'disparado', titulo: 't', descricao: null, impacto: 'medio', urgencia: 'media', prioridade: 'P3',
      grupo: null, chave_deduplicacao: 'k', chave_correlacao: null });
  });
});
