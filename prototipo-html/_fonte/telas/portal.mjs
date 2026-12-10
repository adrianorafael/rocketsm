// Página 05 do Figma: portal do usuário (J-01, pontos de partida 1 e 2).
import { QUADROS } from '../mapa.mjs';
import { ic, ir, para, botao, faixa, migalhas, avatar, paginaPortal } from '../base.mjs';

// Navegação do cabeçalho com as interações do Figma (Catálogo e Minhas solicitações).
const NAV = { catalogo: ir('38:2397'), solicitacoes: ir('44:3889') };

function cartaoCategoria(icone, nome, qtd) {
  return `<li><a class="cartao cartao-p lin g-3 link-categoria" href="#" style="width:292px;text-decoration:none">${ic(icone, 24, 'c-primario')}<span class="col g-0-5 cresce"><span class="t-corpo-g-forte c-primario">${nome}</span><span class="t-legenda c-secundario">${qtd}</span></span>${ic('chevron-right', 20, 'c-primario')}</a></li>`;
}

function cartaoItem(nome, desc, prazo, aprovacao, attrs = 'href="#"') {
  return `<li class="cartao cartao-p col g-3" style="width:394.67px">
    <h3 class="t-titulo-4"><a class="link-simples" ${attrs}>${nome}</a></h3>
    <p class="t-corpo-m c-secundario">${desc}</p>
    <p class="lin g-2 t-legenda c-secundario">${ic('clock', 16)}${prazo}</p>
    ${aprovacao ? `<p class="lin g-2 t-legenda c-secundario">${ic('user-check', 16)}Exige aprovação do gestor</p>` : ''}
  </li>`;
}

function artigo(titulo) {
  return `<li class="divisor-b"><a class="lin g-3 link-simples t-corpo-g" href="#" style="min-height:56px;padding:12px 16px">${ic('book-open', 20, 'c-primario')}<span class="cresce">${titulo}</span>${ic('chevron-right', 20, 'c-primario')}</a></li>`;
}

// TELA-010 Início do portal (38:813).
function tela010(q) {
  const conteudo = `
<section class="boas-vindas" aria-labelledby="ola">
  <h1 id="ola" class="t-titulo-1 c-sobre-marca">Olá, Carla. Como podemos ajudar?</h1>
  <p class="t-corpo-g c-sobre-marca-2">Peça um serviço, relate um problema ou consulte um artigo.</p>
  <form class="lin-base g-3" role="search" style="width:720px;max-width:100%" onsubmit="return false">
    <div class="campo cresce"><label class="visualmente-oculto" for="busca-ola">Buscar</label><span class="campo-rotulo" aria-hidden="true" style="height:20px"></span>
      <input id="busca-ola" class="controle" placeholder="Busque um serviço ou artigo, por exemplo: VPN"></div>
    ${botao('Buscar', { tipo: 'secundario', attrs: 'type="submit"' }).replace('type="button" ', '')}
  </form>
</section>
${faixa('alerta', 'triangle-alert', 'E-mail corporativo com lentidão desde as 9h. A equipe já está atuando. Próxima atualização às 11h.', { acao: '<a class="link t-corpo-m" href="#">Ver detalhes</a>', fechar: true })}
<ul class="lin quebra g-4" aria-label="Ações rápidas">
  <li><a class="cartao cartao-p lin g-4" href="#" style="width:600px;text-decoration:none">${ic('shopping-cart', 24, 'c-primario')}<span class="col g-0-5 cresce"><span class="t-titulo-4 c-primario">Pedir um serviço</span><span class="t-corpo-m c-secundario">Acessos, equipamentos, programas e outros pedidos do catálogo.</span></span>${ic('chevron-right', 20, 'c-primario')}</a></li>
  <li><a class="cartao cartao-p lin g-4" href="#" style="width:600px;text-decoration:none">${ic('triangle-alert', 24, 'c-primario')}<span class="col g-0-5 cresce"><span class="t-titulo-4 c-primario">Relatar um problema</span><span class="t-corpo-m c-secundario">Algo parou de funcionar? Conte o que aconteceu.</span></span>${ic('chevron-right', 20, 'c-primario')}</a></li>
</ul>
<section class="col g-4" aria-labelledby="categorias">
  <h2 id="categorias" class="t-titulo-2">Categorias</h2>
  <ul class="lin quebra g-4">
    ${cartaoCategoria('lock', 'Acessos e identidade', '6 serviços')}
    ${cartaoCategoria('wrench', 'Equipamentos', '9 serviços')}
    ${cartaoCategoria('settings', 'Programas e licenças', '12 serviços')}
    ${cartaoCategoria('message-square', 'E-mail e colaboração', '5 serviços')}
    ${cartaoCategoria('rss', 'Rede e VPN', '4 serviços')}
    ${cartaoCategoria('shield-check', 'Segurança', '3 serviços')}
    ${cartaoCategoria('users', 'Pessoas e contas', '4 serviços')}
    ${cartaoCategoria('inbox', 'Outros pedidos', '2 serviços')}
  </ul>
</section>
<section class="col g-4" aria-labelledby="destaque">
  <div class="lin entre"><h2 id="destaque" class="t-titulo-2">Serviços em destaque</h2><a class="link t-corpo-m" href="#">Ver todo o catálogo</a></div>
  <ul class="lin-topo quebra g-4">
    ${cartaoItem('Acesso ao ERP Financeiro', 'Libera ou altera o perfil de acesso de uma ou mais pessoas no ERP.', 'Prazo previsto: 5 dias úteis', true, ir('39:4224'))}
    ${cartaoItem('Acesso à VPN', 'Permite conectar à rede da empresa de fora do escritório.', 'Prazo previsto: 1 dia útil', false)}
    ${cartaoItem('Notebook padrão', 'Notebook de 14 polegadas para trabalho de escritório, com os programas da empresa.', 'Prazo previsto: 5 dias úteis', true)}
  </ul>
</section>
<section class="col g-4" aria-labelledby="artigos">
  <div class="lin entre"><h2 id="artigos" class="t-titulo-2">Artigos em destaque</h2><a class="link t-corpo-m" href="#">Ver todos os artigos</a></div>
  <ul class="cartao" style="overflow:hidden">
    ${artigo('Configurar a VPN no Windows 11')}
    ${artigo('O que fazer quando o ERP Financeiro não abre')}
    ${artigo('Como criar uma senha forte e fácil de lembrar')}
  </ul>
</section>`;
  return paginaPortal({ ...q, titulo: q.nome, atual: 'nenhum', links: NAV, conteudo });
}


// TELA-013 Catálogo por categoria (38:2397).
function tela013(q) {
  const conteudo = `
${migalhas([{ t: 'Central de TI', href: para('38:813') }, { t: 'Catálogo' }, { t: 'Acessos e identidade' }])}
<div class="col g-2"><h1 class="t-titulo-1">Acessos e identidade</h1><p class="t-corpo-g c-secundario">Pedidos de acesso a sistemas, pastas e à rede. 6 serviços.</p></div>
<ul class="lin-topo quebra g-4">
  ${cartaoItem('Acesso ao ERP Financeiro', 'Libera ou altera o perfil de acesso de uma ou mais pessoas no ERP.', 'Prazo previsto: 5 dias úteis', true, ir('39:4224'))}
  ${cartaoItem('Acesso à VPN', 'Permite conectar à rede da empresa de fora do escritório.', 'Prazo previsto: 1 dia útil', false)}
  ${cartaoItem('Notebook padrão', 'Notebook de 14 polegadas para trabalho de escritório, com os programas da empresa.', 'Prazo previsto: 5 dias úteis', true)}
  ${cartaoItem('Caixa de e-mail compartilhada', 'Cria uma caixa de e-mail para uma equipe, com várias pessoas lendo e respondendo.', 'Prazo previsto: 2 dias úteis', false)}
  ${cartaoItem('Redefinição de senha de rede', 'Gera uma senha provisória para a conta de rede.', 'Prazo previsto: 4 horas úteis', false)}
  ${cartaoItem('Acesso a pasta de rede', 'Dá permissão de leitura ou de edição em uma pasta compartilhada.', 'Prazo previsto: 1 dia útil', true)}
</ul>`;
  return paginaPortal({ ...q, titulo: q.nome, atual: 'catalogo', links: NAV, conteudo });
}

function pessoaEscolhida(ini, nome) {
  return `<span class="lin g-1-5 t-rotulo-p tom-neutro" style="border:1px solid;border-radius:9999px;padding:2px 6px 2px 2px"><span class="avatar avatar--p">${ini}</span>${nome}<button type="button" class="lin" style="border:0;background:none;padding:0;color:inherit" aria-label="Remover ${nome}">${ic('x', 16)}</button></span>`;
}

function erroCampo(id, texto) {
  return `<p class="erro-campo" id="${id}">${ic('circle-alert', 16)}${texto}</p>`;
}

// TELA-014 Item do catálogo com formulário (39:4224) e erro de validação (39:4661).
function formularioItem(comErro) {
  const solicitar = comErro ? botao('Solicitar agora', { tipo: 'primario' }) : botao('Solicitar agora', { tipo: 'primario', href: ir('39:4661') });
  const adicionar = botao('Adicionar ao carrinho', { tipo: 'secundario', href: ir('39:5209') });
  return `
<div class="lin-topo g-8 colunas">
  <form class="cartao col g-6 p-6" style="width:800px;flex:none" aria-labelledby="form-titulo" novalidate onsubmit="return false">
    <div class="col g-2"><h2 id="form-titulo" class="t-titulo-3">Preencha o pedido</h2><p class="t-corpo-m c-secundario">Todos os campos são obrigatórios, exceto os marcados como opcional.</p></div>
    <div class="campo"><span class="campo-rotulo" id="rot-pessoas">Para quem é o acesso</span>
      <div class="controle quebra" style="padding:6px 16px" role="group" aria-labelledby="rot-pessoas">${pessoaEscolhida('BT', 'Bruno Tavares')}${pessoaEscolhida('LN', 'Letícia Nogueira')}${pessoaEscolhida('DF', 'Diego Farias')}<input class="cresce t-corpo-m" aria-labelledby="rot-pessoas" aria-describedby="ajuda-pessoas" placeholder="Adicionar pessoa" style="border:0;background:none;padding:0;outline:none;min-width:120px"></div>
      <p class="ajuda" id="ajuda-pessoas">Até 25 pessoas. Cada pessoa gera um item próprio no pedido.</p></div>
    <div class="campo"><label class="campo-rotulo" for="perfil">Perfil de acesso</label>
      <div class="controle-com-icone"><select id="perfil" class="controle"><option>Consulta</option></select>${ic('chevron-down', 20)}</div></div>
    <div class="campo"><label class="campo-rotulo" for="centro">Centro de custo</label>
      ${comErro
        ? `<input id="centro" class="controle" aria-invalid="true" aria-describedby="erro-centro">${erroCampo('erro-centro', 'Informe o centro de custo, só com números. Exemplo: 4120.')}`
        : `<input id="centro" class="controle" value="3120" aria-describedby="ajuda-centro"><p class="ajuda" id="ajuda-centro">Aparece porque o perfil escolhido exige centro de custo.</p>`}</div>
    <fieldset class="col g-1"><legend class="campo-rotulo">O acesso é temporário?</legend>
      <div class="lin g-4"><label class="radio"><input type="radio" name="temporario" checked>Não</label><label class="radio"><input type="radio" name="temporario">Sim</label></div></fieldset>
    <div class="campo"><label class="campo-rotulo" for="justificativa">Justificativa</label>
      ${comErro
        ? `<textarea id="justificativa" class="controle" rows="4" style="height:112px" aria-invalid="true" aria-describedby="erro-just"></textarea>${erroCampo('erro-just', 'Explique por que as pessoas precisam do acesso. Quem aprova vai ler este texto.')}`
        : `<textarea id="justificativa" class="controle" rows="4" style="height:112px" aria-describedby="cont-just">Bruno, Letícia e Diego vão acompanhar o fechamento de pedidos do time de Vendas a partir de dezembro.</textarea><p class="ajuda" id="cont-just">101 de 4.000 caracteres</p>`}</div>
    <div class="col g-2"><span class="campo-rotulo" id="rot-anexos">Anexos (opcional)</span>
      <div class="col g-3 p-6" style="align-items:center;border:1px dashed var(--borda-forte);border-radius:var(--radius-g);background:var(--superficie-elevada)" role="group" aria-labelledby="rot-anexos">
        ${ic('upload', 24)}<p class="t-corpo-m-forte">Arraste arquivos para cá ou escolha no computador</p>
        <button type="button" class="botao botao--secundario">Escolher arquivos</button>
        <p class="t-legenda c-secundario">PDF, PNG, JPG, DOCX ou XLSX. Até 25 MB por arquivo, 10 arquivos por envio.</p></div>
      <div class="lin g-3 p-3" style="border:1px solid var(--borda-padrao);border-radius:var(--radius-m);background:var(--superficie-elevada)" aria-live="polite">${ic('loader-circle', 20)}<div class="col g-0-5 cresce"><p class="t-corpo-m-forte">termo-de-responsabilidade.pdf</p><p class="t-legenda c-secundario">1,2 MB. Verificando vírus. O arquivo fica disponível quando terminar.</p></div><button type="button" class="lin" style="border:0;background:none;padding:0" aria-label="Remover termo-de-responsabilidade.pdf">${ic('x', 20)}</button></div></div>
    <div class="lin g-3">${solicitar}${adicionar}</div>
  </form>
  <aside class="cartao col g-4 p-4 cresce" aria-labelledby="sobre">
    <h2 id="sobre" class="t-titulo-4">Sobre este serviço</h2>
    <p class="lin g-2 t-corpo-m c-secundario">${ic('clock', 16)}Prazo previsto: 5 dias úteis depois da aprovação.</p>
    <p class="lin g-2 t-corpo-m c-secundario">${ic('user-check', 16)}Exige aprovação do gestor de cada pessoa.</p>
    <p class="lin g-2 t-corpo-m c-secundario">${ic('users', 16)}Este pedido gera 3 itens, um por pessoa.</p>
    <div class="col g-1"><h3 class="t-rotulo-m">Artigos relacionados</h3><a class="link-simples t-corpo-m" href="#">O que fazer quando o ERP Financeiro não abre</a><a class="link-simples t-corpo-m" href="#">Perfis de acesso do ERP Financeiro</a></div>
  </aside>
</div>`;
}

function tela014(comErro) {
  return (q) => {
    const conteudo = `
${migalhas([{ t: 'Central de TI', href: para('38:813') }, { t: 'Acessos e identidade', href: para('38:2397') }, { t: 'Acesso ao ERP Financeiro', mono: true }])}
<div class="col g-2"><h1 class="t-titulo-1">Acesso ao ERP Financeiro</h1><p class="t-corpo-g c-secundario">Libera ou altera o perfil de acesso de uma ou mais pessoas no ERP Financeiro. Depois da aprovação, a equipe de Acessos e Identidade faz a liberação.</p></div>
${comErro ? faixa('critico', 'circle-alert', 'Faltam 2 informações para enviar o pedido: centro de custo e justificativa. Os campos estão marcados abaixo.', { fechar: true }) : ''}
${formularioItem(comErro)}`;
    return paginaPortal({ ...q, titulo: q.nome, atual: 'catalogo', links: NAV, conteudo });
  };
}


// TELA-015 Carrinho (39:5209) e estados: erro de envio (39:5918), linha indisponível
// (75:10941), limite do carrinho (75:11417) e enviando (39:6337, avança em 1,5 s).
function pessoa(ini, nome) { return `<li class="lin g-2">${avatar(ini, 'p')}<span class="t-corpo-m">${nome}</span></li>`; }
function infoLinha(icone, texto) { return `<p class="lin g-2 t-corpo-m c-secundario">${ic(icone, 16)}${texto}</p>`; }
function acoesLinha(dupDesab) {
  return `<div class="lin quebra g-1">${botao('Editar respostas', { tipo: 'terciario' })}${botao('Trocar pessoas', { tipo: 'terciario' })}${botao('Duplicar', { tipo: 'terciario', desabilitado: dupDesab })}${botao('Remover', { tipo: 'terciario' })}</div>`;
}
function linhaCarrinho({ titulo, pessoas, detalhe, infos, erro, dupDesab, borda }) {
  return `<li class="cartao col g-3 p-4"${borda ? ` style="border-color:var(--estado-critico-borda)"` : ''}>
    <h2 class="t-titulo-4">${titulo}</h2>
    <div class="lin quebra g-3"><span class="t-rotulo-m c-secundario">Para:</span><ul class="lin quebra g-3">${pessoas.map(([i, n]) => pessoa(i, n)).join('')}</ul></div>
    <p class="t-corpo-m c-secundario">${detalhe}</p>
    ${infos.map(([i, t]) => infoLinha(i, t)).join('')}
    ${erro ? `<p class="lin-topo g-2 t-corpo-m c-critico">${ic('circle-alert', 16)}${erro}</p>` : ''}
    ${acoesLinha(dupDesab)}
  </li>`;
}
const ERP = { titulo: 'Acesso ao ERP Financeiro', pessoas: [['BT', 'Bruno Tavares'], ['LN', 'Letícia Nogueira'], ['DF', 'Diego Farias']], detalhe: 'Perfil: Consulta. Centro de custo: 3120. Sem data de término.', infos: [['clock', 'Prazo previsto: 5 dias úteis depois da aprovação'], ['user-check', 'Exige aprovação. Só começa depois de aprovado.'], ['users', 'Gera 3 itens, um por pessoa.']] };
const VPN = { titulo: 'Acesso à VPN', pessoas: [['CM', 'Carla Mendes (você)']], detalhe: 'Motivo: trabalho remoto às sextas-feiras.', infos: [['clock', 'Prazo previsto: 1 dia útil']] };
const NOTE = { titulo: 'Notebook padrão', pessoas: [['DF', 'Diego Farias']], detalhe: 'Entrega: Matriz São Paulo, 4º andar. Com mochila.', infos: [['clock', 'Prazo previsto: 5 dias úteis depois da aprovação'], ['user-check', 'Exige aprovação. Só começa depois de aprovado.']] };

function carrinho(estado) {
  return (q) => {
    const subt = { limite: '20 serviços, 23 itens no pedido. O carrinho está cheio.', indisponivel: '3 serviços no carrinho, 1 indisponível. 4 itens no pedido.' }[estado] || '3 serviços, 5 itens no pedido.';
    const faixaLinhas = estado === 'indisponivel'
      ? faixa('alerta', 'triangle-alert', '1 serviço do carrinho ficou indisponível e não será enviado. Você pode enviar os outros 2.', { fechar: true })
      : estado === 'limite'
        ? faixa('alerta', 'triangle-alert', 'O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro.', { fechar: true })
        : faixa('informacao', 'info', 'Itens com aprovação só começam depois de aprovados.', { fechar: true });
    const dup = estado === 'limite';
    const vpn = estado === 'indisponivel'
      ? `<li class="col g-3 p-4" style="background:var(--superficie-rebaixada);border:1px dashed var(--borda-sutil);border-radius:var(--radius-g)">
    <div class="lin quebra g-3 entre"><h2 class="t-titulo-4 c-secundario">Acesso à VPN</h2><span class="etiqueta tom-neutro">${ic('ban', 16)}Indisponível</span></div>
    <div class="lin quebra g-3"><span class="t-rotulo-m c-secundario">Para:</span><ul class="lin quebra g-3">${pessoa('CM', 'Carla Mendes (você)')}</ul></div>
    <p class="lin-topo g-2 t-corpo-m">${ic('ban', 16)}Este item não está mais disponível. Ele saiu do catálogo em 04/12/2026 e fica fora deste envio. Os outros serviços seguem normalmente.</p>
    <div class="lin">${botao('Remover do carrinho', { tipo: 'terciario' })}</div>
  </li>`
      : linhaCarrinho({ ...VPN, dupDesab: dup });
    const resumo = estado === 'indisponivel'
      ? [['shopping-cart', '2 serviços serão enviados. 1 ficou indisponível.'], ['ticket', '4 itens serão criados.'], ['users', '3 pessoas vão receber: Bruno, Letícia e Diego.'], ['user-check', '4 itens passam por aprovação.']]
      : estado === 'limite'
        ? [['shopping-cart', '20 de 20 serviços no carrinho.'], ['ticket', '23 itens serão criados (o limite por envio é 50).'], ['users', '6 pessoas vão receber.'], ['user-check', '9 itens passam por aprovação.']]
        : [['shopping-cart', '3 serviços no carrinho.'], ['ticket', '5 itens serão criados.'], ['users', '4 pessoas vão receber: Bruno, Letícia, Diego e você.'], ['user-check', '4 itens passam por aprovação.']];
    const enviar = estado === 'enviando'
      ? botao('Enviando pedido', { tipo: 'primario', carregando: true, largo: true })
      : estado === 'indisponivel'
        ? botao('Enviar 2 serviços', { tipo: 'primario', href: ir('39:6337'), largo: true })
        : botao('Enviar pedido', { tipo: 'primario', href: ir('39:6337'), largo: true });
    const continuar = estado === 'base' ? botao('Continuar no catálogo', { tipo: 'terciario', href: ir('38:2397'), largo: true }) : botao('Continuar no catálogo', { tipo: 'terciario', largo: true });
    const conteudo = `
<div class="col g-2"><h1 class="t-titulo-1">Carrinho</h1><p class="t-corpo-g c-secundario">${subt}</p></div>
${estado === 'erro' ? faixa('critico', 'circle-alert', 'O pedido não foi enviado e nada foi criado. Corrija a linha marcada e envie de novo.', { fechar: true }) : ''}
<div class="lin-topo g-8 colunas">
  <div class="col g-4" style="width:800px;flex:none">
    ${faixaLinhas}
    <ul class="col g-4" aria-label="Linhas do carrinho">
      ${linhaCarrinho({ ...ERP, dupDesab: dup, erro: estado === 'erro' ? 'Diego Farias está com o cadastro inativo e não pode receber este acesso. Troque a pessoa ou tire o Diego desta linha.' : '', borda: estado === 'erro' })}
      ${vpn}
      ${linhaCarrinho({ ...NOTE, dupDesab: dup })}
    </ul>
    ${estado === 'limite' ? `<p class="lin g-2 p-3 t-legenda c-secundario" style="background:var(--superficie-rebaixada);border-radius:var(--radius-m)">${ic('info', 16)}Este quadro mostra 3 das 20 linhas. As outras 17 seguem o mesmo desenho. Duplicar fica desabilitado em todas, porque criaria a linha 21.</p>` : ''}
  </div>
  <aside class="cartao col g-4 p-4 cresce" aria-labelledby="resumo">
    <h2 id="resumo" class="t-titulo-4">Resumo do pedido</h2>
    ${resumo.map(([i, t]) => infoLinha(i, t)).join('')}
    <div class="campo"><label class="campo-rotulo" for="comentario">Comentário para a equipe (opcional)</label><textarea id="comentario" class="controle" style="height:112px" aria-describedby="cont-com">A equipe nova começa em 14/12/2026.</textarea><p class="ajuda" id="cont-com">35 de 1.000 caracteres</p></div>
    ${enviar}
    ${continuar}
    ${botao('Esvaziar carrinho', { tipo: 'terciario', largo: true })}
  </aside>
</div>`;
    const html = paginaPortal({ ...q, titulo: q.nome, atual: 'nenhum', carrinho: estado === 'limite' ? 20 : 3, links: NAV, conteudo });
    return estado === 'enviando' ? html.replace('<body ', `<body data-avancar="${QUADROS['39:6659'].arquivo}" data-espera="1500" `) : html;
  };
}

export const TELAS = {
  '38:813': tela010,
  '38:2397': tela013,
  '39:4224': tela014(false),
  '39:4661': tela014(true),
  '39:5209': carrinho('base'),
  '39:5918': carrinho('erro'),
  '75:10941': carrinho('indisponivel'),
  '75:11417': carrinho('limite'),
  '39:6337': carrinho('enviando'),
};
