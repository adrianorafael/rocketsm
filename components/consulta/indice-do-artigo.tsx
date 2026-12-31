/**
 * Índice dos títulos do artigo (spec 0035, RF-BC13): à direita acima de
 * 1024 px, no topo abaixo disso. Só com dois títulos ou mais. Os `id` vêm
 * do leitor (`secao-...`), que os escreve nos títulos do corpo.
 */
import type { TituloDoIndice } from '@/lib/dominio/conhecimento/markdown';

const RECUO = { 2: '', 3: 'pl-4', 4: 'pl-8' } as const;

export function IndiceDoArtigo({ indice }: { indice: TituloDoIndice[] }) {
  if (indice.length < 2) return null;
  return (
    <nav aria-label="Neste artigo" className="cartao flex flex-col gap-2 p-4 w-full lg:w-(--layout-coluna-lateral) flex-none lg:sticky lg:top-4">
      <h2 className="t-rotulo-m">Neste artigo</h2>
      <ol className="flex flex-col gap-1">
        {indice.map((t) => (
          <li key={t.id} className={RECUO[t.nivel]}><a className="link-texto t-corpo-m" href={`#${t.id}`}>{t.texto}</a></li>
        ))}
      </ol>
    </nav>
  );
}
