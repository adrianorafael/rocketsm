/**
 * TELA-112 Registrar incidente (spec 0024, leva B1, RF-IN20 e RF-IN21). A
 * guarda vem antes de qualquer leitura; o formulário é do cliente e a RPC
 * confere tudo de novo ao gravar.
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormularioDeIncidente } from '@/components/atendimento/formulario-de-incidente';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { Sessao } from '@/lib/sessao';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDoAtendimento } from '../../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Registrar incidente' };
}

async function Formulario({ sessao }: { sessao: Sessao }) {
  let referencias;
  try {
    referencias = await sessao.dados.atendimento.lerReferenciasDoRegistro(sessao.usuarioId);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('atendimento.referencias_do_registro_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return <EstadoVazio erro icone="circle-alert" titulo="O formulário não carregou" texto="Tente de novo em instantes." acao={<BotaoLink href={rota('incidentes.registrar')}>Tentar de novo</BotaoLink>} />;
  }
  return <FormularioDeIncidente referencias={referencias} />;
}

export default async function RegistrarIncidente() {
  const { sessao } = await sessaoDoAtendimento();
  return (
    <>
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2">
          <h1 className="t-titulo-2" tabIndex={-1}>Registrar incidente</h1>
          <p className="t-corpo-m text-texto-secundario">Para quem ligou, escreveu ou veio pessoalmente. A prioridade sai do impacto e da urgência.</p>
        </div>
      </div>
      <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando o formulário" cabecalho={<></>} />}>
        <Formulario sessao={sessao} />
      </Suspense>
    </>
  );
}
