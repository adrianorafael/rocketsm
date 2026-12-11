// Domínio da spec 0012: leitor do CSV de pessoas, prévia, decisão e
// relatório (RF-V10 a RF-V13; CT-V01), o texto da troca de e-mail (RF-V08)
// e as mensagens novas da administração (CT-V02). Domínio puro, cobertura de 100%.
import { describe, expect, test } from 'vitest';
import { mensagemDeTrocaDeEmail } from '@/lib/dominio/administracao/contas';
import { EsquemaImportacao, EsquemaLiberarConvites, EsquemaTrocarEmail } from '@/lib/dominio/administracao/entradas';
import {
  COLUNAS_DO_CSV, decidirImportacao, fraseDoErro, LIMITES_DA_IMPORTACAO, lerCsvDePessoas, lerRegistros, MENSAGENS_DA_IMPORTACAO as MI,
  motivoDoBanco, MOTIVOS_DA_LINHA, type Previa, resumoDaImportacao, resumoDaPrevia,
} from '@/lib/dominio/administracao/importacao';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';

const A = String.fromCharCode(64);
const CABECALHO = COLUNAS_DO_CSV.join(';');
const csv = (...linhas: string[]) => [CABECALHO, ...linhas].join('\n');
const pessoa = (nome: string, email: string, resto = ';;;;;') => `${nome};${email};${resto}`;
const erroDe = (r: ReturnType<typeof lerCsvDePessoas>) => (r.ok ? null : r.erro.message);

describe('lerRegistros', () => {
  test('ponto e vírgula, aspas, aspas dobradas, quebra dentro de aspas, CRLF e CR', () => {
    expect(lerRegistros('a;"b;c";"d ""e"""\r\nf;"g\nh";i\rj;k')).toEqual([
      { linha: 1, campos: ['a', 'b;c', 'd "e"'] },
      { linha: 2, campos: ['f', 'g\nh', 'i'] },
      { linha: 4, campos: ['j', 'k'] },
    ]);
  });
  test('aspas no meio do campo são texto; registros vazios somem; fim com quebra não cria registro', () => {
    expect(lerRegistros('a"b;c\n\n;;\nd\n')).toEqual([{ linha: 1, campos: ['a"b', 'c'] }, { linha: 4, campos: ['d'] }]);
    expect(lerRegistros('x;')).toEqual([{ linha: 1, campos: ['x', ''] }]);
    expect(lerRegistros('')).toEqual([]);
  });
  test('aspas sem fechamento devolvem null', () => {
    expect(lerRegistros('a;"b\nc')).toBeNull();
  });
});

describe('lerCsvDePessoas (CT-V01)', () => {
  test('lê as oito colunas em qualquer ordem, com BOM, e normaliza', () => {
    const cab = 'PAPEIS;email;nome;cargo;departamento;localidade;email_gestor;grupos';
    const r = lerCsvDePessoas(`﻿${cab}\n"agente, coordenador";Ana${A}Exemplo.Invalid; Ana Lima ;Analista;TI;SP;Gestor${A}Exemplo.invalid;"Rede, Campo ,"`);
    expect(r).toEqual({
      ok: true,
      valor: {
        validas: [{
          linha: 2, nome: 'Ana Lima', email: `ana${A}exemplo.invalid`, cargo: 'Analista', departamento: 'TI', localidade: 'SP',
          email_gestor: `gestor${A}exemplo.invalid`, grupos: ['Rede', 'Campo'], papeis: ['agente', 'coordenador'],
        }],
        erros: [],
      },
    });
  });
  test('campos opcionais vazios viram null e listas vazias', () => {
    const r = lerCsvDePessoas(csv(pessoa('Bia', `bia${A}x.invalid`, ';;;;;')));
    expect(r.ok && r.valor.validas[0]).toEqual({
      linha: 2, nome: 'Bia', email: `bia${A}x.invalid`, cargo: null, departamento: null, localidade: null, email_gestor: null, grupos: [], papeis: [],
    });
  });
  test('cada campo errado vira o código da linha; e-mail repetido no arquivo também', () => {
    const longo = 'x'.repeat(121);
    const r = lerCsvDePessoas(csv(
      pessoa('', `a${A}x.invalid`),
      pessoa('A', 'sem-arroba'),
      pessoa('A', `c${A}x.invalid`, `${longo};;;;;`),
      pessoa('A', `d${A}x.invalid`, `;${longo};;;;`),
      pessoa('A', `e${A}x.invalid`, `;;${longo};;;`),
      pessoa('A', `f${A}x.invalid`, ';;;gestor;;'),
      pessoa('A', `g${A}x.invalid`, `;;;;${Array.from({ length: 21 }, (_, i) => `g${i}`).join(',')};`),
      pessoa('A', `h${A}x.invalid`, `;;;;${longo};`),
      pessoa('A', `i${A}x.invalid`, ';;;;;dono'),
      pessoa('A', `j${A}x.invalid`, ';;;;;auditor,agente'),
      'só;duas',
      pessoa('A', `k${A}x.invalid`),
      pessoa('B', `K${A}x.invalid`),
    ));
    expect(r.ok && r.valor.erros.map((e) => [e.linha, e.codigo])).toEqual([
      [2, 'nome'], [3, 'email'], [4, 'cargo'], [5, 'departamento'], [6, 'localidade'], [7, 'email_gestor'], [8, 'grupos'], [9, 'grupos'],
      [10, 'papeis'], [11, 'papeis'], [12, 'colunas'], [14, 'repetido'],
    ]);
    expect(r.ok && r.valor.validas.map((v) => v.linha)).toEqual([13]);
  });
  test('falhas do arquivo inteiro', () => {
    expect(erroDe(lerCsvDePessoas(''))).toBe(MI.vazio);
    expect(erroDe(lerCsvDePessoas('nome;email'))).toBe(MI.cabecalho);
    expect(erroDe(lerCsvDePessoas(`${CABECALHO};extra`))).toBe(MI.cabecalho);
    expect(erroDe(lerCsvDePessoas(CABECALHO.replace('grupos', 'times')))).toBe(MI.cabecalho);
    expect(erroDe(lerCsvDePessoas(CABECALHO))).toBe(MI.semLinhas);
    expect(erroDe(lerCsvDePessoas(csv('"aberta')))).toBe(MI.aspas);
    expect(erroDe(lerCsvDePessoas(csv(pessoa('Jo\uFFFDo', `j${A}x.invalid`))))).toBe(MI.codificacao);
    expect(erroDe(lerCsvDePessoas('é'.repeat(LIMITES_DA_IMPORTACAO.bytes / 2 + 1)))).toBe(MI.grande);
    const muitas = Array.from({ length: LIMITES_DA_IMPORTACAO.linhas + 1 }, (_, i) => pessoa('A', `p${i}${A}x.invalid`));
    expect(erroDe(lerCsvDePessoas(csv(...muitas)))).toBe(MI.linhas);
  });
  test('2.000 linhas passam (RF-323)', () => {
    const linhas = Array.from({ length: LIMITES_DA_IMPORTACAO.linhas }, (_, i) => pessoa('A', `p${i}${A}x.invalid`));
    const r = lerCsvDePessoas(csv(...linhas));
    expect(r.ok && r.valor.validas.length).toBe(2000);
  });
});

describe('relatório e decisão', () => {
  const linha = { linha: 2, nome: 'A', email: 'a', cargo: null, departamento: null, localidade: null, email_gestor: null, grupos: [], papeis: [] };
  const previa = (validas: number, erros: number): Previa => ({
    validas: Array.from({ length: validas }, () => linha),
    erros: Array.from({ length: erros }, (_, i) => ({ linha: i + 3, codigo: 'email' as const })),
  });
  test('frase, código do banco e resumos', () => {
    expect(fraseDoErro({ linha: 14, codigo: 'email' })).toBe('Linha 14: e-mail inválido');
    expect(motivoDoBanco('departamento')).toBe('departamento');
    expect(motivoDoBanco('desconhecido')).toBe('campos');
    expect(Object.keys(MOTIVOS_DA_LINHA)).toContain('papel_amplo');
    expect(resumoDaPrevia(previa(296, 4))).toBe('296 válidas, 4 com erro');
    expect(resumoDaPrevia(previa(1, 0))).toBe('1 válida, 0 com erro');
    expect(resumoDaImportacao({ criadas: 1, atualizadas: 1, ignoradas: 1, erros: 0 })).toBe('1 pessoa criada, 1 atualizada, 1 já existia, 0 com erro');
    expect(resumoDaImportacao({ criadas: 2, atualizadas: 0, ignoradas: 3, erros: 1 })).toBe('2 pessoas criadas, 0 atualizadas, 3 já existiam, 1 com erro');
  });
  test('decidirImportacao: erros pedem "só válidas"; sem válida nunca', () => {
    expect(decidirImportacao(previa(2, 1), false)).toMatchObject({ ok: false, erro: { message: MI.comErros } });
    expect(decidirImportacao(previa(2, 1), true)).toMatchObject({ ok: true, valor: [linha, linha] });
    expect(decidirImportacao(previa(0, 1), true)).toMatchObject({ ok: false, erro: { message: MI.nenhumaValida } });
    expect(decidirImportacao(previa(0, 0), false)).toMatchObject({ ok: false, erro: { message: MI.nenhumaValida } });
  });
});

describe('troca de e-mail, mensagens e entradas da spec 0012', () => {
  test('o texto da troca leva o link e não leva HTML', () => {
    const m = mensagemDeTrocaDeEmail('https://auth.exemplo.invalid/v?t=1');
    expect(m.assunto).toBe('Confirme o seu novo e-mail no FeedSM');
    expect(m.texto).toContain('https://auth.exemplo.invalid/v?t=1');
    expect(m.texto).not.toMatch(/</);
  });
  test('aviso do repasse', () => {
    expect(M.avisoDeRepasse(0, 0)).toBeNull();
    expect(M.avisoDeRepasse(1, 0)).toBe('1 aprovação pendente foi repassada ao substituto.');
    expect(M.avisoDeRepasse(0, 2)).toBe('2 aprovações ficaram sem substituto: escolha quem decide.');
  });
  test('entradas: e-mail normalizado, modo padrão, lista de convites', () => {
    expect(EsquemaTrocarEmail.parse({ usuarioId: '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01', email: ` A${A}B.invalid ` }).email).toBe(`a${A}b.invalid`);
    expect(EsquemaImportacao.parse({ texto: 'x' })).toEqual({ texto: 'x', modo: 'criar', enviar: false, confirmacao: false, soValidas: false });
    expect(EsquemaImportacao.safeParse({ texto: 'x'.repeat(LIMITES_DA_IMPORTACAO.bytes + 2) }).success).toBe(false);
    expect(EsquemaLiberarConvites.parse({ convites: '3, 4,3' })).toEqual({ convites: [3, 4] });
  });
});
