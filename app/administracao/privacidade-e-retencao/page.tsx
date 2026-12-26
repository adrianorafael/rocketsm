/**
 * TELA-236, Privacidade e retenção (spec 0034, entrega A; spec 0008). Na
 * entrega A, só administrador (o auditor vem na entrega B). A guarda vem
 * antes de ler `searchParams`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { lerPaginaDePrivacidade } from '@/lib/casos-de-uso/administracao/operacao';
import { dataNoFuso } from '@/lib/dominio/administracao/datas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { abaDe, ABAS_DE_PRIVACIDADE, ROTULOS_DAS_ABAS } from '@/lib/dominio/lgpd/tela';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { comParametro, rota } from '@/lib/rotas';
import { FormularioDeIdentificacao } from '@/components/administracao/identificacao';
import { PedidosDaFila } from '@/components/administracao/privacidade/pedidos';
import { RetencaoEBases } from '@/components/administracao/privacidade/retencao';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDaAdministracao } from '../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Privacidade e retenção | Administração | FeedSM' };
}

type Busca = Promise<Record<string, string | string[] | undefined>>;

export default async function PrivacidadeERetencao({ searchParams }: { searchParams: Busca }) {
  const { contexto, sessao } = await sessaoDaAdministracao();
  const aba = abaDe((await searchParams).aba);
  const caminho = rota('administracao.privacidade');
  const volta = comParametro(caminho, 'aba', aba);
  let r: Awaited<ReturnType<typeof lerPaginaDePrivacidade>> | null = null;
  try {
    r = await lerPaginaDePrivacidade(contexto, aba);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('administracao.privacidade_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  const podeGravar = sessao.aal === 'aal2';
  const pagina = r?.ok ? r.valor : null;
  const data = (d: Date | string, fuso: string) => dataNoFuso(new Date(d), fuso) ?? String(d);

  return (
    <>
      <h1 className="t-titulo-2" tabIndex={-1}>Privacidade e retenção</h1>
      <nav className="abas" aria-label="Privacidade e retenção">
        {ABAS_DE_PRIVACIDADE.map((a) => (
          <Link key={a} className="aba" href={comParametro(caminho, 'aba', a)} aria-current={a === aba ? 'page' : undefined}>
            {ROTULOS_DAS_ABAS[a]}
          </Link>
        ))}
      </nav>
      {!pagina ? (
        <EstadoVazio
          erro icone="circle-alert" titulo="Não foi possível carregar esta aba"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>}
        />
      ) : pagina.aba === 'pedidos' ? (
        <PedidosDaFila
          podeGravar={podeGravar} volta={volta}
          pedidos={pagina.pedidos.map((p) => ({
            id: p.id, titularId: p.titularId, titular: p.titular, tipo: p.tipo, estado: p.estado, campos: p.campos,
            justificativa: p.justificativa, prazo: data(p.prazoEm, pagina.fuso), atrasado: p.atrasado,
          }))}
        />
      ) : pagina.aba === 'retencao' ? (
        <RetencaoEBases
          podeGravar={podeGravar} volta={volta} politicas={pagina.politicas}
          finalidades={pagina.finalidades.map((f) => ({
            codigo: f.codigo, finalidade: f.finalidade, proposta: f.base_legal_proposta, base: f.base_legal,
            confirmadaEm: f.confirmada_em ? data(f.confirmada_em, pagina.fuso) : null,
          }))}
        />
      ) : (
        <section className="cartao cartao-p flex flex-col gap-4" aria-label="Encarregado">
          <FormularioDeIdentificacao dados={pagina.identificacao} podeGravar={podeGravar} volta={volta} />
        </section>
      )}
    </>
  );
}
