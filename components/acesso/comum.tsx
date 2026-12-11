/**
 * Peças das telas de entrada (spec 0018): cabeçalho da tela, erro de campo,
 * faixa de erro que fecha e o botão "Voltar para o login" ou "Sair", que
 * encerra a sessão pela ação `sair` (POST, SD-054), nunca por link.
 */
import type { ReactNode } from 'react';
import { sair } from '@/app/_acoes/autenticacao';
import { Icone } from '@/components/ui/icone';

export function CabecalhoDeAcesso({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="t-titulo-1" tabIndex={-1}>{titulo}</h1>
      {children ? <p className="t-corpo-g text-texto-secundario">{children}</p> : null}
    </div>
  );
}

export function ErroDeCampo({ id, texto }: { id: string; texto: string }) {
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

/** Sai desta sessão e volta ao login. */
export function BotaoSair({ rotulo }: { rotulo: string }) {
  return (
    <form action={sair}>
      <button type="submit" className="link-acesso">{rotulo}</button>
    </form>
  );
}
