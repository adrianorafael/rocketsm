/**
 * `/administracao/notificacoes` (spec 0034, entrega C): a entrada da seção
 * leva às regras (TELA-224), depois da guarda, para o 404 de quem não
 * administra sair igual ao das outras páginas.
 */
import { redirect } from 'next/navigation';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';

export default async function Notificacoes(): Promise<never> {
  await sessaoDaAdministracao();
  redirect(rota('administracao.notificacoes.regras'));
}
