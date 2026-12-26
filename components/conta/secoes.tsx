'use client';
/**
 * As seções do perfil (spec 0030, RF-CP02): links com `aria-current` a partir
 * de 768 px; abaixo, a seleção "Seção do perfil" (a troca é do CSS).
 */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Icone } from '@/components/ui/icone';

export function SecoesDoPerfil({ secoes }: { secoes: { href: string; rotulo: string }[] }) {
  const caminho = usePathname();
  const roteador = useRouter();
  return (
    <>
      <nav className="abas secoes-em-abas" aria-label="Seções do perfil">
        {secoes.map((s) => <Link key={s.href} className="aba" href={s.href} aria-current={caminho === s.href ? 'page' : undefined}>{s.rotulo}</Link>)}
      </nav>
      <div className="campo secao-escolha">
        <label className="campo-rotulo" htmlFor="secao-do-perfil">Seção do perfil</label>
        <div className="controle-com-icone">
          <select id="secao-do-perfil" className="controle" value={caminho} onChange={(e) => roteador.push(e.target.value)}>
            {secoes.map((s) => <option key={s.href} value={s.href}>{s.rotulo}</option>)}
          </select>
          <Icone nome="chevron-down" tamanho={16} />
        </div>
      </div>
    </>
  );
}
