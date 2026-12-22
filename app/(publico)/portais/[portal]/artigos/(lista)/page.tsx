/**
 * TELA-020 Base de conhecimento do portal (spec 0025, RF-O12): artigos
 * publicados do portal pela RPC `listar_artigos_do_portal`, 20 por página,
 * com busca própria e o filtro "Assunto" num formulário GET. Termo fora do
 * tamanho mostra a orientação e lista sem ele.
 *
 * Banco indisponível não é lançado daqui: sob o `loading.tsx` (Suspense), um
 * erro no render do servidor vira o erro 419 do React no navegador quando a
 * pessoa tenta de novo (PEND-437). A página desenha o estado de erro.
 */
import { listarArtigosDaBase, ORIENTACAO_DO_TERMO } from '@/lib/casos-de-uso/portal/busca';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { dataNoFuso, FUSO_PADRAO, paginaDe, textoDeArtigos } from '@/lib/dominio/portal/apresentacao';
import { categoriaDaBase, termoDaUrl } from '@/lib/dominio/portal/entradas';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { comParametros, LinhaDeResultado, PaginacaoPorLink, TituloDaBase } from '@/components/portal/busca-e-base';
import { FalhaDaBase } from '@/components/portal/falha-da-base';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Icone } from '@/components/ui/icone';
import { Selecao } from '@/components/ui/selecao';
import { sessaoDoPortal } from '../../_sessao';

type Parametros = { params: Promise<{ portal: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function BaseDoPortal({ params, searchParams }: Parametros) {
  const [{ portal }, sp] = await Promise.all([params, searchParams]);
  const { contexto, moldura } = await sessaoDoPortal(portal);
  const termo = termoDaUrl(sp.termo);
  const categoria = categoriaDaBase(sp.categoria);
  const falhou = (erro?: unknown) => {
    log.erro('portal.base_falhou', {
      id_correlacao: contexto.idCorrelacao,
      codigo_erro: 'falha_de_dependencia',
      ...(erro === undefined ? {} : { pilha: pilhaSemMensagem(erro) }),
    });
    return <FalhaDaBase />;
  };
  let leituras;
  try {
    leituras = await Promise.all([
      listarArtigosDaBase(contexto, moldura.portalId, termo, categoria, paginaDe(sp.pagina)),
      contexto.dados.conhecimento.categoriasDoPortal(moldura.portalId),
    ]);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    return falhou(erro);
  }
  const [r, categorias] = leituras;
  const base = rota('portal.artigos', { portal: moldura.slug });
  const relatar = rota('portal.relatar-problema', { portal: moldura.slug });
  if (!r.ok) return falhou();
  const b = r.valor;
  const opcoes: [string, string][] = [['', 'Todos os assuntos'], ...(categorias.ok ? categorias.valor : []).map((c): [string, string] => [String(c.id), c.nome])];

  return (
    <>
      <div className="flex flex-col gap-1">
        <TituloDaBase />
        <p className="t-corpo-m text-texto-secundario" aria-live="polite">{textoDeArtigos(b.total)}</p>
      </div>
      <form method="get" action={base} role="search" aria-label="Buscar na base de conhecimento" className="flex flex-wrap items-end gap-3 pilha-estreita">
        <div className="campo flex-1 min-w-0">
          <label className="campo-rotulo" htmlFor="termo-da-base">Buscar artigos</label>
          <input
            id="termo-da-base"
            name="termo"
            type="search"
            className="controle"
            defaultValue={termo ?? ''}
            aria-invalid={b.termoInvalido ? true : undefined}
            aria-describedby="orientacao-da-base"
          />
          <p id="orientacao-da-base" className={b.termoInvalido ? 'erro-campo' : 't-legenda text-texto-secundario'}>{ORIENTACAO_DO_TERMO}</p>
        </div>
        <Selecao key={String(categoria ?? '')} id="assunto-da-base" rotulo="Assunto" nome="categoria" valor={categoria === null ? '' : String(categoria)} opcoes={opcoes} />
        <button type="submit" className="botao botao--primario"><Icone nome="search" />Buscar</button>
      </form>
      {b.artigos.length === 0 ? (
        <EstadoVazio
          icone="book-open"
          titulo="Nenhum artigo encontrado"
          texto="Confira a grafia, escolha outro assunto ou relate o problema."
          acao={<BotaoLink tipo="primario" href={relatar}>Relatar um problema</BotaoLink>}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3" aria-label="Artigos">
            {b.artigos.map((a) => {
              const atualizado = dataNoFuso(a.revisadoEm, FUSO_PADRAO);
              return (
                <LinhaDeResultado
                  key={a.numero}
                  tipo={a.categoria ?? 'Artigo'}
                  href={rota('portal.artigo', { portal: moldura.slug, artigo: a.slug })}
                  titulo={a.titulo}
                  texto={a.resumo}
                  extra={(
                    <p className="t-legenda text-texto-secundario">
                      {[atualizado ? `Atualizado em ${atualizado}` : null, `${a.minutosDeLeitura} min de leitura`].filter(Boolean).join(' · ')}
                    </p>
                  )}
                />
              );
            })}
          </ul>
          <PaginacaoPorLink pagina={b.pagina} paginas={b.paginas} href={(p) => comParametros(base, { termo, categoria, pagina: p })} />
        </>
      )}
    </>
  );
}
