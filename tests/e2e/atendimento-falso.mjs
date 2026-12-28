// O console do atendimento no Supabase falso (spec 0023, seção 11, "O que o
// Supabase falso ganha", e G0023-15). Importado por tests/e2e/supabase-falso.mjs,
// como o da administração: as pessoas do console (Rafaela Costa e Joana Prado
// no "Service Desk N1", Otávio Lima em outro grupo), os registros (o
// INC0004512 com notas, eventos, a ITASK0000733 aberta e uma pessoa em
// cópia; o INC0004514 com o SLA violado; o INC0004527 sem responsável e sem
// categoria; o RITM0001311; a SCTASK0002047; o INC0004600 de outro grupo e
// mais de 130 incidentes gerados para a paginação), as quatro leituras, as
// gravações que as telas chamam e as tabelas de referência pela Data API.
// Toda linha sai da forma real de tests/fixtures/atendimento-formatos.json
// (os esquemas de lib/dados/atendimento.ts são estritos: chave a mais ou
// faltando derruba a página). Não é o banco: as regras reais estão no ensaio
// (qa/banco/atendimento.sql).
import { readFileSync } from 'node:fs';

const FORMATOS = JSON.parse(readFileSync(new URL('../fixtures/atendimento-formatos.json', import.meta.url), 'utf8'));

export const RAFAELA = 'e2e00000-0000-4000-8000-000000000030';
export const JOANA = 'e2e00000-0000-4000-8000-000000000031';
export const OTAVIO = 'e2e00000-0000-4000-8000-000000000032';
/** A Carla do portal (USUARIO de supabase-falso.mjs), a solicitante. */
const CARLA = 'e2e00000-0000-4000-8000-000000000001';

const N1 = 31;
const INFRA = 32;
const LEGADO = 33;
const CALENDARIO = 10;

const MINUTO = 60 * 1000;
const NOMES = { [RAFAELA]: 'Rafaela Costa', [JOANA]: 'Joana Prado', [OTAVIO]: 'Otávio Lima', [CARLA]: 'Carla Mendes' };

/** As pessoas que entram no console (o formato de PESSOAS do falso). */
export function pessoasDoAtendimento() {
  return {
    [RAFAELA]: { email: 'rafaela\u0040e2e.invalid', perfil: { nome: 'Rafaela Costa', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'agente'] },
    [JOANA]: { email: 'joana\u0040e2e.invalid', perfil: { nome: 'Joana Prado', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'agente', 'coordenador'] },
    [OTAVIO]: { email: 'otavio\u0040e2e.invalid', perfil: { nome: 'Otávio Lima', nome_exibicao: null }, mfa: false, fator: false, origem: 'manual', papeis: ['solicitante', 'agente'] },
  };
}

const GRUPOS = [
  { id: N1, nome: 'Service Desk N1', ativo: true, pai_id: null, visivel_para_grupo_pai: true },
  { id: INFRA, nome: 'Infraestrutura', ativo: true, pai_id: null, visivel_para_grupo_pai: true },
  { id: LEGADO, nome: 'Legado', ativo: false, pai_id: null, visivel_para_grupo_pai: true },
];
const MEMBROS = { [N1]: [RAFAELA, JOANA], [INFRA]: [OTAVIO] };

const TERMINAIS = ['fechado', 'cancelado', 'concluido', 'concluida', 'cancelada', 'nao_concluido', 'nao_concluida', 'rejeitado'];
const ENCERRADOS = [...TERMINAIS, 'resolvido'];
const TIPOS_DA_FILA = { incidente: ['incidente'], item: ['item_requisicao'], problema: ['problema'], mudanca: ['mudanca'] };

const iso = (ms) => new Date(ms).toISOString();

/** Um registro do falso; `prazo` em minutos a partir de agora (null: sem relógio). */
function registro(agora, r) {
  return {
    descricao: null, motivo_espera: null, versao: 1, impacto: 'medio', urgencia: 'media', prioridade: 'P3',
    grupo_id: N1, responsavel_id: null, solicitante_id: CARLA, categoria_id: null, servico_id: null, sistemas_afetados: null,
    canal_abertura: 'portal', pai_id: null, em_copia: [], codigo_resolucao: null, resolvido_em: null,
    criado_em: iso(agora - 120 * MINUTO), atualizado_em: iso(agora - 60 * MINUTO),
    prazo: 240, alerta: 0, pausado: false, notas: [], eventos: [],
    ...r,
  };
}

function gerarRegistros(agora) {
  const lista = [
    registro(agora, {
      id: 4512, numero: 'INC0004512', tipo: 'incidente', titulo: 'Impressora do 3º andar não imprime', descricao: 'A impressora mostra papel atolado, mas não há papel preso.',
      estado: 'em_atendimento', versao: 6, prioridade: 'P2', impacto: 'alto', urgencia: 'media', responsavel_id: RAFAELA, categoria_id: 1, servico_id: 1,
      prazo: 180, alerta: 50, em_copia: [OTAVIO], criado_em: iso(agora - 300 * MINUTO), atualizado_em: iso(agora - 30 * MINUTO),
    }),
    registro(agora, { id: 4514, numero: 'INC0004514', tipo: 'incidente', titulo: 'Sem acesso à VPN', estado: 'em_atendimento', versao: 2, prioridade: 'P1', responsavel_id: RAFAELA, categoria_id: 2, prazo: -20, alerta: 100 }),
    registro(agora, { id: 4527, numero: 'INC0004527', tipo: 'incidente', titulo: 'Monitor piscando', descricao: 'Monitor da recepção pisca a cada minuto.', estado: 'novo', prazo: 40, alerta: 75 }),
    registro(agora, { id: 1311, numero: 'RITM0001311', tipo: 'item_requisicao', titulo: 'Notebook para a nova analista', estado: 'em_atendimento', responsavel_id: RAFAELA, prioridade: null, prazo: 2000, alerta: 0 }),
    registro(agora, { id: 2047, numero: 'SCTASK0002047', tipo: 'tarefa_catalogo', titulo: 'Configurar o notebook', estado: 'aberta', responsavel_id: RAFAELA, prioridade: null, prazo: null, pai_id: 1311 }),
    registro(agora, { id: 733, numero: 'ITASK0000733', tipo: 'tarefa_incidente', titulo: 'Trocar o fusor da impressora', estado: 'aberta', grupo_id: INFRA, prioridade: null, prazo: null, pai_id: 4512 }),
    registro(agora, { id: 4600, numero: 'INC0004600', tipo: 'incidente', titulo: 'Servidor de arquivos lento', estado: 'novo', grupo_id: INFRA }),
  ];
  for (let i = 0; i < 132; i += 1) {
    lista.push(registro(agora, {
      id: 5000 + i, numero: `INC000${5000 + i}`, tipo: 'incidente', titulo: `Chamado gerado ${i + 1}`,
      estado: i % 3 === 0 ? 'em_atendimento' : 'novo', prioridade: i % 2 === 0 ? 'P3' : 'P4', responsavel_id: i % 3 === 0 ? JOANA : null,
      prazo: i % 10 === 0 ? null : 300 + i * 7, criado_em: iso(agora - (500 + i) * MINUTO), atualizado_em: iso(agora - (200 + i) * MINUTO),
    }));
  }
  // INC0004512: os cinco sinais da linha do tempo (nota pública, privada, excluída, evento de estado e de atribuição)
  // e mais de uma página (30 itens) para o "Carregar anteriores".
  const inc = lista[0];
  let id = 1;
  const nota = (minutos, tipo, ator, corpo, extra = {}) => inc.notas.push({ id: id++, tipo, criado_em: iso(agora - minutos * MINUTO), ator_id: ator, corpo, editada_em: null, excluida_em: null, oculta_em: null, ...extra });
  const evento = (minutos, tipo_evento, resumo, ator = RAFAELA) => inc.eventos.push({ id: id++, criado_em: iso(agora - minutos * MINUTO), ator_id: ator, tipo_evento, resumo });
  evento(290, 'estado', 'Registrado pelo portal');
  evento(280, 'atribuicao', 'Atribuído a Service Desk N1', null);
  for (let i = 0; i < 30; i += 1) evento(270 - i, 'campo', `Campo atualizado ${i + 1}`);
  evento(200, 'estado', 'Novo para Em atendimento');
  nota(120, 'nota_publica', RAFAELA, 'Olá, Carla. Estamos olhando a impressora.');
  nota(90, 'nota_privada', RAFAELA, 'Fusor com defeito; abri a ITASK para a Infraestrutura.');
  nota(60, 'nota_publica', RAFAELA, null, { excluida_em: iso(agora - 50 * MINUTO) });
  evento(30, 'atribuicao', 'Responsável: Rafaela Costa');
  inc.versao = 6;
  return lista;
}

/** O estado do console no falso (reiniciado com o resto). */
export function estadoDoAtendimento(agora = Date.now()) {
  return {
    agora,
    registros: gerarRegistros(agora),
    proximaTarefa: 800,
    proximaNota: 1000,
    falharLeituras: new Set(),
    falharGravacoes: new Map(),
    chamadas: [],
    // Spec 0028, entrega B: os outros itens do pedido do RITM0001311 ficam fora de `registros`
    // para não mudar as filas e as contagens. O RITM0001312 é de outro grupo: a Rafaela não o vê.
    pedidosEmNome: [],
    irmaos: [
      { numero: 'RITM0001312', titulo: 'Celular corporativo', estado: 'aberto', versao: 1, grupo_id: INFRA },
      { numero: 'RITM0001313', titulo: 'Monitor adicional', estado: 'aberto', versao: 1, grupo_id: N1 },
    ],
    respostaPublica: [],
    // Spec 0024, leva C1: aprovações e erro conhecido do INC0004512 (o artigo existe no falso da base).
    // Spec 0024, C2b: os filhos abertos do pai (os restritos ficam de fora das ações).
    filhosAbertos: { 4512: { abertos: 3, restritos: 1 } },
    aprovacoesDoRegistro: {
      4512: [
        { numero: 'APR0000901', nivel: 1, conjunto: 1, estado: 'aprovada', aprovador: 'Juliana Prado', delegado_de: null, decidido_em: iso(agora - 30 * MINUTO), canal: 'app' },
        { numero: 'APR0000902', nivel: 2, conjunto: 1, estado: 'pendente', aprovador: 'Bruno Alves', delegado_de: 'Renata Lima', decidido_em: null, canal: null },
      ],
    },
    errosConhecidos: {
      4512: [{ id: 2, numero: 'KB0000002', titulo: 'Falha no login após a atualização', contorno: 'Limpar o cache.', legivel_pelo_solicitante: true }],
    },
  };
}

const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
const FALHA_SIMULADA = ERRO(500, 'XX000', 'falha simulada');

const membro = (sub, grupo) => (MEMBROS[grupo] ?? []).includes(sub);
const terminal = (r) => TERMINAIS.includes(r.estado);
const nomeDoGrupo = (id) => GRUPOS.find((g) => g.id === id)?.nome ?? null;
const prazoEm = (e, r) => (r.prazo === null ? null : iso(e.agora + r.prazo * MINUTO));
const podeAtender = (sub, r) => (r.grupo_id !== null && membro(sub, r.grupo_id)) || r.responsavel_id === sub;
/** A RLS do falso: quem atende vê o do grupo e o que é dele; o solicitante vê o próprio sem o interno. */
const visivel = (sub, r) => podeAtender(sub, r) || r.solicitante_id === sub;

function relogioDaFila(e, r) {
  if (r.prazo === null) return null;
  return {
    ...FORMATOS.fila.linhas[0].relogio,
    estado: r.pausado ? 'pausado' : 'em_curso', prazo_em: prazoEm(e, r), pausado_desde: r.pausado ? iso(e.agora - 5 * MINUTO) : null,
    iniciado_em: r.criado_em, concluido_em: null, consumido_minutos: 0, meta_minutos: 240, ultimo_alerta_percentual: r.alerta, calendario_id: CALENDARIO,
  };
}

function linhaDaFila(e, sub, r) {
  return {
    ...FORMATOS.fila.linhas[0],
    id: r.id, numero: r.numero, tipo: r.tipo, titulo: r.titulo, estado: r.estado, prioridade: r.prioridade, pode_ler_interno: podeAtender(sub, r),
    grupo_id: r.grupo_id, grupo_nome: nomeDoGrupo(r.grupo_id), responsavel_id: r.responsavel_id, responsavel_nome: NOMES[r.responsavel_id] ?? null,
    incidente_grave: r.incidente_grave ?? false, filhas_abertas: e.registros.filter((f) => f.pai_id === r.id && !terminal(f)).length,
    criado_em: r.criado_em, atualizado_em: r.atualizado_em, relogio: relogioDaFila(e, r),
  };
}

function sla(e, r) {
  if (r.prazo === null) return 'sem_prazo';
  if (r.pausado) return 'pausado';
  if (r.prazo < 0) return 'violado';
  return r.alerta >= 75 ? 'em_risco' : 'em_dia';
}

function daFila(e, sub, fila, grupoId, filtros) {
  const tarefa = (r) => r.tipo.startsWith('tarefa_');
  return e.registros.filter((r) => {
    if (!visivel(sub, r)) return false;
    if (fila === 'do_meu_grupo' && !(r.grupo_id !== null && membro(sub, r.grupo_id))) return false;
    if (fila === 'sem_responsavel' && !(r.grupo_id !== null && membro(sub, r.grupo_id) && r.responsavel_id === null)) return false;
    if (fila === 'atribuidos_a_mim' && !(r.responsavel_id === sub && !tarefa(r))) return false;
    if (fila === 'minhas_tarefas' && !(r.responsavel_id === sub && tarefa(r))) return false;
    if (fila === 'grupo' && r.grupo_id !== grupoId) return false;
    const encerrado = ENCERRADOS.includes(r.estado);
    if (filtros.estado === 'abertos' && encerrado) return false;
    if (filtros.estado === 'encerrados' && !encerrado) return false;
    if (filtros.tipos && !filtros.tipos.some((t) => (t === 'tarefa' ? tarefa(r) : TIPOS_DA_FILA[t]?.includes(r.tipo)))) return false;
    if (filtros.prioridades && !filtros.prioridades.includes(r.prioridade)) return false;
    if (filtros.sla && !filtros.sla.includes(sla(e, r))) return false;
    return true;
  });
}

const PESO = { P1: 1, P2: 2, P3: 3, P4: 4 };
function ordenar(lista, ordem, sentido) {
  const chave = {
    // Sem relógio vai para o fim, por prioridade (divergência 19).
    prazo: (r) => [r.prazo === null ? 1 : 0, r.prazo ?? 0, PESO[r.prioridade] ?? 9, r.id],
    prioridade: (r) => [PESO[r.prioridade] ?? 9, r.prazo ?? 1e9, r.id],
    numero: (r) => [r.numero, r.id],
    atualizado: (r) => [r.atualizado_em, r.id],
    estado: (r) => [r.estado, r.criado_em, r.id],
  }[ordem];
  const comparar = (a, b) => {
    const ka = chave(a);
    const kb = chave(b);
    for (let i = 0; i < ka.length; i += 1) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? -1 : 1;
    return 0;
  };
  const copia = [...lista].sort(comparar);
  return sentido === 'desc' ? copia.reverse() : copia;
}

function relogioDoRegistro(e, r) {
  if (r.prazo === null) return [];
  const base = FORMATOS.registro_completo.relogios[0];
  return [{
    ...base, id: r.id * 10, estado: r.pausado ? 'pausado' : 'em_curso', iniciado_em: r.criado_em, prazo_em: prazoEm(e, r),
    pausado_desde: r.pausado ? iso(e.agora - 5 * MINUTO) : null, minutos_pausados: 0, concluido_em: null,
    violado_em: r.prazo < 0 ? prazoEm(e, r) : null, consumido_minutos: 0, meta_minutos: 240, ultimo_alerta_percentual: r.alerta,
    definicao_nome: `Incidentes ${r.prioridade ?? ''}`.trim(), metrica: 'resolucao', nivel: 'pedido',
    definicao_prioridade: r.prioridade, definicao_tipo: r.tipo, definicao_item: false, calendario_id: CALENDARIO,
  }];
}

export function registroCompleto(e, sub, r) {
  const ultimo = [...r.eventos, ...r.notas].sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1))[0];
  return {
    ...FORMATOS.registro_completo,
    pode_ler_interno: true, id: r.id, numero: r.numero, tipo: r.tipo, titulo: r.titulo, descricao: r.descricao, estado: r.estado,
    motivo_espera: r.motivo_espera, versao: r.versao, terminal: terminal(r), impacto: r.impacto, urgencia: r.urgencia, prioridade: r.prioridade,
    prioridade_ajustada: r.prioridade_ajustada ?? false, motivo_ajuste_prioridade: r.motivo_ajuste ?? null, solicitante_id: r.solicitante_id, solicitante_nome: NOMES[r.solicitante_id] ?? null,
    aberto_por_nome: null, grupo_id: r.grupo_id, grupo_nome: nomeDoGrupo(r.grupo_id), responsavel_id: r.responsavel_id,
    responsavel_nome: NOMES[r.responsavel_id] ?? null, categoria_id: r.categoria_id, categoria_nome: CATEGORIAS.find((c) => c.id === r.categoria_id)?.nome ?? null,
    servico_id: r.servico_id, servico_nome: SERVICOS.find((s) => s.id === r.servico_id)?.nome ?? null, sistemas_afetados: r.sistemas_afetados,
    canal_abertura: r.canal_abertura, pai_numero: e.registros.find((p) => p.id === r.pai_id)?.numero ?? null,
    criado_em: r.criado_em, atualizado_em: r.atualizado_em, resolvido_em: r.resolvido_em, fechado_em: null, incidente_grave: r.incidente_grave ?? false,
    codigo_resolucao: r.codigo_resolucao, eh_solicitante: r.solicitante_id === sub, pode_atender: true,
    pode_assumir: !terminal(r) && r.grupo_id !== null && membro(sub, r.grupo_id) && r.responsavel_id !== sub,
    em_copia: r.em_copia.map((id) => ({ id, nome: NOMES[id] })),
    relogios: relogioDoRegistro(e, r),
    filhas: e.registros.filter((f) => f.pai_id === r.id).map((f) => ({ id: f.id, numero: f.numero, tipo: f.tipo, titulo: f.titulo, estado: f.estado, grupo_nome: nomeDoGrupo(f.grupo_id), terminal: terminal(f) })),
    vinculos: (r.vinculos ?? []).map((v) => {
      const outro = e.registros.find((x) => x.id === v.outro);
      return { id: v.id, tipo: v.tipo, sentido: v.sentido, numero: outro.numero, titulo: outro.titulo, estado: outro.estado };
    }),
    ultimo_evento: ultimo ? { criado_em: ultimo.criado_em, ator_nome: NOMES[ultimo.ator_id] ?? null } : null,
  };
}

/** O que `editar_nota` aceitaria: a própria nota, viva, na janela e com o registro aberto. */
function alteravel(sub, r, n) {
  return n.ator_id === sub && !n.excluida_em && !n.oculta_em && !terminal(r) && Date.now() - Date.parse(n.criado_em) < 15 * MINUTO;
}

/** Os itens de `ler_linha_do_tempo`, com as notas das ITASK quando pedidas. */
function itensDaLinha(e, sub, r, filtro, notasDasTarefas) {
  const notasDe = (dono) => dono.notas.map((n) => ({
    tipo: n.tipo, id: n.id, em: n.criado_em, autor: NOMES[n.ator_id] ?? null,
    texto: n.excluida_em || n.oculta_em ? null : n.corpo, formato: n.formato ?? 'texto', privada: n.tipo === 'nota_privada',
    editada_em: n.editada_em, excluida_em: n.excluida_em, oculta_em: n.oculta_em,
    tarefa_numero: dono === r ? null : dono.numero, nota_id: n.id, alteravel: alteravel(sub, dono, n),
  }));
  const filhas = notasDasTarefas ? e.registros.filter((f) => f.pai_id === r.id) : [];
  const notas = [r, ...filhas].flatMap(notasDe);
  const eventos = r.eventos.map((v) => ({
    tipo: 'evento', id: v.id, em: v.criado_em, autor: NOMES[v.ator_id] ?? null, texto: v.resumo, formato: 'texto', privada: false,
    editada_em: null, excluida_em: null, oculta_em: null, tarefa_numero: null, nota_id: null, alteravel: false,
  }));
  const todos = filtro === 'notas' ? notas : filtro === 'mudancas' ? eventos : [...notas, ...eventos];
  return todos.sort((a, b) => (a.em === b.em ? b.id - a.id : a.em < b.em ? 1 : -1));
}

/** O histórico de campos, derivado dos eventos do falso: basta para a aba. */
function itensDoHistorico(r) {
  return r.eventos.map((v) => ({
    id: v.id, em: v.criado_em, quem: NOMES[v.ator_id] ?? null, tipo_de_ator: v.ator_id ? 'usuario' : 'sistema',
    operacao: 'alteracao', objeto: 'registro', mudancas: [{ campo: 'titulo', de: `antes de ${v.resumo}`, para: v.resumo }],
  })).sort((a, b) => b.id - a.id);
}

const CATEGORIAS = [{ id: 1, nome: 'Impressão' }, { id: 2, nome: 'Rede e VPN' }, { id: 3, nome: 'Monitores' }];
const SERVICOS = [{ id: 1, nome: 'Impressão corporativa', grupo_suporte_id: N1 }, { id: 2, nome: 'Acesso remoto', grupo_suporte_id: null }];

// Spec 0024, leva B1: as mudanças recentes do serviço 1. O vínculo com a segunda falha.
const MUDANCAS_RECENTES = [
  { id: 9, numero: 'CHG0000009', titulo: 'Troca do fusor das impressoras', estado: 'fechada', fechada_em: new Date().toISOString() },
  { id: 10, numero: 'CHG0000010', titulo: 'Atualização do servidor de impressão', estado: 'em_implementacao', fechada_em: null },
];

/**
 * As RPCs do console.
 *
 * @param {() => any} doEstado
 */
export function rpcsDoAtendimento(doEstado) {
  const doRegistro = (id, sub) => {
    const r = doEstado().registros.find((x) => x.id === id);
    if (!r || !visivel(sub, r)) throw ERRO(404, 'P0002', 'registro');
    return r;
  };
  const falhaSeMarcada = (nome) => {
    const e = doEstado();
    e.chamadas.push(nome);
    const codigo = e.falharGravacoes.get(nome);
    if (codigo === undefined) return;
    e.falharGravacoes.delete(nome);
    throw codigo === 'XX000' ? FALHA_SIMULADA : ERRO(400, codigo, 'falha simulada');
  };
  const leitura = (nome) => {
    if (doEstado().falharLeituras.has(nome)) throw FALHA_SIMULADA;
  };
  const conferirVersao = (r, versao) => {
    if (versao !== r.versao) throw ERRO(409, '40001', 'versao');
  };
  const tocar = (r, sub, tipo_evento, resumo) => {
    const e = doEstado();
    r.versao += 1;
    r.atualizado_em = new Date().toISOString();
    if (resumo) r.eventos.push({ id: e.proximaNota++, criado_em: r.atualizado_em, ator_id: sub, tipo_evento, resumo });
  };
  const resposta = (r, sub) => ({ id: r.id, numero: r.numero, estado: r.estado, versao: r.versao, visivel: visivel(sub, r) });
  const notaNova = (r, sub, corpo, privada) => {
    const e = doEstado();
    r.notas.push({ id: e.proximaNota++, tipo: privada ? 'nota_privada' : 'nota_publica', criado_em: new Date().toISOString(), ator_id: sub, corpo, editada_em: null, excluida_em: null, oculta_em: null });
  };

  /** O incidente aberto da B2, com a coordenação conferida quando a ação pede. */
  const daB2 = (m, sub, deCoordenador) => {
    const r = doRegistro(m.p_tarefa_id, sub);
    if (!podeAtender(sub, r) || (deCoordenador && sub !== JOANA)) throw ERRO(403, '42501', 'coordenação');
    if (!['novo', 'em_atendimento', 'em_espera'].includes(r.estado)) throw ERRO(400, '23514', 'estado');
    conferirVersao(r, m.p_versao);
    return r;
  };

  const daNota = ({ p_nota_id, p_privada }, sub) => {
    for (const r of doEstado().registros) {
      const nota = r.notas.find((x) => x.id === p_nota_id && (x.tipo === 'nota_privada') === p_privada);
      if (nota && nota.ator_id === sub && visivel(sub, r)) return { r, nota };
    }
    throw ERRO(404, 'P0002', 'nota');
  };

  return {
    // Spec 0028, entrega C (TELA-118): pedido em nome. A Carla alcança um portal e
    // pode pedir o Notebook; a VPN aparece só na busca, com o motivo.
    buscar_pessoas_para_pedido: ({ p_termo }) => {
      leitura('buscar_pessoas_para_pedido');
      return 'carla souza'.includes(String(p_termo).toLowerCase()) ? [{ id: CARLA, nome: 'Carla Souza', departamento: 'Financeiro' }] : [];
    },
    listar_portais_para_solicitante: () => {
      leitura('listar_portais_para_solicitante');
      return { solicitante: 'Carla Souza', portais: [{ id: 1, nome: 'Portal de TI' }] };
    },
    listar_itens_para_solicitante: ({ p_busca }) => {
      leitura('listar_itens_para_solicitante');
      const itens = [{ id: 71, nome: 'Notebook padrão', descricao_curta: 'Troca ou primeiro equipamento', motivo: null }];
      if (p_busca) itens.push({ id: 72, nome: 'Acesso à VPN', descricao_curta: null, motivo: 'sem_permissao' });
      return itens.filter((i) => !p_busca || i.nome.toLowerCase().includes(String(p_busca).toLowerCase()));
    },
    formulario_do_item_para: ({ p_item_id }) => {
      leitura('formulario_do_item_para');
      if (p_item_id !== 71) return null;
      return {
        id: 71, nome: 'Notebook padrão', descricao_curta: null, descricao: null, por_pessoa: false, aceita_outra_pessoa: false,
        quantidade_maxima: 1, versao_formulario_id: 1, versao: 1, pode_solicitar: true, prazo: null, hoje: new Date().toISOString().slice(0, 10),
        definicao: [{ nome_tecnico: 'motivo', rotulo: 'Motivo do pedido', tipo: 'texto', obrigatoria: true }],
      };
    },
    submeter_pedido_em_nome: (n, sub) => {
      falhaSeMarcada('submeter_pedido_em_nome');
      doEstado().pedidosEmNome.push({ ...n, ator: sub });
      return { requisicao: 'REQ0000950', itens: ['RITM0001350'], repetido: false };
    },
    ler_fila_do_atendimento: ({ p_fila, p_grupo_id, p_filtros, p_ordem, p_sentido, p_cursor, p_limite }, sub) => {
      leitura('ler_fila_do_atendimento');
      leitura(`fila:${p_fila}`);
      const e = doEstado();
      const todas = ordenar(daFila(e, sub, p_fila, p_grupo_id, p_filtros ?? {}), p_ordem, p_sentido);
      const inicio = p_cursor ? Number(p_cursor[0]) : 0;
      const pagina = todas.slice(inicio, inicio + p_limite);
      const fim = inicio + pagina.length;
      return {
        linhas: pagina.map((r) => linhaDaFila(e, sub, r)),
        total: todas.length,
        total_limitado: false,
        cursor: fim < todas.length ? [String(fim), '', '', ''] : null,
        fora_do_grupo: p_fila === 'grupo' && !membro(sub, p_grupo_id),
      };
    },
    resumo_do_atendimento: (_c, sub) => {
      leitura('resumo_do_atendimento');
      const e = doEstado();
      const abertos = { estado: 'abertos' };
      const conta = (fila, f = abertos) => daFila(e, sub, fila, null, f).length;
      return {
        do_meu_grupo: conta('do_meu_grupo'),
        sem_responsavel: conta('sem_responsavel'),
        atribuidos_a_mim: conta('atribuidos_a_mim'),
        minhas_tarefas: conta('minhas_tarefas'),
        vencem_na_proxima_hora: daFila(e, sub, 'do_meu_grupo', null, abertos).filter((r) => r.prazo !== null && r.prazo >= 0 && r.prazo <= 60).length,
        sla_violado: conta('do_meu_grupo', { estado: 'abertos', sla: ['violado'] }),
      };
    },
    // Spec 0024, leva C2b: os filhos do pai.
    contar_filhos_abertos: ({ p_pai_id }, sub) => {
      leitura('contar_filhos_abertos');
      const e = doEstado();
      const r = e.registros.find((x) => x.id === p_pai_id);
      if (!r || !visivel(sub, r) || !podeAtender(sub, r)) return null;
      return e.filhosAbertos[r.id] ?? { abertos: 0, restritos: 0 };
    },
    responder_aos_filhos: ({ p_pai_id }, sub) => {
      falhaSeMarcada('responder_aos_filhos');
      const r = doRegistro(p_pai_id, sub);
      if (!podeAtender(sub, r)) throw ERRO(403, '42501', 'sem permissão');
      const f = doEstado().filhosAbertos[r.id] ?? { abertos: 0, restritos: 0 };
      return { respondidos: f.abertos - f.restritos, recusados: f.restritos };
    },
    resolver_com_filhos: ({ p_pai_id, p_versao }, sub) => {
      falhaSeMarcada('resolver_com_filhos');
      const r = doRegistro(p_pai_id, sub);
      if (!podeAtender(sub, r)) throw ERRO(403, '42501', 'sem permissão');
      if (r.versao !== p_versao) throw ERRO(409, '40001', 'versão desatualizada');
      if (r.estado !== 'resolvido') throw { status: 400, corpo: { code: '23514', message: 'pai', details: 'pai', hint: null } };
      const e = doEstado();
      const f = e.filhosAbertos[r.id] ?? { abertos: 0, restritos: 0 };
      e.filhosAbertos[r.id] = { abertos: f.restritos, restritos: f.restritos };
      return { resolvidos: f.abertos - f.restritos, recusados: f.restritos };
    },
    // Spec 0024, leva C2: a cópia (o banco decide; aqui, quem atende, o teto e o restrito).
    incluir_em_copia: ({ p_tarefa_id, p_usuario_id }, sub) => {
      falhaSeMarcada('incluir_em_copia');
      const r = doRegistro(p_tarefa_id, sub);
      if (!podeAtender(sub, r)) throw ERRO(403, '42501', 'sem permissão');
      if (r.sensivel) throw ERRO(400, '23514', 'restrito');
      if (r.em_copia.includes(p_usuario_id)) return { incluido: false, em_copia: r.em_copia.length };
      if (r.em_copia.length >= 10) throw { status: 400, corpo: { code: '23514', message: 'teto', details: 'teto', hint: null } };
      r.em_copia.push(p_usuario_id);
      r.versao += 1;
      return { incluido: true, em_copia: r.em_copia.length };
    },
    retirar_de_copia: ({ p_tarefa_id, p_usuario_id }, sub) => {
      falhaSeMarcada('retirar_de_copia');
      const r = doRegistro(p_tarefa_id, sub);
      if (!podeAtender(sub, r)) throw ERRO(403, '42501', 'sem permissão');
      if (!r.em_copia.includes(p_usuario_id)) throw ERRO(404, 'P0002', 'não está em cópia');
      r.em_copia = r.em_copia.filter((x) => x !== p_usuario_id);
      r.versao += 1;
      return { retirado: true };
    },
    ler_aprovacoes_do_registro: ({ p_tarefa_id }, sub) => {
      leitura('ler_aprovacoes_do_registro');
      const e = doEstado();
      const r = e.registros.find((x) => x.id === p_tarefa_id);
      if (!r || !visivel(sub, r)) return null;
      return e.aprovacoesDoRegistro[r.id] ?? [];
    },
    erros_conhecidos_do_registro: ({ p_tarefa_id }, sub) => {
      leitura('erros_conhecidos_do_registro');
      const e = doEstado();
      const r = e.registros.find((x) => x.id === p_tarefa_id);
      if (!r || !visivel(sub, r)) return null;
      return e.errosConhecidos[r.id] ?? [];
    },
    ler_registro_do_atendimento: ({ p_numero }, sub) => {
      leitura('ler_registro_do_atendimento');
      const e = doEstado();
      const r = e.registros.find((x) => x.numero === p_numero);
      if (!r || !visivel(sub, r)) return null;
      if (!podeAtender(sub, r)) {
        return { pode_ler_interno: false, id: r.id, numero: r.numero, tipo: r.tipo, titulo: r.titulo, estado: r.estado, eh_solicitante: r.solicitante_id === sub };
      }
      return registroCompleto(e, sub, r);
    },
    ler_linha_do_tempo: ({ p_tarefa_id, p_filtro, p_notas_das_tarefas, p_antes, p_limite }, sub) => {
      leitura('ler_linha_do_tempo');
      const e = doEstado();
      const r = e.registros.find((x) => x.id === p_tarefa_id);
      if (!r || !visivel(sub, r)) return null;
      const todos = itensDaLinha(e, sub, r, p_filtro, p_notas_das_tarefas);
      const inicio = p_antes ? Number(p_antes[2]) : 0;
      const itens = todos.slice(inicio, inicio + p_limite);
      const fim = inicio + itens.length;
      return { itens, proximo: fim < todos.length ? ['', '', String(fim)] : null };
    },
    ler_historico_do_registro: ({ p_tarefa_id, p_antes, p_limite }, sub) => {
      leitura('ler_historico_do_registro');
      const todos = itensDoHistorico(doRegistro(p_tarefa_id, sub)).filter((i) => p_antes === null || i.id < p_antes);
      const itens = todos.slice(0, p_limite);
      return { itens, proximo: todos.length > p_limite ? itens.at(-1).id : null };
    },
    ler_tarefa_de_incidente: ({ p_numero }, sub) => {
      leitura('ler_tarefa_de_incidente');
      const e = doEstado();
      const r = e.registros.find((x) => x.numero === p_numero && x.tipo === 'tarefa_incidente');
      if (!r || !podeAtender(sub, r)) return null;
      const pai = e.registros.find((p) => p.id === r.pai_id);
      return {
        id: r.id, numero: r.numero, versao: r.versao, estado: r.estado, titulo: r.titulo, descricao: r.descricao,
        motivo_espera: r.motivo_espera, terminal: terminal(r), grupo: nomeDoGrupo(r.grupo_id), grupo_id: r.grupo_id,
        responsavel: NOMES[r.responsavel_id] ?? null, responsavel_id: r.responsavel_id, pode_atender: true,
        pode_assumir: !terminal(r) && r.responsavel_id === null && membro(sub, r.grupo_id),
        pai: pai ? { numero: pai.numero, titulo: pai.titulo, estado: pai.estado } : null,
      };
    },
    contexto_de_acao: ({ p_tarefa_id }, sub) => {
      const e = doEstado();
      const r = e.registros.find((x) => x.id === p_tarefa_id);
      if (!r || !visivel(sub, r)) return null;
      const pai = e.registros.find((p) => p.id === r.pai_id);
      const atende = podeAtender(sub, r);
      return {
        id: r.id, numero: r.numero, tipo: r.tipo, estado: r.estado, versao: r.versao, motivo_espera: r.motivo_espera, variante: null,
        pai_id: r.pai_id, pai_terminal: pai ? terminal(pai) : null, lote_demo_id: null, categoria_preenchida: r.categoria_id !== null,
        termino_em: null, dias_uteis_desde_termino: null, eh_solicitante: r.solicitante_id === sub, eh_beneficiario: false,
        pode_atender: atende, coordena: sub === JOANA && atende, gestor_de_mudancas: false, eh_responsavel: r.responsavel_id === sub,
        pode_ler_interno: atende, pode_escrever_interno: atende, grupo_atribuido_id: r.grupo_id, responsavel_id: r.responsavel_id,
        filhas_abertas: e.registros.filter((f) => f.pai_id === r.id && !terminal(f)).length, incidente_grave: r.incidente_grave ?? false,
        tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false,
        duplicado_de_id: (r.vinculos ?? []).find((v) => v.tipo === 'duplicado_de' && v.sentido === 'saida')?.outro ?? null,
      };
    },
    assumir_registro: ({ p_tarefa_id }, sub) => {
      falhaSeMarcada('assumir_registro');
      const r = doRegistro(p_tarefa_id, sub);
      if (r.grupo_id === null) throw ERRO(400, '22023', 'sem grupo');
      if (!membro(sub, r.grupo_id)) throw ERRO(403, '42501', 'fora do grupo');
      if (r.responsavel_id === sub) return { resultado: 'ja_responsavel', id: r.id, numero: r.numero, versao: r.versao };
      if (r.responsavel_id !== null) {
        return { resultado: 'ja_assumido', id: r.id, numero: r.numero, versao: r.versao, responsavel_id: r.responsavel_id, responsavel_nome: NOMES[r.responsavel_id] ?? null };
      }
      r.responsavel_id = sub;
      if (r.estado === 'novo') r.estado = 'em_atendimento';
      tocar(r, sub, 'atribuicao', `Responsável: ${NOMES[sub]}`);
      return { resultado: 'assumido', id: r.id, numero: r.numero, versao: r.versao, estado: r.estado };
    },
    classificar_registro: (c, sub) => {
      falhaSeMarcada('classificar_registro');
      const r = doRegistro(c.p_tarefa_id, sub);
      conferirVersao(r, c.p_versao);
      Object.assign(r, { titulo: c.p_titulo, descricao: c.p_descricao, categoria_id: c.p_categoria_id, servico_id: c.p_servico_id, sistemas_afetados: c.p_sistemas_afetados });
      // A classificação não grava evento (a faixa do conflito diz só a hora).
      tocar(r, sub, null, null);
      return { id: r.id, versao: r.versao };
    },
    mudar_estado_registro: (m, sub) => {
      falhaSeMarcada('mudar_estado_registro');
      const r = doRegistro(m.p_tarefa_id, sub);
      conferirVersao(r, m.p_versao);
      if (terminal(r)) throw ERRO(400, '23514', 'encerrado');
      if (r.estado === 'resolvido' && m.p_estado === 'em_atendimento') r.reaberturas = (r.reaberturas ?? 0) + 1;
      r.estado = m.p_estado;
      r.motivo_espera = m.p_estado === 'em_espera' ? m.p_motivo_espera : null;
      r.pausado = m.p_estado === 'em_espera';
      if (m.p_nota) notaNova(r, sub, m.p_nota, !m.p_nota_publica);
      tocar(r, sub, 'estado', `Estado: ${m.p_estado}`);
      return resposta(r, sub);
    },
    resolver_incidente: (m, sub) => {
      falhaSeMarcada('resolver_incidente');
      const r = doRegistro(m.p_tarefa_id, sub);
      conferirVersao(r, m.p_versao);
      if (r.categoria_id === null) throw ERRO(400, '23514', 'categoria');
      // Spec 0024, B2: o grave resolve com problema ou com a justificativa.
      if (r.incidente_grave && !r.sem_analise_de_causa) throw ERRO(400, '23514', 'incidente grave sem problema');
      r.estado = 'resolvido';
      r.codigo_resolucao = m.p_codigo;
      r.resolvido_em = new Date().toISOString();
      notaNova(r, sub, m.p_solucao, false);
      tocar(r, sub, 'estado', 'Estado: resolvido');
      return resposta(r, sub);
    },
    cancelar_registro: (m, sub) => {
      falhaSeMarcada('cancelar_registro');
      const r = doRegistro(m.p_tarefa_id, sub);
      conferirVersao(r, m.p_versao);
      // RF-IN48: o reaberto é do coordenador (a Joana, neste falso).
      if ((r.reaberturas ?? 0) > 0 && sub !== JOANA) throw ERRO(403, '42501', 'reaberto');
      r.estado = r.tipo === 'tarefa_incidente' ? 'cancelada' : 'cancelado';
      for (const f of doEstado().registros) if (f.pai_id === r.id && !terminal(f)) f.estado = 'cancelada';
      tocar(r, sub, 'estado', `Estado: ${r.estado}`);
      return resposta(r, sub);
    },
    atribuir_registro: (m, sub) => {
      falhaSeMarcada('atribuir_registro');
      const r = doRegistro(m.p_tarefa_id, sub);
      conferirVersao(r, m.p_versao);
      if (m.p_responsavel_id && !membro(m.p_responsavel_id, m.p_grupo_id)) throw ERRO(400, '22023', 'fora do grupo');
      r.grupo_id = m.p_grupo_id;
      r.responsavel_id = m.p_responsavel_id ?? null;
      tocar(r, sub, 'atribuicao', `Atribuído a ${nomeDoGrupo(m.p_grupo_id)}`);
      return resposta(r, sub);
    },
    criar_tarefa_filha: (t, sub) => {
      falhaSeMarcada('criar_tarefa_filha');
      const e = doEstado();
      const pai = doRegistro(t.p_pai_id, sub);
      const id = e.proximaTarefa++;
      const nova = registro(e.agora, {
        id, numero: `ITASK0000${id}`, tipo: 'tarefa_incidente', titulo: t.p_titulo, descricao: t.p_descricao, estado: 'aberta',
        grupo_id: t.p_grupo_id, responsavel_id: t.p_responsavel_id ?? null, prioridade: null, prazo: null, pai_id: pai.id,
        criado_em: new Date().toISOString(), atualizado_em: new Date().toISOString(),
      });
      e.registros.push(nova);
      tocar(pai, sub, 'tarefa', `Tarefa ${nova.numero} criada`);
      return { id, numero: nova.numero, estado: 'aberta', versao: 1 };
    },
    adicionar_nota: (n, sub) => {
      falhaSeMarcada('adicionar_nota');
      const r = doRegistro(n.p_tarefa_id, sub);
      if (!n.p_privada && terminal(r)) throw ERRO(400, '23514', 'encerrado');
      notaNova(r, sub, n.p_corpo, n.p_privada);
      r.atualizado_em = new Date().toISOString();
      return { id: r.id };
    },
    adicionar_nota_formatada: (n, sub) => {
      falhaSeMarcada('adicionar_nota_formatada');
      const r = doRegistro(n.p_tarefa_id, sub);
      if (!n.p_privada && (terminal(r) || r.tipo === 'tarefa_incidente')) throw ERRO(400, '23514', 'encerrado');
      notaNova(r, sub, n.p_corpo, n.p_privada);
      r.notas.at(-1).formato = 'markdown_nota';
      r.atualizado_em = new Date().toISOString();
      return { id: r.notas.at(-1).id, tarefa_id: r.id, privada: n.p_privada };
    },
    editar_nota: (n, sub) => {
      falhaSeMarcada('editar_nota');
      const { r, nota } = daNota(n, sub);
      if (!alteravel(sub, r, nota)) throw ERRO(400, '23514', 'nota');
      nota.corpo = n.p_corpo;
      nota.formato = 'markdown_nota';
      nota.editada_em = new Date().toISOString();
      return { id: nota.id, editada_em: nota.editada_em };
    },
    excluir_nota: (n, sub) => {
      falhaSeMarcada('excluir_nota');
      const { r, nota } = daNota(n, sub);
      if (!alteravel(sub, r, nota)) throw ERRO(400, '23514', 'nota');
      nota.excluida_em = new Date().toISOString();
      return { id: nota.id, excluida_em: nota.excluida_em };
    },
    ler_ritm_do_atendimento: ({ p_numero }, sub) => {
      leitura('ler_ritm_do_atendimento');
      const e = doEstado();
      const r = ritmDe(e, sub, p_numero);
      if (!r) return null;
      const filha = e.registros.find((x) => x.pai_id === r.id && x.tipo === 'tarefa_catalogo');
      const aberta = filha && !terminal(filha);
      return {
        id: r.id, numero: r.numero, versao: r.versao,
        item: { nome: 'Notebook padrão', quantidade: 1 },
        solicitante: NOMES[r.solicitante_id] ?? null, beneficiario: 'Marcos Lima',
        requisicao: { numero: 'REQ0000901', criado_em: r.criado_em },
        respostas: [{ rotulo: 'Modelo', tipo: 'texto', valor: '14 polegadas' }, { rotulo: 'Precisa de dock', tipo: 'booleano', valor: 'Sim' }],
        itens_irmaos: e.irmaos.filter((i) => membro(sub, i.grupo_id)).map(({ numero, titulo, estado }) => ({ numero, titulo, estado })),
        tarefas: [
          { completa: true, numero: filha.numero, titulo: filha.titulo, estado: filha.estado, etapa: 1, grupo_nome: nomeDoGrupo(filha.grupo_id), aguarda: null, responsavel_nome: NOMES[filha.responsavel_id] ?? null, prazo_em: null },
          { completa: false, numero: 'SCTASK0002048', titulo: 'Entregar ao solicitante', estado: aberta ? 'pendente' : 'cancelada', etapa: 2, grupo_nome: 'Infraestrutura', aguarda: aberta ? filha.numero : null },
        ],
        aprovacoes: [{ numero: 'APR0000301', nivel: 1, estado: 'aprovada', aprovador: 'Joana Prado', delegado_de: null, decidido_em: r.criado_em, canal: 'app' }],
        pode: {
          atender: !terminal(r), assumir: !terminal(r) && r.responsavel_id !== sub,
          concluir: !terminal(r) && !aberta, cancelar: !terminal(r), nota: true,
        },
      };
    },
    previa_do_cancelamento_pelo_agente: ({ p_numero }, sub) => {
      leitura('previa_do_cancelamento_pelo_agente');
      const e = doEstado();
      const r = ritmDe(e, sub, p_numero);
      return r ? { requisicao: 'REQ0000901', itens: cancelaveis(e, sub, r) } : null;
    },
    cancelar_pedido_pelo_agente: ({ p_numero, p_itens, p_motivo_id, p_resposta }, sub) => {
      falhaSeMarcada('cancelar_pedido_pelo_agente');
      const e = doEstado();
      const r = ritmDe(e, sub, p_numero);
      if (!r) throw ERRO(404, 'P0002', 'registro');
      const atuais = cancelaveis(e, sub, r);
      if (atuais.length === 0) throw ERRO(404, 'P0002', 'sem itens');
      const chave = (l) => l.map((i) => `${i.numero}:${i.versao}`).sort().join();
      if (chave(p_itens) !== chave(atuais)) throw ERRO(409, '40001', 'conjunto');
      if (![1, 2].includes(Number(p_motivo_id)) || p_resposta.trim().length < 10) throw ERRO(400, '22023', 'motivo');
      for (const i of atuais) {
        const item = i.numero === r.numero ? r : e.irmaos.find((x) => x.numero === i.numero);
        item.estado = 'cancelado';
        item.versao += 1;
      }
      for (const f of e.registros) if (f.pai_id === r.id && !terminal(f)) f.estado = 'cancelada';
      e.respostaPublica.push(p_resposta);
      notaNova(r, sub, p_resposta, false);
      return { requisicao: 'REQ0000901', cancelados: atuais.map((i) => i.numero) };
    },
    vincular_registros: (v, sub) => {
      falhaSeMarcada('vincular_registros');
      const origem = doRegistro(v.p_origem_id, sub);
      ligar(doEstado(), origem, doRegistro(v.p_destino_id, sub), v.p_tipo);
      return { id: origem.id };
    },
    desfazer_vinculo: ({ p_vinculo_id }) => {
      falhaSeMarcada('desfazer_vinculo');
      let tipo = null;
      for (const r of doEstado().registros) {
        tipo = (r.vinculos ?? []).find((v) => v.id === p_vinculo_id)?.tipo ?? tipo;
        r.vinculos = (r.vinculos ?? []).filter((v) => v.id !== p_vinculo_id);
      }
      if (tipo === null) throw ERRO(404, 'P0002', 'vinculo');
      return { id: p_vinculo_id, tipo };
    },
    marcar_duplicado: (m, sub) => {
      falhaSeMarcada('marcar_duplicado');
      const e = doEstado();
      const r = doRegistro(m.p_tarefa_id, sub);
      const original = e.registros.find((x) => x.numero === m.p_original_numero && x.tipo === 'incidente');
      if (!original || !visivel(sub, original)) throw ERRO(404, 'P0002', 'original');
      conferirVersao(r, m.p_versao);
      if (terminal(original) || terminal(r)) throw ERRO(400, '23514', 'encerrado');
      ligar(e, r, original, 'duplicado_de');
      const filhas = e.registros.filter((f) => f.pai_id === r.id && !terminal(f));
      for (const f of filhas) f.estado = 'cancelada';
      r.estado = 'fechado';
      r.codigo_resolucao = 'duplicado';
      tocar(r, sub, 'estado', 'Estado: fechado');
      return { id: r.id, numero: r.numero, estado: r.estado, versao: r.versao, original: { numero: original.numero }, tarefas_canceladas: filhas.length };
    },
    artigos_ilegiveis_no_registro: () => [],
    ler_mudancas_recentes_do_servico: ({ p_servico_id }) => {
      leitura('ler_mudancas_recentes_do_servico');
      return { mudancas: p_servico_id === 1 ? MUDANCAS_RECENTES : [] };
    },
    registrar_incidente_atendimento: ({ p_dados }, sub) => {
      falhaSeMarcada('registrar_incidente_atendimento');
      const e = doEstado();
      if (!membro(sub, p_dados.grupo_id)) throw ERRO(403, '42501', 'fora do grupo');
      const n = e.proximaTarefa++;
      const novo = registro(e.agora, {
        id: n + 8000, numero: `INC0008${n}`, tipo: 'incidente', titulo: p_dados.titulo, descricao: p_dados.descricao, estado: 'novo',
        impacto: p_dados.impacto, urgencia: p_dados.urgencia, grupo_id: p_dados.grupo_id, responsavel_id: p_dados.responsavel_id,
        solicitante_id: p_dados.solicitante_id, servico_id: p_dados.servico_id, categoria_id: p_dados.categoria_id,
        sistemas_afetados: p_dados.sistemas_afetados, canal_abertura: p_dados.canal,
      });
      e.registros.push(novo);
      const causa = p_dados.mudanca_id === null ? null : p_dados.mudanca_id === 9 ? 'vinculada' : 'falhou';
      return { id: novo.id, numero: novo.numero, estado: novo.estado, versao: novo.versao, prioridade: novo.prioridade, incidente_grave: false, causa };
    },
    tomar_registro: ({ p_tarefa_id, p_responsavel_esperado }, sub) => {
      falhaSeMarcada('tomar_registro');
      const r = doRegistro(p_tarefa_id, sub);
      if (!membro(sub, r.grupo_id)) throw ERRO(403, '42501', 'fora do grupo');
      if (r.responsavel_id === sub) return { resultado: 'ja_responsavel', id: r.id, numero: r.numero, versao: r.versao };
      if (r.responsavel_id !== p_responsavel_esperado) {
        return { resultado: 'ja_assumido', id: r.id, numero: r.numero, versao: r.versao, responsavel_id: r.responsavel_id, responsavel_nome: NOMES[r.responsavel_id] ?? null };
      }
      r.responsavel_id = sub;
      tocar(r, sub, 'atribuicao', `Responsável: ${NOMES[sub]}`);
      return { resultado: 'assumido', id: r.id, numero: r.numero, versao: r.versao, estado: r.estado };
    },
    minhas_aprovacoes: () => {
      leitura('minhas_aprovacoes');
      return [];
    },
    // Spec 0024, entrega B2: as regras do banco que a tela precisa ver recusar.
    ajustar_prioridade: (m, sub) => {
      falhaSeMarcada('ajustar_prioridade');
      const r = daB2(m, sub, true);
      const calculada = matriz(r);
      if (m.p_prioridade === calculada) throw ERRO(400, '22023', 'igual à calculada');
      r.prioridade_calculada = calculada;
      Object.assign(r, { prioridade: m.p_prioridade, prioridade_ajustada: true, motivo_ajuste: m.p_motivo, ajustada_por: sub });
      tocar(r, sub, 'prioridade_alterada', `Prioridade ajustada para ${m.p_prioridade}`);
      return { id: r.id, versao: r.versao, prioridade: r.prioridade, calculada };
    },
    voltar_prioridade_calculada: (m, sub) => {
      falhaSeMarcada('voltar_prioridade_calculada');
      const r = daB2(m, sub, true);
      if (!r.prioridade_ajustada) throw ERRO(400, '22023', 'não ajustada');
      Object.assign(r, { prioridade: matriz(r), prioridade_ajustada: false, motivo_ajuste: null, ajustada_por: null });
      tocar(r, sub, 'prioridade_alterada', `Prioridade de volta a ${r.prioridade}`);
      return { id: r.id, versao: r.versao, prioridade: r.prioridade, calculada: r.prioridade };
    },
    alterar_impacto_e_urgencia: (m, sub) => {
      falhaSeMarcada('alterar_impacto_e_urgencia');
      const r = daB2(m, sub, false);
      if (r.impacto === m.p_impacto && r.urgencia === m.p_urgencia) throw ERRO(400, '22023', 'nada mudou');
      Object.assign(r, { impacto: m.p_impacto, urgencia: m.p_urgencia });
      if (!r.prioridade_ajustada) r.prioridade = matriz(r);
      tocar(r, sub, 'campo', 'Impacto e urgência alterados');
      return { id: r.id, versao: r.versao, prioridade: r.prioridade, calculada: matriz(r) };
    },
    escalar_registro: (m, sub) => {
      falhaSeMarcada('escalar_registro');
      const e = doEstado();
      const r = daB2(m, sub, false);
      let avisados = 0;
      if (m.p_tipo === 'funcional') {
        const destino = GRUPOS.find((g) => g.id === m.p_grupo_destino_id && g.ativo);
        if (!destino || destino.id === r.grupo_id) throw ERRO(400, '22023', 'destino');
        r.grupo_id = destino.id;
        r.responsavel_id = null;
      } else {
        avisados = (MEMBROS[r.grupo_id] ?? []).filter((p) => p === JOANA && p !== sub).length;
      }
      r.escalonamentos = [...(r.escalonamentos ?? []), { tipo: m.p_tipo, nivel: m.p_nivel }];
      tocar(r, sub, 'escalado', m.p_tipo === 'funcional' ? `Escalado para ${nomeDoGrupo(r.grupo_id)}` : 'Escalado para a coordenação');
      return { id: r.id, versao: r.versao, escalonamento_id: e.proximaNota++, avisados, visivel: visivel(sub, r) };
    },
    definir_incidente_grave: (m, sub) => {
      falhaSeMarcada('definir_incidente_grave');
      const r = daB2(m, sub, true);
      if (Boolean(r.incidente_grave) === m.p_grave) throw ERRO(400, '22023', 'mesmo valor');
      if (m.p_grave && !['P1', 'P2'].includes(r.prioridade)) throw ERRO(400, '23514', 'faixa');
      if (!m.p_grave && r.prioridade === 'P1') throw ERRO(400, '23514', 'faixa');
      r.incidente_grave = m.p_grave;
      notaNova(r, sub, `${m.p_grave ? 'Incidente grave declarado' : 'Incidente grave retirado'}: ${m.p_motivo}`, true);
      tocar(r, sub, 'campo', m.p_grave ? 'Declarado incidente grave' : 'Incidente grave retirado');
      return { id: r.id, versao: r.versao, incidente_grave: r.incidente_grave };
    },
    justificar_sem_analise_de_causa: (m, sub) => {
      falhaSeMarcada('justificar_sem_analise_de_causa');
      const r = daB2(m, sub, true);
      if (!r.incidente_grave) throw ERRO(400, '23514', 'não é grave');
      if (r.sem_analise_de_causa) throw ERRO(400, '22023', 'já justificado');
      r.sem_analise_de_causa = true;
      notaNova(r, sub, `Sem análise de causa: ${m.p_justificativa}`, true);
      tocar(r, sub, 'campo', 'Justificado sem análise de causa');
      return { id: r.id, versao: r.versao };
    },
  };
}

/** A prioridade da matriz do falso (impacto e urgência), sem o piso do banco. */
const MATRIZ = { alto: { alta: 'P1', media: 'P2', baixa: 'P3' }, medio: { alta: 'P2', media: 'P3', baixa: 'P4' }, baixo: { alta: 'P3', media: 'P4', baixa: 'P4' } };
const matriz = (r) => MATRIZ[r.impacto]?.[r.urgencia] ?? r.prioridade;

/**
 * As leituras da B2 pela Data API (`lerEstadoDaB2`): o falso guarda o ajuste,
 * a justificativa e os escalonamentos no próprio registro.
 *
 * @param {() => any} doEstado
 */
export function tabelasDaB2(doEstado) {
  const doId = (f, chave) => doEstado().registros.find((r) => String(r.id) === f.eq[chave]);
  return {
    incidentes: (f) => {
      const r = doId(f, 'id');
      return r ? [{ sem_analise_de_causa: r.sem_analise_de_causa ?? false }] : [];
    },
    eventos_atividade: (f) => {
      const r = doId(f, 'tarefa_id');
      return r?.prioridade_ajustada ? [{ ator_id: r.ajustada_por, dados: { ajuste: true } }] : [];
    },
    escalonamentos: (f) => {
      const r = doId(f, 'tarefa_id');
      const ultimo = r?.escalonamentos?.at(-1);
      return ultimo ? [{ tipo: ultimo.tipo, nivel: ultimo.nivel ?? null }] : [];
    },
    sensivel: (f) => (doId(f, 'id') ? [{ sensivel: false }] : null),
    nome: (id) => (NOMES[id] ? [{ nome: NOMES[id] }] : null),
  };
}

/** O RITM que a pessoa atende (a regra de `ler_ritm_do_atendimento` no falso). */
function ritmDe(e, sub, numero) {
  const r = e.registros.find((x) => x.numero === numero && x.tipo === 'item_requisicao');
  return r && podeAtender(sub, r) ? r : null;
}

/** Os itens que o cancelamento pegaria: o próprio e os irmãos que a pessoa atende, fora os encerrados. */
function cancelaveis(e, sub, r) {
  return [r, ...e.irmaos.filter((i) => membro(sub, i.grupo_id))]
    .filter((i) => !TERMINAIS.includes(i.estado))
    .map((i) => ({ numero: i.numero, estado: i.estado, versao: i.versao, beneficiario: 'Marcos Lima' }));
}

/** Outra pessoa muda um item do pedido com o diálogo aberto (conflito, CT-RA13). */
export function mudarItemDoPedido(estado, numero) {
  estado.irmaos.find((i) => i.numero === numero).versao += 1;
}

function ligar(e, origem, destino, tipo) {
  const id = e.proximaNota++;
  origem.vinculos = [...(origem.vinculos ?? []), { id, tipo, sentido: 'saida', outro: destino.id }];
  destino.vinculos = [...(destino.vinculos ?? []), { id, tipo, sentido: 'entrada', outro: origem.id }];
}

/** As tabelas de referência pela Data API (os filtros `eq` e `in` do falso). */
export function tabelasDoAtendimento() {
  const calendario = { id: CALENDARIO, fuso: 'America/Sao_Paulo', vinte_quatro_sete: true };
  const porEq = (linhas, f) => linhas.filter((l) => Object.entries(f.eq).every(([k, v]) => !(k in l) || String(l[k]) === v));
  return {
    calendarios: (f) => ((f.in.id ?? []).includes(String(CALENDARIO)) ? [calendario] : []),
    horarios_expediente: () => [],
    feriados: () => [],
    motivos_espera: () => [
      { codigo: 'aguardando_usuario', rotulo: 'Aguardando o solicitante', pausa_sla: true },
      { codigo: 'aguardando_fornecedor', rotulo: 'Aguardando o fornecedor', pausa_sla: false },
      { codigo: 'outro', rotulo: 'Outro', pausa_sla: true },
    ],
    codigos_resolucao: () => [
      { codigo: 'resolvido_definitivo', rotulo: 'Resolvido definitivamente', de_sistema: false },
      { codigo: 'contorno', rotulo: 'Solução de contorno', de_sistema: false },
      { codigo: 'duplicado', rotulo: 'Duplicado', de_sistema: true },
    ],
    motivos_cancelamento: (f) => f.eq.tipo === 'tarefa_incidente' ? [{ id: 11, rotulo: 'Não é mais necessária', uso: 'agente', exige_texto: false }] : [
      { id: 1, rotulo: 'Aberto por engano', uso: 'agente', exige_texto: false },
      { id: 2, rotulo: 'Outro motivo', uso: 'ambos', exige_texto: true },
    ],
    definicoes_sla: () => [
      { id: 1, nome: 'Resposta a incidentes', metrica: 'resposta', prioridade: null, duracao_minutos: 60, item_catalogo_id: null },
      { id: 2, nome: 'Resolução de incidentes', metrica: 'resolucao', prioridade: null, duracao_minutos: 480, item_catalogo_id: null },
    ],
    categorias_registro: () => CATEGORIAS,
    servicos: () => SERVICOS,
    grupos: (f) => porEq(GRUPOS, f),
    membros_grupo: (f) => (MEMBROS[Number(f.eq.grupo_id)] ?? []).map((usuario_id) => ({ usuario_id })),
  };
}

/** `perfis` por `ilike` no nome (o solicitante da TELA-112). */
export function perfisPorNome(padrao) {
  const trecho = padrao.replaceAll('%', '').replaceAll('\\', '').toLowerCase();
  return Object.entries(NOMES).filter(([, nome]) => nome.toLowerCase().includes(trecho))
    .map(([id, nome]) => ({ id, nome, email: null }));
}

/** `perfis` por `in.id` (os membros do diálogo de atribuição). */
export function perfisDoAtendimento(ids) {
  return ids.filter((id) => NOMES[id]).map((id) => ({ id, nome: NOMES[id], ativo: true }));
}

/** Outra sessão muda o registro: sobe a versão com um evento da Joana (o conflito, CT-Q14). */
export function mudarPorOutraSessao(estado, numero, campos = {}) {
  const r = estado.registros.find((x) => x.numero === numero);
  Object.assign(r, campos);
  r.versao += 1;
  r.atualizado_em = new Date().toISOString();
  r.eventos.push({ id: estado.proximaNota++, criado_em: r.atualizado_em, ator_id: JOANA, tipo_evento: 'campo', resumo: 'Urgência alterada' });
}

/** Outra pessoa assume antes (a corrida do "Assumir", CT-Q12). */
export function assumirPorOutraSessao(estado, numero, quem = JOANA) {
  const r = estado.registros.find((x) => x.numero === numero);
  r.responsavel_id = quem;
  r.versao += 1;
}

/** O registro como o falso o guarda (para o e2e conferir o efeito). */
export function registroDoFalso(estado, numero) {
  return estado.registros.find((x) => x.numero === numero);
}
