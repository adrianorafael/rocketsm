/*
 * Comportamento mínimo do protótipo HTML do FeedSM, sem dependência externa.
 * Script clássico (sem módulos), para funcionar aberto como arquivo local.
 *  1. Tema: ?tema=escuro liga data-tema="escuro" e passa adiante nos links internos.
 *  2. Diálogo: <dialog data-abrir> abre com showModal() (foco preso pelo navegador);
 *     Esc leva ao destino do botão Voltar do quadro (data-voltar).
 *  3. Abas: setas, Home e End movem o foco entre as abas; Enter segue o link.
 *  4. Avanço temporizado: <body data-avancar="arquivo.html" data-espera="1500">.
 *  5. Troca de quadro: o foco vai para o h1 (handoff, seção 4), menos quando há diálogo.
 *  6. Abaixo de 768 px: o botão Menu ([data-menu]) mostra e esconde a navegação, e o
 *     seletor de seção (select[data-navegar]) leva ao quadro da opção (data-href).
 */
(function () {
  'use strict';
  var params = new URLSearchParams(window.location.search);
  var tema = params.get('tema') === 'escuro' ? 'escuro' : null;
  if (tema) document.documentElement.setAttribute('data-tema', tema);

  function comTema(href) {
    if (!tema || !href || href.charAt(0) === '#' || /^[a-z]+:/i.test(href)) return href;
    return href + (href.indexOf('?') >= 0 ? '&' : '?') + 'tema=' + tema;
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (tema) {
      Array.prototype.forEach.call(document.querySelectorAll('a[href]'), function (a) {
        a.setAttribute('href', comTema(a.getAttribute('href')));
      });
    }

    var dialogo = document.querySelector('dialog[data-abrir]');
    if (dialogo && typeof dialogo.showModal === 'function') {
      dialogo.showModal();
      dialogo.addEventListener('cancel', function (ev) {
        var voltar = dialogo.getAttribute('data-voltar');
        if (voltar) { ev.preventDefault(); window.location.href = comTema(voltar); }
      });
    } else {
      var h1 = document.querySelector('main h1');
      if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
    }

    Array.prototype.forEach.call(document.querySelectorAll('[role="tablist"]'), function (lista) {
      var abas = Array.prototype.slice.call(lista.querySelectorAll('[role="tab"]'));
      lista.addEventListener('keydown', function (ev) {
        var i = abas.indexOf(document.activeElement);
        if (i < 0) return;
        var alvo = null;
        if (ev.key === 'ArrowRight') alvo = abas[(i + 1) % abas.length];
        else if (ev.key === 'ArrowLeft') alvo = abas[(i - 1 + abas.length) % abas.length];
        else if (ev.key === 'Home') alvo = abas[0];
        else if (ev.key === 'End') alvo = abas[abas.length - 1];
        if (alvo) { ev.preventDefault(); abas.forEach(function (a) { a.tabIndex = -1; }); alvo.tabIndex = 0; alvo.focus(); }
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-menu]'), function (botao) {
      botao.addEventListener('click', function () {
        var aberto = document.body.classList.toggle('menu-aberto');
        botao.setAttribute('aria-expanded', aberto ? 'true' : 'false');
      });
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || !document.body.classList.contains('menu-aberto')) return;
      document.body.classList.remove('menu-aberto');
      var botao = document.querySelector('[data-menu]');
      if (botao) { botao.setAttribute('aria-expanded', 'false'); botao.focus(); }
    });
    Array.prototype.forEach.call(document.querySelectorAll('select[data-navegar]'), function (sel) {
      sel.addEventListener('change', function () {
        var href = sel.options[sel.selectedIndex].getAttribute('data-href');
        if (href) window.location.href = comTema(href);
      });
    });

    var avancar = document.body.getAttribute('data-avancar');
    if (avancar) {
      var espera = parseInt(document.body.getAttribute('data-espera') || '1500', 10);
      window.setTimeout(function () { window.location.href = comTema(avancar); }, espera);
    }
  });
})();
