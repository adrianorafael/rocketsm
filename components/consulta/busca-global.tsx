'use client';
/**
 * O campo de busca da barra superior (spec 0029, RF-CO15): abre o painel por
 * clique ou por Ctrl+K (Cmd+K no macOS). O painel só é baixado quando abre
 * (o JavaScript das telas do console não cresce por causa dele).
 */
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { Icone } from '@/components/ui/icone';

const PainelDeBusca = dynamic(() => import('./painel-de-busca').then((m) => m.PainelDeBusca), { ssr: false });

export function BuscaGlobal({ atendimento, administrador }: { atendimento: boolean; administrador: boolean }) {
  const [aberto, setAberto] = useState(false);
  const [usado, setUsado] = useState(false);

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setUsado(true);
        setAberto(true);
      }
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, []);

  return (
    <>
      <button
        type="button" className="busca-topo controle" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
        onClick={() => { setUsado(true); setAberto(true); }}
      >
        <Icone nome="search" />
        <span className="t-corpo-m">Buscar</span>
        <kbd className="t-legenda">Ctrl K</kbd>
      </button>
      {usado ? <PainelDeBusca aberto={aberto} aoFechar={() => setAberto(false)} atendimento={atendimento} administrador={administrador} /> : null}
    </>
  );
}
