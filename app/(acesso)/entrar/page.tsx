/**
 * TELA-001 `/entrar` (spec 0018, RF-E02; quadros 33:120, 33:164, 33:166,
 * 33:190, 33:274 e 33:328). Fecha o laço da PEND-147: sem sessão, o portal,
 * o 404 e a política chegam aqui, com o endereço de origem em `?voltar=`
 * (RF-004, RF-E06), conferido por `destinoDeVolta`.
 *
 * A página não redireciona quem já tem sessão: uma sessão de conta inativa
 * ou sem perfil é mandada para cá por `exigirSessao`, e redirecionar de volta
 * faria um laço. Entrar de novo é inofensivo.
 *
 * Os botões de Google e Microsoft só aparecem com o SSO ligado (RF-346), e o
 * servidor ainda não tem o fluxo: não aparecem (spec 0018, seção 3).
 *
 * Com `?reconfirmar=1` (spec 0021, RF-D24), o formulário leva o campo, e a
 * ação manda a sessão nova à TELA-002 em modo reconfirmar.
 */
import type { Metadata } from 'next';
import { destinoDeVolta, rota } from '@/lib/rotas';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioEntrar } from '@/components/acesso/formulario-entrar';

export const metadata: Metadata = { title: 'Entrar | FeedSM' };

export default async function Entrar({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const busca = await searchParams;
  const voltar = destinoDeVolta(busca.voltar);
  return (
    <>
      <CabecalhoDeAcesso titulo="Entrar">Use o e-mail e a senha da empresa.</CabecalhoDeAcesso>
      <FormularioEntrar voltar={voltar} recuperarHref={rota('recuperar-acesso')} reconfirmar={busca.reconfirmar === '1'} />
    </>
  );
}
