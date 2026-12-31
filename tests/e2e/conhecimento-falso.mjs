// A base de conhecimento no Supabase falso (spec 0029, fase A): a lista, o
// artigo, as versões, os vínculos e a escrita, nos formatos estritos de
// lib/dados/conhecimento.ts. Os papéis vêm das pessoas dos outros falsos:
// Rafaela (agente, escreve), Renata (só administradora), Patrícia (auditora)
// e Carla (solicitante, fora). KB0000099 é o artigo que ninguém daqui vê.

const AGORA = '2026-12-20T12:00:00Z';
const CORPO_HOSTIL = [
  '# Como redefinir a senha', '', 'Abra o portal e peça a troca. **Não** envie a senha por e-mail.', '',
  '<img src=x onerror="window.__atacado=1">', '', '![externa](https://fora.example/x.png)', '', '- primeiro', '- segundo',
].join('\n');

function artigo(n, extra) {
  return {
    id: n, numero: `KB${String(n).padStart(7, '0')}`, slug: `artigo-${n}`, titulo: `Artigo ${n}`, resumo: null, corpo: 'Texto do artigo.',
    palavras_chave: [], estado: 'publicado', visibilidade: 'interno', erro_conhecido: false, sintomas: null, causa: null, contorno: null,
    versao: 3, versao_publicada: 1, publicado_em: AGORA, revisado_em: null, arquivado_em: null, revisao_pedida_em: null,
    categoria: { id: 1, nome: 'Acessos' }, servico: null, autor: { id: 1, nome: 'Rafaela Costa' }, duplicado_de: null, portais: [],
    proxima_versao: null, problema: null, usos: 0, usos_na_resolucao: 0, atualizado_em: AGORA,
    ...extra,
  };
}

export function estadoDaBase() {
  const portal = { id: 1, nome: 'Portal de TI', slug: 'ti', publico: false };
  return {
    artigos: [
      artigo(1, { titulo: 'Redefinir a senha do sistema', corpo: CORPO_HOSTIL, visibilidade: 'portal', portais: [portal], versao_publicada: 2, usos: 1, usos_na_resolucao: 1 }),
      artigo(2, {
        titulo: 'Falha no login após a atualização', erro_conhecido: true, sintomas: 'Tela em branco.', causa: 'Cache antigo.', contorno: 'Limpar o cache.',
        problema: { visivel: true, id: 2041, numero: 'PRB0000041', estado: 'erro_conhecido', resolvido_em: null, fechado_em: null, mudanca: null, erro_conhecido_publicado: null },
        revisao_pedida_em: AGORA,
      }),
      artigo(3, { titulo: 'Erro conhecido de outra equipe', erro_conhecido: true, sintomas: 'x', causa: 'y', contorno: 'z', problema: { visivel: false } }),
      artigo(4, { titulo: 'Rascunho sobre a VPN', estado: 'rascunho', versao_publicada: null, publicado_em: null }),
      artigo(5, {
        titulo: 'Acesso à VPN', corpo: 'Texto publicado.', versao: 7,
        proxima_versao: {
          numero_versao: 2, atualizado_em: AGORA,
          conteudo: {
            titulo: 'Acesso à VPN (revisão)', resumo: null, corpo: 'Texto da Ana, ainda em edição.', palavras_chave: [],
            sintomas: null, causa: null, contorno: null, categoria_id: 1, servico_id: null,
          },
        },
      }),
      artigo(6, { titulo: 'Horário do suporte', visibilidade: 'publico', versao_publicada: 2, portais: [{ ...portal, publico: true }] }),
    ],
    versoes: {
      6: [
        { numero_versao: 2, titulo: 'Horário do suporte', autor: null, publicado_em: AGORA, restaurada_de: null, corpo: 'Das 8 às 18.', visibilidade: 'publico' },
        { numero_versao: 1, titulo: 'Horário', autor: null, publicado_em: AGORA, restaurada_de: null, corpo: 'Das 9 às 17.', visibilidade: 'interno' },
      ],
      1: [
        { numero_versao: 2, titulo: 'Redefinir a senha do sistema', autor: 'Rafaela Costa', publicado_em: AGORA, restaurada_de: null, corpo: CORPO_HOSTIL, visibilidade: 'portal' },
        { numero_versao: 1, titulo: 'Redefinir a senha', autor: 'Rafaela Costa', publicado_em: '2026-12-01T12:00:00Z', restaurada_de: null, corpo: '# Como redefinir a senha\n\nLigue para o suporte.', visibilidade: 'interno' },
      ],
    },
    vinculos: { 1: [{ tarefa_id: 1, numero: 'INC0004512', tipo: 'incidente', estado: 'em_atendimento', titulo: 'Sem e-mail', usado_na_resolucao: true, criado_em: AGORA }] },
    proximo: 100,
    chamadas: [],
  };
}

// Spec 0029, fase B: o que a busca do falso acha. A RPC real é provada no
// ensaio; aqui valem o formato estrito e o que a tela faz com ele.
const registroDaBusca = (numero, titulo, extra = {}) => ({
  numero, titulo, tipo: 'incidente', estado: 'em_atendimento', grupo: 'Suporte', atualizado_em: AGORA, onde: 'registro', exato: false, ...extra,
});
const REGISTROS = [
  registroDaBusca('INC0004512', 'VPN caindo a cada hora'),
  registroDaBusca('INC0004513', 'Lentidão na VPN da filial', { grupo: null, onde: 'nota_privada' }),
  registroDaBusca('CHG0000009', 'Trocar o concentrador de VPN', { tipo: 'mudanca', estado: 'agendada', onde: 'nota_publica' }),
];
const GENTE = [
  { id: 'a9000000-0000-0000-0000-000000000009', nome: 'Vera Pinto Neves', email: 'vera@exemplo.invalid', departamento: 'Redes VPN', cargo: 'Analista', inativa: false }, // scan-secrets:allow (fixture fictícia)
];

function buscarNoFalso(estado, c, administrador) {
  if (estado.falhaDaBusca === 'limitado') return { limitado: true };
  if (estado.falhaDaBusca) throw erro(estado.falhaDaBusca);
  const t = c.p_termo.toLowerCase();
  const numero = /^(sctask|ctask|itask|ptask|ritm|req|inc|prb|chg|kb)(\d+)$/.exec(t);
  const canonico = numero ? `${numero[1].toUpperCase()}${numero[2].padStart(7, '0')}` : null;
  const casa = (texto, n) => (canonico ? n === canonico : texto.toLowerCase().includes(t));
  const grupo = (itens, total = itens.length, mais = false) => ({
    total, mais, itens: itens.slice(c.p_deslocamento, c.p_deslocamento + c.p_limite),
  });
  const registros = (c.p_grupo ?? 'registros') === 'registros'
    ? REGISTROS.filter((r) => casa(r.titulo, r.numero) && (!c.p_tipo || r.tipo === c.p_tipo) && (!c.p_estado || r.estado === c.p_estado))
      .map((r) => ({ ...r, exato: r.numero === canonico }))
    : [];
  const artigos = (c.p_grupo ?? 'artigos') === 'artigos' && !c.p_tipo
    ? estado.artigos.filter((a) => a.estado === 'publicado' && casa(a.titulo, a.numero))
      .map((a) => ({ numero: a.numero, titulo: a.titulo, atualizado_em: a.atualizado_em, exato: a.numero === canonico }))
    : [];
  const pessoas = (c.p_grupo ?? 'pessoas') === 'pessoas' && !c.p_tipo && !c.p_dias
    ? GENTE.filter((p) => `${p.nome} ${p.departamento}`.toLowerCase().includes(t)).map((p) => ({ ...p, id: administrador ? p.id : null }))
    : [];
  return { registros: grupo(registros, t === 'vpn' ? 101 : registros.length, t === 'vpn'), artigos: grupo(artigos), pessoas: grupo(pessoas) };
}

const erro = (code) => ({ status: code === '42501' ? 403 : 400, corpo: { code, message: 'recusado pelo falso', details: null, hint: null } });
const QUEM_VE = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor'];
const QUEM_ESCREVE = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador'];

export function rpcsDaBase(doEstado, papeisDe) {
  const exigir = (sub, papeis) => { if (!papeisDe(sub).some((p) => papeis.includes(p))) throw erro('42501'); };
  const ver = (sub, numeroOuId) => {
    exigir(sub, QUEM_VE);
    const a = doEstado().artigos.find((x) => x.numero === numeroOuId || x.id === numeroOuId);
    if (!a) throw erro('P0002');
    return a;
  };
  const escrever = (sub, id, versao) => {
    exigir(sub, QUEM_ESCREVE);
    const a = ver(sub, id);
    if (versao !== undefined && a.versao !== versao) throw erro('40001');
    return a;
  };
  const registrar = (nome) => doEstado().chamadas.push(nome);
  const conteudo = (c) => ({
    titulo: c.p_titulo, corpo: c.p_corpo, resumo: c.p_resumo, palavras_chave: c.p_palavras_chave ?? [], erro_conhecido: c.p_erro_conhecido,
    sintomas: c.p_sintomas, causa: c.p_causa, contorno: c.p_contorno,
  });
  return {
    buscar_global: (c, sub) => {
      exigir(sub, QUEM_VE);
      registrar('buscar_global');
      return buscarNoFalso(doEstado(), c, papeisDe(sub).includes('administrador'));
    },
    listar_base_de_conhecimento: (c, sub) => {
      exigir(sub, QUEM_VE);
      const itens = doEstado().artigos
        .filter((a) => (!c.p_termo || a.titulo.toLowerCase().includes(c.p_termo.toLowerCase())) && (!c.p_estado || a.estado === c.p_estado)
          && (!c.p_visibilidade || a.visibilidade === c.p_visibilidade) && (!c.p_erro_conhecido || a.erro_conhecido)
          && (!c.p_revisao_pedida || a.revisao_pedida_em) && (!c.p_categoria_id || a.categoria?.id === c.p_categoria_id));
      return {
        total: itens.length,
        itens: itens.slice(c.p_deslocamento, c.p_deslocamento + c.p_limite).map((a) => ({
          numero: a.numero, titulo: a.titulo, estado: a.estado, visibilidade: a.visibilidade, erro_conhecido: a.erro_conhecido,
          categoria: a.categoria?.nome ?? null, atualizado_em: a.atualizado_em, tem_proxima_versao: a.proxima_versao !== null,
          revisao_pedida: a.revisao_pedida_em !== null,
        })),
      };
    },
    opcoes_do_editor_de_artigo: (_c, sub) => {
      exigir(sub, QUEM_ESCREVE);
      return {
        categorias: [{ id: 1, nome: 'Acessos' }],
        portais: [{ id: 1, nome: 'Portal de TI', publico: false }],
        servicos: [{ id: 1, nome: 'E-mail' }],
      };
    },
    // Spec 0035 (entregas A e B): respostas mínimas; a leva de e2e da spec cobre o resto.
    ler_extras_do_artigo: () => ({ rever_ate: null, minha: null, avaliacoes: null }),
    avaliar_artigo: ({ p_ajudou }) => ({ ajudou: p_ajudou === true }),
    ler_meu_trabalho_na_base: () => ({ rascunhos: [], a_rever: [] }),
    ler_historico_artigo: () => ({ revisoes: [], pode_restaurar: false, pode_conferir: false }),
    ler_citado_por: () => [],
    resolver_artigos_citados: () => [],
    // Spec 0035, entrega C: as imagens, com as regras da migração 20270115100200.
    anexar_imagem_artigo: ({ p_artigo_id, p_base64 }, sub) => {
      escrever(sub, p_artigo_id);
      const bytes = Buffer.from(p_base64, 'base64');
      const tipo = bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'image/png' : null;
      if (!tipo) throw { status: 400, corpo: { code: '22023', message: 'recusado pelo falso', details: 'tipo', hint: null } };
      registrar('anexar_imagem_artigo');
      const id = `0b5e8a3c-1d2f-4a5b-8c9d-${String((doEstado().imagens ??= []).length + 1).padStart(12, '0')}`;
      doEstado().imagens.push({ id, artigo_id: p_artigo_id, tipo, base64: p_base64 });
      return { id, tipo };
    },
    ler_imagem_artigo: ({ p_id }, sub) => {
      const i = (doEstado().imagens ?? []).find((x) => x.id === p_id);
      if (!i || !papeisDe(sub).some((p) => QUEM_VE.includes(p))) return null;
      return { tipo: i.tipo, base64: i.base64 };
    },
    ler_artigo: ({ p_numero }, sub) => {
      const a = ver(sub, p_numero);
      const escreve = papeisDe(sub).some((p) => QUEM_ESCREVE.includes(p));
      const resposta = { ...a, permissoes: { editar: escreve, publicar: escreve, arquivar: escreve, tornar_publico: false } };
      delete resposta.atualizado_em;
      return resposta;
    },
    criar_artigo: (c, sub) => {
      exigir(sub, QUEM_ESCREVE);
      registrar('criar_artigo');
      const n = doEstado().proximo++;
      const a = artigo(n, { ...conteudo(c), estado: 'rascunho', versao: 1, versao_publicada: null, publicado_em: null });
      doEstado().artigos.push(a);
      return { id: a.id, numero: a.numero, versao: a.versao };
    },
    salvar_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id, c.p_versao);
      registrar('salvar_artigo');
      Object.assign(a, conteudo(c), { versao: a.versao + 1 });
      return { id: a.id, versao: a.versao, proxima_versao: null };
    },
    definir_visibilidade_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id, c.p_versao);
      registrar('definir_visibilidade_artigo');
      a.visibilidade = c.p_visibilidade;
      a.portais = c.p_portais.map((id) => ({ id, nome: 'Portal de TI', slug: 'ti', publico: false }));
      a.versao += 1;
      return { id: a.id, versao: a.versao };
    },
    publicar_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id, c.p_versao);
      registrar('publicar_artigo');
      Object.assign(a, { estado: 'publicado', publicado_em: AGORA, versao_publicada: (a.versao_publicada ?? 0) + 1, versao: a.versao + 1 });
      return { id: a.id, numero: a.numero, slug: a.slug, versao: a.versao, versao_publicada: a.versao_publicada };
    },
    arquivar_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id, c.p_versao);
      Object.assign(a, { estado: 'arquivado', arquivado_em: AGORA, versao: a.versao + 1 });
      return { id: a.id, versao: a.versao };
    },
    duplicar_artigo: (c, sub) => {
      const origem = escrever(sub, c.p_artigo_id);
      registrar('duplicar_artigo');
      const n = doEstado().proximo++;
      const a = artigo(n, { titulo: origem.titulo, corpo: origem.corpo, estado: 'rascunho', versao: 1, versao_publicada: null, publicado_em: null, duplicado_de: origem.numero });
      doEstado().artigos.push(a);
      return { id: a.id, numero: a.numero, versao: a.versao };
    },
    restaurar_versao_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id, c.p_versao);
      registrar('restaurar_versao_artigo');
      const v = doEstado().versoes[a.id].find((x) => x.numero_versao === c.p_numero_versao);
      Object.assign(a, { titulo: v.titulo, corpo: v.corpo, versao: a.versao + 1, versao_publicada: a.versao_publicada + 1 });
      return { id: a.id, versao: a.versao, versao_publicada: a.versao_publicada, restaurada_de: c.p_numero_versao };
    },
    versoes_do_artigo: ({ p_artigo_id }, sub) => {
      const a = ver(sub, p_artigo_id);
      return (doEstado().versoes[a.id] ?? []).map(({ numero_versao, titulo, autor, publicado_em, restaurada_de }) => ({ numero_versao, titulo, autor, publicado_em, restaurada_de }));
    },
    ler_versao_artigo: ({ p_artigo_id, p_numero_versao }, sub) => {
      const v = (doEstado().versoes[ver(sub, p_artigo_id).id] ?? []).find((x) => x.numero_versao === p_numero_versao);
      return v ? { ...v, resumo: null, palavras_chave: [], sintomas: null, causa: null, contorno: null } : null;
    },
    vinculos_do_artigo: ({ p_artigo_id }, sub) => doEstado().vinculos[ver(sub, p_artigo_id).id] ?? [],
    vincular_artigo: (c, sub) => {
      const a = escrever(sub, c.p_artigo_id);
      registrar('vincular_artigo');
      (doEstado().vinculos[a.id] ??= []).push({ tarefa_id: c.p_tarefa_id, numero: 'INC0004514', tipo: 'incidente', estado: 'em_atendimento', titulo: 'Sem acesso à VPN', usado_na_resolucao: c.p_usado_na_resolucao, criado_em: AGORA });
      a.usos += 1;
      return { id: a.id, usos: a.usos };
    },
  };
}
