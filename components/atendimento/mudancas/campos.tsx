'use client';
/**
 * Campos de formulário das telas de mudança (spec 0026): rótulo, ajuda, erro
 * ligado por `aria-describedby` e `aria-invalid`; o valor fica no estado de
 * quem usa, para a recusa do servidor não apagar o que a pessoa escreveu.
 */
import type { ReactNode } from 'react';
import { Icone } from '@/components/ui/icone';

type Base = { id: string; rotulo: string; erro?: string | null; ajuda?: string; obrigatorio?: boolean };

function Moldura({ id, rotulo, erro, ajuda, children }: Base & { children: ReactNode }) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      {children}
      {ajuda ? <p className="ajuda" id={`${id}-ajuda`}>{ajuda}</p> : null}
      {erro ? <p className="erro-campo" id={`${id}-erro`}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </div>
  );
}

const descricao = (id: string, erro?: string | null, ajuda?: string) =>
  [ajuda ? `${id}-ajuda` : null, erro ? `${id}-erro` : null].filter(Boolean).join(' ') || undefined;

export function CampoDeTexto({ valor, aoMudar, tipo = 'text', aoSair, desabilitado, ...p }: Base & {
  valor: string; aoMudar: (v: string) => void; tipo?: 'text' | 'datetime-local' | 'number'; aoSair?: () => void; desabilitado?: boolean;
}) {
  return (
    <Moldura {...p}>
      <input
        id={p.id} type={tipo} className="controle" value={valor} disabled={desabilitado} required={p.obrigatorio}
        aria-invalid={p.erro ? true : undefined} aria-describedby={descricao(p.id, p.erro, p.ajuda)}
        onChange={(e) => aoMudar(e.target.value)} onBlur={aoSair}
      />
    </Moldura>
  );
}

export function CampoLongo({ valor, aoMudar, desabilitado, ...p }: Base & { valor: string; aoMudar: (v: string) => void; desabilitado?: boolean }) {
  return (
    <Moldura {...p}>
      <textarea
        id={p.id} className="controle" value={valor} disabled={desabilitado} required={p.obrigatorio}
        aria-invalid={p.erro ? true : undefined} aria-describedby={descricao(p.id, p.erro, p.ajuda)}
        onChange={(e) => aoMudar(e.target.value)}
      />
    </Moldura>
  );
}

export function CampoDeEscolha({ valor, aoMudar, opcoes, desabilitado, aoSair, ...p }: Base & {
  valor: string; aoMudar: (v: string) => void; opcoes: [string, string][]; desabilitado?: boolean; aoSair?: () => void;
}) {
  return (
    <Moldura {...p}>
      <div className="controle-com-icone">
        <select
          id={p.id} className="controle" value={valor} disabled={desabilitado} required={p.obrigatorio}
          aria-invalid={p.erro ? true : undefined} aria-describedby={descricao(p.id, p.erro, p.ajuda)}
          onChange={(e) => aoMudar(e.target.value)} onBlur={aoSair}
        >
          {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
        <Icone nome="chevron-down" tamanho={16} />
      </div>
    </Moldura>
  );
}
