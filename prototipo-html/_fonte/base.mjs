// Peças comuns do protótipo: ícones, componentes pequenos e as cascas de página
// (portal, atendimento, administração). Os nomes seguem os componentes do Figma
// (docs/11-design/componentes.md). Todo texto visível vem dos quadros do Figma.
import { ICONES } from './icones.mjs';
import { QUADROS } from './mapa.mjs';

/** Ícone da Lucide embutido (decorativo por padrão). */
export function ic(nome, tamanho = 20, extra = '') {
  // `extra` é a lista de classes; aceita também a forma 'class="..."', que antes
  // entrava crua no atributo e quebrava a marcação (cor e visibilidade perdidas).
  extra = extra.replace(/^class="([^"]*)"$/, '$1');
  const corpo = ICONES[nome];
  if (!corpo) throw new Error(`Ícone desconhecido: ${nome}`);
  return `<svg class="ic ic-${tamanho}${extra ? ' ' + extra : ''}" viewBox="0 0 24 24" width="${tamanho}" height="${tamanho}" aria-hidden="true" focusable="false">${corpo}</svg>`;
}

/** Destino de uma interação do Figma: `href` para o arquivo do quadro de destino. */
export function ir(no) {
  const q = QUADROS[no];
  if (!q) throw new Error(`Quadro de destino sem arquivo: ${no}`);
  return `href="${q.arquivo}" data-interacao="${no}"`;
}

/** Link para um quadro sem interação no Figma (navegação de apoio). */
export function para(no) {
  const q = QUADROS[no];
  if (!q) throw new Error(`Quadro sem arquivo: ${no}`);
  return `href="${q.arquivo}"`;
}

// Botao: tipo primario, secundario, terciario ou perigo.
export function botao(rotulo, { tipo = 'secundario', icone, href, attrs = '', compacto = false, carregando = false, desabilitado = false, largo = false } = {}) {
  const cls = `botao botao--${tipo}${compacto ? ' botao--compacto' : ''}${carregando ? ' botao--carregando' : ''}${largo ? ' largura-total' : ''}`;
  if (carregando) attrs += ' aria-busy="true" aria-disabled="true"';
  if (desabilitado) attrs += ' aria-disabled="true"';
  const miolo = `${carregando ? ic('loader-circle', 20, 'gira') : icone ? ic(icone, 20) : ''}<span>${rotulo}</span>`;
  if (href) return `<a class="${cls}" ${href} ${attrs}>${miolo}</a>`;
  return `<button type="button" class="${cls}" ${attrs}>${miolo}</button>`;
}

export function botaoIcone(icone, nome, { href, attrs = '', tam = 44 } = {}) {
  const cls = `botao-icone${tam === 32 ? ' botao-icone--32' : ''}`;
  if (href) return `<a class="${cls}" ${href} aria-label="${nome}" title="${nome}" ${attrs}>${ic(icone, 20)}</a>`;
  return `<button type="button" class="${cls}" aria-label="${nome}" title="${nome}" ${attrs}>${ic(icone, 20)}</button>`;
}

export function avatar(iniciais, tam = 'm') {
  return `<span class="avatar avatar--${tam}" aria-hidden="true">${iniciais}</span>`;
}

// EtiquetaEstado: ícone e tom lidos da variante do Figma (componente 6:685).
const ESTADOS = {
  novo: ['circle-dot', 'informacao', 'Novo'], aberto: ['circle', 'informacao', 'Aberto'], aberta: ['circle', 'informacao', 'Aberta'],
  pendente: ['hourglass', 'neutro', 'Pendente'], rascunho: ['file-pen', 'neutro', 'Rascunho'],
  aguardando_aprovacao: ['user-check', 'alerta', 'Aguardando aprovação'], em_espera: ['circle-pause', 'alerta', 'Em espera'],
  em_atendimento: ['circle-play', 'informacao', 'Em atendimento'], em_analise: ['scan-search', 'informacao', 'Em análise'],
  causa_identificada: ['lightbulb', 'informacao', 'Causa identificada'], erro_conhecido: ['bug', 'informacao', 'Erro conhecido'],
  avaliacao: ['scan-search', 'informacao', 'Avaliação'], agendada: ['calendar-clock', 'informacao', 'Agendada'],
  em_implementacao: ['wrench', 'informacao', 'Em implementação'], em_revisao: ['scan-search', 'informacao', 'Em revisão'],
  resolvido: ['check', 'sucesso', 'Resolvido'], concluido: ['circle-check', 'sucesso', 'Concluído'], concluida: ['circle-check', 'sucesso', 'Concluída'],
  aprovada: ['thumbs-up', 'sucesso', 'Aprovada'], publicado: ['book-open', 'sucesso', 'Publicado'],
  nao_concluido: ['circle-x', 'critico', 'Não concluído'], nao_concluida: ['circle-x', 'critico', 'Não concluída'],
  rejeitado: ['thumbs-down', 'critico', 'Rejeitado'], rejeitada: ['thumbs-down', 'critico', 'Rejeitada'],
  fechado: ['lock', 'neutro', 'Fechado'], fechada: ['lock', 'neutro', 'Fechada'],
  cancelado: ['ban', 'neutro', 'Cancelado'], cancelada: ['ban', 'neutro', 'Cancelada'], arquivado: ['archive', 'neutro', 'Arquivado'],
};
/** Nome do estado em texto, sem etiqueta (cartão da fila a 360, 41:2796). */
export function nomeEstado(chave) {
  const e = ESTADOS[chave];
  if (!e) throw new Error(`Estado desconhecido: ${chave}`);
  return e[2];
}
export function estado(chave, rotulo) {
  const e = ESTADOS[chave];
  if (!e) throw new Error(`Estado desconhecido: ${chave}`);
  return `<span class="etiqueta tom-${e[1]}">${ic(e[0], 16)}${rotulo || e[2]}</span>`;
}

// EtiquetaPrioridade (6:714): código, nome e barras cheias (4, 3, 2, 1).
const PRIORIDADES = { p1: ['P1 Crítica', 4, 'prioridade--p1'], p2: ['P2 Alta', 3, 'tom-critico'], p3: ['P3 Média', 2, 'tom-alerta'], p4: ['P4 Baixa', 1, 'tom-neutro'] };
export function prioridade(p, attrs = '') {
  const [rotulo, cheias, tom] = PRIORIDADES[p];
  const barras = [1, 2, 3, 4].map((i) => `<i${i <= cheias ? ' class="cheia"' : ''}></i>`).join('');
  const miolo = `<span class="barras" aria-hidden="true">${barras}</span>${rotulo}`;
  if (attrs) return `<a class="etiqueta prioridade ${tom}" ${attrs}>${miolo}</a>`;
  return `<span class="etiqueta prioridade ${tom}">${miolo}</span>`;
}

// IndicadorSLA compacto (6:783).
const SLA = { 'no-prazo': ['clock', 'sucesso'], 'em-risco': ['hourglass', 'alerta'], violado: ['triangle-alert', 'critico'], pausado: ['circle-pause', 'neutro tracejado'], 'sem-prazo': ['circle-dashed', 'neutro tracejado'] };
export function sla(est, texto) {
  const [icone, tom] = SLA[est];
  return `<span class="etiqueta ${tom.split(' ').map((t, i) => (i === 0 ? 'tom-' + t : t)).join(' ')}">${ic(icone, 16)}${texto}</span>`;
}

// IndicadorSLA detalhado: titulo ("Resolução: Em risco"), meta, progresso (0 a 100) e texto.
export function slaDetalhado(est, titulo, meta, progresso, texto) {
  const [icone, tom] = SLA[est];
  const t = tom.split(' ')[0];
  const cheios = Math.round(progresso / 10);
  const seg = Array.from({ length: 10 }, (_, i) => `<i${i < cheios ? ` class="s-${t}"` : ''}></i>`).join('');
  return `<div class="sla-detalhado">
    <div class="lin g-2"><span class="lin g-2 t-rotulo-m c-${t}">${ic(icone, 16)}${titulo}</span><span class="t-legenda c-secundario">${meta}</span></div>
    <div class="sla-barra${est === 'pausado' ? ' sla-barra--pausado' : ''}" role="img" aria-label="${progresso}% do prazo consumido">${seg}</div>
    <p class="t-legenda c-secundario">${texto}</p>
  </div>`;
}

export function faixa(tom, icone, texto, { acao = '', fechar = false } = {}) {
  return `<div class="faixa tom-${tom}" role="${tom === 'critico' ? 'alert' : 'status'}">${ic(icone, 20)}<div class="lin quebra g-3 cresce"><p class="t-corpo-m cresce" style="min-width:200px">${texto}</p>${acao}</div>${fechar ? `<button type="button" class="fechar" aria-label="Fechar aviso">${ic('x', 20)}</button>` : ''}</div>`;
}

export function migalhas(itens) {
  const lis = itens.map((it, i) => {
    const ultimo = i === itens.length - 1;
    if (ultimo) return `<li><span aria-current="page" class="${it.mono ? 't-mono-m' : 't-corpo-m'} c-primario">${it.t}</span></li>`;
    return `<li><a ${it.href || 'href="#"'} class="t-corpo-m">${ic('chevron-left', 16, 'volta')}${it.t}</a>${ic('chevron-right', 16)}</li>`;
  });
  return `<nav class="migalhas" aria-label="Você está em"><ol>${lis.join('')}</ol></nav>`;
}

/** Abas que levam a outros quadros (Aba, PADRAO-03): role tab com setas, ver prototipo.js. */
export function abas(rotulo, itens, idPainel = 'painel') {
  const as = itens.map((it) => {
    const sel = !!it.atual;
    const cont = it.n !== undefined ? `<span class="contador">${it.n}</span>` : '';
    const href = it.href || 'href="#"';
    // A aba atual só ganha destino quando o quadro do Figma liga a própria aba a outro quadro
    // (it.ligada: aviso sobre o detalhe, que volta ao detalhe pela aba Atividade).
    return `<a role="tab" class="aba" id="aba-${it.id}" aria-selected="${sel}" aria-controls="${idPainel}" tabindex="${sel ? 0 : -1}" ${sel && !it.ligada ? '' : href}>${it.t}${cont}</a>`;
  });
  return `<div class="abas" role="tablist" aria-label="${rotulo}">${as.join('')}</div>`;
}

// ---------- Cascas de página ----------

export function documento({ titulo, corpo, no, tela, raizRel = '..', classeCorpo = '' }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo} | FeedSM (protótipo)</title>
<link rel="icon" href="${raizRel}/assets/marca/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${raizRel}/assets/tema.css">
<link rel="stylesheet" href="${raizRel}/assets/feedsm.css">
<script src="${raizRel}/assets/prototipo.js"></script>
</head>
<body${classeCorpo ? ` class="${classeCorpo}"` : ''} data-no="${no}" data-tela="${tela}">
${corpo}
</body>
</html>
`;
}

/** Cabeçalho do portal. `carrinho: 0` esconde o crachá, como a propriedade `com-contagem` desligada (P-123). */
export function cabecalhoPortal({ atual = 'nenhum', carrinho = 2, links = {}, pessoa = ['CM', 'Carla Mendes'] } = {}) {
  const nav = [
    ['catalogo', 'Catálogo', links.catalogo],
    ['conhecimento', 'Conhecimento', links.conhecimento],
    ['solicitacoes', 'Minhas solicitações', links.solicitacoes],
  ].map(([k, t, h]) => `<li><a ${h || 'href="#"'}${atual === k ? ' aria-current="page"' : ''}>${t}</a></li>`).join('');
  return `<header class="cabecalho-portal">
  <button type="button" class="botao-icone so-movel" data-menu aria-expanded="false" aria-controls="nav-portal" aria-label="Menu">${ic('menu', 24)}</button>
  <!-- Nome da marca por extenso só para o leitor; o logotipo e as iniciais "SM" são decorativos (WCAG 2.5.3). -->
  <a class="marca" href="#"><span class="visualmente-oculto">FeedSM, Central de TI: início</span>
    <span class="marca-completa" aria-hidden="true"><img src="../assets/marca/logotipo-horizontal.svg" width="101" height="24" alt="" class="logo-claro"><img src="../assets/marca/logotipo-horizontal-negativo.svg" width="101" height="24" alt="" class="logo-escuro"></span>
    <span class="marca-compacta" aria-hidden="true"><img src="../assets/marca/simbolo.svg" width="24" height="24" alt="" class="logo-claro"><img src="../assets/marca/simbolo-negativo.svg" width="24" height="24" alt="" class="logo-escuro"><span class="t-rotulo-m">SM</span></span>
    <span class="separador" aria-hidden="true"></span><span class="t-rotulo-m c-secundario nome-portal" aria-hidden="true">Central de TI</span>
  </a>
  <nav id="nav-portal" aria-label="Principal"><ul>${nav}</ul></nav>
  <div class="busca-area" role="search" aria-label="Buscar no portal"><label class="visualmente-oculto" for="busca-portal">Buscar no portal</label>
    <div class="controle busca">${ic('search', 20, 'c-secundario')}<input id="busca-portal" class="cresce campo-embutido" placeholder="Busque um serviço ou artigo"></div></div>
  <div class="acoes">
    <a class="botao-icone so-movel" href="#" aria-label="Buscar no portal">${ic('search', 20)}</a>
    <a class="botao-icone" href="#" style="width:auto;gap:4px;padding:0 8px" aria-label="${carrinho ? `Carrinho, ${carrinho} ${carrinho === 1 ? 'linha' : 'linhas'}` : 'Carrinho, vazio'}">${ic('shopping-cart', 20)}${carrinho ? `<span class="contagem" aria-hidden="true">${carrinho}</span>` : ''}</a>
    <a class="botao-icone" href="#" aria-label="Feed pessoal, há novidade">${ic('bell', 20)}<span class="ponto-novidade" aria-hidden="true"></span></a>
    <button type="button" class="botao-icone" style="width:32px;height:32px;border-radius:9999px"><span class="visualmente-oculto">Perfil de ${pessoa[1]}</span>${avatar(pessoa[0], 'm')}</button>
  </div>
</header>`;
}

export function rodapePortal() {
  return `<footer class="rodape-portal"><p class="t-legenda c-secundario">Central de TI, Aurora Alimentos</p><a class="t-legenda c-link sublinhado" href="#">Política de privacidade</a></footer>`;
}

/** Página do portal do usuário (CabecalhoPortal + conteúdo + rodapé). */
export function paginaPortal({ no, tela, titulo, atual, carrinho, links, conteudo, rodape = true, depois = '', pessoa }) {
  const corpo = `<a class="ir-para-conteudo" href="#conteudo">Ir para o conteúdo</a>
<div class="quadro">
${cabecalhoPortal({ atual, carrinho, links, pessoa })}
<main id="conteudo" tabindex="-1" class="conteudo-portal">
${conteudo}
</main>
${rodape ? rodapePortal() : ''}
</div>
${depois}`;
  return documento({ titulo, corpo, no, tela });
}

// Itens da NavLateral do atendimento (TELA-100, 43:3109).
const NAV_ATENDIMENTO = [
  ['atendimento', 'Atendimento', 'inbox'], ['filas', 'Filas', 'list', '34'], ['kanban', 'Kanban', 'square-kanban'],
  ['aprovacoes', 'Aprovações', 'user-check', '3'], ['mudancas', 'Mudanças', 'git-compare-arrows'], ['conhecimento', 'Conhecimento', 'book-open'],
  ['relatorios', 'Relatórios', 'chart-column'],
];
// Na NavLateral recolhida da administração aparece também o item Administração (wrench).
const NAV_RECOLHIDA = [...NAV_ATENDIMENTO, ['administracao', 'Administração', 'wrench']];

// NavLateral recolhida (64 px): símbolo, sigla do grupo, ícones com nome acessível e
// avatar. Usada na administração (TELA-200 a TELA-245).
function navRecolhida({ atual, grupo = 'N1', pessoa = ['MO', 'Marcos Oliveira'], links = {} }) {
  const lis = NAV_RECOLHIDA.map(([k, t, icone]) => `<li><a class="item-nav" ${links[k] || 'href="#"'} aria-label="${t}" title="${t}"${atual === k ? ' aria-current="page"' : ''}>${ic(icone, 20)}</a></li>`).join('');
  return `<nav id="nav-principal" class="nav-lateral nav-lateral--recolhida" aria-label="Navegação principal">
  <div class="lin centro" style="height:40px"><img src="../assets/marca/simbolo-negativo.svg" width="28" height="28" alt="FeedSM"></div>
  <button type="button" class="grupo t-rotulo-p" aria-label="Grupo atual: ${grupo}. Trocar de grupo">${grupo}</button>
  <ul>${lis}</ul>
  <div class="pe">${avatar(pessoa[0], 'm')}<span class="visualmente-oculto">${pessoa[1]}</span></div>
</nav>`;
}
// Sigla do grupo na NavLateral recolhida de 1024 a 1279 px: a última palavra, se tiver
// número ("Service Desk N1" vira "N1"); senão, as iniciais ("Acessos e Identidade" vira "AI").
function sigla(grupo) {
  const palavras = grupo.split(' ');
  const ultima = palavras[palavras.length - 1];
  if (/\d/.test(ultima)) return ultima;
  const iniciais = palavras.filter((p) => p.length > 2).map((p) => p[0].toUpperCase()).join('');
  return iniciais.length > 1 ? iniciais.slice(0, 3) : grupo.slice(0, 3).toUpperCase();
}
export function navLateral({ atual, itens = NAV_ATENDIMENTO, grupo = 'Service Desk N1', pessoa = ['RS', 'Rafael Souza', 'Agente'], links = {}, recolhida = false }) {
  if (recolhida) return navRecolhida({ atual, links, ...(pessoa[0] === 'RS' ? {} : { pessoa }) });
  const lis = itens.map(([k, t, icone, n]) => `<li><a class="item-nav" ${links[k] || 'href="#"'}${atual === k ? ' aria-current="page"' : ''}>${ic(icone, 20)}<span>${t}</span>${n ? `<span class="contador-nav">${n}</span>` : ''}</a></li>`).join('');
  return `<nav id="nav-principal" class="nav-lateral" aria-label="Navegação do atendimento">
  <div class="lin" style="padding:4px 8px;height:40px"><img src="../assets/marca/logotipo-horizontal-negativo.svg" width="101" height="24" alt="FeedSM"></div>
  ${grupo ? `<button type="button" class="grupo t-rotulo-m" data-sigla="${sigla(grupo)}" aria-label="Grupo atual: ${grupo}. Trocar de grupo"><span class="cresce" style="text-align:left">${grupo}</span>${ic('chevrons-up-down', 16)}</button>` : ''}
  <ul>${lis}</ul>
  <div class="pe">${avatar(pessoa[0], 'm')}<div class="col cresce"><span class="t-rotulo-m c-sobre-marca">${pessoa[1]}</span><span class="t-legenda c-sobre-marca-2">${pessoa[2]}</span></div><a href="#" class="c-sobre-marca-2" aria-label="Configurações" style="display:inline-flex">${ic('settings', 20)}</a></div>
</nav>`;
}

export function barraSuperior({ novo = true, sino = '3' } = {}) {
  return `<header class="barra-superior">
  <div class="busca" role="search">${ic('search', 16)}<label class="visualmente-oculto" for="busca-global">Buscar registros, pessoas e artigos</label><input id="busca-global" class="cresce t-corpo-m campo-embutido" placeholder="Buscar registros, pessoas e artigos"><kbd class="tecla">Ctrl K</kbd></div>
  <span class="cresce"></span>
  ${novo ? `${botao('Novo incidente', { tipo: 'primario', icone: 'plus', compacto: true })}<kbd class="tecla" aria-label="Atalho N">N</kbd>` : ''}
  <a class="botao-icone botao-icone--32" href="#" aria-label="Ajuda">${ic('circle-help', 20)}</a>
  <a class="botao-icone botao-icone--32" href="#" aria-label="Notificações, ${sino} novas">${ic('bell', 20)}<span class="contador-sino" aria-hidden="true">${sino}</span></a>
</header>`;
}

/**
 * Barra do aplicativo abaixo de 768 px (quadros de 360 do Figma): menu, título da
 * página, busca, novo registro e notificações. A NavLateral abre pelo menu.
 */
export function barraMovel({ titulo, sino = '3' } = {}) {
  return `<header class="barra-movel">
  <button type="button" class="botao-icone" data-menu aria-expanded="false" aria-controls="nav-principal" aria-label="Menu">${ic('menu', 24)}</button>
  <p class="t-titulo-4 cresce truncar">${titulo}</p>
  <a class="botao-icone" href="#" aria-label="Buscar registros, pessoas e artigos">${ic('search', 24)}</a>
  <a class="botao-icone" href="#" aria-label="Novo incidente">${ic('plus', 24)}</a>
  <a class="botao-icone" href="#" aria-label="Notificações, ${sino} novas">${ic('bell', 24)}<span class="contador-sino" aria-hidden="true">${sino}</span></a>
</header>`;
}

/** Página do atendimento ou da administração: NavLateral + BarraSuperior + conteúdo. */
export function paginaApp({ no, tela, titulo, tituloMovel, nav, barra = {}, conteudo, depois = '', classeConteudo = 'conteudo-app' }) {
  const corpo = `<a class="ir-para-conteudo" href="#conteudo">Ir para o conteúdo</a>
<div class="app quadro">
${navLateral(nav)}
<div class="area">
${barraMovel({ titulo: tituloMovel || titulo, sino: barra.sino })}
${barraSuperior(barra)}
<main id="conteudo" tabindex="-1" class="${classeConteudo}">
${conteudo}
</main>
</div>
</div>
${depois}`;
  return documento({ titulo, corpo, no, tela });
}

/** Diálogo modal (Modal, 10:893) aberto sobre o quadro; Esc leva ao destino de "voltar". */
export function modal({ id = 'dialogo', titulo, corpo, rodape, largura = '', voltar, fecharAttrs, classeTitulo = 't-titulo-4', rodapeRebaixado = false }) {
  return `<dialog class="modal${largura ? ' modal--' + largura : ''}" id="${id}" aria-labelledby="${id}-titulo" data-abrir data-voltar="${voltar || ''}">
  <div class="modal-cabecalho"><h2 id="${id}-titulo" class="${classeTitulo} cresce">${titulo}</h2>${fecharAttrs ? `<a class="botao-icone botao-icone--32" ${fecharAttrs} aria-label="Fechar">${ic('x', 20)}</a>` : ''}</div>
  <div class="modal-corpo">${corpo}</div>
  ${rodape ? `<div class="modal-rodape"${rodapeRebaixado ? ' style="background:var(--superficie-rebaixada)"' : ''}>${rodape}</div>` : ''}
</dialog>`;
}

