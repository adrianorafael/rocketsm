/**
 * As abas "Vínculos" e "Versões" do artigo (spec 0029, RF-CO13 e RF-CO14),
 * lidas no servidor sob a sessão da pessoa.
 */
import Link from 'next/link';
import { ConferirSelos, RestaurarRevisao } from '@/components/consulta/acoes-do-historico';
import { RestaurarVersao } from '@/components/consulta/restaurar-versao';
import { VincularARegistro } from '@/components/consulta/vincular-a-registro';
import { ConteudoDoArtigo } from '@/components/portal/conteudo-do-artigo';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Selo } from '@/components/ui/selo';
import type { ContextoConhecimento } from '@/lib/casos-de-uso/conhecimento/artigos';
import { compararVersoes, mapaDosCitados, versoesDoArtigo, vinculosDoArtigo, type ArtigoParaAtendente, type ComparacaoDeVersoes } from '@/lib/casos-de-uso/conhecimento/leitura';
import { compararRevisoes, lerHistorico } from '@/lib/casos-de-uso/conhecimento/revisoes';
import { lerVersaoDoArtigo } from '@/lib/casos-de-uso/conhecimento/telas';
import { renderizarMarkdown } from '@/lib/dominio/conhecimento/markdown';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { ROTULOS_DAS_ORIGENS } from '@/lib/dominio/conhecimento/revisoes';
import { compararTextos, type Comparacao } from '@/lib/dominio/conhecimento/versoes';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { env } from '@/lib/env';
import { rota } from '@/lib/rotas';

export async function AbaDeVinculos({ contexto, artigo, atende, escreve }: {
  contexto: ContextoConhecimento; artigo: ArtigoParaAtendente; atende: boolean; escreve: boolean;
}) {
  const r = await vinculosDoArtigo(contexto, { numero: artigo.numero });
  if (!r.ok) return <EstadoVazio erro icone="circle-alert" titulo="Os vínculos não carregaram" texto={M.falhaDoBanco} />;
  return (
    <>
      <p className="t-corpo-m text-texto-secundario">{`Usado em ${artigo.usos} registro(s), ${artigo.usos_na_resolucao} deles na resolução.`}</p>
      {r.valor.length === 0 ? <p className="t-corpo-m text-texto-secundario">Os registros que você abre e que usam este artigo aparecem aqui.</p> : (
        <ul className="flex flex-col gap-2">
          {r.valor.map((v) => (
            <li key={v.tarefa_id} className="flex flex-wrap items-center gap-3">
              {atende
                ? <Link className="atd-link t-mono-m" href={rota('registro', { numero: v.numero })}>{v.numero}</Link>
                : <span className="t-mono-m">{v.numero}</span>}
              <span>{v.titulo}</span>
              <EtiquetaEstado codigo={v.estado} />
              {v.usado_na_resolucao ? <Selo tom="sucesso" icone="check">Usado na resolução</Selo> : null}
            </li>
          ))}
        </ul>
      )}
      {!atende && r.valor.length > 0 ? <p className="ajuda">Abrir o registro exige um papel de atendimento.</p> : null}
      {escreve && artigo.estado === 'publicado' ? <VincularARegistro numero={artigo.numero} /> : null}
    </>
  );
}

function Lado({ titulo, comparacao, lado }: { titulo: string; comparacao: Comparacao; lado: 'de' | 'para' }) {
  if (comparacao.grande) return null;
  const linhas = comparacao.linhas.filter((l) => l.tipo === 'igual' || l.tipo === (lado === 'de' ? 'removida' : 'incluida'));
  return (
    <ol aria-label={titulo}>
      {linhas.map((l, i) => (
        <li key={i} className={l.tipo === 'igual' ? undefined : l.tipo}>
          <span className="marca" aria-hidden="true">{l.tipo === 'removida' ? '-' : l.tipo === 'incluida' ? '+' : ''}</span>
          {l.tipo !== 'igual' ? <span className="visualmente-oculto">{l.tipo === 'removida' ? 'Removida: ' : 'Incluída: '}</span> : null}
          <span>{l.texto}</span>
        </li>
      ))}
    </ol>
  );
}

function Comparado({ c }: { c: Pick<ComparacaoDeVersoes, 'de' | 'para' | 'titulo' | 'corpo'> & { rotulo?: string } }) {
  const r = c.rotulo ?? 'Versão';
  return (
    <div className="flex flex-col gap-3">
      <h3 className="t-titulo-4">{`${r} ${c.de} e ${r.toLowerCase()} ${c.para}`}</h3>
      {c.titulo.grande || c.corpo.grande ? <p className="ajuda">O texto é grande demais para marcar as linhas. Abra cada versão para ler.</p> : null}
      <div className="base-comparacao">
        {(['de', 'para'] as const).map((lado) => (
          <section key={lado} className="flex flex-col gap-2 min-w-0" aria-label={`${r} ${c[lado]}`}>
            <h4 className="t-rotulo-m">{`${r} ${c[lado]}`}</h4>
            <Lado titulo={`Título na ${r.toLowerCase()} ${c[lado]}`} comparacao={c.titulo} lado={lado} />
            <Lado titulo={`Texto na ${r.toLowerCase()} ${c[lado]}`} comparacao={c.corpo} lado={lado} />
          </section>
        ))}
      </div>
    </div>
  );
}

const numeroDe = (v: unknown) => (typeof v === 'string' && /^\d{1,9}$/.test(v) && Number(v) >= 1 ? Number(v) : null);

export async function AbaDeVersoes({ contexto, artigo, escreve, parametros }: {
  contexto: ContextoConhecimento; artigo: ArtigoParaAtendente; escreve: boolean; parametros: Record<string, string | string[] | undefined>;
}) {
  const r = await versoesDoArtigo(contexto, { numero: artigo.numero });
  if (!r.ok) return <EstadoVazio erro icone="circle-alert" titulo="As versões não carregaram" texto={M.falhaDoBanco} />;
  const versoes = r.valor;
  if (versoes.length === 0) return <p className="t-corpo-m text-texto-secundario">As versões publicadas aparecem aqui.</p>;
  const base = `${rota('conhecimento.artigo', { numero: artigo.numero })}?aba=versoes`;
  const de = numeroDe(parametros.de);
  const para = numeroDe(parametros.para);
  const aberta = numeroDe(parametros.v);
  const [comparacao, inteira] = await Promise.all([
    de !== null && para !== null ? compararVersoes(contexto, { numero: artigo.numero, de, para }) : null,
    aberta !== null ? lerVersaoDoArtigo(contexto, artigo.id, aberta) : null,
  ]);
  const versao = inteira?.ok ? inteira.valor : null;
  const artigos = versao ? await mapaDosCitados(contexto, [versao.corpo]) : undefined;
  const opcoesDeImagem = { imagensExternas: 'link' as const, origemDeImagens: new URL(env.NEXT_PUBLIC_SUPABASE_URL).origin, ...(artigos ? { artigos } : {}) };
  return (
    <>
      <ul className="flex flex-col gap-2">
        {versoes.map((v) => (
          <li key={v.numero_versao} className="flex flex-wrap items-center gap-3">
            <Link className="atd-link" href={`${base}&v=${v.numero_versao}`} aria-current={aberta === v.numero_versao ? 'true' : undefined}>{`Abrir versão ${v.numero_versao}`}</Link>
            <span>{v.titulo}</span>
            <span className="t-rotulo-p text-texto-secundario">{`${dataEHora(v.publicado_em) ?? 'Sem data'}${v.autor ? `, por ${v.autor}` : ''}`}</span>
            {v.restaurada_de !== null ? <Selo tom="neutro" icone="info">{`Restaurada da ${v.restaurada_de}`}</Selo> : null}
            {v.numero_versao === artigo.versao_publicada ? <Selo tom="sucesso" icone="check">Atual</Selo> : null}
          </li>
        ))}
      </ul>
      {versoes.length > 1 ? (
        <form method="get" action={rota('conhecimento.artigo', { numero: artigo.numero })} className="atd-filtros">
          <input type="hidden" name="aba" value="versoes" />
          {(['de', 'para'] as const).map((nome) => (
            <label key={nome} className="campo">
              <span className="campo-rotulo">{nome === 'de' ? 'Comparar a versão' : 'com a versão'}</span>
              <select className="controle" name={nome} defaultValue={String((nome === 'de' ? de : para) ?? versoes[nome === 'de' ? 1 : 0]?.numero_versao ?? '')}>
                {versoes.map((v) => <option key={v.numero_versao} value={v.numero_versao}>{v.numero_versao}</option>)}
              </select>
            </label>
          ))}
          <button type="submit" className="botao botao--secundario"><span>Comparar</span></button>
        </form>
      ) : null}
      {comparacao ? (comparacao.ok ? <Comparado c={comparacao.valor} /> : <p className="erro-campo">{comparacao.erro.message}</p>) : null}
      {aberta !== null && versao === null ? <p className="erro-campo">{M.versaoInexistente}</p> : null}
      {versao ? (
        <section className="cartao flex flex-col gap-3 p-4" aria-labelledby="titulo-versao">
          <h3 id="titulo-versao" className="t-titulo-4">{`Versão ${versao.numero_versao}: ${versao.titulo}`}</h3>
          <ConteudoDoArtigo html={renderizarMarkdown(versao.corpo, opcoesDeImagem)} />
          {escreve && artigo.estado === 'publicado' && artigo.permissoes.publicar && versao.numero_versao !== artigo.versao_publicada ? (
            <RestaurarVersao
              numero={artigo.numero} versao={artigo.versao} numeroVersao={versao.numero_versao} publico={artigo.visibilidade === 'publico'}
              portais={artigo.portais.map((p) => p.nome)} visibilidadeDaVersao={versao.visibilidade} temRascunho={artigo.proxima_versao !== null}
            />
          ) : null}
        </section>
      ) : null}
    </>
  );
}

/**
 * A aba "Histórico" (spec 0035, RF-BC03 e RF-BC04): toda gravação, com
 * autor, comentário e quais foram publicadas; comparar duas revisões,
 * restaurar uma no rascunho e, para o administrador em aal2, conferir os
 * selos.
 */
export async function AbaDeHistorico({ contexto, artigo, escreve, parametros }: {
  contexto: ContextoConhecimento; artigo: ArtigoParaAtendente; escreve: boolean; parametros: Record<string, string | string[] | undefined>;
}) {
  const r = await lerHistorico(contexto, { numero: artigo.numero });
  if (!r.ok && r.erro.codigo === 'nao_encontrado') {
    return <p className="t-corpo-m text-texto-secundario">O histórico das gravações fica com quem escreve na categoria do artigo.</p>;
  }
  if (!r.ok) return <EstadoVazio erro icone="circle-alert" titulo="O histórico não carregou" texto={M.falhaDoBanco} />;
  const { revisoes, pode_restaurar: podeRestaurar, pode_conferir: podeConferir } = r.valor;
  if (revisoes.length === 0) return <p className="t-corpo-m text-texto-secundario">As gravações do artigo aparecem aqui.</p>;
  const base = `${rota('conhecimento.artigo', { numero: artigo.numero })}?aba=historico`;
  const de = numeroDe(parametros.de);
  const com = numeroDe(parametros.com);
  const comparacao = de !== null && com !== null ? await compararRevisoes(contexto, { numero: artigo.numero, de, com }) : null;
  const ultima = revisoes[0]?.numero ?? 0;
  return (
    <>
      {podeConferir ? <ConferirSelos numero={artigo.numero} /> : null}
      <ol className="flex flex-col gap-3" aria-label="Revisões, da mais nova à mais antiga">
        {revisoes.map((v) => (
          <li key={v.numero} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3">
              <span className="t-rotulo-m">{`Revisão ${v.numero}`}</span>
              <span>{v.titulo}</span>
              {v.no_ar ? <Selo tom="sucesso" icone="check">No ar</Selo> : v.publicada ? <Selo tom="neutro" icone="info">Publicada</Selo> : null}
              {v.restaurada_de !== null ? <Selo tom="neutro" icone="info">{`Restaurada da ${v.restaurada_de}`}</Selo> : null}
            </div>
            <span className="t-rotulo-p text-texto-secundario">
              {[ROTULOS_DAS_ORIGENS[v.origem], dataEHora(v.criado_em) ?? 'Sem data', v.autor ? `por ${v.autor}` : null].filter(Boolean).join(', ')}
            </span>
            {v.comentario ? <p className="t-corpo-m">{v.comentario}</p> : null}
            <div className="flex flex-wrap items-center gap-3">
              {v.numero > 1 ? <Link className="atd-link" href={`${base}&de=${v.numero - 1}&com=${v.numero}`}>Comparar com a anterior</Link> : null}
              {escreve && podeRestaurar && v.numero !== ultima && artigo.estado !== 'arquivado' ? (
                <RestaurarRevisao numero={artigo.numero} versao={artigo.versao} revisao={v.numero} publicado={artigo.estado === 'publicado'} />
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {revisoes.length > 1 ? (
        <form method="get" action={rota('conhecimento.artigo', { numero: artigo.numero })} className="atd-filtros">
          <input type="hidden" name="aba" value="historico" />
          {(['de', 'com'] as const).map((nome) => (
            <label key={nome} className="campo">
              <span className="campo-rotulo">{nome === 'de' ? 'Comparar a revisão' : 'com a revisão'}</span>
              <select className="controle" name={nome} defaultValue={String((nome === 'de' ? de : com) ?? revisoes[nome === 'de' ? 1 : 0]?.numero ?? '')}>
                {revisoes.map((v) => <option key={v.numero} value={v.numero}>{v.numero}</option>)}
              </select>
            </label>
          ))}
          <button type="submit" className="botao botao--secundario"><span>Comparar</span></button>
        </form>
      ) : null}
      {comparacao ? (comparacao.ok ? (
        <Comparado c={{
          de: comparacao.valor.de.numero, para: comparacao.valor.com.numero, rotulo: 'Revisão',
          titulo: compararTextos(comparacao.valor.de.titulo, comparacao.valor.com.titulo),
          corpo: compararTextos(comparacao.valor.de.corpo, comparacao.valor.com.corpo),
        }} />
      ) : <p className="erro-campo">{comparacao.erro.message}</p>) : null}
    </>
  );
}
