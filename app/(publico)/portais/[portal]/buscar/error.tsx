'use client';
/**
 * Erro da busca fora da consulta (a falha da consulta é tratada na própria
 * página, ver page.tsx). Componente de erro conferido em next@16.5.0: recebe
 * `error` e `retry` (dist/client/components/error-boundary.d.ts).
 */
import { FalhaDaBusca } from '@/components/portal/falha-da-busca';

export default function ErroDaBusca({ retry }: { error: unknown; retry: () => void }) {
  return <FalhaDaBusca tentar={retry} />;
}
