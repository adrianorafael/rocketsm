/**
 * Moldura da administração (spec 0021, RF-D01 a RF-D03). Confere o papel por
 * `sessaoDaAdministracao` (a página confere de novo, pela mesma chamada em
 * cache). Sem `loading.tsx` aqui nem acima (RF-D02, CT-D12).
 */
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { MolduraDaAdministracao } from '@/components/administracao/moldura';
import { sessaoDaAdministracao } from './_sessao';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function LayoutDaAdministracao({ children }: { children: ReactNode }) {
  const { nomePessoa } = await sessaoDaAdministracao();
  return <MolduraDaAdministracao nomePessoa={nomePessoa}>{children}</MolduraDaAdministracao>;
}
