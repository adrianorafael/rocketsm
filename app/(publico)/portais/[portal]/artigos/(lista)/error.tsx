'use client';
/**
 * Erro da base fora da leitura (a falha da leitura é tratada na própria
 * página, ver page.tsx). Componente de erro conferido em next@16.5.0: recebe
 * `error` e `retry` (dist/client/components/error-boundary.d.ts).
 */
import { FalhaDaBase } from '@/components/portal/falha-da-base';

export default function ErroDaBase({ retry }: { error: unknown; retry: () => void }) {
  return <FalhaDaBase tentar={retry} />;
}
