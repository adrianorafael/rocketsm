/**
 * TELA-003 `/recuperar-acesso` (spec 0018, RF-E04). Sem sessão. Com
 * `?link=invalido`, que vem de `/confirmar-acesso` quando o link do e-mail
 * não vale mais, mostra a faixa de aviso (texto sem quadro, spec 0018,
 * desvios). "Voltar para o login" é link, sem encerrar nada: quem chega
 * aqui não tem sessão útil.
 */
import type { Metadata } from 'next';
import { rota } from '@/lib/rotas';
import { FormularioRecuperar } from '@/components/acesso/formulario-recuperar';

export const metadata: Metadata = { title: 'Recuperar acesso | FeedSM' };

export default async function RecuperarAcesso({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const linkInvalido = (await searchParams).link === 'invalido';
  return <FormularioRecuperar entrarHref={rota('entrar')} linkInvalido={linkInvalido} />;
}
