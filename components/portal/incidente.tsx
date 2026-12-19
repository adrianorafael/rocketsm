'use client';
/**
 * Ações do solicitante na TELA-037 (spec 0025, RF-O18, RF-O19 e RF-O21):
 * mensagem, resposta à solução e cancelamento do próprio INC. Cada uma é um
 * formulário próprio (o diálogo fica fora de qualquer outro `<form>`), com
 * `onSubmit` e `startTransition` para não perder o que foi digitado quando o
 * servidor recusa. `privada` e o motivo do cancelamento nunca vão no
 * formulário: o servidor decide.
 */
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { cancelarMeuIncidenteDoPortal, enviarMensagemDoPortal } from '@/app/_acoes/portal';
import { responderSolucao } from '@/app/_acoes/registros';
import { contadorDeCaracteres } from '@/lib/dominio/portal/apresentacao';
import { LIMITES_DO_RELATO as L, MENSAGENS_DO_RELATO as M } from '@/lib/dominio/portal/relato';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';

function ErroDoCampo({ id, texto }: { id: string; texto: string }) {
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

/** RF-O18: a caixa de mensagem; Ctrl + Enter envia. */
export function CaixaDeMensagem({ tarefaId }: { tarefaId: number }) {
  const router = useRouter();
  const caixa = useRef<HTMLTextAreaElement>(null);
  const [usados, setUsados] = useState(0);
  const [aviso, setAviso] = useState('');
  const [estado, despachar, pendente] = useActionState(async (anterior: unknown, fd: FormData) => {
    const r = await enviarMensagemDoPortal(anterior, fd);
    if (r.ok) {
      if (caixa.current) caixa.current.value = '';
      setUsados(0);
      setAviso(M.mensagemEnviada);
      router.refresh();
    }
    return r;
  }, null);

  // Depois do envio, aceito ou não, o foco volta à caixa.
  useEffect(() => {
    if (estado) caixa.current?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    fd.set('tarefaId', String(tarefaId));
    setAviso('');
    startTransition(() => despachar(fd));
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  }

  const erro = estado && !estado.ok ? (estado.campos?.corpo ?? estado.mensagem) : null;
  return (
    <form className="cartao flex flex-col gap-3 p-4" aria-label="Enviar mensagem" noValidate onSubmit={aoEnviar}>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="mensagem-do-portal">Mensagem</label>
        <textarea
          ref={caixa}
          id="mensagem-do-portal"
          name="corpo"
          className="controle"
          rows={4}
          maxLength={L.mensagemMaxima}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'erro-mensagem-do-portal' : 'ajuda-mensagem-do-portal'}
          onInput={(e) => setUsados([...e.currentTarget.value].length)}
          onKeyDown={aoTeclar}
        />
        {erro
          ? <ErroDoCampo id="erro-mensagem-do-portal" texto={erro} />
          : <p className="ajuda" id="ajuda-mensagem-do-portal">{`Ctrl + Enter envia. ${contadorDeCaracteres(usados, L.mensagemMaxima)}`}</p>}
      </div>
      <p className="t-corpo-m text-texto-secundario" role="status">{aviso}</p>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <Botao tipo="primario" type="submit" icone="send" carregando={pendente}>{pendente ? 'Enviando...' : 'Enviar mensagem'}</Botao>
      </div>
    </form>
  );
}

/** RF-O19: "Sim, resolveu" fecha; "Não, continua" pede o comentário e reabre. */
export function RespostaDaSolucao({ tarefaId, versao }: { tarefaId: number; versao: number }) {
  const router = useRouter();
  const faixa = useRef<HTMLDivElement>(null);
  const comentario = useRef<HTMLTextAreaElement>(null);
  const [estado, despachar, pendente] = useActionState(async (anterior: Parameters<typeof responderSolucao>[0], fd: FormData) => {
    const r = await responderSolucao(anterior, fd);
    if (r.ok || r.codigo === 'conflito_de_versao') router.refresh();
    return r;
  }, null);
  const [continua, setContinua] = useState(false);
  const [faltaComentario, setFaltaComentario] = useState(false);
  const [usados, setUsados] = useState(0);

  useEffect(() => {
    if (estado && !estado.ok) faixa.current?.focus();
  }, [estado]);

  useEffect(() => {
    if (continua) comentario.current?.focus();
  }, [continua]);

  function enviar(resolvido: boolean, motivo: string | null) {
    const fd = new FormData();
    fd.set('tarefaId', String(tarefaId));
    fd.set('versao', String(versao));
    fd.set('resolvido', resolvido ? 'true' : 'false');
    if (motivo !== null) fd.set('motivo', motivo);
    startTransition(() => despachar(fd));
  }

  function aoEnviarComentario(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const texto = String(new FormData(e.currentTarget).get('motivo') ?? '').trim();
    if (texto.length === 0 || [...texto].length > L.comentarioMaximo) {
      setFaltaComentario(true);
      comentario.current?.focus();
      return;
    }
    setFaltaComentario(false);
    enviar(false, texto);
  }

  const mensagem = estado && !estado.ok ? (estado.codigo === 'conflito_de_versao' ? M.versao : estado.mensagem) : null;
  return (
    <div className="flex flex-col gap-3">
      {mensagem ? <div ref={faixa} tabIndex={-1}><Faixa tom="critico">{mensagem}</Faixa></div> : null}
      {continua ? (
        <form className="flex flex-col gap-3" aria-label="O problema continua" noValidate onSubmit={aoEnviarComentario}>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="comentario-da-solucao">O que continua acontecendo?</label>
            <textarea
              ref={comentario}
              id="comentario-da-solucao"
              name="motivo"
              className="controle"
              rows={4}
              maxLength={L.comentarioMaximo}
              aria-invalid={faltaComentario ? true : undefined}
              aria-describedby={faltaComentario ? 'erro-comentario-da-solucao' : 'ajuda-comentario-da-solucao'}
              onInput={(e) => setUsados([...e.currentTarget.value].length)}
            />
            {faltaComentario
              ? <ErroDoCampo id="erro-comentario-da-solucao" texto={M.comentario} />
              : <p className="ajuda" id="ajuda-comentario-da-solucao">{contadorDeCaracteres(usados, L.comentarioMaximo)}</p>}
          </div>
          <div className="flex flex-wrap gap-3 pilha-estreita">
            <Botao tipo="primario" type="submit" carregando={pendente}>{pendente ? 'Enviando...' : 'Enviar'}</Botao>
            <Botao tipo="secundario" onClick={() => setContinua(false)}>Voltar</Botao>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3 pilha-estreita">
          <Botao tipo="primario" icone="circle-check" carregando={pendente} onClick={() => { if (!pendente) enviar(true, null); }}>Sim, resolveu</Botao>
          <Botao tipo="secundario" icone="thumbs-down" onClick={() => setContinua(true)}>Não, continua</Botao>
        </div>
      )}
    </div>
  );
}

/** RF-O21: "Não preciso mais de ajuda" abre o diálogo; o motivo é do servidor. */
export function CancelarIncidente({ tarefaId, versao, numero }: { tarefaId: number; versao: number; numero: string }) {
  const router = useRouter();
  const faixa = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [usados, setUsados] = useState(0);
  const [estado, despachar, pendente] = useActionState(async (anterior: unknown, fd: FormData) => {
    const r = await cancelarMeuIncidenteDoPortal(anterior, fd);
    if (r.ok) setAberto(false);
    if (r.ok || r.codigo === 'conflito_de_versao') router.refresh();
    return r;
  }, null);

  useEffect(() => {
    if (estado && !estado.ok) faixa.current?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    fd.set('tarefaId', String(tarefaId));
    fd.set('versao', String(versao));
    startTransition(() => despachar(fd));
  }

  const erro = estado && !estado.ok ? (estado.codigo === 'conflito_de_versao' ? M.versao : (estado.campos?.observacao ?? estado.mensagem)) : null;
  return (
    <>
      <Botao tipo="secundario" onClick={() => setAberto(true)}>Não preciso mais de ajuda</Botao>
      <Dialogo aberto={aberto} titulo={`Cancelar o ${numero}?`} aoFechar={() => setAberto(false)} folha bloqueado={pendente}>
        <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar} aria-label={`Cancelar o ${numero}`}>
          {erro ? <div ref={faixa} tabIndex={-1}><Faixa tom="critico">{erro}</Faixa></div> : null}
          <p className="t-corpo-m">A equipe para de atender e o registro fica como cancelado.</p>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="motivo-do-cancelamento">Quer contar o motivo? (opcional)</label>
            <textarea
              id="motivo-do-cancelamento"
              name="observacao"
              className="controle"
              rows={3}
              maxLength={L.motivoMaximo}
              aria-describedby="ajuda-motivo-do-cancelamento"
              onInput={(e) => setUsados([...e.currentTarget.value].length)}
            />
            <p className="ajuda" id="ajuda-motivo-do-cancelamento">{contadorDeCaracteres(usados, L.motivoMaximo)}</p>
          </div>
          <div className="botoes">
            <Botao tipo="secundario" autoFocus onClick={() => setAberto(false)} desabilitado={pendente}>Voltar</Botao>
            <Botao tipo="critico" type="submit" carregando={pendente}>{pendente ? 'Cancelando...' : 'Cancelar registro'}</Botao>
          </div>
        </form>
      </Dialogo>
    </>
  );
}
