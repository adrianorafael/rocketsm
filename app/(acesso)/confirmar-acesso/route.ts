/**
 * `/confirmar-acesso` (spec 0018, RF-E08; spec 0003, seção 2): o link de
 * recuperação do e-mail chega aqui. O Route Handler troca o código (ou o
 * `token_hash`) por sessão no servidor, com os cookies gravados pelo
 * cliente da requisição, e manda para a tela de criar a senha. Link
 * inválido, vencido ou de outro tipo volta à recuperação com o aviso.
 *
 * GET porque é o link do e-mail; o efeito é só criar a sessão de quem tem o
 * link, como o próprio Auth faz. Os destinos são fixos do mapa: nada da busca
 * escolhe para onde a pessoa vai.
 *
 * Conferido em next@16.5.0, 2026-12-11: `redirect()` vale em Route Handlers
 * (dist/docs/app/api-reference/functions/redirect.md), e a resposta do
 * redirecionamento leva os cookies gravados por `cookies().set`
 * (dist/server/route-modules/app-route/module.js, `appendMutableCookies`).
 */
import { redirect } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { confirmarAcesso } from '@/lib/casos-de-uso/autenticacao/confirmar-acesso';
import { rota } from '@/lib/rotas';
import { contextoDaRequisicao } from '@/lib/sessao';

export async function GET(request: NextRequest): Promise<never> {
  const busca = request.nextUrl.searchParams;
  const confirmado = await confirmarAcesso(await contextoDaRequisicao(), {
    codigo: busca.get('code'),
    tokenHash: busca.get('token_hash'),
    tipo: busca.get('type'),
  });
  redirect(confirmado ? rota('redefinir-senha') : `${rota('recuperar-acesso')}?link=invalido`);
}
