// Paridade domínio e banco (spec 0004: RF-N01, RF-N04, RF-N05; CT-N05).
// O grafo de lib/dominio/registros/maquina.ts e a semente de
// public.transicoes_estado são a mesma lista; a matriz de prioridade de
// fábrica é a mesma de public.matriz_prioridade.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { TRANSICOES } from '@/lib/dominio/registros/maquina';
import { MATRIZ_PADRAO } from '@/lib/dominio/registros/prioridade';

const PASTA = join('supabase', 'migrations');
const ler = (nome: string) => readFileSync(join(PASTA, nome), 'utf8');

function bloco(sql: string, inicio: string, fim: string): string {
  const i = sql.indexOf(inicio);
  expect(i, inicio).toBeGreaterThanOrEqual(0);
  const j = sql.indexOf(fim, i);
  expect(j, fim).toBeGreaterThan(i);
  return sql.slice(i + inicio.length, j);
}

const texto = (v: string) => (v === 'null' ? null : v.replace(/^'|'$/g, ''));

describe('paridade entre domínio e banco', () => {
  test('a semente de transicoes_estado é exatamente o grafo do domínio (CT-N05)', () => {
    const sql = ler('20261205150000_cria_transicoes_e_acoes_de_registro.sql');
    const valores = bloco(sql, 'insert into public.transicoes_estado (tipo, variante, de, para, reabertura) values', 'on conflict');
    const doBanco = [...valores.matchAll(/\(('[a-z_]+'), ('[a-z_]+'|null), ('[a-z_]+'|null), ('[a-z_]+'), (true|false)\)/g)].map(
      (m) => [texto(m[1]!), texto(m[2]!), texto(m[3]!), texto(m[4]!), m[5] === 'true'].join('|'),
    );
    const doDominio = TRANSICOES.map((t) => [t.tipo, t.variante, t.de, t.para, t.reabertura].join('|'));
    expect(doBanco.length).toBe(TRANSICOES.length);
    expect(new Set(doBanco).size).toBe(doBanco.length);
    expect([...doBanco].sort()).toEqual([...doDominio].sort());
  });

  test('a matriz de fábrica do banco é a do domínio (RN-300)', () => {
    const sql = ler('20261205120700_carrega_dados_de_referencia.sql');
    const valores = bloco(sql, 'insert into public.matriz_prioridade (impacto, urgencia, prioridade) values', 'on conflict');
    const pares = [...valores.matchAll(/\('([a-z]+)', '([a-z]+)', '(P[1-4])'\)/g)];
    expect(pares).toHaveLength(9);
    for (const [, impacto, urgencia, prioridade] of pares) {
      expect(MATRIZ_PADRAO[impacto as keyof typeof MATRIZ_PADRAO][urgencia as 'alta' | 'media' | 'baixa'], `${impacto}:${urgencia}`).toBe(prioridade);
    }
  });
});
