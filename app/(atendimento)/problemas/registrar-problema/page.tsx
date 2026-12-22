/**
 * TELA-116 Registrar problema (spec 0027, RF-PB04 a RF-PB08b). A guarda vem
 * antes de `searchParams` (RF-PB01); `?incidentes=` e `?mudanca=` só
 * preenchem a tela, e o servidor confere tudo de novo ao gravar.
 */
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormularioDeRegistro } from '@/components/problemas/formulario-de-registro';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { LIMITES_DE_PROBLEMA } from '@/lib/dominio/problemas/entradas';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import type { Sessao } from '@/lib/sessao';
import { BotaoLink } from '@/components/ui/botao';
import { Esqueleto } from '@/components/ui/esqueleto';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { sessaoDoAtendimento } from '../../_sessao';

type Consulta = Record<string, string | string[] | undefined>;
type Props = { searchParams: Promise<Consulta> };

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: 'Registrar problema' };
}

/** Os números de `?incidentes=` na forma canônica, sem repetição, até o teto. */
function incidentesDaConsulta(valor: string | string[] | undefined): string[] {
  if (typeof valor !== 'string') return [];
  const numeros = valor.split(',').map((x) => numeroCanonico(x)).filter((n): n is string => n !== null && rotaDoNumero(n) === 'incidente');
  return [...new Set(numeros)].slice(0, LIMITES_DE_PROBLEMA.incidentesMaximo);
}

/** A mudança de `?mudanca=`; o que a pessoa não vê é igual ao inexistente (RF-PB08b). */
async function mudancaDaConsulta(sessao: Sessao, valor: string | string[] | undefined): Promise<{ numero: string; achada: boolean }> {
  if (typeof valor !== 'string' || valor === '') return { numero: '', achada: true };
  const numero = numeroCanonico(valor);
  if (numero === null || rotaDoNumero(numero) !== 'mudanca') return { numero: '', achada: false };
  const lido = await sessao.dados.atendimento.lerRegistro(numero);
  return lido === null ? { numero: '', achada: false } : { numero, achada: true };
}

async function Formulario({ sessao, consulta }: { sessao: Sessao; consulta: Consulta }) {
  const numeros = incidentesDaConsulta(consulta.incidentes);
  let dados;
  try {
    dados = await Promise.all([
      sessao.dados.problemas.lerReferencias(sessao.usuarioId),
      numeros.length > 0 ? sessao.dados.problemas.preparar(numeros) : Promise.resolve(null),
      mudancaDaConsulta(sessao, consulta.mudanca),
    ]);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('problemas.registro_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return <EstadoVazio erro icone="circle-alert" titulo="O formulário não carregou" texto="Tente de novo em instantes." acao={<BotaoLink href={rota('problemas.registrar')}>Tentar de novo</BotaoLink>} />;
  }
  const [referencias, preparacao, mudanca] = dados;
  const voltar = numeros[0] ? rota('registro', { numero: numeros[0] }) : mudanca.numero ? rota('mudanca', { numero: mudanca.numero }) : rota('filas');
  return (
    <>
      {!mudanca.achada ? <Faixa tom="alerta" viva={false}>{M.mudancaNaoEncontrada}</Faixa> : null}
      <FormularioDeRegistro
        referencias={referencias} preparacao={preparacao && preparacao.ok ? preparacao.valor : null} mudanca={mudanca.numero} voltar={voltar}
      />
    </>
  );
}

export default async function RegistrarProblema({ searchParams }: Props) {
  const { sessao } = await sessaoDoAtendimento();
  const consulta = await searchParams;
  return (
    <>
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2">
          <h1 className="t-titulo-2" tabIndex={-1}>Registrar problema</h1>
          <p className="t-corpo-m text-texto-secundario">O problema nasce como novo, para a análise de causa raiz.</p>
        </div>
      </div>
      <Suspense fallback={<Esqueleto cartoes={3} rotulo="Carregando o formulário" cabecalho={<></>} />}>
        <Formulario sessao={sessao} consulta={consulta} />
      </Suspense>
    </>
  );
}
