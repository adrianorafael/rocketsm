'use client';
/**
 * Erro da leitura do incidente (spec 0023, RF-Q14b): `PaginaDeErro` com
 * "Tentar de novo" e o id de correlação, sem detalhe do banco (CTRL-045).
 * Fica dentro da moldura do console, que já tem o `<main>`.
 */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function ErroDoIncidente({ error, retry }: { error: unknown; retry: () => void }) {
  return <PaginaDeErro error={error} retry={retry} />;
}
