'use client';
/**
 * TELA-244, a tabela e o detalhe (spec 0034, entrega C, RF-AD13 a RF-AD15):
 * resultado em selo com texto (`resultadoDaEntrega`), reenvios, e o diálogo
 * com as tentativas, o último erro (já cortado em 200 pelo banco), a
 * próxima tentativa e "Tentar agora" para `falhou` e `dead_letter`. Nunca
 * assunto, corpo nem endereço: a RPC não os devolve. O resultado da ação
 * vai para a página (`MensagemDaAcao`), porque o refresh pode mudar a linha.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { reenviarEnvio } from '@/app/_acoes/notificacoes';
import type { LinhaDeEnvio } from '@/lib/dados/saida';
import {
  dataHoraDaTela, podeTentarAgora, resultadoDaEntrega, ROTULOS_DOS_CANAIS, ROTULOS_DOS_EVENTOS, textoDoMotivo,
} from '@/lib/dominio/notificacoes/telas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import type { NomeDoIcone } from '@/components/ui/icone';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

const ICONES: Record<string, NomeDoIcone> = { sucesso: 'circle-check', alerta: 'refresh-cw', critico: 'circle-x', neutro: 'circle', informacao: 'clock' };
const evento = (t: string) => ROTULOS_DOS_EVENTOS[t as keyof typeof ROTULOS_DOS_EVENTOS] ?? t;
const canal = (c: string) => ROTULOS_DOS_CANAIS[c as keyof typeof ROTULOS_DOS_CANAIS] ?? c;

export function TabelaDeEntregas({ linhas, volta }: { linhas: readonly LinhaDeEnvio[]; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [aberta, setAberta] = useState<LinhaDeEnvio | null>(null);

  function tentarAgora(l: LinhaDeEnvio) {
    const fd = new FormData();
    fd.set('id', String(l.id));
    iniciar(async () => {
      const r = await reenviarEnvio(null, fd);
      setAberta(null);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem(r.valor.reenviado
        ? { tom: 'sucesso', texto: 'O envio voltou para a fila e sai nos próximos minutos.' }
        : { tom: 'alerta', texto: 'O destinatário não pode mais receber esta mensagem: o envio foi suprimido.' });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="cartao overflow-x-auto" tabIndex={0} role="region" aria-label="Entregas de notificação">
        <table className="tabela-adm">
          <caption className="visualmente-oculto">Entregas de notificação, da mais recente para a mais antiga</caption>
          <thead>
            <tr>
              <th scope="col">Quando</th><th scope="col">Evento</th><th scope="col">Canal</th><th scope="col">Para</th>
              <th scope="col">Registro</th><th scope="col">Resultado</th><th scope="col">Reenvios</th>
              <th scope="col"><span className="visualmente-oculto">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const r = resultadoDaEntrega(l.estado, l.tentativas);
              return (
                <tr key={l.id}>
                  <td>{dataHoraDaTela(l.criado_em)}</td>
                  <td>{evento(l.tipo_evento)}</td>
                  <td>{canal(l.canal)}</td>
                  <td>{l.destinatario ?? 'Canal do grupo'}</td>
                  <td>{l.numero ?? ''}</td>
                  <td><Selo tom={r.tom} icone={ICONES[r.tom] ?? 'circle'}>{r.rotulo}</Selo></td>
                  <td>{String(Math.max(l.tentativas - 1, 0))}</td>
                  <td><Botao tipo="terciario" onClick={() => setAberta(l)}>Detalhes<span className="visualmente-oculto">{` da entrega ${l.id}`}</span></Botao></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Dialogo aberto={aberta !== null} titulo="Detalhe da entrega" aoFechar={() => setAberta(null)} bloqueado={pendente} folha>
        {aberta ? (
          <div className="flex flex-col gap-3">
            <dl className="grid gap-2">
              <div><dt className="t-rotulo-m">Resultado</dt><dd className="t-corpo-m">{resultadoDaEntrega(aberta.estado, aberta.tentativas).rotulo}</dd></div>
              <div><dt className="t-rotulo-m">Tentativas</dt><dd className="t-corpo-m">{String(aberta.tentativas)}</dd></div>
              <div><dt className="t-rotulo-m">Criada em</dt><dd className="t-corpo-m">{dataHoraDaTela(aberta.criado_em)}</dd></div>
              {aberta.enviado_em ? <div><dt className="t-rotulo-m">Enviada em</dt><dd className="t-corpo-m">{dataHoraDaTela(aberta.enviado_em)}</dd></div> : null}
              {aberta.proxima_tentativa_em && !['enviado', 'dead_letter'].includes(aberta.estado) ? (
                <div><dt className="t-rotulo-m">Próxima tentativa</dt><dd className="t-corpo-m">{dataHoraDaTela(aberta.proxima_tentativa_em)}</dd></div>
              ) : null}
              {aberta.ultimo_erro ? <div><dt className="t-rotulo-m">Último erro</dt><dd className="t-corpo-m break-words">{aberta.ultimo_erro}</dd></div> : null}
              {textoDoMotivo(aberta.motivo_supressao) ? <div><dt className="t-rotulo-m">Motivo</dt><dd className="t-corpo-m">{textoDoMotivo(aberta.motivo_supressao)}</dd></div> : null}
            </dl>
            <div className="botoes">
              <Botao onClick={() => setAberta(null)} desabilitado={pendente}>Fechar</Botao>
              {podeTentarAgora(aberta.estado) ? (
                <Botao tipo="primario" carregando={pendente} onClick={() => { if (!pendente) tentarAgora(aberta); }}>Tentar agora</Botao>
              ) : null}
            </div>
          </div>
        ) : null}
      </Dialogo>
    </div>
  );
}
