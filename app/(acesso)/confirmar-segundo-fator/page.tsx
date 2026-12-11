/**
 * TELA-002 `/confirmar-segundo-fator` (spec 0018, RF-E03; quadros 33:362,
 * 33:390, 33:431 e 33:464). Exige a sessão em aal1 (`aceitaAal1`, como a
 * ação); quem não precisa do segundo fator, ou já está em aal2, segue para
 * o destino. Sem códigos de recuperação no MVP (P-041): o texto manda falar
 * com o administrador. "Voltar para o login" encerra a sessão (POST), senão
 * o login mandaria de volta para cá (spec 0018, divergência 6).
 *
 * Sem fator verificado (o administrador removeu o fator, ou o cadastro foi
 * abandonado), vai ao cadastro, para a pessoa não ficar presa aqui (spec
 * 0019, RF-G11).
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { comVoltar, destinoDeVolta, destinoOuInicio, rota } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';
import { BotaoSair, CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioSegundoFator } from '@/components/acesso/formulario-segundo-fator';

export const metadata: Metadata = { title: 'Confirme que é você | FeedSM' };

export default async function ConfirmarSegundoFator({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const voltar = destinoDeVolta((await searchParams).voltar);
  const sessao = await exigirSessao({ aceitaAal1: true });
  if (!sessao.autorizacao.mfaExigido || sessao.aal === 'aal2') redirect(destinoOuInicio(voltar));
  if (!(await sessao.dados.autenticacao.temFatorVerificado())) redirect(comVoltar(rota('configurar-segundo-fator'), voltar));
  return (
    <>
      <CabecalhoDeAcesso titulo="Confirme que é você">Digite o código de 6 dígitos que aparece no seu aplicativo autenticador.</CabecalhoDeAcesso>
      <FormularioSegundoFator voltar={voltar} />
      <p className="t-corpo-m text-texto-secundario">Perdeu o acesso ao aplicativo? Fale com o administrador.</p>
      <BotaoSair rotulo="Voltar para o login" />
    </>
  );
}
