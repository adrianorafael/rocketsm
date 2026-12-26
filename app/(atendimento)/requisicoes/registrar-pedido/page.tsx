/**
 * TELA-118 Pedido em nome de outra pessoa (spec 0028, entrega C, RF-RA27 a
 * RA31). Um passo por vez, no endereço: solicitante, item e formulário. Só
 * agente e coordenador (403 aos demais); a guarda vem antes de `searchParams`
 * e o banco confere tudo de novo em cada leitura e no envio.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EscolhaDoSolicitante } from '@/components/atendimento/escolha-do-solicitante';
import { FormularioDePedidoEmNome } from '@/components/atendimento/formulario-de-pedido-em-nome';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { LIMITES } from '@/lib/dominio/autenticacao';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DO_PEDIDO_EM_NOME as M, PAPEIS_DO_PEDIDO_EM_NOME, textoDoMotivo } from '@/lib/dominio/requisicoes/em-nome';
import { EsquemaDoId, EsquemaDoSolicitante } from '@/lib/dominio/requisicoes/em-nome-entradas';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { exigirPapel, type Sessao } from '@/lib/sessao';
import { sessaoDoAtendimento } from '../../_sessao';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDoAtendimento();
  await exigirPapel(PAPEIS_DO_PEDIDO_EM_NOME);
  return { title: 'Pedido em nome de outra pessoa' };
}

type Busca = { solicitante?: string | string[]; portal?: string | string[]; item?: string | string[]; q?: string | string[] };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return <EstadoVazio erro icone="circle-alert" titulo={titulo} texto={texto} acao={<BotaoLink href={rota('pedido.registrar')}>Começar de novo</BotaoLink>} />;
}

async function passo(sessao: Sessao, busca: Busca): Promise<ReactNode> {
  const solicitante = EsquemaDoSolicitante.safeParse(um(busca.solicitante));
  if (!solicitante.success) return <EscolhaDoSolicitante />;
  const dados = sessao.dados.pedidoEmNome;
  const portais = await dados.listarPortais(solicitante.data);
  if (!portais.ok) return <Aviso titulo="Não foi possível seguir" texto={portais.erro.message} />;
  const { solicitante: nome, portais: lista } = portais.valor;
  const pedido = EsquemaDoId.safeParse(um(busca.portal));
  const portal = lista.find((p) => pedido.success && p.id === pedido.data) ?? (lista.length === 1 ? lista[0] : undefined);
  const cabecalho = (
    <p className="t-corpo-m">
      {`Em nome de ${nome}. `}
      <Link className="link" href={rota('pedido.registrar')}>Trocar de pessoa</Link>
    </p>
  );
  if (lista.length === 0) return <>{cabecalho}<Aviso titulo="Nenhum portal" texto={`${nome} não alcança nenhum portal.`} /></>;
  const base = `${rota('pedido.registrar')}?solicitante=${solicitante.data}`;

  const item = EsquemaDoId.safeParse(um(busca.item));
  if (portal && item.success) {
    const f = await dados.lerFormulario(item.data, solicitante.data, portal.id);
    if (!f.ok) return <Aviso titulo="Não foi possível seguir" texto={f.erro.message} />;
    if (f.valor === null) return <>{cabecalho}<Aviso titulo="Item indisponível" texto={M.naoEncontrado} /></>;
    return (
      <>
        {cabecalho}
        <p><Link className="link" href={`${base}&portal=${portal.id}`}>Escolher outro item</Link></p>
        <FormularioDePedidoEmNome formulario={f.valor} solicitante={solicitante.data} solicitanteNome={nome} portalId={portal.id} />
      </>
    );
  }

  const escolhaDePortal = lista.length > 1 ? (
    <ul className="flex flex-wrap gap-4" aria-label="Portais da pessoa">
      {lista.map((p) => (
        <li key={p.id}><Link className="link" aria-current={portal?.id === p.id ? 'true' : undefined} href={`${base}&portal=${p.id}`}>{p.nome}</Link></li>
      ))}
    </ul>
  ) : null;
  if (!portal) return <>{cabecalho}<h2 className="t-titulo-3">Escolha o portal</h2>{escolhaDePortal}</>;

  if (!(await sessao.dados.limite.reservar(LIMITES.pedidoItensDoSolicitante, sessao.usuarioId)).cabe) {
    return <>{cabecalho}<Aviso titulo="Muitas buscas" texto={M.muitasBuscas} /></>;
  }
  const q = um(busca.q).trim().slice(0, 80);
  const itens = await dados.listarItens(solicitante.data, portal.id, q === '' ? null : q);
  if (!itens.ok) return <>{cabecalho}<Aviso titulo="Não foi possível listar" texto={itens.erro.message} /></>;
  log.info('pedido_em_nome.itens_listados', { id_correlacao: sessao.idCorrelacao });
  return (
    <>
      {cabecalho}
      {escolhaDePortal}
      <form method="get" action={rota('pedido.registrar')} className="flex flex-wrap items-end gap-3 pilha-estreita">
        <input type="hidden" name="solicitante" value={solicitante.data} />
        <input type="hidden" name="portal" value={portal.id} />
        <div className="campo">
          <label className="campo-rotulo" htmlFor="busca-de-item">Buscar item</label>
          <input id="busca-de-item" name="q" type="search" className="controle" defaultValue={q} maxLength={80} />
        </div>
        <button type="submit" className="botao botao--secundario">Buscar</button>
      </form>
      {itens.valor.length === 0 ? (
        <p className="t-corpo-m">Nenhum item encontrado para esta pessoa.</p>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Itens">
          {itens.valor.map((i) => (
            <li key={i.id} className="cartao flex flex-col gap-1 p-4">
              {i.motivo === null
                ? <Link className="link" href={`${base}&portal=${portal.id}&item=${i.id}`}>{i.nome}</Link>
                : <span className="t-corpo-m">{i.nome}</span>}
              {i.descricaoCurta ? <span className="t-corpo-m text-texto-secundario">{i.descricaoCurta}</span> : null}
              {i.motivo === null ? null : <span className="t-corpo-m">{textoDoMotivo(i.motivo)}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default async function RegistrarPedido({ searchParams }: { searchParams: Promise<Busca> }) {
  await sessaoDoAtendimento();
  const sessao = await exigirPapel(PAPEIS_DO_PEDIDO_EM_NOME);
  const busca = await searchParams;
  let conteudo: ReactNode;
  try {
    conteudo = await passo(sessao, busca);
  } catch (erro) {
    if (!(erro instanceof FalhaDeDependencia)) throw erro;
    log.erro('pedido_em_nome.leitura_falhou', { id_correlacao: sessao.idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
    conteudo = <Aviso titulo="A tela não carregou" texto="Tente de novo em instantes." />;
  }
  return (
    <>
      <div className="atd-cabecalho">
        <div className="flex flex-col gap-2">
          <h1 className="t-titulo-2" tabIndex={-1}>Pedido em nome de outra pessoa</h1>
          <p className="t-corpo-m text-texto-secundario">Para quem ligou, escreveu ou veio pessoalmente. A pessoa é quem solicita, e é avisada.</p>
        </div>
      </div>
      <div className="flex flex-col gap-4">{conteudo}</div>
    </>
  );
}
