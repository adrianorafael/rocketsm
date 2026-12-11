// Página 05 do Figma: portal do usuário (J-01, pontos de partida 1 e 2).
import { QUADROS } from '../mapa.mjs';
import { ic, ir, para, botao, faixa, migalhas, avatar, estado, abas, modal, paginaPortal } from '../base.mjs';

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
  <form class="lin-base g-3 pilha-estreita" role="search" aria-label="Buscar um serviço ou artigo" style="width:720px;max-width:100%" onsubmit="return false">
    <div class="campo cresce"><label class="visualmente-oculto" for="busca-ola">Buscar</label><span class="campo-rotulo" aria-hidden="true" style="height:20px"></span>
      <input id="busca-ola" class="controle" placeholder="Busque um serviço ou artigo, por exemplo: VPN"></div>
    ${botao('Buscar', { tipo: 'secundario', attrs: 'type="submit"' }).replace('type="button" ', '')}
  </form>
</section>
${faixa('alerta', 'triangle-alert', 'E-mail corporativo com lentidão desde as 9h. A equipe já está atuando. Próxima atualização às 11h.', { acao: '<a class="link t-corpo-m" href="#">Ver detalhes</a>', fechar: true })}
<ul class="lin quebra g-4" aria-label="Ações rápidas">
  <li><a class="cartao cartao-p lin g-4" href="#" style="width:600px;max-width:100%;text-decoration:none">${ic('shopping-cart', 24, 'c-primario')}<span class="col g-0-5 cresce"><span class="t-titulo-4 c-primario">Pedir um serviço</span><span class="t-corpo-m c-secundario">Acessos, equipamentos, programas e outros pedidos do catálogo.</span></span>${ic('chevron-right', 20, 'c-primario')}</a></li>
  <li><a class="cartao cartao-p lin g-4" href="#" style="width:600px;max-width:100%;text-decoration:none">${ic('triangle-alert', 24, 'c-primario')}<span class="col g-0-5 cresce"><span class="t-titulo-4 c-primario">Relatar um problema</span><span class="t-corpo-m c-secundario">Algo parou de funcionar? Conte o que aconteceu.</span></span>${ic('chevron-right', 20, 'c-primario')}</a></li>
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
<h2 id="servicos-categoria" class="visualmente-oculto">Serviços da categoria</h2>
<ul class="lin-topo quebra g-4" aria-labelledby="servicos-categoria">
  ${cartaoItem('Acesso ao ERP Financeiro', 'Libera ou altera o perfil de acesso de uma ou mais pessoas no ERP.', 'Prazo previsto: 5 dias úteis', true, ir('39:4224'))}
  ${cartaoItem('Acesso à VPN', 'Permite conectar à rede da empresa de fora do escritório.', 'Prazo previsto: 1 dia útil', false)}
  ${cartaoItem('Notebook padrão', 'Notebook de 14 polegadas para trabalho de escritório, com os programas da empresa.', 'Prazo previsto: 5 dias úteis', true)}
  ${cartaoItem('Caixa de e-mail compartilhada', 'Cria uma caixa de e-mail para uma equipe, com várias pessoas lendo e respondendo.', 'Prazo previsto: 2 dias úteis', false)}
  ${cartaoItem('Redefinição de senha de rede', 'Gera uma senha provisória para a conta de rede.', 'Prazo previsto: 4 horas úteis', false)}
  ${cartaoItem('Acesso a pasta de rede', 'Dá permissão de leitura ou de edição em uma pasta compartilhada.', 'Prazo previsto: 1 dia útil', true)}
</ul>`;
  return paginaPortal({ ...q, titulo: q.nome, atual: 'catalogo', links: NAV, conteudo });
}

// Ficha do SeletorPessoa, variante selecionado-varios (72:2654, PEND-089 e P-151): o X fica
// num alvo de 32 x 32, sem margem à direita, e as fichas têm 12 px entre si; com o alvo
// ampliado, a área de toque chega a 44 px sem invadir a ficha vizinha.
function pessoaEscolhida(ini, nome) {
  return `<span class="lin g-1-5 t-rotulo-p tom-neutro" style="border:1px solid;border-radius:9999px;padding:2px 0 2px 2px"><span class="avatar avatar--p">${ini}</span>${nome}<button type="button" class="lin alvo-ampliado" style="border:0;background:none;padding:0;color:inherit;width:32px;height:32px;justify-content:center;border-radius:16px" aria-label="Remover ${nome}">${ic('x', 16)}</button></span>`;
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
  <form class="cartao col g-6 p-6 col-800" aria-labelledby="form-titulo" novalidate onsubmit="return false">
    <div class="col g-2"><h2 id="form-titulo" class="t-titulo-3">Preencha o pedido</h2><p class="t-corpo-m c-secundario">Todos os campos são obrigatórios, exceto os marcados como opcional.</p></div>
    <div class="campo"><span class="campo-rotulo" id="rot-pessoas">Para quem é o acesso</span>
      <div class="controle quebra" style="padding:6px 16px;gap:12px;height:auto" role="group" aria-labelledby="rot-pessoas">${pessoaEscolhida('BT', 'Bruno Tavares')}${pessoaEscolhida('LN', 'Letícia Nogueira')}${pessoaEscolhida('DF', 'Diego Farias')}<input class="cresce t-corpo-m campo-embutido" aria-labelledby="rot-pessoas" aria-describedby="ajuda-pessoas" placeholder="Adicionar pessoa" style="min-width:120px"></div>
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
      <div class="lin g-3 p-3" style="border:1px solid var(--borda-padrao);border-radius:var(--radius-m);background:var(--superficie-elevada)" aria-live="polite">${ic('loader-circle', 20)}<div class="col g-0-5 cresce"><p class="t-corpo-m-forte">termo-de-responsabilidade.pdf</p><p class="t-legenda c-secundario">1,2 MB. Verificando vírus. O arquivo fica disponível quando terminar.</p></div><button type="button" class="lin alvo-ampliado" style="border:0;background:none;padding:0" aria-label="Remover termo-de-responsabilidade.pdf">${ic('x', 20)}</button></div></div>
    <div class="lin g-3 pilha-estreita">${solicitar}${adicionar}</div>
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
  <div class="col g-4 col-800">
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

// Henrique Lopes, gestor e aprovador, é quem está conectado na TELA-022 e na TELA-042.
const HL = ['HL', 'Henrique Lopes'];

// TELA-016 Confirmação de envio (39:6659).
function tela016(q) {
  const itens = [
    ['RITM0001311', 'Acesso ao ERP Financeiro, para Bruno Tavares', 'Próximo passo: aguardando aprovação de Henrique Lopes.', 'aguardando_aprovacao'],
    ['RITM0001312', 'Acesso ao ERP Financeiro, para Letícia Nogueira', 'Próximo passo: aguardando aprovação de Henrique Lopes.', 'aguardando_aprovacao'],
    ['RITM0001313', 'Acesso ao ERP Financeiro, para Diego Farias', 'Próximo passo: aguardando aprovação de Henrique Lopes.', 'aguardando_aprovacao'],
    ['RITM0001314', 'Acesso à VPN, para você', 'Próximo passo: em fila do grupo Redes.', 'aberto'],
    ['RITM0001315', 'Notebook padrão, para Diego Farias', 'Próximo passo: aguardando aprovação de Henrique Lopes.', 'aguardando_aprovacao'],
  ];
  const conteudo = `
<div class="col g-6" style="max-width:640px;width:100%;margin-inline:auto">
  <div class="lin g-3">${ic('circle-check', 24, 'class="c-sucesso"')}<h1 class="t-titulo-1">Pedido REQ0001024 enviado</h1></div>
  <p class="t-corpo-g c-secundario">5 itens criados. Enviamos uma cópia para carla.mendes&#64;aurora.example.</p>
  <section class="cartao p-4" aria-labelledby="itens-criados"><h2 id="itens-criados" class="t-titulo-4">Itens do pedido</h2>
    <ul>${itens.map(([n, d, pp, e]) => `<li class="lin g-3 divisor-b" style="padding-block:12px"><span class="t-mono-m">${n}</span><div class="col g-0-5 cresce"><span class="t-corpo-m">${d}</span><span class="t-legenda c-secundario">${pp}</span></div>${estado(e)}</li>`).join('')}</ul>
  </section>
  <section class="cartao col g-2 p-4" aria-labelledby="depois"><h2 id="depois" class="t-titulo-4">Depois disso</h2>
    ${[['user-check', 'Bruno, Letícia e Diego recebem por e-mail o aviso do item pedido para cada um.'], ['send', 'Você recebe a mesma lista por e-mail, com o próximo passo de cada item.'], ['rss', 'Você acompanha cada item em Minhas solicitações e no seu feed.']].map(([i, t]) => infoLinha(i, t)).join('')}
  </section>
  <div class="lin g-3">${botao('Acompanhar o pedido', { tipo: 'primario', href: ir('44:4808') })}${botao('Voltar ao início', { tipo: 'secundario', href: ir('38:813') })}</div>
</div>`;
  return paginaPortal({ ...q, titulo: q.nome, atual: 'nenhum', carrinho: 0, links: NAV, conteudo });
}

// TELA-017 Minhas solicitações (44:3889). Paginacao é um dos cinco componentes sem
// variante de foco no Figma (PEND-043): o foco sai da regra geral do handoff.
function registro017({ n, titulo, est, linhas, msg, href }) {
  return `<li class="cartao col g-2 p-4">
    <div class="lin g-3 cabeca-registro"><span class="t-mono-m">${n}</span><h2 class="t-titulo-4 cresce" style="min-width:0">${titulo}</h2>${estado(est)}</div>
    ${linhas.map(([i, t, crit]) => crit ? `<p class="lin g-2 t-corpo-m c-critico">${ic(i, 16)}${t}</p>` : infoLinha(i, t)).join('')}
    <p class="lin g-2 t-corpo-m divisor-t" style="padding-top:8px">${ic('message-square', 16, 'class="c-secundario"')}${msg}</p>
    <div class="lin" style="min-height:44px"><a class="link t-corpo-m-forte" ${href || 'href="#"'}>Abrir ${n}</a></div>
  </li>`;
}
function tela017(q) {
  const conteudo = `
<div class="col g-2"><h1 class="t-titulo-1">Minhas solicitações</h1><p class="t-corpo-g c-secundario">Pedidos de serviço e problemas relatados por você ou feitos para você.</p></div>
${abas('Filtrar solicitações', [{ id: 'abertas', t: 'Abertas', n: 3, atual: true }, { id: 'concluidas', t: 'Concluídas', n: 14 }, { id: 'todas', t: 'Todas', n: 17 }])}
<div id="painel" role="tabpanel" aria-labelledby="aba-abertas"><ul class="col g-4">
${registro017({ n: 'REQ0001024', titulo: 'Pedido com 5 itens: Acesso ao ERP Financeiro, Acesso à VPN e Notebook padrão', est: 'aberta', linhas: [['ticket', '3 itens aguardando aprovação, 2 em atendimento.'], ['triangle-alert', 'Atrasado: Acesso à VPN, previsto para 01/12/2026.', true]], msg: 'Rafael Souza, hoje às 11:40: Já criei o seu perfil na VPN. Você consegue testar a conexão hoje à tarde?', href: ir('44:4808') })}
${registro017({ n: 'INC0004512', titulo: 'VPN não conecta no notebook', est: 'em_atendimento', linhas: [['wrench', 'Com a equipe Service Desk N1.'], ['clock', 'No prazo. Previsão de solução: hoje até 14:54.']], msg: 'Rafael Souza, hoje às 09:14: Estamos verificando o servidor de VPN. Volto a escrever até 14:00.' })}
${registro017({ n: 'REQ0001019', titulo: 'Pedido com 1 item: Troca de teclado', est: 'aberta', linhas: [['user-check', 'Aguardando aprovação de Henrique Lopes.'], ['clock', 'Sem prazo correndo: os 3 dias úteis começam depois da aprovação.']], msg: 'Sistema, 03/12/2026 às 16:02: Pedido de aprovação enviado para Henrique Lopes.' })}
</ul></div>
<nav class="paginacao" aria-label="Paginação">
  <p class="t-corpo-m c-secundario cresce">Mostrando 1 a 3 de 3 registros</p>
  ${botao('Anterior', { tipo: 'secundario', icone: 'chevron-left', desabilitado: true })}
  <a class="pagina" aria-current="page" href="#">1</a>
  <a class="botao botao--secundario" href="#">Próxima${ic('chevron-right', 16)}</a>
</nav>`;
  return paginaPortal({ ...q, titulo: q.nome, atual: 'solicitacoes', links: NAV, conteudo });
}

// TELA-018 Detalhe da requisição (44:4808); também é o fundo dos diálogos da TELA-038.
function nota(ini, nome, quando, texto) {
  return `<article class="nota"><div><div class="lin g-3">${avatar(ini, 'm')}<div class="col cresce"><span class="t-corpo-m-forte">${nome}</span><span class="t-legenda c-secundario">${quando}</span></div><span class="lin g-1 t-rotulo-p c-informacao">${ic('message-square', 16)}Nota pública</span></div><p class="t-corpo-m">${texto}</p></div></article>`;
}
function itemFechado({ n, titulo, est, para: [ini, nome], linhas, acao, parcial }) {
  if (parcial && n !== 'RITM0001311') { est = 'cancelado'; linhas = [['user-check', 'Cancelado por você hoje às 11:05. Motivo: Projeto suspenso.']]; acao = ''; }
  if (parcial && n === 'RITM0001311') { linhas = linhas.slice(0, 1); acao = ''; }
  return `<li class="cartao col g-3 p-4">
    <div class="col g-2"><div class="lin quebra g-3"><span class="t-mono-m">${n}</span><h2 class="t-titulo-4">${titulo}</h2>${estado(est)}<button type="button" class="botao-icone botao-icone--32" aria-expanded="false" aria-label="Abrir ${n}" style="margin-left:auto">${ic('chevron-down', 20)}</button></div>
    <div class="lin g-2"><span class="t-rotulo-m c-secundario">Para:</span>${avatar(ini, 'p')}<span class="t-corpo-m">${nome}</span></div></div>
    ${linhas.map(([i, t]) => infoLinha(i, t)).join('')}
    <div class="lin quebra g-1">${botao('Ver andamento e conversa', { tipo: 'terciario' })}${acao ? botao(acao, { tipo: 'terciario' }) : ''}</div>
  </li>`;
}
export function corpo018({ cancelar = ir('122:14439'), parcial = false } = {}) {
  return `
${migalhas([{ t: 'Central de TI', href: para('38:813') }, { t: 'Minhas solicitações', href: para('44:3889') }, { t: 'REQ0001024', mono: true }])}
${parcial ? faixa('alerta', 'triangle-alert', '3 itens cancelados. Os itens RITM0001311 e RITM0001314 já estão em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado neles.', { fechar: true }) : ''}
<div class="lin g-3"><h1 class="t-titulo-1">Pedido REQ0001024</h1>${estado('aberta')}</div>
<div class="lin-topo g-8">
  <ul class="col g-4 col-800" aria-label="Itens do pedido">
    <li class="cartao col g-4 p-4" style="border-color:var(--borda-forte)">
      <div class="col g-2"><div class="lin quebra g-3"><span class="t-mono-m">RITM0001314</span><h2 class="t-titulo-4">Acesso à VPN</h2>${estado('em_atendimento')}<button type="button" class="botao-icone botao-icone--32" aria-expanded="true" aria-label="Fechar RITM0001314" style="margin-left:auto">${ic('chevron-up', 20)}</button></div>
      <div class="lin g-2"><span class="t-rotulo-m c-secundario">Para:</span>${avatar('CM', 'p')}<span class="t-corpo-m">Carla Mendes (você)</span></div></div>
      <p class="lin g-2 t-corpo-m c-critico">${ic('triangle-alert', 16)}Atrasado. Prazo previsto era 01/12/2026 às 10:12.</p>
      ${infoLinha('wrench', 'Com a equipe de Redes. Responsável: Rafael Souza.')}
      <section class="col g-1" aria-labelledby="andamento"><h3 id="andamento" class="t-rotulo-m">Andamento</h3>
        <ol>
          <li class="item-atividade">${ic('circle-dot', 16, 'class="c-secundario"')}<span class="t-corpo-m c-secundario">Rafael Souza começou o atendimento.</span><span class="t-legenda c-secundario">04/12/2026 às 11:32</span></li>
          <li class="item-atividade">${ic('circle-dot', 16, 'class="c-secundario"')}<span class="t-corpo-m c-secundario">Item criado a partir do pedido REQ0001024.</span><span class="t-legenda c-secundario">30/11/2026 às 10:12</span></li>
        </ol></section>
      <section class="col g-3" aria-labelledby="conversa"><h3 id="conversa" class="t-rotulo-m">Conversa com o atendimento</h3>
        ${nota('RS', 'Rafael Souza', 'Atendimento, hoje às 11:40', 'Olá, Carla. Já criei o seu perfil na VPN. Você consegue testar a conexão hoje à tarde?')}
        ${nota('CM', 'Carla Mendes (você)', 'hoje às 11:52', 'Consigo, sim. Testo depois das 14:00 e aviso por aqui.')}
        <form class="editor-nota" onsubmit="return false">
          <p class="editor-topo t-legenda c-secundario" id="editor-ajuda">${ic('message-square', 16)}A equipe de atendimento recebe sua mensagem e responde por aqui e por e-mail.</p>
          <label class="visualmente-oculto" for="mensagem">Mensagem</label>
          <textarea id="mensagem" placeholder="Escreva sua mensagem." aria-describedby="editor-ajuda"></textarea>
          <div class="editor-base">${ic('paperclip', 20, 'class="c-secundario"')}<span class="t-legenda c-terciario cresce">Ctrl + Enter envia</span>${botao('Enviar mensagem', { tipo: 'primario' })}</div>
        </form>
      </section>
      <div class="lin">${parcial ? botao('Cancelamento pedido', { tipo: 'terciario', desabilitado: true }) : botao('Pedir cancelamento', { tipo: 'terciario' })}</div>
    </li>
    ${itemFechado({ n: 'RITM0001311', titulo: 'Acesso ao ERP Financeiro', est: 'em_atendimento', para: ['BT', 'Bruno Tavares'], linhas: [['user-check', 'Aprovado por Henrique Lopes, gestor do Bruno, em 30/11 às 11:17. Com o Service Desk N1.'], ['clock', 'No prazo. Prazo previsto: até 07/12/2026 às 11:17.']], acao: 'Pedir cancelamento', parcial })}
    ${itemFechado({ n: 'RITM0001312', titulo: 'Acesso ao ERP Financeiro', est: 'aguardando_aprovacao', para: ['LN', 'Letícia Nogueira'], linhas: [['user-check', 'Aguardando aprovação de Henrique Lopes, gestor da Letícia.'], ['clock', 'Prazo previsto: 5 dias úteis depois da aprovação.']], acao: 'Cancelar item', parcial })}
    ${itemFechado({ n: 'RITM0001313', titulo: 'Acesso ao ERP Financeiro', est: 'aguardando_aprovacao', para: ['DF', 'Diego Farias'], linhas: [['user-check', 'Aguardando aprovação de Henrique Lopes, gestor do Diego.'], ['clock', 'Prazo previsto: 5 dias úteis depois da aprovação.']], acao: 'Cancelar item', parcial })}
    ${itemFechado({ n: 'RITM0001315', titulo: 'Notebook padrão', est: 'aguardando_aprovacao', para: ['DF', 'Diego Farias'], linhas: [['user-check', 'Aguardando aprovação de Henrique Lopes, gestor do Diego.'], ['clock', 'Prazo previsto: 5 dias úteis depois da aprovação.']], acao: 'Cancelar item', parcial })}
  </ul>
  <aside class="cartao col g-3 p-4 cresce" aria-labelledby="resumo18">
    <h2 id="resumo18" class="t-titulo-4">Resumo do pedido</h2>
    <dl class="col g-3" style="max-width:240px">
      <div class="campo-leitura"><dt class="t-rotulo-p c-secundario">Pedido por</dt><dd class="t-corpo-m">Carla Mendes (você)</dd></div>
      <div class="campo-leitura"><dt class="t-rotulo-p c-secundario">Enviado em</dt><dd class="t-corpo-m">30/11/2026 às 10:12</dd></div>
      <div class="campo-leitura"><dt class="t-rotulo-p c-secundario">Itens</dt><dd class="t-corpo-m">${parcial ? '5: 3 cancelados, 2 em atendimento' : '5: 3 aguardando aprovação, 2 em atendimento'}</dd></div>
    </dl>
    <p class="lin-topo g-2 t-corpo-m c-secundario">${ic('info', 16)}O estado do pedido acompanha os itens. Ele só é concluído quando todos os itens terminam.</p>
    ${parcial ? '' : `<div class="lin">${botao('Cancelar pedido', { tipo: 'terciario', href: cancelar })}</div>`}
  </aside>
</div>`;
}
function tela018(q) {
  return paginaPortal({ ...q, titulo: q.nome, atual: 'solicitacoes', links: NAV, conteudo: corpo018() });
}

// TELA-038 Cancelar pedido inteiro: diálogo sobre a TELA-018 (122:14439), erro
// (122:14904) e resultado parcial (122:14715).
function tela038(variante) {
  return (q) => {
    if (variante === 'parcial') return paginaPortal({ ...q, titulo: q.nome, atual: 'solicitacoes', links: NAV, conteudo: corpo018({ parcial: true }) });
    const selo = (alerta) => alerta
      ? `<span class="selo tom-alerta">${ic('triangle-alert', 14)}Em atendimento: só o time pode cancelar</span>`
      : `<span class="selo tom-neutro">${ic('circle', 14)}Será cancelado</span>`;
    const itens = [['RITM0001311', 'Acesso ao ERP Financeiro, Bruno Tavares', true], ['RITM0001312', 'Acesso ao ERP Financeiro, Letícia Nogueira'], ['RITM0001313', 'Acesso ao ERP Financeiro, Diego Farias'], ['RITM0001315', 'Notebook padrão, Diego Farias'], ['RITM0001314', 'Acesso à VPN, Carla Mendes', true]];
    const corpo = `${variante === 'erro' ? faixa('critico', 'circle-alert', 'Não foi possível cancelar agora. Nada foi alterado. Tente de novo em alguns minutos.') : ''}
<p class="t-corpo-m c-secundario">Cancelar o pedido cancela de uma vez todos os itens que ainda não começaram. O que já está com o time continua e recebe o seu pedido de cancelamento.</p>
<ul class="col g-2">${itens.map(([n, d, a]) => `<li class="lin quebra g-3 p-3" style="border:1px solid var(--borda-sutil);border-radius:var(--radius-m)"><span class="t-mono-p c-secundario">${n}</span><span class="t-corpo-m cresce">${d}</span>${selo(a)}</li>`).join('')}</ul>
<div class="campo"><label class="campo-rotulo" for="motivo">Motivo</label><textarea id="motivo" class="controle" style="height:112px" aria-describedby="motivo-ajuda">Projeto suspenso</textarea><p class="ajuda" id="motivo-ajuda">O motivo vai para cada item cancelado e para o time.</p></div>`;
    const dlg = modal({ id: 'cancelar', titulo: 'Cancelar o pedido REQ0001024?', largura: 'larga', classeTitulo: 't-titulo-3', rodapeRebaixado: true, voltar: QUADROS['44:4808'].arquivo, fecharAttrs: ir('44:4808'), corpo,
      rodape: `${botao('Voltar', { tipo: 'secundario', href: ir('44:4808') })}${botao('Cancelar pedido', { tipo: 'perigo', href: ir('122:14715') })}` });
    return paginaPortal({ ...q, titulo: q.nome, atual: 'solicitacoes', links: NAV, conteudo: corpo018({ cancelar: '' }), depois: dlg }).replace('<div class="quadro">', '<div class="quadro" inert>');
  };
}

// TELA-022 Aprovações (45:13527) e o diálogo de rejeitar com motivo (45:13800).
function tela022(rejeitar) {
  return (q) => {
    const itens = [
      ['APR0003312', 'Venceu em 03/12/2026 às 10:12', 'RITM0001313: Acesso ao ERP Financeiro para Diego Farias', 'Pedido por Carla Mendes, Vendas. Perfil: Consulta. Sem data de término.'],
      ['APR0003311', 'Venceu em 03/12/2026 às 10:12', 'RITM0001312: Acesso ao ERP Financeiro para Letícia Nogueira', 'Pedido por Carla Mendes, Vendas. Perfil: Consulta. Sem data de término.'],
      ['APR0003298', 'Expira na terça, 08/12, às 16:02', 'REQ0001019: Troca de teclado para Carla Mendes', 'Pedido por Carla Mendes, Vendas. Motivo: teclas com falha.'],
    ];
    const conteudo = `
<div class="col g-2"><h1 class="t-titulo-1">Aprovações</h1><p class="t-corpo-g c-secundario">Pedidos que dependem da sua decisão.</p></div>
${abas('Filtrar aprovações', [{ id: 'pendentes', t: 'Pendentes', n: 3, atual: true }, { id: 'decididas', t: 'Decididas', n: 12 }])}
<div id="painel" role="tabpanel" aria-labelledby="aba-pendentes"><ul class="col g-4">
${itens.map(([n, prazo, tit, desc], i) => `<li class="cartao-padrao col g-2 p-4" style="max-width:800px;border-radius:var(--radius-m)">
  <div class="lin g-2"><span class="t-mono-p c-secundario">${n}</span>${estado('aguardando_aprovacao')}<span class="t-legenda c-secundario">${prazo}</span></div>
  <h2 class="t-corpo-m-forte">${tit}</h2><p class="t-corpo-m c-secundario">${desc}</p>
  <div class="lin g-2">${botao('Aprovar', { tipo: 'primario', icone: 'thumbs-up' })}${botao('Rejeitar', { tipo: 'secundario', icone: 'thumbs-down', href: i === 0 && !rejeitar ? ir('45:13800') : '' })}${botao('Ver o pedido', { tipo: 'terciario' })}</div>
</li>`).join('')}
</ul></div>
<p class="t-corpo-m c-secundario">Aprovar ou rejeitar vale só para o item mostrado. Ao rejeitar, você informa o motivo e quem pediu é avisado.</p>`;
    const dlg = rejeitar ? modal({ id: 'rejeitar', titulo: 'Rejeitar o acesso de Diego Farias?', voltar: QUADROS['45:13527'].arquivo, fecharAttrs: 'href="' + QUADROS['45:13527'].arquivo + '"',
      corpo: `<p class="lin-topo g-3 t-corpo-m">${ic('triangle-alert', 20, 'class="c-critico"')}O RITM0001313 será cancelado e Carla Mendes receberá o motivo. Os outros itens do pedido continuam.</p>
<div class="campo"><label class="campo-rotulo" for="motivo">Motivo da rejeição</label><textarea id="motivo" class="controle" style="height:112px" placeholder="Diego ainda não concluiu o treinamento do ERP Financeiro." aria-describedby="motivo-ajuda"></textarea><p class="ajuda" id="motivo-ajuda">O motivo fica no histórico e vai no e-mail para a solicitante.</p></div>`,
      rodape: `${botao('Voltar', { tipo: 'secundario', href: ir('45:13527') })}${botao('Rejeitar pedido', { tipo: 'perigo', href: ir('45:13527') })}` }) : '';
    const html = paginaPortal({ ...q, titulo: q.nome, atual: 'nenhum', links: NAV, conteudo, depois: dlg, pessoa: HL });
    return rejeitar ? html.replace('<div class="quadro">', '<div class="quadro" inert>') : html;
  };
}

// TELA-042 Decidir aprovação pelo chat: padrão (123:22751), erro de comentário
// (123:22956), aprovada (123:23068) e já decidida (123:23159).
function tela042(variante) {
  return (q) => {
    const decidida = variante === 'aprovada' || variante === 'ja';
    const leitura = (r, v, w) => `<div class="campo-leitura"${w ? ` style="width:${w}px"` : ''}><dt class="t-rotulo-p c-secundario">${r}</dt><dd class="t-corpo-m">${v}</dd></div>`;
    const topo = variante === 'aprovada' ? faixa('sucesso', 'circle-check', 'Você aprovou às 11:17. Carla Mendes e o time de Sistemas foram avisados.', { fechar: true })
      : variante === 'ja' ? faixa('informacao', 'info', 'Esta aprovação já foi decidida em 30/11 às 11:17', { fechar: true })
        : faixa('informacao', 'info', 'Você chegou aqui pelo botão do Microsoft Teams. Abrir esta página não decide nada: a decisão só vale quando você confirma.', { fechar: true });
    const erro = variante === 'erro';
    const comentario = decidida ? '' : `<div class="campo"><label class="campo-rotulo" for="comentario">Comentário</label><textarea id="comentario" class="controle" style="height:112px${erro ? ';border-color:var(--estado-critico-solido)' : ''}" ${erro ? 'aria-invalid="true" ' : 'placeholder="Ex.: aprovado até o fim do projeto" '}aria-describedby="comentario-ajuda"></textarea>${erro ? `<p class="erro-campo lin g-1" id="comentario-ajuda">${ic('circle-alert', 16)}Para rejeitar, escreva o motivo. Carla Mendes vai ler este comentário.</p>` : '<p class="ajuda" id="comentario-ajuda">Obrigatório para rejeitar. Opcional para aprovar.</p>'}</div>`;
    const acoes = decidida ? botao('Ver minhas aprovações', { tipo: 'secundario', href: ir('45:13527') })
      : `${botao('Aprovar', { tipo: 'primario', icone: 'check', href: ir('123:23068') })}${botao('Rejeitar', { tipo: 'secundario', icone: 'x', href: erro ? '' : ir('123:22956') })}`;
    const conteudo = `
<div class="col g-5" style="max-width:640px;width:100%;margin-inline:auto">
  ${topo}
  <h1 class="t-titulo-2">${decidida ? 'Aprovação APR0003310' : 'Aprovar o acesso do Bruno ao ERP?'}</h1>
  <section class="cartao col g-3 p-4" aria-labelledby="item-apr">
    <div class="lin g-2"><span class="selo-tipo">APR</span><span class="t-mono-m c-secundario">APR0003310</span>${decidida ? estado('aprovada') : estado('pendente')}</div>
    <h2 id="item-apr" class="t-titulo-4">RITM0001311 Acesso ao ERP Financeiro</h2>
    <div class="col g-3"><dl class="lin g-4 dl-linha">${leitura('Para', 'Bruno Tavares', 191)}${leitura('Pedido por', 'Carla Mendes', 191)}${leitura('Pedido em', '30/11/2026 às 10:12', 191)}</dl><dl class="col g-3">
    ${leitura('Justificativa', 'Bruno, Letícia e Diego vão acompanhar o fechamento de pedidos do time de Vendas a partir de dezembro.')}
    ${variante === 'aprovada' ? leitura('Decisão', 'Aprovada por você agora, pelo Teams') : variante === 'ja' ? leitura('Decisão', 'Aprovada por Henrique Lopes em 30/11 às 11:17, pelo Teams') : ''}</dl></div>
  </section>
  ${comentario}
  <div class="lin g-2 pilha-estreita">${acoes}</div>
</div>`;
    return paginaPortal({ ...q, titulo: q.nome, atual: 'nenhum', carrinho: 0, links: NAV, conteudo, pessoa: HL });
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
  '39:6659': tela016,
  '44:3889': tela017,
  '44:4808': tela018,
  '45:13527': tela022(false),
  '45:13800': tela022(true),
  '122:14439': tela038('dialogo'),
  '122:14715': tela038('parcial'),
  '122:14904': tela038('erro'),
  '123:22751': tela042('padrao'),
  '123:22956': tela042('erro'),
  '123:23068': tela042('aprovada'),
  '123:23159': tela042('ja'),
};
