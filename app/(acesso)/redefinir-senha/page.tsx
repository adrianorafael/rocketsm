/**
 * TELA-004 `/redefinir-senha` (spec 0018, RF-E05; quadros 33:625, 33:656,
 * 33:702 e 33:743). A pessoa chega pelo link do e-mail, que
 * `/confirmar-acesso` já trocou por sessão. Exige o que a ação `redefinirSenha`
 * exige: sessão com a troca pendente aceita e o método `recovery` no `amr`
 * validado, usado há menos de 15 minutos (revisão da spec 0018, achado 5;
 * P-247); outra sessão recebe 403, desenhado por `app/forbidden.tsx` com a
 * saída para pedir outro link (a troca comum é do perfil, RF-A09). A conta
 * de convite com a troca pendente vai a `/aceitar-convite` (revisão da spec
 * 0019, achado 1): a primeira senha dela só sai com o aceite da política.
 */
import type { Metadata } from 'next';
import { forbidden, redirect } from 'next/navigation';
import { senhaSoPeloConvite } from '@/lib/dominio/autenticacao';
import { rota } from '@/lib/rotas';
import { exigirSessao, sessaoDeRecuperacaoRecente } from '@/lib/sessao';
import { CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioSenhaNova } from '@/components/acesso/formulario-senha-nova';

export const metadata: Metadata = { title: 'Criar nova senha | FeedSM' };

export default async function RedefinirSenha() {
  const sessao = await exigirSessao({ aceitaTrocaPendente: true });
  if (senhaSoPeloConvite(sessao.autorizacao)) redirect(rota('aceitar-convite'));
  if (!sessaoDeRecuperacaoRecente(sessao)) forbidden();
  return (
    <>
      <CabecalhoDeAcesso titulo="Criar nova senha">Use pelo menos 12 caracteres. Uma frase fácil de lembrar é uma boa escolha.</CabecalhoDeAcesso>
      <FormularioSenhaNova motivo="redefinir" voltar={null} botao="Salvar nova senha" />
      <p className="t-corpo-m text-texto-secundario">Ao salvar, as outras sessões abertas com a sua conta são encerradas.</p>
    </>
  );
}
