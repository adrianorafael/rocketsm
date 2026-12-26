/**
 * Moldura da TELA-026 (spec 0030, fase B): a mesma da central de aprovações
 * (console para quem atende, portal para os demais) e o diálogo "Confirme
 * que é você".
 */
import type { ReactNode } from 'react';
import { ProvedorDeReautenticacao } from '@/components/administracao/reautenticacao';
import LayoutDasAprovacoes from '../../aprovacoes/layout';

export default function LayoutDaSeguranca({ children }: { children: ReactNode }) {
  return (
    <LayoutDasAprovacoes>
      <ProvedorDeReautenticacao>{children}</ProvedorDeReautenticacao>
    </LayoutDasAprovacoes>
  );
}
