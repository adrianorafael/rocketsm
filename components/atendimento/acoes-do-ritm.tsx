'use client';
/**
 * Ações da TELA-105 e o diálogo da TELA-130 (spec 0028, entrega B): os botões
 * do cabeçalho do RITM, o "Não concluído" (motivo que vira resposta ao
 * solicitante) e o "Cancelar o pedido". Só aparece o que o servidor permite
 * (RF-RA16). Os diálogos ficam fora de qualquer formulário, e o provedor, a
 * mensagem da última ação, a espera e a atribuição são os da TELA-106. Nenhum
 * valor de módulo com Zod é importado aqui.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { assumir, cancelarPedidoNoConsole, lerPreviaDoPedido, moverNoConsole, naoConcluirNoConsole } from '@/app/_acoes/atendimento';
import type { Previa } from '@/lib/casos-de-uso/atendimento/ritm';
import { rotuloDoCancelamento, type AcoesDeEstadoDoRitm } from '@/lib/dominio/atendimento/ritm';
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { useAcoesDoIncidente, useEnvio } from './acoes-do-incidente';

export type AcoesDoRitmNaTela = AcoesDeEstadoDoRitm & { assumir: boolean; cancelarPedido: boolean };

export function AcoesDoCabecalhoDoRitm({ acoes, requisicao }: { acoes: AcoesDoRitmNaTela; requisicao: string | null }) {
  const { dados, abrir } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();
  const [dialogo, setDialogo] = useState<'nao_concluido' | 'cancelar' | null>(null);
  const fechar = () => setDialogo(null);

  function assumirAgora() {
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    enviar(assumir, fd, () => {});
  }

  function mover(para: 'concluido' | 'em_atendimento') {
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('versao', String(dados.versao));
    fd.set('para', para);
    fd.set('notaPublica', 'false');
    enviar(moverNoConsole, fd, () => {});
  }

  return (
    <>
      <div className="acoes">
        {acoes.assumir ? <Botao tipo="primario" icone="user-check" carregando={pendente} onClick={assumirAgora}>Assumir</Botao> : null}
        {acoes.concluir ? <Botao tipo={acoes.assumir ? 'secundario' : 'primario'} icone="circle-check" carregando={pendente} onClick={() => mover('concluido')}>Concluir item</Botao> : null}
        {acoes.retomar ? <Botao carregando={pendente} onClick={() => mover('em_atendimento')}>Retomar</Botao> : null}
        {acoes.esperar ? <Botao onClick={() => abrir('espera')}>Colocar em espera</Botao> : null}
        {acoes.naoConcluir ? <Botao onClick={() => setDialogo('nao_concluido')}>Não concluído</Botao> : null}
        {acoes.cancelarPedido ? <Botao onClick={() => setDialogo('cancelar')}>Cancelar pedido</Botao> : null}
      </div>
      {dialogo === 'nao_concluido' ? <DialogoDeNaoConcluido aoFechar={fechar} /> : null}
      {dialogo === 'cancelar' ? <DialogoDeCancelarPedido requisicao={requisicao} aoFechar={fechar} /> : null}
    </>
  );
}

function ErroDoCampo({ id, texto }: { id: string; texto: string | undefined }) {
  if (!texto) return null;
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

function DialogoDeNaoConcluido({ aoFechar }: { aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();
  const [erro, setErro] = useState<string | null>(null);
  const [erroDoMotivo, setErroDoMotivo] = useState<string | undefined>();
  const id = useId();

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('versao', String(dados.versao));
    enviar(naoConcluirNoConsole, fd, (r) => {
      if (r.ok) return aoFechar();
      setErro(r.mensagem);
      setErroDoMotivo(r.campos?.motivo);
    });
  }

  return (
    <Dialogo aberto titulo={`Marcar ${dados.numero} como não concluído`} aoFechar={aoFechar}>
      <form className="flex flex-col gap-4" noValidate onSubmit={submeter}>
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-motivo`}>Motivo</label>
          <textarea id={`${id}-motivo`} name="motivo" className="controle" aria-invalid={erroDoMotivo ? true : undefined} aria-describedby={`${id}-ajuda ${id}-erro`} />
          <p className="ajuda" id={`${id}-ajuda`}>Pelo menos 10 caracteres. Vai como resposta ao solicitante.</p>
          <ErroDoCampo id={`${id}-erro`} texto={erroDoMotivo} />
        </div>
        <div className="botoes">
          <Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao>
          <Botao type="submit" tipo="critico" carregando={pendente}>Não concluído</Botao>
        </div>
      </form>
    </Dialogo>
  );
}

function DialogoDeCancelarPedido({ requisicao, aoFechar }: { requisicao: string | null; aoFechar: () => void }) {
  const { dados } = useAcoesDoIncidente();
  const { pendente, enviar } = useEnvio();
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [falhaDaPrevia, setFalhaDaPrevia] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState<Partial<Record<string, string>>>({});
  const [motivoId, setMotivoId] = useState('');
  const [resposta, setResposta] = useState('');
  const motivo = useRef<HTMLSelectElement>(null);
  const id = useId();
  const carregada = previa !== null;

  useEffect(() => {
    let vivo = true;
    lerPreviaDoPedido(dados.numero).then(
      (r) => {
        if (!vivo) return;
        if (r.ok) setPrevia(r.previa);
        else setFalhaDaPrevia(r.mensagem);
      },
      () => { if (vivo) setFalhaDaPrevia('Não foi possível carregar agora. Tente de novo em instantes.'); },
    );
    return () => { vivo = false; };
  }, [dados.numero, recarga]);

  // O foco vai ao motivo, nunca ao botão de perigo (RF-RA24); `autoFocus` não pega dentro do diálogo.
  useEffect(() => {
    if (carregada) motivo.current?.focus();
  }, [carregada]);

  const itens = previa?.itens ?? [];

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('numero', dados.numero);
    fd.set('itens', JSON.stringify(itens.map((i) => ({ numero: i.numero, versao: i.versao }))));
    fd.set('motivoId', motivoId);
    fd.set('resposta', resposta);
    enviar(cancelarPedidoNoConsole, fd, (r) => {
      if (r.ok) return aoFechar();
      setErro(r.mensagem);
      setCampos(r.campos ?? {});
      if (r.codigo === 'conflito_de_versao') setRecarga((n) => n + 1);
    });
  }

  return (
    <Dialogo aberto titulo={`Cancelar o pedido ${previa?.requisicao ?? requisicao ?? ''}?`} aoFechar={aoFechar} folha>
      <form className="flex flex-col gap-4" noValidate onSubmit={submeter}>
        {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
        {falhaDaPrevia ? <Faixa tom="critico" viva={false}>{falhaDaPrevia}</Faixa> : null}
        {previa === null && !falhaDaPrevia ? <p className="ajuda" role="status">Carregando os itens</p> : null}
        {previa !== null && itens.length === 0 ? <p className="t-corpo-m">Não há item seu para cancelar neste pedido.</p> : null}
        {itens.length > 0 ? (
          <ul className="flex flex-col gap-2" aria-label="Itens que serão cancelados">
            {itens.map((i) => (
              <li key={i.numero} className="atd-bloco">
                <p className="t-mono-m">{i.numero}</p>
                <p className="t-corpo-m">{`${estadoDe(i.estado).rotulo}, para ${i.beneficiario ?? 'pessoa não informada'}.`}</p>
                <p className="ajuda">Tarefas abertas e aprovações pendentes são canceladas e os relógios param. Tarefas concluídas e aprovações já decididas ficam.</p>
              </li>
            ))}
          </ul>
        ) : null}
        <Faixa tom="informacao" viva={false}>Itens deste pedido atendidos por outros grupos continuam e recebem o seu pedido de cancelamento.</Faixa>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-motivo`}>Motivo</label>
          <select
            id={`${id}-motivo`} ref={motivo} className="controle" value={motivoId} onChange={(e) => setMotivoId(e.target.value)}
            aria-invalid={campos.motivoId ? true : undefined} aria-describedby={`${id}-motivo-erro`}
          >
            <option value="" disabled>Escolha o motivo</option>
            {(previa?.motivos ?? []).map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
          </select>
          <ErroDoCampo id={`${id}-motivo-erro`} texto={campos.motivoId} />
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-resposta`}>Resposta ao solicitante</label>
          <textarea
            id={`${id}-resposta`} className="controle" value={resposta} onChange={(e) => setResposta(e.target.value)}
            aria-invalid={campos.resposta ? true : undefined} aria-describedby={`${id}-resposta-ajuda ${id}-resposta-erro`}
          />
          <p className="ajuda" id={`${id}-resposta-ajuda`}>De 10 a 2.000 caracteres. Vai como nota pública em cada item cancelado.</p>
          <ErroDoCampo id={`${id}-resposta-erro`} texto={campos.resposta} />
        </div>
        <div className="botoes">
          <Botao tipo="terciario" onClick={aoFechar}>Voltar</Botao>
          {itens.length > 0 ? <Botao type="submit" tipo="critico" carregando={pendente}>{rotuloDoCancelamento(itens.length)}</Botao> : null}
        </div>
      </form>
    </Dialogo>
  );
}
