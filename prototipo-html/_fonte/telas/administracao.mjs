// Página 07 do Figma: administração (TELA-200, TELA-226 a TELA-229 e TELA-245).
// Fluxo J-04: do painel à nova origem de integração, ao token, ao teste e às entregas.
import { QUADROS } from '../mapa.mjs';
import { ic, ir, para, botao, faixa, migalhas, prioridade, abas, modal, documento, navLateral, barraSuperior, barraMovel } from '../base.mjs';

const GRUPOS = [
  ['Início', ['Visão geral', 'Checklist de go-live']],
  ['Pessoas e acessos', ['Usuários', 'Estrutura organizacional', 'Grupos', 'Papéis e permissões', 'Autenticação']],
  ['Catálogo e portais', ['Portais', 'Catálogo', 'Modelos de tarefas', 'Marca']],
  ['Processo', ['SLA', 'Calendários', 'Prioridade', 'Categorias', 'Serviços', 'Estados e motivos', 'Kanban']],
  ['Comunicação', ['Notificações', 'Integrações', 'Chaves de API']],
  ['Conformidade', ['Auditoria', 'Privacidade e retenção']],
  ['Instalação', ['Parâmetros', 'Modo demonstração', 'Saúde técnica']],
];
const LINKS_SUB = { 'Visão geral': para('72:14356'), 'Integrações': ir('83:11742') };

function subNav(atual) {
  const grupos = GRUPOS.map(([g, itens], i) => `<div class="col g-0-5"><h3 class="t-rotulo-p c-secundario" id="sub-${i}">${g}</h3><ul aria-labelledby="sub-${i}">${itens.map((t) => `<li><a class="item-sub-nav" ${LINKS_SUB[t] || 'href="#"'}${t === atual ? ' aria-current="page"' : ''}>${t}</a></li>`).join('')}</ul></div>`).join('');
  // Abaixo de 768 px a SubNav vira o seletor "Seção da administração" (quadros de 360).
  const opcoes = GRUPOS.map(([g, itens]) => `<optgroup label="${g}">${itens.map((t) => `<option${t === atual ? ' selected' : ''}${LINKS_SUB[t] ? ` data-href="${LINKS_SUB[t].match(/href="([^"]+)"/)[1]}"` : ''}>${t}</option>`).join('')}</optgroup>`).join('');
  return `<nav class="secao-movel campo" aria-label="Seções da administração"><label class="t-rotulo-m" for="secao-admin">Seção da administração</label><select id="secao-admin" class="controle" data-navegar>${opcoes}</select></nav>
<nav class="sub-nav" aria-labelledby="titulo-admin"><h2 id="titulo-admin" class="t-titulo-4">Administração</h2>${grupos}</nav>`;
}

// Abaixo de 768 px cada linha das tabelas vira um cartão (quadros de 360): cada célula
// leva o rótulo da coluna em data-rotulo, que o CSS mostra antes do valor.
function rotularTabelas(html) {
  return html.replace(/<table class="tabela-admin">[\s\S]*?<\/table>/g, (tabela) => {
    const rotulos = [...tabela.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    return tabela.replace(/<tr>([\s\S]*?)<\/tr>/g, (linha, miolo) => {
      let i = 0;
      return `<tr>${miolo.replace(/<td(?=[\s>])(?! class="celula-cartao")/g, () => `<td data-rotulo="${rotulos[i++] || ''}"`)}</tr>`;
    });
  });
}

function paginaAdmin({ no, tela, nome }, opcoes) {
  return paginaAdminBruta({ no, tela, nome }, { ...opcoes, conteudo: rotularTabelas(opcoes.conteudo), depois: rotularTabelas(opcoes.depois || '') });
}
function paginaAdminBruta({ no, tela, nome }, { atual, conteudo, depois = '', inerte = false }) {
  const corpo = `<a class="ir-para-conteudo" href="#conteudo">Ir para o conteúdo</a>
<div class="app quadro"${inerte ? ' inert' : ''}>
${navLateral({ atual: 'administracao', recolhida: true, pessoa: ['MO', 'Marcos Oliveira'] })}
<div class="area">
${barraMovel({ titulo: 'Administração' })}
${barraSuperior()}
<div class="corpo-admin">
${subNav(atual)}
<main id="conteudo" tabindex="-1" class="conteudo-admin">
${conteudo}
</main>
</div>
</div>
</div>
${depois}`;
  return documento({ titulo: nome, corpo, no, tela });
}

const c = (rotulo, opcoes = {}) => botao(rotulo, { compacto: true, ...opcoes });
const selo = (tom, icone, texto) => `<span class="selo tom-${tom}">${ic(icone, 14)}${texto}</span>`;
const cartao = (titulo, desc, miolo, extra = '') => `<section class="cartao col g-4 p-3"${extra}><div class="col g-1"><h2 class="t-titulo-4">${titulo}</h2>${desc ? `<p class="t-corpo-m c-secundario">${desc}</p>` : ''}</div>${miolo}</section>`;
const leitura = (r, v) => `<div class="campo-leitura"><dt class="t-rotulo-p c-secundario">${r}</dt><dd class="t-corpo-m">${v}</dd></div>`;
const bloco = (rotulo, codigo, { segredo = false } = {}) => `<div class="bloco-codigo${segredo ? ' bloco-codigo--segredo' : ''}">${segredo ? `<p class="lin g-2 t-rotulo-p c-alerta">${ic('triangle-alert', 16)}Copie agora. Este valor não aparece de novo depois que você sair desta tela.</p>` : ''}<div class="lin g-2 entre"><span class="t-rotulo-p c-secundario">${rotulo}</span>${c('Copiar', { tipo: 'terciario', icone: 'copy' })}</div><pre>${codigo}</pre></div>`;
const cabecalho = (titulo, desc, acoes) => `<div class="lin g-3"><div class="col g-1 cresce"><h1 class="t-titulo-2">${titulo}</h1><p class="t-corpo-m c-secundario">${desc}</p></div>${acoes ? `<div class="lin g-2">${acoes}</div>` : ''}</div>`;

// TELA-200 Painel de administração (72:14356).
function tela200(q) {
  const ind = (r, v, l, alerta) => `<div class="cartao col g-1 p-3" style="flex:1 1 0;border-radius:var(--radius-m)${alerta ? ';border-left:3px solid var(--estado-alerta-solido)' : ''}"><p class="lin g-2 t-corpo-m c-secundario">${alerta ? ic('triangle-alert', 16, 'class="c-alerta"') : ''}${r}</p><p class="t-titulo-1">${v}</p><p class="t-legenda ${alerta ? 'c-alerta' : 'c-secundario'}">${l}</p></div>`;
  const pend = [['MFA obrigatório para administradores', 'Autenticação', 'alerta'], ['Restauração de backup ensaiada', 'Checklist de go-live', 'neutro'], ['Domínio do remetente de e-mail verificado', 'Marca', 'neutro'], ['Chave de API expira em 14 dias: Script de inventário', 'Chaves de API', 'alerta']];
  const alt = [['Hoje, 14:09', 'Marcos Oliveira criou a origem de integração Alertmanager produção'], ['Hoje, 10:05', 'Marcos Oliveira mudou o nível do grupo Redes em INC para Ler todos do tipo'], ['Ontem, 17:31', 'Renata Farias publicou a versão 4 do formulário de Notebook padrão'], ['Ontem, 09:12', 'Marcos Oliveira revogou a chave de API Teste de carga'], ['03/12, 15:48', 'Renata Farias convidou 12 pessoas por importação CSV']];
  const conteudo = `
${cabecalho('Administração', 'Aurora Alimentos. FeedSM 1.0.3, instalada em 12/10/2026.', c('Ver checklist de go-live', { tipo: 'secundario' }))}
${faixa('alerta', 'triangle-alert', 'MFA desligado para administradores. Recomendamos ligar. 1 de 2 administradores não tem fator cadastrado.', { acao: '<a class="link t-corpo-m-forte" href="#">Configurar MFA</a>', fechar: true })}
<div class="lin-topo g-4">${ind('Usuários ativos', '812', '7 convites aguardando aceite')}${ind('Pessoas que atendem', '25', 'em 9 grupos de atendimento')}${ind('Itens de catálogo publicados', '46', 'em 2 portais')}${ind('Integrações com falha', '1', 'Sistema de RH: webhook desativado por falhas', true)}</div>
<div class="lin-topo g-4">
  ${cartao('Falta configurar', 'O que impede declarar a instalação em produção. 6 de 10 itens do checklist estão concluídos.', `<ul>${pend.map(([t, l, tom], i) => `<li class="lin g-3 ${i < 3 ? 'divisor-b' : ''}" style="padding-block:8px"><div class="col g-0-5 cresce"><a class="link t-corpo-m" href="#">${t}</a><span class="t-legenda c-secundario">${l}</span></div>${tom === 'alerta' ? selo('alerta', 'triangle-alert', 'Pendente') : selo('neutro', 'circle', 'A confirmar')}</li>`).join('')}</ul><a class="link t-corpo-m" href="#">Abrir o checklist de go-live</a>`, ' style="flex:1 1 0"')}
  ${cartao('Alterações recentes', 'Últimas gravações de configuração. A lista completa está na auditoria.', `<ul>${alt.map(([d, t], i) => `<li class="lin-topo g-3 ${i < 4 ? 'divisor-b' : ''}" style="padding-block:8px"><span class="t-legenda c-secundario nao-encolhe" style="width:72px">${d}</span><span class="t-corpo-m">${t}</span></li>`).join('')}</ul><a class="link t-corpo-m" href="#">Ver a trilha de auditoria</a>`, ' style="flex:1 1 0"')}
</div>
${cartao('Atalhos', 'Tarefas mais comuns de quem administra.', `<div class="lin quebra g-2">${c('Convidar usuário', { tipo: 'secundario', icone: 'plus' })}${c('Novo item de catálogo', { tipo: 'secundario', icone: 'plus' })}${c('Nova origem de integração', { tipo: 'secundario', icone: 'plug', href: ir('83:12823') })}${c('Ver saúde técnica', { tipo: 'terciario', icone: 'activity' })}</div>`)}`;
  return paginaAdmin(q, { atual: 'Visão geral', conteudo });
}

// TELA-226 Integrações (83:11742).
function tela226(q) {
  const origens = [
    ['Alertmanager produção', 'Prometheus Alertmanager', 'Monitoramento e NOC', '38 recebidas, 0 recusadas', 'hoje, 14:07', selo('sucesso', 'circle-check', 'Ativa'), ir('126:22258')],
    ['Grafana bancos de dados', 'Grafana', 'Banco de Dados', '6 recebidas, 0 recusadas', 'hoje, 11:02', selo('sucesso', 'circle-check', 'Ativa')],
    ['Caixa suporte&#64;aurora.example', 'E-mail', 'Service Desk N1', '41 recebidas, 2 recusadas', 'hoje, 14:10', selo('sucesso', 'circle-check', 'Ativa')],
    ['Zabbix legado', 'Webhook genérico', 'Infraestrutura', '0 recebidas', '12/11/2026', selo('neutro', 'circle', 'Desativada')],
  ];
  const conteudo = `
${cabecalho('Integrações', 'Receba alertas de monitoramento, avise canais de conversa e envie eventos para outros sistemas.', c('Nova origem', { tipo: 'primario', icone: 'plus', href: ir('83:12823') }))}
${cartao('Origens de entrada', 'Criam e atualizam incidentes a partir de outros sistemas.', `<table class="tabela-admin"><thead><tr><th scope="col" style="width:228px">Origem</th><th scope="col" style="width:170px">Tipo</th><th scope="col" style="width:150px">Grupo de destino</th><th scope="col" style="width:130px">Últimas 24 h</th><th scope="col" style="width:110px">Última entrega</th><th scope="col">Situação</th></tr></thead><tbody>${origens.map(([o, t, g, u, d, s, h]) => `<tr><td><a class="link" ${h || 'href="#"'}>${o}</a></td><td>${t}</td><td>${g}</td><td>${u}</td><td>${d}</td><td>${s}</td></tr>`).join('')}</tbody></table>`)}
<div class="lin-topo g-4">
  ${cartao('Slack', 'Avisos nos canais dos grupos e aprovação por botão.', `<p class="lin g-2">${selo('sucesso', 'circle-check', 'Conectado')}<span class="t-corpo-m c-secundario">Workspace aurora-alimentos, 6 canais</span></p><a class="link t-corpo-m" href="#">Configurar Slack</a>`, ' style="flex:1 1 0"')}
  ${cartao('Microsoft Teams', 'Avisos por canal. Os botões abrem o FeedSM.', `<p class="lin g-2">${selo('sucesso', 'circle-check', '3 canais')}<span class="t-corpo-m c-secundario">Último envio hoje, 13:48</span></p><a class="link t-corpo-m" href="#">Configurar Teams</a>`, ' style="flex:1 1 0"')}
</div>
${cartao('Webhooks de saída', 'Enviam eventos do FeedSM para outros sistemas.', `<div class="lin">${c('Novo webhook', { tipo: 'secundario', icone: 'plus' })}</div><table class="tabela-admin"><thead><tr><th scope="col" style="width:316px">Destino</th><th scope="col" style="width:240px">Eventos</th><th scope="col" style="width:170px">Últimas 24 h</th><th scope="col">Situação</th></tr></thead><tbody>
<tr><td><div class="col g-0-5"><a class="link" href="#">Painel de BI</a><span class="t-mono-p c-secundario">https://bi.aurora.example/hooks/feedsm</span></div></td><td>incidente.criado e mais 3</td><td>212 entregues, 0 falhas</td><td>${selo('sucesso', 'circle-check', 'Ativa')}</td></tr>
<tr><td><div class="col g-0-5"><a class="link" href="#">Sistema de RH</a><span class="t-mono-p c-secundario">https://rh.aurora.example/api/eventos</span></div></td><td>requisicao.criada e mais 1</td><td>0 entregues, 10 falhas</td><td>${selo('critico', 'circle-x', 'Desativada por falhas')}</td></tr>
</tbody></table>`)}`;
  return paginaAdmin(q, { atual: 'Integrações', conteudo });
}

// TELA-227 Nova origem de entrada (83:12823).
const sel = (id, rotulo, valor, largura) => `<div class="campo"${largura ? ` style="flex:1 1 0"` : ''}><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><select id="${id}" class="controle" style="height:32px;appearance:none"><option>${valor}</option></select>${ic('chevron-down', 20)}</div></div>`;
const combo = (id, rotulo, valor) => `<div class="campo" style="flex:1 1 0"><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);display:inline-flex;color:var(--texto-secundario)">${ic('search', 20)}</span><input id="${id}" class="controle" role="combobox" aria-expanded="false" style="height:32px;padding-left:40px" value="${valor}">${ic('chevron-down', 20)}</div></div>`;
const caixa = (rotulo, marcado, ajuda) => `<div class="col g-0-5"><label class="caixa t-corpo-m" style="min-height:32px"><input type="checkbox"${marcado ? ' checked' : ''}>${rotulo}</label>${ajuda ? `<p class="t-legenda c-secundario" style="padding-left:32px">${ajuda}</p>` : ''}</div>`;
function tela227(q) {
  const pre = [['Prometheus Alertmanager', 'Alertas agrupados, com abertura e resolução automáticas.', true], ['Grafana', 'Alertas do Grafana Alerting.'], ['Webhook genérico', 'Qualquer sistema que envie JSON por HTTPS.']];
  const conteudo = `
${migalhas([{ t: 'Administração', href: para('72:14356') }, { t: 'Integrações', href: para('83:11742') }, { t: 'Nova origem', mono: true }])}
${cabecalho('Nova origem de entrada', 'Escolha uma predefinição, confira o mapeamento e gere o token.')}
<form class="col g-4" style="width:840px" onsubmit="return false">
  <fieldset class="cartao col g-4 p-3"><legend class="t-titulo-4" style="float:left;width:100%">1. Predefinição</legend>
    <div class="lin-topo g-3">${pre.map(([t, d, m]) => `<label class="opcao-radio" style="flex:1 1 0"><span class="radio t-corpo-m" style="min-height:32px"><input type="radio" name="predefinicao"${m ? ' checked' : ''}>${t}</span><span class="t-legenda c-secundario">${d}</span></label>`).join('')}</div>
  </fieldset>
  <section class="cartao col g-4 p-3"><h2 class="t-titulo-4">2. Identificação e destino</h2>
    <div class="lin-topo g-4"><div class="campo" style="flex:1 1 0"><label class="campo-rotulo" for="nome">Nome</label><input id="nome" class="controle" style="height:32px" value="Alertmanager produção"></div>${combo('grupo', 'Grupo de destino', 'Monitoramento e NOC')}</div>
    <div class="lin-topo g-4">${combo('servico', 'Serviço afetado (padrão)', 'Definido pelo rótulo service do alerta')}${sel('solicitante', 'Solicitante dos incidentes', 'Monitoramento (usuário de sistema)', true)}</div>
  </section>
  ${cartao('3. Mapeamento', 'Vem pronto da predefinição. Ajuste se os rótulos dos seus alertas forem outros.', `<table class="tabela-admin"><thead><tr><th scope="col" style="width:220px">Rótulo severity do alerta</th><th scope="col">Impacto</th><th scope="col">Urgência</th><th scope="col" style="width:130px">Prioridade</th></tr></thead><tbody>
<tr><td class="t-mono-p c-secundario">critical</td><td>Alto</td><td>Alta</td><td>${prioridade('p1')}</td></tr>
<tr><td class="t-mono-p c-secundario">warning</td><td>Médio</td><td>Média</td><td>${prioridade('p3')}</td></tr>
<tr><td class="t-mono-p c-secundario">info</td><td class="c-secundario">Não cria incidente</td><td></td><td></td></tr></tbody></table>
<dl class="col g-4">${leitura('Título do incidente', '[severity] alertname em instance')}${leitura('Categoria', 'Vem do rótulo team do alerta. Sem rótulo, fica em Infraestrutura.')}</dl>`)}
  <fieldset class="cartao col g-4 p-3"><legend class="t-titulo-4" style="float:left;width:100%">4. Repetição e resolução</legend>
    ${caixa('Não abrir incidente repetido', true, 'Um alerta com a mesma impressão digital atualiza o incidente aberto em vez de criar outro.')}
    ${caixa('Resolver quando o alerta normalizar', true, 'Ao chegar o alerta com status resolved, o incidente vai para Resolvido com nota pública automática.')}
    ${caixa('Reabrir se o alerta voltar em até 30 minutos', true, 'Depois desse prazo, abre um incidente novo ligado ao anterior.')}
  </fieldset>
  ${cartao('5. Autenticação', 'O Alertmanager envia o token no cabeçalho Authorization.', `<dl class="col g-4">${leitura('Método', 'Token no cabeçalho (Authorization: Bearer)')}${leitura('Limites', '600 requisições por minuto, corpo de até 1 MB')}</dl>`)}
  <fieldset class="cartao col g-4 p-3"><legend class="t-titulo-4" style="float:left;width:100%">6. Conta de integração</legend>
    <p class="t-corpo-m c-secundario">A origem age como uma conta de integração. Ela só faz o que os escopos permitem, e uma pessoa responde por ela.</p>
    ${caixa('incidentes:escrever (abrir e atualizar incidentes)', true)}${caixa('incidentes:ler (consultar o estado do incidente aberto)', true)}${caixa('requisicoes:escrever (abrir requisições)', false)}
    ${sel('responsavel', 'Responsável humano', 'Rafael Souza (Monitoramento e NOC)')}
  </fieldset>
  <div class="lin g-2" style="padding-top:8px">${c('Criar origem e gerar token', { tipo: 'primario', href: ir('83:14333') })}${c('Cancelar', { tipo: 'terciario', href: ir('83:11742') })}</div>
</form>`;
  return paginaAdmin(q, { atual: 'Integrações', conteudo });
}

// Cabeçalho e abas comuns da origem Alertmanager produção (TELA-228, TELA-229, TELA-245).
const URL_ENTRADA = 'https://servicos.aurora.example/api/v1/webhooks/entrada/whk_3mF8qL2zT9';
function topoOrigem(aba) {
  return `${migalhas([{ t: 'Administração', href: para('72:14356') }, { t: 'Integrações', href: para('83:11742') }, { t: 'Alertmanager produção', mono: true }])}
${cabecalho('Alertmanager produção', 'Prometheus Alertmanager. Criada em 04/12/2026 por Marcos Oliveira.', `${selo('sucesso', 'circle-check', 'Ativa')}${c('Desativar', { tipo: 'secundario' })}`)}
${abas('Seções da origem', [{ id: 'configuracao', t: 'Configuração', atual: aba === 'configuracao', href: ir('83:14333') }, { id: 'testar', t: 'Testar payload', atual: aba === 'testar', href: ir('83:13367') }, { id: 'entregas', t: 'Entregas', atual: aba === 'entregas', href: ir('126:22258') }])}`;
}

// TELA-229 Configuração com o diálogo "Guarde o token agora" (83:14333).
function tela229(q) {
  const conteudo = `${topoOrigem('configuracao')}
<div class="col g-4" id="painel" role="tabpanel" aria-labelledby="aba-configuracao" style="width:840px">
  ${cartao('Endereço e token', '', `${bloco('URL de entrada', URL_ENTRADA)}<dl>${leitura('Token', 'Termina em 9fK2. Criado em 04/12/2026 14:09.')}</dl><div class="lin">${c('Gerar novo token', { tipo: 'secundario', icone: 'refresh-cw' })}</div>`)}
  ${cartao('Destino', '', `<dl class="col g-4">${leitura('Grupo de destino', 'Monitoramento e NOC')}${leitura('Solicitante dos incidentes', 'Monitoramento (usuário de sistema)')}</dl>`)}
</div>`;
  const dlg = modal({ id: 'token', titulo: 'Guarde o token agora', largura: 'larga', classeTitulo: 't-titulo-3', voltar: QUADROS['126:22258'].arquivo, fecharAttrs: ir('126:22258'),
    corpo: `${bloco('Token', 'fsm_whk_7Qp2Xv9LmT4cRd8NzK1bYh6Wg3Ja5Ue0sF9fK2', { segredo: true })}${bloco('URL de entrada', URL_ENTRADA)}${bloco('Trecho para o alertmanager.yml', `receivers:\n  - name: feedsm\n    webhook_configs:\n      - url: ${URL_ENTRADA}\n        send_resolved: true\n        http_config:\n          authorization:\n            credentials: &lt;token&gt;`)}${caixa('Copiei e guardei o token', true)}`,
    rodape: `${c('Testar um payload', { tipo: 'secundario', href: ir('83:13367') })}${c('Concluir', { tipo: 'primario', href: ir('126:22258') })}` });
  return paginaAdmin(q, { atual: 'Integrações', conteudo, depois: dlg, inerte: true });
}

// TELA-228 Testar payload (83:13367) e JSON inválido (83:14086).
const PAYLOAD = (virgula) => `{
  "status": "firing",
  "alerts": [{
    "labels": {
      "alertname": "PostgresReplicationLag",
      "severity": "critical"${virgula ? ',' : ''}
      "instance": "srv-db-02:9187",
      "team": "banco-de-dados"
    },
    "annotations": {
      "summary": "Réplica 45 s atrás do primário"
    },
    "fingerprint": "b7c1e2a94f3d0a11"
  }]
}`;
function tela228(erro) {
  return (q) => {
    const acoes = `<div class="lin g-2 quebra">${c('Testar payload', { tipo: 'primario', icone: 'circle-play' })}${c('Restaurar o exemplo', { tipo: 'terciario', icone: 'rotate-ccw', href: erro ? ir('83:13367') : '' })}</div>`;
    const esquerda = erro
      ? cartao('Payload de exemplo', 'Cole um alerta real ou use o exemplo da predefinição. O teste não cria nada.', `<div class="campo"><label class="campo-rotulo" for="json">JSON do alerta</label><textarea id="json" class="controle t-mono-p" style="height:328px" aria-invalid="true" aria-describedby="json-erro">${PAYLOAD(false)}</textarea><p class="erro-campo lin g-1" id="json-erro">${ic('circle-alert', 16)}JSON inválido na linha 6: falta uma vírgula depois de "critical".</p></div>${acoes}`)
      : cartao('Payload de exemplo', 'Cole um alerta real ou use o exemplo da predefinição. O teste não cria nada.', `${bloco('JSON do alerta', PAYLOAD(true))}${acoes}`);
    const direita = erro
      ? cartao('Incidente que seria criado', '', `<div class="estado-vazio"><span class="icone-vazio" style="background:var(--estado-critico-fundo);color:var(--estado-critico-texto)">${ic('circle-alert', 24)}</span><div class="col g-2"><p class="t-titulo-4">Não deu para ler o payload</p><p class="t-corpo-m c-secundario">Corrija o JSON ao lado e teste de novo. Nada foi criado.</p></div></div>`)
      : cartao('Incidente que seria criado', 'Resultado do teste das 14:11. Nada foi gravado.', `${faixa('sucesso', 'circle-check', 'Payload aceito. Com a origem ativa, este alerta abre um incidente P1.', { fechar: true })}
<div class="col g-4"><dl class="col g-4">${leitura('Título', '[critical] PostgresReplicationLag em srv-db-02:9187')}${leitura('Descrição', 'Réplica 45 s atrás do primário')}</dl>
<dl class="lin-topo g-4">${leitura('Impacto', 'Alto')}${leitura('Urgência', 'Alta')}<div class="campo-leitura"><dt class="t-rotulo-p c-secundario">Prioridade</dt><dd>${prioridade('p1')}</dd></div></dl>
<dl class="col g-4">${leitura('Grupo de atribuição', 'Banco de Dados (rótulo team: banco-de-dados)')}${leitura('Solicitante', 'Monitoramento (usuário de sistema)')}${leitura('SLA', 'Incidente P1: resposta em 15 min, resolução em 4 h corridas')}${leitura('Chave de repetição', 'am:b7c1e2a94f3d0a11')}</dl></div>
<p class="t-legenda c-secundario">Um segundo alerta com a mesma chave atualiza este incidente. O alerta com status resolved resolve o incidente.</p>`);
    const conteudo = `${topoOrigem('testar')}
<div class="lin-topo g-4" id="painel" role="tabpanel" aria-labelledby="aba-testar"><div style="flex:1 1 0;min-width:0">${esquerda}</div><div style="flex:1 1 0;min-width:0">${direita}</div></div>`;
    return paginaAdmin(q, { atual: 'Integrações', conteudo });
  };
}

// TELA-245 Entregas (126:22258), filtro de falhas (126:22742) e o payload de uma
// entrega que falhou (126:23044). A 360 (126:22630, PEND-098 e P-150), cada cartão tem o
// botão Ver payload na segunda linha, e o payload abre em tela cheia (216:24514); como
// no protótipo do Figma, os cinco levam ao mesmo quadro (o das 10:41).
function tela245(variante) {
  return (q) => {
    const linhas = [
      ['04/12 10:41', selo('critico', 'circle-x', 'Falhou'), '422', 'Nenhum', 'Mapeamento sem título', true],
      ['04/12 10:12', selo('sucesso', 'circle-check', 'Criado'), '201', 'INC0004531', 'Nenhum'],
      ['04/12 09:58', selo('informacao', 'info', 'Atualizado'), '200', 'INC0004531', 'Nenhum'],
      ['04/12 07:03', selo('critico', 'circle-x', 'Falhou'), '401', 'Nenhum', 'Token inválido ou revogado'],
      ['04/12 06:40', selo('neutro', 'circle', 'Duplicado'), '200', 'INC0004502', 'Mesmo identificador externo; nada criado'],
    ].filter((l) => variante !== 'falhas' || l[2].startsWith('4'));
    const conteudo = `${topoOrigem('entregas')}
<div class="col g-5" id="painel" role="tabpanel" aria-labelledby="aba-entregas">
<p class="t-corpo-m c-secundario">Últimas 50 entregas desta origem, guardadas por 7 dias. O corpo fica truncado em 64 KB e sem cabeçalhos de autenticação.</p>
<div class="lin g-3"><div style="width:220px">${sel('resultado', 'Resultado', variante === 'falhas' ? 'Falhas' : 'Todos')}</div><div style="width:220px">${sel('periodo', 'Período', variante === 'falhas' ? 'Últimas 24 horas' : 'Últimos 7 dias')}</div></div>
<table class="tabela-admin"><thead><tr><th scope="col" style="width:110px">Recebida</th><th scope="col" style="width:120px">Resultado</th><th scope="col" style="width:80px">Código</th><th scope="col" style="width:120px">Registro</th><th scope="col">Erro resumido</th><th scope="col" style="width:130px"><span class="visualmente-oculto">Ações</span></th></tr></thead><tbody>
${linhas.map(([d, s, cod, reg, e, alvo]) => `<tr><td class="celula-cartao"><div class="lin g-2"><p class="t-corpo-m-forte cresce">${d}, código ${cod}</p>${s}</div><div class="lin g-2"><p class="t-legenda c-secundario cresce">${reg === 'Nenhum' ? e : `${reg}. ${e}`}</p>${c('Ver payload', { tipo: 'terciario', href: ir('126:23044'), attrs: `aria-label="Ver payload de ${d}, código ${cod}"` })}</div></td><td class="t-mono-p">${d}</td><td>${s}</td><td class="t-mono-p">${cod}</td><td class="t-mono-p">${reg}</td><td>${e}</td><td>${c('Ver payload', { tipo: 'terciario', href: alvo ? ir('126:23044') : '', attrs: `aria-label="Ver payload de ${d}, código ${cod}"` })}</td></tr>`).join('')}
</tbody></table></div>`;
    const dlg = variante === 'payload' ? modal({ id: 'payload', titulo: 'Payload de 04/12 às 10:41', largura: 'payload', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: QUADROS['126:22258'].arquivo, fecharAttrs: ir('126:22258'),
      corpo: `${faixa('critico', 'circle-alert', 'Falhou com 422: mapeamento sem título. O campo commonAnnotations.summary veio vazio e a regra de título não tem valor padrão.')}${bloco('Corpo recebido (truncado em 64 KB)', '{"status":"firing","commonLabels":{"alertname":"DiscoCheio","instance":"db-02"},"commonAnnotations":{"summary":""}}')}<p class="t-legenda c-secundario">Cabeçalhos de autenticação não são guardados. Reprocessar usa o mapeamento atual da origem.</p>`,
      rodape: `${c('Fechar', { tipo: 'secundario', href: ir('126:22258') })}${c('Ajustar mapeamento', { tipo: 'secundario' })}${c('Reprocessar', { tipo: 'primario', icone: 'refresh-cw' })}` }) : '';
    return paginaAdmin(q, { atual: 'Integrações', conteudo, depois: dlg, inerte: variante === 'payload' });
  };
}

export const TELAS = {
  '72:14356': tela200,
  '83:11742': tela226,
  '83:12823': tela227,
  '83:13367': tela228(false),
  '83:14086': tela228(true),
  '83:14333': tela229,
  '126:22258': tela245('todas'),
  '126:22742': tela245('falhas'),
  '126:23044': tela245('payload'),
};
