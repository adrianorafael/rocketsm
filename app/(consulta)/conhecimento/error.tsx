'use client';
/** Erro das telas da base, dentro da moldura (spec 0029; CTRL-045: sem detalhe do banco). */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function ErroDaBase({ error, retry }: { error: unknown; retry: () => void }) {
  return <PaginaDeErro error={error} retry={retry} />;
}
