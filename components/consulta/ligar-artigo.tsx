'use client';
/**
 * O `[[` na caixa de texto do artigo (spec 0035, RF-BC11): ao digitar `[[`
 * e duas letras, a lista mostra os artigos que a pessoa lê (a mesma leitura
 * da lista da base) e a escolha troca o `[[termo` por `[título](KB...)`.
 * Setas escolhem, Enter insere, Esc fecha. O resultado é anunciado.
 */
import { type KeyboardEvent, type RefObject, useEffect, useRef, useState } from 'react';
import { listarArtigos } from '@/app/_acoes/conhecimento';
import { inserirLigacao, termoDaLigacao } from '@/lib/dominio/conhecimento/ligacao';

type Achado = { numero: string; titulo: string };

export function useLigacaoDeArtigo(campo: RefObject<HTMLTextAreaElement | null>, aoTrocar: (texto: string) => void) {
  const [aberta, setAberta] = useState<{ inicio: number; termo: string } | null>(null);
  const [achados, setAchados] = useState<Achado[]>([]);
  const [ativo, setAtivo] = useState(0);
  const [aviso, setAviso] = useState('');
  const pedido = useRef(0);

  useEffect(() => {
    if (aberta === null || aberta.termo.length < 2) return;
    const meu = ++pedido.current;
    const espera = setTimeout(() => {
      const fd = new FormData();
      fd.set('termo', aberta.termo);
      fd.set('estado', 'publicado'); // só o publicado é lido como link (RF-BC11)
      void listarArtigos(null, fd).then((r) => {
        if (meu !== pedido.current) return;
        const itens = r.ok ? r.valor.slice(0, 8).map((x) => ({ numero: x.numero, titulo: x.titulo })) : [];
        setAchados(itens);
        setAtivo(0);
        setAviso(r.ok ? (itens.length === 0 ? 'Nenhum artigo encontrado.' : `${itens.length} artigo(s). Setas escolhem, Enter insere.`) : 'A busca falhou.');
      }).catch(() => { if (meu === pedido.current) setAviso('A busca falhou.'); });
    }, 250);
    return () => clearTimeout(espera);
  }, [aberta]);

  // Só os achados do termo aberto contam: o termo curto ou fechado esconde a lista.
  const visiveis = aberta !== null && aberta.termo.length >= 2 ? achados : [];

  /** Chame no `onChange` e no `onSelect` da caixa de texto. */
  function conferir() {
    const t = campo.current;
    if (!t) return;
    const achado = termoDaLigacao(t.value, t.selectionStart);
    setAberta((antes) => (achado?.inicio === antes?.inicio && achado?.termo === antes?.termo ? antes : achado));
  }

  function inserir(a: Achado) {
    const t = campo.current;
    if (!t || aberta === null) return;
    const r = inserirLigacao(t.value, aberta.inicio, t.selectionStart, a);
    aoTrocar(r.texto);
    setAberta(null);
    setAchados([]);
    setAviso(`Link para ${a.numero} inserido.`);
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(r.cursor, r.cursor); });
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (aberta === null) return;
    if (e.key === 'Escape') { e.preventDefault(); setAberta(null); setAchados([]); return; }
    if (visiveis.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setAtivo((i) => (i + 1) % visiveis.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAtivo((i) => (i - 1 + visiveis.length) % visiveis.length); }
    else if (e.key === 'Enter') { e.preventDefault(); inserir(visiveis[Math.min(ativo, visiveis.length - 1)] as Achado); }
  }

  const painel = (
    <>
      <span className="visualmente-oculto" aria-live="polite">{aviso}</span>
      {visiveis.length > 0 ? (
        <ul id="ligar-artigo" role="listbox" aria-label="Artigos para ligar" className="cartao flex flex-col p-1">
          {visiveis.map((a, i) => (
            <li key={a.numero} id={`ligar-artigo-${i}`} role="option" aria-selected={i === ativo}
              className={`px-3 py-2 cursor-pointer ${i === ativo ? 'bg-superficie-rebaixada' : ''}`}
              onMouseDown={(e) => { e.preventDefault(); inserir(a); }}>
              <span className="t-mono-m">{a.numero}</span>{' '}{a.titulo}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
  const atributos = {
    'aria-autocomplete': 'list' as const,
    'aria-controls': visiveis.length > 0 ? 'ligar-artigo' : undefined,
    'aria-activedescendant': visiveis.length > 0 ? `ligar-artigo-${Math.min(ativo, visiveis.length - 1)}` : undefined,
  };
  return { painel, conferir, aoTeclar, atributos };
}
