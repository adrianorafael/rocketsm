'use client';
/**
 * Menu de conta do cabeçalho do portal (spec 0030, RF-CP03): as iniciais
 * abrem um `<details>` com o nome, "Meu perfil", "Segurança" e "Sair" (POST para a ação
 * `sair`). Fecha na troca de rota e no `Esc` (o foco volta ao botão). Sem
 * script, o `<details>` continua abrindo e fechando.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { sair } from '@/app/_acoes/autenticacao';
import { iniciais } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { Icone } from '@/components/ui/icone';

export function MenuDaConta({ nomePessoa }: { nomePessoa: string }) {
  const caminho = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [caminho]);
  const aoTeclar = (e: KeyboardEvent<HTMLDetailsElement>) => {
    if (e.key !== 'Escape' || !menu.current?.open) return;
    menu.current.open = false;
    menu.current.querySelector('summary')?.focus();
  };
  return (
    <details className="menu-conta" ref={menu} onKeyDown={aoTeclar}>
      <summary title={nomePessoa}>
        <span className="avatar avatar--m" aria-hidden="true">{iniciais(nomePessoa)}</span>
        <span className="visualmente-oculto">{`Conectado como ${nomePessoa}`}</span>
      </summary>
      <div className="menu-conta-folha">
        <p className="t-rotulo-m">{nomePessoa}</p>
        <Link className="link-acesso" href={rota('perfil')}>Meu perfil</Link>
        <Link className="link-acesso" href={rota('perfil.seguranca')}>Segurança</Link>
        <form action={sair}>
          <button type="submit" className="botao botao--terciario w-full"><Icone nome="log-out" /><span>Sair</span></button>
        </form>
      </div>
    </details>
  );
}
