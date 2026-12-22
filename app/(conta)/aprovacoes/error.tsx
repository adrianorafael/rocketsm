'use client';
/** Erro na central de aprovações: a moldura continua. */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function ErroDasAprovacoes({ error, retry }: { error: unknown; retry: () => void }) {
  return <PaginaDeErro error={error} retry={retry} />;
}
