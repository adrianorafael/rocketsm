import { describe, expect, it } from 'vitest';
import {
  EsquemaMoverCategoria, EsquemaPublicarFormulario, EsquemaPublicarItem, EsquemaSalvarAprovacoes, EsquemaSalvarCategoria, EsquemaSalvarItem,
  EsquemaSalvarModelo, EsquemaSalvarPortal, EsquemaSalvarRascunho, MENSAGENS_DE_ENTRADA_DO_CATALOGO as E,
} from '@/lib/dominio/catalogo/entradas-da-administracao';

const PESSOA = '11111111-1111-4111-8111-111111111111';
const item = (extra: Record<string, unknown> = {}) => JSON.stringify({
  nome: 'Notebook', descricao_curta: ' ', descricao: null, categoria_id: 1, grupo_padrao_id: null, modelo_tarefas_id: null, por_pessoa: false,
  aceita_outra_pessoa: true, quantidade_maxima: 1, sensivel: false, grupo_restrito_id: null, grupos_sensiveis: [], publico_anonimo: false,
  publico: { modo: 'todos' }, confirma_publico: false, confirma_todos: false, ...extra,
});
const mensagens = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues.map((i) => i.message) ?? [];

describe('entradas da administração do catálogo (spec 0032)', () => {
  it('categoria: criação, edição e recusas', () => {
    expect(EsquemaSalvarCategoria.parse({ id: '', atualizadoEm: '', portalId: '2', nome: ' TI ', descricao: '', icone: '', ativo: 'on' }))
      .toEqual({ id: null, atualizadoEm: null, portalId: 2, nome: 'TI', descricao: null, icone: null, ativo: true });
    expect(EsquemaSalvarCategoria.parse({ id: '3', atualizadoEm: 'v', nome: 'TI', descricao: 'x', icone: 'wifi' }))
      .toMatchObject({ id: 3, atualizadoEm: 'v', portalId: null, icone: 'wifi', ativo: false });
    expect(mensagens(EsquemaSalvarCategoria.safeParse({ nome: '', icone: 'foguete' }))).toEqual(expect.arrayContaining([E.nomeCategoria, E.icone]));
    expect(mensagens(EsquemaSalvarCategoria.safeParse({ id: '0', nome: 'A' }))).toContain(E.id);
  });
  it('mover categoria', () => {
    expect(EsquemaMoverCategoria.parse({ id: '1', atualizadoEm: 'v', direcao: 'descer' })).toEqual({ id: 1, atualizadoEm: 'v', direcao: 'descer' });
    expect(mensagens(EsquemaMoverCategoria.safeParse({ id: '1', atualizadoEm: '', direcao: 'lado' }))).toEqual(expect.arrayContaining([E.versao, E.direcao]));
  });
  it('item: JSON, grupos e recusas', () => {
    const r = EsquemaSalvarItem.parse({ dados: item({ publico: { modo: 'grupos', grupos: [{ grupo_id: 2, pode_solicitar: false }] } }) });
    expect(r.dados.descricao_curta).toBeNull();
    expect(r.dados.publico).toEqual({ modo: 'grupos', grupos: [{ grupo_id: 2, pode_solicitar: false }] });
    expect(mensagens(EsquemaSalvarItem.safeParse({ dados: '{' }))).toContain(E.json);
    expect(mensagens(EsquemaSalvarItem.safeParse({ dados: item({ publico: { modo: 'grupos', grupos: [] } }) }))).toContain(E.grupos);
    expect(mensagens(EsquemaSalvarItem.safeParse({ dados: item({ quantidade_maxima: 51 }) }))).toContain(E.quantidade);
    expect(EsquemaSalvarItem.safeParse({ dados: item({ extra: 1 }) }).success).toBe(false);
  });
  it('publicar item e formulário', () => {
    expect(EsquemaPublicarItem.parse({ id: '1', atualizadoEm: 'v', publicado: 'true' }).publicado).toBe(true);
    expect(EsquemaPublicarItem.parse({ id: '1', atualizadoEm: 'v', publicado: 'false' }).publicado).toBe(false);
    expect(EsquemaPublicarFormulario.parse({ itemId: '4', atualizadoEm: 'v' })).toEqual({ itemId: 4, atualizadoEm: 'v' });
  });
  it('rascunho: só forma e teto', () => {
    expect(EsquemaSalvarRascunho.parse({ itemId: '1', atualizadoEm: 'v', variaveis: JSON.stringify([{ nome_tecnico: '', tipo: 'texto' }]) }).variaveis).toHaveLength(1);
    expect(mensagens(EsquemaSalvarRascunho.safeParse({ itemId: '1', atualizadoEm: 'v', variaveis: JSON.stringify([{ nome_tecnico: 'a', tipo: 'outro' }]) })))
      .toContain(E.variaveis);
    expect(mensagens(EsquemaSalvarRascunho.safeParse({ itemId: '1', atualizadoEm: 'v', variaveis: JSON.stringify(Array(51).fill({ nome_tecnico: 'a', tipo: 'texto' })) })))
      .toContain(E.variaveis);
  });
  it('aprovações: regras por tipo, substituto e confirmação', () => {
    const niveis = [{ modo: 'todos', prazo_horas: 24, exige_justificativa: true, regras: [
      { tipo_aprovador: 'gestor_beneficiario' }, { tipo_aprovador: 'grupo', grupo_id: 2 }, { tipo_aprovador: 'pessoa_fixa', pessoa_id: PESSOA },
      { tipo_aprovador: 'dono_servico', servico_id: 3 }, { tipo_aprovador: 'gestor_solicitante' },
    ] }];
    expect(EsquemaSalvarAprovacoes.parse({ itemId: '1', atualizadoEm: 'v', niveis: JSON.stringify(niveis), substitutoId: '', confirmaSemAprovacao: 'true' }))
      .toMatchObject({ substitutoId: null, confirmaSemAprovacao: true });
    expect(EsquemaSalvarAprovacoes.parse({ itemId: '1', atualizadoEm: 'v', niveis: '[]', substitutoId: PESSOA }).substitutoId).toBe(PESSOA);
    expect(mensagens(EsquemaSalvarAprovacoes.safeParse({ itemId: '1', atualizadoEm: 'v', niveis: JSON.stringify([{ ...niveis[0], prazo_horas: 0 }]) })))
      .toContain(E.prazo);
    expect(mensagens(EsquemaSalvarAprovacoes.safeParse({ itemId: '1', atualizadoEm: 'v', niveis: JSON.stringify([{ ...niveis[0], regras: [] }]) })))
      .toContain(E.niveis);
    expect(mensagens(EsquemaSalvarAprovacoes.safeParse({ itemId: '1', atualizadoEm: 'v', niveis: '[]', substitutoId: 'x' }))).toContain(E.pessoa);
  });
  it('modelo: tarefas', () => {
    const dados = { nome: 'M', descricao: '', ativo: true, etapas: [{ ordem: 1, titulo: 'T', descricao: null, grupo_id: 1, condicao: null }, { id: 9, ordem: 1, titulo: 'U', descricao: 'd', grupo_id: 2, condicao: [{ variavel: 'a', operador: 'preenchida' }] }] };
    expect(EsquemaSalvarModelo.parse({ dados: JSON.stringify(dados) }).dados.etapas).toHaveLength(2);
    expect(mensagens(EsquemaSalvarModelo.safeParse({ dados: JSON.stringify({ ...dados, etapas: [] }) }))).toContain(E.tarefas);
    expect(mensagens(EsquemaSalvarModelo.safeParse({ dados: JSON.stringify({ ...dados, nome: '' }) }))).toContain(E.nomeModelo);
  });
  it('portal: slug e acesso', () => {
    const dados = { nome: 'RH', slug: 'rh', descricao: null, publico: false, ativo: true, padrao: false, acesso: { modo: 'grupos', grupos: [1] }, confirma_publico: false, confirma_todos: false };
    expect(EsquemaSalvarPortal.parse({ id: '1', atualizadoEm: 'v', dados: JSON.stringify(dados) }).dados.acesso).toEqual({ modo: 'grupos', grupos: [1] });
    expect(mensagens(EsquemaSalvarPortal.safeParse({ dados: JSON.stringify({ ...dados, slug: 'novo' }) }))).toContain(E.slug);
    expect(mensagens(EsquemaSalvarPortal.safeParse({ dados: JSON.stringify({ ...dados, acesso: { modo: 'grupos', grupos: [] } }) }))).toContain(E.grupos);
  });
});
