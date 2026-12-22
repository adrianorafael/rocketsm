'use client';
/**
 * Área de texto da nota com formatação (spec 0024, RF-IN12): barra de botões,
 * atalhos (`Ctrl` com B, I e K), o Markdown visível no texto e "Visualizar",
 * que mostra o resultado pelo mesmo renderizador da linha do tempo. `Ctrl` +
 * `Enter` envia.
 */
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { aplicarMarca, MARCAS, type Marca } from '@/lib/dominio/atendimento/marcas';
import { NotaFormatada } from '@/components/portal/conteudo-do-artigo';

export function CampoDeNota({ rotulo, valor, aoMudar, aoEnviar, erroId }: {
  rotulo: string; valor: string; aoMudar: (v: string) => void; aoEnviar: () => void; erroId?: string;
}) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const selecao = useRef<{ inicio: number; fim: number } | null>(null);
  const [previa, setPrevia] = useState(false);

  // Depois do botão, devolve o foco e a seleção ao texto.
  useLayoutEffect(() => {
    const s = selecao.current;
    if (s === null || area.current === null) return;
    selecao.current = null;
    area.current.focus();
    area.current.setSelectionRange(s.inicio, s.fim);
  }, [valor]);

  function marcar(marca: Marca) {
    const a = area.current;
    if (a === null) return;
    const novo = aplicarMarca({ texto: a.value, inicio: a.selectionStart, fim: a.selectionEnd }, marca);
    selecao.current = novo;
    aoMudar(novo.texto);
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      aoEnviar();
      return;
    }
    const achada = (Object.keys(MARCAS) as Marca[]).find((m) => MARCAS[m].atalho === e.key.toLowerCase());
    if (achada) {
      e.preventDefault();
      marcar(achada);
    }
  }

  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="atd-barra" role="toolbar" aria-label="Formatação">
        {(Object.keys(MARCAS) as Marca[]).map((m) => (
          <button key={m} type="button" disabled={previa} onClick={() => marcar(m)}>{MARCAS[m].rotulo}</button>
        ))}
        <button type="button" aria-pressed={previa} onClick={() => setPrevia((p) => !p)}>Visualizar</button>
      </div>
      {previa ? (
        <section className="atd-previa" aria-label="Como a nota vai aparecer">
          {valor.trim() === '' ? <p className="ajuda">Nada escrito ainda.</p> : <NotaFormatada texto={valor} />}
        </section>
      ) : null}
      {previa ? null : (
        <textarea
          id={id} ref={area} className="controle" value={valor} onChange={(e) => aoMudar(e.target.value)} onKeyDown={aoTeclar}
          aria-invalid={erroId ? true : undefined} aria-describedby={`${id}-dica${erroId ? ` ${erroId}` : ''}`}
        />
      )}
      <p className="ajuda" id={`${id}-dica`}>Ctrl + Enter envia. Negrito, itálico, lista, link e código.</p>
    </div>
  );
}
