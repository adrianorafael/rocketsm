/**
 * TELA-201, Checklist de go-live (spec 0034, entrega A; spec 0013, RF-W09).
 * Só administrador: a guarda vem antes de tudo.
 */
import type { Metadata } from 'next';
import { lerPaginaDoGoLive } from '@/lib/casos-de-uso/administracao/operacao';
import { dataNoFuso } from '@/lib/dominio/administracao/datas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { env } from '@/lib/env';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { ChecklistDoGoLive, type ConfirmacaoNaTela } from '@/components/administracao/checklist-do-go-live';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDaAdministracao } from '../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Checklist de go-live | Administração | FeedSM' };
}

export default async function ChecklistDeGoLive() {
  const { contexto, sessao } = await sessaoDaAdministracao();
  let r: Awaited<ReturnType<typeof lerPaginaDoGoLive>> | null = null;
  try {
    r = await lerPaginaDoGoLive(contexto, env.FEEDSM_PERMITE_DEMO);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.go_live_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  const titulo = <h1 className="t-titulo-2" tabIndex={-1}>Checklist de go-live</h1>;
  if (!r?.ok) {
    return (
      <>
        {titulo}
        <EstadoVazio
          erro icone="circle-alert" titulo="Não foi possível carregar o checklist"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={rota('administracao.go-live')}>Tentar de novo</BotaoLink>}
        />
      </>
    );
  }
  const { checklist, identificacao, fuso, regrasAtivas, slasAtivos } = r.valor;
  const data = (iso: string) => dataNoFuso(new Date(iso), fuso) ?? iso;
  const confirmacoes: Partial<Record<string, ConfirmacaoNaTela>> = {};
  for (const c of checklist.confirmacoes) {
    confirmacoes[c.item] = { nome: c.confirmado_por ?? 'pessoa removida', data: data(c.confirmado_em), observacao: c.observacao };
  }
  return (
    <>
      {titulo}
      <ChecklistDoGoLive
        checklist={{ itens: checklist.itens, concluivel: checklist.concluivel }}
        identificacao={identificacao}
        podeGravar={sessao.aal === 'aal2'}
        confirmacoes={confirmacoes}
        concluidoEm={checklist.concluido_em ? data(checklist.concluido_em) : null}
        regrasAtivas={regrasAtivas}
        slasAtivos={slasAtivos}
      />
    </>
  );
}
