// A administração de pessoas no Supabase falso (spec 0021, seção 11, "O que
// o Supabase falso ganha"). Importado por tests/e2e/supabase-falso.mjs:
// as pessoas que entram (Renata, Bruno, Rafael e Patrícia), a lista de
// perfis da TELA-202 (mais de 25, com um convidado sem conta, um convite
// guardado de administrador, um desativado e um anonimizado), as RPCs com o
// formato dos esquemas de lib/dados/administracao.ts e as recusas do banco,
// inclusive a reautenticação (28R02 antes de 28R01) das RPCs da tabela do
// RF-D20, conferida pelo fator, pelo relógio e pela sessão do falso.
// Não é o banco: as regras reais estão no ensaio (qa/banco/administracao-telas.sql).

export const RENATA = 'e2e00000-0000-4000-8000-000000000010';
export const BRUNO = 'e2e00000-0000-4000-8000-000000000011';
export const RAFAEL = 'e2e00000-0000-4000-8000-000000000012';
export const PATRICIA = 'e2e00000-0000-4000-8000-000000000013';
export const JULIANA = 'e2e00000-0000-4000-8000-000000000020';
export const TIAGO = 'e2e00000-0000-4000-8000-000000000021';
/** Fator verificado sem MFA exigido: a TELA-002 em modo reconfirmar desenha o formulário em aal1 (R0021-03). */
export const SERGIO = 'e2e00000-0000-4000-8000-000000000014';
const DESATIVADO = 'e2e00000-0000-4000-8000-000000000022';
const ANONIMIZADO = 'e2e00000-0000-4000-8000-000000000023';
const CONVIDADO_COM_CONTA = 'e2e00000-0000-4000-8000-000000000024';

const HORA = 3600 * 1000;
const DIA = 24 * HORA;

/** As pessoas que entram nas telas da administração (o formato de PESSOAS do falso). */
export function pessoasDaAdministracao(agora = Date.now()) {
  return {
    [RENATA]: { email: 'renata\u0040e2e.invalid', perfil: { nome: 'Renata Farias', nome_exibicao: null }, mfa: true, fator: true, fatorDesde: new Date(agora - 30 * DIA).toISOString(), origem: 'manual', papeis: ['solicitante', 'administrador'] },
    [BRUNO]: { email: 'bruno\u0040e2e.invalid', perfil: { nome: 'Bruno Alves', nome_exibicao: null }, mfa: true, fator: true, fatorDesde: new Date(agora - HORA).toISOString(), origem: 'manual', papeis: ['solicitante', 'administrador'] },
    [RAFAEL]: { email: 'rafael\u0040e2e.invalid', perfil: { nome: 'Rafael Souza', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'agente'] },
    [PATRICIA]: { email: 'patricia\u0040e2e.invalid', perfil: { nome: 'Patrícia Lima', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'auditor'] },
    [SERGIO]: { email: 'sergio\u0040e2e.invalid', perfil: { nome: 'Sérgio Prado', nome_exibicao: null }, mfa: false, fator: true, fatorDesde: new Date(agora - 30 * DIA).toISOString(), origem: 'manual', papeis: ['solicitante'] },
  };
}

const GRUPOS = [
  { id: 1, nome: 'Rede', ativo: true },
  { id: 2, nome: 'Servidores', ativo: true },
  { id: 3, nome: 'Service Desk', ativo: true },
  { id: 4, nome: 'Legado', ativo: false },
];
const ESTRUTURA = {
  departamentos: [
    { id: 1, nome: 'Tecnologia', ativo: true, atualizado_em: '2026-12-01T00:00:00Z', gestor: null, pessoas: 10 },
    { id: 2, nome: 'Financeiro', ativo: true, atualizado_em: '2026-12-01T00:00:00Z', gestor: null, pessoas: 5 },
  ],
  localizacoes: [{ id: 1, nome: 'Matriz', ativo: true, atualizado_em: '2026-12-01T00:00:00Z', pessoas: 15 }],
};

const email = (nome) => JSON.parse(`"${nome}\\u0040e2e.invalid"`);

function perfil(id, nome, p = {}) {
  return {
    id, nome, email: email(nome.split(' ')[0].toLowerCase()), telefone: null, cargo: null, departamento_id: 1, localizacao_id: 1,
    gestor: null, fuso: null, vip: false, estado: 'ativo', origem: 'manual', papeis: [], grupos: [], versao: 1, convite: null,
    ultimo_acesso: '2026-12-10T12:00:00Z', sessoes: 0, fator_desde: null, bloqueado: false, ...p,
  };
}

/** O estado inicial da administração (reiniciado com o do falso). */
export function estadoDaAdministracao(agora = Date.now()) {
  const perfis = [
    perfil(RENATA, 'Renata Farias', { papeis: ['administrador'], fator_desde: new Date(agora - 30 * DIA).toISOString(), sessoes: 1 }),
    perfil(BRUNO, 'Bruno Alves', { papeis: ['administrador'], fator_desde: new Date(agora - HORA).toISOString(), sessoes: 1 }),
    perfil(RAFAEL, 'Rafael Souza', { papeis: ['agente'], grupos: [{ id: 3, coordenador: false }] }),
    perfil(PATRICIA, 'Patrícia Lima', { papeis: ['auditor'] }),
    perfil(JULIANA, 'Juliana Prado', { papeis: ['agente'], cargo: 'Analista de suporte', grupos: [{ id: 1, coordenador: false }], sessoes: 2, fator_desde: new Date(agora - 40 * DIA).toISOString() }),
    perfil(TIAGO, 'Tiago Ramos', { papeis: ['agente'], fator_desde: new Date(agora - 50 * DIA).toISOString(), bloqueado: true, sessoes: 1 }),
    perfil(DESATIVADO, 'Diego Castro', { estado: 'desativado', papeis: ['agente'], ultimo_acesso: '2026-11-01T12:00:00Z' }),
    perfil(ANONIMIZADO, 'Pessoa anonimizada', { estado: 'anonimizado', email: null, ultimo_acesso: null }),
    perfil(CONVIDADO_COM_CONTA, 'Gabriela Nunes', {
      estado: 'convidado', origem: 'convite', ultimo_acesso: null,
      convite: { id: 41, estado: 'enviado', modo: 'convite', criado_em: '2026-12-09T12:00:00Z', enviado_em: '2026-12-09T12:05:00Z' },
    }),
  ];
  for (let i = 1; i <= 24; i += 1) {
    const n = String(i).padStart(2, '0');
    perfis.push(perfil(`e2e00000-0000-4000-8000-0000000001${n}`, `Pessoa ${n}`, { email: email(`pessoa${n}`), ultimo_acesso: i % 3 === 0 ? null : '2026-12-05T12:00:00Z' }));
  }
  return {
    perfis,
    // Convites sem conta (linha de convites_usuario): um pendente e o guardado de administrador.
    convites: [
      { convite_id: 51, nome: 'Helena Prado', email: email('helena'), papeis: ['agente'], estado: 'pendente' },
      { convite_id: 52, nome: 'Igor Teles', email: email('igor'), papeis: ['administrador'], estado: 'pendente' },
    ],
    proximoConvite: 60,
    falharLista: false,
    // instalacao.convites_ativos (PEND-308): o modo de cadastro que a TELA-204 lê e que convidar_usuario grava.
    convitesAtivos: true,
    // A segunda etapa por papel (spec 0033, emenda 2; TELA-234).
    autenticacao: { papeis: ['administrador', 'auditor'], versao: 1 },
    eventosDeAcesso: [],
    // Relógio do conjunto de fatores por pessoa (privado.fatores_conhecidos).
    relogio: { [RENATA]: new Date(agora - 30 * DIA).toISOString(), [BRUNO]: new Date(agora - HORA).toISOString() },
  };
}

const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const PRIVILEGIADOS = ['administrador', 'auditor'];
const privilegiado = (papeis) => papeis.some((p) => PRIVILEGIADOS.includes(p));
const atualizadoEm = (p) => new Date(Date.UTC(2026, 11, 10, 12, 0, p.versao)).toISOString();

/**
 * As RPCs da administração.
 *
 * @param {() => any} doEstado - O estado da administração atual (muda no reiniciar).
 * @param {{ fatoresDe(sub: string): { status: string }[], sessao(id: string): { totpEm: number | null } | undefined }} auth
 */
export function rpcsDaAdministracao(doEstado, auth) {
  const pessoa = (id) => doEstado().perfis.find((p) => p.id === id);
  const exigir = (id) => {
    const p = pessoa(id);
    if (!p) throw ERRO(404, 'P0002', 'pessoa');
    return p;
  };
  /** Como privado.exigir_reautenticacao(): o fator estabelecido (28R02) antes do código recente (28R01). */
  function reautenticar(sub, claims) {
    const agora = Math.floor(Date.now() / 1000);
    const fatores = auth.fatoresDe(sub);
    const relogio = doEstado().relogio[sub];
    const estabelecido = fatores.length === 1 && fatores[0].status === 'verified' && relogio && Date.parse(relogio) <= Date.now() - DIA;
    if (!estabelecido) throw ERRO(403, '28R02', 'fator não estabelecido');
    const doToken = (claims?.amr ?? []).find((m) => m.method === 'totp' && typeof m.timestamp === 'number');
    const daSessao = auth.sessao(claims?.session_id)?.totpEm ?? null;
    const recente = (t) => t !== null && t !== undefined && t >= agora - 600 && t <= agora + 60;
    if (!recente(doToken?.timestamp) || !recente(daSessao)) throw ERRO(403, '28R01', 'reautenticação exigida');
  }
  const exigirAal2 = (claims) => {
    if (claims?.aal !== 'aal2') throw ERRO(403, '42501', 'aal2');
  };
  const tocar = (p) => {
    p.versao += 1;
  };
  const ficha = (p) => ({
    id: p.id, nome: p.nome, email: p.email, telefone: p.telefone, cargo: p.cargo, departamento_id: p.departamento_id,
    departamento: ESTRUTURA.departamentos.find((d) => d.id === p.departamento_id)?.nome ?? null,
    localizacao_id: p.localizacao_id, localidade: ESTRUTURA.localizacoes.find((l) => l.id === p.localizacao_id)?.nome ?? null,
    gestor: p.gestor, fuso: p.fuso, vip: p.vip, ativo: p.estado === 'ativo', estado: p.estado, origem: p.origem,
    desativado_em: p.estado === 'desativado' ? '2026-11-02T12:00:00Z' : null, sessoes_encerradas_em: null, atualizado_em: atualizadoEm(p),
    papeis: p.papeis, grupos: p.grupos.map((g) => ({ id: g.id, nome: GRUPOS.find((x) => x.id === g.id).nome, coordenador: g.coordenador })),
    convite: p.convite, ultimo_administrador: false, registros_abertos: 0, aprovacoes_pendentes: 0,
  });

  const rpcs = {
    registrar_evento_de_acesso: (corpo, sub) => {
      doEstado().eventosDeAcesso.push({ sub, ...corpo });
      return null;
    },
    meu_relogio_de_fatores: (_c, sub) => ({ mudou_em: doEstado().relogio[sub] ?? (auth.fatoresDe(sub).length > 0 ? '2026-11-01T00:00:00Z' : null) }),
    // Como public.ler_modo_de_cadastro (20261222100500): o valor da instalação.
    ler_modo_de_cadastro: () => ({ convites_ativos: doEstado().convitesAtivos }),
    ler_autenticacao_da_administracao: () => {
      const { papeis, versao } = doEstado().autenticacao;
      return { mfa_obrigatorio_papeis: papeis, login_senha_ativo: true, atualizado_em: new Date(Date.UTC(2026, 11, 10, 9, 0, versao)).toISOString() };
    },
    definir_mfa_obrigatorio: ({ p_papeis, p_atualizado_em }, sub, claims) => {
      exigirAal2(claims);
      reautenticar(sub, claims);
      const atual = rpcs.ler_autenticacao_da_administracao();
      if (p_atualizado_em !== atual.atualizado_em) throw ERRO(409, '40001', 'trava');
      const estado = doEstado().autenticacao;
      estado.papeis = [...p_papeis].sort();
      estado.versao += 1;
      const { mfa_obrigatorio_papeis, atualizado_em } = rpcs.ler_autenticacao_da_administracao();
      return { mfa_obrigatorio_papeis, atualizado_em };
    },
    contar_pessoas_por_estado: () => {
      const c = { ativo: 0, convidado: doEstado().convites.length, desativado: 0, anonimizado: 0 };
      for (const p of doEstado().perfis) c[p.estado] += 1;
      return c;
    },
    listar_usuarios: ({ p_termo, p_papel, p_grupo, p_estado, p_limite, p_deslocamento }) => {
      if (doEstado().falharLista) throw ERRO(500, 'XX000', 'falha simulada');
      const termo = (p_termo ?? '').toLowerCase();
      const casa = (nome, mail) => !termo || nome.toLowerCase().includes(termo) || (mail ?? '').toLowerCase().includes(termo);
      const linhas = [
        ...doEstado().perfis
          .filter((p) => casa(p.nome, p.email) && (!p_papel || p.papeis.includes(p_papel)) && (!p_grupo || p.grupos.some((g) => g.id === p_grupo)) && (!p_estado || p.estado === p_estado))
          .map((p) => ({ id: p.id, convite_id: null, nome: p.nome, email: p.email, estado: p.estado, origem: p.origem, departamento: ESTRUTURA.departamentos.find((d) => d.id === p.departamento_id)?.nome ?? null, papeis: p.papeis, grupos: p.grupos.map((g) => g.id) })),
        ...doEstado().convites
          .filter((c) => casa(c.nome, c.email) && (!p_papel || c.papeis.includes(p_papel)) && !p_grupo && (!p_estado || p_estado === 'convidado'))
          .map((c) => ({ id: null, convite_id: c.convite_id, nome: c.nome, email: c.email, estado: 'convidado', origem: 'convite', departamento: null, papeis: c.papeis, grupos: [] })),
      ].sort((a, b) => a.nome.localeCompare(b.nome));
      return { total: linhas.length, itens: linhas.slice(p_deslocamento ?? 0, (p_deslocamento ?? 0) + (p_limite ?? 20)) };
    },
    ultimos_acessos_de_usuarios: ({ p_usuarios, p_convites }) => ({
      pessoas: (p_usuarios ?? []).map((id) => pessoa(id)).filter(Boolean).map((p) => ({ id: p.id, ultimo_acesso: p.ultimo_acesso, convite_enviado_em: p.convite?.enviado_em ?? null })),
      convites: (p_convites ?? []).map((id) => doEstado().convites.find((c) => c.convite_id === id)).filter(Boolean).map((c) => ({ convite_id: c.convite_id, estado: c.estado === 'falhou' ? 'falhou' : 'pendente' })),
    }),
    listar_grupos: () => GRUPOS.map((g) => ({ ...g, finalidade: 'atendimento', pai_id: null, visivel_para_grupo_pai: false, restrito: false, membros: 1, coordenadores: 0 })),
    listar_estrutura: () => ESTRUTURA,
    ler_usuario: ({ p_usuario }) => ficha(exigir(p_usuario)),
    ler_acesso_de_usuario: ({ p_usuario }) => {
      const p = exigir(p_usuario);
      return { cadastrado_em: '2026-03-02T12:00:00Z', ultimo_acesso: p.ultimo_acesso, sessoes_abertas: p.sessoes, fator_desde: p.fator_desde, segundo_fator_bloqueado: p.bloqueado };
    },
    salvar_usuario: (c) => {
      const p = exigir(c.p_usuario);
      if (c.p_atualizado_em !== atualizadoEm(p)) throw ERRO(409, '40001', 'trava');
      Object.assign(p, {
        nome: c.p_nome, telefone: c.p_telefone, cargo: c.p_cargo, departamento_id: c.p_departamento_id, localizacao_id: c.p_localizacao_id,
        gestor: c.p_gestor_id ? { id: c.p_gestor_id, nome: pessoa(c.p_gestor_id)?.nome ?? 'Gestor' } : null, fuso: c.p_fuso, vip: c.p_vip,
      });
      tocar(p);
      return { id: 1, atualizado_em: atualizadoEm(p) };
    },
    // PEND-283: a troca conferida compara os papéis atuais com os esperados
    // (40001 se mudaram) e delega à troca de sempre, como o banco.
    definir_papeis_usuario_conferidos: (c, sub, claims) => {
      const p = exigir(c.p_usuario);
      const conjunto = (x) => [...new Set((x ?? []).filter((y) => y !== 'solicitante'))].sort().join(',');
      if (conjunto(p.papeis) !== conjunto(c.p_papeis_esperados)) throw ERRO(409, '40001', 'papeis');
      return rpcs.definir_papeis_usuario(c, sub, claims);
    },
    definir_papeis_usuario: ({ p_usuario, p_papeis }, sub, claims) => {
      const p = exigir(p_usuario);
      const mudam = PRIVILEGIADOS.some((x) => p.papeis.includes(x) !== p_papeis.includes(x));
      if (mudam) reautenticar(sub, claims);
      const admins = doEstado().perfis.filter((x) => x.estado === 'ativo' && x.papeis.includes('administrador'));
      if (p.papeis.includes('administrador') && !p_papeis.includes('administrador') && admins.length <= 1) throw ERRO(400, '23514', 'último');
      const corta = p.papeis.includes('administrador') !== p_papeis.includes('administrador');
      p.papeis = [...p_papeis];
      if (corta) {
        p.sessoes = 0;
        tocar(p);
      }
      return { id: p.id, papeis: p.papeis, sessoes_encerradas: corta };
    },
    trocar_email_usuario: ({ p_usuario, p_novo_email }, sub, claims) => {
      const p = exigir(p_usuario);
      if (privilegiado(p.papeis)) reautenticar(sub, claims);
      if (doEstado().perfis.some((x) => x.email === p_novo_email)) throw ERRO(409, '23505', 'email');
      return { id: 70, estado: 'pendente' };
    },
    convidar_usuario: (c, sub, claims) => {
      if (privilegiado(c.p_papeis ?? [])) reautenticar(sub, claims);
      const repetido = doEstado().perfis.some((x) => x.email === c.p_email) || doEstado().convites.some((x) => x.email === c.p_email);
      if (repetido) throw ERRO(409, '23505', 'email');
      const id = doEstado().proximoConvite++;
      doEstado().convites.push({ convite_id: id, nome: c.p_nome, email: c.p_email, papeis: c.p_papeis ?? [], estado: 'pendente' });
      return { id, modo: doEstado().convitesAtivos ? 'convite' : 'cadastro', estado: 'pendente' };
    },
    encerrar_sessoes_usuario: ({ p_usuario }) => {
      const p = exigir(p_usuario);
      p.sessoes = 0;
      tocar(p);
      return { id: p.id, encerradas_em: new Date().toISOString() };
    },
    desativar_usuario: ({ p_usuario }, sub, claims) => {
      const p = exigir(p_usuario);
      if (privilegiado(p.papeis)) reautenticar(sub, claims);
      p.estado = 'desativado';
      p.sessoes = 0;
      tocar(p);
      return { id: p.id, ativo: false, registros_abertos: 0, aprovacoes_pendentes: 0, aprovacoes_repassadas: 0, aprovacoes_sem_substituto: 0 };
    },
    reativar_usuario: ({ p_usuario }, sub, claims) => {
      const p = exigir(p_usuario);
      if (privilegiado(p.papeis)) reautenticar(sub, claims);
      p.estado = 'ativo';
      tocar(p);
      return { id: p.id, ativo: true };
    },
    reenviar_convite: ({ p_convite }, sub, claims) => {
      const solto = doEstado().convites.find((c) => c.convite_id === p_convite);
      const comConta = doEstado().perfis.find((p) => p.convite?.id === p_convite);
      if (!solto && !comConta) throw ERRO(404, 'P0002', 'convite');
      if (privilegiado(solto?.papeis ?? comConta?.papeis ?? [])) reautenticar(sub, claims);
      return { id: p_convite, estado: 'pendente' };
    },
    cancelar_convite: ({ p_convite }) => {
      const e = doEstado();
      const antes = e.convites.length;
      e.convites = e.convites.filter((c) => c.convite_id !== p_convite);
      const comConta = e.perfis.find((p) => p.convite?.id === p_convite);
      if (comConta) {
        comConta.estado = 'desativado';
        comConta.convite = null;
        tocar(comConta);
      } else if (antes === e.convites.length) throw ERRO(404, 'P0002', 'convite');
      return { id: p_convite, estado: 'cancelado' };
    },
    redefinir_mfa_usuario: ({ p_usuario }, sub, claims) => {
      exigirAal2(claims);
      reautenticar(sub, claims);
      const p = exigir(p_usuario);
      p.fator_desde = null;
      p.bloqueado = false;
      p.sessoes = 0;
      tocar(p);
      return { id: p.id, encerradas_em: new Date().toISOString() };
    },
    desbloquear_segundo_fator_usuario: ({ p_usuario }, sub, claims) => {
      exigirAal2(claims);
      reautenticar(sub, claims);
      const p = exigir(p_usuario);
      p.bloqueado = false;
      return { id: p.id, tentativas_removidas: 50 };
    },
    incluir_membro_grupo: ({ p_grupo, p_usuario, p_coordenador }) => {
      const p = exigir(p_usuario);
      if (!GRUPOS.find((g) => g.id === p_grupo && g.ativo)) throw ERRO(400, '22023', 'grupo inativo');
      p.grupos = [...p.grupos.filter((g) => g.id !== p_grupo), { id: p_grupo, coordenador: Boolean(p_coordenador) }];
      return { grupo_id: p_grupo, usuario_id: p.id, coordenador: Boolean(p_coordenador) };
    },
    retirar_membro_grupo: ({ p_grupo, p_usuario }) => {
      const p = exigir(p_usuario);
      if (!p.grupos.some((g) => g.id === p_grupo)) throw ERRO(404, 'P0002', 'membro');
      p.grupos = p.grupos.filter((g) => g.id !== p_grupo);
      return { grupo_id: p_grupo, usuario_id: p.id };
    },
  };
  return rpcs;
}

/** Muda os papéis de uma pessoa "por outra sessão" (o conflito dos papéis, R0021-29). */
export function mudarPapeisPorOutraSessao(estado, id, papeis) {
  const p = estado.perfis.find((x) => x.id === id);
  p.papeis = [...papeis];
}

/** Grava os dados de uma pessoa "por outra sessão" (sobe a trava; o conflito da trava). */
export function gravarDadosPorOutraSessao(estado, id, cargo) {
  const p = estado.perfis.find((x) => x.id === id);
  p.cargo = cargo;
  p.versao += 1;
}
