'use client';
/** TELA-042: comentário e os dois botões; depois de decidir, o estado final (RF-RA12, RA13). */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { MAXIMO_DO_MOTIVO, MINIMO_DO_MOTIVO, semRepeticao, textoQueFalta, useDecisao, type Decisao } from './decisao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { rota } from '@/lib/rotas';

export function Decidir({ numero, solicitante, exigeJustificativa }: { numero: string; solicitante: string | null; exigeJustificativa: boolean }) {
  const [comentario, setComentario] = useState('');
  const [erroDoCampo, setErroDoCampo] = useState<string | null>(null);
  const [falha, setFalha] = useState<{ mensagem: string; indisponivel: boolean } | null>(null);
  const [feita, setFeita] = useState<Decisao | null>(null);
  const final = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const { pendente, decidir } = useDecisao();

  useEffect(() => { if (feita || falha?.indisponivel) final.current?.focus(); }, [feita, falha]);

  function enviar(decisao: Decisao) {
    if (pendente) return;
    const texto = comentario.trim();
    const falta = decisao === 'rejeitada' && [...texto].length < MINIMO_DO_MOTIVO ? textoQueFalta(solicitante)
      : exigeJustificativa && texto === '' ? 'Esta aprovação pede uma justificativa.' : null;
    setErroDoCampo(falta);
    setFalha(null);
    if (falta) return void campo.current?.focus();
    decidir(numero, decisao, texto, (r) => {
      if (r.ok) setFeita(decisao);
      else setFalha(r);
    });
  }

  const voltar = <p><Link className="link-texto" href={rota('aprovacoes')}>Ver minhas aprovações</Link></p>;
  if (feita) {
    return (
      <div ref={final} tabIndex={-1} className="flex flex-col gap-3">
        <Faixa tom="sucesso">{`Decisão: ${feita === 'aprovada' ? 'Aprovada' : 'Rejeitada'} por você agora.`}</Faixa>
        {voltar}
      </div>
    );
  }
  if (falha?.indisponivel) {
    return (
      <div ref={final} tabIndex={-1} className="flex flex-col gap-3">
        <Faixa tom="alerta">{falha.mensagem}</Faixa>
        {voltar}
      </div>
    );
  }
  return (
    <div className="cartao cartao-p flex flex-col gap-3">
      {falha ? <Faixa tom="critico">{falha.mensagem}</Faixa> : null}
      <div className="campo">
        <label className="campo-rotulo" htmlFor="comentario">{exigeJustificativa ? 'Comentário' : 'Comentário (obrigatório para rejeitar)'}</label>
        <textarea
          ref={campo} id="comentario" className="controle" rows={4} maxLength={MAXIMO_DO_MOTIVO} value={comentario}
          onChange={(e) => setComentario(e.currentTarget.value)}
          aria-invalid={erroDoCampo ? true : undefined} aria-describedby={erroDoCampo ? 'erro-comentario' : undefined}
        />
        {erroDoCampo ? <p className="erro-campo" id="erro-comentario" role="alert"><Icone nome="circle-alert" tamanho={16} />{erroDoCampo}</p> : null}
      </div>
      <div className="flex flex-wrap gap-3" onKeyDown={semRepeticao}>
        <Botao tipo="primario" carregando={pendente} onClick={() => enviar('aprovada')}>Aprovar</Botao>
        <Botao tipo="secundario" desabilitado={pendente} onClick={() => enviar('rejeitada')}>Rejeitar</Botao>
      </div>
    </div>
  );
}
