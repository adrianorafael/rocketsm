'use client';
/**
 * Erro da leitura da tela de problema (spec 0027): `PaginaDeErro` com "Tentar
 * de novo" e o id de correlação, sem detalhe do banco (CTRL-045). As abas
 * continuam na URL. Fica dentro da moldura do console, que já tem o `<main>`.
 */
import { PaginaDeErro } from '@/components/ui/pagina-de-erro';

export default function ErroDoProblema({ error, retry }: { error: unknown; retry: () => void }) {
  return <PaginaDeErro error={error} retry={retry} />;
}
