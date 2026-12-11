/**
 * Migalhas: "Você está em". A 360 px viram um link de volta ao nível de
 * cima (protótipo); cada link tem área de 44 px (handoff, seção 4).
 */
import Link from 'next/link';
import { Icone } from './icone';

export type Migalha = { rotulo: string; href?: string; mono?: boolean };

export function Migalhas({ itens }: { itens: readonly Migalha[] }) {
  return (
    <nav className="migalhas" aria-label="Você está em">
      <ol>
        {itens.map((m, i) => {
          const ultimo = i === itens.length - 1;
          return (
            <li key={`${i}-${m.rotulo}`}>
              {ultimo || !m.href ? (
                <span aria-current={ultimo ? 'page' : undefined} className={m.mono ? 't-mono-m' : 't-corpo-m'}>{m.rotulo}</span>
              ) : (
                <>
                  <Link href={m.href} className="t-corpo-m">
                    <Icone nome="chevron-left" tamanho={16} className="volta" />
                    {m.rotulo}
                  </Link>
                  <Icone nome="chevron-right" tamanho={16} />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
