/**
 * TELA-126 Base de conhecimento (spec 0029, RF-CO03): lista com busca,
 * filtros na URL, total e paginação de 25. A guarda vem antes de
 * `searchParams`. Só os resultados esperam a consulta; o carregamento não
 * apaga o cabeçalho nem os filtros. Sem contagem de usos.
 */
import { lerMeuTrabalhoNaBase } from '@/lib/casos-de-uso/conhecimento/revisoes';
import { dataCurta } from '@/lib/dominio/conhecimento/revisoes';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Esqueleto } from '@/components/ui/esqueleto';
import { Selo } from '@/components/ui/selo';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { listarBase } from '@/lib/casos-de-uso/conhecimento/telas';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import {
  ARTIGOS_POR_PAGINA, podeEscreverNaBase, ROTULOS_DAS_VISIBILIDADES, ROTULOS_DOS_ESTADOS_DE_ARTIGO,
} from '@/lib/dominio/conhecimento/telas';
import { ESTADOS_DE_ARTIGO, VISIBILIDADES } from '@/lib/dominio/conhecimento/tipos';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { consultaDaLista, queryDaLista, type ConsultaDaBase } from '@/lib/dominio/conhecimento/lista';
import { sessaoDaBase } from '../_sessao';

export const metadata: Metadata = { title: 'Base de conhecimento' };

type Parametros = Record<string, string | string[] | undefined>;

async function Resultados({ contexto, filtros, escreve }: { contexto: ContextoConhecimento; filtros: ConsultaDaBase; escreve: boolean }) {
  const base = rota('conhecimento');
  let r: Awaited<ReturnType<typeof listarBase>> | null = null;
  try {
    r = await listarBase(contexto, filtros);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('conhecimento.lista_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  }
  if (r === null || (!r.ok && r.erro.codigo !== 'entrada_invalida')) {
    return (
      <EstadoVazio erro icone="circle-alert" titulo="A base não carregou" texto={M.falhaDoBanco}
        acao={<BotaoLink href={`${base}${queryDaLista(filtros)}`}>Tentar de novo</BotaoLink>} />
    );
  }
  if (!r.ok) {
    return <EstadoVazio icone="search" titulo="Confira a busca" texto={M.termoDeBusca} acao={<BotaoLink href={base}>Limpar filtros</BotaoLink>} />;
  }
  const { total, itens } = r.valor;
  const temFiltro = queryDaLista({ ...filtros, pagina: 1 }) !== '';
  if (total === 0) {
    return (
      <EstadoVazio
        icone="search"
        titulo={temFiltro ? 'Nenhum artigo com estes filtros' : 'Nenhum artigo ainda'}
        texto={temFiltro ? 'Tire um filtro ou escreva o artigo que falta.' : 'Os artigos que você pode ler aparecem aqui.'}
        acao={(
          <span className="flex flex-wrap gap-2 justify-center">
            {temFiltro ? <BotaoLink href={base}>Limpar filtros</BotaoLink> : null}
            {escreve ? <BotaoLink tipo="primario" href={rota('conhecimento.escrever')}>Escrever artigo</BotaoLink> : null}
          </span>
        )}
      />
    );
  }
  const paginas = Math.ceil(total / ARTIGOS_POR_PAGINA);
  return (
    <>
      <p className="t-corpo-m text-texto-secundario" role="status">{total === 1 ? '1 artigo' : `${total} artigos`}</p>
      {itens.length === 0 ? (
        <EstadoVazio icone="search" titulo="Página sem artigos" texto="Volte à primeira página." acao={<BotaoLink href={`${base}${queryDaLista({ ...filtros, pagina: 1 })}`}>Primeira página</BotaoLink>} />
      ) : (
        <table className="atd-tabela">
            <caption className="visualmente-oculto">Artigos da base de conhecimento</caption>
            <thead>
              <tr><th scope="col">Número</th><th scope="col">Título</th><th scope="col">Estado</th><th scope="col">Público</th><th scope="col">Atualizado</th></tr>
            </thead>
            <tbody>
              {itens.map((a) => (
                <tr key={a.numero}>
                  <td className="numero"><span className="rotulo-celula">Número </span><Link href={rota('conhecimento.artigo', { numero: a.numero })}>{a.numero}</Link></td>
                  <td>
                    <span className="rotulo-celula">Título </span>
                    <span className="flex flex-col">
                      <span>{a.titulo}</span>
                      {a.categoria ? <span className="t-rotulo-p text-texto-secundario">{a.categoria}</span> : null}
                    </span>
                    <span className="selos">
                      {a.erro_conhecido ? <Selo tom="alerta" icone="triangle-alert">Erro conhecido</Selo> : null}
                      {a.revisao_pedida ? <Selo tom="alerta" icone="clock">Revisão pedida</Selo> : null}
                      {a.tem_proxima_versao ? <Selo tom="informacao" icone="info">Rascunho em edição</Selo> : null}
                    </span>
                  </td>
                  <td><span className="rotulo-celula">Estado </span>{ROTULOS_DOS_ESTADOS_DE_ARTIGO[a.estado]}</td>
                  <td><span className="rotulo-celula">Público </span>{ROTULOS_DAS_VISIBILIDADES[a.visibilidade]}</td>
                  <td><span className="rotulo-celula">Atualizado </span>{dataEHora(a.atualizado_em) ?? 'Não informado'}</td>
                </tr>
              ))}
            </tbody>
          </table>
      )}
      {paginas > 1 ? (
        <nav className="paginacao" aria-label="Páginas">
          {filtros.pagina > 1 ? <Link className="atd-link" href={`${base}${queryDaLista({ ...filtros, pagina: filtros.pagina - 1 })}`}>Anterior</Link> : null}
          <span className="t-rotulo-p">{`Página ${filtros.pagina} de ${paginas}`}</span>
          {filtros.pagina < paginas ? <Link className="atd-link" href={`${base}${queryDaLista({ ...filtros, pagina: filtros.pagina + 1 })}`}>Próxima</Link> : null}
        </nav>
      ) : null}
    </>
  );
}

/**
 * "Meu trabalho" (spec 0035, RF-BC08): meus rascunhos e os publicados a
 * rever nas categorias em que escrevo. A falha esconde o bloco.
 */
async function MeuTrabalho({ contexto }: { contexto: ContextoConhecimento }) {
  const r = await lerMeuTrabalhoNaBase(contexto).catch(() => null);
  if (!r?.ok) return null;
  const { rascunhos, a_rever: aRever } = r.valor;
  if (rascunhos.length === 0 && aRever.length === 0) return null;
  return (
    <section className="cartao flex flex-col gap-3 p-4" aria-labelledby="titulo-meu-trabalho">
      <h2 id="titulo-meu-trabalho" className="t-titulo-4">Meu trabalho</h2>
      {rascunhos.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="t-rotulo-m">{`Meus rascunhos (${rascunhos.length})`}</h3>
          <ul className="flex flex-col gap-1">
            {rascunhos.map((x) => (
              <li key={x.numero} className="flex flex-wrap gap-2">
                <Link className="atd-link t-mono-m" href={rota('conhecimento.editar', { numero: x.numero })}>{x.numero}</Link>
                <span>{x.titulo}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {aRever.length > 0 ? (
        <div className="flex flex-col gap-1">
          <h3 className="t-rotulo-m">{`A rever (${aRever.length})`}</h3>
          <ul className="flex flex-col gap-1">
            {aRever.map((x) => (
              <li key={x.numero} className="flex flex-wrap gap-2">
                <Link className="atd-link t-mono-m" href={rota('conhecimento.artigo', { numero: x.numero })}>{x.numero}</Link>
                <span>{x.titulo}</span>
                <span className="t-rotulo-p text-texto-secundario">{`desde ${dataCurta(x.rever_ate)}`}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

export default async function BaseDeConhecimento({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { sessao, contexto } = await sessaoDaBase();
  const filtros = consultaDaLista(await searchParams);
  const escreve = podeEscreverNaBase(sessao.autorizacao.papeis);
  const categorias = await contexto.dados.conhecimento.categoriasAtivas().catch(() => []);
  return (
    <>
      <div className="atd-cabecalho">
        <h1 className="t-titulo-2" tabIndex={-1}>Base de conhecimento</h1>
        {escreve ? <BotaoLink tipo="primario" href={rota('conhecimento.escrever')}>Escrever artigo</BotaoLink> : null}
      </div>
      {escreve ? <Suspense fallback={null}><MeuTrabalho contexto={contexto} /></Suspense> : null}
      <form key={queryDaLista(filtros)} method="get" action={rota('conhecimento')} className="atd-filtros" role="search" aria-label="Buscar artigos">
        <label className="campo base-busca">
          <span className="campo-rotulo">Buscar</span>
          <input className="controle" type="search" name="termo" defaultValue={filtros.termo ?? ''} minLength={2} maxLength={200} />
        </label>
        <label className="campo">
          <span className="campo-rotulo">Estado</span>
          <select className="controle" name="estado" defaultValue={filtros.estado ?? ''}>
            <option value="">Todos</option>
            {ESTADOS_DE_ARTIGO.map((e) => <option key={e} value={e}>{ROTULOS_DOS_ESTADOS_DE_ARTIGO[e]}</option>)}
          </select>
        </label>
        <label className="campo">
          <span className="campo-rotulo">Categoria</span>
          <select className="controle" name="categoria" defaultValue={filtros.categoriaId === null ? '' : String(filtros.categoriaId)}>
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </label>
        <label className="campo">
          <span className="campo-rotulo">Público</span>
          <select className="controle" name="visibilidade" defaultValue={filtros.visibilidade ?? ''}>
            <option value="">Todos</option>
            {VISIBILIDADES.map((v) => <option key={v} value={v}>{ROTULOS_DAS_VISIBILIDADES[v]}</option>)}
          </select>
        </label>
        <label className="opcao">
          <input type="checkbox" name="erro_conhecido" value="true" defaultChecked={filtros.erroConhecido === true} />
          Erro conhecido
        </label>
        <label className="opcao">
          <input type="checkbox" name="revisao" value="true" defaultChecked={filtros.revisaoPedida === true} />
          Revisão pedida
        </label>
        <button type="submit" className="botao botao--secundario"><span>Aplicar filtros</span></button>
        {queryDaLista({ ...filtros, pagina: 1 }) !== '' ? <Link className="atd-link" href={rota('conhecimento')}>Limpar filtros</Link> : null}
      </form>
      <Suspense key={queryDaLista(filtros)} fallback={<Esqueleto cartoes={3} rotulo="Carregando os artigos" cabecalho={<></>} />}>
        <Resultados contexto={contexto} filtros={filtros} escreve={escreve} />
      </Suspense>
    </>
  );
}
