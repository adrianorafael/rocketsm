/**
 * A TELA-026 (spec 0030, fase B) usa a moldura e as seções do perfil
 * (`meu-perfil/layout.tsx`); aqui só o diálogo "Confirme que é você".
 */
import type { ReactNode } from 'react';
import { ProvedorDeReautenticacao } from '@/components/administracao/reautenticacao';

export default function LayoutDaSeguranca({ children }: { children: ReactNode }) {
  return <ProvedorDeReautenticacao>{children}</ProvedorDeReautenticacao>;
}
