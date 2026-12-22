'use client';
/**
 * Peças da decisão (spec 0028): a chamada da ação e o diálogo de rejeição, de
 * justificativa ou de confirmação (RF-RA06, RA07 e RA10). Nenhuma tecla presa
 * decide: os botões ignoram `keydown` repetido.
 */
import { useEffect, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';
import { decidirPeloNumero } from '@/app/_acoes/catalogo';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Icone } from '@/components/ui/icone';
import { consequenciaDaRejeicao } from '@/lib/dominio/aprovacoes/central';

export const MINIMO_DO_MOTIVO = 10;
export const MAXIMO_DO_MOTIVO = 2000;
const FALHA = 'Não foi possível gravar a decisão agora. Nada foi alterado. Tente de novo.';

export type Decisao = 'aprovada' | 'rejeitada';
export type ResultadoDaDecisao = { ok: true } | { ok: false; indisponivel: boolean; mensagem: string };

/** Impede que a tecla presa num botão repita a decisão. */
export function semRepeticao(e: KeyboardEvent<HTMLElement>): void {
  if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
}

export function textoQueFalta(solicitante: string | null): string {
  return `Para rejeitar, escreva o motivo com pelo menos ${MINIMO_DO_MOTIVO} caracteres. ${solicitante ?? 'Quem pediu'} vai ler este comentário.`;
}

export function useDecisao() {
  const [pendente, iniciar] = useTransition();
  function decidir(numero: string, decisao: Decisao, comentario: string, depois: (r: ResultadoDaDecisao) => void) {
    if (pendente) return;
    const fd = new FormData();
    fd.set('numero', numero);
    fd.set('decisao', decisao);
    fd.set('comentario', comentario);
    iniciar(async () => {
      try {
        const r = await decidirPeloNumero(null, fd);
        if (r.ok) depois({ ok: true });
        else depois({ ok: false, indisponivel: r.codigo === 'nao_encontrado', mensagem: r.codigo === 'falha_de_dependencia' ? FALHA : r.mensagem });
      } catch {
        depois({ ok: false, indisponivel: false, mensagem: FALHA });
      }
    });
  }
  return { pendente, decidir };
}

export type ModoDoDialogo = 'rejeitar' | 'justificar' | 'confirmar';

export function DialogoDeDecisao({ modo, numero, registro, tipo, solicitante, exigeJustificativa, pendente, aoFechar, aoConfirmar }: {
  modo: ModoDoDialogo | null; numero: string; registro: string; tipo: string; solicitante: string | null;
  exigeJustificativa: boolean; pendente: boolean; aoFechar: () => void; aoConfirmar: (decisao: Decisao, comentario: string) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const rejeitando = modo === 'rejeitar';
  const comTexto = rejeitando || modo === 'justificar' || exigeJustificativa;
  // RF-RA06: o botão padrão é "Voltar". O `autoFocus` não serve: o React foca
  // antes do `showModal()`, que depois põe o foco no primeiro elemento.
  useEffect(() => { if (modo !== null) document.getElementById(`voltar-${numero}`)?.focus(); }, [modo, numero]);
  const titulo = rejeitando ? `Rejeitar ${numero}?` : modo === 'justificar' ? `Aprovar ${numero} com justificativa` : `Aprovar ${numero}?`;

  function fechar() {
    setErro(null);
    aoFechar();
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const texto = String(new FormData(e.currentTarget).get('comentario') ?? '').trim();
    if (rejeitando && [...texto].length < MINIMO_DO_MOTIVO) return setErro(textoQueFalta(solicitante));
    if (!rejeitando && exigeJustificativa && texto === '') return setErro('Esta aprovação pede uma justificativa.');
    setErro(null);
    aoConfirmar(rejeitando ? 'rejeitada' : 'aprovada', texto);
  }

  return (
    <Dialogo aberto={modo !== null} titulo={titulo} aoFechar={fechar} folha bloqueado={pendente}>
      {modo === null ? null : (
        <form className="flex flex-col gap-4" noValidate onSubmit={enviar} aria-label={titulo}>
          <p className="t-corpo-m">{rejeitando ? consequenciaDaRejeicao(registro, tipo) : `Você vai aprovar o ${registro}.`}</p>
          {comTexto ? (
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`motivo-${numero}`}>{rejeitando ? 'Motivo' : 'Justificativa'}</label>
              <textarea
                id={`motivo-${numero}`} name="comentario" className="controle" rows={4} maxLength={MAXIMO_DO_MOTIVO}
                aria-invalid={erro ? true : undefined} aria-describedby={erro ? `erro-motivo-${numero}` : undefined}
              />
              {erro ? <p className="erro-campo" id={`erro-motivo-${numero}`} role="alert"><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
            </div>
          ) : null}
          <div className="botoes">
            <Botao tipo="secundario" id={`voltar-${numero}`} onClick={fechar} desabilitado={pendente}>Voltar</Botao>
            <Botao tipo={rejeitando ? 'critico' : 'primario'} type="submit" carregando={pendente}>{rejeitando ? 'Rejeitar' : 'Aprovar'}</Botao>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
