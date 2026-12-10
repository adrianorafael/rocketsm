// Página 05 do Figma: portal do usuário (J-01, pontos de partida 1 e 2).
import { ic, ir, botao, faixa, paginaPortal } from '../base.mjs';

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

export const TELAS = {
  '38:813': tela010,
};
