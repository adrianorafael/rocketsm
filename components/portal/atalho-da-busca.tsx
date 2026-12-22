'use client';
/**
 * A tecla `/` fora de campo de texto leva o foco à busca do cabeçalho
 * (spec 0025, RF-O01; TELA-010). Sem script inline: um Client Component
 * que só escuta o teclado. Abaixo de 768 px o campo visível é o da gaveta,
 * que só aparece com o menu aberto; aí a tecla não faz nada.
 */
import { useEffect } from 'react';

function emCampoDeTexto(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  return alvo.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName);
}

export function AtalhoDaBusca() {
  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || emCampoDeTexto(e.target)) return;
      const campo = [...document.querySelectorAll<HTMLInputElement>('input[data-busca-do-portal]')].find((c) => c.offsetParent !== null);
      if (!campo) return;
      e.preventDefault();
      campo.focus();
    }
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, []);
  return null;
}
