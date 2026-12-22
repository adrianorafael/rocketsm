// Domínio do problema (spec 0009, RF-P04, RF-P07; CT-P01 a CT-P05): guardas
// de avanço, escolha dos incidentes a resolver, entradas e mensagens.
import { describe, expect, test } from 'vitest';
import {
  EsquemaAnaliseProblema, EsquemaAvancarProblema, EsquemaFecharProblema, EsquemaRegistrarProblema, EsquemaResolverProblema,
} from '@/lib/dominio/problemas/entradas';
import { conferirAvancoDeProblema, type ContextoDeProblema, previaDaResolucao } from '@/lib/dominio/problemas/guardas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';

function contexto(c: Partial<ContextoDeProblema> = {}): ContextoDeProblema {
  return {
    id: 5, servicoPreenchido: true, causaRaizTamanho: 40, contornoPreenchido: true, solucaoDefinitivaTamanho: 40,
    justificativaSemMudanca: false, artigoId: 3, artigoEstado: 'publicado', mudancaResolveu: true, ptaskAbertas: 0,
    diasUteisDesdeResolucao: 12, incidentes: [], ...c,
  };
}
const avanco = (de: string, para: string, c: Partial<ContextoDeProblema> = {}, extra = {}) =>
  conferirAvancoDeProblema({ contexto: contexto(c), de, para, ...extra });

describe('guardas do PRB (CT-P01 a CT-P03)', () => {
  test('análise com serviço', () => {
    expect(avanco('novo', 'em_analise', { servicoPreenchido: false })).toBe(M.semServico);
    expect(avanco('causa_identificada', 'em_analise', { servicoPreenchido: false })).toBeNull();
  });
  test('causa raiz de 30 caracteres para causa identificada e erro conhecido', () => {
    expect(avanco('em_analise', 'causa_identificada', { causaRaizTamanho: 29 })).toBe(M.semCausaRaiz);
    expect(avanco('causa_identificada', 'erro_conhecido', { causaRaizTamanho: 0 })).toBe(M.semCausaRaiz);
    expect(avanco('em_analise', 'causa_identificada')).toBeNull();
  });
  test('erro conhecido com contorno e artigo publicado', () => {
    expect(avanco('causa_identificada', 'erro_conhecido', { contornoPreenchido: false })).toBe(M.semContorno);
    expect(avanco('causa_identificada', 'erro_conhecido', { artigoEstado: 'rascunho' })).toBe(M.semArtigo);
    expect(avanco('causa_identificada', 'erro_conhecido', { artigoEstado: null })).toBe(M.semArtigo);
    expect(avanco('causa_identificada', 'erro_conhecido')).toBeNull();
  });
  test('resolver: solução, evidência e nenhuma PTASK aberta', () => {
    expect(avanco('causa_identificada', 'resolvido', { solucaoDefinitivaTamanho: 0 })).toBe(M.semSolucao);
    expect(avanco('causa_identificada', 'resolvido', { solucaoDefinitivaTamanho: 0 }, { solucao: 'x'.repeat(30) })).toBeNull();
    expect(avanco('causa_identificada', 'resolvido', { mudancaResolveu: false })).toBe(M.semEvidencia);
    expect(avanco('causa_identificada', 'resolvido', { mudancaResolveu: false }, { justificativaSemMudanca: 'corrigido sem mudança' })).toBeNull();
    expect(avanco('causa_identificada', 'resolvido', { mudancaResolveu: false, justificativaSemMudanca: true })).toBeNull();
    expect(avanco('causa_identificada', 'resolvido', { ptaskAbertas: 2 })).toBe(M.tarefasAbertas);
  });
  test('fechar depois de 10 dias úteis ou com justificativa', () => {
    expect(avanco('resolvido', 'fechado', { diasUteisDesdeResolucao: 9 })).toBe(M.emObservacao);
    expect(avanco('resolvido', 'fechado', { diasUteisDesdeResolucao: null })).toBe(M.emObservacao);
    expect(avanco('resolvido', 'fechado', { diasUteisDesdeResolucao: 9 }, { justificativaFechamento: 'cliente confirmou' })).toBeNull();
    expect(avanco('resolvido', 'fechado', { diasUteisDesdeResolucao: 10 })).toBeNull();
    expect(avanco('em_analise', 'fechado', { diasUteisDesdeResolucao: null })).toBeNull();
  });
});

describe('escolha dos incidentes (CT-P04)', () => {
  const incidentes = [
    { id: 1, numero: 'INC0000001', estado: 'em_espera', motivoPendente: null },
    { id: 2, numero: 'INC0000002', estado: 'novo', motivoPendente: 'sem_permissao' as const },
    { id: 3, numero: 'INC0000003', estado: 'fechado', motivoPendente: 'estado' as const },
  ];
  test('sem escolha, todos os vinculados; o fechado não aparece', () => {
    expect(previaDaResolucao(incidentes, null)).toEqual({ aResolver: [1], pendentes: [{ id: 2, motivo: 'sem_permissao' }] });
  });
  test('com escolha, o não vinculado fica pendente', () => {
    expect(previaDaResolucao(incidentes, [1, 9])).toEqual({ aResolver: [1], pendentes: [{ id: 9, motivo: 'nao_vinculado' }] });
  });
});

describe('entradas (CT-P05)', () => {
  const base = { impacto: 'medio', urgencia: 'alta', grupoId: '2' };
  test('registrar: título obrigatório sem incidentes; incidentes de 1 a 50', () => {
    expect(EsquemaRegistrarProblema.safeParse(base).success).toBe(false);
    expect(EsquemaRegistrarProblema.parse({ ...base, incidentes: '4, 5' }).incidentes).toEqual([4, 5]);
    expect(EsquemaRegistrarProblema.safeParse({ ...base, incidentes: '' }).success).toBe(false);
    expect(EsquemaRegistrarProblema.safeParse({ ...base, titulo: 'Lentidão no ERP' }).success).toBe(true);
    expect(EsquemaRegistrarProblema.safeParse({ ...base, incidentes: Array.from({ length: 51 }, (_, i) => i + 1) }).success).toBe(false);
  });
  test('análise: ausente mantém (null), vazio limpa', () => {
    const r = EsquemaAnaliseProblema.parse({ tarefaId: '5', versao: '1', causaRaiz: '', metodo: 'ishikawa' });
    expect(r).toMatchObject({ causaRaiz: '', metodo: 'ishikawa', contorno: null, solucaoDefinitiva: null });
    expect(EsquemaAnaliseProblema.safeParse({ tarefaId: '5', versao: '1', metodo: 'intuicao' }).success).toBe(false);
  });
  test('avançar só pelos estados da análise; resolver com texto de 20 a 5000', () => {
    expect(EsquemaAvancarProblema.safeParse({ tarefaId: '5', versao: '1', para: 'resolvido' }).success).toBe(false);
    expect(EsquemaResolverProblema.safeParse({ tarefaId: '5', versao: '1', incidentes: '', texto: 'curto' }).success).toBe(false);
    // CT-PB14: o campo é obrigatório; vazio é nenhum incidente, nunca "todos".
    expect(EsquemaResolverProblema.safeParse({ tarefaId: '5', versao: '1' }).success).toBe(false);
    expect(EsquemaResolverProblema.parse({ tarefaId: '5', versao: '1', incidentes: '' }).incidentes).toEqual([]);
    expect(EsquemaResolverProblema.parse({ tarefaId: '5', versao: '1', incidentes: '11, 12' }).incidentes).toEqual([11, 12]);
    expect(EsquemaResolverProblema.safeParse({ tarefaId: '5', versao: '1', incidentes: Array.from({ length: 51 }, (_, i) => i + 1).join() }).success).toBe(false);
    expect(EsquemaResolverProblema.safeParse({ tarefaId: '5', versao: '1', incidentes: '', solucao: 'curta' }).success).toBe(false);
    expect(EsquemaResolverProblema.safeParse({ tarefaId: '5', versao: '1', incidentes: '', justificativaSemMudanca: 'curta' }).success).toBe(false);
    expect(EsquemaFecharProblema.safeParse({ tarefaId: '5', versao: '1', justificativa: 'curta' }).success).toBe(false);
    expect(EsquemaFecharProblema.parse({ tarefaId: '5', versao: '1', justificativa: '' }).justificativa).toBeNull();
  });
});
