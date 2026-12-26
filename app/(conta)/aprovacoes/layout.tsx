/** Moldura da central de aprovações (spec 0028): a das telas da conta (`../_moldura`). */
import type { ReactNode } from 'react';
import { MolduraDaConta } from '../_moldura';

export default function LayoutDasAprovacoes({ children }: { children: ReactNode }) {
  return <MolduraDaConta>{children}</MolduraDaConta>;
}
