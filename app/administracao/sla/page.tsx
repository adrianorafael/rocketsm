/**
 * TELA-218 `/administracao/sla` (spec 0033, RF-PS03 a RF-PS05): as
 * definições vigentes (as substituídas não aparecem), com filtro por tipo e
 * situação, os calendários e o cartão dos avisos. Sem nenhuma definição, o
 * estado vazio oferece "Carregar padrão FeedSM". A guarda vem antes de ler
 * `searchParams`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { CarregarPadrao } from '@/components/administracao/sla/carregar-padrao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { Selecao } from '@/components/ui/selecao';
import { Selo } from '@/components/ui/selo';
import {
  MENSAGENS_DO_SLA as T, ROTULOS_DAS_METRICAS, ROTULOS_DOS_TIPOS, textoDaMeta, TIPOS_DE_SLA, type MetricaDeSla, type TipoDeSla,
} from '@/lib/dominio/configuracao/sla';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerSlaDaTela } from './_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'SLA | Administração | FeedSM' };
}

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const SITUACOES = [['ativas', 'Ativas'], ['inativas', 'Inativas'], ['todas', 'Todas']] as [string, string][];

export default async function Sla({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const busca = await searchParams;
  const tipo = (TIPOS_DE_SLA as readonly string[]).includes(um(busca.tipo)) ? um(busca.tipo) : '';
  const situacao = ['inativas', 'todas'].includes(um(busca.situacao)) ? um(busca.situacao) : 'ativas';
  const sla = await lerSlaDaTela(sessao);
  const volta = rota('administracao.sla');

  const cabeca = (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'SLA e calendários' }]} />
      <div className="adm-topo">
        <h1 className="t-titulo-2" tabIndex={-1}>SLA</h1>
        {sla && sla.definicoes.length > 0 ? <BotaoLink href={rota('administracao.sla.nova')}>Nova definição</BotaoLink> : null}
      </div>
    </>
  );
  if (!sla) {
    return (
      <>
        {cabeca}
        <EstadoVazio
          erro icone="circle-alert" titulo="Não foi possível carregar o SLA"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>}
        />
      </>
    );
  }
  const corrido = new Map(sla.calendarios.map((c) => [c.id, c.vinte_quatro_sete]));
  const nomeDoCalendario = new Map(sla.calendarios.map((c) => [c.id, c.nome]));
  const definicoes = sla.definicoes.filter((d) => (tipo === '' || d.tipo_registro === tipo)
    && (situacao === 'todas' || (situacao === 'ativas' ? d.ativo : !d.ativo)));

  return (
    <>
      {cabeca}
      {sla.definicoes.length === 0 ? (
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="sem-sla">
          <h2 id="sem-sla" className="t-titulo-4">Nenhuma definição de SLA</h2>
          <p className="t-corpo-m">{T.semPadrao}</p>
          <p className="t-corpo-m text-texto-secundario">{T.avisoDoPadrao}</p>
          <CarregarPadrao volta={volta} />
          <p className="t-corpo-m"><Link className="link-acesso" href={rota('administracao.sla.nova')}>Criar uma definição do zero</Link></p>
        </section>
      ) : (
        <section className="flex flex-col gap-3" aria-labelledby="definicoes">
          <h2 id="definicoes" className="t-titulo-4">Definições</h2>
          <form className="adm-filtros" method="get" action={volta}>
            <Selecao id="filtro-tipo" rotulo="Tipo" nome="tipo" valor={tipo} opcoes={[['', 'Todos'], ...TIPOS_DE_SLA.map((t): [string, string] => [t, ROTULOS_DOS_TIPOS[t]])]} />
            <Selecao id="filtro-situacao" rotulo="Situação" nome="situacao" valor={situacao} opcoes={SITUACOES} />
            <div className="botoes"><Botao type="submit">Filtrar</Botao></div>
          </form>
          {definicoes.length === 0 ? <p className="t-corpo-m">Nenhuma definição com esse filtro.</p> : (
            <table className="tabela-adm">
              <caption className="visualmente-oculto">Definições de SLA</caption>
              <thead>
                <tr>
                  <th scope="col">Nome</th><th scope="col">Tipo</th><th scope="col">Métrica</th><th scope="col">Prioridade</th>
                  <th scope="col">Meta</th><th scope="col">Calendário</th><th scope="col">Situação</th>
                </tr>
              </thead>
              <tbody>
                {definicoes.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <span className="rotulo-celula">Nome:</span>
                      <span className="flex flex-col items-start gap-1">
                        <Link className="link-acesso" href={rota('administracao.sla.definicao', { definicao: String(d.id) })}>{d.nome}</Link>
                        {d.padrao_itil ? <Selo tom="informacao" icone="circle-check">Padrão FeedSM</Selo> : null}
                      </span>
                    </td>
                    <td><span className="rotulo-celula">Tipo:</span>{ROTULOS_DOS_TIPOS[d.tipo_registro as TipoDeSla] ?? d.tipo_registro}</td>
                    <td><span className="rotulo-celula">Métrica:</span>{ROTULOS_DAS_METRICAS[d.metrica as MetricaDeSla] ?? d.metrica}</td>
                    <td><span className="rotulo-celula">Prioridade:</span>{d.prioridade ?? 'Todas'}</td>
                    <td><span className="rotulo-celula">Meta:</span>{textoDaMeta(d.duracao_minutos, corrido.get(d.calendario_id) ?? false)}</td>
                    <td><span className="rotulo-celula">Calendário:</span>{nomeDoCalendario.get(d.calendario_id) ?? ''}</td>
                    <td><span className="rotulo-celula">Situação:</span>{d.ativo ? 'Ativa' : 'Inativa'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      <section className="flex flex-col gap-3" aria-labelledby="calendarios">
        <div className="adm-topo">
          <h2 id="calendarios" className="t-titulo-4">Calendários de expediente</h2>
          <BotaoLink href={rota('administracao.calendarios.novo')}>Novo calendário</BotaoLink>
        </div>
        {sla.calendarios.length === 0 ? <p className="t-corpo-m">Nenhum calendário.</p> : (
          <ul className="flex flex-col gap-2">
            {sla.calendarios.map((c) => (
              <li key={c.id} className="cartao cartao-p flex flex-col gap-1">
                <Link className="link-acesso" href={rota('administracao.calendario', { calendario: String(c.id) })}>{c.nome}</Link>
                <p className="t-rotulo-p text-texto-secundario">
                  {`${c.vinte_quatro_sete ? '24x7' : `${c.horarios.length} ${c.horarios.length === 1 ? 'faixa' : 'faixas'}`}, ${c.feriados.length} ${c.feriados.length === 1 ? 'feriado' : 'feriados'}, ${c.fuso}${c.ativo ? '' : ', inativo'}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="avisos-do-sla">
        <h2 id="avisos-do-sla" className="t-titulo-4">Avisos</h2>
        <p className="t-corpo-m">Mudar meta, calendário, prioridade, pausas, avisos ou reatribuição de uma definição que já tem relógios cria uma versão nova: os relógios existentes continuam na anterior, também na reabertura.</p>
        <p className="t-corpo-m">Mudar faixas, feriados, fuso ou 24x7 de um calendário faz o tique recalcular os vencimentos em curso com a mesma meta.</p>
      </section>
    </>
  );
}
