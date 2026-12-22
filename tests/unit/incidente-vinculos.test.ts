// Spec 0024, leva A1 (RF-IN01 a RF-IN05): vínculos e duplicado no console.
// Domínio, entradas, acesso a dados (formato e tradução dos SQLSTATE) e os
// casos de uso, com o banco falso.
import { describe, expect, test, vi } from 'vitest';
import * as dados from '@/lib/dados/atendimento';
import { marcarDuplicado, vincularPorNumero } from '@/lib/casos-de-uso/atendimento/vinculos';
import { EsquemaDesfazerVinculo, EsquemaDuplicado, EsquemaVincularPorNumero } from '@/lib/dominio/atendimento/entradas';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { podeOferecerDesfazer, rotuloDoVinculo } from '@/lib/dominio/atendimento/vinculos';
import { ErroDeDominio, falha, FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';
import { MENSAGENS_DE_VINCULO as M } from '@/lib/dominio/registros/mensagens';
import { type PontaDoVinculo, validarVinculo } from '@/lib/dominio/registros/vinculos';

vi.mock('server-only', () => ({}));

type Resposta = { data: unknown; error: unknown };
function cliente(resposta: Resposta, linhas: unknown[] = []) {
  const chamadas: { nome: string; argumentos?: Record<string, unknown> }[] = [];
  const c: dados.ClienteAtendimento = {
    rpc(nome, argumentos) {
      chamadas.push({ nome, argumentos });
      return Promise.resolve(resposta);
    },
    from() {
      const q = { eq: () => q, then: (ok: (r: Resposta) => unknown) => Promise.resolve({ data: linhas, error: null }).then(ok) };
      return { select: () => q };
    },
  };
  return { c, chamadas };
}
const erro = (code: string): Resposta => ({ data: null, error: { code, message: 'texto do banco' } });
const DUPLICADO = { id: 1, numero: 'INC0004512', estado: 'fechado', versao: 7, original: { numero: 'INC0004514' }, tarefas_canceladas: 2 };

let proximo = 100;
function ponta(extra: Partial<PontaDoVinculo> = {}): PontaDoVinculo {
  return {
    id: proximo++, tipo: 'incidente', estado: 'novo', loteDemoId: null, paiPorVinculoId: null, temFilhosPorVinculo: false,
    duplicadoDeId: null, temProblemaCausador: false, ...extra,
  };
}
const recusa = (r: ReturnType<typeof validarVinculo>) => (r.ok ? null : r.erro.message);

describe('domínio', () => {
  test('duplicado: só de registro aberto, um original e sem cadeia, como o banco', () => {
    expect(recusa(validarVinculo('duplicado_de', ponta({ estado: 'resolvido' }), ponta()))).toBe(M.duplicadoSoAberto);
    expect(recusa(validarVinculo('duplicado_de', ponta({ estado: 'fechado' }), ponta()))).toBe(M.duplicadoSoAberto);
    expect(recusa(validarVinculo('duplicado_de', ponta({ duplicadoDeId: 9 }), ponta()))).toBe(M.jaDuplicado);
    expect(recusa(validarVinculo('duplicado_de', ponta(), ponta({ duplicadoDeId: 9 })))).toBe(M.semCadeia);
    expect(validarVinculo('duplicado_de', ponta(), ponta({ estado: 'resolvido' })).ok).toBe(true);
  });

  test('causado por mudança só em implementação, revisão ou fechada (RN-023)', () => {
    const chg = (estado: string) => ponta({ tipo: 'mudanca', estado });
    expect(recusa(validarVinculo('causado_por', ponta(), chg('rascunho')))).toBe(M.mudancaNaoCausa);
    for (const estado of ['em_implementacao', 'em_revisao', 'fechada']) {
      expect(validarVinculo('causado_por', ponta(), chg(estado)).ok).toBe(true);
    }
  });

  test('rótulos por sentido e o que se desfaz', () => {
    expect(rotuloDoVinculo('duplicado_de', 'saida')).toBe('Duplicado de');
    expect(rotuloDoVinculo('duplicado_de', 'entrada')).toBe('Tem duplicado');
    expect(rotuloDoVinculo('novo_tipo', 'saida')).toBe('Ligado a');
    expect(podeOferecerDesfazer({ tipo: 'relacionado', sentido: 'saida' }, 'fechado')).toBe(true);
    expect(podeOferecerDesfazer({ tipo: 'relacionado', sentido: 'entrada' }, 'novo')).toBe(false);
    expect(podeOferecerDesfazer({ tipo: 'resolve', sentido: 'saida' }, 'novo')).toBe(false);
    expect(podeOferecerDesfazer({ tipo: 'duplicado_de', sentido: 'saida' }, 'em_espera')).toBe(true);
    expect(podeOferecerDesfazer({ tipo: 'duplicado_de', sentido: 'saida' }, 'fechado')).toBe(false);
  });
});

describe('entradas', () => {
  test('o número digitado é aparado e passa a maiúsculas; tipo fora da lista é recusado', () => {
    const e = EsquemaVincularPorNumero.parse({ tarefaId: '1', numero: 'INC0004512', tipo: 'relacionado', destino: ' inc0004514 ' });
    expect(e.destino).toBe('INC0004514');
    expect(EsquemaVincularPorNumero.safeParse({ tarefaId: '1', numero: 'INC0004512', tipo: 'resolve', destino: 'INC0004514' }).success).toBe(false);
    expect(EsquemaDuplicado.safeParse({ tarefaId: '1', numero: 'INC0004512', versao: '3', original: 'x' }).success).toBe(false);
    expect(EsquemaDesfazerVinculo.safeParse({ tarefaId: '1', numero: 'INC0004512', vinculoId: '0' }).success).toBe(false);
  });
});

describe('dados', () => {
  test('marcar_duplicado passa pelo esquema estrito; chave a mais é FalhaDeDependencia', async () => {
    const f = cliente({ data: DUPLICADO, error: null });
    const r = await dados.marcarDuplicado(f.c, 1, 6, 'INC0004514', 'c');
    expect(r.ok && r.valor.tarefas_canceladas).toBe(2);
    expect(f.chamadas[0]).toEqual({ nome: 'marcar_duplicado', argumentos: { p_tarefa_id: 1, p_versao: 6, p_original_numero: 'INC0004514', p_id_correlacao: 'c' } });
    await expect(dados.marcarDuplicado(cliente({ data: { ...DUPLICADO, sensivel: true }, error: null }).c, 1, 6, 'INC0004514', 'c'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test.each([
    ['P0002', 'nao_encontrado', A.originalNaoEncontrado], ['23514', 'regra_violada', A.duplicadoRecusado],
    ['42501', 'sem_permissao', A.duplicadoSemPermissao], ['40P01', 'regra_violada', A.tenteDeNovo],
  ])('marcar_duplicado traduz %s sem a mensagem do banco', async (code, codigo, mensagem) => {
    const r = await dados.marcarDuplicado(cliente(erro(code)).c, 1, 1, 'INC0004514', 'c');
    expect(!r.ok && [r.erro.codigo, r.erro.message]).toEqual([codigo, mensagem]);
  });

  test('desfazer_vinculo e reaberturas', async () => {
    const r = await dados.desfazerVinculo(cliente(erro('23514')).c, 3, 'c');
    expect(!r.ok && r.erro.message).toBe(A.vinculoNaoSeDesfaz);
    const s = await dados.desfazerVinculo(cliente({ data: { id: 3, tipo: 'relacionado' }, error: null }).c, 3, 'c');
    expect(s.ok).toBe(true);
    expect(await dados.lerReaberturas(cliente({ data: null, error: null }, [{ reaberturas: 2 }]).c, 1)).toBe(2);
    expect(await dados.lerReaberturas(cliente({ data: null, error: null }, []).c, 1)).toBe(0);
  });
});

describe('casos de uso', () => {
  const contexto = (atendimento: Record<string, unknown>) =>
    ({ dados: { atendimento, registros: {} }, idCorrelacao: 'c', agora: () => new Date() }) as unknown as Parameters<typeof vincularPorNumero>[0];

  test('número que a pessoa não vê não chega ao vínculo', async () => {
    const r = await vincularPorNumero(contexto({ lerRegistro: () => Promise.resolve(null) }), { tarefaId: 1, numero: 'INC0004512', tipo: 'relacionado', destino: 'INC0009999' });
    expect(!r.ok && r.erro.message).toBe(A.destinoNaoEncontrado);
  });

  test('duplicado de si mesmo não vai ao banco', async () => {
    const marcar = vi.fn();
    const r = await marcarDuplicado(contexto({ marcarDuplicado: marcar }), { tarefaId: 1, numero: 'INC0004512', versao: 1, original: 'INC0004512' });
    expect(r.ok).toBe(false);
    expect(marcar).not.toHaveBeenCalled();
  });

  test('sem permissão: o texto do coordenador só quando o incidente é reaberto', async () => {
    const recusa = () => Promise.resolve(falha(new ErroDeDominio('sem_permissao', A.duplicadoSemPermissao)));
    for (const [reaberturas, mensagem] of [[0, A.duplicadoSemPermissao], [1, A.duplicadoReaberto]] as const) {
      const r = await marcarDuplicado(contexto({ marcarDuplicado: recusa, lerReaberturas: () => Promise.resolve(reaberturas) }),
        { tarefaId: 1, numero: 'INC0004512', versao: 1, original: 'INC0004514' });
      expect(!r.ok && r.erro.message).toBe(mensagem);
    }
  });

  test('original que não existe continua com o registro atual visível', async () => {
    const c = contexto({
      marcarDuplicado: () => Promise.resolve(falha(new ErroDeDominio('nao_encontrado', A.originalNaoEncontrado))),
      lerRegistro: () => Promise.resolve({ numero: 'INC0004512' }),
    });
    const r = await marcarDuplicado(c, { tarefaId: 1, numero: 'INC0004512', versao: 1, original: 'INC0009999' });
    expect(!r.ok && r.erro.message).toBe(A.originalNaoEncontrado);
    const ok = await marcarDuplicado(contexto({ marcarDuplicado: () => Promise.resolve(sucesso(DUPLICADO)) }),
      { tarefaId: 1, numero: 'INC0004512', versao: 6, original: 'INC0004514' });
    expect(ok.ok).toBe(true);
  });
});
