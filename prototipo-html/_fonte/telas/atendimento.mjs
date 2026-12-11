// Página 06 do Figma: atendimento. Fluxo J-02 (Rafael atende o INC0004512 com tarefa
// para Redes): TELA-100, TELA-106 e os diálogos TELA-119, TELA-120, TELA-123 e TELA-132.
import { QUADROS } from '../mapa.mjs';
import { ic, ir, para, botao, botaoIcone, faixa, migalhas, avatar, estado, nomeEstado, prioridade, sla, slaDetalhado, abas, modal, paginaApp } from '../base.mjs';

const c = (rotulo, opcoes = {}) => botao(rotulo, { compacto: true, ...opcoes });
const leitura = (r, v) => `<div class="campo-leitura"><dt class="t-rotulo-p c-secundario">${r}</dt><dd class="t-corpo-m">${v}</dd></div>`;
const atividade = (texto, quando) => `<li class="item-atividade">${ic('circle-dot', 16, 'class="c-secundario"')}<span class="t-corpo-m c-secundario">${texto}</span><span class="t-legenda c-secundario">${quando}</span></li>`;
const JULIANA = ['JP', 'Juliana Prado', 'Coordenadora de grupo'];
// Título da barra do aplicativo abaixo de 768 px, lido dos quadros de 360 do Figma.
const TITULO_MOVEL = {
  'TELA-100': 'Visão geral', 'TELA-101': 'Fila do grupo', 'TELA-106': 'INC0004512', 'TELA-108': 'CHG0000412',
  'TELA-110': 'Calendário de mudanças', 'TELA-111': 'Aprovações', 'TELA-117': 'Registrar mudança',
  'TELA-119': 'INC0004512', 'TELA-120': 'INC0004512', 'TELA-123': 'INC0004512', 'TELA-132': 'INC0004512',
  'TELA-105': 'RITM0001311', 'TELA-109': 'SCTASK0002055',
};
function pagina(q, { nav = {}, conteudo, depois = '' }) {
  const html = paginaApp({ no: q.no, tela: q.tela, titulo: q.nome, tituloMovel: TITULO_MOVEL[q.tela], nav: { atual: 'filas', ...nav }, conteudo, depois });
  return depois ? html.replace('<div class="app quadro">', '<div class="app quadro" inert>') : html;
}

// Notas da linha do tempo.
function notaPublica(ini, nome, quando, texto) {
  return `<li><article class="nota"><div><div class="lin g-3">${avatar(ini, 'm')}<div class="col cresce"><span class="t-corpo-m-forte">${nome}</span><span class="t-legenda c-secundario">${quando}</span></div><span class="lin g-1 t-rotulo-p c-informacao">${ic('message-square', 16)}Nota pública</span></div><p class="t-corpo-m">${texto}</p></div></article></li>`;
}
function notaPrivada(ini, nome, quando, texto) {
  return `<li><article class="nota-privada"><p class="faixa-privada">${ic('lock', 16)}<span class="t-rotulo-m">Nota privada</span><span class="t-legenda">Só a equipe de atendimento vê. Não vai por e-mail nem aparece no portal.</span></p><div class="col g-3 p-4"><div class="lin g-3">${avatar(ini, 'm')}<div class="col"><span class="t-corpo-m-forte">${nome}</span><span class="t-legenda c-secundario">${quando}</span></div></div><p class="t-corpo-m">${texto}</p></div></article></li>`;
}
function editor(privada) {
  const seg = (rotulo, icone, sel, cls) => `<button type="button" class="segmento${sel ? ' ' + cls : ''}" aria-pressed="${sel}">${ic(icone, 16)}${rotulo}</button>`;
  return `<form class="editor-nota${privada ? ' editor-nota--privada' : ''}" onsubmit="return false">
  <div class="editor-topo" style="padding:8px"><div class="segmentado" role="group" aria-label="Visibilidade">${seg('Resposta ao solicitante', 'message-square', !privada, 'sel-publica')}${seg('Nota privada', 'lock', privada, 'sel-privada')}</div><p class="t-legenda ${privada ? 'c-privado' : 'c-secundario'} ajuda-editor" id="ed-ajuda">${privada ? `${ic('lock', 16, 'so-movel-texto')}<span>Só a equipe de atendimento vai ver.<span class="so-movel-texto"> Não vai por e-mail nem aparece no portal.</span></span>` : 'Carla Mendes e Bruno Tavares vão receber por e-mail.'}</p></div>
  <label class="visualmente-oculto" for="texto-nota">${privada ? 'Nota privada' : 'Resposta ao solicitante'}</label>
  <textarea id="texto-nota" aria-describedby="ed-ajuda" placeholder="${privada ? 'Escreva uma nota para a equipe.' : 'Escreva para a solicitante.'}"></textarea>
  <div class="editor-base">${ic('paperclip', 20, 'class="c-secundario"')}<span class="t-legenda c-terciario cresce atalho-editor">Ctrl + Enter envia</span>${privada ? c('Salvar nota privada', { tipo: 'secundario', href: ir('48:10324') }) : c('Enviar resposta para Carla Mendes e 1 pessoa em cópia', { tipo: 'primario', href: ir('142:57853') })}</div>
</form>`;
}

// TELA-106 Detalhe do incidente INC0004512. aba: atividade | tarefas | sla.
function corpo106({ aba, privada = true, resolver = ir('143:35810'), linksAbas = {}, ajustada = false, ligarAtual = false }) {
  const abasItens = [
    { id: 'detalhes', t: 'Detalhes' }, { id: 'tarefas', t: 'Tarefas', n: 1 }, { id: 'atividade', t: 'Atividade', n: 7 }, { id: 'vinculos', t: 'Vínculos', n: 3 },
    { id: 'aprovacoes', t: 'Aprovações' }, { id: 'sla', t: 'SLA' }, { id: 'historico', t: 'Histórico' },
  ].map((a) => ({ ...a, atual: a.id === aba, href: linksAbas[a.id], ligada: ligarAtual && a.id === aba }));
  let painel;
  if (aba === 'atividade') {
    painel = `${editor(privada)}
<div class="lin g-2"><h2 class="t-titulo-4">Linha do tempo</h2><p class="t-legenda c-secundario">Mais recentes primeiro. 2 respostas, 2 notas privadas e 3 eventos.</p></div>
<ol class="col g-4">
${notaPrivada('TA', 'Tiago Alves', 'Agente, Redes. Na tarefa ITASK0000733. 04/12/2026 às 13:40', 'Regra do firewall corrigida. Falta propagar o certificado novo para o grupo VENDAS-VPN, uns 20 minutos. Aviso quando terminar.')}
${atividade('SLA de resolução chegou a 75% do prazo. Rafael Souza e Juliana Prado foram avisados.', '04/12/2026 às 12:54')}
${atividade('Rafael Souza criou a tarefa ITASK0000733 para o grupo Redes.', '04/12/2026 às 12:05')}
${notaPublica('RS', 'Rafael Souza', 'Agente, Service Desk N1. 03/12/2026 às 17:31', 'Carla, encontramos uma falha no certificado da VPN que afeta todo o time de Vendas. Reinstalar o cliente não resolve. Estamos corrigindo e aviso por aqui assim que voltar.')}
${notaPrivada('RS', 'Rafael Souza', 'Agente, Service Desk N1. 03/12/2026 às 17:20', 'O log do concentrador mostra recusa de certificado para o grupo VENDAS-VPN desde as 15:58. Suspeita: certificado intermediário renovado na CHG0000398. Ver também o PRB0000087.')}
${atividade('Rafael Souza assumiu o incidente. SLA de resposta cumprido em 4 min.', '03/12/2026 às 16:58')}
${notaPublica('CM', 'Carla Mendes', 'Solicitante, Vendas. Por e-mail. 03/12/2026 às 16:54', 'Desde as 16h ninguém do time de Vendas consegue conectar na VPN. Aparece a mensagem Falha na autenticação. Somos 14 pessoas e temos fechamento de pedidos amanhã cedo.')}
</ol>`;
  } else if (aba === 'tarefas') {
    painel = `<div class="lin g-2"><p class="t-corpo-m c-secundario cresce">1 tarefa aberta, nenhuma concluída</p>${c('Ver no quadro', { tipo: 'terciario' })}${c('Criar tarefa', { tipo: 'secundario', icone: 'plus', href: ir('114:62023') })}</div>
<ul class="cartao-padrao" style="border-radius:0">${linhaTarefa()}</ul>
<p class="t-legenda c-secundario">Tarefas de incidente só aceitam notas privadas. A conversa com a solicitante fica neste incidente. As notas da tarefa aparecem na aba Atividade.</p>`;
  } else {
    const secao = (titulo, legenda, miolo) => `<section class="cartao-padrao col g-3 p-4" style="border-radius:var(--radius-g)"><div class="lin g-2"><h2 class="t-titulo-4">${titulo}</h2><p class="t-legenda c-secundario">${legenda}</p></div>${miolo}</section>`;
    painel = `${secao('Relógios deste incidente', 'Definição: Incidente P2. Calendário: Expediente padrão, de segunda a sexta, das 08:00 às 18:00', `<div class="lin-topo g-4"><div class="cresce">${slaDetalhado('no-prazo', 'Resposta: Cumprido', 'Meta: 30 min', 10, 'Respondido em 4 min, em 03/12/2026 às 16:58.')}</div><div class="cresce">${slaDetalhado('em-risco', 'Resolução: Em risco', 'Meta: 8 h úteis', 90, 'Vence em 42 min. Vence hoje às 14:54.')}</div></div>
<div class="col g-3"><dl class="lin-topo g-4">${leitura('Início da contagem', '03/12/2026 às 16:54')}${leitura('Pausas', 'Nenhuma')}${leitura('Tempo consumido', '7 h 18 min de 8 h úteis (91%)')}</dl><dl>${leitura('Por que esta definição', 'Aplicada por: tipo incidente e prioridade P2. Não há definição mais específica para o serviço VPN corporativa.')}</dl></div>`)}
${secao('Relógio da tarefa', 'O grupo Redes acompanha o prazo da tarefa, não o do incidente', slaDetalhado('no-prazo', 'ITASK0000733, resolução: No prazo', 'Meta: 4 h úteis', 50, 'Vence em 1 h 53 min. Vence hoje às 16:05.'))}
${secao('Alertas e escalonamento', '', `<ol>${atividade('75% do prazo de resolução: Rafael Souza e Juliana Prado foram avisados.', '04/12/2026 às 12:54')}${atividade('Aos 100%: aviso de violação para a coordenadora Juliana Prado. O incidente continua com Rafael Souza.', 'Previsto para as 14:54')}</ol>`)}`;
  }
  const resumo = `<aside class="cartao-padrao col g-3 p-4 resumo-registro" style="width:320px;flex:none;border-radius:var(--radius-g)" aria-labelledby="resumo-inc">
  <h2 id="resumo-inc" class="t-titulo-4">Resumo</h2>
  ${slaDetalhado('no-prazo', 'Resposta: Cumprido', 'Meta: 30 min', 10, 'Respondido em 4 min, em 03/12/2026 às 16:58.')}
  ${slaDetalhado('em-risco', 'Resolução: Em risco', 'Meta: 8 h úteis', 90, 'Vence em 42 min. Vence hoje às 14:54.')}
  <dl class="col g-3">${[['Solicitante', 'Carla Mendes, Vendas'], ['Em cópia', 'Bruno Tavares'], ['Serviço afetado', 'VPN corporativa'], ['Grupo', 'Service Desk N1'], ['Responsável', 'Rafael Souza'], ['Impacto', 'Médio: um time parado'], ['Urgência', 'Alta'], ['Canal', 'E-mail'], ['Aberto em', '03/12/2026 às 16:54']].map(([r, v]) => leitura(r, v).replace('class="campo-leitura"', ['Impacto', 'Urgência', 'Canal', 'Aberto em'].includes(r) ? 'class="campo-leitura some-estreito"' : 'class="campo-leitura"')).join('')}</dl>
</aside>`;
  return `
${migalhas([{ t: 'Atendimento', href: para('43:3109') }, { t: 'Incidentes', href: para('41:70') }, { t: 'INC0004512', mono: true }])}
<div class="lin-topo g-3">
  <div class="col g-1 cresce"><div class="lin g-2"><span class="t-mono-m c-secundario">INC0004512</span>${estado('em_atendimento')}${ajustada ? prioridade('p1') + '<span class="t-legenda c-secundario">P1, ajustada por Juliana Prado</span>' : prioridade('p2', aba === 'atividade' && privada ? ir('114:60706') : '')}</div><h1 class="t-titulo-3">VPN não conecta para o time de Vendas</h1></div>
  <div class="lin g-2">${c('Resolver', { tipo: 'primario', icone: 'check', href: resolver })}${c('Colocar em espera', { tipo: 'secundario', icone: 'circle-pause', href: aba === 'atividade' && privada ? ir('142:57853') : '' })}${c('Atribuir', { tipo: 'secundario', icone: 'user-check' })}${botaoIcone('ellipsis', 'Mais ações', { tam: 32 })}</div>
</div>
${abas('Seções do incidente', abasItens)}
<div class="lin-topo g-6"><div class="col g-4 cresce" id="painel" role="tabpanel" aria-labelledby="aba-${aba}" style="min-width:0">${painel}</div>${resumo}</div>`;
}

// LinhaTarefa (componente sem variante de foco no Figma, PEND-043).
function linhaTarefa() {
  return linhaTarefaAgente(['1', 'ITASK0000733', 'Verificar a regra de firewall da VPN', 'em_atendimento', 'no-prazo', 'Vence em 1 h 53 min', 'Redes', 'TA']).replace(' divisor-b', '');
}

const ABAS_DE = {
  '47:17896': { tarefas: ir('48:10324'), sla: ir('48:11288') },
  '47:18287': { tarefas: ir('48:10324') },
  '48:10324': { atividade: ir('47:18287'), sla: ir('48:11288') },
  '48:11288': { tarefas: ir('48:10324'), atividade: ir('47:17896') },
};
function tela106(aba, privada = true) {
  return (q) => pagina(q, { conteudo: corpo106({ aba, privada, linksAbas: ABAS_DE[q.no] || {}, resolver: q.no === '48:10324' ? ir('143:36260') : ir('143:35810') }) });
}

// Diálogos sobre o INC0004512 (aba Atividade ao fundo).
const ARQ = (no) => QUADROS[no].arquivo;
const sel = (id, rotulo, valor, { desab = false, erro = '' } = {}) => `<div class="campo"><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><select id="${id}" class="controle" style="appearance:none"${desab ? ' disabled' : ''}><option>${valor}</option></select>${ic('chevron-down', 20)}</div>${erro}</div>`;
const area = (id, rotulo, valor, ajuda, { erro = false, desab = false, placeholder = '' } = {}) => `<div class="campo"><label class="campo-rotulo" for="${id}">${rotulo}</label><textarea id="${id}" class="controle" style="height:112px"${erro ? ' aria-invalid="true"' : ''}${desab ? ' disabled' : ''}${placeholder ? ` placeholder="${placeholder}"` : ''} aria-describedby="${id}-ajuda">${valor}</textarea>${erro ? `<p class="erro-campo lin g-1" id="${id}-ajuda">${ic('circle-alert', 16)}${ajuda}</p>` : `<p class="ajuda" id="${id}-ajuda">${ajuda}</p>`}</div>`;
const radios = (nome, legenda, opcoes, marcada, oculta = false) => `<fieldset class="col g-2"><legend class="${oculta ? 'visualmente-oculto' : 'campo-rotulo'}">${legenda}</legend>${opcoes.map((o, i) => `<label class="radio t-corpo-m"><input type="radio" name="${nome}"${i === marcada ? ' checked' : ''}>${o}</label>`).join('')}</fieldset>`;
function dialogo(q, { id, titulo, corpo, rodape, nav, base = {} }) {
  const dlg = modal({ id, titulo, corpo, rodape, largura: 'media', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: ARQ('47:17896'), fecharAttrs: ir('47:17896') });
  return pagina(q, { nav, conteudo: corpo106({ aba: 'atividade', ...base }), depois: dlg });
}

// Toast de sucesso (componente Toast, tom=sucesso): no Figma fica no canto inferior direito.
const toast = (texto, acao = '') => `<div class="toast toast--fixo" role="status">${ic('circle-check', 20, 'class="toast-icone"')}<p class="t-corpo-m cresce">${texto}</p>${acao}<button type="button" class="toast-fechar" aria-label="Fechar aviso">${ic('x', 16)}</button></div>`;

function tela119(variante) {
  return (q) => {
    if (variante === 'ajustada') return pagina(q, { nav: { pessoa: JULIANA }, conteudo: corpo106({ aba: 'atividade', ajustada: true, ligarAtual: true, linksAbas: { atividade: ir('47:17896') } }) + toast('Prioridade ajustada para P1 por Juliana Prado. Os prazos de SLA foram recalculados.', '<button type="button" class="toast-acao t-rotulo-m">Voltar à calculada</button>') });
    const erro = variante === 'erro';
    return dialogo(q, { id: 'prioridade', titulo: 'Ajustar prioridade', nav: { pessoa: JULIANA },
      corpo: `<p class="t-corpo-m c-secundario">Pela matriz, o INC0004512 é P2 (impacto alto, urgência média). Ao ajustar, o recálculo por impacto e urgência fica congelado até alguém voltar à prioridade calculada, e os prazos de SLA são recalculados.</p>
${sel('nova-prioridade', 'Nova prioridade', 'P1 Crítica')}
${area('motivo', 'Motivo', erro ? 'Urgente' : 'Diretoria de Vendas parada às vésperas do fechamento do mês.', erro ? 'Escreva o motivo do ajuste.' : 'Mínimo de 10 caracteres. O motivo entra na atividade do incidente.', { erro })}`,
      rodape: `${c('Cancelar', { tipo: 'secundario', href: ir('47:17896') })}${c('Ajustar prioridade', { tipo: 'primario', href: erro ? '' : ir('114:61087') })}` });
  };
}
function tela120(variante) {
  return (q) => {
    if (variante === 'escalado') return pagina(q, { conteudo: corpo106({ aba: 'atividade', ligarAtual: true, linksAbas: { atividade: ir('47:17896') } }) + toast('Escalado para coordenação. Juliana Prado foi avisada com o motivo.') });
    return dialogo(q, { id: 'escalar', titulo: 'Escalar o INC0004512',
      corpo: `${radios('tipo-escalonamento', 'Tipo de escalonamento', ['Funcional: passar para outro grupo', 'Hierárquico: avisar a coordenação do grupo'], 1, true)}
<dl>${leitura('Quem será avisado', 'Juliana Prado, coordenadora de grupo do Service Desk N1')}</dl>
${area('motivo', 'Motivo', 'Usuário cobra resposta da diretoria.', 'Obrigatório. O registro passa a mostrar "Escalado para coordenação".')}`,
      rodape: `${c('Cancelar', { tipo: 'secundario', href: ir('47:17896') })}${c('Escalar', { tipo: 'primario', icone: 'arrow-up', href: ir('114:61694') })}` });
  };
}
function tela123(erro) {
  return (q) => {
    const combo = (id, rotulo, valor, placeholder, msgErro) => `<div class="campo" style="flex:1 1 0"><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><span style="position:absolute;left:12px;top:50%;transform:translateY(-50%);display:inline-flex;color:var(--texto-secundario)">${ic('search', 20)}</span><input id="${id}" class="controle" role="combobox" aria-expanded="false" style="padding-left:40px" value="${valor}" placeholder="${placeholder}"${msgErro ? ` aria-invalid="true" aria-describedby="${id}-erro"` : ''}>${ic('chevron-down', 20)}</div>${msgErro ? `<p class="erro-campo lin g-1" id="${id}-erro">${ic('circle-alert', 16)}${msgErro}</p>` : ''}</div>`;
    const voltar = ir('48:10324');
    const dlg = modal({ id: 'tarefa', titulo: 'Nova tarefa no INC0004512', largura: 'media', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: ARQ('48:10324'), fecharAttrs: voltar,
      corpo: `<div class="campo"><label class="campo-rotulo" for="titulo-tarefa">Título</label><input id="titulo-tarefa" class="controle" value="Verificar regra de firewall"></div>
${area('descricao', 'Descrição', 'Conferir se a regra 4410 do firewall de borda bloqueia o pool de IPs da VPN.', '').replace('<p class="ajuda" id="descricao-ajuda"></p>', '').replace(' aria-describedby="descricao-ajuda"', '')}
<div class="lin-topo g-4">${combo('grupo-tarefa', 'Grupo', erro ? '' : 'Redes', 'Busque pelo nome do grupo', erro ? 'Escolha o grupo que vai fazer a tarefa.' : '')}${combo('responsavel-tarefa', 'Responsável', '', 'Busque pelo nome')}</div>
${radios('posicao', 'Posição', ['Paralela à etapa atual (etapa 1)', 'Nova etapa ao fim (etapa 2)'], 0)}
${faixa('informacao', 'info', 'O grupo Redes passa a ver o contexto do INC0004512: título, descrição e notas públicas e privadas.', { fechar: true })}`,
      rodape: `${c('Cancelar', { tipo: 'secundario', href: voltar })}${c('Criar tarefa', { tipo: 'primario', href: voltar })}` });
    return pagina(q, { conteudo: corpo106({ aba: 'atividade' }), depois: dlg });
  };
}
function tela132(variante) {
  return (q) => {
    if (variante === 'espera' || variante === 'outro') {
      const outro = variante === 'outro';
      const voltar = ir('47:18287');
      const dlg = modal({ id: 'espera', titulo: 'Colocar o INC0004512 em espera', largura: 'media', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: ARQ('47:18287'), fecharAttrs: voltar,
        corpo: `<p class="t-corpo-m c-secundario">O incidente sai da fila de trabalho até a espera terminar. O motivo decide se o relógio de resolução para.</p>
${radios('motivo-espera', 'Motivo da espera', ['Aguardando usuário (pausa o SLA)', 'Aguardando aprovação (pausa o SLA)', 'Aguardando mudança (pausa o SLA)', 'Aguardando fornecedor (o SLA continua)', 'Outro (o SLA continua)'], outro ? 4 : 0)}
${outro ? faixa('alerta', 'triangle-alert', 'Com o motivo Outro, o relógio de resolução continua contando. Restam 42 min: vence hoje às 14:54.')
    : faixa('informacao', 'info', 'O relógio de resolução para enquanto Carla Mendes não responde. Restam 42 min, que voltam a contar quando ela responder pelo portal ou por e-mail.')}
${outro ? area('descricao-motivo', 'Descreva o motivo', '', 'Descreva o motivo. Em Outro, o texto é obrigatório.', { erro: true })
    : area('pergunta', 'Pergunta para Carla (opcional)', 'Carla, consegue testar a VPN de novo no seu notebook e nos dizer se a mensagem Falha na autenticação continua?', 'Vai como resposta ao solicitante. Sem pergunta, Carla recebe só o aviso de que o incidente está em espera.')}`,
        rodape: `${c('Voltar', { tipo: 'secundario', href: voltar })}${c('Colocar em espera', { tipo: 'primario', href: ir('48:11288') })}` });
      return pagina(q, { conteudo: corpo106({ aba: 'atividade' }), depois: dlg });
    }
    const pronta = variante === 'resolver-preenchida';
    const voltar = ir('48:10324');
    const dlg = modal({ id: 'resolver', titulo: 'Resolver o INC0004512', largura: 'media', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: ARQ('48:10324'), fecharAttrs: voltar,
      corpo: `${pronta ? '' : faixa('critico', 'circle-alert', 'Existe 1 tarefa aberta: ITASK0000733, do grupo Redes, em atendimento. Conclua ou cancele a tarefa antes de resolver.', { acao: '<a class="link t-corpo-m-forte" href="#">Abrir a ITASK0000733</a>' })}
<p class="t-corpo-m c-secundario">Resolver encerra o trabalho do time. Carla recebe a solução com os botões Confirmar solução e Não foi resolvido.</p>
${sel('codigo', 'Código de resolução', pronta ? 'Resolvido com solução definitiva' : 'Escolha um código', { desab: !pronta })}
${sel('categoria', 'Categoria', 'Acesso remoto &gt; VPN', { desab: !pronta })}
${area('solucao', 'Solução', pronta ? 'Regra do firewall corrigida e certificado intermediário propagado para o grupo VENDAS-VPN. Conexão testada com três pessoas do time de Vendas.' : '', 'Vai como resposta ao solicitante. Mínimo de 20 caracteres.', { desab: !pronta })}
${pronta ? '<p class="t-legenda c-secundario">Sem resposta de Carla, o incidente fecha sozinho depois de 3 dias úteis. Se ela disser que não foi resolvido, ele volta para a fila.</p>' : ''}`,
      rodape: `${c('Voltar', { tipo: 'secundario', href: voltar })}${c('Resolver', { tipo: 'primario', icone: 'check', desabilitado: !pronta, href: pronta ? ir('43:3109') : '' })}` });
    return pagina(q, { conteudo: corpo106({ aba: 'atividade' }), depois: dlg });
  };
}

// TELA-100 Visão geral do agente (43:3109), início do fluxo J-02.
function linhaFila([n, titulo, est, p, slaEst, slaTxt], href) {
  return `<li class="linha-fila"><span style="width:112px"><a class="link-simples t-mono-m" ${href || 'href="#"'}>${n}</a></span><span class="t-corpo-m" style="width:190px"><span class="truncar">${titulo}</span></span><span style="width:150px">${estado(est)}</span><span style="width:100px">${prioridade(p)}</span><span style="width:170px">${sla(slaEst, slaTxt)}</span><span class="cresce" style="padding-right:12px">${avatar('RS', 'p')}<span class="t-corpo-m">Rafael Souza</span></span></li>`;
}
function linhaTarefaAgente([o, n, titulo, est, slaEst, slaTxt, grupo = 'Service Desk N1', ini = 'RS']) {
  return `<li class="linha-tarefa divisor-b"><span class="ordem">${o}</span><div class="col g-1 cresce" style="min-width:0"><div class="lin g-2"><a class="link-simples t-mono-m" href="#">${n}</a><span class="t-corpo-m truncar">${titulo}</span></div><div class="lin g-2">${estado(est)}${sla(slaEst, slaTxt)}<span class="t-legenda c-secundario">${grupo}</span></div></div>${avatar(ini, 'p')}</li>`;
}
function tela100(q) {
  const ind = (icone, v, r, i) => `<div class="lin-topo g-3 p-4${i ? ' divisor-l' : ''}" style="flex:1 1 0">${ic(icone, 20, 'class="c-secundario"')}<div class="col"><p class="t-titulo-2">${v}</p><p class="t-corpo-m c-secundario">${r}</p></div></div>`;
  const risco = (n, t, s, href) => `<article class="cartao-padrao col g-2 p-4" style="flex:1 1 0;border-radius:var(--radius-g)"><a class="link-simples t-mono-m" ${href || 'href="#"'}>${n}</a><h3 class="t-corpo-m-forte truncar">${t}</h3>${s}</article>`;
  const conteudo = `
<div class="col g-0-5"><h1 class="t-titulo-3">Seu dia, Rafael</h1><p class="t-corpo-m c-secundario">Sexta-feira, 4 de dezembro de 2026. Expediente até as 18:00.</p></div>
${faixa('alerta', 'triangle-alert', 'O SLA de 2 registros seus vence na próxima hora.', { acao: '<a class="link t-corpo-m-forte" href="#">Ver os 2 registros</a>', fechar: true })}
<div class="cartao-padrao lin-topo" style="border-radius:var(--radius-g)">${ind('hourglass', '2', 'Vencem na próxima hora', 0)}${ind('triangle-alert', '1', 'Com SLA violado', 1)}${ind('inbox', '12', 'Atribuídos a mim', 1)}${ind('list', '5', 'Minhas tarefas abertas', 1)}${ind('user-check', '3', 'Aprovações pendentes', 1)}</div>
<section class="col g-3" aria-labelledby="sla-risco"><div class="lin g-2"><h2 id="sla-risco" class="t-titulo-4">SLA em risco</h2><p class="t-legenda c-secundario">Do grupo Service Desk N1, a partir de 75% do prazo</p></div>
<div class="lin-topo g-4">
${risco('INC0004498', 'ERP Financeiro lento no fechamento do mês', slaDetalhado('violado', 'Resolução: Violado', 'Meta: 4 h corridas', 100, 'Atrasado há 25 min. Venceu hoje às 13:47.'))}
${risco('INC0004512', 'VPN não conecta para o time de Vendas', slaDetalhado('em-risco', 'Resolução: Em risco', 'Meta: 8 h úteis', 90, 'Vence em 42 min. Vence hoje às 14:54.'), ir('47:17896'))}
${risco('INC0004515', 'E-mail corporativo não sincroniza no celular', slaDetalhado('em-risco', 'Resposta: Em risco', 'Meta: 30 min', 70, 'Vence em 8 min. Vence hoje às 14:20.'))}
</div></section>
<section class="col g-3" aria-labelledby="vence"><div class="lin g-2"><h2 id="vence" class="t-titulo-4">O que vence primeiro</h2><p class="t-legenda c-secundario cresce">Atribuídos a mim, por prazo de SLA</p><a class="link-simples t-rotulo-m" href="#">Ver os 12 na fila</a></div>
<ul class="lista">
${linhaFila(['INC0004512', 'VPN não conecta para o time de Vendas', 'em_atendimento', 'p2', 'em-risco', 'Vence em 42 min'])}
${linhaFila(['INC0004514', 'Impressora do 2º andar não imprime', 'novo', 'p3', 'no-prazo', 'Vence em 5 h 20 min'])}
${linhaFila(['INC0004526', 'Monitor externo sem imagem na sala de reunião', 'em_atendimento', 'p3', 'no-prazo', 'Vence em 1 dia útil'])}
${linhaFila(['INC0004507', 'Senha do ERP Financeiro expirada', 'resolvido', 'p3', 'no-prazo', 'Cumprido no prazo'])}
</ul></section>
<section class="col g-3" aria-labelledby="tarefas"><div class="lin g-2"><h2 id="tarefas" class="t-titulo-4">Minhas tarefas</h2><p class="t-legenda c-secundario">Tarefas de requisições e incidentes de outros grupos</p></div>
<ul class="lista">
${linhaTarefaAgente(['2', 'ITASK0000741', 'Testar o acesso ao ERP depois da correção', 'em_atendimento', 'em-risco', 'Vence em 1 h 30 min'])}
${linhaTarefaAgente(['1', 'SCTASK0002047', 'Criar usuário no ERP Financeiro', 'aberta', 'no-prazo', 'Vence em 4 h 30 min'])}
${linhaTarefaAgente(['3', 'SCTASK0002051', 'Entregar notebook para Letícia Nunes', 'em_espera', 'pausado', 'Em pausa: fornecedor'])}
</ul></section>`;
  return pagina(q, { nav: { atual: 'atendimento' }, conteudo });
}

// TELA-101 Fila por equipe (41:70), início das etapas 6 e 7 do J-01.
const FILA101 = [
  ['INC0004498', 'ERP Financeiro lento no fechamento do mês', 'em_atendimento', 'p1', 'violado', 'Atrasado há 25 min', 'LF', 'Lucas Ferreira', false],
  ['INC0004512', 'VPN não conecta para o time de Vendas', 'em_atendimento', 'p2', 'em-risco', 'Vence em 42 min', 'RS', 'Rafael Souza', true, '47:17896'],
  ['INC0004515', 'E-mail corporativo não sincroniza no celular', 'novo', 'p2', 'em-risco', 'Vence em 1 h 10 min', '', 'Sem responsável', true],
  ['SCTASK0002047', 'Criar usuário no ERP Financeiro', 'aberta', 'p3', 'no-prazo', 'Vence em 4 h 30 min', '', 'Sem responsável', true],
  ['INC0004514', 'Impressora do 2º andar não imprime', 'novo', 'p3', 'no-prazo', 'Vence em 5 h 20 min', 'RS', 'Rafael Souza', false],
  ['RITM0001311', 'Acesso ao ERP Financeiro para Bruno Tavares', 'em_atendimento', 'p3', 'em-risco', 'Vence em 7 h 05 min', 'DM', 'Débora Martins', false, '51:11986'],
  ['INC0004509', 'Notebook não liga depois da atualização', 'em_espera', 'p3', 'pausado', 'Em pausa: usuário', 'LF', 'Lucas Ferreira', false],
  ['RITM0001318', 'Novo notebook para Letícia Nunes', 'aguardando_aprovacao', 'p3', 'sem-prazo', 'Sem prazo: aguardando aprovação', '', 'Sem responsável', false],
  ['INC0004520', 'Wi-Fi de visitantes sem acesso à internet', 'em_atendimento', 'p4', 'no-prazo', 'Vence em 2 dias úteis', 'LF', 'Lucas Ferreira', false],
  ['INC0004523', 'Teclado com teclas falhando', 'novo', 'p4', 'no-prazo', 'Vence em 4 dias úteis', '', 'Sem responsável', false],
  ['RITM0001322', 'Instalar leitor de PDF no notebook', 'aberto', 'p4', 'no-prazo', 'Vence em 6 dias úteis', 'DM', 'Débora Martins', false],
  ['INC0004507', 'Senha do ERP Financeiro expirada', 'resolvido', 'p3', 'no-prazo', 'Cumprido no prazo', 'RS', 'Rafael Souza', false],
];
function tela101(q) {
  const col = (t, ord = 'nenhuma') => `<th scope="col"${ord === 'crescente' ? ' aria-sort="ascending"' : ''}><button type="button" class="cabecalho-coluna">${t}${ic(ord === 'crescente' ? 'arrow-up' : 'chevrons-up-down', 16)}</button></th>`;
  const chip = (t) => `<span class="chip-filtro t-rotulo-p">${t}<button type="button" class="chip-fechar" aria-label="Remover filtro ${t}">${ic('x', 16)}</button></span>`;
    // Abaixo de 768 px a linha vira o cartão da fila de 360 (41:2796): número como código, selo de
  // incidente grave, estado em texto com "sem responsável" e contador de tarefas (classe so-estreito).
  const GRAVE = { INC0004498: true };
  const TAREFAS = { INC0004512: 1 };
  const linhas = FILA101.map(([n, t, est, p, se, st, ini, resp, marcado, destino]) => `<tr${marcado ? ' class="selecionada"' : ''}><td><input type="checkbox" aria-label="Selecionar ${n}"${marcado ? ' checked' : ''}></td><td><a class="link-simples t-mono-m" ${destino && QUADROS[destino] ? ir(destino) : 'href="#"'}>${n}</a></td><td><span class="truncar" style="max-width:174px">${t}</span>${GRAVE[n] ? `<span class="so-estreito"><span class="etiqueta tom-critico">${ic('triangle-alert', 16)}Incidente grave</span></span>` : ''}</td><td>${estado(est)}<span class="so-estreito t-legenda c-secundario">${nomeEstado(est)}${ini ? '' : ', sem responsável'}</span></td><td>${prioridade(p)}</td><td>${sla(se, st)}</td><td><span class="lin g-2">${TAREFAS[n] ? `<span class="so-estreito lin g-1 t-legenda c-secundario">${ic('list', 16)}${TAREFAS[n]}<span class="visualmente-oculto"> tarefa aberta</span></span>` : ''}${ini ? avatar(ini, 'p') : `<span class="avatar avatar--p" aria-hidden="true">${ic('user', 16)}</span>`}<span class="truncar">${resp}</span></span></td></tr>`).join('\n');
  const conteudo = `
<div class="lin g-3"><div class="col g-0-5 cresce"><h1 class="t-titulo-3 oculto-estreito">Fila do grupo Service Desk N1</h1><p class="t-corpo-m c-secundario oculto-estreito">132 registros. O que vence primeiro fica no topo.</p></div>${c('Filtros', { tipo: 'secundario', icone: 'funnel' })}${c('Salvar visão', { tipo: 'terciario' })}${botaoIcone('square-kanban', 'Ver como kanban', { tam: 32 })}</div>
${abas('Filas prontas', [{ id: 'grupo', t: 'Do meu grupo', n: 132, atual: true }, { id: 'sem', t: 'Sem responsável', n: 18 }, { id: 'meus', t: 'Atribuídos a mim', n: 12 }, { id: 'tarefas', t: 'Minhas tarefas', n: 5 }], 'tabela-fila')}
<div class="lin g-2 quebra">${chip('Estado: não encerrados')}${chip('Tipo: incidentes, itens e tarefas')}<a class="link t-rotulo-m" href="#">Limpar filtros</a></div>
<div class="barra-lote lin g-2" role="toolbar" aria-label="Ações em lote"><p class="t-corpo-m-forte">3 selecionados</p>${c('Atribuir a mim', { tipo: 'secundario', icone: 'user-check' })}${['Atribuir a alguém', 'Mudar grupo', 'Mudar prioridade', 'Adicionar nota'].map((r) => c(r, { tipo: 'secundario' })).join('')}<span class="cresce"></span>${c('Limpar seleção', { tipo: 'terciario' })}</div>
<div class="so-estreito lin g-2"><p class="t-legenda c-secundario cresce">Ordenado por prazo de SLA</p><button type="button" class="link t-rotulo-m alvo-44">Selecionar</button></div>
<div class="tabela-fila-caixa" id="tabela-fila" role="tabpanel" aria-labelledby="aba-grupo">
<table class="tabela-fila"><caption class="visualmente-oculto">Fila do grupo Service Desk N1, ordenada por prazo de SLA</caption>
<colgroup><col style="width:44px"><col style="width:128px"><col style="width:198px"><col style="width:180px"><col style="width:108px"><col style="width:176px"><col></colgroup>
<thead><tr><th scope="col"><input type="checkbox" aria-label="Selecionar todos" data-indeterminado></th>${col('Número')}${col('Assunto')}${col('Estado')}${col('Prioridade')}${col('Prazo de SLA', 'crescente')}${col('Responsável')}</tr></thead>
<tbody>
${linhas}
</tbody></table>
<div class="lin g-3" style="padding:8px 12px"><p class="t-corpo-m c-secundario cresce">Mostrando 50 de 132 registros</p>${c('Carregar mais 50', { tipo: 'secundario' })}</div>
</div>`;
  return pagina(q, { nav: { atual: 'filas' }, conteudo }).replace('</body>', '<script>document.querySelectorAll("[data-indeterminado]").forEach((e) => { e.indeterminate = true; });</script>\n</body>');
}

// ---------- J-01 etapas 6 e 7: RITM0001311 (TELA-105), SCTASK0002055 (TELA-109), TELA-130 ----------
const DEBORA = ['DM', 'Débora Martins', 'Agente'];
const ALINE = ['AR', 'Aline Rocha', 'Agente'];
const avatarGenerico = `<span class="avatar avatar--p" aria-hidden="true">${ic('user', 16)}</span>`;
const secaoRegistro = (titulo, legenda, miolo) => `<section class="cartao-padrao col g-3 p-4" style="border-radius:var(--radius-g)"><div class="lin g-2"><h2 class="t-titulo-4">${titulo}</h2>${legenda ? `<p class="t-legenda c-secundario">${legenda}</p>` : ''}</div>${miolo}</section>`;
const camposEmLinha = (pares) => `<dl class="lin-topo g-4">${pares.map(([r, v]) => leitura(r, v).replace('class="campo-leitura"', 'class="campo-leitura" style="flex:1 1 0"')).join('')}</dl>`;
// LinhaTarefa: acesso completo (número em link, SLA e avatar) ou só o resumo (fundo rebaixado, sem SLA).
function linhaTarefaItem({ o, n, t, est, slaEst, slaTxt, grupo, ini, href, resumo = false }) {
  const numero = resumo ? `<span class="t-mono-m c-secundario">${n}</span>` : `<a class="link-simples t-mono-m" ${href || 'href="#"'}>${n}</a>`;
  const fim = resumo ? `<span class="lin g-1 t-legenda c-secundario">${ic('eye-off', 16)}Só o resumo</span>` : '';
  const pessoa = resumo ? '' : (ini ? avatar(ini, 'p') : avatarGenerico);
  return `<li class="linha-tarefa${resumo ? ' rebaixado' : ''}"><span class="ordem">${o}</span><div class="col g-1 cresce" style="min-width:0"><div class="lin g-2">${numero}<span class="t-corpo-m truncar">${t}</span></div><div class="lin g-2">${estado(est)}${!resumo && slaEst ? sla(slaEst, slaTxt) : ''}<span class="t-legenda c-secundario">${grupo}</span>${fim}</div></div>${pessoa}</li>`;
}
const TAREFAS_RITM = [
  { o: '1', n: 'SCTASK0002046', t: 'Conferir a aprovação e o centro de custo', est: 'concluida', slaEst: 'no-prazo', slaTxt: 'Cumprido no prazo', grupo: 'Service Desk N1', ini: 'DM' },
  { o: '2', n: 'SCTASK0002047', t: 'Criar usuário no ERP Financeiro', est: 'aberta', slaEst: 'no-prazo', slaTxt: 'Vence em 4 h 30 min', grupo: 'Service Desk N1' },
  { o: '2', n: 'SCTASK0002055', t: 'Liberar o perfil Consulta no módulo Financeiro', est: 'em_atendimento', slaEst: 'no-prazo', slaTxt: 'Vence em 5 h 18 min', grupo: 'Acessos e Identidade', ini: 'AR' },
  { o: '3', n: 'SCTASK0002058', t: 'Avisar o beneficiário e conferir o primeiro acesso', est: 'pendente', grupo: 'Service Desk N1' },
];
const listaTarefas = (linhas) => `<ul class="lista-tarefas">${linhas.join('')}</ul>`;

function cabecalhoRegistro({ migalha, numero, est, p, titulo, acoes }) {
  return `${migalhas(migalha)}
<div class="lin-topo g-3">
  <div class="col g-1 cresce"><div class="lin g-2"><span class="t-mono-m c-secundario">${numero}</span>${estado(est)}${prioridade(p)}</div><h1 class="t-titulo-3">${titulo}</h1></div>
  <div class="lin g-2">${acoes}</div>
</div>`;
}

function corpo105(aba) {
  const links = { detalhes: ir('51:11986'), tarefas: ir('51:12856'), aprovacoes: ir('51:13250') };
  const itens = [{ id: 'detalhes', t: 'Detalhes' }, { id: 'tarefas', t: 'Tarefas', n: 4 }, { id: 'atividade', t: 'Atividade', n: 4 }, { id: 'vinculos', t: 'Vínculos', n: 1 }, { id: 'aprovacoes', t: 'Aprovações', n: 1 }, { id: 'sla', t: 'SLA' }, { id: 'historico', t: 'Histórico' }]
    .map((a) => ({ ...a, atual: a.id === aba, href: links[a.id] }));
  let painel;
  if (aba === 'detalhes') {
    painel = `${secaoRegistro('Beneficiário e solicitante', 'Os dois recebem as respostas e podem responder', camposEmLinha([['Beneficiário: quem recebe o acesso', 'Bruno Tavares, Vendas'], ['Solicitante: quem pediu', 'Carla Mendes, Vendas'], ['Um item por pessoa', 'Este é o item de Bruno. Letícia Nogueira e Diego Farias têm os itens RITM0001312 e RITM0001313.']]))}
${secaoRegistro('Variáveis do formulário', 'Respondidas por Carla Mendes ao pedir', `${camposEmLinha([['Módulo', 'Financeiro'], ['Perfil de acesso', 'Consulta'], ['Centro de custo', '3120 Vendas']])}${camposEmLinha([['Acesso até', 'Sem data de término'], ['Gestor aprovador', 'Henrique Lopes'], ['Ambiente', 'Produção']])}<dl>${leitura('Justificativa', 'Bruno, Letícia e Diego vão acompanhar o fechamento de pedidos do time de Vendas a partir de dezembro.')}</dl><div>${c('Editar variáveis', { tipo: 'secundario', icone: 'pencil' })}</div>`)}
${secaoRegistro('Andamento', '4 tarefas: 1 concluída, 2 em paralelo, 1 aguardando', listaTarefas(TAREFAS_RITM.map((t) => linhaTarefaItem(t))))}`;
  } else if (aba === 'tarefas') {
    painel = `<div class="lin g-2"><p class="t-corpo-m c-secundario cresce">4 tarefas na ordem do modelo. A etapa 2 corre em paralelo. A etapa 3 aguarda as anteriores.</p>${c('Ver no quadro', { tipo: 'terciario' })}${c('Criar tarefa avulsa', { tipo: 'secundario', icone: 'plus' })}</div>
${listaTarefas(TAREFAS_RITM.map((t) => linhaTarefaItem({ ...t, href: t.n === 'SCTASK0002055' ? ir('51:13534') : '' })))}
<p class="t-legenda c-secundario">Cada grupo vê o prazo da própria tarefa. O prazo do item inteiro aparece no resumo ao lado.</p>`;
  } else {
    painel = `<article class="cartao-padrao col g-2 p-4" style="border-radius:var(--radius-m)"><div class="lin g-2"><span class="t-mono-p c-secundario">APR0003310</span>${estado('aprovada')}<span class="t-legenda c-secundario">Decidida em 30/11/2026 às 11:17</span></div><h2 class="t-corpo-m-forte">RITM0001311: Acesso ao ERP Financeiro para Bruno Tavares</h2><p class="t-corpo-m c-secundario">Aprovada por Henrique Lopes, gestor do centro de custo 3120 Vendas. Nível 1 de 1: gestor do centro de custo.</p></article>
<p class="t-legenda c-secundario">A regra de aprovação vem do item de catálogo. As tarefas só foram criadas depois da aprovação.</p>`;
  }
  const resumo = `<aside class="cartao-padrao col g-3 p-4 resumo-registro" style="width:320px;flex:none;border-radius:var(--radius-g)" aria-labelledby="resumo-ritm">
  <h2 id="resumo-ritm" class="t-titulo-4">Resumo</h2>
  ${slaDetalhado('em-risco', 'Resolução: Em risco', 'Meta: 50 h úteis', 90, 'Vence em 7 h 05 min, na segunda 07/12/2026 às 11:17.')}
  <dl class="col g-3">${[['Beneficiário', 'Bruno Tavares, Vendas'], ['Solicitante', 'Carla Mendes, Vendas'], ['Requisição', 'REQ0001024, 5 itens'], ['Item de catálogo', 'Acesso ao ERP Financeiro'], ['Grupo', 'Service Desk N1'], ['Responsável', 'Débora Martins'], ['Aberto em', '30/11/2026 às 11:17']].map(([r, v]) => leitura(r, v)).join('')}</dl>
</aside>`;
  return `${cabecalhoRegistro({ migalha: [{ t: 'Atendimento', href: para('43:3109') }, { t: 'Requisições', href: para('41:70') }, { t: 'RITM0001311', mono: true }], numero: 'RITM0001311', est: 'em_atendimento', p: 'p3', titulo: 'Acesso ao ERP Financeiro para Bruno Tavares',
    acoes: `${c('Concluir item', { tipo: 'primario', icone: 'check' })}${c('Colocar em espera', { tipo: 'secundario', icone: 'circle-pause' })}${c('Atribuir', { tipo: 'secundario', icone: 'user-check' })}${botaoIcone('ellipsis', 'Mais ações', { tam: 32 })}` })}
${abas('Seções do item', itens)}
<div class="lin-topo g-6"><div class="col g-4 cresce" id="painel" role="tabpanel" aria-labelledby="aba-${aba}" style="min-width:0">${painel}</div>${resumo}</div>`;
}
const tela105 = (aba) => (q) => pagina(q, { nav: { pessoa: DEBORA }, conteudo: corpo105(aba) });

function tela109(aba) {
  return (q) => {
    const itens = [{ id: 'detalhes', t: 'Detalhes' }, { id: 'atividade', t: 'Atividade', n: 2 }, { id: 'sla', t: 'SLA' }, { id: 'historico', t: 'Histórico' }]
      .map((a) => ({ ...a, atual: a.id === aba, href: { detalhes: ir('51:13534'), atividade: ir('51:14348') }[a.id] }));
    let painel;
    if (aba === 'detalhes') {
      const restrita = (t) => linhaTarefaItem({ ...t, resumo: t.n !== 'SCTASK0002055' });
      painel = `${secaoRegistro('O que fazer', '', '<p class="t-corpo-m">Liberar o perfil Consulta no módulo Financeiro do ERP para Bruno Tavares. Conferir antes se o centro de custo 3120 está ativo.</p>')}
${secaoRegistro('Item pai: RITM0001311', 'Você vê o item inteiro porque atende uma tarefa dele', `${camposEmLinha([['Item de catálogo', 'Acesso ao ERP Financeiro'], ['Beneficiário', 'Bruno Tavares, Vendas'], ['Solicitante', 'Carla Mendes, Vendas']])}${camposEmLinha([['Módulo', 'Financeiro'], ['Perfil de acesso', 'Consulta'], ['Centro de custo', '3120 Vendas']])}<div>${c('Abrir o RITM0001311', { tipo: 'secundario', icone: 'external-link', href: ir('51:11986') })}</div>`)}
${secaoRegistro('Requisição', 'Da requisição você vê só o número, quem pediu e a data', camposEmLinha([['Número', 'REQ0001024'], ['Solicitante', 'Carla Mendes'], ['Data do pedido', '30/11/2026']]))}
${secaoRegistro('Tarefas do mesmo item', 'Das tarefas de outros grupos você vê só etapa, número, título, grupo e estado', listaTarefas(TAREFAS_RITM.map(restrita)))}`;
    } else {
      painel = `<form class="editor-nota editor-nota--privada" onsubmit="return false">
  <div class="editor-topo" style="padding:8px"><span class="segmentado"><span class="segmento sel-privada">${ic('lock', 16)}Nota privada</span></span><p class="t-legenda c-privado" id="ed-ajuda">Só a equipe de atendimento vai ver.</p></div>
  <label class="visualmente-oculto" for="texto-nota">Nota privada</label>
  <textarea id="texto-nota" aria-describedby="ed-ajuda" placeholder="Escreva uma nota para a equipe."></textarea>
  <div class="editor-base">${ic('paperclip', 20, 'class="c-secundario"')}<span class="t-legenda c-terciario cresce atalho-editor">Ctrl + Enter envia</span>${c('Salvar nota privada', { tipo: 'secundario' })}</div>
</form>
<div class="lin g-2">${ic('info', 20, 'class="c-secundario"')}<p class="t-corpo-m c-secundario cresce">Tarefas só aceitam nota privada. A conversa com a solicitante acontece no item pai.</p>${c('Responder ao solicitante no RITM0001311', { tipo: 'secundario', icone: 'external-link', href: ir('51:11986') })}</div>
<div class="lin g-2"><h2 class="t-titulo-4">Linha do tempo</h2><p class="t-legenda c-secundario">Notas desta tarefa. Também aparecem no RITM0001311 para a equipe.</p></div>
<ol class="col g-4">
${notaPrivada('AR', 'Aline Rocha', 'Agente, Acessos e Identidade. 04/12/2026 às 10:15', 'Centro de custo 3120 conferido e ativo. Perfil Consulta solicitado ao dono do módulo, que libera até segunda.')}
${atividade('Aline Rocha assumiu a tarefa.', '03/12/2026 às 14:02')}
${atividade('Tarefa aberta quando a SCTASK0002046 foi concluída.', '03/12/2026 às 09:30')}
</ol>`;
    }
    const resumo = `<aside class="cartao-padrao col g-3 p-4 resumo-registro" style="width:320px;flex:none;border-radius:var(--radius-g)" aria-labelledby="resumo-tarefa">
  <h2 id="resumo-tarefa" class="t-titulo-4">Resumo</h2>
  ${slaDetalhado('no-prazo', 'Resolução da tarefa: No prazo', 'Meta: 20 h úteis', 70, 'Vence em 5 h 18 min, na segunda 07/12/2026 às 09:30.')}
  <dl class="col g-3">${[['Item pai', 'RITM0001311'], ['Etapa', '2 de 3, em paralelo com a SCTASK0002047'], ['Grupo', 'Acessos e Identidade'], ['Responsável', 'Aline Rocha'], ['Aberta em', '03/12/2026 às 09:30']].map(([r, v]) => leitura(r, v)).join('')}</dl>
</aside>`;
    const conteudo = `${cabecalhoRegistro({ migalha: [{ t: 'Atendimento', href: para('43:3109') }, { t: 'Tarefas', href: '' }, { t: 'SCTASK0002055', mono: true }], numero: 'SCTASK0002055', est: 'em_atendimento', p: 'p3', titulo: 'Liberar o perfil Consulta no módulo Financeiro',
      acoes: `${c('Concluir tarefa', { tipo: 'primario', icone: 'check' })}${c('Colocar em espera', { tipo: 'secundario', icone: 'circle-pause' })}${c('Não foi possível concluir', { tipo: 'secundario', icone: 'circle-x' })}${botaoIcone('ellipsis', 'Mais ações', { tam: 32 })}` })}
${abas('Seções da tarefa', itens)}
<div class="lin-topo g-6"><div class="col g-4 cresce" id="painel" role="tabpanel" aria-labelledby="aba-${aba}" style="min-width:0">${painel}</div>${resumo}</div>`;
    return pagina(q, { nav: { pessoa: ALINE, grupo: 'Acessos e Identidade' }, conteudo });
  };
}

// TELA-130 Cancelar pedido pelo agente, diálogo sobre o RITM0001311 (aba Detalhes).
function tela130(erro) {
  return (q) => {
    const voltar = ir('51:11986');
    const item = (r, v) => leitura(r, v);
    const dlg = modal({ id: 'cancelar', titulo: 'Cancelar o pedido REQ0001024?', largura: 'larga', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: ARQ('51:11986'), fecharAttrs: voltar,
      corpo: `<p class="t-corpo-m c-secundario">Cancela de uma vez os itens deste pedido que o seu grupo atende, com as tarefas abertas e as aprovações pendentes deles. Tarefas concluídas e aprovações já decididas ficam como histórico.</p>
<section class="col g-2" aria-labelledby="itens-cancelados"><h3 id="itens-cancelados" class="t-rotulo-m">Itens do Service Desk N1 que serão cancelados</h3>
<dl class="col g-2">${item('RITM0001311. Em atendimento. 3 tarefas abertas serão canceladas', 'Acesso ao ERP Financeiro, Bruno Tavares')}${item('RITM0001312. Aguardando aprovação. A aprovação pendente será cancelada', 'Acesso ao ERP Financeiro, Letícia Nogueira')}${item('RITM0001313. Aguardando aprovação. A aprovação pendente será cancelada', 'Acesso ao ERP Financeiro, Diego Farias')}</dl>
<p class="t-corpo-m c-secundario">Outros 2 itens deste pedido são de outros grupos. Eles continuam e recebem o seu pedido de cancelamento como resposta ao solicitante.</p></section>
${area('motivo', 'Motivo', erro ? '' : 'Projeto suspenso pela diretoria de Vendas, conforme e-mail de Carla Mendes de 04/12.', erro ? 'Escreva o motivo. Ele vai para cada item cancelado e para o solicitante.' : 'Vai para cada item cancelado como resposta ao solicitante e ao beneficiário.', { erro })}
${faixa('informacao', 'info', 'Os relógios de SLA dos itens cancelados param com a situação Cancelado. O pedido REQ0001024 continua aberto enquanto os itens dos outros grupos estiverem em andamento.')}`,
      rodape: `${c('Voltar', { tipo: 'secundario', href: voltar })}${c('Cancelar 3 itens', { tipo: 'perigo', href: erro ? '' : ir('145:37592') })}` });
    return pagina(q, { nav: { pessoa: DEBORA }, conteudo: corpo105('detalhes'), depois: dlg });
  };
}

export const TELAS = {
  '51:11986': tela105('detalhes'),
  '51:12856': tela105('tarefas'),
  '51:13250': tela105('aprovacoes'),
  '51:13534': tela109('detalhes'),
  '51:14348': tela109('atividade'),
  '145:37438': tela130(false),
  '145:37592': tela130(true),
  '41:70': tela101,
  '43:3109': tela100,
  '47:17896': tela106('atividade', true),
  '47:18287': tela106('atividade', false),
  '48:10324': tela106('tarefas'),
  '48:11288': tela106('sla'),
  '114:60706': tela119('dialogo'),
  '114:60913': tela119('erro'),
  '114:61087': tela119('ajustada'),
  '114:61450': tela120('dialogo'),
  '114:61694': tela120('escalado'),
  '114:62023': tela123(false),
  '114:62233': tela123(true),
  '142:57853': tela132('espera'),
  '142:58306': tela132('outro'),
  '143:35810': tela132('resolver-bloqueada'),
  '143:36260': tela132('resolver-preenchida'),
};

// Peças reaproveitadas pelas telas de mudança (mudancas.mjs).
export { pagina, c, leitura, area, radios, secaoRegistro, camposEmLinha, linhaTarefaItem, avatarGenerico };
