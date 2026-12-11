// Página 06 do Figma: mudanças. Fluxo J-03 (Juliana aprova e acompanha a CHG0000412):
// TELA-110 calendário, TELA-117 registrar mudança, TELA-108 detalhe da mudança,
// TELA-111 central de aprovações e TELA-104 kanban do pai.
import { ic, ir, para, botaoIcone, faixa, migalhas, avatar, estado, prioridade, abas } from '../base.mjs';
import { pagina, c, leitura, area, radios, secaoRegistro, camposEmLinha, linhaTarefaItem, avatarGenerico } from './atendimento.mjs';

const COORDENADORA = ['JP', 'Juliana Prado', 'Coordenadora'];
const LINKS_NAV = { mudancas: para('55:16119'), aprovacoes: para('55:16975'), kanban: para('46:8512') };
const nav = (atual, extra = {}) => ({ atual, pessoa: COORDENADORA, grupo: 'Infraestrutura', links: LINKS_NAV, ...extra });
const seloTipo = (t) => `<span class="selo-tipo">${t}</span>`;

// Aviso de conflito ou congelamento: tom crítico, borda tracejada (handoff: cor nunca sozinha).
const conflito = (titulo, texto) => `<div class="aviso-conflito">${ic('triangle-alert', 20)}<div class="col g-0-5"><p class="t-corpo-m-forte c-critico">${titulo}</p><p class="t-corpo-m">${texto}</p></div></div>`;
const TXT_CONFLITO = 'Trocar o nobreak do 3º andar: 12/12/2026, das 21:00 às 23:00, no mesmo local. As duas janelas se sobrepõem por 1 hora.';

// ItemAprovacao (lista da TELA-111 e aba Aprovações da TELA-108).
function itemAprovacao({ apr, est, quando, titulo, texto, acoes = '' }) {
  return `<article class="cartao-padrao col g-2 p-4" style="border-radius:var(--radius-m)"><div class="lin g-2"><span class="t-mono-p c-secundario">${apr}</span>${estado(est)}<span class="t-legenda c-secundario">${quando}</span></div><h2 class="t-corpo-m-forte">${titulo}</h2><p class="t-corpo-m c-secundario">${texto}</p>${acoes}</article>`;
}

// ---------- TELA-110 Calendário de mudanças (55:16119), início do J-03 ----------
function evento({ n, t, h, tom = 'informacao', aviso = '', icone = '', href = '' }) {
  const tracejado = tom !== 'informacao';
  return `<li class="evento-calendario tom-${tom}${tracejado ? ' tracejado' : ''}">${aviso ? `<span class="lin g-1 t-rotulo-p c-${tom}">${ic(icone, 16)}${aviso}</span>` : ''}<a class="t-mono-p link-simples link-cartao" ${href || 'href="#"'}>${n}</a><span class="t-legenda">${t}</span><span class="t-legenda c-secundario">${h}</span></li>`;
}
const congelamento = `<li class="congelamento some-estreito">${ic('lock', 16)}<span class="t-legenda">Congelamento: fechamento contábil</span></li>`;
function tela110(q) {
  const dias = [
    ['Dom', '06/12', ''],
    ['Seg', '07/12', evento({ n: 'CHG0000405', t: 'Aplicar correções no servidor de arquivos', h: '20:00 às 22:00. Infraestrutura' })],
    ['Ter', '08/12', `<li class="lin-topo g-1 t-legenda c-secundario">${ic('users', 16, 'some-estreito')}Comitê de mudanças às 14:00</li>${evento({ n: 'CHG0000407', t: 'Trocar o disco do storage SAN-02', h: '19:00 às 20:00. Infraestrutura' })}`],
    ['Qua', '09/12', ''],
    ['Qui', '10/12', `${congelamento}${evento({ n: 'CHG0000410', t: 'Atualizar o ERP Financeiro para a versão 12.4', h: '22:00 às 02:00. Sistemas', tom: 'alerta', aviso: 'Em janela de congelamento', icone: 'lock' })}`],
    ['Sex', '11/12', `${congelamento}${evento({ n: 'CHG0000411', t: 'Renovar as licenças do antivírus', h: '12:00 às 12:30. Mudança padrão' })}`],
    ['Sáb', '12/12', `${evento({ n: 'CHG0000409', t: 'Trocar o nobreak do 3º andar', h: '21:00 às 23:00. Infraestrutura', tom: 'critico', aviso: 'Conflito com CHG0000412', icone: 'triangle-alert' })}${evento({ n: 'CHG0000412', t: 'Atualizar firmware dos switches do 3º andar', h: '22:00 às 00:00. Redes', tom: 'critico', aviso: 'Conflito com CHG0000409', icone: 'triangle-alert', href: ir('52:15204') })}`],
  ];
  // A 360 (55:16856), o congelamento vai no título do dia, no lugar da etiqueta (PEND-099).
  const semana = dias.map(([d, data, miolo]) => `<li class="dia-calendario"><h2 class="cabecalho-dia"><span class="t-rotulo-p c-secundario">${d}</span><span class="t-corpo-m-forte">${data}${miolo.includes('class="congelamento') ? '<span class="so-estreito">. Congelamento: fechamento contábil</span>' : ''}</span></h2><ul class="col g-2" style="padding:4px">${miolo}</ul></li>`).join('');
  const mudanca = (n, t, janela, grupo, href) => `<article class="col g-2 p-3" style="flex:1 1 0;border:1px solid var(--borda-padrao);border-radius:var(--radius-m)"><div class="lin g-2"><a class="link-simples t-mono-m" ${href || 'href="#"'}>${n}</a>${estado('agendada')}</div><h3 class="t-corpo-m-forte">${t}</h3>${camposEmLinha([['Janela', janela], ['Grupo e responsável', grupo]])}</article>`;
  const conteudo = `
<div class="lin g-3"><div class="col g-0-5 cresce"><h1 class="t-titulo-3 oculto-estreito">Calendário de mudanças</h1><p class="t-corpo-m c-secundario">Semana de 6 a 12 de dezembro de 2026. 6 mudanças, 1 conflito.</p></div>
<div class="lin g-2 controles-calendario">${botaoIcone('chevron-left', 'Semana anterior', { tam: 32 })}${c('Hoje', { tipo: 'secundario' })}${botaoIcone('chevron-right', 'Próxima semana', { tam: 32 })}${c('Semana', { tipo: 'secundario', icone: 'chevrons-up-down', attrs: 'data-cal="semana"' })}${c('Filtros', { tipo: 'secundario', icone: 'funnel', attrs: 'data-cal="filtros"' })}${c('Registrar mudança', { tipo: 'primario', icone: 'plus', href: ir('114:59079'), attrs: 'data-cal="registrar"' })}</div></div>
${faixa('critico', 'circle-alert', '1 conflito nesta semana: CHG0000412 e CHG0000409, no sábado, 12/12, no 3º andar.', { acao: '<a class="link t-corpo-m-forte" href="#conflito">Ver o conflito</a>', fechar: true })}
<ul class="lin g-4 t-legenda c-secundario" aria-label="Legenda do calendário"><li class="lin g-1">${ic('circle', 16, 'c-informacao')}Mudança sem alerta: borda contínua</li><li class="lin g-1">${ic('triangle-alert', 16, 'c-critico')}Conflito: ícone de alerta, texto e borda tracejada</li><li class="lin g-1">${ic('lock', 16, 'c-alerta')}Congelamento: cadeado, texto e borda tracejada</li></ul>
<ol class="semana-calendario" aria-label="Semana de 6 a 12 de dezembro de 2026">${semana}</ol>
<section id="conflito" class="cartao-padrao col g-3 p-4" style="border-radius:var(--radius-g)" aria-labelledby="conflito-titulo"><div class="lin g-2"><h2 id="conflito-titulo" class="t-titulo-4">Conflito selecionado</h2><p class="t-legenda c-secundario">Sábado, 12/12/2026. As janelas se sobrepõem das 22:00 às 23:00, no mesmo local</p></div>
<div class="lin-topo g-4">${mudanca('CHG0000412', 'Atualizar firmware dos switches do 3º andar', '22:00 às 00:00', 'Redes, Tiago Alves', ir('52:15204'))}${mudanca('CHG0000409', 'Trocar o nobreak do 3º andar', '21:00 às 23:00', 'Infraestrutura, Juliana Prado')}</div>
<div class="lin g-2">${c('Reagendar a CHG0000412', { tipo: 'primario', icone: 'calendar-clock', href: ir('52:15204') })}${c('Manter as duas e registrar o motivo', { tipo: 'secundario' })}</div></section>`;
  return pagina(q, { nav: nav('mudancas'), conteudo });
}

// ---------- TELA-108 Detalhe da mudança CHG0000412 ----------
const TAREFAS_CHG = [
  { o: '1', n: 'CTASK0000978', t: 'Baixar e conferir o firmware 16.12.4', est: 'concluida', grupo: 'Redes', ini: 'JP' },
  { o: '2', n: 'CTASK0000979', t: 'Fazer backup da configuração dos switches', est: 'em_atendimento', grupo: 'Redes', ini: 'TA' },
  { o: '3', n: 'CTASK0000980', t: 'Atualizar firmware do switch SW-3A-01', est: 'aberta', grupo: 'Redes', ini: 'TA' },
  { o: '4', n: 'CTASK0000981', t: 'Atualizar firmware do switch SW-3A-02', est: 'pendente', grupo: 'Redes', ini: 'TA' },
  { o: '5', n: 'CTASK0000982', t: 'Validar a conectividade do 3º andar', est: 'pendente', grupo: 'Redes', ini: 'TA' },
  { o: '6', n: 'CTASK0000983', t: 'Avisar os usuários do 3º andar da conclusão', est: 'pendente', grupo: 'Service Desk N1' },
];
function tela108(aba) {
  return (q) => {
    const links = { detalhes: ir('52:15204'), tarefas: ir('52:16168'), aprovacoes: ir('52:16605'), sla: ir('52:16899') };
    const itens = [{ id: 'detalhes', t: 'Detalhes' }, { id: 'tarefas', t: 'Tarefas', n: 6 }, { id: 'atividade', t: 'Atividade', n: 4 }, { id: 'vinculos', t: 'Vínculos', n: 2 }, { id: 'aprovacoes', t: 'Aprovações', n: 2 }, { id: 'sla', t: 'SLA' }, { id: 'historico', t: 'Histórico' }]
      .map((a) => ({ ...a, atual: a.id === aba, href: links[a.id] }));
    let painel;
    if (aba === 'detalhes') {
      painel = `${secaoRegistro('Janela planejada', 'Horário de Brasília', `${camposEmLinha([['Início', '12/12/2026 às 22:00'], ['Fim', '13/12/2026 às 00:00'], ['Duração', '2 h, fora do expediente']])}${camposEmLinha([['Indisponibilidade', 'Sim, cerca de 40 min por switch'], ['Quem é afetado', '62 pessoas do 3º andar'], ['Aviso aos interessados', 'Enviado em 04/12/2026']])}<div class="lin g-2">${c('Reagendar', { tipo: 'secundario', icone: 'calendar-clock' })}${c('Ver no calendário', { tipo: 'terciario', href: ir('55:16119') })}</div>`)}
${secaoRegistro('Conflitos e congelamento', 'Conferido de novo a cada mudança de janela', `${conflito('Conflito com a CHG0000409', TXT_CONFLITO)}
<div class="lin g-3 divisor-b" style="padding-block:8px"><a class="link-simples t-mono-m" href="#" style="width:120px">CHG0000409</a><div class="col cresce"><span class="t-corpo-m">Trocar o nobreak do 3º andar</span><span class="t-legenda c-secundario">Infraestrutura. 12/12/2026, das 21:00 às 23:00</span></div>${estado('agendada')}</div>
<p class="lin g-2 t-corpo-m c-secundario">${ic('circle-check', 20)}Nenhuma janela de congelamento no período.</p>`)}
${secaoRegistro('Risco e impacto', 'Questionário de risco: 11 de 20 pontos', camposEmLinha([['Risco', 'Médio'], ['Impacto', 'Médio: um andar sem rede por até 40 min'], ['Teste prévio', 'Feito em laboratório em 02/12/2026']]))}
${secaoRegistro('Planos', '', `<dl class="col g-3">${leitura('Plano de implementação', 'Backup da configuração, atualização do SW-3A-01, validação, atualização do SW-3A-02 e validação final do andar.')}${leitura('Plano de retorno', 'Restaurar o firmware 16.9.8 e a configuração salva. Tempo estimado: 25 min por switch.')}${leitura('Plano de teste', 'Ping e autenticação 802.1X em três pontos de rede por switch, mais um teste de telefone IP.')}</dl>`)}`;
    } else if (aba === 'tarefas') {
      painel = `<div class="lin g-2"><p class="t-corpo-m c-secundario cresce">6 tarefas em sequência. Cada uma abre quando a anterior é concluída.</p>${c('Ver no quadro', { tipo: 'terciario', href: ir('46:8512') })}${c('Criar tarefa', { tipo: 'secundario', icone: 'plus' })}</div>
<ul class="lista-tarefas">${TAREFAS_CHG.map((t) => linhaTarefaItem(t)).join('')}</ul>
<p class="t-legenda c-secundario">Tarefas de mudança não têm SLA: seguem a janela planejada e a ordem do modelo.</p>`;
    } else if (aba === 'aprovacoes') {
      painel = `${itemAprovacao({ apr: 'APR0003310', est: 'aprovada', quando: 'Decidida em 01/12/2026 às 15:10', titulo: 'CHG0000412: Atualizar firmware dos switches do 3º andar', texto: 'Aprovada com ressalva por Juliana Prado, gestora de mudanças: combinar a ordem dos trabalhos com a CHG0000409. Nível 2 de 2: comitê de mudanças.' })}
${itemAprovacao({ apr: 'APR0003305', est: 'aprovada', quando: 'Decidida em 30/11/2026 às 17:45', titulo: 'CHG0000412: Atualizar firmware dos switches do 3º andar', texto: 'Aprovada por Marcos Oliveira, gerente de TI. Nível 1 de 2: avaliação técnica.' })}
<p class="t-legenda c-secundario">Mudança normal passa pela avaliação técnica e pelo comitê de mudanças, que se reúne às terças.</p>`;
    } else {
      painel = secaoRegistro('Prazo da mudança', 'Mudanças não têm SLA de fábrica. O prazo é a janela planejada', `${camposEmLinha([['Janela planejada', '12/12/2026, das 22:00 às 00:00'], ['Faltam', '7 dias para o início'], ['Tarefas', '1 de 6 concluídas']])}<p class="lin-topo g-2 t-corpo-m c-secundario">${ic('info', 20)}Se a implementação passar do fim da janela, a mudança aparece como atrasada no calendário e a gestora de mudanças é avisada. O administrador pode criar um SLA próprio para mudanças.</p>`);
    }
    const resumo = `<aside class="cartao-padrao col g-3 p-4 resumo-registro" style="width:320px;flex:none;border-radius:var(--radius-g)" aria-labelledby="resumo-chg">
  <h2 id="resumo-chg" class="t-titulo-4">Resumo</h2>
  ${conflito('Conflito com a CHG0000409', TXT_CONFLITO)}
  <dl class="col g-3">${[['Tipo', 'Mudança normal'], ['Janela planejada', '12/12/2026, das 22:00 às 00:00'], ['Risco', 'Médio, 11 de 20 pontos'], ['Grupo', 'Redes'], ['Responsável', 'Tiago Alves'], ['Serviço afetado', 'Rede corporativa, 3º andar'], ['Aprovação', 'Aprovada com ressalva em 01/12/2026'], ['Tarefas', '1 de 6 concluídas']].map(([r, v]) => leitura(r, v)).join('')}</dl>
</aside>`;
    const conteudo = `${migalhas([{ t: 'Atendimento', href: para('43:3109') }, { t: 'Mudanças', href: para('55:16119') }, { t: 'CHG0000412', mono: true }])}
<div class="lin-topo g-3">
  <div class="col g-1 cresce"><div class="lin g-2"><span class="t-mono-m c-secundario">CHG0000412</span>${estado('agendada')}${seloTipo('Mudança normal')}</div><h1 class="t-titulo-3">Atualizar firmware dos switches do 3º andar</h1></div>
  <div class="lin g-2">${c('Iniciar implementação', { tipo: 'primario', icone: 'circle-play' })}${c('Reagendar', { tipo: 'secundario', icone: 'calendar-clock' })}${c('Cancelar mudança', { tipo: 'secundario', icone: 'ban' })}${botaoIcone('ellipsis', 'Mais ações', { tam: 32 })}</div>
</div>
${abas('Seções da mudança', itens)}
<div class="lin-topo g-6"><div class="col g-4 cresce" id="painel" role="tabpanel" aria-labelledby="aba-${aba}" style="min-width:0">${painel}</div>${resumo}</div>`;
    return pagina(q, { nav: nav('mudancas'), conteudo });
  };
}

// ---------- TELA-111 Central de aprovações (55:16975) ----------
function tela111(q) {
  const acoes = `<div class="lin g-2">${c('Aprovar', { tipo: 'primario', icone: 'thumbs-up', href: ir('52:16605') })}${c('Rejeitar', { tipo: 'secundario', icone: 'thumbs-down' })}${c('Ver registro', { tipo: 'terciario', href: ir('52:16605') })}</div>`;
  const tecla = (t) => `<kbd class="tecla">${t}</kbd>`;
  const conteudo = `
<div class="col g-0-5"><h1 class="t-titulo-3 oculto-estreito">Aprovações</h1><p class="t-corpo-m c-secundario oculto-estreito">3 pedidos esperam a sua decisão. O que expira primeiro fica no topo.</p></div>
${abas('Aprovações', [{ id: 'pendentes', t: 'Pendentes', n: 3, atual: true }, { id: 'decididas', t: 'Decididas por mim' }, { id: 'delegadas', t: 'Delegadas a mim' }])}
<div class="lin-topo g-6"><div class="col g-3 cresce" id="painel" role="tabpanel" aria-labelledby="aba-pendentes" style="min-width:0">
${itemAprovacao({ apr: 'APR0003318', est: 'aguardando_aprovacao', quando: 'Expira em 2 dias úteis', titulo: 'CHG0000415: Distribuir a cadeia de certificados para todos os grupos de VPN', texto: 'Pedida por Tiago Alves, Redes. Nível 2 de 2: comitê de mudanças. Risco médio. Resolve o PRB0000087.', acoes })}
${itemAprovacao({ apr: 'APR0003316', est: 'aguardando_aprovacao', quando: 'Expira em 4 dias úteis', titulo: 'RITM0001318: Novo notebook para Letícia Nunes', texto: 'Pedida por Carla Mendes, Vendas. Nível 2 de 2: Infraestrutura aprova equipamento acima de R$ 5.000.', acoes })}
${itemAprovacao({ apr: 'APR0003320', est: 'aguardando_aprovacao', quando: 'Expira em 9 dias úteis', titulo: 'KB0000152: Como conectar na VPN pelo perfil de contingência', texto: 'Artigo escrito por Tiago Alves. Revisão antes de publicar para os agentes.', acoes })}
</div>
<aside class="cartao-padrao col g-3 p-4" style="width:320px;flex:none;border-radius:var(--radius-g)" aria-labelledby="delegacao"><h2 id="delegacao" class="t-titulo-4">Delegação</h2><p class="t-corpo-m c-secundario">Você não delegou as suas aprovações. Se for se ausentar, escolha quem decide no seu lugar e até quando.</p><div>${c('Delegar aprovações', { tipo: 'secundario', icone: 'users' })}</div>
<p class="lin quebra g-1 t-legenda c-secundario">${tecla('J')}${tecla('K')}trocam de pedido ${tecla('A')}aprova ${tecla('R')}rejeita, com justificativa</p></aside></div>`;
  return pagina(q, { nav: nav('aprovacoes'), conteudo });
}

// ---------- TELA-104 Kanban do pai, CHG0000412 (46:8512) ----------
function cartao({ n, t, obs, ini, bloqueado = false, generico = false }) {
  return `<li class="cartao-quadro${bloqueado ? ' cartao-quadro--bloqueado' : ''}"${bloqueado ? ' aria-disabled="true"' : ''}><div class="lin g-1"><span class="selo-tipo">${n}</span><span class="cresce"></span>${prioridade('p3')}</div><h3 class="t-corpo-m-forte">${t}</h3><p class="lin g-1 t-legenda c-secundario">${bloqueado ? ic('lock', 16) : ''}${obs}</p><div class="lin"><span class="cresce"></span>${generico ? avatarGenerico : ini ? avatar(ini, 'p') : ''}</div></li>`;
}
function tela104(q) {
  const colunas = [
    ['Pendente', [cartao({ n: 'CTASK0000981', t: 'Atualizar firmware do switch SW-3A-02', obs: 'Etapa 4. Aguarda a CTASK0000980.', ini: 'TA', bloqueado: true }), cartao({ n: 'CTASK0000982', t: 'Validar a conectividade do 3º andar', obs: 'Etapa 5. Aguarda a CTASK0000981.', ini: 'TA', bloqueado: true }), cartao({ n: 'CTASK0000983', t: 'Avisar os usuários do 3º andar da conclusão', obs: 'Etapa 6. Aguarda a CTASK0000982.', bloqueado: true, generico: true })]],
    ['Novo', [cartao({ n: 'CTASK0000980', t: 'Atualizar firmware do switch SW-3A-01', obs: 'Etapa 3. Redes. Começa em 12/12 às 22:00.', ini: 'TA' })]],
    ['Em atendimento', [cartao({ n: 'CTASK0000979', t: 'Fazer backup da configuração dos switches', obs: 'Etapa 2. Redes.', ini: 'TA' })]],
    ['Em espera', []],
    ['Concluído, últimos 7 dias', [cartao({ n: 'CTASK0000978', t: 'Baixar e conferir o firmware 16.12.4', obs: 'Etapa 1. Concluída em 04/12/2026.', ini: 'JP' })]],
  ];
  const quadro = colunas.map(([t, cs], i) => `<section class="coluna-quadro" aria-labelledby="col-${i}"><h2 id="col-${i}" class="cabecalho-coluna-quadro"><span class="t-corpo-m-forte cresce">${t}</span><span class="contagem-coluna t-rotulo-p">${cs.length}</span></h2><ul class="col g-2" style="padding:4px">${cs.join('')}</ul></section>`).join('');
  const conteudo = `
<div class="lin g-3"><div class="col g-1 cresce"><div class="lin g-2"><h1 class="t-titulo-3">Tarefas da CHG0000412</h1>${estado('agendada')}</div><p class="t-corpo-m c-secundario">Atualizar firmware dos switches do 3º andar. Janela: 12/12/2026, das 22:00 às 00:00.</p></div>${c('Abrir a mudança', { tipo: 'secundario', icone: 'external-link', href: ir('52:15204') })}${c('Criar tarefa', { tipo: 'secundario', icone: 'plus' })}</div>
${abas('Visões do quadro', [{ id: 'equipe', t: 'Por equipe' }, { id: 'tipo', t: 'Por tipo' }, { id: 'pai', t: 'Por pai', atual: true }], 'quadro')}
${faixa('critico', 'circle-alert', 'Conflito de janela com a CHG0000409 (troca do nobreak do 3º andar), no mesmo dia e no mesmo local.', { acao: `<a class="link t-corpo-m-forte" ${para('55:16119')}>Ver no calendário</a>`, fechar: true })}
<div class="quadro-kanban" id="quadro" role="tabpanel" aria-labelledby="aba-pai" tabindex="0"><div class="quadro-colunas">${quadro}</div></div>
<p class="t-legenda c-secundario">Tarefas em Pendente aguardam a anterior e não podem ser movidas. Tarefas de mudança não têm SLA: seguem a janela planejada.</p>`;
  return pagina(q, { nav: nav('kanban'), conteudo });
}

// ---------- TELA-117 Registrar mudança (114:59079) e erro de validação (114:60310) ----------
const campoTexto = (id, rotulo, valor) => `<div class="campo"><label class="campo-rotulo" for="${id}">${rotulo}</label><input id="${id}" class="controle" value="${valor}"></div>`;
const combo = (id, rotulo, valor) => `<div class="campo"><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><span class="icone-esquerda">${ic('search', 20)}</span><input id="${id}" class="controle" role="combobox" aria-expanded="false" style="padding-left:40px" value="${valor}">${ic('chevron-down', 20)}</div></div>`;
const dataHora = (id, rotulo, valor, ajuda = '') => `<div class="campo"><label class="campo-rotulo" for="${id}">${rotulo}</label><div class="controle-com-icone"><input id="${id}" class="controle" value="${valor}"${ajuda ? ` aria-describedby="${id}-ajuda"` : ''}>${ic('calendar', 20)}</div>${ajuda ? `<p class="ajuda" id="${id}-ajuda">${ajuda}</p>` : ''}</div>`;
const par = (a, b) => `<div class="lin-topo g-4"><div style="flex:1 1 0">${a}</div><div style="flex:1 1 0">${b}</div></div>`;
const cartaoForm = (titulo, miolo) => `<section class="cartao-form col g-4" aria-labelledby="${titulo.replace(/\W+/g, '-')}"><h2 id="${titulo.replace(/\W+/g, '-')}" class="t-titulo-4">${titulo}</h2>${miolo}</section>`;
function tela117(erro) {
  return (q) => {
    const tipo = (t, ajuda, marcado) => `<label class="opcao-radio" style="flex:1 1 0"><span class="radio t-corpo-m" style="min-height:0"><input type="radio" name="tipo-mudanca"${marcado ? ' checked' : ''}>${t}</span><span class="t-legenda c-secundario">${ajuda}</span></label>`;
    const d = erro
      ? { titulo: 'Aplicar correção de segurança no ERP Financeiro', desc: 'Correção do fabricante para a falha que derrubou o ERP às 07:40.', serv: 'ERP Financeiro', sist: 'ERP-APP-01, ERP-APP-02', grupo: 'Sistemas Corporativos', resp: 'Henrique Lopes', ini: '04/12/2026 15:00', fim: '04/12/2026 15:30', janela: 'Nada agendado no ERP Financeiro em 04/12 entre 15:00 e 15:30.' }
      : { titulo: 'Atualizar firmware dos switches do 3º andar', desc: 'Atualizar os quatro switches de acesso do 3º andar para a versão 17.9.4.', serv: 'Rede local', sist: 'SW-03A a SW-03D', grupo: 'Redes', resp: 'Juliana Prado', ini: '09/12/2026 22:00', fim: '09/12/2026 23:30', janela: 'Nada agendado na Rede local em 09/12 entre 22:00 e 23:30.' };
    const justificativa = erro
      ? `<fieldset class="col g-3 rebaixado p-3"><legend class="campo-rotulo" style="float:left;width:100%">Motivo da emergência</legend>${radios('motivo-emergencia', 'Motivo da emergência', ['Vincular ao incidente que motivou', 'Justificar sem incidente'], 1, true).replace(/<\/?fieldset[^>]*>/g, '').replace(/<legend[^>]*>[^<]*<\/legend>/, '')}${area('justificativa', 'Justificativa', '', 'Explique por que a mudança é emergencial ou vincule um incidente.', { erro: true })}</fieldset>`
      : area('justificativa', 'Justificativa', 'A versão atual tem a falha que causa as quedas registradas no PRB0000087.', '').replace('<p class="ajuda" id="justificativa-ajuda"></p>', '').replace(' aria-describedby="justificativa-ajuda"', '');
    const semAjuda = (id, r, v) => area(id, r, v, '').replace(`<p class="ajuda" id="${id}-ajuda"></p>`, '').replace(` aria-describedby="${id}-ajuda"`, '');
    const conteudo = `
<div class="col g-1"><h1 class="t-titulo-2">Registrar mudança</h1><p class="t-corpo-m c-secundario">A mudança nasce em rascunho. O tipo só pode ser trocado enquanto ela está em rascunho.</p></div>
${erro ? faixa('critico', 'circle-alert', 'Vincule o incidente que motivou a mudança ou escreva a justificativa da emergência.', { fechar: true }) : ''}
<form class="lin-topo g-6" onsubmit="return false" aria-label="Registrar mudança">
<div class="col g-4 cresce" style="min-width:0">
${cartaoForm('Tipo de mudança', `<fieldset class="lin-topo g-3"><legend class="visualmente-oculto">Tipo de mudança</legend>${tipo('Mudança padrão', 'A partir de um modelo pré-aprovado. Vai direto a Agendada, sem aprovação.', false)}${tipo('Mudança normal', 'Passa por avaliação de risco e pela aprovação do comitê.', !erro)}${tipo('Mudança emergencial', 'Aprovação rápida dos gestores de mudança. Exige incidente ou justificativa.', erro)}</fieldset>`)}
${cartaoForm('Dados da mudança', `${erro ? justificativa : ''}${campoTexto('titulo', 'Título', d.titulo)}${semAjuda('descricao', 'Descrição', d.desc)}${erro ? '' : justificativa}
${par(combo('servicos', 'Serviços afetados', d.serv), campoTexto('sistemas', 'Sistemas afetados', d.sist))}
${par(combo('grupo', 'Grupo responsável', d.grupo), combo('responsavel', 'Responsável pela implementação', d.resp))}
${par(dataHora('inicio', 'Início planejado', d.ini, 'Horário de Brasília.'), dataHora('fim', 'Fim planejado', d.fim))}`)}
${cartaoForm('Planos', `${semAjuda('plano-implementacao', 'Plano de implementação', '1. Salvar a configuração atual. 2. Enviar a imagem. 3. Reiniciar um switch por vez.')}${semAjuda('plano-reversao', 'Plano de reversão', 'Voltar a imagem 17.6.5 salva no passo 1.')}${semAjuda('plano-teste', 'Plano de teste', 'Ping e login de 3 estações por switch.')}`)}
</div>
<div class="col g-4" style="width:320px;flex:none">
${cartaoForm('Janela e conflitos', `<div><span class="selo tom-sucesso">${ic('circle-check', 14)}Sem conflito</span></div><p class="t-corpo-m c-secundario">${d.janela}</p>${c('Ver calendário de mudanças', { tipo: 'terciario', icone: 'calendar', href: ir('55:16119') })}`)}
${erro ? cartaoForm('Quem aprova', '<p class="t-corpo-m c-secundario">Um nível: grupo Gestores de mudança, modo qualquer um. Os gestores são avisados por todos os canais. A revisão posterior é obrigatória para fechar.</p>') : ''}
</div>
</form>
<div class="lin g-2" style="justify-content:flex-end">${c('Cancelar', { tipo: 'terciario', href: ir('55:16119') })}${c(erro ? 'Enviar para aprovação' : 'Criar rascunho', { tipo: 'primario', href: erro ? '' : ir('114:60310') })}</div>`;
    return pagina(q, { nav: nav('mudancas', { grupo: 'Redes', pessoa: ['JP', 'Juliana Prado', 'Gestor de mudanças'] }), conteudo });
  };
}

export const TELAS = {
  '55:16119': tela110,
  '52:15204': tela108('detalhes'),
  '52:16168': tela108('tarefas'),
  '52:16605': tela108('aprovacoes'),
  '52:16899': tela108('sla'),
  '55:16975': tela111,
  '46:8512': tela104,
  '114:59079': tela117(false),
  '114:60310': tela117(true),
};
