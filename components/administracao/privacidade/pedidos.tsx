'use client';
/**
 * TELA-236, aba Pedidos (spec 0034, RF-AD22 e RF-AD23, condição C4): em
 * análise, atender, negar e anonimizar. A anonimização pede o e-mail atual do
 * titular digitado (nunca vem preenchido nem aparece) e, para conta
 * privilegiada, o diálogo "Confirme que é você".
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { anonimizarTitular, atenderPedido } from '@/app/_acoes/privacidade';
import {
  AJUDA_DA_RESPOSTA, AJUDA_DO_MOTIVO, LIMITES_DA_TELA, MENSAGENS_DA_PRIVACIDADE as T, pedeAnonimizacao, rotuloDoEstado, rotuloDoTipo,
} from '@/lib/dominio/lgpd/tela';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import { AvisoDoSegundoFator } from '../identificacao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';
import { useAcaoReautenticada } from '../reautenticacao';

export type PedidoNaTela = {
  id: number; titularId: string | null; titular: string | null; tipo: string; estado: string;
  campos: Record<string, string> | null; justificativa: string | null; prazo: string; atrasado: boolean;
};

type Aberto = { pedido: PedidoNaTela; acao: 'atendida' | 'negada' | 'anonimizar' };

export function PedidosDaFila({ pedidos, podeGravar, volta }: { pedidos: PedidoNaTela[]; podeGravar: boolean; volta: string }) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [pendente, iniciar] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const concluir = (texto: string) => {
    setAberto(null);
    setMensagem({ tom: 'sucesso', texto });
    router.refresh();
  };

  const acao = useAcaoReautenticada(anonimizarTitular, (e) => {
    if (e.ok) { concluir(T.anonimizada); return; }
    const registros = e.campos?.registros;
    setAberto(null);
    setMensagem(registros ? { tom: 'critico', texto: `${e.mensagem} ${T.registrosAbertos(registros)}` } : mensagemDaRecusa(e));
  }, volta);

  function responder(id: number, estado: 'em_analise' | 'atendida' | 'negada', resposta: string) {
    if (pendente) return;
    const fd = new FormData();
    fd.set('id', String(id));
    fd.set('estado', estado);
    fd.set('resposta', resposta);
    setMensagem(null);
    iniciar(async () => {
      const r = await atenderPedido(null, fd);
      if (!r.ok) { setAberto(null); setMensagem(mensagemDaRecusa(r)); return; }
      concluir(estado === 'em_analise' ? T.emAnalise : T.respondido);
    });
  }

  function enviarResposta(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!aberto || aberto.acao === 'anonimizar') return;
    responder(aberto.pedido.id, aberto.acao, String(new FormData(e.currentTarget).get('resposta') ?? ''));
  }

  function anonimizar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (acao.pendente) return;
    setMensagem(null);
    acao.executar(() => new FormData(form.current!));
  }

  const travado = !podeGravar || pendente || acao.pendente;

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <p className="t-corpo-m text-texto-secundario">{T.exportacao}</p>
      {!podeGravar ? <AvisoDoSegundoFator volta={volta} /> : null}
      {pedidos.length === 0 ? <p className="t-corpo-m">{T.semPedidos}</p> : (
        <table className="tabela-adm">
          <caption className="visualmente-oculto">Pedidos dos titulares</caption>
          <thead>
            <tr>
              <th scope="col">Titular</th><th scope="col">Tipo</th><th scope="col">Situação</th><th scope="col">Prazo</th>
              <th scope="col"><span className="visualmente-oculto">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {pedidos.map((p) => (
              <tr key={p.id}>
                <td>
                  <span className="rotulo-celula">Titular:</span>
                  <span className="flex flex-col">
                    {p.titularId
                      ? <Link className="link-acesso" href={rota('administracao.usuario', { usuario: p.titularId })}>{p.titular ?? 'Pessoa'}</Link>
                      : <span>{p.titular ?? 'Pessoa removida'}</span>}
                    {p.campos ? Object.entries(p.campos).map(([k, v]) => <span key={k} className="t-rotulo-p">{`${k}: ${v}`}</span>) : null}
                    {p.justificativa ? <span className="t-rotulo-p">{p.justificativa}</span> : null}
                  </span>
                </td>
                <td><span className="rotulo-celula">Tipo:</span>{rotuloDoTipo(p.tipo)}</td>
                <td><span className="rotulo-celula">Situação:</span>{rotuloDoEstado(p.estado)}</td>
                <td>
                  <span className="rotulo-celula">Prazo:</span>
                  <span className="flex flex-wrap items-center gap-2">
                    {p.prazo}
                    {p.atrasado ? <Selo tom="critico" icone="clock">Atrasado</Selo> : null}
                  </span>
                </td>
                <td>
                  <span className="flex flex-wrap gap-2">
                    {p.estado === 'recebida' ? (
                      <Botao desabilitado={travado} onClick={() => { if (podeGravar) responder(p.id, 'em_analise', ''); }}>Pôr em análise</Botao>
                    ) : null}
                    {pedeAnonimizacao(p.tipo) ? (
                      <Botao tipo="critico" desabilitado={travado || !p.titularId} onClick={() => { if (podeGravar && p.titularId) setAberto({ pedido: p, acao: 'anonimizar' }); }}>
                        Anonimizar
                      </Botao>
                    ) : (
                      <Botao desabilitado={travado} onClick={() => { if (podeGravar) setAberto({ pedido: p, acao: 'atendida' }); }}>Atender</Botao>
                    )}
                    <Botao desabilitado={travado} onClick={() => { if (podeGravar) setAberto({ pedido: p, acao: 'negada' }); }}>Negar</Botao>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialogo
        aberto={aberto !== null && aberto.acao !== 'anonimizar'} titulo={aberto?.acao === 'negada' ? 'Negar pedido' : 'Atender pedido'}
        aoFechar={() => setAberto((a) => (a?.acao === 'anonimizar' ? a : null))} folha
      >
        {aberto && aberto.acao !== 'anonimizar' ? (
          <form key={aberto.pedido.id} className="flex flex-col gap-4" noValidate onSubmit={enviarResposta}>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="resposta-ao-titular">Resposta ao titular</label>
              <textarea
                id="resposta-ao-titular" name="resposta" className="controle" rows={5}
                minLength={LIMITES_DA_TELA.resposta.minimo} maxLength={LIMITES_DA_TELA.resposta.maximo}
              />
              <p className="ajuda">{AJUDA_DA_RESPOSTA}</p>
            </div>
            <div className="botoes">
              <Botao onClick={() => setAberto(null)}>Voltar</Botao>
              <Botao tipo="primario" type="submit" carregando={pendente}>Enviar resposta</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
      <Dialogo
        aberto={aberto?.acao === 'anonimizar'} titulo={`Anonimizar ${aberto?.pedido.titular ?? 'a pessoa'}?`}
        aoFechar={() => setAberto((a) => (a?.acao === 'anonimizar' ? null : a))} bloqueado={acao.pendente} folha
      >
        {aberto?.acao === 'anonimizar' && aberto.pedido.titularId ? (
          <form ref={form} key={aberto.pedido.id} className="flex flex-col gap-4" noValidate onSubmit={anonimizar}>
            <p className="t-corpo-m">{T.oQueSome}</p>
            <p className="t-corpo-m">{T.oQueFica}</p>
            <p className="t-corpo-m">{T.irreversivel}</p>
            <input type="hidden" name="titularId" value={aberto.pedido.titularId} />
            <input type="hidden" name="pedidoId" value={aberto.pedido.id} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="motivo-anonimizar">Motivo</label>
              <textarea id="motivo-anonimizar" name="motivo" className="controle" rows={3} maxLength={LIMITES_DA_TELA.motivo.maximo} aria-describedby="ajuda-motivo-anonimizar" />
              <p className="ajuda" id="ajuda-motivo-anonimizar">{AJUDA_DO_MOTIVO} {T.motivo}</p>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="email-do-titular">E-mail do titular</label>
              <input id="email-do-titular" name="confirmacao" type="email" className="controle" autoComplete="off" aria-describedby="ajuda-email-titular" />
              <p className="ajuda" id="ajuda-email-titular">{T.emailDoTitular}</p>
              <Link className="link-acesso" href={rota('administracao.usuario', { usuario: aberto.pedido.titularId })}>Abrir a ficha da pessoa</Link>
            </div>
            <div className="botoes">
              <Botao onClick={() => setAberto(null)} desabilitado={acao.pendente}>Voltar</Botao>
              <Botao tipo="critico" type="submit" carregando={acao.pendente}>Anonimizar</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </>
  );
}
