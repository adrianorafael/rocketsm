/**
 * TELA-129 Configuração de mudanças (spec 0027, RF-PB22 a RF-PB26). A guarda
 * vem antes de `searchParams`. O gestor edita modelos; o administrador lê; os
 * dois gerem os congelamentos. O banco confere tudo de novo.
 */
import Link from 'next/link';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Congelamentos } from '@/components/mudancas-configuracao/congelamentos';
import { Modelos } from '@/components/mudancas-configuracao/modelos';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { Sessao } from '@/lib/sessao';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDaConfiguracao } from '../../_sessao';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaConfiguracao();
  return { title: 'Configuração de mudanças' };
}

const ABAS = [['modelos', 'Modelos padrão'], ['janelas', 'Janelas e regras']] as const;

async function Conteudo({ sessao, aba }: { sessao: Sessao; aba: 'modelos' | 'janelas' }) {
  let lida;
  try {
    lida = await sessao.dados.mudancas.lerConfiguracao();
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.configuracao_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (!lida?.ok) {
    return <EstadoVazio erro icone="circle-alert" titulo="A configuração não carregou" texto="Tente de novo em instantes." acao={<BotaoLink href={`${rota('mudancas.configuracao')}?aba=${aba}`}>Tentar de novo</BotaoLink>} />;
  }
  const c = lida.valor;
  return aba === 'modelos'
    ? <Modelos modelos={c.modelos} servicos={c.servicos} grupos={c.grupos} podeEditar={c.pode_editar_modelos} />
    : <Congelamentos itens={c.congelamentos} servicos={c.servicos} podeGerir={c.pode_gerir_congelamentos} agora={new Date().toISOString()} />;
}

export default async function Configuracao({ searchParams }: Props) {
  const { sessao } = await sessaoDaConfiguracao();
  const consulta = await searchParams;
  const aba = consulta.aba === 'janelas' ? 'janelas' : 'modelos';
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>Configuração de mudanças</h1>
      </div>
      {!leAConfiguracao(sessao.autorizacao.papeis) ? (
        <EstadoVazio icone="lock" titulo="Só o gestor de mudanças configura os modelos" texto="Você pode registrar uma mudança a partir de um modelo ativo."
          acao={<BotaoLink href={rota('mudancas.registrar')}>Registrar mudança</BotaoLink>} />
      ) : (
        <>
          <nav className="abas" aria-label="Seções da configuração">
            {ABAS.map(([v, r]) => (
              <Link key={v} className="aba" href={`${rota('mudancas.configuracao')}?aba=${v}`} aria-current={v === aba ? 'page' : undefined}>{r}</Link>
            ))}
          </nav>
          <Suspense key={aba} fallback={<Esqueleto cartoes={3} rotulo="Carregando a configuração" cabecalho={<></>} />}>
            <Conteudo sessao={sessao} aba={aba} />
          </Suspense>
        </>
      )}
    </>
  );
}
