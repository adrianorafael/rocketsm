'use client';
/**
 * Na troca de rota, o foco vai para o `h1` do conteúdo (RF-T04, handoff,
 * seção 4). Na primeira carga não mexe: o leitor de tela já começa pelo topo.
 *
 * O caminho muda quando a rota nova entra na tela, e nas rotas com
 * `loading.tsx` ela entra primeiro como esqueleto (`[data-esqueleto]`), sem o
 * título; o conteúdo chega depois, pelo streaming. Por isso o foco espera,
 * com um `MutationObserver` em `#conteudo`, o `h1` que esteja fora de um
 * esqueleto (PEND-160). O título que o próprio `loading.tsx` de um segmento
 * desenha (Minhas solicitações, quadro 44:4190) fica dentro do esqueleto e
 * não recebe o foco: ele some quando o conteúdo chega.
 *
 * O Next 16.5 não move o foco na navegação ("the new handler leaves focus
 * unchanged", node_modules/next/dist/docs/app/guides/upgrading/version-16.md),
 * então nada aqui disputa com ele. A mesma troca fecha a gaveta do menu
 * (`details.menu-portal`), que o layout mantém montada entre as páginas.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Desiste de esperar o título depois deste tempo (rota que falhou sem `h1`, por exemplo). */
const ESPERA_MAXIMA_MS = 15000;

/** O `h1` do conteúdo já carregado, ou null enquanto só há esqueleto. */
function tituloPronto(conteudo: HTMLElement): HTMLElement | null {
  if (conteudo.querySelector('[data-esqueleto]')) return null;
  return conteudo.querySelector<HTMLElement>('h1');
}

function focar(h1: HTMLElement) {
  if (!h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
  h1.focus();
}

export function FocoNoTitulo() {
  const caminho = usePathname();
  const primeiro = useRef(true);
  useEffect(() => {
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    document.querySelectorAll<HTMLDetailsElement>('details.menu-portal[open]').forEach((d) => { d.open = false; });
    const conteudo = document.getElementById('conteudo');
    if (!conteudo) return;
    const agora = tituloPronto(conteudo);
    if (agora) {
      focar(agora);
      return;
    }
    const observador = new MutationObserver(() => {
      const h1 = tituloPronto(conteudo);
      if (!h1) return;
      encerrar();
      focar(h1);
    });
    const prazo = window.setTimeout(() => encerrar(), ESPERA_MAXIMA_MS);
    function encerrar() {
      observador.disconnect();
      window.clearTimeout(prazo);
    }
    observador.observe(conteudo, { childList: true, subtree: true });
    return encerrar;
  }, [caminho]);
  return null;
}
