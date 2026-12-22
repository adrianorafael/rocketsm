'use client';
/**
 * Editor de nota da TELA-106 (spec 0023, RF-Q20): abre em "Nota privada";
 * as abas "Nota privada" e "Resposta ao solicitante" trocam fundo, borda
 * (tracejada na privada), ícone, o aviso de quem vai ler e o texto do
 * botão. A escolha nunca muda sozinha (só a resposta parcial da espera a
 * troca, para entregar a pergunta, divergência 11). O rascunho de cada
 * destino fica no provedor da página (divergência 8). `Ctrl` + `Enter`
 * envia. Em incidente encerrado, a resposta fica desabilitada com o motivo.
 * Erro ao salvar mantém o texto.
 */
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';
import { notaNoConsole } from '@/app/_acoes/atendimento';
import { avisoDoDestino, respostaDisponivel, textoDoBotao, type DestinoDaNota } from '@/lib/dominio/atendimento/editor';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { useContextoDoEditor } from './contexto-do-editor';

export function EditorDeNota({ solicitante, emCopia, somentePrivada = false }: {
  solicitante: string | null; emCopia: number;
  /** Registro sem solicitante a responder (o problema, spec 0027). */
  somentePrivada?: boolean;
}) {
  const { dados, destino, escolherDestino, rascunhos, escrever, avisar } = useContextoDoEditor();
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const id = useId();
  const resposta = respostaDisponivel(dados.terminal);

  function enviar() {
    if (pendente) return;
    const corpo = rascunhos[destino];
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('corpo', corpo);
    fd.set('privada', destino === 'privada' ? 'true' : 'false');
    iniciar(async () => {
      const r = await notaNoConsole(null, fd);
      if (!r.ok) {
        setErro(r.campos?.corpo ?? r.mensagem);
        return;
      }
      setErro(null);
      escrever(destino, '');
      avisar({ tom: 'sucesso', texto: r.mensagem });
      router.refresh();
    });
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    enviar();
  }

  function aoTeclar(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      enviar();
    }
  }

  const abas: { d: DestinoDaNota; rotulo: string; icone: 'lock' | 'send'; desabilitada: boolean }[] = [
    { d: 'privada', rotulo: 'Nota privada', icone: 'lock', desabilitada: false },
    { d: 'publica', rotulo: 'Resposta ao solicitante', icone: 'send', desabilitada: !resposta },
  ];

  return (
    <form className={`atd-editor atd-editor--${destino}`} onSubmit={aoEnviar} aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`} className="visualmente-oculto">Escrever no registro</h2>
      <div role="tablist" aria-label="Destino da nota">
        {abas.filter((a) => !somentePrivada || a.d === 'privada').map((a) => (
          <button
            key={a.d} type="button" role="tab" id={`${id}-aba-${a.d}`} aria-selected={destino === a.d} aria-controls={`${id}-painel`}
            aria-disabled={a.desabilitada || undefined} aria-describedby={a.desabilitada ? `${id}-motivo` : undefined}
            onClick={() => { if (!a.desabilitada) escolherDestino(a.d); }}
          >
            <Icone nome={a.icone} tamanho={16} />
            {a.rotulo}
          </button>
        ))}
      </div>
      {!resposta && !somentePrivada ? <p id={`${id}-motivo`} className="ajuda">{dados.termo === 'item' ? A.respostaEmItemEncerrado : A.respostaEmEncerrado}</p> : null}
      <div role="tabpanel" id={`${id}-painel`} aria-labelledby={`${id}-aba-${destino}`} className="flex flex-col gap-3">
        <p className="t-rotulo-p flex items-center gap-2">
          <Icone nome={destino === 'privada' ? 'lock' : 'users'} tamanho={16} />
          {avisoDoDestino(destino)}
        </p>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-corpo`}>{destino === 'privada' ? 'Texto da nota privada' : 'Texto da resposta'}</label>
          <textarea
            id={`${id}-corpo`} className="controle" value={rascunhos[destino]} onChange={(e) => escrever(destino, e.target.value)} onKeyDown={aoTeclar}
            aria-invalid={erro ? true : undefined} aria-describedby={`${id}-dica${erro ? ` ${id}-erro` : ''}`}
          />
          <p className="ajuda" id={`${id}-dica`}>Ctrl + Enter envia.</p>
        </div>
        {erro ? <div id={`${id}-erro`}><Faixa tom="critico" viva={false}>{erro}</Faixa></div> : null}
        <div>
          <Botao type="submit" tipo="primario" icone={destino === 'privada' ? 'lock' : 'send'} carregando={pendente}>
            {textoDoBotao(destino, solicitante, emCopia)}
          </Botao>
        </div>
      </div>
    </form>
  );
}
