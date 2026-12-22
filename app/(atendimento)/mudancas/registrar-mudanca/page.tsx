/**
 * TELA-117 Registrar mudança (spec 0026, RF-MU05 a RF-MU12). A guarda vem
 * antes de `searchParams` (RF-MU02); `?tipo=`, `?incidente=` e `?problema=`
 * só preenchem campos (o servidor confere de novo ao gravar).
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormularioDeRegistro } from '@/components/atendimento/mudancas/formulario-de-registro';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { VARIANTES_DE_MUDANCA, type VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { Sessao } from '@/lib/sessao';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { sessaoDoAtendimento } from '../../_sessao';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Registrar mudança' };
}

/** O número de `?incidente=` ou `?problema=` na forma canônica, ou vazio. */
function numeroDaConsulta(valor: string | string[] | undefined, rotaEsperada: 'incidente' | 'problema'): string {
  const n = typeof valor === 'string' ? numeroCanonico(valor) : null;
  return n !== null && rotaDoNumero(n) === rotaEsperada ? n : '';
}

async function Formulario({ sessao, consulta }: { sessao: Sessao; consulta: Record<string, string | string[] | undefined> }) {
  let referencias;
  try {
    referencias = await sessao.dados.mudancas.lerReferencias(sessao.usuarioId, sessao.autorizacao.papeis.includes('gestor_de_mudancas'));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('mudancas.referencias_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return <EstadoVazio erro icone="circle-alert" titulo="O formulário não carregou" texto="Tente de novo em instantes." acao={<BotaoLink href={rota('mudancas.registrar')}>Tentar de novo</BotaoLink>} />;
  }
  const tipo = typeof consulta.tipo === 'string' && (VARIANTES_DE_MUDANCA as readonly string[]).includes(consulta.tipo)
    ? (consulta.tipo as VarianteDeMudanca) : 'normal';
  return (
    <FormularioDeRegistro
      referencias={referencias} tipoInicial={tipo}
      incidente={numeroDaConsulta(consulta.incidente, 'incidente')} problema={numeroDaConsulta(consulta.problema, 'problema')}
    />
  );
}

export default async function RegistrarMudanca({ searchParams }: Props) {
  const { sessao } = await sessaoDoAtendimento();
  const consulta = await searchParams;
  return (
    <>
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2">
          <h1 className="t-titulo-2" tabIndex={-1}>Registrar mudança</h1>
          <p className="t-corpo-m text-texto-secundario">A mudança nasce em rascunho. O tipo só pode ser trocado enquanto ela está em rascunho.</p>
        </div>
      </div>
      <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando o formulário" cabecalho={<></>} />}>
        <Formulario sessao={sessao} consulta={consulta} />
      </Suspense>
    </>
  );
}
