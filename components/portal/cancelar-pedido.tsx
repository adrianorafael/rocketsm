'use client';
/**
 * TELA-038 Cancelar o pedido (spec 0025, RF-O23 a RF-O25; quadros 122:14439,
 * 122:14715 e 122:14904). O diálogo lê a prévia na abertura
 * (`previa_do_cancelamento_do_pedido`), pede o motivo e chama
 * `cancelarRequisicao`. A faixa do resultado vem do que o banco fez, não da
 * prévia, e sai no topo da página pela `AreaDoCancelamento`.
 */
import { useRouter } from 'next/navigation';
import {
  createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode,
} from 'react';
import { cancelarRequisicao } from '@/app/_acoes/catalogo';
import { previaDoCancelamentoDoPedido } from '@/app/_acoes/portal';
import type { PreviaDoCancelamento } from '@/lib/dados/portal';
import { contadorDeCaracteres, textoDoCancelamento } from '@/lib/dominio/portal/apresentacao';
import { LIMITES_DO_RELATO as L } from '@/lib/dominio/portal/relato';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Selecao } from '@/components/ui/selecao';

const FALHA = 'Não foi possível cancelar agora. Nada foi alterado. Tente de novo em alguns minutos.';

type Contexto = { resultado: string | null; definir: (texto: string) => void };
const ContextoDoCancelamento = createContext<Contexto | null>(null);

/** Envolve a TELA-018 para a faixa do resultado sair no topo. */
export function AreaDoCancelamento({ children }: { children: ReactNode }) {
  const [resultado, definir] = useState<string | null>(null);
  return <ContextoDoCancelamento.Provider value={{ resultado, definir }}>{children}</ContextoDoCancelamento.Provider>;
}

/** A faixa "3 itens cancelados." e afins (RF-O24), depois do cancelamento. */
export function FaixaDoCancelamento() {
  const c = useContext(ContextoDoCancelamento);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (c?.resultado) ref.current?.focus(); }, [c?.resultado]);
  if (!c?.resultado) return null;
  return <div ref={ref} tabIndex={-1}><Faixa tom="sucesso">{c.resultado}</Faixa></div>;
}

type Motivo = { id: number; rotulo: string; exigeTexto: boolean };

export function CancelarPedido({ requisicaoId, numero, motivos }: { requisicaoId: number; numero: string; motivos: Motivo[] }) {
  const router = useRouter();
  const area = useContext(ContextoDoCancelamento);
  const faixa = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [previa, setPrevia] = useState<PreviaDoCancelamento | null>(null);
  const [previaFalhou, setPreviaFalhou] = useState(false);
  const [motivoId, setMotivoId] = useState('');
  const [faltaDetalhe, setFaltaDetalhe] = useState(false);
  const [usados, setUsados] = useState(0);
  const [estado, despachar, pendente] = useActionState(async (anterior: unknown, fd: FormData) => {
    const r = await cancelarRequisicao(anterior, fd);
    if (r.ok) {
      setAberto(false);
      area?.definir(textoDoCancelamento(r.valor.cancelados, r.valor.pedidos));
    }
    if (r.ok || r.codigo === 'regra_violada') router.refresh();
    return r;
  }, null);
  const pedido = useRef(0);

  useEffect(() => {
    if (estado && !estado.ok) faixa.current?.focus();
  }, [estado]);

  function abrir() {
    setAberto(true);
    setPrevia(null);
    setPreviaFalhou(false);
    const meu = ++pedido.current;
    const fd = new FormData();
    fd.set('requisicaoId', String(requisicaoId));
    previaDoCancelamentoDoPedido(null, fd).then((r) => {
      if (meu !== pedido.current) return;
      if (r.ok) setPrevia(r.valor);
      else setPreviaFalhou(true);
    }, () => { if (meu === pedido.current) setPreviaFalhou(true); });
  }

  const exigeTexto = motivos.find((m) => String(m.id) === motivoId)?.exigeTexto ?? false;

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    const detalhe = String(fd.get('observacao') ?? '').trim();
    if (exigeTexto && detalhe.length === 0) {
      setFaltaDetalhe(true);
      return;
    }
    setFaltaDetalhe(false);
    fd.set('requisicaoId', String(requisicaoId));
    startTransition(() => despachar(fd));
  }

  const erro = estado && !estado.ok
    ? (estado.codigo === 'falha_de_dependencia' ? FALHA : (estado.campos?.motivoId ?? estado.campos?.observacao ?? estado.mensagem))
    : null;
  return (
    <>
      <Botao tipo="secundario" onClick={abrir}>Cancelar pedido</Botao>
      <Dialogo aberto={aberto} titulo={`Cancelar o pedido ${numero}?`} aoFechar={() => { pedido.current += 1; setAberto(false); }} folha bloqueado={pendente}>
        <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar} aria-label={`Cancelar o pedido ${numero}`}>
          {erro ? <div ref={faixa} tabIndex={-1}><Faixa tom="critico">{erro}</Faixa></div> : null}
          <p className="t-corpo-m">Os itens que ainda não começaram são cancelados agora. Os que já estão em atendimento recebem o seu pedido de cancelamento, e o time decide.</p>
          <div aria-live="polite" aria-busy={previa === null && !previaFalhou ? true : undefined}>
            {previaFalhou ? (
              <p className="t-corpo-m text-texto-secundario">Não foi possível mostrar os itens agora. O cancelamento continua valendo para o pedido inteiro.</p>
            ) : previa === null ? (
              <p className="t-corpo-m text-texto-secundario">Carregando os itens...</p>
            ) : (
              <ul className="flex flex-col gap-2" aria-label="Itens do pedido">
                {previa.itens.map((i) => (
                  <li key={i.numero} className="flex flex-col gap-1 py-2 border-b border-borda-sutil last:border-b-0">
                    <span className="flex flex-wrap items-center gap-2"><span className="t-mono-m">{i.numero}</span><span className="t-corpo-m">{i.titulo}</span></span>
                    <span className="flex items-center gap-2 t-legenda text-texto-secundario">
                      <Icone nome={i.seraCancelado ? 'circle-x' : 'circle-play'} tamanho={16} />
                      {i.seraCancelado ? 'Será cancelado' : 'Em atendimento: só o time pode cancelar'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Selecao
            id="motivo-do-pedido"
            rotulo="Motivo"
            nome="motivoId"
            valor=""
            obrigatorio
            opcoes={[['', 'Escolha um motivo'], ...motivos.map((m): [string, string] => [String(m.id), m.rotulo])]}
            aoMudar={(e) => setMotivoId(e.currentTarget.value)}
          />
          <div className="campo">
            <label className="campo-rotulo" htmlFor="detalhe-do-pedido">{exigeTexto ? 'Detalhe' : 'Detalhe (opcional)'}</label>
            <textarea
              id="detalhe-do-pedido"
              name="observacao"
              className="controle"
              rows={3}
              maxLength={L.motivoMaximo}
              aria-invalid={faltaDetalhe ? true : undefined}
              aria-describedby={faltaDetalhe ? 'erro-detalhe-do-pedido' : 'ajuda-detalhe-do-pedido'}
              onInput={(e) => setUsados([...e.currentTarget.value].length)}
            />
            {faltaDetalhe
              ? <p className="erro-campo" id="erro-detalhe-do-pedido"><Icone nome="circle-alert" tamanho={16} />Conte o motivo, com até 1.000 caracteres.</p>
              : <p className="ajuda" id="ajuda-detalhe-do-pedido">{`O motivo vai para cada item cancelado e para o time. ${contadorDeCaracteres(usados, L.motivoMaximo)}`}</p>}
          </div>
          <div className="botoes">
            <Botao tipo="secundario" autoFocus onClick={() => setAberto(false)} desabilitado={pendente}>Voltar</Botao>
            <Botao tipo="critico" type="submit" carregando={pendente}>{pendente ? 'Cancelando...' : 'Cancelar pedido'}</Botao>
          </div>
        </form>
      </Dialogo>
    </>
  );
}

