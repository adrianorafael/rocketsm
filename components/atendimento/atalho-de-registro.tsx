'use client';
/**
 * "Registrar incidente" e a tecla N nas páginas da fila (spec 0024, RF-IN20;
 * RN-773 e WCAG 2.1.4): o atalho só vale fora de campo e de diálogo aberto, e
 * a pessoa o desliga (a escolha fica num cookie, sem dado pessoal). Ao lado,
 * "Registrar pedido" (TELA-118) para agente e coordenador (PEND-622).
 */
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { rota } from '@/lib/rotas';
import { BotaoLink } from '@/components/ui/botao';

export const COOKIE_DOS_ATALHOS = 'feedsm-atalhos';

function desligadoNoCookie(): boolean {
  return document.cookie.split('; ').includes(`${COOKIE_DOS_ATALHOS}=desligados`);
}

/** O foco está num lugar onde a tecla é texto ou escolha. */
function escrevendo(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  return alvo.isContentEditable || alvo.closest('input, textarea, select, [contenteditable="true"], dialog[open]') !== null;
}

export function AtalhoDeRegistro({ pedido = false }: { pedido?: boolean }) {
  const router = useRouter();
  const [desligado, setDesligado] = useState(true);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o cookie só existe no navegador
    setDesligado(desligadoNoCookie());
  }, []);

  useEffect(() => {
    if (desligado) return;
    function tecla(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'n' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || escrevendo(e.target)) return;
      e.preventDefault();
      router.push(rota('incidentes.registrar'));
    }
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [desligado, router]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <BotaoLink tipo="primario" href={rota('incidentes.registrar')}>Registrar incidente</BotaoLink>
      {/* Sem tecla própria: o N fica só para o incidente (PEND-622). */}
      {pedido ? <BotaoLink href={rota('pedido.registrar')}>Registrar pedido</BotaoLink> : null}
      <label className="opcao">
        <input
          type="checkbox" checked={desligado}
          onChange={(e) => {
            const valor = e.target.checked;
            document.cookie = `${COOKIE_DOS_ATALHOS}=${valor ? 'desligados' : 'ligados'}; Path=/; Max-Age=31536000; SameSite=Lax`;
            setDesligado(valor);
          }}
        />
        Desligar atalhos de uma tecla
      </label>
    </div>
  );
}
