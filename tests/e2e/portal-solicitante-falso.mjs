// A terceira leva do portal no Supabase falso (spec 0025, seção 11, "O que o
// Supabase falso ganha"). Importado por tests/e2e/supabase-falso.mjs: a
// busca, a base de conhecimento, o relato com o limite de 30 por minuto, o
// INC na visão do solicitante (com a conversa, o andamento, o prazo e as
// ações), a prévia e o cancelamento do pedido e o modo de demonstração, nos
// formatos dos esquemas de lib/dados (portal.ts, conhecimento.ts e
// registros.ts). Não é o banco: as regras reais estão no ensaio
// (qa/banco/portal-solicitante.sql).

const MINUTO = 60 * 1000;
const HORA = 60 * MINUTO;
const ERRO = (status, code, message = 'falha simulada') => ({ status, corpo: { code, message, details: null, hint: null } });

/** Artigos do portal 1: publicados, um arquivado, um com erro conhecido, um hostil e um com imagem externa. */
const ARTIGOS = [
  { id: 1, numero: 'KB0001001', slug: 'como-configurar-a-vpn', titulo: 'Como configurar a VPN', resumo: 'Passo a passo para entrar na rede de casa.', categoria_id: 1, situacao: 'publicado',
    corpo: '# Antes de começar\n\nTenha o seu usuário e a senha à mão.\n\n1. Abra o cliente da VPN.\n2. Informe o endereço da empresa.\n3. Entre com o seu usuário.\n\nVeja também [a política de acesso](/portais/ti/artigos/impressora-nao-imprime).' },
  { id: 2, numero: 'KB0001002', slug: 'impressora-nao-imprime', titulo: 'Impressora não imprime', resumo: 'O que conferir antes de abrir um chamado.', categoria_id: 2, situacao: 'publicado', erro_conhecido: true,
    corpo: 'A fila de impressão pode travar depois de uma atualização.', sintomas: 'Os documentos ficam na fila e não saem.', causa: 'Atualização do driver.', contorno: 'Reinicie o spooler pelo atalho da área de trabalho.' },
  { id: 3, numero: 'KB0001003', slug: 'artigo-hostil', titulo: 'Senha da rede sem fio', resumo: 'Como trocar a senha do wi-fi da sala.', categoria_id: 1, situacao: 'publicado',
    corpo: 'Texto com <script>window.__hostil = true</script> e <img src=x onerror="window.__hostil = true">.\n\n[clique](javascript:window.__hostil=true)\n\n![atalho](/\\\\outro.example/x.png)\n\n[desvio](/%5Coutro.example/y)\n\n[ponto](/.//outro.example/login) [pai](/..//outro.example/a) [codificado](/%2e//outro.example/b) [volta](/a/..//outro.example/c)\n\n![pixel](/.//outro.example/p.png)\n\n[nota de fora](https://outro.example/fora)' },
  { id: 4, numero: 'KB0001004', slug: 'imagem-externa', titulo: 'Mapa das salas de reunião', resumo: 'Onde fica cada sala.', categoria_id: 2, situacao: 'publicado',
    corpo: 'O mapa está abaixo.\n\n![Mapa do terceiro andar](https://imagens.example/mapa.png)\n\n![Logotipo](/icon.svg)' },
  { id: 5, numero: 'KB0001005', slug: 'antigo-procedimento', titulo: 'Procedimento antigo de acesso', resumo: null, categoria_id: 1, situacao: 'arquivado', corpo: 'Não vale mais.' },
];
// Mais 21 publicados, para a base ter duas páginas (20 por página).
for (let i = 0; i < 21; i += 1) {
  ARTIGOS.push({ id: 100 + i, numero: `KB00020${String(i).padStart(2, '0')}`, slug: `dica-${i + 1}`, titulo: `Dica de uso ${i + 1}`, resumo: 'Uma dica curta.', categoria_id: 2, situacao: 'publicado', corpo: 'Texto curto.' });
}
const CATEGORIAS_DA_BASE = [{ id: 1, nome: 'Acessos' }, { id: 2, nome: 'Equipamentos' }];
const SERVICOS = [{ id: 1, nome: 'E-mail' }, { id: 2, nome: 'Impressão' }, { id: 3, nome: 'Rede e VPN' }];
const MOTIVOS = [
  { id: 1, tipo: 'requisicao', rotulo: 'Não preciso mais', exige_texto: false, ordem: 1 },
  { id: 2, tipo: 'requisicao', rotulo: 'Outro motivo', exige_texto: true, ordem: 2 },
  { id: 3, tipo: 'incidente', rotulo: 'Resolvido por conta própria', exige_texto: false, ordem: 1 },
];

const publicados = () => ARTIGOS.filter((a) => a.situacao === 'publicado');
const casa = (texto, termo) => texto.toLowerCase().includes(termo.toLowerCase());
/** Sugestão: casa por qualquer palavra de quatro letras ou mais do termo, como a busca por palavras do banco. */
const casaAlgumaPalavra = (texto, termo) => termo.split(/\s+/).filter((p) => [...p].length >= 4).some((p) => casa(texto, p));
const minutosDeLeitura = (corpo) => Math.max(1, Math.ceil(corpo.split(/\s+/).filter(Boolean).length / 200));

/** Um INC da Carla no formato de `ler_incidente_do_solicitante` (M4). */
function incidente(id, numero, estado, extra = {}) {
  const agora = Date.now();
  return {
    id, numero, estado, motivo_espera_do_solicitante: null, titulo: `Impressora do 3º andar não imprime (${numero})`,
    descricao: 'Desde ontem os documentos ficam na fila.', urgencia: 'media', servico: 'Impressão',
    criado_em: new Date(agora - 26 * HORA).toISOString(), resolvido_em: null, fechado_em: null, versao: 3, reaberturas: 0,
    demonstracao: false, equipe: 'Service Desk', responsavel: 'Rafael Souza', resolucao: null, cancelamento: null,
    prazo: { situacao: 'em_curso', previsto_em: new Date(agora + 5 * HORA).toISOString(), aguardando_voce: false },
    notas: [
      { id: id * 10 + 1, autor: 'voce', nome: null, criado_em: new Date(agora - 25 * HORA).toISOString(), editada: false, corpo: 'A impressora mostra a luz laranja.' },
      { id: id * 10 + 2, autor: 'atendimento', nome: 'Rafael Souza', criado_em: new Date(agora - 24 * HORA).toISOString(), editada: false, corpo: 'Vou conferir o **driver** ainda hoje.', formatada: true },
      { id: id * 10 + 3, autor: 'participante', nome: null, criado_em: new Date(agora - 23 * HORA).toISOString(), editada: true, corpo: 'Aqui também não imprime.' },
    ],
    andamento: [
      { tipo: 'aberto', texto: 'Registro aberto.', criado_em: new Date(agora - 26 * HORA).toISOString() },
      { tipo: 'em_atendimento', texto: 'A equipe começou a atender.', criado_em: new Date(agora - 24 * HORA).toISOString() },
    ],
    acoes: { pode_escrever: true, pode_responder: false, pode_cancelar: true, pode_relatar_de_novo: false },
    fuso: 'America/Sao_Paulo',
    dono: 'carla',
    ...extra,
  };
}

/** O estado inicial desta leva (ESTADO_INICIAL do falso). */
export function estadoDoPortalSolicitante() {
  const agora = Date.now();
  const lista = [
    incidente(9004, 'INC0000456', 'em_atendimento', { demonstracao: true }),
    incidente(9010, 'INC0000457', 'em_espera', {
      motivo_espera_do_solicitante: 'aguardando_voce', prazo: { situacao: 'pausado', previsto_em: null, aguardando_voce: true },
    }),
    incidente(9011, 'INC0000458', 'resolvido', {
      resolvido_em: new Date(agora - HORA).toISOString(), prazo: null,
      resolucao: { codigo: 'Resolvido com orientação', texto: 'Troquei o toner e limpei a fila.', responder_ate: new Date(agora + 3 * 24 * HORA).toISOString() },
      acoes: { pode_escrever: true, pode_responder: true, pode_cancelar: false, pode_relatar_de_novo: false },
    }),
    // O segundo resolvido, para o "Sim, resolveu" (o primeiro é o do "Não, continua").
    incidente(9016, 'INC0000462', 'resolvido', {
      resolvido_em: new Date(agora - HORA).toISOString(), prazo: null,
      resolucao: { codigo: null, texto: 'Reinstalei o driver.', responder_ate: null },
      acoes: { pode_escrever: true, pode_responder: true, pode_cancelar: false, pode_relatar_de_novo: false },
    }),
    incidente(9012, 'INC0000459', 'em_atendimento', { reaberturas: 1 }),
    incidente(9013, 'INC0000460', 'fechado', {
      fechado_em: new Date(agora - 2 * 24 * HORA).toISOString(), prazo: null,
      acoes: { pode_escrever: false, pode_responder: false, pode_cancelar: false, pode_relatar_de_novo: true },
    }),
    incidente(9014, 'INC0000461', 'cancelado', {
      prazo: null, cancelamento: { motivo: 'Resolvido por conta própria', observacao: null },
      acoes: { pode_escrever: false, pode_responder: false, pode_cancelar: false, pode_relatar_de_novo: false },
    }),
    incidente(9015, 'INC0000999', 'em_atendimento', { dono: 'outra' }),
  ];
  return {
    incidentes: Object.fromEntries(lista.map((i) => [i.numero, i])),
    relatos: [],
    proximoRelato: 1,
    proximaNota: 1,
    demonstracao: false,
    falhar: {},
    requisicaoCancelada: false,
    sugestoesPedidas: 0,
  };
}

/** Dá erro uma vez na leitura indicada (`buscar_no_portal`, `listar_artigos_do_portal`, `cancelar_minha_requisicao`). */
function falhaPendente(s, nome) {
  if (!s.falhar[nome]) return;
  s.falhar[nome] = false;
  throw ERRO(500, 'XX000');
}

function contextoDeAcao(inc) {
  return {
    id: inc.id, numero: inc.numero, tipo: 'incidente', estado: inc.estado, versao: inc.versao,
    motivo_espera: inc.estado === 'em_espera' ? 'aguardando_usuario' : null, variante: null, pai_id: null, pai_terminal: null,
    lote_demo_id: null, categoria_preenchida: true, termino_em: inc.resolvido_em, dias_uteis_desde_termino: null,
    eh_solicitante: true, eh_beneficiario: false, pode_atender: false, coordena: false, gestor_de_mudancas: false,
    eh_responsavel: false, pode_ler_interno: false, pode_escrever_interno: false, grupo_atribuido_id: 3, responsavel_id: null,
    filhas_abertas: null, incidente_grave: false, tem_problema_vinculado: false, vinculo_pai_id: null, tem_filhos_por_vinculo: false,
    duplicado_de_id: null,
  };
}

function acoesDe(estado) {
  const aberto = ['novo', 'em_atendimento', 'em_espera'].includes(estado);
  return { pode_escrever: aberto || estado === 'resolvido', pode_responder: estado === 'resolvido', pode_cancelar: aberto, pode_relatar_de_novo: estado === 'fechado' };
}

/**
 * As RPCs desta leva.
 *
 * @param {() => any} geral - O estado inteiro do falso (`solicitante` é o desta leva; `tarefas` a lista).
 * @param {{ itens: { id: number, nome: string, descricao_curta: string | null }[], carla: string }} apoio
 */
export function rpcsDoPortalSolicitante(geral, apoio) {
  const s = () => geral().solicitante;
  const daCarla = (sub, inc) => inc && inc.dono === 'carla' && sub === apoio.carla;
  const incPorId = (id) => Object.values(s().incidentes).find((i) => i.id === id);
  return {
    modo_demonstracao_ativo: () => s().demonstracao,
    buscar_no_portal: ({ p_termo, p_tipo, p_limite, p_deslocamento }, sub) => {
      falhaPendente(s(), 'buscar_no_portal');
      const termo = String(p_termo).trim();
      const numero = /^(REQ|RITM|INC)0*(\d+)$/i.exec(termo);
      if (numero) {
        const alvo = `${numero[1].toUpperCase()}${numero[2].padStart(7, '0')}`;
        const t = geral().tarefas.find((x) => x.numero === alvo && (x.solicitante_id ?? apoio.carla) === sub);
        const inc = s().incidentes[alvo];
        if (t || daCarla(sub, inc)) return { servicos: [], artigos: [], total_servicos: 0, total_artigos: 0, registro: { numero: alvo } };
      }
      const servicos = apoio.itens.filter((i) => casa(i.nome, termo) || casa(i.descricao_curta ?? '', termo));
      const artigos = publicados().filter((a) => casa(a.titulo, termo) || casa(a.resumo ?? '', termo) || casa(a.corpo, termo));
      const fatia = (l) => l.slice(p_tipo === null ? 0 : p_deslocamento, (p_tipo === null ? 0 : p_deslocamento) + p_limite);
      return {
        servicos: p_tipo === 'artigos' ? [] : fatia(servicos).map((i) => ({ id: i.id, nome: i.nome, descricao_curta: i.descricao_curta })),
        artigos: p_tipo === 'servicos' ? [] : fatia(artigos).map((a) => ({ numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo })),
        total_servicos: servicos.length, total_artigos: artigos.length, registro: null,
      };
    },
    listar_artigos_do_portal: ({ p_termo, p_categoria_id, p_limite, p_deslocamento }) => {
      falhaPendente(s(), 'listar_artigos_do_portal');
      const lista = publicados()
        .filter((a) => p_termo === null || casa(a.titulo, p_termo) || casa(a.resumo ?? '', p_termo))
        .filter((a) => p_categoria_id === null || a.categoria_id === p_categoria_id);
      return {
        total: lista.length,
        artigos: lista.slice(p_deslocamento, p_deslocamento + p_limite).map((a) => ({
          numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, erro_conhecido: Boolean(a.erro_conhecido),
          categoria_id: a.categoria_id, categoria: CATEGORIAS_DA_BASE.find((c) => c.id === a.categoria_id)?.nome ?? null,
          revisado_em: '2026-12-01T12:00:00Z', minutos_de_leitura: minutosDeLeitura(a.corpo),
        })),
      };
    },
    categorias_do_portal: () => CATEGORIAS_DA_BASE.map((c, i) => ({ id: c.id, nome: c.nome, pai_id: null, ordem: i + 1, icone: null, artigos: publicados().filter((a) => a.categoria_id === c.id).length })),
    // Spec 0035: a avaliação e os citados no portal (respostas mínimas).
    ler_extras_do_artigo: () => ({ rever_ate: null, minha: null, avaliacoes: null }),
    avaliar_artigo: ({ p_ajudou }) => ({ ajudou: p_ajudou === true }),
    resolver_artigos_citados: () => [],
    ler_artigo_do_portal: ({ p_portal_slug, p_artigo_slug }) => {
      const a = ARTIGOS.find((x) => x.slug === p_artigo_slug);
      if (!a || p_portal_slug !== 'ti') return null;
      if (a.situacao !== 'publicado') return { situacao: 'arquivado' };
      return {
        situacao: 'publicado', numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, corpo: a.corpo, palavras_chave: [],
        erro_conhecido: Boolean(a.erro_conhecido), sintomas: a.sintomas ?? null, causa: a.causa ?? null, contorno: a.contorno ?? null,
        categoria_id: a.categoria_id, publicado_em: '2026-11-20T12:00:00Z', revisado_em: '2026-12-01T12:00:00Z',
      };
    },
    buscar_artigos: ({ p_categoria_id, p_limite }) => publicados()
      .filter((a) => p_categoria_id === null || a.categoria_id === p_categoria_id)
      .slice(0, p_limite)
      .map((a) => ({ id: a.id, numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, erro_conhecido: Boolean(a.erro_conhecido), visibilidade: 'portal', categoria_id: a.categoria_id, revisado_em: '2026-12-01T12:00:00Z' })),
    sugerir_artigos: ({ p_termo }) => {
      s().sugestoesPedidas += 1;
      return publicados().filter((a) => casaAlgumaPalavra(a.titulo, p_termo) || casaAlgumaPalavra(a.resumo ?? '', p_termo)).slice(0, 5)
        .map((a) => ({ id: a.id, numero: a.numero, slug: a.slug, titulo: a.titulo, resumo: a.resumo, erro_conhecido: Boolean(a.erro_conhecido) }));
    },
    relatar_problema: ({ p_titulo, p_descricao, p_urgencia, p_relacionado_numero }, sub) => {
      const agora = Date.now();
      s().relatos = s().relatos.filter((t) => t > agora - MINUTO);
      if (s().relatos.length >= 30) throw ERRO(400, '54000', 'limite de relatos');
      if (p_relacionado_numero !== null && !(s().incidentes[p_relacionado_numero]?.estado === 'fechado' && sub === apoio.carla)) throw ERRO(404, 'P0002', 'relacionado');
      s().relatos.push(agora);
      const n = s().proximoRelato++;
      const numero = `INC0000${700 + n}`;
      const id = 9700 + n;
      const novo = incidente(id, numero, 'novo', {
        titulo: p_titulo, descricao: p_descricao, urgencia: p_urgencia, servico: null, criado_em: new Date(agora).toISOString(), versao: 1,
        equipe: null, responsavel: null, notas: [], andamento: [{ tipo: 'aberto', texto: 'Registro aberto.', criado_em: new Date(agora).toISOString() }],
      });
      s().incidentes[numero] = novo;
      geral().tarefas.unshift({ id, numero, tipo: 'incidente', estado: 'novo', titulo: p_titulo, criado_em: novo.criado_em, pai_id: null, portal_id: 1 });
      return { id, numero, estado: 'novo', versao: 1, primeira_resposta_em: '2026-12-21T13:30:00Z', fuso: 'America/Sao_Paulo' };
    },
    ler_incidente_do_solicitante: ({ p_numero }, sub) => {
      const inc = s().incidentes[p_numero];
      if (!daCarla(sub, inc)) return null;
      const resto = { ...inc };
      delete resto.dono;
      // O formato vem pela leitura própria, como no banco.
      resto.notas = resto.notas.map((n) => {
        const nota = { ...n };
        delete nota.formatada;
        return nota;
      });
      return resto;
    },
    formatos_das_notas_do_incidente: ({ p_numero }, sub) => {
      const inc = s().incidentes[p_numero];
      if (!daCarla(sub, inc)) return null;
      return { ids: inc.notas.filter((n) => n.formatada).map((n) => n.id) };
    },
    contexto_de_acao: ({ p_tarefa_id }, sub) => {
      const inc = incPorId(p_tarefa_id);
      return daCarla(sub, inc) ? contextoDeAcao(inc) : null;
    },
    adicionar_nota: ({ p_tarefa_id, p_corpo, p_privada }, sub) => {
      const inc = incPorId(p_tarefa_id);
      if (!daCarla(sub, inc) || p_privada) throw ERRO(403, '42501');
      const id = 80000 + s().proximaNota++;
      inc.notas.push({ id, autor: 'voce', nome: null, criado_em: new Date().toISOString(), editada: false, corpo: p_corpo });
      return { id };
    },
    responder_solucao_incidente: ({ p_tarefa_id, p_versao, p_resolvido, p_motivo }, sub) => {
      const inc = incPorId(p_tarefa_id);
      if (!daCarla(sub, inc)) throw ERRO(403, '42501');
      if (inc.versao !== p_versao) throw ERRO(409, '40001');
      inc.versao += 1;
      if (p_resolvido) {
        inc.estado = 'fechado';
        inc.fechado_em = new Date().toISOString();
      } else {
        inc.estado = 'em_atendimento';
        inc.reaberturas += 1;
        inc.resolucao = null;
        inc.notas.push({ id: 80000 + s().proximaNota++, autor: 'voce', nome: null, criado_em: new Date().toISOString(), editada: false, corpo: p_motivo });
      }
      inc.acoes = acoesDe(inc.estado);
      return { id: inc.id, estado: inc.estado, versao: inc.versao };
    },
    cancelar_meu_incidente: ({ p_tarefa_id, p_versao, p_motivo_id, p_observacao }, sub) => {
      const inc = incPorId(p_tarefa_id);
      if (!daCarla(sub, inc)) throw ERRO(403, '42501');
      if (inc.versao !== p_versao) throw ERRO(409, '40001');
      const motivo = MOTIVOS.find((m) => m.id === p_motivo_id && m.tipo === 'incidente');
      if (!motivo) throw ERRO(400, '22023');
      inc.versao += 1;
      inc.estado = 'cancelado';
      inc.prazo = null;
      inc.cancelamento = { motivo: motivo.rotulo, observacao: p_observacao };
      inc.acoes = acoesDe('cancelado');
      return { id: inc.id, estado: 'cancelado', versao: inc.versao };
    },
    previa_do_cancelamento_do_pedido: ({ p_requisicao_id }, sub) => {
      const req = geral().tarefas.find((t) => t.id === p_requisicao_id && t.tipo === 'requisicao' && (t.solicitante_id ?? apoio.carla) === sub);
      if (!req) return null;
      const itens = geral().tarefas.filter((t) => t.pai_id === req.id && !['cancelado', 'concluido', 'recusado'].includes(t.estado));
      return {
        aberta: req.estado === 'aberta',
        itens: itens.map((t) => ({ numero: t.numero, titulo: t.titulo, para_voce: t.numero !== 'RITM0002402', sera_cancelado: t.estado !== 'em_atendimento' })),
      };
    },
    cancelar_minha_requisicao: ({ p_requisicao_id }, sub) => {
      falhaPendente(s(), 'cancelar_minha_requisicao');
      const req = geral().tarefas.find((t) => t.id === p_requisicao_id && (t.solicitante_id ?? apoio.carla) === sub);
      if (!req) throw ERRO(403, '42501');
      if (req.estado !== 'aberta') throw ERRO(400, '23514', 'encerrada');
      const itens = geral().tarefas.filter((t) => t.pai_id === req.id);
      const cancelados = itens.filter((t) => t.estado !== 'em_atendimento').map((t) => t.numero);
      const pedidos = itens.filter((t) => t.estado === 'em_atendimento').map((t) => t.numero);
      for (const t of itens) if (cancelados.includes(t.numero)) t.estado = 'cancelado';
      if (pedidos.length === 0) req.estado = 'cancelada';
      return { requisicao: req.numero, cancelados, pedidos, estado: req.estado };
    },
  };
}

/** As tabelas desta leva (GET da Data API). */
export const tabelasDoPortalSolicitante = {
  servicos: () => SERVICOS,
  motivos_cancelamento: (f) => MOTIVOS.filter((m) => f.eq.tipo === undefined || m.tipo === f.eq.tipo).map(({ id, rotulo, exige_texto, ordem }) => ({ id, rotulo, exige_texto, ordem })),
};

/** O `lote_demo_id` dos registros de demonstração (o selo da lista). */
export const LOTE_DEMO_E2E = 'e2e0de00-0000-4000-8000-000000000001';
export const REGISTROS_DE_DEMONSTRACAO = new Set(['INC0000456']);
