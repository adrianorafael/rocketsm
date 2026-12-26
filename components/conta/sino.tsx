'use client';
/**
 * O sino (spec 0030, RF-CP27 a CP32; TELA-114). Desenhado sem número: a
 * contagem vem por GET depois de montar, na navegação (no máximo 1 a cada
 * 10 s), ao abrir o painel e a cada 60 s com a aba visível; para depois de 15
 * minutos sem interação e com 401 ou 403. O painel só é baixado ao abrir.
 */
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icone } from '@/components/ui/icone';
import {
  INTERVALO_DA_ATUALIZACAO_MS, nomeDoSino, perguntarNaNavegacao, perguntarNoRitmo, rotuloDoContador,
} from '@/lib/dominio/conta/notificacoes';
import { rota } from '@/lib/rotas';

const Painel = dynamic(() => import('./painel-de-notificacoes').then((m) => m.PainelDeNotificacoes), { ssr: false });

export function Sino() {
  const [naoLidas, setNaoLidas] = useState<number | null>(null);
  const [aberto, setAberto] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  const caminho = usePathname();
  const area = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const anterior = useRef<number | null>(null);
  const ultimaPergunta = useRef(0);
  const ultimaInteracao = useRef(0);
  const parado = useRef(false);

  /** A contagem lida por qualquer caminho: o aumento é anunciado sem mover o foco. */
  const receber = useCallback((n: number) => {
    if (anterior.current !== null && n > anterior.current) setAnuncio(nomeDoSino(n));
    anterior.current = n;
    setNaoLidas(n);
  }, []);
  const encerrar = useCallback(() => { parado.current = true; }, []);

  const perguntar = useCallback(async () => {
    if (parado.current) return;
    ultimaPergunta.current = Date.now();
    try {
      const r = await fetch(rota('api.conta.notificacoes-contagem'), { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 401 || r.status === 403) return encerrar();
      if (!r.ok) return;
      const corpo: unknown = await r.json();
      const n = (corpo as { naoLidas?: unknown }).naoLidas;
      if (typeof n === 'number') receber(n);
    } catch {
      // Falha de leitura: o sino fica sem número novo (RF-CP27).
    }
  }, [receber, encerrar]);

  useEffect(() => {
    if (perguntarNaNavegacao(Date.now(), ultimaPergunta.current)) void perguntar();
  }, [caminho, perguntar]);

  useEffect(() => {
    ultimaInteracao.current = Date.now();
    const interagiu = () => {
      const estavaAusente = !perguntarNoRitmo({ agora: Date.now(), visivel: true, ultimaInteracao: ultimaInteracao.current });
      ultimaInteracao.current = Date.now();
      if (estavaAusente) void perguntar();
    };
    const visibilidade = () => { if (document.visibilityState === 'visible') interagiu(); };
    window.addEventListener('pointerdown', interagiu);
    window.addEventListener('keydown', interagiu);
    document.addEventListener('visibilitychange', visibilidade);
    const relogio = window.setInterval(() => {
      const visivel = document.visibilityState === 'visible';
      if (perguntarNoRitmo({ agora: Date.now(), visivel, ultimaInteracao: ultimaInteracao.current })) void perguntar();
    }, INTERVALO_DA_ATUALIZACAO_MS);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener('pointerdown', interagiu);
      window.removeEventListener('keydown', interagiu);
      document.removeEventListener('visibilitychange', visibilidade);
    };
  }, [perguntar]);

  const fechar = useCallback((devolverFoco: boolean) => {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  }, []);

  // Sem véu e sem prender o foco: Esc e o clique fora fecham (seção 5).
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); fechar(true); } };
    const fora = (e: PointerEvent) => { if (!area.current?.contains(e.target as Node)) fechar(false); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fora);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.removeEventListener('pointerdown', fora);
    };
  }, [aberto, fechar]);

  return (
    <div className="sino-area" ref={area}>
      <button
        type="button" ref={botao} className="botao-icone sino" aria-haspopup="dialog" aria-expanded={aberto}
        onClick={() => { if (aberto) fechar(true); else { setAberto(true); void perguntar(); } }}
      >
        <Icone nome="bell" />
        <span className="visualmente-oculto">{nomeDoSino(naoLidas)}</span>
        {naoLidas !== null && naoLidas > 0 ? <span className="contagem-sino" aria-hidden="true">{rotuloDoContador(naoLidas)}</span> : null}
      </button>
      <span role="status" className="visualmente-oculto">{anuncio}</span>
      {aberto ? <Painel aoFechar={fechar} aoContar={receber} aoPerderSessao={encerrar} /> : null}
    </div>
  );
}
