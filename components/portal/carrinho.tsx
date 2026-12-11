'use client';
/**
 * Carrinho (TELA-015, Figma 39:5209 e estados 39:5918, 75:10941, 75:11417,
 * 39:6337) e a confirmação de envio (TELA-016, 39:6659) como estado da
 * mesma rota (SD-053). Chama as ações `removerLinha` e `enviarPedido` da
 * spec 0007; a chave de idempotência vem do servidor (divergência 10).
 *
 * O envio usa `onSubmit` com `startTransition`, para o comentário não ser
 * limpo quando o servidor recusa (ver formulario-do-item.tsx).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { enviarPedido, removerLinha } from '@/app/_acoes/catalogo';
import type { LinhaParaTela } from '@/lib/casos-de-uso/portal/telas';
import { LIMITE_DO_CARRINHO, MENSAGENS_DO_CARRINHO } from '@/lib/dominio/catalogo/carrinho';
import {
  contadorDeCaracteres, fechoDaLinhaIndisponivel, resumoDoPedido, rotuloDoEnvio, subtituloDoCarrinho, textoDeIgnoradas, textoDeIndisponiveis,
  type LinhaParaResumo,
} from '@/lib/dominio/portal/apresentacao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Icone, type NomeDoIcone } from '@/components/ui/icone';
import { rota } from '@/lib/rotas';

/** Limite do comentário na tela, como o quadro ("de 1.000 caracteres"); o servidor aceita até 2.000 (desvio da spec). */
export const MAXIMO_DO_COMENTARIO_NA_TELA = 1000;

type Props = {
  carrinhoId: number | null;
  linhas: LinhaParaTela[];
  chave: string;
  nomePessoa: string;
  catalogoHref: string;
  inicioHref: string;
  /** Slug do portal, para o link do pedido (função não passa de Server para Client Component). */
  slug: string;
};

function Info({ icone, children }: { icone: NomeDoIcone; children: string }) {
  return <p className="flex items-start gap-2 t-corpo-m text-texto-secundario"><Icone nome={icone} tamanho={16} className="mt-0.5" />{children}</p>;
}

function Remover({ linhaId, nome, rotulo }: { linhaId: number; nome: string; rotulo: string }) {
  const router = useRouter();
  const [estado, despachar, pendente] = useActionState(removerLinha, null);
  useEffect(() => {
    if (estado?.ok) router.refresh();
  }, [estado, router]);
  return (
    <form action={despachar} className="flex flex-col gap-1">
      <input type="hidden" name="linhaId" value={linhaId} />
      <Botao tipo="terciario" type="submit" carregando={pendente}>
        <span aria-hidden="true">{rotulo}</span>
        <span className="visualmente-oculto">{`${rotulo}: ${nome}`}</span>
      </Botao>
      {estado && !estado.ok ? <p className="erro-campo" role="alert"><Icone nome="circle-alert" tamanho={16} />{estado.mensagem}</p> : null}
    </form>
  );
}

function Linha({ l, nomePessoa, erro, slug, disponiveis }: { l: LinhaParaTela; nomePessoa: string; erro: boolean; slug: string; disponiveis: number }) {
  if (!l.disponivel) {
    return (
      <li className="linha-indisponivel flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="t-titulo-4 text-texto-secundario">{l.nome}</h2>
          <EtiquetaIndisponivel />
        </div>
        <Para nomePessoa={nomePessoa} />
        <p className="flex items-start gap-2 t-corpo-m"><Icone nome="ban" tamanho={16} className="mt-0.5" />{[l.aviso, fechoDaLinhaIndisponivel(disponiveis)].filter(Boolean).join(' ')}</p>
        <div><Remover linhaId={l.id} nome={l.nome} rotulo="Remover do carrinho" /></div>
      </li>
    );
  }
  return (
    <li className={`cartao flex flex-col gap-3 p-4${erro ? ' linha-com-erro' : ''}`}>
      <h2 className="t-titulo-4">{l.nome}</h2>
      <Para nomePessoa={nomePessoa} />
      {l.resumo ? <p className="t-corpo-m text-texto-secundario">{l.resumo}</p> : null}
      {l.prazo ? <Info icone="clock">{`Prazo previsto: ${l.prazo}`}</Info> : null}
      {l.itens > 1 ? <Info icone="users">{`Gera ${l.itens} itens, um por pessoa.`}</Info> : null}
      {/* Sem "Editar respostas" (RF-053 parcial), a saída é remover e pedir de novo (PEND-163). */}
      {erro ? <p className="flex items-start gap-2 t-corpo-m text-estado-critico-texto"><Icone nome="circle-alert" tamanho={16} className="mt-0.5" />As respostas desta linha não foram aceitas. Remova a linha e peça o serviço de novo.</p> : null}
      <div className="flex flex-wrap gap-1">
        <Remover linhaId={l.id} nome={l.nome} rotulo="Remover" />
        {erro ? (
          <BotaoLink tipo="terciario" href={rota('portal.item', { portal: slug, item: String(l.itemId) })}>
            <span aria-hidden="true">Pedir de novo</span>
            <span className="visualmente-oculto">{`Pedir de novo: ${l.nome}`}</span>
          </BotaoLink>
        ) : null}
      </div>
    </li>
  );
}

function EtiquetaIndisponivel() {
  return <span className="etiqueta tom-neutro"><Icone nome="ban" tamanho={16} />Indisponível</span>;
}

function Para({ nomePessoa }: { nomePessoa: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="t-rotulo-m text-texto-secundario">Para:</span>
      <span className="t-corpo-m">{`${nomePessoa} (você)`}</span>
    </div>
  );
}

type Pedido = { requisicao: string; detalhes: { numero: string; item: string; beneficiario: string; estado: string; proximo: string | null }[]; ignoradas: number[]; repetido: boolean };

function Confirmacao({ pedido, inicioHref, slug }: { pedido: Pedido; inicioHref: string; slug: string }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  const n = pedido.detalhes.length;
  return (
    <div className="flex flex-col gap-6 w-full max-w-(--layout-coluna-media) mx-auto">
      <div className="flex items-center gap-3">
        <Icone nome="circle-check" tamanho={24} className="text-estado-sucesso-texto" />
        <h1 ref={titulo} tabIndex={-1} className="t-titulo-1">{`Pedido ${pedido.requisicao} enviado`}</h1>
      </div>
      <p className="t-corpo-g text-texto-secundario" role="status">{`${n} ${n === 1 ? 'item criado' : 'itens criados'}.`}</p>
      {pedido.ignoradas.length > 0 ? (
        <Faixa tom="alerta">{textoDeIgnoradas(pedido.ignoradas.length)}</Faixa>
      ) : null}
      <section className="cartao p-4" aria-labelledby="itens-criados">
        <h2 id="itens-criados" className="t-titulo-4">Itens do pedido</h2>
        <ul>
          {pedido.detalhes.map((d) => (
            <li key={d.numero} className="flex flex-col gap-1 py-3 border-b border-borda-sutil last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="t-mono-m">{d.numero}</span>
                <EtiquetaEstado codigo={d.estado} />
              </div>
              <span className="t-corpo-m">{`${d.item}, para ${d.beneficiario}`}</span>
              {d.proximo ? <span className="t-legenda text-texto-secundario">{`Próximo passo: ${d.proximo}`}</span> : null}
            </li>
          ))}
        </ul>
      </section>
      <section className="cartao flex flex-col gap-2 p-4" aria-labelledby="depois">
        <h2 id="depois" className="t-titulo-4">Depois disso</h2>
        <Info icone="rss">Você acompanha cada item em Minhas solicitações.</Info>
      </section>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        {/* O acompanhamento é o detalhe do pedido, a TELA-018 (spec 0018; PEND-165). */}
        <BotaoLink tipo="primario" href={rota('portal.solicitacao', { portal: slug, numero: pedido.requisicao })}>Acompanhar o pedido</BotaoLink>
        <BotaoLink tipo="secundario" href={inicioHref}>Voltar ao início</BotaoLink>
      </div>
    </div>
  );
}

export function Carrinho({ carrinhoId, linhas, chave, nomePessoa, catalogoHref, inicioHref, slug }: Props) {
  const router = useRouter();
  const [estado, despachar, pendente] = useActionState(enviarPedido, null);
  const [usados, setUsados] = useState(0);
  const faixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!estado) return;
    if (estado.ok) router.refresh();
    else faixaRef.current?.focus();
  }, [estado, router]);

  if (estado?.ok) return <Confirmacao pedido={estado.valor} inicioHref={inicioHref} slug={slug} />;

  if (carrinhoId === null || linhas.length === 0) {
    // Quadro 39:5696: o título da página fica, e o vazio ocupa o lugar das linhas.
    return (
      <>
        <h1 className="t-titulo-1">Carrinho</h1>
        <EstadoVazio
          icone="inbox"
          titulo="Seu carrinho está vazio"
          texto="Escolha um serviço no catálogo. Você pode juntar vários serviços e várias pessoas em um único pedido."
          acao={<BotaoLink tipo="secundario" href={catalogoHref}>Ver o catálogo</BotaoLink>}
        />
      </>
    );
  }

  const paraResumo: LinhaParaResumo[] = linhas.map((l) => ({ itens: l.itens, exigeAprovacao: false, disponivel: l.disponivel }));
  const resumo = resumoDoPedido(paraResumo);
  const disponiveis = linhas.filter((l) => l.disponivel).length;
  const indisponiveis = linhas.length - disponiveis;
  const itens = paraResumo.filter((l) => l.disponivel).reduce((s, l) => s + l.itens, 0);
  const cheio = linhas.length >= LIMITE_DO_CARRINHO.linhas || itens >= LIMITE_DO_CARRINHO.itens;
  const linhaComErro = estado && !estado.ok && 'linha' in estado ? estado.linha : null;

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || disponiveis === 0) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  }

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-1">Carrinho</h1>
        <p className="t-corpo-g text-texto-secundario">{subtituloDoCarrinho(paraResumo)}</p>
      </div>
      {estado && !estado.ok ? (
        <div ref={faixaRef} tabIndex={-1}>
          <Faixa tom="critico">{linhaComErro !== null ? 'O pedido não foi enviado e nada foi criado. Remova a linha marcada e peça o serviço de novo pelo catálogo.' : estado.mensagem}</Faixa>
        </div>
      ) : null}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <div className="flex flex-col gap-4 flex-1 min-w-0 w-full">
          {indisponiveis > 0 ? (
            <Faixa tom="alerta">{textoDeIndisponiveis(indisponiveis, disponiveis)}</Faixa>
          ) : cheio ? (
            <Faixa tom="alerta">{MENSAGENS_DO_CARRINHO.limite}</Faixa>
          ) : (
            <Faixa tom="informacao">Itens com aprovação só começam depois de aprovados.</Faixa>
          )}
          <ul className="flex flex-col gap-4" aria-label="Linhas do carrinho">
            {linhas.map((l) => <Linha key={l.id} l={l} nomePessoa={nomePessoa} erro={l.id === linhaComErro} slug={slug} disponiveis={disponiveis} />)}
          </ul>
        </div>
        <aside className="cartao flex flex-col gap-4 p-4 w-full lg:w-(--layout-coluna-lateral) flex-none" aria-labelledby="resumo">
          <h2 id="resumo" className="t-titulo-4">Resumo do pedido</h2>
          <Info icone="shopping-cart">{resumo.servicos}</Info>
          <Info icone="ticket">{resumo.itens}</Info>
          {resumo.aprovacao ? <Info icone="user-check">{resumo.aprovacao}</Info> : null}
          <form className="flex flex-col gap-4" onSubmit={aoEnviar} noValidate>
            <input type="hidden" name="carrinhoId" value={carrinhoId} />
            <input type="hidden" name="chave" value={chave} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="comentario">Comentário para a equipe (opcional)</label>
              <textarea
                id="comentario"
                name="comentario"
                className="controle"
                maxLength={MAXIMO_DO_COMENTARIO_NA_TELA}
                aria-describedby="cont-com"
                onInput={(e) => setUsados([...e.currentTarget.value].length)}
              />
              <p className="ajuda" id="cont-com">{contadorDeCaracteres(usados, MAXIMO_DO_COMENTARIO_NA_TELA)}</p>
            </div>
            <Botao tipo="primario" type="submit" largo carregando={pendente} desabilitado={disponiveis === 0}>
              {pendente ? 'Enviando pedido' : rotuloDoEnvio(paraResumo)}
            </Botao>
          </form>
          <Link className="botao botao--terciario w-full" href={catalogoHref}>Continuar no catálogo</Link>
        </aside>
      </div>
    </>
  );
}
