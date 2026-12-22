/**
 * TELA-012 Busca (spec 0025, RF-O04 a RF-O06): serviços e artigos do portal
 * pela RPC `buscar_no_portal`, abas por link, 10 por página, e o número de
 * um registro da pessoa vai direto ao acompanhamento (RN-763), só com o
 * número que o banco devolveu (G0025-13).
 *
 * Banco indisponível não é lançado daqui: sob o `loading.tsx` (Suspense), um
 * erro no render do servidor vira o erro 419 do React no navegador quando a
 * pessoa tenta de novo (PEND-435). A página desenha o estado de erro.
 */
import { redirect } from 'next/navigation';
import { buscarNoPortalCompleto, ORIENTACAO_DO_TERMO } from '@/lib/casos-de-uso/portal/busca';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { paginaDe, textoDeResultados } from '@/lib/dominio/portal/apresentacao';
import { termoDaUrl, tipoDaBusca } from '@/lib/dominio/portal/entradas';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { comParametros, LinhaDeResultado, PaginacaoPorLink } from '@/components/portal/busca-e-base';
import { FalhaDaBusca } from '@/components/portal/falha-da-busca';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Icone } from '@/components/ui/icone';
import { sessaoDoPortal } from '../_sessao';

type Parametros = { params: Promise<{ portal: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Busca({ params, searchParams }: Parametros) {
  const [{ portal }, sp] = await Promise.all([params, searchParams]);
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const termo = termoDaUrl(sp.termo);
  const tipo = tipoDaBusca(sp.tipo);
  let r: Awaited<ReturnType<typeof buscarNoPortalCompleto>>;
  try {
    r = await buscarNoPortalCompleto(contexto, moldura.portalId, termo, tipo, paginaDe(sp.pagina));
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('portal.busca_falhou', { id_correlacao: contexto.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    return <FalhaDaBusca />;
  }
  const base = rota('portal.buscar', { portal: moldura.slug });
  const relatar = rota('portal.relatar-problema', { portal: moldura.slug });
  if (r.ok && r.valor.tipo === 'redirecionar') redirect(rota('portal.solicitacao', { portal: moldura.slug, numero: r.valor.numero }));

  const formulario = (
    <form method="get" action={base} role="search" aria-label="Refinar a busca" className="flex flex-wrap items-end gap-3 pilha-estreita">
      <div className="campo flex-1 min-w-0">
        <label className="campo-rotulo" htmlFor="termo-da-busca">O que você procura?</label>
        <input id="termo-da-busca" name="termo" type="search" className="controle" defaultValue={termo ?? ''} aria-describedby="orientacao-da-busca" />
        <p id="orientacao-da-busca" className="t-legenda text-texto-secundario">{ORIENTACAO_DO_TERMO}</p>
      </div>
      {tipo ? <input type="hidden" name="tipo" value={tipo} /> : null}
      <button type="submit" className="botao botao--primario"><Icone nome="search" />Buscar</button>
    </form>
  );

  if (!r.ok || r.valor.tipo !== 'resultado') {
    return (
      <>
        <h1 className="t-titulo-1">Buscar no portal</h1>
        <p className="visualmente-oculto" aria-live="polite" />
        {formulario}
      </>
    );
  }
  const b = r.valor;
  const total = tipo === 'servicos' ? b.totalServicos : tipo === 'artigos' ? b.totalArtigos : b.totalServicos + b.totalArtigos;
  const aba = (t: 'servicos' | 'artigos' | null, rotulo: string, n: number) => (
    <a className="aba" href={comParametros(base, { termo, tipo: t })} aria-current={tipo === t ? 'page' : undefined}>
      {rotulo}<span className="contador">{n}</span>
    </a>
  );
  const servicos = b.servicos.map((s) => (
    <LinhaDeResultado key={`s${s.id}`} tipo="Serviço" href={rota('portal.item', { portal: moldura.slug, item: String(s.id) })} titulo={s.nome} texto={s.descricaoCurta} />
  ));
  const artigos = b.artigos.map((a) => (
    <LinhaDeResultado key={`a${a.numero}`} tipo="Artigo" href={rota('portal.artigo', { portal: moldura.slug, artigo: a.slug })} titulo={a.titulo} texto={a.resumo} />
  ));
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="t-titulo-1">{`Resultados para "${termo}"`}</h1>
        <p className="t-corpo-m text-texto-secundario" aria-live="polite">{textoDeResultados(total)}</p>
      </div>
      {formulario}
      <nav className="abas" aria-label="Tipo de resultado">
        {aba(null, 'Tudo', b.totalServicos + b.totalArtigos)}
        {aba('servicos', 'Serviços', b.totalServicos)}
        {aba('artigos', 'Artigos', b.totalArtigos)}
      </nav>
      {total === 0 ? (
        <EstadoVazio
          icone="search"
          titulo={`Nenhum resultado para "${termo}"`}
          texto="Confira a grafia ou use outra palavra."
          acao={<BotaoLink tipo="primario" href={relatar}>Relatar um problema</BotaoLink>}
        />
      ) : tipo === null ? (
        <>
          {servicos.length > 0 ? (
            <section className="flex flex-col gap-3" aria-labelledby="grupo-servicos">
              <h2 id="grupo-servicos" className="t-titulo-3">Serviços</h2>
              <ul className="flex flex-col gap-3">{servicos}</ul>
              {b.totalServicos > servicos.length ? <a className="link-texto" href={comParametros(base, { termo, tipo: 'servicos' })}>Ver todos os serviços</a> : null}
            </section>
          ) : null}
          {artigos.length > 0 ? (
            <section className="flex flex-col gap-3" aria-labelledby="grupo-artigos">
              <h2 id="grupo-artigos" className="t-titulo-3">Artigos</h2>
              <ul className="flex flex-col gap-3">{artigos}</ul>
              {b.totalArtigos > artigos.length ? <a className="link-texto" href={comParametros(base, { termo, tipo: 'artigos' })}>Ver todos os artigos</a> : null}
            </section>
          ) : null}
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-3" aria-label={tipo === 'servicos' ? 'Serviços' : 'Artigos'}>{tipo === 'servicos' ? servicos : artigos}</ul>
          <PaginacaoPorLink pagina={b.pagina} paginas={b.paginas} href={(p) => comParametros(base, { termo, tipo, pagina: p })} />
        </>
      )}
    </>
  );
}
