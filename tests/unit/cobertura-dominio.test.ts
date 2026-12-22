// Regras de apresentação e de URL das telas que ainda não tinham teste próprio
// (specs 0021, 0028 e 0029); com os demais unitários, fecham lib/dominio a 100%.
import { z } from 'zod';
import { describe, expect, test } from 'vitest';
import * as apresentacao from '@/lib/dominio/administracao/apresentacao';
import { dataEHoraNoFuso, dataNoFuso, partesNoFuso } from '@/lib/dominio/administracao/datas';
import { acoesDaFicha, confirmacaoDoPapel, dialogoDaAcao, segundoFatorEmTexto, sessoesAbertasEmTexto } from '@/lib/dominio/administracao/ficha';
import { valoresDosDetalhes } from '@/lib/dominio/atendimento/detalhes';
import { MENSAGENS_DO_ATENDIMENTO } from '@/lib/dominio/atendimento/mensagens';
import { MENSAGENS_DE_ADMINISTRACAO } from '@/lib/dominio/administracao/mensagens';
import { rotuloDoRisco, textoDaDecisaoAnterior } from '@/lib/dominio/aprovacoes/central';
import { estadoDeErroDeValidacao, MENSAGENS } from '@/lib/dominio/autenticacao';
import { consultaDaLista, queryDaLista } from '@/lib/dominio/conhecimento/lista';
import { formatar, podeEscreverNaBase } from '@/lib/dominio/conhecimento/telas';
import * as portal from '@/lib/dominio/portal/apresentacao';

const FUSO = 'America/Sao_Paulo';
const SEM_FILTRO = { termo: null, papel: null, grupoId: null, estado: null, pagina: 1 };

describe('lista de pessoas da administração (RF-D05 a RF-D10)', () => {
  test('origem, papéis, grupos e iniciais por extenso', () => {
    expect(apresentacao.origemPorExtenso('seed')).toBe('instalação');
    expect(apresentacao.origemPorExtenso('outra')).toBe('outra');
    expect(apresentacao.papeisEmTexto([])).toBe('Solicitante');
    expect(apresentacao.papeisEmTexto(['coordenador', 'agente', 'x'])).toBe('Agente, Coordenador');
    const nomes = new Map([[1, 'Rede']]);
    expect(apresentacao.gruposEmTexto([1, 9], nomes)).toBe('Rede');
    expect(apresentacao.gruposEmTexto([9], nomes)).toBe('Nenhum');
    expect(apresentacao.iniciais('  maria da silva ')).toBe('MS');
    expect(apresentacao.iniciais('ana')).toBe('A');
    expect(apresentacao.iniciais('   ')).toBe('?');
  });

  test('filtros: o inválido vira ausente e a busca da URL só leva o que vale', () => {
    expect(apresentacao.sanearFiltros({ termo: ['  ana '], papel: 'agente', grupo: '3', situacao: 'ativo', pagina: '2' }))
      .toEqual({ termo: 'ana', papel: 'agente', grupoId: 3, estado: 'ativo', pagina: 2 });
    expect(apresentacao.sanearFiltros({ termo: 'x'.repeat(500), papel: 'root', grupo: '9999999999', situacao: 'z', pagina: '20000' }))
      .toEqual(SEM_FILTRO);
    expect(apresentacao.sanearFiltros({ grupo: '0', pagina: 'a' })).toEqual(SEM_FILTRO);
    expect(apresentacao.buscaDosFiltros(SEM_FILTRO)).toBe('');
    const cheio = { termo: 'ana', papel: 'agente' as const, grupoId: 3, estado: 'ativo' as const, pagina: 2 };
    expect(apresentacao.buscaDosFiltros(cheio)).toBe('?termo=ana&papel=agente&grupo=3&situacao=ativo&pagina=2');
    expect(apresentacao.temFiltro(cheio)).toBe(true);
    expect(apresentacao.temFiltro({ ...SEM_FILTRO, estado: 'ativo' })).toBe(true);
    expect(apresentacao.temFiltro(SEM_FILTRO)).toBe(false);
  });

  test('o estado vazio nomeia os filtros ativos (RF-D09)', () => {
    expect(apresentacao.textoDoVazio({ ...SEM_FILTRO, papel: 'auditor', estado: 'desativado' }, null))
      .toBe('Não há ninguém desativado com o papel Auditor. Tire o filtro de situação ou de papel.');
    expect(apresentacao.textoDoVazio({ ...SEM_FILTRO, grupoId: 1 }, 'Rede')).toBe('Não há ninguém no grupo Rede. Tire o filtro de grupo.');
    expect(apresentacao.textoDoVazio({ ...SEM_FILTRO, grupoId: 1, termo: 'bo' }, null))
      .toBe('Não há ninguém no grupo escolhido que corresponda a "bo". Tire o filtro de grupo ou da busca.');
    expect(apresentacao.textoDoVazio(SEM_FILTRO, null)).toBe('Não há ninguém. Tire o filtro .');
  });

  test('paginação, resumo e apoio da lista', () => {
    expect(apresentacao.paginasParaMostrar(1, 3)).toEqual([1, 2, 3]);
    expect(apresentacao.paginasParaMostrar(6, 12)).toEqual([1, 'reticencias', 5, 6, 7, 'reticencias', 12]);
    expect(apresentacao.paginasParaMostrar(1, 12)).toEqual([1, 2, 'reticencias', 12]);
    expect(apresentacao.paginasParaMostrar(12, 12)).toEqual([1, 'reticencias', 11, 12]);
    expect(apresentacao.mostrando(1, 0)).toBe('Nenhum usuário');
    expect(apresentacao.mostrando(1, 1)).toBe('Mostrando 1 a 1 de 1 usuário');
    expect(apresentacao.mostrando(2, 132)).toMatch(/^Mostrando \d+ a \d+ de 132 usuários$/);
    expect(apresentacao.totalDePaginas(0)).toBe(1);
    expect(apresentacao.apoioDaLista({ ativo: 1, convidado: 2, desativado: 1 })).toMatch(/^1 ativo, 2 convidados e 1 desativado\. /);
    expect(apresentacao.apoioDaLista({ ativo: 2, convidado: 1, desativado: 0 })).toMatch(/^2 ativos, 1 convidado e 0 desativados\. /);
  });

  test('último acesso no fuso da instalação (R0021-27)', () => {
    const agora = new Date('2026-12-18T15:00:00Z');
    expect(apresentacao.dataDoAcesso(null, agora, FUSO)).toBe('Nunca entrou');
    expect(apresentacao.dataDoAcesso('inválida', agora, FUSO)).toBe('Nunca entrou');
    expect(apresentacao.dataDoAcesso('2026-12-18T12:14:00Z', agora, FUSO)).toBe('Hoje, 09:14');
    expect(apresentacao.dataDoAcesso('2026-12-17T12:14:00Z', agora, FUSO)).toBe('17/12/2026');
    const semConta = { id: null, convite_id: 1, estado: 'convidado' as const };
    expect(apresentacao.ultimoAcessoEmTexto(semConta, undefined, 'falhou', agora, FUSO)).toMatch(/falhou/);
    expect(apresentacao.ultimoAcessoEmTexto(semConta, undefined, 'pendente', agora, FUSO)).toBe('Convite ainda não enviado');
    const convidado = { id: 'u', convite_id: null, estado: 'convidado' as const };
    const enviado = { ultimo_acesso: null, convite_enviado_em: '2026-12-15T12:00:00Z' };
    expect(apresentacao.ultimoAcessoEmTexto(convidado, enviado, undefined, agora, FUSO)).toBe('Convite enviado em 15/12');
    expect(apresentacao.ultimoAcessoEmTexto(convidado, { ...enviado, convite_enviado_em: 'x' }, undefined, agora, FUSO)).toBe('Nunca entrou');
    expect(apresentacao.ultimoAcessoEmTexto(convidado, undefined, undefined, agora, FUSO)).toBe('Nunca entrou');
  });

  test('datas: instante ou fuso que não se leem dão null', () => {
    const d = new Date('2026-12-17T17:05:00Z');
    expect(dataEHoraNoFuso(d, FUSO)).toBe('17/12/2026 às 14:05');
    expect(dataNoFuso(d, FUSO)).toBe('17/12/2026');
    expect(partesNoFuso(new Date('x'), FUSO)).toBeNull();
    expect(dataEHoraNoFuso(d, 'Fuso/Invalido')).toBeNull();
    expect(dataNoFuso(d, 'Fuso/Invalido')).toBeNull();
  });
});

describe('ficha da pessoa (RF-D11 a RF-D15)', () => {
  test('ações por situação', () => {
    const base = { propria: false, temFator: false, bloqueado: false, temConvite: false };
    expect(acoesDaFicha({ ...base, estado: 'convidado' })).toEqual({ tipo: 'acoes', acoes: [], desbloquear: false });
    expect(acoesDaFicha({ ...base, estado: 'convidado', temConvite: true }))
      .toEqual({ tipo: 'acoes', acoes: ['reenviar_convite', 'cancelar_convite'], desbloquear: false });
    expect(sessoesAbertasEmTexto(0)).toBe('Nenhuma');
    expect(sessoesAbertasEmTexto(2)).toBe('2');
    expect(segundoFatorEmTexto(null)).toBe('Não cadastrado');
    expect(segundoFatorEmTexto('01/12/2026')).toBe('Aplicativo autenticador, desde 01/12/2026');
  });

  test('dar e retirar auditor pedem confirmação própria', () => {
    expect(confirmacaoDoPapel('Ana', [], ['auditor'])).toMatchObject({ titulo: 'Dar o papel de auditor a Ana?', botao: 'Dar o papel' });
    expect(confirmacaoDoPapel('Ana', ['auditor'], [])).toMatchObject({ titulo: 'Retirar o papel de auditor de Ana?', botao: 'Retirar o papel' });
  });

  test('cada ação tem o seu diálogo', () => {
    expect(dialogoDaAcao('encerrar_sessoes', 'Ana', 0).textos).toHaveLength(1);
    expect(dialogoDaAcao('encerrar_sessoes', 'Ana', 2).textos[1]).toBe('2 sessões abertas serão encerradas.');
    expect(dialogoDaAcao('redefinir_fator', 'Ana', 0)).toMatchObject({ botao: 'Redefinir', critico: true });
    expect(dialogoDaAcao('desativar', 'Ana', 0)).toMatchObject({ botao: 'Desativar acesso', critico: true });
    expect(dialogoDaAcao('cancelar_convite', 'Ana', 0)).toMatchObject({ botao: 'Cancelar convite', critico: true });
    expect(dialogoDaAcao('reenviar_convite', 'Ana', 0)).toMatchObject({ textos: [], critico: false });
    expect(dialogoDaAcao('reativar', 'Ana', 0)).toMatchObject({ textos: [], critico: false });
  });

  test('o motivo entra na frase da gravação parcial', () => {
    expect(MENSAGENS_DE_ADMINISTRACAO.dadosSalvosEmailNao('m')).toBe('Os dados foram salvos. O e-mail não: m');
    expect(MENSAGENS_DE_ADMINISTRACAO.papeisSalvosEmailNao('m')).toBe('Os papéis foram salvos. O e-mail não: m');
    expect(MENSAGENS_DE_ADMINISTRACAO.dadosEPapeisSalvosEmailNao('m')).toBe('Os dados e os papéis foram salvos. O e-mail não: m');
  });
});

describe('aprovações, autenticação e base de conhecimento', () => {
  test('risco conhecido, desconhecido e ausente', () => {
    expect(rotuloDoRisco(null)).toBeNull();
    expect(rotuloDoRisco('desconhecido')).toBe('desconhecido');
    expect(textoDaDecisaoAnterior(null, null)).toBe('Esta aprovação já foi decidida.');
  });

  test('erro de validação sem caminho cai no formulário; sem problema, a mensagem geral', () => {
    const r = z.string().safeParse(1);
    if (r.success) throw new Error('devia falhar');
    expect(estadoDeErroDeValidacao(r.error)).toMatchObject({ ok: false, campos: { formulario: expect.any(String) } });
    expect(estadoDeErroDeValidacao(new z.ZodError([]))).toMatchObject({ mensagem: MENSAGENS.senhaNaoSalva });
  });

  test('a URL da lista da base leva só os filtros escolhidos (RF-CO03)', () => {
    const cheia = consultaDaLista({ termo: 'vpn', estado: 'publicado', categoria: '2', visibilidade: 'portal', erro_conhecido: 'true', revisao: 'true', pagina: '3' });
    expect(queryDaLista(cheia)).toBe('?termo=vpn&estado=publicado&categoria=2&visibilidade=portal&erro_conhecido=true&revisao=true&pagina=3');
    expect(queryDaLista(consultaDaLista({}))).toBe('');
  });

  test('quem escreve na base e os botões da barra (RF-CO05)', () => {
    expect(podeEscreverNaBase(['solicitante', 'agente'])).toBe(true);
    expect(podeEscreverNaBase(['solicitante'])).toBe(false);
    expect(formatar('veja ', 5, 5, 'link')).toEqual({ texto: 'veja [texto do link](https://)', inicio: 21, fim: 29 });
    expect(formatar('um\ndois', 3, 3, 'item').texto).toBe('um\n- dois');
    expect(formatar('um\ndois', 0, 2, 'item').texto).toBe('- um\ndois');
  });
});

describe('datas do portal (RF-O17, RF-O22)', () => {
  test('data ausente ou ilegível dá null', () => {
    expect(portal.dataEHoraNoFuso(null, FUSO)).toBeNull();
    expect(portal.dataEHoraNoFuso('x', FUSO)).toBeNull();
    expect(portal.dataNoFuso(null, FUSO)).toBeNull();
    expect(portal.dataNoFuso('x', FUSO)).toBeNull();
    const agora = new Date('2026-12-01T00:00:00Z');
    expect(portal.textoDoPrazo({ situacao: 'em_curso', previstoEm: null, aguardandoVoce: false }, FUSO, agora)).toBeNull();
    expect(portal.textoDoPrazo({ situacao: 'em_curso', previstoEm: 'x', aguardandoVoce: false }, FUSO, agora)).toBeNull();
  });
});

describe('atendimento: campos da aba Detalhes e textos do duplicado e do vínculo', () => {
  test('campo nulo vira vazio, e o CRLF vira LF', () => {
    expect(valoresDosDetalhes({ titulo: 't', descricao: null, categoria: null, servico: null, sistemasAfetados: null }))
      .toEqual({ titulo: 't', descricao: '', categoriaId: '', servicoId: '', sistemasAfetados: '' });
    expect(valoresDosDetalhes({ titulo: 't', descricao: 'a\r\nb', categoria: { id: 1 }, servico: { id: 2 }, sistemasAfetados: 'x' }))
      .toEqual({ titulo: 't', descricao: 'a\nb', categoriaId: '1', servicoId: '2', sistemasAfetados: 'x' });
  });

  test('o texto do duplicado só cita tarefas canceladas quando há', () => {
    expect(MENSAGENS_DO_ATENDIMENTO.duplicadoFechado('INC1', 'INC2', 0)).toBe('INC1 foi fechado como duplicado de INC2.');
    expect(MENSAGENS_DO_ATENDIMENTO.duplicadoFechado('INC1', 'INC2', 2)).toBe('INC1 foi fechado como duplicado de INC2. 2 tarefa(s) cancelada(s).');
    expect(MENSAGENS_DO_ATENDIMENTO.vinculoCriado('INC3')).toBe('Vínculo com INC3 criado.');
  });
});
