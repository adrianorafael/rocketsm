'use client';
/** Erro dentro de uma página do portal: a moldura continua (components/ui/pagina-de-erro.tsx). */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function ErroDoPortal({ error, retry }: { error: unknown; retry: () => void }) {
  return <PaginaDeErro error={error} retry={retry} />;
}
