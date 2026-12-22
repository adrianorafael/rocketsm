/**
 * TELA-113, a página completa da busca (spec 0029, RF-CO15 a RF-CO23):
 * `/buscar?termo=` com filtros de tipo, estado e período e "ver todos"
 * paginado. A guarda vem antes de `searchParams`. Nenhum trecho de nota; o
 * termo não vai ao log.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CopiarEmail } from '@/components/consulta/copiar-email';
import { LinhaDeArtigo, LinhaDePessoa, LinhaDeRegistro } from '@/components/consulta/linha-de-resultado';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { Faixa } from '@/components/ui/faixa';
import { buscarNaPagina } from '@/lib/casos-de-uso/busca/busca';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import {
  type ConsultaDaBusca, DIAS_DA_BUSCA, GRUPOS_DA_BUSCA, type GrupoDaBusca, lerConsultaDaBusca, LINHAS_POR_PAGINA_DA_BUSCA,
  MENSAGENS_DA_BUSCA, PAGINA_MAXIMA, queryDaBusca, ROTULOS_DOS_GRUPOS, ROTULOS_DOS_TIPOS_DA_BUSCA, rotaDoItem, termoValido,
  TERMO_MAXIMO, TERMO_MINIMO, textoDaContagem, TIPOS_DA_BUSCA,
} from '@/lib/dominio/busca/busca';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { ESTADOS } from '@/lib/dominio/registros/tipos';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { sessaoDaBase } from '../_sessao';

export const metadata: Metadata = { title: 'Buscar' };

type Parametros = Record<string, string | string[] | undefined>;
type Papeis = { atendimento: boolean; administrador: boolean };

/** O rótulo das filas; código sem rótulo lá vira texto sem sublinhado. */
function rotuloDoEstado(codigo: string): string {
  const rotulo = estadoDe(codigo).rotulo;
  if (rotulo !== codigo) return rotulo;
  const texto = codigo.replaceAll('_', ' ');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

const paraAPagina = (c: ConsultaDaBusca) => `${rota('buscar')}${queryDaBusca(c)}`;

async function Resultados({ contexto, consulta, papeis }: { contexto: ContextoConhecimento; consulta: ConsultaDaBusca; papeis: Papeis }) {
  let r: Awaited<ReturnType<typeof buscarNaPagina>> | null = null;
  try {
    r = await buscarNaPagina(contexto, consulta);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('busca.falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  const tentarDeNovo = <BotaoLink href={paraAPagina(consulta)}>Tentar de novo</BotaoLink>;
  if (r === null) return <Faixa tom="alerta" acao={tentarDeNovo}>{MENSAGENS_DA_BUSCA.falha}</Faixa>;
  if (!r.ok) return <Faixa tom="alerta" acao={tentarDeNovo}>{r.erro.message}</Faixa>;
  if (r.valor.limitado) return <Faixa tom="alerta" acao={tentarDeNovo}>{MENSAGENS_DA_BUSCA.limitado}</Faixa>;
  const achado = r.valor;
  const grupos: readonly GrupoDaBusca[] = consulta.grupo ? [consulta.grupo] : GRUPOS_DA_BUSCA;
  const comItens = grupos.filter((g) => achado[g].itens.length > 0);
  if (comItens.length === 0) {
    return (
      <EstadoVazio
        icone="search"
        titulo={`Nenhum resultado para “${consulta.termo}”`}
        texto="Tente outra grafia ou menos palavras. Se souber o número, digite-o, por exemplo inc4512."
        acao={<BotaoLink href={rota('buscar')}>Limpar a busca</BotaoLink>}
      />
    );
  }
  return (
    <>
      {comItens.map((g) => {
        const { total, mais } = achado[g];
        const porPagina = consulta.grupo ? LINHAS_POR_PAGINA_DA_BUSCA : achado[g].itens.length;
        const paginas = consulta.grupo ? Math.min(PAGINA_MAXIMA, Math.ceil(total / porPagina)) : 1;
        return (
          <section key={g} className="cartao cartao-p flex flex-col gap-3" aria-labelledby={`grupo-${g}`}>
            <h2 id={`grupo-${g}`} className="t-titulo-4">{ROTULOS_DOS_GRUPOS[g]} ({textoDaContagem(total)})</h2>
            <ul className="flex flex-col gap-3">
              {g === 'registros' ? achado.registros.itens.map((item) => {
                const nome = rotaDoItem(item.numero);
                return (
                  <li key={item.numero}>
                    {papeis.atendimento && nome
                      ? <Link className="link-resultado" href={rota(nome, { numero: item.numero })}><LinhaDeRegistro item={item} semPapel={false} /></Link>
                      : <LinhaDeRegistro item={item} semPapel />}
                  </li>
                );
              }) : null}
              {g === 'artigos' ? achado.artigos.itens.map((item) => (
                <li key={item.numero}>
                  <Link className="link-resultado" href={rota('conhecimento.artigo', { numero: item.numero })}><LinhaDeArtigo item={item} /></Link>
                </li>
              )) : null}
              {g === 'pessoas' ? achado.pessoas.itens.map((item) => (
                <li key={item.email} className="flex flex-wrap items-center justify-between gap-3">
                  {papeis.administrador && item.id
                    ? <Link className="link-resultado" href={rota('administracao.usuario', { usuario: item.id })}><LinhaDePessoa item={item} /></Link>
                    : <><LinhaDePessoa item={item} /><CopiarEmail nome={item.nome} email={item.email} /></>}
                </li>
              )) : null}
            </ul>
            {mais ? <p className="t-legenda text-texto-secundario">{MENSAGENS_DA_BUSCA.haMais}</p> : null}
            {!consulta.grupo && total > achado[g].itens.length
              ? <Link className="atd-link" href={paraAPagina({ ...consulta, grupo: g, pagina: 1 })}>Ver todos em {ROTULOS_DOS_GRUPOS[g]}</Link>
              : null}
            {paginas > 1 ? (
              <nav className="paginacao" aria-label="Páginas">
                {consulta.pagina > 1 ? <Link className="atd-link" href={paraAPagina({ ...consulta, pagina: consulta.pagina - 1 })}>Anterior</Link> : null}
                <span className="t-rotulo-p">{`Página ${consulta.pagina} de ${paginas}`}</span>
                {consulta.pagina < paginas ? <Link className="atd-link" href={paraAPagina({ ...consulta, pagina: consulta.pagina + 1 })}>Próxima</Link> : null}
              </nav>
            ) : null}
          </section>
        );
      })}
      <p className="t-legenda text-texto-secundario">{MENSAGENS_DA_BUSCA.soOQueVe}</p>
    </>
  );
}

export default async function Buscar({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { sessao, contexto } = await sessaoDaBase();
  const consulta = lerConsultaDaBusca(await searchParams, (tipo) => ESTADOS[tipo]);
  const papeis: Papeis = {
    atendimento: temPapelDeAtendimento(sessao.autorizacao.papeis),
    administrador: sessao.autorizacao.papeis.includes('administrador'),
  };
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>Buscar</h1>
      </div>
      <form key={queryDaBusca(consulta)} method="get" action={rota('buscar')} className="atd-filtros" role="search" aria-label="Buscar em tudo">
        <label className="campo base-busca">
          <span className="campo-rotulo">Termo</span>
          <input className="controle" type="search" name="termo" defaultValue={consulta.termo} minLength={TERMO_MINIMO} maxLength={TERMO_MAXIMO} required />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Tipo de registro</span>
          <select className="controle" name="tipo" defaultValue={consulta.tipo ?? ''}>
            <option value="">Tudo</option>
            {TIPOS_DA_BUSCA.map((t) => <option key={t} value={t}>{ROTULOS_DOS_TIPOS_DA_BUSCA[t]}</option>)}
          </select>
        </label>
        {consulta.tipo ? (
          <label className="campo">
            <span className="campo-rotulo">Estado</span>
            <select className="controle" name="estado" defaultValue={consulta.estado ?? ''}>
              <option value="">Todos</option>
              {ESTADOS[consulta.tipo].map((e) => <option key={e} value={e}>{rotuloDoEstado(e)}</option>)}
            </select>
          </label>
        ) : null}
        <label className="campo">
          <span className="campo-rotulo">Período</span>
          <select className="controle" name="dias" defaultValue={consulta.dias ? String(consulta.dias) : ''}>
            <option value="">Tudo</option>
            {DIAS_DA_BUSCA.map((d) => <option key={d} value={d}>{`Últimos ${d} dias`}</option>)}
          </select>
        </label>
        {consulta.grupo && !consulta.tipo ? <input type="hidden" name="grupo" value={consulta.grupo} /> : null}
        <button type="submit" className="botao botao--secundario"><span>Buscar</span></button>
        {consulta.grupo || consulta.dias ? <Link className="atd-link" href={paraAPagina({ ...consulta, grupo: null, tipo: null, estado: null, dias: null, pagina: 1 })}>Limpar filtros</Link> : null}
      </form>
      {termoValido(consulta.termo) ? (
        <Suspense key={queryDaBusca(consulta)} fallback={<Esqueleto cartoes={3} rotulo="Buscando" cabecalho={<></>} />}>
          <Resultados contexto={contexto} consulta={consulta} papeis={papeis} />
        </Suspense>
      ) : (
        <p className="t-corpo-m text-texto-secundario">
          {consulta.termo ? MENSAGENS_DA_BUSCA.curto : `Digite um número, um assunto ou o nome de uma pessoa. ${MENSAGENS_DA_BUSCA.soOQueVe}`}
        </p>
      )}
    </>
  );
}
