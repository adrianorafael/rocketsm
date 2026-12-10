// Domínio da administração de pessoas e grupos (spec 0011, CT-U01 a
// CT-U07): papéis, gestor, grupos, matriz com CSV, frases do "por que vê" e
// as entradas das Server Actions. lib/dominio/administracao fica a 100%
// (CT-U14, npm run test:cobertura).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  EsquemaConvidarUsuario, EsquemaDefinirAcessos, EsquemaExplicarAcesso, EsquemaListarUsuarios, EsquemaSalvarGrupo, EsquemaSalvarUsuario,
} from '@/lib/dominio/administracao/entradas';
import { explicarAcesso, fraseDoMotivo, Motivo } from '@/lib/dominio/administracao/explicacao';
import { conferirCanal, conferirConfirmacoesDoGrupo, hierarquiaDeGrupoValida, niveisEfetivos } from '@/lib/dominio/administracao/grupos';
import { campoCsv, celulaDaMatriz, LEGENDA_DA_MATRIZ, MATRIZ_DE_PERMISSOES, matrizEmCsv, ORDEM_DOS_PAPEIS } from '@/lib/dominio/administracao/matriz';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import { decidirPapeis, mudaAdministrador, papeisCombinam, papeisQuePedemConfirmacao, papeisValidos } from '@/lib/dominio/administracao/papeis';
import { cadeiaDeGestores, conferirGestor, criaCicloDeGestor, recusarPropriaConta } from '@/lib/dominio/administracao/pessoas';
import { TIPOS_DE_ACESSO } from '@/lib/dominio/administracao/tipos';

const recusa = (r: { ok: boolean; erro?: { codigo: string; message: string } }) => (r.ok ? ['ok'] : [r.erro!.codigo, r.erro!.message]);
const PESSOA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f';
const OUTRA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01';

describe('papéis (CT-U01, RF-U05)', () => {
  test('auditor não combina com papel de escrita', () => {
    expect(papeisCombinam(['auditor'])).toBe(true);
    expect(papeisCombinam(['agente', 'administrador'])).toBe(true);
    expect(papeisCombinam(['auditor', 'coordenador'])).toBe(false);
  });
  test('lista gravável: ordem, sem repetição, só conhecidos', () => {
    expect(papeisValidos(['coordenador', 'agente', 'agente'])).toEqual(['agente', 'coordenador']);
    expect(papeisValidos(['solicitante'])).toBeNull();
    expect(papeisValidos(['auditor', 'agente'])).toBeNull();
  });
  test('confirmação só para administrador e auditor novos', () => {
    expect(papeisQuePedemConfirmacao(['administrador', 'agente'], ['agente'])).toEqual(['administrador']);
    expect(papeisQuePedemConfirmacao(['administrador'], ['administrador'])).toEqual([]);
  });
  test('decisão com as mensagens', () => {
    expect(recusa(decidirPapeis(['root'], [], true))).toEqual(['entrada_invalida', M.papelDesconhecido]);
    expect(recusa(decidirPapeis(['auditor', 'agente'], [], true))).toEqual(['regra_violada', M.auditorSemEscrita]);
    expect(recusa(decidirPapeis(['auditor'], [], false))).toEqual(['entrada_invalida', M.confirmeOPapel(['auditor'])]);
    expect(M.confirmeOPapel(['administrador'])).toContain('Conceder administrador');
    expect(decidirPapeis(['agente', 'administrador'], ['administrador'], false)).toEqual({ ok: true, valor: ['administrador', 'agente'] });
  });
  test('muda o administrador quando concede ou revoga', () => {
    expect(mudaAdministrador(['administrador'], [])).toBe(true);
    expect(mudaAdministrador([], ['administrador'])).toBe(true);
    expect(mudaAdministrador(['agente'], ['agente'])).toBe(false);
  });
});

describe('pessoas (CT-U02, RF-U01 a RF-U04, RF-U07)', () => {
  test('ciclo de gestores', () => {
    expect(criaCicloDeGestor('a', ['b', 'a'])).toBe(true);
    expect(criaCicloDeGestor('a', ['b', 'c'])).toBe(false);
  });
  test('cadeia sobe pelo mapa, para no ciclo e no limite', () => {
    const gestorDe = new Map<string, string | null>([['a', 'b'], ['b', 'c'], ['c', null]]);
    expect(cadeiaDeGestores('a', gestorDe)).toEqual(['a', 'b', 'c']);
    expect(cadeiaDeGestores('x', gestorDe)).toEqual(['x']);
    const circular = new Map<string, string | null>([['a', 'b'], ['b', 'a']]);
    expect(cadeiaDeGestores('a', circular)).toEqual(['a', 'b']);
    expect(cadeiaDeGestores('a', gestorDe, 2)).toEqual(['a', 'b']);
    expect(criaCicloDeGestor('c', cadeiaDeGestores('a', gestorDe))).toBe(true);
  });
  test('a própria conta e o próprio gestor', () => {
    expect(recusa(recusarPropriaConta(PESSOA, PESSOA, M.propriaSessao))).toEqual(['sem_permissao', M.propriaSessao]);
    expect(recusarPropriaConta(PESSOA, OUTRA, M.propriaConta).ok).toBe(true);
    expect(recusa(conferirGestor(PESSOA, PESSOA))).toEqual(['regra_violada', M.cicloDeGestores]);
    expect(conferirGestor(PESSOA, null).ok).toBe(true);
    expect(conferirGestor(PESSOA, OUTRA).ok).toBe(true);
  });
  test('aviso da desativação (RN-042), sem gênero', () => {
    expect(M.avisoDeDesativacao('Letícia', 2, 0)).toBe('2 registros continuam atribuídos a Letícia. Reatribuir agora?');
    expect(M.avisoDeDesativacao('Letícia', 1, 1)).toBe('1 registro continua atribuído a Letícia; 1 aprovação pendente continua com Letícia. Reatribuir agora?');
    expect(M.avisoDeDesativacao('Rafael', 0, 3)).toBe('3 aprovações pendentes continuam com Rafael. Reatribuir agora?');
    expect(M.avisoDeDesativacao('Rafael', 0, 0)).toBeNull();
  });
});

describe('grupos (CT-U03 a CT-U06, RF-U08 a RF-U11)', () => {
  test('hierarquia de um nível', () => {
    expect(hierarquiaDeGrupoValida(false, true, false, true)).toBe(true);
    expect(hierarquiaDeGrupoValida(true, false, true, false)).toBe(true);
    expect(hierarquiaDeGrupoValida(true, true, true, false)).toBe(false);
  });
  test('canal: Teams só se mantém, Slack com id', () => {
    expect(recusa(conferirCanal('teams', null, null))).toEqual(['entrada_invalida', M.canalTeams]);
    expect(conferirCanal('teams', null, 'teams').ok).toBe(true);
    expect(recusa(conferirCanal('slack', 'geral', 'nenhum'))).toEqual(['entrada_invalida', M.canalSlack]);
    expect(recusa(conferirCanal('slack', null, null))).toEqual(['entrada_invalida', M.canalSlack]);
    expect(conferirCanal('slack', 'C0123456789', null).ok).toBe(true);
    expect(conferirCanal('nenhum', null, 'slack').ok).toBe(true);
  });
  test('confirmações do restrito e da desativação com registros abertos', () => {
    const ativo = { restrito: false, ativo: true, registrosAbertos: 2 };
    expect(conferirConfirmacoesDoGrupo(null, true, true, true).ok).toBe(true);
    expect(recusa(conferirConfirmacoesDoGrupo(null, true, true, false))).toEqual(['entrada_invalida', M.confirmeORestrito]);
    expect(conferirConfirmacoesDoGrupo({ ...ativo, restrito: true }, true, true, false).ok).toBe(true);
    expect(recusa(conferirConfirmacoesDoGrupo(ativo, false, false, false))).toEqual(['entrada_invalida', M.confirmeADesativacaoDoGrupo(2)]);
    expect(conferirConfirmacoesDoGrupo({ ...ativo, registrosAbertos: 0 }, false, false, false).ok).toBe(true);
    expect(conferirConfirmacoesDoGrupo({ ...ativo, ativo: false }, false, false, false).ok).toBe(true);
    expect(conferirConfirmacoesDoGrupo(ativo, false, true, false).ok).toBe(true);
    expect(conferirConfirmacoesDoGrupo(null, false, true, false).ok).toBe(true);
    expect(M.confirmeADesativacaoDoGrupo(1)).toBe('1 registro aberto continua no grupo e fica visível a quem já os atende. Confirme para desativar.');
    expect(M.confirmeADesativacaoDoGrupo(2)).toContain('2 registros abertos continuam no grupo e ficam visíveis');
  });
  test('níveis efetivos: o padrão onde não há linha ou o valor é desconhecido', () => {
    const n = niveisEfetivos({ incidente: 'ler_todos', problema: 'tudo' });
    expect(Object.keys(n)).toEqual([...TIPOS_DE_ACESSO]);
    expect(n.incidente).toBe('ler_todos');
    expect(n.problema).toBe('atender_atribuidos');
    expect(n.artigo).toBe('atender_atribuidos');
  });
});

describe('matriz de permissões (CT-U07, RF-U17)', () => {
  test('é a da seção 5 de autenticacao-e-papeis.md, linha por linha', () => {
    const doc = readFileSync('docs/06-acessos-e-administracao/autenticacao-e-papeis.md', 'utf8');
    const secao = doc.slice(doc.indexOf('## 5. Matriz'), doc.indexOf('## 6.'));
    const linhas = secao.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| Funcionalidade') && !l.startsWith('| ---'));
    expect(MATRIZ_DE_PERMISSOES).toHaveLength(linhas.length);
    linhas.forEach((l, i) => {
      const celulas = l.split('|').slice(1, -1).map((c) => c.trim().replaceAll('`', ''));
      const minha = MATRIZ_DE_PERMISSOES[i]!;
      expect(minha.funcionalidade).toBe(celulas[0]);
      ORDEM_DOS_PAPEIS.forEach((p, j) => {
        const c = minha.papeis[p];
        expect(c.nota === undefined ? c.permissao : `${c.permissao} (${c.nota})`).toBe(celulas[j + 1]);
      });
    });
    expect(Object.keys(LEGENDA_DA_MATRIZ)).toEqual(['S', 'G', 'P', 'A', 'L', 'N']);
  });
  test('célula inválida é defeito', () => {
    expect(celulaDaMatriz('G (CHG)')).toEqual({ permissao: 'G', nota: 'CHG' });
    expect(() => celulaDaMatriz('X')).toThrow('célula inválida');
  });
  test('CSV com aspas, CRLF e sem fórmula', () => {
    expect(campoCsv('simples')).toBe('simples');
    expect(campoCsv('a, b')).toBe('"a, b"');
    expect(campoCsv('diz "oi"')).toBe('"diz ""oi"""');
    expect(campoCsv('=SOMA(A1)')).toBe("'=SOMA(A1)");
    expect(campoCsv('-1;2')).toBe('"\'-1;2"');
    const csv = matrizEmCsv();
    const linhas = csv.split('\r\n');
    expect(linhas[0]).toBe('Funcionalidade,solicitante,agente,coordenador,gestor_de_mudancas,administrador,auditor');
    expect(linhas).toHaveLength(MATRIZ_DE_PERMISSOES.length + 2);
    expect(csv).toContain('"Pedir item, montar carrinho, submeter",S,S,S,S,S,N');
    expect(csv).toContain('Ver filas e kanban,N,G,G,G,L (todos sem sensíveis),L');
    expect(csv.endsWith('\r\n')).toBe(true);
  });
});

describe('por que vê (CT-U07, RF-U18)', () => {
  test('cada motivo vira uma frase', () => {
    const casos: [unknown, string][] = [
      [{ regra: 'papel', papel: 'auditor' }, 'Tem o papel auditor, que lê todos os registros'],
      [{ regra: 'papel', papel: 'outro' }, 'Tem o papel outro, que lê todos os registros'],
      [{ regra: 'solicitante' }, 'Abriu o registro'],
      [{ regra: 'participante', papel: 'observador' }, 'Participa do registro como observador'],
      [{ regra: 'participante', papel: 'x' }, 'Participa do registro como x'],
      [{ regra: 'responsavel' }, 'É responsável pelo registro'],
      [{ regra: 'grupo', grupo: 'Rede', nivel: null }, 'Membro do grupo Rede, ao qual o registro está atribuído (atende)'],
      [{ regra: 'grupo', grupo: 'Rede', nivel: 'ler_atribuidos' }, 'Membro do grupo Rede, ao qual o registro está atribuído (só leitura)'],
      [{ regra: 'grupo', grupo: 'Rede', nivel: 'raro' }, 'Membro do grupo Rede, ao qual o registro está atribuído (raro)'],
      [{ regra: 'heranca', grupo: 'Wi-Fi', pai: 'Rede' }, 'Membro do grupo Rede, pai do grupo Wi-Fi, que mostra os registros ao pai'],
      [{ regra: 'ler_todos', grupo: 'NOC' }, 'Membro do grupo NOC, que lê todos os registros deste tipo'],
      [{ regra: 'gestor_de_mudancas' }, 'Tem o papel gestor de mudanças'],
      [{ regra: 'tarefa_filha', registro: 'SCTASK0002070', grupo: 'Suporte de Campo', tipo_pai: 'item_requisicao' },
        'Membro do grupo Suporte de Campo, atribuído à SCTASK0002070, filha deste item'],
      [{ regra: 'tarefa_filha', registro: 'ITASK0000001', grupo: null, tipo_pai: 'outro' }, 'Responsável, atribuído à ITASK0000001, filha deste registro'],
      [{ regra: 'item_da_requisicao', registro: 'RITM0000001', grupo: 'RH' }, 'Membro do grupo RH, atribuído ao RITM0000001, item desta requisição'],
      [{ regra: 'pai', registro: 'INC0000001', grupo: 'Rede' }, 'Membro do grupo Rede, atribuído ao INC0000001, de que este registro é filho'],
      [{ regra: 'aprovador' }, 'Aprova uma APR deste registro'],
      [{ regra: 'trava_sensivel' }, 'O registro é sensível e a pessoa não está em grupo com acesso sensível ao item'],
    ];
    for (const [entrada, frase] of casos) expect(fraseDoMotivo(Motivo.parse(entrada))).toBe(frase);
  });
  test('resumo: as frases ou a recusa', () => {
    expect(explicarAcesso(false, [])).toEqual(['Não vê este registro: nenhuma regra dá acesso.']);
    expect(explicarAcesso(true, [])).toEqual(['Vê por uma regra sem descrição.']);
    expect(explicarAcesso(true, [{ regra: 'solicitante' }])).toEqual(['Abriu o registro']);
  });
});

describe('entradas das Server Actions (RF-U19)', () => {
  test('pessoa: vazio vira nulo, caixa liga com on, gestor é uuid', () => {
    const r = EsquemaSalvarUsuario.parse({
      usuarioId: PESSOA, atualizadoEm: '2026-12-10T10:00:00Z', nome: ' Ana ', telefone: ' ', cargo: '', fuso: undefined, vip: 'on',
      departamentoId: '3', gestorId: '',
    });
    expect(r).toMatchObject({ nome: 'Ana', telefone: null, cargo: null, fuso: null, vip: true, departamentoId: 3, gestorId: null, localizacaoId: null });
    expect(EsquemaSalvarUsuario.safeParse({ usuarioId: 'x', atualizadoEm: 'a', nome: 'A' }).success).toBe(false);
    expect(EsquemaSalvarUsuario.safeParse({ usuarioId: PESSOA, atualizadoEm: 'a', nome: 'A', telefone: 9 }).success).toBe(false);
  });
  test('pedido de conta: listas por vírgula ou array, e-mail em minúsculas', () => {
    const r = EsquemaConvidarUsuario.parse({
      nome: 'Ana', email: ' ANA@Exemplo.invalid ', papeis: 'agente, coordenador', grupos: '1, 2, 2', coordenadorDe: ['2'], // scan-secrets:allow (fictício)
      confirmacao: 'true',
    });
    expect(r).toMatchObject({ email: 'ana@exemplo.invalid', papeis: ['agente', 'coordenador'], grupos: [1, 2], coordenadorDe: [2], confirmacao: true }); // scan-secrets:allow (fictício)
    expect(EsquemaConvidarUsuario.parse({ nome: 'Ana', email: 'a@b.co' })).toMatchObject({ papeis: [], grupos: [], coordenadorDe: [], vip: false }); // scan-secrets:allow (fictício)
    expect(EsquemaConvidarUsuario.safeParse({ nome: 'Ana', email: 'sem-arroba' }).success).toBe(false);
    expect(EsquemaConvidarUsuario.safeParse({ nome: 'Ana', email: 'a@b.co', grupos: 5 }).success).toBe(false); // scan-secrets:allow (fictício)
  });
  test('grupo: canal vazio é nenhum, e-mail opcional', () => {
    const r = EsquemaSalvarGrupo.parse({ nome: 'Rede', finalidade: 'atendimento', canal: '', email: '' });
    expect(r).toMatchObject({ canal: 'nenhum', email: null, restrito: false, id: null });
    expect(EsquemaSalvarGrupo.parse({ nome: 'Rede', finalidade: 'cab', canal: 'slack', canalSlackId: 'C0123456789' }).canal).toBe('slack');
    expect(EsquemaSalvarGrupo.safeParse({ nome: 'Rede', finalidade: 'outra' }).success).toBe(false);
  });
  test('acessos, lista e explicação', () => {
    expect(EsquemaDefinirAcessos.parse({ grupoId: '4', incidente: 'ler_todos', problema: '' })).toMatchObject({ grupoId: 4, incidente: 'ler_todos', problema: null, artigo: null });
    expect(EsquemaDefinirAcessos.safeParse({ grupoId: '4', incidente: 'tudo' }).success).toBe(false);
    expect(EsquemaListarUsuarios.parse({})).toMatchObject({ pagina: 1, termo: null, papel: null });
    expect(EsquemaListarUsuarios.parse({ pagina: '3', estado: 'convidado', papel: 'solicitante' })).toMatchObject({ pagina: 3, estado: 'convidado' });
    expect(EsquemaListarUsuarios.safeParse({ pagina: '0' }).success).toBe(false);
    expect(EsquemaExplicarAcesso.parse({ pessoaId: PESSOA, numero: ' sctask0002070 ' }).numero).toBe('SCTASK0002070');
    expect(EsquemaExplicarAcesso.safeParse({ pessoaId: PESSOA, numero: 'INC' }).success).toBe(false);
  });
});
