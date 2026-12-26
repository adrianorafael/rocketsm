/**
 * O editor do formulário do item (spec 0032, TELA-211): a conversão entre a
 * definição gravada (spec 0007, C3) e o estado da tela, que guarda os
 * números como texto do campo. Sem Zod: um Client Component importa. A
 * definição montada aqui passa por `problemaDaDefinicao` antes de publicar,
 * e o banco confere de novo.
 */
import { OPERADORES_DA_CONDICAO, TIPOS_DA_DEFINICAO, type TipoDaDefinicao } from './definicao';

export type OpcaoEditada = { valor: string; rotulo: string; ativa: boolean };
export type ComparacaoEditada = { variavel: string; operador: string; valor: string };
export type VariavelEditada = {
  chave: string; nomeTecnico: string; rotulo: string; ajuda: string; tipo: TipoDaDefinicao; obrigatoria: boolean;
  opcoes: OpcaoEditada[]; validacao: Record<string, string>; visibilidade: ComparacaoEditada[]; obrigatoriaQuando: ComparacaoEditada[];
};

export const ROTULOS_DOS_TIPOS: Record<TipoDaDefinicao, string> = {
  texto: 'Texto curto', texto_longo: 'Texto longo', numero: 'Número', data: 'Data', data_hora: 'Data e hora',
  escolha_unica: 'Escolha única', escolha_multipla: 'Escolha múltipla', sim_nao: 'Sim ou não', usuario: 'Pessoa', grupo: 'Grupo',
  email: 'E-mail',
};

export const ROTULOS_DOS_OPERADORES: Record<(typeof OPERADORES_DA_CONDICAO)[number], string> = {
  igual: 'é igual a', diferente: 'é diferente de', contem: 'contém', preenchida: 'está preenchida', nao_preenchida: 'não está preenchida',
  maior: 'é maior que', menor: 'é menor que',
};

/** Campos da validação por tipo: inteiro, número ou marcação (C3, item 5). */
export const CAMPOS_DE_VALIDACAO: Partial<Record<TipoDaDefinicao, { chave: string; rotulo: string; tipo: 'inteiro' | 'numero' | 'booleano' }[]>> = {
  texto: [{ chave: 'max_caracteres', rotulo: 'Máximo de caracteres', tipo: 'inteiro' }],
  texto_longo: [{ chave: 'max_caracteres', rotulo: 'Máximo de caracteres', tipo: 'inteiro' }],
  numero: [
    { chave: 'minimo', rotulo: 'Mínimo', tipo: 'numero' }, { chave: 'maximo', rotulo: 'Máximo', tipo: 'numero' },
    { chave: 'inteiro', rotulo: 'Só números inteiros', tipo: 'booleano' },
  ],
  data: [
    { chave: 'min_dias', rotulo: 'A partir de quantos dias de hoje', tipo: 'inteiro' },
    { chave: 'max_dias', rotulo: 'Até quantos dias de hoje', tipo: 'inteiro' },
  ],
  escolha_multipla: [
    { chave: 'min_escolhas', rotulo: 'Mínimo de escolhas', tipo: 'inteiro' }, { chave: 'max_escolhas', rotulo: 'Máximo de escolhas', tipo: 'inteiro' },
  ],
};

const SEM_VALOR = new Set(['preenchida', 'nao_preenchida']);
export const ehEscolha = (tipo: string) => tipo === 'escolha_unica' || tipo === 'escolha_multipla';
export const operadorSemValor = (operador: string) => SEM_VALOR.has(operador);

/** As operações que cabem no tipo da pergunta citada (C3, item 7). */
export function operadoresPara(tipo: string | undefined): (typeof OPERADORES_DA_CONDICAO)[number][] {
  return OPERADORES_DA_CONDICAO.filter((o) => {
    if (o === 'contem') return tipo === 'texto' || tipo === 'texto_longo' || tipo === 'escolha_multipla';
    if (o === 'maior' || o === 'menor') return tipo === 'numero' || tipo === 'data' || tipo === 'data_hora';
    return true;
  });
}

/** Nome técnico a partir do rótulo: minúsculas sem acento, `_` no lugar do resto, começa por letra, até 60. */
export function nomeTecnicoSugerido(rotulo: string): string {
  const base = rotulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  const comLetra = /^[a-z]/.test(base) ? base : `campo_${base}`;
  return comLetra.slice(0, 60).replace(/_+$/g, '');
}

const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const tipoConhecido = (t: unknown): TipoDaDefinicao => ((TIPOS_DA_DEFINICAO as readonly unknown[]).includes(t) ? t as TipoDaDefinicao : 'texto');

function valorEmTexto(v: unknown): string {
  if (Array.isArray(v)) return v.map(String).join(', ');
  return v === undefined || v === null ? '' : String(v);
}

function comparacoesEditadas(v: unknown): ComparacaoEditada[] {
  if (!Array.isArray(v)) return [];
  return v.filter(objeto).map((c) => ({
    variavel: typeof c.variavel === 'string' ? c.variavel : '', operador: typeof c.operador === 'string' ? c.operador : 'igual', valor: valorEmTexto(c.valor),
  }));
}

/** A variável gravada (ou do rascunho, possivelmente incompleta) como a tela a edita. */
export function variavelEditada(v: unknown, chave: string): VariavelEditada {
  const o = objeto(v) ? v : {};
  const validacao: Record<string, string> = {};
  if (objeto(o.validacao)) for (const [k, x] of Object.entries(o.validacao)) validacao[k] = String(x);
  return {
    chave, nomeTecnico: typeof o.nome_tecnico === 'string' ? o.nome_tecnico : '', rotulo: typeof o.rotulo === 'string' ? o.rotulo : '',
    ajuda: typeof o.ajuda === 'string' ? o.ajuda : '', tipo: tipoConhecido(o.tipo), obrigatoria: o.obrigatoria === true,
    opcoes: Array.isArray(o.opcoes) ? o.opcoes.filter(objeto).map((x) => ({ valor: String(x.valor ?? ''), rotulo: String(x.rotulo ?? ''), ativa: x.ativa !== false })) : [],
    validacao, visibilidade: comparacoesEditadas(o.condicao_visibilidade), obrigatoriaQuando: comparacoesEditadas(o.obrigatoria_quando),
  };
}

/** O valor da comparação no tipo que a pergunta citada pede; texto que não cabe segue como texto, e o banco recusa. */
export function valorDaComparacao(tipoCitado: string | undefined, operador: string, texto: string): unknown {
  const t = texto.trim();
  if (tipoCitado === 'numero' || tipoCitado === 'grupo') return t !== '' && Number.isFinite(Number(t)) ? Number(t) : t;
  if (tipoCitado === 'sim_nao') return t === 'true' ? true : t === 'false' ? false : t;
  if (tipoCitado === 'escolha_multipla' && operador !== 'contem') return t === '' ? [] : t.split(',').map((x) => x.trim()).filter(Boolean);
  return texto;
}

function comparacoesGravadas(cs: ComparacaoEditada[], tipos: ReadonlyMap<string, string>): unknown[] | undefined {
  if (cs.length === 0) return undefined;
  return cs.map((c) => (operadorSemValor(c.operador)
    ? { variavel: c.variavel, operador: c.operador }
    : { variavel: c.variavel, operador: c.operador, valor: valorDaComparacao(tipos.get(c.variavel), c.operador, c.valor) }));
}

function validacaoGravada(tipo: TipoDaDefinicao, v: Record<string, string>): Record<string, unknown> | undefined {
  const saida: Record<string, unknown> = {};
  for (const campo of CAMPOS_DE_VALIDACAO[tipo] ?? []) {
    const texto = (v[campo.chave] ?? '').trim();
    if (campo.tipo === 'booleano') {
      if (texto === 'true') saida[campo.chave] = true;
    } else if (texto !== '') {
      saida[campo.chave] = Number.isFinite(Number(texto)) ? Number(texto) : texto;
    }
  }
  return Object.keys(saida).length ? saida : undefined;
}

/** A definição que a tela grava: só as chaves preenchidas, na ordem da lista. */
export function definicaoDoEditor(vars: readonly VariavelEditada[]): Record<string, unknown>[] {
  const tipos = new Map(vars.map((v) => [v.nomeTecnico, v.tipo] as const));
  return vars.map((v) => {
    const d: Record<string, unknown> = { nome_tecnico: v.nomeTecnico, rotulo: v.rotulo.trim(), tipo: v.tipo };
    if (v.ajuda.trim()) d.ajuda = v.ajuda.trim();
    if (v.obrigatoria) d.obrigatoria = true;
    const quando = comparacoesGravadas(v.obrigatoriaQuando, tipos);
    if (quando) d.obrigatoria_quando = quando;
    const visivel = comparacoesGravadas(v.visibilidade, tipos);
    if (visivel) d.condicao_visibilidade = visivel;
    if (ehEscolha(v.tipo)) d.opcoes = v.opcoes.map((o) => (o.ativa ? { valor: o.valor, rotulo: o.rotulo } : { valor: o.valor, rotulo: o.rotulo, ativa: false }));
    const validacao = validacaoGravada(v.tipo, v.validacao);
    if (validacao) d.validacao = validacao;
    return d;
  });
}
