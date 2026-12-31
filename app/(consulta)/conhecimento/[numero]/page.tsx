/**
 * TELA-128 Artigo para quem atende (spec 0029, RF-CO10 a RF-CO14). A guarda
 * vem antes de `params` e `searchParams`; depois o número canônico e a
 * leitura que decide o 404 (artigo invisível e inexistente iguais). As abas
 * são links (`?aba=`).
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AcoesDoArtigo } from '@/components/consulta/acoes-do-artigo';
import { AvaliacaoDoArtigo } from '@/components/consulta/avaliacao-do-artigo';
import { IndiceDoArtigo } from '@/components/consulta/indice-do-artigo';
import { ReverAte } from '@/components/consulta/rever-ate';
import { ConteudoDoArtigo } from '@/components/portal/conteudo-do-artigo';
import { BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { lerCitadoPor, lerExtrasDoArtigo } from '@/lib/casos-de-uso/conhecimento/revisoes';
import { dataCurta, hojeEmBrasilia, reverVencido } from '@/lib/dominio/conhecimento/revisoes';
import { podeEscreverNaBase, ROTULOS_DAS_VISIBILIDADES, ROTULOS_DOS_ESTADOS_DE_ARTIGO } from '@/lib/dominio/conhecimento/telas';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { artigoDaBase, sessaoDaBase } from '../../_sessao';
import { numeroDoArtigoDaRota } from '../_numero';
import { AbaDeHistorico, AbaDeVersoes, AbaDeVinculos } from './_abas';

type Parametros = Record<string, string | string[] | undefined>;
type Props = { params: Promise<{ numero: string }>; searchParams: Promise<Parametros> };

const ABAS = ['artigo', 'vinculos', 'versoes', 'historico'] as const;
const ROTULOS_DAS_ABAS = { artigo: 'Artigo', vinculos: 'Vínculos', versoes: 'Versões', historico: 'Histórico' } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDaBase();
  const a = await artigoDaBase(numeroDoArtigoDaRota((await params).numero, 'conhecimento.artigo'));
  return { title: a ? `${a.numero}: ${a.titulo}` : 'Página não encontrada' };
}

export default async function Artigo({ params, searchParams }: Props) {
  const { sessao, contexto } = await sessaoDaBase();
  const numero = numeroDoArtigoDaRota((await params).numero, 'conhecimento.artigo');
  const a = await artigoDaBase(numero);
  if (a === null) notFound();
  const parametros = await searchParams;
  const aba = ABAS.find((x) => x === parametros.aba) ?? 'artigo';
  const escreve = podeEscreverNaBase(sessao.autorizacao.papeis);
  const atende = temPapelDeAtendimento(sessao.autorizacao.papeis);
  const base = rota('conhecimento.artigo', { numero: a.numero });
  const problemaInvisivel = a.erro_conhecido && a.problema?.visivel === false;
  const data = a.revisado_em ?? a.publicado_em;
  // Spec 0035: rever e avaliação. A falha da leitura extra só esconde o que ela traz.
  const [extras, citadoPor] = await Promise.all([
    lerExtrasDoArtigo(contexto, a.numero).catch(() => null),
    aba === 'artigo' ? lerCitadoPor(contexto, a.id).catch(() => null) : null,
  ]);
  const citantes = citadoPor?.ok ? citadoPor.valor : [];
  const ex = extras?.ok ? extras.valor : null;
  const vencido = a.estado === 'publicado' && reverVencido(ex?.rever_ate ?? null, hojeEmBrasilia(new Date()));
  const noPortal = a.estado === 'publicado' && a.visibilidade !== 'interno'
    ? a.portais.map((p) => ({ nome: p.nome, href: rota('portal.artigo', { portal: p.slug, artigo: a.slug }) }))
    : [];
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Base de conhecimento', href: rota('conhecimento') }, { rotulo: a.numero, mono: true }]} />
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2 min-w-0">
          <p className="t-mono-m text-texto-secundario">{a.numero}</p>
          <h1 className="t-titulo-2" tabIndex={-1}>{a.titulo}</h1>
          <p className="t-rotulo-p text-texto-secundario">
            {[
              ROTULOS_DOS_ESTADOS_DE_ARTIGO[a.estado],
              a.versao_publicada === null ? 'sem versão publicada' : `versão ${a.versao_publicada}`,
              data ? (dataEHora(data) ?? null) : null,
              ROTULOS_DAS_VISIBILIDADES[a.visibilidade],
              a.categoria?.nome ?? 'sem categoria',
            ].filter(Boolean).join(' · ')}
          </p>
          {a.erro_conhecido ? <div><Selo tom="alerta" icone="triangle-alert">Erro conhecido</Selo></div> : null}
        </div>
        {escreve ? (
          <AcoesDoArtigo
            numero={a.numero} versao={a.versao}
            permitidas={{
              editar: a.estado !== 'arquivado' && a.permissoes.editar,
              duplicar: !problemaInvisivel,
              arquivar: a.estado !== 'arquivado' && a.permissoes.arquivar,
              noPortal,
            }}
          />
        ) : null}
      </div>
      {a.estado === 'arquivado' ? <Faixa tom="informacao" viva={false}>{`${M.arquivado}. Ele não volta a publicado; duplicar reaproveita o texto.`}</Faixa> : null}
      {a.proxima_versao ? (
        <Faixa tom="informacao" viva={false}>
          {`Há um rascunho da versão ${a.proxima_versao.numero_versao} em edição, salvo em ${dataEHora(a.proxima_versao.atualizado_em) ?? 'data não informada'}.`}
        </Faixa>
      ) : null}
      {a.revisao_pedida_em ? (
        <Faixa
          tom="alerta" viva={false}
          acao={escreve && a.permissoes.editar && a.estado !== 'arquivado' ? <BotaoLink href={rota('conhecimento.editar', { numero: a.numero })}>Atualizar</BotaoLink> : undefined}
        >
          Revisão pedida porque o problema foi fechado. Atualize o texto ou arquive o artigo em Mais ações.
        </Faixa>
      ) : null}
      {vencido && ex?.rever_ate ? (
        <Faixa
          tom="alerta" viva={false}
          acao={escreve && a.permissoes.editar ? <BotaoLink href={rota('conhecimento.editar', { numero: a.numero })}>Revisar</BotaoLink> : undefined}
        >
          {`Passou da data de rever (${dataCurta(ex.rever_ate)}). Confira se o texto continua certo.`}
        </Faixa>
      ) : null}
      <nav className="abas" aria-label="Seções do artigo">
        {ABAS.map((x) => (
          <Link key={x} className="aba" href={x === 'artigo' ? base : `${base}?aba=${x}`} aria-current={x === aba ? 'page' : undefined}>{ROTULOS_DAS_ABAS[x]}</Link>
        ))}
      </nav>
      <section aria-labelledby="titulo-aba" className="flex flex-col gap-4">
        <h2 id="titulo-aba" className="visualmente-oculto">{ROTULOS_DAS_ABAS[aba]}</h2>
        {aba === 'artigo' ? (
          <div className="flex flex-col lg:flex-row-reverse items-start gap-8">
          <IndiceDoArtigo indice={a.indice} />
          <article className="coluna-leitura flex flex-col gap-6 min-w-0">
            {a.resumo ? <p className="t-corpo-g">{a.resumo}</p> : null}
            <ConteudoDoArtigo html={a.corpoHtml} />
            {a.erro_conhecido && a.sintomasHtml ? <ConteudoDoArtigo html={a.sintomasHtml} titulo="Sintomas" /> : null}
            {a.erro_conhecido && a.causaHtml ? <ConteudoDoArtigo html={a.causaHtml} titulo="Causa" /> : null}
            {a.erro_conhecido && a.contornoHtml ? <ConteudoDoArtigo html={a.contornoHtml} titulo="Solução de contorno" /> : null}
            {a.erro_conhecido && a.problema?.visivel === true ? (
              <p className="t-corpo-m">{'Problema: '}{atende ? <Link className="link-texto" href={rota('problema', { numero: a.problema.numero })}>{a.problema.numero}</Link> : a.problema.numero}</p>
            ) : null}
            {a.estado === 'publicado' ? (
              <p className="t-corpo-m"><a className="link-texto" href={rota('conhecimento.markdown', { numero: a.numero })} download>Baixar em Markdown</a></p>
            ) : null}
            {escreve && a.permissoes.editar && a.estado === 'publicado' && ex ? <ReverAte numero={a.numero} inicial={ex.rever_ate} /> : null}
            {ex?.avaliacoes ? (
              <section className="flex flex-col gap-2" aria-labelledby="titulo-avaliacoes">
                <h2 id="titulo-avaliacoes" className="t-titulo-4">Avaliações de quem leu</h2>
                <p className="t-corpo-m">{`Ajudou: ${ex.avaliacoes.sim}. Não ajudou: ${ex.avaliacoes.nao}.`}</p>
                {ex.avaliacoes.comentarios.length > 0 ? (
                  <ul className="flex flex-col gap-2">
                    {ex.avaliacoes.comentarios.map((c, i) => (
                      <li key={i} className="t-corpo-m"><span className="t-rotulo-p text-texto-secundario">{dataEHora(c.em) ?? 'Sem data'}</span>{' '}{c.comentario}</li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
            {citantes.length > 0 ? (
              <section className="flex flex-col gap-2" aria-labelledby="titulo-citado-por">
                <h2 id="titulo-citado-por" className="t-titulo-4">Citado por</h2>
                <ul className="flex flex-col gap-1">
                  {citantes.map((c) => (
                    <li key={c.numero} className="flex flex-wrap gap-2">
                      <Link className="atd-link t-mono-m" href={rota('conhecimento.artigo', { numero: c.numero })}>{c.numero}</Link>
                      <span>{c.titulo}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {a.estado === 'publicado' && ex ? <AvaliacaoDoArtigo numero={a.numero} inicial={ex.minha} /> : null}
          </article>
          </div>
        ) : aba === 'vinculos' ? (
          <AbaDeVinculos contexto={contexto} artigo={a} atende={atende} escreve={escreve} />
        ) : aba === 'versoes' ? (
          <AbaDeVersoes contexto={contexto} artigo={a} escreve={escreve} parametros={parametros} />
        ) : (
          <AbaDeHistorico contexto={contexto} artigo={a} escreve={escreve} parametros={parametros} />
        )}
      </section>
    </>
  );
}
