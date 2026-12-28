'use client';
/**
 * TELA-201, Checklist de go-live (spec 0034, RF-AD06 e RF-AD07): os treze
 * itens na ordem do banco, com situação, tipo, "como resolver", link só para
 * tela que existe, a confirmação dos manuais e "Declarar em produção".
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { concluirGoLive, confirmarItemGoLive } from '@/app/_acoes/configuracao';
import type { ChecklistLido } from '@/lib/dados/configuracao';
import { MENSAGENS_DO_GO_LIVE as T, TAMANHO_DA_OBSERVACAO, TEXTOS_DO_GO_LIVE, type DestinoDoItem } from '@/lib/dominio/configuracao/tela-go-live';
import { comParametro, rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import { Faixa } from '@/components/ui/faixa';
import { FormularioDeIdentificacao, type DadosDaIdentificacao } from './identificacao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from './mensagem-da-acao';

/** A data já formatada no fuso da instalação, por item manual. */
export type ConfirmacaoNaTela = { nome: string; data: string; observacao: string | null };

export function ChecklistDoGoLive({ checklist, identificacao, podeGravar, confirmacoes, concluidoEm, regrasAtivas, slasAtivos }: {
  checklist: Pick<ChecklistLido, 'itens' | 'concluivel'>;
  identificacao: DadosDaIdentificacao;
  podeGravar: boolean;
  confirmacoes: Partial<Record<string, ConfirmacaoNaTela>>;
  concluidoEm: string | null;
  regrasAtivas: number | null;
  slasAtivos: number | null;
}) {
  const router = useRouter();
  const volta = rota('administracao.go-live');
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [aberto, setAberto] = useState<'identificacao' | 'declarar' | null>(null);
  const [pendente, iniciar] = useTransition();
  const feitos = checklist.itens.filter((i) => i.ok).length;
  const pendencias = checklist.itens.length - feitos;

  function confirmar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    setMensagem(null);
    iniciar(async () => {
      const r = await confirmarItemGoLive(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: r.valor.confirmado ? T.itemConfirmado : T.itemDesfeito });
      router.refresh();
    });
  }

  function declarar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    iniciar(async () => {
      const r = await concluirGoLive(null, fd);
      setAberto(null);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: T.declarado });
      router.refresh();
    });
  }

  const destino = (d: DestinoDoItem) => {
    if (d === 'identificacao') {
      return <Botao key={d} tipo="terciario" onClick={() => setAberto('identificacao')}>Informar identificação</Botao>;
    }
    const [href, rotulo] = d === 'convidar'
      ? [rota('administracao.usuarios.convidar'), 'Convidar usuário']
      : d === 'autenticacao'
        ? [rota('administracao.autenticacao'), 'Ir para Autenticação']
        : [comParametro(rota('administracao.privacidade'), 'aba', 'retencao'), 'Ir para Privacidade e retenção'];
    return <Link key={d} className="link-acesso" href={href}>{rotulo}</Link>;
  };

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {concluidoEm ? <Faixa tom="sucesso">{T.emProducao(concluidoEm)}</Faixa> : null}
      {regrasAtivas === 0 ? <Faixa tom="alerta">{T.semRegra}</Faixa> : null}
      {regrasAtivas === null ? <Faixa tom="informacao">{T.regrasSemLeitura}</Faixa> : null}
      {slasAtivos === 0 ? (
        <Faixa tom="alerta">{T.semSla} <Link className="link-acesso" href={rota('administracao.sla')}>{T.irAoSla}</Link></Faixa>
      ) : null}
      {slasAtivos === null ? <Faixa tom="informacao">{T.slaSemLeitura}</Faixa> : null}
      <p className="t-titulo-4">{T.concluidos(feitos, checklist.itens.length)}</p>
      <ol className="flex flex-col gap-3">
        {checklist.itens.map((i) => {
          const texto = TEXTOS_DO_GO_LIVE[i.item];
          const c = confirmacoes[i.item];
          const id = `item-${i.item}`;
          return (
            <li key={i.item} className="cartao cartao-p flex flex-col gap-2" aria-labelledby={id}>
              <div className="flex flex-wrap items-center gap-3">
                <h2 id={id} className="t-titulo-4 flex-1 min-w-0">{texto.rotulo}</h2>
                <Selo tom={i.ok ? 'sucesso' : 'alerta'} icone={i.ok ? 'circle-check' : 'circle-alert'}>{i.ok ? 'Concluído' : 'Pendente'}</Selo>
                <Selo tom="neutro" icone={i.tipo === 'manual' ? 'user-check' : 'settings'}>{i.tipo === 'manual' ? 'Manual' : 'Automático'}</Selo>
              </div>
              <p className="t-corpo-m text-texto-secundario">{texto.comoResolver}</p>
              {texto.destinos.length > 0 ? <div className="flex flex-wrap items-center gap-3">{texto.destinos.map(destino)}</div> : null}
              {c ? (
                <p className="t-corpo-m">
                  {T.confirmado(c.nome, c.data)}
                  {c.observacao ? ` Observação: ${c.observacao}` : ''}
                </p>
              ) : null}
              {i.tipo === 'manual' ? (
                <form className="flex flex-col gap-2" noValidate onSubmit={confirmar} aria-label={`Confirmar: ${texto.rotulo}`}>
                  <input type="hidden" name="item" value={i.item} />
                  <input type="hidden" name="confirmado" value={i.ok ? 'false' : 'true'} />
                  {!i.ok ? (
                    <div className="campo">
                      <label className="campo-rotulo" htmlFor={`${id}-obs`}>Observação (opcional)</label>
                      <textarea id={`${id}-obs`} name="observacao" className="controle" rows={2} maxLength={TAMANHO_DA_OBSERVACAO} />
                    </div>
                  ) : null}
                  <div className="botoes">
                    <Botao type="submit" desabilitado={pendente}>{i.ok ? 'Desfazer confirmação' : 'Confirmar item'}</Botao>
                  </div>
                </form>
              ) : null}
            </li>
          );
        })}
      </ol>
      {concluidoEm ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <Botao
            tipo="primario" desabilitado={!checklist.concluivel} aria-describedby={checklist.concluivel ? undefined : 'motivo-pendencias'}
            onClick={() => { if (checklist.concluivel) setAberto('declarar'); }}
          >
            Declarar em produção
          </Botao>
          {!checklist.concluivel ? <p className="t-corpo-m" id="motivo-pendencias">{T.pendencias(pendencias)}</p> : null}
        </div>
      )}
      <Dialogo aberto={aberto === 'identificacao'} titulo="Identificação" aoFechar={() => setAberto(null)} folha>
        {aberto === 'identificacao' ? (
          <FormularioDeIdentificacao
            dados={identificacao} podeGravar={podeGravar} volta={volta}
            aoSalvar={(aviso) => { setAberto(null); setMensagem({ tom: 'sucesso', texto: aviso }); }}
          />
        ) : null}
      </Dialogo>
      <Dialogo aberto={aberto === 'declarar'} titulo="Declarar em produção?" aoFechar={() => setAberto(null)}>
        {aberto === 'declarar' ? (
          <form className="flex flex-col gap-4" onSubmit={declarar}>
            <p className="t-corpo-m">A instalação passa a constar como em produção, com a data de hoje. Isto não se desfaz.</p>
            <div className="botoes">
              <Botao onClick={() => setAberto(null)}>Voltar</Botao>
              <Botao tipo="primario" type="submit" carregando={pendente}>Declarar</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </>
  );
}
