/**
 * TELA-008 `/trocar-senha`, estado primeiro login (spec 0018, RF-E05;
 * quadros 73:10480 e 73:10585): a conta nasceu com senha provisória (RN-508,
 * P-043) e a pessoa troca sem informar a atual. Exige o que a ação exige:
 * sessão com a troca pendente, aal1 aceito (a senha vem antes do segundo
 * fator). Sem a troca pendente, segue para o destino: a troca comum, com a
 * senha atual, é da tela de segurança do perfil (TELA-026, fora).
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { destinoDeVolta, destinoOuInicio } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';
import { BotaoSair, CabecalhoDeAcesso } from '@/components/acesso/comum';
import { FormularioSenhaNova } from '@/components/acesso/formulario-senha-nova';

export const metadata: Metadata = { title: 'Crie a sua senha | FeedSM' };

export default async function TrocarSenha({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const voltar = destinoDeVolta((await searchParams).voltar);
  const sessao = await exigirSessao({ aceitaTrocaPendente: true, aceitaAal1: true });
  if (!sessao.autorizacao.trocaDeSenhaPendente) redirect(destinoOuInicio(voltar));
  return (
    <>
      <CabecalhoDeAcesso titulo="Crie a sua senha">
        Sua conta foi criada com uma senha provisória. Antes de continuar, troque por uma senha que só você conhece.
      </CabecalhoDeAcesso>
      <FormularioSenhaNova motivo="primeiro_acesso" voltar={voltar} botao="Salvar e continuar" />
      <p className="t-legenda text-texto-secundario">Você só chega às outras páginas depois de salvar a nova senha.</p>
      <BotaoSair rotulo="Sair" />
    </>
  );
}
