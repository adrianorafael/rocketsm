/** Spec 0028, entrega A: CT-RA01 (textos), CT-RA02 (atalhos), CT-RA03 (esquemas estritos) e a decisão pelo número. */
import { describe, expect, it, vi } from 'vitest';
import { lerAprovacao, lerDelegacoes, listarAprovacoes, temAprovacoes } from '@/lib/dados/aprovacoes';
import { decidirAprovacao } from '@/lib/dados/catalogo';
import { decidirPeloNumero } from '@/lib/casos-de-uso/catalogo/aprovacoes';
import {
  abaDe, atalhoDe, consequenciaDaRejeicao, numeroDeAprovacao, textoDaDecisaoAnterior, textoDoNivel, venceu,
} from '@/lib/dominio/aprovacoes/central';
import { EsquemaDecidirPeloNumero } from '@/lib/dominio/catalogo/entradas';
import { FalhaDeDependencia, sucesso } from '@/lib/dominio/erros';

vi.mock('server-only', () => ({}));

const resumo = {
  id: 7, numero: 'APR0000007', estado: 'pendente', registro: 'RITM0000003', tipo: 'item_requisicao', titulo: 'Acesso',
  nivel: 1, niveis_total: 2, prazo_em: null, criado_em: '2026-12-01T10:00:00Z', decidido_em: null,
  exige_justificativa: false, delegada_por: null, solicitante: 'Carla', beneficiario: 'Carla', risco: null,
  janela_inicio: null, janela_fim: null, respostas: [{ rotulo: 'Perfil', tipo: 'texto', valor: 'Consulta' }],
};
const lida = { ...resumo, pode_decidir: true, motivo_do_cancelamento: null, decisao: null, notas: [], historico: [], mudanca: null };
const cliente = (data: unknown, error: unknown = null) => ({ rpc: vi.fn(async () => ({ data, error })) });

describe('CT-RA01: abas, nível, prazo e frases', () => {
  it('aba desconhecida cai nas pendentes', () => {
    expect(abaDe('decididas')).toBe('decididas');
    expect(abaDe('todas')).toBe('pendentes');
    expect(abaDe(undefined)).toBe('pendentes');
  });
  it('número de aprovação', () => {
    expect(numeroDeAprovacao('APR0000007')).toBe('APR0000007');
    expect(numeroDeAprovacao('APR7')).toBeNull();
    expect(numeroDeAprovacao('../x')).toBeNull();
  });
  it('nível com e sem total e prazo vencido', () => {
    expect(textoDoNivel(1, 2)).toBe('Nível 1 de 2');
    expect(textoDoNivel(2, null)).toBe('Nível 2');
    const agora = new Date('2026-12-10T00:00:00Z');
    expect(venceu('2026-12-09T00:00:00Z', agora)).toBe(true);
    expect(venceu('2026-12-11T00:00:00Z', agora)).toBe(false);
    expect(venceu(null, agora)).toBe(false);
  });
  it('frases da decisão', () => {
    expect(textoDaDecisaoAnterior('01/12/2026 às 10:00', 'Marcos')).toBe('Esta aprovação já foi decidida em 01/12/2026 às 10:00 por Marcos.');
    expect(consequenciaDaRejeicao('RITM0000003', 'item_requisicao')).toBe('O RITM0000003 será rejeitado.');
    expect(consequenciaDaRejeicao('CHG0000001', 'mudanca')).toBe('A aprovação da CHG0000001 será rejeitada.');
  });
});

describe('CT-RA02: atalhos', () => {
  const tecla = (key: string, mais: Partial<Parameters<typeof atalhoDe>[0]> = {}) =>
    atalhoDe({ key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, emCampo: false, ...mais });
  it('cinco teclas, sem diferença de maiúsculas', () => {
    expect([tecla('j'), tecla('K'), tecla('a'), tecla('R'), tecla('Enter')]).toEqual(['proximo', 'anterior', 'aprovar', 'rejeitar', 'abrir']);
    expect(tecla('x')).toBeNull();
  });
  it('ignorados em campo, com modificador e com tecla presa', () => {
    for (const mais of [{ emCampo: true }, { repeat: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      expect(tecla('a', mais)).toBeNull();
    }
  });
});

describe('CT-RA03: leituras de forma fixa', () => {
  it('a existência de aprovações para o cabeçalho é booleana (PEND-553)', async () => {
    await expect(temAprovacoes(cliente(true))).resolves.toBe(true);
    await expect(temAprovacoes(cliente(false))).resolves.toBe(false);
    await expect(temAprovacoes(cliente({ pendentes: 1 }))).rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(temAprovacoes(cliente(null))).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('lê a aprovação e a delegação', async () => {
    await expect(lerAprovacao(cliente(lida), 'APR0000007')).resolves.toMatchObject({ id: 7, podeDecidir: true, niveisTotal: 2 });
    await expect(lerAprovacao(cliente(null), 'APR0000007')).resolves.toBeNull();
    await expect(lerDelegacoes(cliente({ concedida: [{ pessoa: 'Marcos', fim_em: 'x' }], recebida: [] })))
      .resolves.toEqual({ concedida: [{ pessoa: 'Marcos', fimEm: 'x' }], recebida: [] });
  });
  it('chave a mais ou faltando é falha de dependência', async () => {
    await expect(lerAprovacao(cliente({ ...lida, extra: 1 }), 'APR0000007')).rejects.toBeInstanceOf(FalhaDeDependencia);
    const semNotas = Object.fromEntries(Object.entries(lida).filter(([k]) => k !== 'notas'));
    await expect(lerAprovacao(cliente(semNotas), 'APR0000007')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
  it('PEND-513: as notas vêm da leitura nova, com o formato', async () => {
    const nota = { autor: 'Ana', em: '2026-12-01T10:00:00Z', corpo: '**Feito**' };
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: { ...lida, notas: [nota] }, error: null })
      .mockResolvedValueOnce({ data: [{ ...nota, formato: 'markdown_nota' }], error: null });
    const a = await lerAprovacao({ rpc }, 'APR0000007');
    expect(a?.notas).toEqual([{ ...nota, formato: 'markdown_nota' }]);
    expect(rpc).toHaveBeenLastCalledWith('ler_notas_da_aprovacao', { p_numero: 'APR0000007' });
  });
  it('PEND-513: sem notas não chama a leitura nova; falha, nula ou fora do esquema cai no texto', async () => {
    const semNotas = vi.fn().mockResolvedValueOnce({ data: lida, error: null });
    await expect(lerAprovacao({ rpc: semNotas }, 'APR0000007')).resolves.toMatchObject({ notas: [] });
    expect(semNotas).toHaveBeenCalledTimes(1);
    const nota = { autor: null, em: '2026-12-01T10:00:00Z', corpo: '**Feito**' };
    for (const segunda of [{ data: null, error: { code: '42883' } }, { data: null, error: null },
      { data: [{ ...nota, formato: 'html' }], error: null }]) {
      const rpc = vi.fn().mockResolvedValueOnce({ data: { ...lida, notas: [nota] }, error: null }).mockResolvedValueOnce(segunda);
      await expect(lerAprovacao({ rpc }, 'APR0000007')).resolves.toMatchObject({ notas: [{ ...nota, formato: 'texto' }] });
    }
  });
  it('o cursor que já não vale volta à primeira página', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { code: '22023' } })
      .mockResolvedValueOnce({ data: { itens: [resumo], proximo: null, contagem: { pendentes: 1, decididas: 0, delegadas: 0 } }, error: null });
    const r = await listarAprovacoes({ rpc }, 'pendentes', 'APR0000001');
    expect(r.itens).toHaveLength(1);
    expect(rpc.mock.calls[1]).toEqual(['listar_minhas_aprovacoes', { p_aba: 'pendentes', p_cursor: null }]);
  });
  it('outro erro não é engolido', async () => {
    await expect(listarAprovacoes(cliente(null, { code: '42501' }), 'pendentes', 'APR0000001')).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});

describe('decisão pelo número (emenda do G1, E3)', () => {
  const lidaNoDominio = (mais: object) => ({ id: 7, numero: 'APR0000007', podeDecidir: true, exigeJustificativa: true, decisao: null, decididoEm: null, ...mais });
  function contexto(a: unknown) {
    const decidirAprovacao = vi.fn(async () => sucesso({ id: 7 }));
    const dados = { aprovacoes: { ler: vi.fn(async () => a) }, catalogo: { decidirAprovacao } };
    return { decidirAprovacao, contexto: { dados, idCorrelacao: 'x', agora: () => new Date(), usuarioId: 'u' } as never };
  }
  it('o formulário não leva id nem a exigência de justificativa', () => {
    const r = EsquemaDecidirPeloNumero.parse({ numero: 'APR0000007', decisao: 'aprovada', comentario: '', aprovacaoId: '99', exigeJustificativa: 'false' });
    expect(Object.keys(r).sort()).toEqual(['comentario', 'decisao', 'numero']);
  });
  it('usa o id e a justificativa relidos no servidor', async () => {
    const c = contexto(lidaNoDominio({}));
    const semTexto = await decidirPeloNumero(c.contexto, { numero: 'APR0000007', decisao: 'aprovada', comentario: null });
    expect(semTexto.ok).toBe(false);
    expect(c.decidirAprovacao).not.toHaveBeenCalled();
    const r = await decidirPeloNumero(c.contexto, { numero: 'APR0000007', decisao: 'aprovada', comentario: 'de acordo' });
    expect(r).toEqual(sucesso({ numero: 'APR0000007', decisao: 'aprovada' }));
    expect(c.decidirAprovacao).toHaveBeenCalledWith(7, 'aprovada', 'de acordo');
  });
  it('fora do alcance ou já decidida não chama o banco', async () => {
    for (const [a, texto] of [
      [null, 'Esta aprovação não está mais disponível para você.'],
      [lidaNoDominio({ podeDecidir: false, decisao: { por: 'Marcos', minha: false, comentario: null } }), 'Esta aprovação já foi decidida por Marcos.'],
    ] as const) {
      const c = contexto(a);
      const r = await decidirPeloNumero(c.contexto, { numero: 'APR0000007', decisao: 'aprovada', comentario: 'ok' });
      expect(r.ok ? '' : r.erro.message).toBe(texto);
      expect(c.decidirAprovacao).not.toHaveBeenCalled();
    }
  });
});

describe('decidir e cancelar ao mesmo tempo (emenda do G1, E2)', () => {
  it('o 40P01 vira "tente de novo", sem falha de dependência', async () => {
    const r = await decidirAprovacao(cliente(null, { code: '40P01' }) as never, 7, 'aprovada', null);
    expect(r.ok ? '' : r.erro.message).toBe('Outra mudança neste pedido estava sendo gravada. Tente de novo.');
  });
});
