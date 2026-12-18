// Telas de pessoas da administração (spec 0021): CT-D03 (filtros, vazio,
// último acesso, a lista que redireciona e a que falha), CT-D04 (salvar a
// ficha), CT-D06 (o convite pela tela), CT-D07 (as ações da ficha e os
// diálogos) e CT-D12 (nenhum `loading.tsx` acima da administração e as
// armadilhas da CSP nos arquivos novos). O e2e cobre o resto (CT-D10).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { aplicarAmbiente } from './apoio/ambiente';
import { chamadasDe, criarClienteFalso, USUARIO } from './apoio/supabase-falso';
import type { ContextoAdministracao } from '@/lib/casos-de-uso/administracao/pessoas';
import type { EntradaSalvarFicha } from '@/lib/dominio/administracao/entradas';
import { MENSAGENS_DE_ADMINISTRACAO as M } from '@/lib/dominio/administracao/mensagens';
import {
  gruposEmTexto, papeisEmTexto, sanearFiltros, textoDoVazio, ultimoAcessoEmTexto,
} from '@/lib/dominio/administracao/apresentacao';
import {
  acaoTemDialogo, acoesDaFicha, ALTERACOES_NAO_SALVAS, confirmacaoDoPapel, dialogoDaAcao, ehUuid, papelIncompativel,
  sessoesQueSeraoEncerradas,
} from '@/lib/dominio/administracao/ficha';

vi.mock('server-only', () => ({}));
let cliente = criarClienteFalso();
vi.mock('@/lib/supabase/servidor', () => ({ criarClienteServidor: async () => cliente }));

type Modulos = {
  dados: typeof import('@/lib/dados');
  ficha: typeof import('@/lib/casos-de-uso/administracao/ficha');
  convite: typeof import('@/lib/casos-de-uso/administracao/convite');
  telas: typeof import('@/lib/casos-de-uso/administracao/telas');
};
let m: Modulos;
beforeAll(async () => {
  aplicarAmbiente(vi.stubEnv);
  m = {
    dados: await import('@/lib/dados'),
    ficha: await import('@/lib/casos-de-uso/administracao/ficha'),
    convite: await import('@/lib/casos-de-uso/administracao/convite'),
    telas: await import('@/lib/casos-de-uso/administracao/telas'),
  };
});

const OUTRA = '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e01';
const AGORA = Date.parse('2026-12-10T12:00:00Z') / 1000;
const ok = (data: unknown) => ({ data, error: null });
const erroDb = (code: string) => ({ data: null, error: { code, message: 'mensagem interna do banco' } });
const fator = { id: 'f1', factor_type: 'totp', status: 'verified', created_at: '2026-01-01T00:00:00Z' };
type Resposta = { data: unknown; error: unknown };

function fichaDe(p: Partial<Record<string, unknown>> = {}) {
  return {
    id: OUTRA, nome: 'Juliana Prado', email: 'juliana@exemplo.invalid', telefone: null, cargo: 'Analista', departamento_id: null, // scan-secrets:allow (fictício)
    departamento: null, localizacao_id: null, localidade: null, gestor: null, fuso: null, vip: false, ativo: true, estado: 'ativo',
    origem: 'manual', desativado_em: null, sessoes_encerradas_em: null, atualizado_em: 'T1', papeis: ['agente'],
    grupos: [], convite: null, ultimo_administrador: false, registros_abertos: 0, aprovacoes_pendentes: 0, ...p,
  };
}

/**
 * O contexto com o falso: `fichas` são as leituras de `ler_usuario` em
 * ordem (a última se repete); `rpcs` responde as gravações.
 */
function contexto(c: {
  fichas?: ReturnType<typeof fichaDe>[]; rpcs?: Record<string, Resposta | (() => Resposta)>; totp?: number | null; falharFatores?: boolean;
} = {}): ContextoAdministracao {
  const fichas = c.fichas ?? [fichaDe()];
  let leitura = 0;
  cliente = criarClienteFalso({
    todos: [fator],
    ...(c.falharFatores ? { erros: { listFactors: 'falhou' } } : {}),
    rpcPor: (nome) => {
      const r = c.rpcs?.[nome];
      if (r) return typeof r === 'function' ? r() : r;
      if (nome === 'meu_relogio_de_fatores') return ok({ mudou_em: '2026-01-01T00:00:00Z' });
      if (nome === 'ler_parametros') return ok({ parametros: [], fuso: 'America/Sao_Paulo', idioma: 'pt-BR', atualizado_em: 'x' });
      if (nome === 'ler_usuario') return ok(fichas[Math.min(leitura++, fichas.length - 1)]);
      if (nome === 'salvar_usuario') return ok({ id: 1, atualizado_em: 'T2' });
      if (nome === 'definir_papeis_usuario_conferidos') return ok({ id: OUTRA, papeis: ['agente', 'administrador'], sessoes_encerradas: true });
      if (nome === 'trocar_email_usuario') return ok({ id: 9, estado: 'pendente' });
      return undefined;
    },
  });
  return {
    dados: m.dados.criarAcessoDados(cliente), idCorrelacao: '0b9e6c1e-1f2a-4c3d-8e4f-000000000003',
    agora: () => new Date(AGORA * 1000), usuarioId: USUARIO, papeis: ['administrador'],
    segundoFatorEm: c.totp === undefined ? AGORA - 60 : c.totp,
  };
}

function entrada(p: Partial<EntradaSalvarFicha> = {}): EntradaSalvarFicha {
  return {
    usuarioId: OUTRA, atualizadoEm: 'T1', nome: 'Juliana Prado', telefone: null, cargo: 'Analista', departamentoId: null,
    localizacaoId: null, gestorId: null, fuso: null, vip: false, email: 'juliana@exemplo.invalid', // scan-secrets:allow (fictício)
    emailCarregado: 'juliana@exemplo.invalid', papeis: ['agente'], papeisCarregados: ['agente'], confirmacao: false, ...p, // scan-secrets:allow (fictício)
  };
}

const gravadas = () => ['salvar_usuario', 'definir_papeis_usuario_conferidos', 'trocar_email_usuario']
  .filter((n) => chamadasDe(cliente, `rpc:${n}`).length > 0);
const ordem = () => cliente.chamadas.map((x) => x.metodo)
  .filter((x) => ['rpc:salvar_usuario', 'rpc:definir_papeis_usuario_conferidos', 'rpc:trocar_email_usuario'].includes(x));

describe('CT-D04 salvarFichaDoUsuario', () => {
  test('nada mudou: "Nada a salvar." sem RPC de gravação', async () => {
    const r = await m.ficha.salvarFichaDoUsuario(contexto(), entrada());
    expect(r.ok && r.valor.aviso).toBe(M.nadaASalvar);
    expect(gravadas()).toEqual([]);
  });

  test('só o cargo: grava os dados e devolve a trava da releitura', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ cargo: 'Gerente', atualizado_em: 'T2' })] });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente' }));
    expect(r.ok && r.valor).toMatchObject({ gravadas: { dados: true, papeis: false, email: false }, atualizadoEm: 'T2', aviso: M.fichaSalva });
    expect(gravadas()).toEqual(['salvar_usuario']);
  });

  test('só os papéis: não chama salvar_usuario', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ papeis: ['agente', 'coordenador'] })] });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ papeis: ['agente', 'coordenador'] }));
    expect(r.ok && r.valor.gravadas).toEqual({ dados: false, papeis: true, email: false });
    expect(gravadas()).toEqual(['definir_papeis_usuario_conferidos']);
  });

  test('ordem dados, papéis e e-mail; o e-mail comparado com o carregado', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ cargo: 'Gerente', papeis: ['agente', 'coordenador'], atualizado_em: 'T3' })] });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({
      cargo: 'Gerente', papeis: ['agente', 'coordenador'], email: 'nova@exemplo.invalid', // scan-secrets:allow (fictício)
    }));
    expect(ordem()).toEqual(['rpc:salvar_usuario', 'rpc:definir_papeis_usuario_conferidos', 'rpc:trocar_email_usuario']);
    expect(r.ok && r.valor).toMatchObject({ gravadas: { dados: true, papeis: true, email: true }, atualizadoEm: 'T3', emailCarregado: 'nova@exemplo.invalid' }); // scan-secrets:allow (fictício)
  });

  test('papéis trocados por outra sessão: o conflito antes de gravar qualquer parte e antes do código', async () => {
    const ctx = contexto({ fichas: [fichaDe({ papeis: [] })], totp: null });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente', papeis: ['agente', 'administrador'], confirmacao: true }));
    expect(r.ok ? null : [r.erro.codigo, r.erro.message]).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
    expect(gravadas()).toEqual([]);
  });

  test('para na primeira falha e diz o que gravou; a trava adotada evita o 40001 no salvar seguinte', async () => {
    const ctx = contexto({
      fichas: [fichaDe(), fichaDe({ cargo: 'Gerente', atualizado_em: 'T2' })],
      rpcs: { definir_papeis_usuario_conferidos: erroDb('22023') },
    });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente', papeis: ['agente', 'coordenador'] }));
    expect(r.ok && r.valor).toMatchObject({
      gravadas: { dados: true, papeis: false, email: false }, atualizadoEm: 'T2', papeisCarregados: ['agente'],
      aviso: M.dadosSalvosPapeisNao(M.auditorSemEscrita),
    });
  });

  test('PEND-283: os papéis vão ao banco com os carregados, que confere sob a trava', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ papeis: ['agente', 'coordenador'] })] });
    await m.ficha.salvarFichaDoUsuario(ctx, entrada({ papeis: ['agente', 'coordenador'] }));
    expect(chamadasDe(cliente, 'rpc:definir_papeis_usuario_conferidos')).toEqual([[expect.objectContaining({
      p_usuario: OUTRA, p_papeis_esperados: ['agente'], p_papeis: ['agente', 'coordenador'], p_confirmacao: false,
    })]]);
    expect(chamadasDe(cliente, 'rpc:definir_papeis_usuario')).toHaveLength(0);
  });

  test('PEND-283: o banco viu os papéis mudarem depois da releitura: o conflito, com os dados já salvos ditos', async () => {
    const ctx = contexto({
      fichas: [fichaDe(), fichaDe({ cargo: 'Gerente', atualizado_em: 'T2' })],
      rpcs: { definir_papeis_usuario_conferidos: erroDb('40001') },
    });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente', papeis: ['agente', 'coordenador'] }));
    expect(r.ok && r.valor).toMatchObject({
      gravadas: { dados: true, papeis: false, email: false }, papeisCarregados: ['agente'],
      aviso: M.dadosSalvosPapeisNao(M.conflitoDeVersao), recusa: { codigo: 'conflito_de_versao' },
    });
    const so = contexto({ rpcs: { definir_papeis_usuario_conferidos: erroDb('40001') } });
    const s = await m.ficha.salvarFichaDoUsuario(so, entrada({ papeis: ['agente', 'coordenador'] }));
    expect(s.ok ? null : [s.erro.codigo, s.erro.message]).toEqual(['conflito_de_versao', M.conflitoDeVersao]);
  });

  test('administrador sem a confirmação: nada grava', async () => {
    const r = await m.ficha.salvarFichaDoUsuario(contexto(), entrada({ papeis: ['agente', 'administrador'] }));
    expect(r.ok).toBe(false);
    expect(gravadas()).toEqual([]);
  });

  test('listFactors que falha na pré-conferência sobe como falha de dependência e nada grava (R020B-11)', async () => {
    const { FalhaDeDependencia } = await import('@/lib/dominio/erros');
    const ctx = contexto({ falharFatores: true, totp: AGORA - 900 });
    await expect(m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente', papeis: ['agente', 'administrador'], confirmacao: true })))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
    expect(gravadas()).toEqual([]);
  });

  test('administrador sem o código recente: a reautenticação recusa e nada grava', async () => {
    const r = await m.ficha.salvarFichaDoUsuario(contexto({ totp: AGORA - 900 }), entrada({ cargo: 'Gerente', papeis: ['agente', 'administrador'], confirmacao: true }));
    expect(r.ok ? null : r.erro.codigo).toBe('reautenticacao_exigida');
    expect(gravadas()).toEqual([]);
  });

  test('dados e administrador gravados: a trava subida pelo corte de sessões é adotada', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ cargo: 'Gerente', papeis: ['administrador', 'agente'], atualizado_em: 'T4' })] });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ cargo: 'Gerente', papeis: ['agente', 'administrador'], confirmacao: true }));
    expect(r.ok && r.valor.atualizadoEm).toBe('T4');
  });

  test('só os papéis com os dados mudados por outra pessoa: devolve a trava antiga', async () => {
    const ctx = contexto({ fichas: [fichaDe(), fichaDe({ cargo: 'Outro', papeis: ['agente', 'coordenador'], atualizado_em: 'T5' })] });
    const r = await m.ficha.salvarFichaDoUsuario(ctx, entrada({ papeis: ['agente', 'coordenador'] }));
    expect(r.ok && r.valor.atualizadoEm).toBe('T1');
  });

  test('trava vencida: a mensagem do conflito', async () => {
    const r = await m.ficha.salvarFichaDoUsuario(contexto({ rpcs: { salvar_usuario: erroDb('40001') } }), entrada({ cargo: 'Gerente' }));
    expect(r.ok ? null : r.erro.message).toBe(M.conflitoDeVersao);
  });

  test('VIP marcado grava true; desmarcado, false', async () => {
    await m.ficha.salvarFichaDoUsuario(contexto(), entrada({ vip: true }));
    expect(chamadasDe(cliente, 'rpc:salvar_usuario')[0]).toMatchObject([{ p_vip: true }]);
    await m.ficha.salvarFichaDoUsuario(contexto({ fichas: [fichaDe({ vip: true })] }), entrada({ vip: false }));
    expect(chamadasDe(cliente, 'rpc:salvar_usuario')[0]).toMatchObject([{ p_vip: false }]);
  });
});

describe('CT-D06 convite pela tela', () => {
  const convite = {
    nome: 'Lia Rocha', email: 'lia_r@exemplo.invalid', telefone: null, cargo: null, departamentoId: null, localizacaoId: null, // scan-secrets:allow (fictício)
    gestorId: null, fuso: null, vip: false, papeis: ['agente'], grupos: [3], coordenadorDe: [3], confirmacao: false,
  } as const;

  test('modo convite e modo cadastro; coordenação sempre vazia', async () => {
    let r = await m.convite.convidarPelaTela(contexto({ rpcs: { convidar_usuario: ok({ id: 7, modo: 'convite', estado: 'pendente' }) } }), { ...convite, papeis: [...convite.papeis], grupos: [3], coordenadorDe: [3] });
    expect(r.ok && r.valor.aviso).toBe(M.conviteEnviado('Lia Rocha'));
    expect(chamadasDe(cliente, 'rpc:convidar_usuario')[0]).toMatchObject([{ p_grupos: [{ grupo_id: 3, coordenador: false }] }]);
    r = await m.convite.convidarPelaTela(contexto({ rpcs: { convidar_usuario: ok({ id: 8, modo: 'cadastro', estado: 'pendente' }) } }), { ...convite, papeis: ['agente'], grupos: [], coordenadorDe: [] });
    expect(r.ok && r.valor.aviso).toBe(M.cadastroCriado('Lia Rocha'));
  });

  const repetido = (itens: unknown[]) => contexto({
    rpcs: { convidar_usuario: erroDb('23505'), listar_usuarios: ok({ total: itens.length, itens }) },
  });
  const linha = (p: Record<string, unknown>) => ({
    id: OUTRA, convite_id: null, nome: 'Lia Rocha', email: 'lia_r@exemplo.invalid', estado: 'ativo', origem: 'manual', // scan-secrets:allow (fictício)
    departamento: null, papeis: [], grupos: [], ...p,
  });

  test('e-mail repetido: comparação exata; o curinga do like não acha outra pessoa', async () => {
    let r = await m.convite.convidarPelaTela(repetido([linha({ email: 'liaxr@exemplo.invalid', nome: 'Outra' })]), { ...convite, papeis: ['agente'], grupos: [], coordenadorDe: [] }); // scan-secrets:allow (fictício)
    expect(r.ok ? null : [r.erro.message, (r.erro as unknown as { existente: unknown }).existente]).toEqual([M.emailRepetidoNoCampo, null]);
    r = await m.convite.convidarPelaTela(repetido([linha({ email: 'LIA_R@exemplo.invalid' })]), { ...convite, papeis: ['agente'], grupos: [], coordenadorDe: [] }); // scan-secrets:allow (fictício)
    expect(r.ok ? null : (r.erro as unknown as { existente: unknown }).existente).toEqual({ id: OUTRA, nome: 'Lia Rocha' });
  });

  test('convite pendente sem conta: a mensagem própria, sem link', async () => {
    const r = await m.convite.convidarPelaTela(repetido([linha({ id: null, convite_id: 4, estado: 'convidado' })]), { ...convite, papeis: ['agente'], grupos: [], coordenadorDe: [] });
    expect(r.ok ? null : [r.erro.message, (r.erro as unknown as { existente: unknown }).existente]).toEqual([M.convitePendenteNoCampo, null]);
  });

  test('administrador sem a confirmação: recusa antes do banco', async () => {
    const r = await m.convite.convidarPelaTela(contexto(), { ...convite, papeis: ['administrador'], grupos: [], coordenadorDe: [] });
    expect(r.ok).toBe(false);
    expect(chamadasDe(cliente, 'rpc:convidar_usuario')).toEqual([]);
  });
});

describe('CT-D03 filtros, vazio e último acesso', () => {
  test('cada campo inválido vira "todos" e os outros valem', () => {
    expect(sanearFiltros({ termo: ' ana ', papel: 'chefe', grupo: '12', situacao: 'qualquer', pagina: '999' }))
      .toEqual({ termo: 'ana', papel: null, grupoId: 12, estado: null, pagina: 999 });
    expect(sanearFiltros({ papel: 'auditor', grupo: '-1', situacao: 'anonimizado', pagina: 'x' }))
      .toEqual({ termo: null, papel: 'auditor', grupoId: null, estado: 'anonimizado', pagina: 1 });
  });

  test('o texto do vazio nomeia os filtros', () => {
    expect(textoDoVazio({ termo: null, papel: 'auditor', grupoId: null, estado: 'desativado', pagina: 1 }, null))
      .toBe('Não há ninguém desativado com o papel Auditor. Tire o filtro de situação ou de papel.');
  });

  test('"Solicitante" e "Nenhum" nos vazios da linha', () => {
    expect(papeisEmTexto([])).toBe('Solicitante');
    expect(gruposEmTexto([], new Map())).toBe('Nenhum');
  });

  test('último acesso por situação e pelo convite', () => {
    const agora = new Date('2026-12-10T12:00:00Z');
    const f = 'America/Sao_Paulo';
    expect(ultimoAcessoEmTexto({ id: 'x', convite_id: null, estado: 'convidado' }, { ultimo_acesso: null, convite_enviado_em: '2026-12-01T12:00:00Z' }, undefined, agora, f)).toBe('Convite enviado em 01/12');
    expect(ultimoAcessoEmTexto({ id: null, convite_id: 3, estado: 'convidado' }, undefined, 'pendente', agora, f)).toBe('Convite ainda não enviado');
    expect(ultimoAcessoEmTexto({ id: null, convite_id: 3, estado: 'convidado' }, undefined, 'falhou', agora, f)).toBe('O envio do convite falhou. Reenvie pelo menu.');
    expect(ultimoAcessoEmTexto({ id: 'x', convite_id: null, estado: 'ativo' }, { ultimo_acesso: null, convite_enviado_em: '2026-12-01T12:00:00Z' }, undefined, agora, f)).toBe('Nunca entrou');
  });

  test('página além do total pede o redirecionamento; a leitura que falha sobe', async () => {
    const ctx = contexto({ rpcs: { listar_usuarios: ok({ total: 25, itens: [] }) } });
    const r = await m.telas.lerPaginaDaLista(ctx, { termo: null, papel: null, grupoId: null, estado: null, pagina: 9 });
    expect(r.ok && r.valor).toEqual({ tipo: 'redirecionar', pagina: 2 });
    const falha = contexto({ rpcs: { listar_usuarios: erroDb('XX000') } });
    await expect(m.telas.lerPaginaDaLista(falha, { termo: null, papel: null, grupoId: null, estado: null, pagina: 1 })).rejects.toThrow();
  });
  // R020B-08: a contagem por estado é só da linha de apoio; a lista não a lê nem cai com ela.
  test('a lista não lê a contagem por estado', async () => {
    const ctx = contexto({ rpcs: {
      listar_usuarios: ok({ total: 0, itens: [] }),
      contar_pessoas_por_estado: erroDb('XX000'),
      ultimos_acessos_de_usuarios: ok({ pessoas: [], convites: [] }),
    } });
    const r = await m.telas.lerPaginaDaLista(ctx, { termo: null, papel: null, grupoId: null, estado: null, pagina: 1 });
    expect(r.ok && r.valor.tipo).toBe('lista');
    expect(chamadasDe(cliente, 'rpc:contar_pessoas_por_estado')).toHaveLength(0);
  });
  test('a ficha distingue "sem grupo" da leitura dos grupos que falhou', async () => {
    const comum = {
      ler_acesso_de_usuario: ok({ cadastrado_em: 'x', ultimo_acesso: null, sessoes_abertas: 0, fator_desde: null, segundo_fator_bloqueado: false }),
      listar_estrutura: ok({ departamentos: [], localizacoes: [] }),
    };
    const semGrupo = await m.telas.lerFichaParaATela(contexto({ rpcs: { ...comum, listar_grupos: ok([]) } }), OUTRA);
    expect(semGrupo.ok && semGrupo.valor.grupos).toEqual([]);
    const falhou = await m.telas.lerFichaParaATela(contexto({ rpcs: { ...comum, listar_grupos: erroDb('XX000') } }), OUTRA);
    expect(falhou.ok && falhou.valor.grupos).toBeNull();
  });
});

describe('CT-D07 ações da ficha', () => {
  const base = { propria: false, temFator: true, bloqueado: false, temConvite: false } as const;
  test('por situação, com fator, bloqueado e a própria conta', () => {
    expect(acoesDaFicha({ ...base, estado: 'ativo' })).toEqual({ tipo: 'acoes', acoes: ['encerrar_sessoes', 'redefinir_fator', 'desativar'], desbloquear: false });
    expect(acoesDaFicha({ ...base, estado: 'ativo', temFator: false, bloqueado: true })).toEqual({ tipo: 'acoes', acoes: ['encerrar_sessoes', 'desativar'], desbloquear: true });
    expect(acoesDaFicha({ ...base, estado: 'convidado', temConvite: true })).toEqual({ tipo: 'acoes', acoes: ['reenviar_convite', 'cancelar_convite'], desbloquear: false });
    expect(acoesDaFicha({ ...base, estado: 'desativado' })).toEqual({ tipo: 'acoes', acoes: ['reativar'], desbloquear: false });
    expect(acoesDaFicha({ ...base, estado: 'anonimizado' })).toEqual({ tipo: 'acoes', acoes: [], desbloquear: false });
    expect(acoesDaFicha({ ...base, estado: 'ativo', propria: true })).toEqual({ tipo: 'propria' });
  });

  test('o diálogo de encerrar sessões com o número; o aviso da edição não salva', () => {
    expect(dialogoDaAcao('encerrar_sessoes', 'Juliana Prado', 2)).toMatchObject({
      titulo: 'Encerrar todas as sessões de Juliana Prado?', botao: 'Encerrar sessões',
    });
    expect(dialogoDaAcao('encerrar_sessoes', 'Juliana Prado', 2).textos.at(-1)).toBe('2 sessões abertas serão encerradas.');
    expect(sessoesQueSeraoEncerradas(1)).toBe('1 sessão aberta será encerrada.');
    expect(sessoesQueSeraoEncerradas(0)).toBeNull();
    expect(ALTERACOES_NAO_SALVAS).toBe('Há alterações não salvas nos dados ou nos papéis. Se continuar, elas são descartadas.');
    expect(acaoTemDialogo('desativar')).toBe(true);
    expect(acaoTemDialogo('reativar')).toBe(false);
  });

  test('confirmação do papel privilegiado e papéis que não combinam', () => {
    expect(confirmacaoDoPapel('Juliana', ['agente'], ['agente', 'administrador'])?.titulo).toBe('Dar o papel de administrador a Juliana?');
    expect(confirmacaoDoPapel('Juliana', ['administrador'], [])?.botao).toBe('Retirar o papel');
    expect(confirmacaoDoPapel('Juliana', ['agente'], ['agente', 'coordenador'])).toBeNull();
    expect(papelIncompativel('auditor', ['agente'])).toBe(true);
    expect(papelIncompativel('agente', ['auditor'])).toBe(true);
    expect(papelIncompativel('agente', ['coordenador'])).toBe(false);
    expect(ehUuid(OUTRA)).toBe(true);
    expect(ehUuid('abc')).toBe(false);
  });
});

describe('CT-D12 nenhum loading.tsx acima da administração e as armadilhas da CSP', () => {
  const raiz = join(__dirname, '..', '..');
  function arquivos(pasta: string): string[] {
    return readdirSync(pasta).flatMap((n) => {
      const c = join(pasta, n);
      return statSync(c).isDirectory() ? arquivos(c) : [c];
    });
  }

  test('nenhum loading.tsx em app/ nem em app/administracao e abaixo dela', () => {
    expect(readdirSync(join(raiz, 'app'))).not.toContain('loading.tsx');
    const proibidos = arquivos(join(raiz, 'app', 'administracao')).filter((a) => /loading\.(t|j)sx?$/.test(a));
    expect(proibidos.map((a) => relative(raiz, a))).toEqual([]);
    // Grupo de rotas que envolvesse a administração.
    const grupos = readdirSync(join(raiz, 'app')).filter((n) => /^\(.*\)$/.test(n));
    for (const g of grupos) expect(readdirSync(join(raiz, 'app', g))).not.toContain('administracao');
  });

  test('sem style, sm:, next/image, next/font nem console nos arquivos novos', () => {
    const novos = [...arquivos(join(raiz, 'app', 'administracao')), ...arquivos(join(raiz, 'components', 'administracao'))];
    expect(novos.length).toBeGreaterThan(5);
    for (const a of novos) {
      const texto = readFileSync(a, 'utf8');
      expect(texto, a).not.toMatch(/\bstyle=/);
      expect(texto, a).not.toMatch(/\bsm:/);
      expect(texto, a).not.toMatch(/from 'next\/(image|font)/);
      expect(texto, a).not.toMatch(/\bconsole\./);
    }
  });
});

describe('PEND-308 o modo de cadastro da TELA-204', () => {
  test('a leitura passa pelo esquema estrito e recusa chave a mais', async () => {
    const dados = (r: Resposta) => { contexto({ rpcs: { ler_modo_de_cadastro: r } }); return m.dados.criarAcessoDados(cliente); };
    const lido = await dados(ok({ convites_ativos: false })).administracao.lerModoDeCadastro();
    expect(lido.ok && lido.valor).toEqual({ convites_ativos: false });
    expect(chamadasDe(cliente, 'rpc:ler_modo_de_cadastro')).toHaveLength(1);
    await expect(dados(ok({ convites_ativos: true, outra: 1 })).administracao.lerModoDeCadastro()).rejects.toThrow();
    const recusado = await dados(erroDb('42501')).administracao.lerModoDeCadastro();
    expect(recusado.ok).toBe(false);
  });

  test('os textos seguem o modo, e sem a leitura ficam os do convite', async () => {
    const { modoDaLeitura, TEXTOS_DO_MODO } = await import('@/lib/dominio/administracao/modo-de-cadastro');
    expect(modoDaLeitura(false)).toBe('cadastro');
    expect(modoDaLeitura(true)).toBe('convite');
    expect(modoDaLeitura(null)).toBe('convite');
    expect(TEXTOS_DO_MODO.cadastro).toEqual({
      titulo: 'Cadastrar usuário', apoio: 'A pessoa recebe um e-mail para definir a própria senha.', botao: 'Cadastrar usuário', faixaDaValidade: false,
    });
    expect(TEXTOS_DO_MODO.convite.titulo).toBe('Convidar usuário');
    expect(TEXTOS_DO_MODO.convite.botao).toBe('Enviar convite');
    expect(TEXTOS_DO_MODO.convite.faixaDaValidade).toBe(true);
  });
});
