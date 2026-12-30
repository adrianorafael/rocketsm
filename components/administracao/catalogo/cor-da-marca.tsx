'use client';
/**
 * O campo da cor da marca e a prévia no tema claro (spec 0032, seção 17,
 * TELA-216 e TELA-217): a razão de contraste do texto branco sai em número,
 * e abaixo de 4,5 o salvar fica preso (o banco recusa de novo). A prévia
 * recebe a cor pelo CSSOM (`style.setProperty` num ref), que a CSP aceita;
 * atributo `style` não (`tests/unit/telas-tema.test.ts`).
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { COR_DE_FABRICA, coresDoBotao, situacaoDaCor } from '@/lib/dominio/catalogo/marca';

export { situacaoDaCor };
import { Icone } from '@/components/ui/icone';

const formatarRazao = (r: number) => r.toFixed(2).replace('.', ',');

export function CampoDaCor({ id, rotulo, valor, aoMudar, ajuda }: {
  id: string; rotulo: string; valor: string; aoMudar: (v: string) => void; ajuda: string;
}) {
  const s = situacaoDaCor(valor);
  const descricao = `${id}-ajuda ${id}-contraste`;
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="flex items-center gap-2">
        <input type="color" className="amostra-de-cor" aria-label={`${rotulo}: seletor`} value={(s.cor ?? COR_DE_FABRICA).toLowerCase()}
          onChange={(e) => aoMudar(e.target.value.toUpperCase())} />
        <input id={id} className="controle font-mono" value={valor} maxLength={7} placeholder="#RRGGBB" spellCheck={false}
          aria-invalid={Boolean(s.problema)} aria-describedby={descricao} onChange={(e) => aoMudar(e.target.value)} />
      </div>
      <p id={`${id}-ajuda`} className="ajuda">{ajuda}</p>
      <p id={`${id}-contraste`} className={s.problema ? 'erro-campo' : 'ajuda'} aria-live="polite">
        {s.problema ?? (s.razao !== null
          ? <><Icone nome="circle-check" /> {`Texto branco sobre a cor: ${formatarRazao(s.razao)}:1, passa no AA.`}</>
          : null)}
      </p>
    </div>
  );
}

/** A prévia do botão principal no tema claro, com a cor (ou a herdada); o topo é neutro, como no portal. */
export function PreviaDaMarca({ cor, titulo, children }: { cor: string | null; titulo: string; children?: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    if (!cor) {
      for (const v of ['--previa-fundo', '--previa-hover']) el.style.removeProperty(v);
      return;
    }
    const c = coresDoBotao(cor);
    el.style.setProperty('--previa-fundo', c.fundo);
    el.style.setProperty('--previa-hover', c.hover);
  }, [cor]);
  return (
    <div ref={caixa} className="previa-da-marca" data-testid="previa-da-marca" data-cor={cor ?? ''}>
      <div className="previa-da-marca-topo">{titulo}</div>
      <div className="previa-da-marca-corpo">
        {children}
        <span className="previa-da-marca-botao">Pedir</span>
      </div>
    </div>
  );
}
