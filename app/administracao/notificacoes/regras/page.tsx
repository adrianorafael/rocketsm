/**
 * TELA-224 Notificações: regras (spec 0034, entrega C, RF-AD09 e RF-AD10).
 * Uma linha por regra, agrupada por evento, com os canais e "Ativa"
 * editáveis; o resto volta como foi lido, e o alcance não é tocado.
 * Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { RegrasDeNotificacao } from '@/components/administracao/notificacoes/regras-de-notificacao';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { lerRegras } from '@/lib/casos-de-uso/administracao/notificacoes';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerComFalha } from '../../sla/_leitura';
import { CabecalhoDeNotificacoes } from '../_abas';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Regras de notificação | Administração | FeedSM' };
}

export default async function Regras() {
  const sessao = await sessaoDaAdministracao();
  const regras = await lerComFalha(sessao, 'administracao.regras_falhou', () => lerRegras(sessao.contexto));
  return (
    <>
      <CabecalhoDeNotificacoes aba="regras" />
      {!regras ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar as regras"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={rota('administracao.notificacoes.regras')}>Tentar de novo</BotaoLink>} />
      ) : (
        <RegrasDeNotificacao regras={regras} />
      )}
    </>
  );
}
