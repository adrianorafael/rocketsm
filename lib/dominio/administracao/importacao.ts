/**
 * Importação de pessoas por CSV (spec 0012, RF-V10, RF-V12, RF-V13; RF-323,
 * RN-513, painel de administração 3.1). Leitor próprio, sem dependência:
 * UTF-8 com ou sem BOM (outra codificação é recusada), ponto e vírgula, aspas duplas (aspas dobradas
 * dentro), CRLF ou LF, cabeçalho obrigatório com as oito colunas em
 * qualquer ordem. Cada linha passa pelo Zod; o motivo sai em pt-BR
 * ("Linha 14: e-mail inválido"). Departamento, localização, grupos e gestor
 * são resolvidos pelo nome no banco (`public.importar_usuarios`), que
 * devolve o código de cada linha recusada. Domínio puro (SD-005).
 */
import { z } from 'zod';
import { ErroDeDominio, falha, type Resultado, sucesso } from '@/lib/dominio/erros';
import { papeisValidos } from './papeis';
import { LIMITES_DA_ADMINISTRACAO as L, type PapelGravavel } from './tipos';

/** As oito colunas do painel (divergência 7 da spec 0012). */
export const COLUNAS_DO_CSV = ['nome', 'email', 'cargo', 'departamento', 'localidade', 'email_gestor', 'grupos', 'papeis'] as const;
export type ColunaDoCsv = (typeof COLUNAS_DO_CSV)[number];

/** RF-323 e RN-513: até 2.000 linhas; 512 KiB cabem no corpo de 1 MB da Server Action. */
export const LIMITES_DA_IMPORTACAO = { linhas: 2000, bytes: 512 * 1024, gruposPorLinha: 20 } as const;

export const MODOS_DE_IMPORTACAO = ['criar', 'criar_e_atualizar'] as const;
export type ModoDeImportacao = (typeof MODOS_DE_IMPORTACAO)[number];

/** Códigos de uma linha recusada: os do domínio e os que o banco devolve. */
export const MOTIVOS_DA_LINHA = {
  colunas: 'a quantidade de colunas não bate com o cabeçalho',
  nome: `o nome precisa ter de 1 a ${L.nomeMaximo} caracteres`,
  email: 'e-mail inválido',
  cargo: `o cargo tem até ${L.cargoMaximo} caracteres`,
  departamento: 'departamento não encontrado ou inativo',
  localidade: 'localização não encontrada ou inativa',
  localizacao: 'localização não encontrada ou inativa',
  email_gestor: 'e-mail do gestor inválido',
  gestor: 'gestor não encontrado ou inativo',
  grupos: `até ${LIMITES_DA_IMPORTACAO.gruposPorLinha} grupos, separados por vírgula`,
  grupo: 'grupo não encontrado ou inativo',
  papeis: 'papéis desconhecidos ou que não combinam (auditor só sozinho)',
  papel_amplo: 'administrador e auditor pedem a confirmação da importação',
  repetido: 'e-mail repetido no arquivo',
  email_repetido: 'e-mail já cadastrado',
  ciclo: 'o gestor cria um ciclo de gestores',
  campos: 'confira os campos da linha',
} as const;
export type MotivoDaLinha = keyof typeof MOTIVOS_DA_LINHA;

export const MENSAGENS_DA_IMPORTACAO = {
  vazio: 'O arquivo está vazio.',
  grande: `O arquivo passa de ${LIMITES_DA_IMPORTACAO.bytes / 1024} KB. Divida em partes menores.`,
  linhas: `O arquivo passa de ${LIMITES_DA_IMPORTACAO.linhas} linhas. Divida em partes menores.`,
  aspas: 'Há aspas sem fechamento no arquivo.',
  codificacao: 'O arquivo não está em UTF-8. No Excel, salve como "CSV UTF-8".',
  cabecalho: `O cabeçalho precisa ter as colunas ${COLUNAS_DO_CSV.join(';')}, separadas por ponto e vírgula.`,
  semLinhas: 'O arquivo não tem nenhuma pessoa depois do cabeçalho.',
  comErros: 'Há linhas com erro. Corrija o arquivo ou escolha importar só as linhas válidas.',
  nenhumaValida: 'Nenhuma linha válida para importar.',
} as const;

/** Uma pessoa lida do arquivo, já validada na forma. */
export type LinhaImportada = {
  linha: number;
  nome: string;
  email: string;
  cargo: string | null;
  departamento: string | null;
  localidade: string | null;
  email_gestor: string | null;
  grupos: string[];
  papeis: PapelGravavel[];
};
export type ErroDeLinha = { linha: number; codigo: MotivoDaLinha };
export type Previa = { validas: LinhaImportada[]; erros: ErroDeLinha[] };

const EMAIL = /^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$/;
const vazioNulo = (v: string) => (v.trim() === '' ? null : v.trim());
const lista = (v: string) => v.split(',').map((s) => s.trim()).filter((s) => s !== '');

/** Cada campo com o código que vira o motivo da linha. */
const EsquemaDaLinha = z.object({
  nome: z.string().trim().min(1, 'nome').max(L.nomeMaximo, 'nome'),
  email: z.string().trim().toLowerCase().max(L.emailMaximo, 'email').regex(EMAIL, 'email'),
  cargo: z.string().transform(vazioNulo).refine((v) => v === null || v.length <= L.cargoMaximo, 'cargo'),
  departamento: z.string().transform(vazioNulo).refine((v) => v === null || v.length <= L.nomeMaximo, 'departamento'),
  localidade: z.string().transform(vazioNulo).refine((v) => v === null || v.length <= L.nomeMaximo, 'localidade'),
  email_gestor: z.string().transform((v) => vazioNulo(v)?.toLowerCase() ?? null)
    .refine((v) => v === null || (v.length <= L.emailMaximo && EMAIL.test(v)), 'email_gestor'),
  grupos: z.string().transform(lista)
    .refine((g) => g.length <= LIMITES_DA_IMPORTACAO.gruposPorLinha && g.every((x) => x.length <= L.nomeMaximo), 'grupos'),
  papeis: z.string().transform((v) => lista(v.toLowerCase())).transform((p, ctx) => {
    const v = papeisValidos(p);
    if (v === null) {
      ctx.addIssue({ code: 'custom', message: 'papeis' });
      return z.NEVER;
    }
    return v;
  }),
});

type Registro = { linha: number; campos: string[] };

/**
 * Separa o texto em registros (RFC 4180 com ponto e vírgula). Cada registro
 * leva a linha física em que começa (campo entre aspas pode ter quebra).
 *
 * @returns `null` quando sobra aspas aberta.
 */
export function lerRegistros(texto: string): Registro[] | null {
  const registros: Registro[] = [];
  let campos: string[] = [];
  let campo = '';
  let aspas = false;
  let linha = 1;
  let inicio = 1;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else { if (c === '\n') linha++; campo += c; }
    } else if (c === '"' && campo === '') aspas = true;
    else if (c === ';') { campos.push(campo); campo = ''; }
    else if (c === '\r' && texto[i + 1] === '\n') continue;
    else if (c === '\n' || c === '\r') {
      campos.push(campo);
      registros.push({ linha: inicio, campos });
      campos = []; campo = ''; linha++; inicio = linha;
    } else campo += c;
  }
  if (aspas) return null;
  if (campo !== '' || campos.length > 0) {
    campos.push(campo);
    registros.push({ linha: inicio, campos });
  }
  return registros.filter((r) => r.campos.some((x) => x.trim() !== ''));
}

/**
 * Lê o arquivo e valida linha a linha (a prévia, sem banco).
 *
 * @param texto - O conteúdo do arquivo, já decodificado como UTF-8.
 * @returns As linhas válidas e os erros por linha, ou a falha do arquivo inteiro.
 */
export function lerCsvDePessoas(texto: string): Resultado<Previa> {
  if (new TextEncoder().encode(texto).length > LIMITES_DA_IMPORTACAO.bytes) {
    return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.grande));
  }
  // Arquivo em outra codificação (Windows-1252 do Excel) chega com U+FFFD no lugar dos acentos.
  if (texto.includes('\uFFFD')) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.codificacao));
  const registros = lerRegistros(texto.replace(/^﻿/, ''));
  if (registros === null) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.aspas));
  const [cabecalho, ...dados] = registros;
  if (!cabecalho) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.vazio));
  const nomes = cabecalho.campos.map((c) => c.trim().toLowerCase());
  const ordem = COLUNAS_DO_CSV.map((c) => nomes.indexOf(c));
  if (nomes.length !== COLUNAS_DO_CSV.length || ordem.includes(-1)) {
    return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.cabecalho));
  }
  if (dados.length === 0) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.semLinhas));
  if (dados.length > LIMITES_DA_IMPORTACAO.linhas) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.linhas));

  const validas: LinhaImportada[] = [];
  const erros: ErroDeLinha[] = [];
  const vistos = new Set<string>();
  for (const r of dados) {
    if (r.campos.length !== COLUNAS_DO_CSV.length) {
      erros.push({ linha: r.linha, codigo: 'colunas' });
      continue;
    }
    const bruto = Object.fromEntries(COLUNAS_DO_CSV.map((c, i) => [c, r.campos[ordem[i]!]!]));
    const v = EsquemaDaLinha.safeParse(bruto);
    if (!v.success) {
      erros.push({ linha: r.linha, codigo: v.error.issues[0]!.message as MotivoDaLinha });
      continue;
    }
    if (vistos.has(v.data.email)) {
      erros.push({ linha: r.linha, codigo: 'repetido' });
      continue;
    }
    vistos.add(v.data.email);
    validas.push({ linha: r.linha, ...v.data });
  }
  return sucesso({ validas, erros });
}

/** "Linha 14: e-mail inválido". */
export function fraseDoErro(e: ErroDeLinha): string {
  return `Linha ${e.linha}: ${MOTIVOS_DA_LINHA[e.codigo]}`;
}

/** Código que o banco devolveu; desconhecido vira `campos`. */
export function motivoDoBanco(codigo: string): MotivoDaLinha {
  return codigo in MOTIVOS_DA_LINHA ? (codigo as MotivoDaLinha) : 'campos';
}

function contar(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

/** RF-323: "296 válidas, 4 com erro". */
export function resumoDaPrevia(p: Previa): string {
  return `${contar(p.validas.length, 'válida', 'válidas')}, ${p.erros.length} com erro`;
}

/** Relatório final do banco. */
export function resumoDaImportacao(r: { criadas: number; atualizadas: number; ignoradas: number; erros: number }): string {
  return [
    contar(r.criadas, 'pessoa criada', 'pessoas criadas'),
    contar(r.atualizadas, 'atualizada', 'atualizadas'),
    contar(r.ignoradas, 'já existia', 'já existiam'),
    `${r.erros} com erro`,
  ].join(', ');
}

/**
 * Decide se a importação pode seguir (painel 3.1, divergência 11): com erro
 * de prévia, só com "Importar só as linhas válidas"; sem linha válida, nunca.
 */
export function decidirImportacao(p: Previa, soValidas: boolean): Resultado<LinhaImportada[]> {
  if (p.erros.length > 0 && !soValidas) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.comErros));
  if (p.validas.length === 0) return falha(new ErroDeDominio('entrada_invalida', MENSAGENS_DA_IMPORTACAO.nenhumaValida));
  return sucesso(p.validas);
}
