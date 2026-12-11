/**
 * EstadoVazio (PADRAO-05): no lugar exato do conteúdo e só na região que
 * falhou; ícone e texto, nunca imagem (handoff, seção 5).
 */
import type { ReactNode } from 'react';
import { Icone, type NomeDoIcone } from './icone';

export function EstadoVazio({ icone, titulo, texto, acao, erro, nivel = 2 }: { icone: NomeDoIcone; titulo: string; texto?: string; acao?: ReactNode; erro?: boolean; nivel?: 1 | 2 }) {
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className={`estado-vazio${erro ? ' tom-erro' : ''}`}>
      <span className="icone-vazio"><Icone nome={icone} tamanho={24} /></span>
      <div className="flex flex-col gap-2 max-w-(--layout-coluna-estreita)">
        <Titulo className="t-titulo-4" tabIndex={nivel === 1 ? -1 : undefined}>{titulo}</Titulo>
        {texto ? <p className="t-corpo-m text-texto-secundario">{texto}</p> : null}
      </div>
      {acao}
    </div>
  );
}
