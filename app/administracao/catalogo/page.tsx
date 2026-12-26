/**
 * TELA-209 `/administracao/catalogo` (spec 0032, RF-CA01 a RF-CA05): os
 * itens com busca, situação, portal e páginas de 25, e a aba das categorias.
 * Guarda antes de ler `searchParams`; sem `loading.tsx`. Os filtros vão na
 * URL (GET), para o link e o voltar funcionarem.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { Categorias } from '@/components/administracao/catalogo/categorias';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { idDaRota, lerCatalogoDaTela } from './_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Catálogo | Administração | FeedSM' };
}

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
const POR_PAGINA = 25;

/** O filtro da URL, saneado: valor fora da regra vira o padrão (a busca vai até 100). */
function filtroDaUrl(b: Busca) {
  const busca = um(b.busca)?.trim().slice(0, 100) || null;
  const s = um(b.situacao);
  const situacao = s === 'publicado' || s === 'rascunho' ? s : null;
  const portalId = idDaRota(um(b.portal) ?? '');
  const pagina = Math.min(idDaRota(um(b.pagina) ?? '') ?? 1, 10_000);
  return { busca, situacao, portalId, pagina } as const;
}

function endereco(base: string, f: ReturnType<typeof filtroDaUrl>, pagina: number) {
  const q = new URLSearchParams();
  if (f.busca) q.set('busca', f.busca);
  if (f.situacao) q.set('situacao', f.situacao);
  if (f.portalId) q.set('portal', String(f.portalId));
  if (pagina > 1) q.set('pagina', String(pagina));
  const t = q.toString();
  return t ? `${base}?${t}` : base;
}

export default async function Catalogo({ searchParams }: { searchParams: Promise<Busca> }) {
  const sessao = await sessaoDaAdministracao();
  const b = await searchParams;
  const aba = um(b.aba) === 'categorias' ? 'categorias' : 'itens';
  const filtro = filtroDaUrl(b);
  const lido = await lerCatalogoDaTela(sessao, filtro);
  const base = rota('administracao.catalogo');
  const volta = aba === 'categorias' ? `${base}?aba=categorias` : endereco(base, filtro, filtro.pagina);
  const paginas = lido ? Math.max(1, Math.ceil(lido.total / POR_PAGINA)) : 1;
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Catálogo' }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Catálogo</h1>
        <BotaoLink tipo="primario" href={rota('administracao.catalogo.item.novo')}>Novo item</BotaoLink>
      </div>
      <nav className="abas" aria-label="Catálogo">
        <Link className="aba" href={base} aria-current={aba === 'itens' ? 'page' : undefined}>Itens</Link>
        <Link className="aba" href={`${base}?aba=categorias`} aria-current={aba === 'categorias' ? 'page' : undefined}>Categorias</Link>
      </nav>
      {!lido ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o catálogo"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : aba === 'categorias' ? (
        <Categorias volta={volta}
          portais={lido.portais.map((p) => ({ id: p.id, nome: p.nome }))}
          categorias={lido.categorias.map((c) => ({
            id: c.id, portalId: c.portal_id, nome: c.nome, descricao: c.descricao, icone: c.icone, ativo: c.ativo, atualizadoEm: c.atualizado_em, itens: c.itens,
          }))} />
      ) : (
        <>
          <form className="cartao cartao-p grid gap-3 md:grid-cols-[1fr_12rem_12rem_auto] md:items-end" method="get" action={base} role="search" aria-label="Filtrar itens">
            <div className="campo">
              <label className="campo-rotulo" htmlFor="filtro-busca">Buscar pelo nome</label>
              <input id="filtro-busca" name="busca" type="search" className="controle" maxLength={100} defaultValue={filtro.busca ?? ''} />
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="filtro-situacao">Situação</label>
              <select id="filtro-situacao" name="situacao" className="controle" defaultValue={filtro.situacao ?? ''}>
                <option value="">Todas</option><option value="publicado">Publicados</option><option value="rascunho">Não publicados</option>
              </select>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="filtro-portal">Portal</label>
              <select id="filtro-portal" name="portal" className="controle" defaultValue={filtro.portalId ? String(filtro.portalId) : ''}>
                <option value="">Todos</option>
                {lido.portais.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </div>
            <div className="botoes"><button type="submit" className="botao botao--secundario"><span>Filtrar</span></button></div>
          </form>
          <p className="t-corpo-m" aria-live="polite">{`${lido.total} ${lido.total === 1 ? 'item' : 'itens'}`}</p>
          {lido.itens.length === 0 ? (
            <EstadoVazio icone="shopping-cart" titulo="Nenhum item encontrado"
              texto={filtro.busca || filtro.situacao || filtro.portalId ? 'Mude os filtros para ver outros itens.' : 'Crie o primeiro item do catálogo.'} />
          ) : (
            <div className="cartao overflow-x-auto">
              <table className="tabela-adm">
                <caption className="visualmente-oculto">Itens do catálogo</caption>
                <thead><tr><th scope="col">Item</th><th scope="col">Categoria</th><th scope="col">Situação</th><th scope="col">Formulário</th></tr></thead>
                <tbody>
                  {lido.itens.map((i) => (
                    <tr key={i.id}>
                      <th scope="row"><Link className="link-acesso" href={rota('administracao.catalogo.item', { item: String(i.id) })}>{i.nome}</Link></th>
                      <td>{i.categoria ? `${i.categoria}${i.portal ? ` (${i.portal})` : ''}` : 'Sem categoria'}</td>
                      <td>
                        <span className="flex flex-wrap gap-1">
                          {i.publicado ? <Selo tom="sucesso" icone="circle-check">Publicado</Selo> : <Selo tom="neutro" icone="circle-pause">Não publicado</Selo>}
                          {i.publico_anonimo ? <Selo tom="alerta" icone="lock-open">Sem login</Selo> : null}
                          {i.sensivel ? <Selo tom="critico" icone="lock">Sensível</Selo> : null}
                          {i.demonstracao ? <Selo tom="neutro" icone="info">Demonstração</Selo> : null}
                        </span>
                      </td>
                      <td>{`${i.versao ? `Versão ${i.versao}` : 'Sem versão'}${i.tem_rascunho ? ', com rascunho' : ''}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {paginas > 1 ? (
            <nav className="flex flex-wrap items-center gap-2" aria-label="Páginas">
              {filtro.pagina > 1 ? <BotaoLink icone="chevron-left" href={endereco(base, filtro, filtro.pagina - 1)}>Anterior</BotaoLink> : null}
              <span className="t-corpo-m">{`Página ${Math.min(filtro.pagina, paginas)} de ${paginas}`}</span>
              {filtro.pagina < paginas ? <BotaoLink icone="chevron-right" href={endereco(base, filtro, filtro.pagina + 1)}>Próxima</BotaoLink> : null}
            </nav>
          ) : null}
        </>
      )}
    </>
  );
}
