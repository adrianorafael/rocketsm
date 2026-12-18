'use client';
/**
 * Reconfirmação do código dentro da tela (spec 0021, RF-D22): quando a ação
 * responde `reautenticacao_exigida`, abre o diálogo "Confirme que é você";
 * no acerto, reenvia o pedido uma vez, montado do estado ATUAL do formulário
 * (nunca de um FormData congelado). Se o reenvio pede o código de novo, o
 * diálogo mostra "Não foi possível confirmar agora. Entre de novo para
 * continuar." e não reabre sozinho; `fator_nao_estabelecido` fecha o diálogo
 * e devolve a mensagem à tela. A volta de reserva é a TELA-002 com
 * `reconfirmar=1` (RF-D21).
 *
 * As ações são Server Actions chamadas direto (a conferência de Origin do
 * Next continua); nenhum valor de módulo com Zod é importado aqui.
 */
import { startTransition, useCallback, useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from 'react';
import { reconfirmarSegundoFator } from '@/app/_acoes/autenticacao';
import { comParametro, comVoltar, rota } from '@/lib/rotas';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';
import { Dialogo } from './dialogo';

export const NAO_FOI_POSSIVEL_CONFIRMAR = 'Não foi possível confirmar agora. Entre de novo para continuar.';

type Acao<T> = (anterior: unknown, formulario: FormData) => Promise<EstadoDaAcaoDeRegistro<T>>;

/**
 * Executa uma Server Action com o diálogo de reconfirmação.
 *
 * @param acao - A Server Action (assinatura de `useActionState`).
 * @param aoTerminar - Recebe o estado final (sucesso ou recusa que não é a do código).
 * @param volta - A tela atual, para o link de reserva.
 * @param pedeCodigo - Diz se uma resposta `ok` é parcial e ainda pede o código.
 * @param aoDesistir - Chamado quando a pessoa fecha o diálogo sem confirmar (desfaz confirmações já dadas).
 */
export function useAcaoReautenticada<T>(
  acao: Acao<T>, aoTerminar: (estado: EstadoDaAcaoDeRegistro<T>) => void, volta: string,
  pedeCodigo?: (valor: T) => boolean,
  aoDesistir?: () => void,
) {
  const [pendente, iniciar] = useTransition();
  const [aberto, setAberto] = useState(false);
  const [erroFinal, setErroFinal] = useState<string | null>(null);
  const montar = useRef<(() => FormData) | null>(null);
  const terminar = useRef(aoTerminar);
  const parcial = useRef(pedeCodigo);
  const desistir = useRef(aoDesistir);
  useEffect(() => { terminar.current = aoTerminar; parcial.current = pedeCodigo; desistir.current = aoDesistir; });

  const tratar = useCallback((e: EstadoDaAcaoDeRegistro<T>, reenvio: boolean) => {
    // Resposta parcial (a ficha gravou uma parte e a seguinte pediu o código):
    // o formulário adota o que gravou antes, e o reenvio sai do estado novo.
    if (e.ok && parcial.current?.(e.valor)) {
      terminar.current(e);
      if (reenvio) { setErroFinal(NAO_FOI_POSSIVEL_CONFIRMAR); return; }
      setErroFinal(null);
      setAberto(true);
      return;
    }
    if (!e.ok && e.reautenticacao === 'codigo') {
      if (reenvio) { setErroFinal(NAO_FOI_POSSIVEL_CONFIRMAR); return; }
      setErroFinal(null);
      setAberto(true);
      return;
    }
    setAberto(false);
    terminar.current(e);
  }, []);

  const executar = useCallback((m: () => FormData) => {
    montar.current = m;
    iniciar(async () => tratar(await acao(null, m()), false));
  }, [acao, tratar]);

  const reenviar = useCallback(() => {
    const m = montar.current;
    if (!m) return;
    iniciar(async () => tratar(await acao(null, m()), true));
  }, [acao, tratar]);

  const dialogo = (
    <DialogoDeReconfirmacao
      aberto={aberto} ocupado={pendente} erroFinal={erroFinal} volta={volta}
      aoFechar={() => { setAberto(false); setErroFinal(null); desistir.current?.(); }} aoConfirmar={reenviar}
    />
  );
  return { executar, pendente, dialogo };
}

export function DialogoDeReconfirmacao({ aberto, ocupado, erroFinal, volta, aoFechar, aoConfirmar }: {
  aberto: boolean; ocupado: boolean; erroFinal: string | null; volta: string; aoFechar: () => void; aoConfirmar: () => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const reserva = comParametro(comVoltar(rota('confirmar-segundo-fator'), volta), 'reconfirmar', '1');

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando || ocupado) return;
    const fd = new FormData(e.currentTarget);
    setEnviando(true);
    startTransition(async () => {
      const r = await reconfirmarSegundoFator(null, fd);
      setEnviando(false);
      if (r.ok) { setErro(null); aoConfirmar(); return; }
      setErro(r.campos?.codigo ?? r.mensagem);
      if (campo.current) { campo.current.value = ''; campo.current.focus(); }
    });
  }

  let corpo: ReactNode;
  if (erroFinal) {
    corpo = (
      <>
        <p className="erro-campo" role="alert"><Icone nome="circle-alert" tamanho={16} />{erroFinal}</p>
        <div className="botoes"><Botao onClick={aoFechar}>Voltar</Botao></div>
      </>
    );
  } else {
    corpo = (
      <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
        <p className="t-corpo-m">Digite o código de 6 dígitos que aparece agora no seu aplicativo autenticador.</p>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="codigo-reconfirmacao">Código de verificação</label>
          <input
            ref={campo} id="codigo-reconfirmacao" name="codigo" className="controle" inputMode="numeric" autoComplete="one-time-code"
            maxLength={6} required autoFocus aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'erro-codigo-reconfirmacao' : undefined}
          />
          {erro ? <p className="erro-campo" id="erro-codigo-reconfirmacao"><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
        </div>
        <a className="link-acesso" href={reserva}>Confirmar em outra tela</a>
        <div className="botoes">
          <Botao onClick={aoFechar}>Voltar</Botao>
          <Botao tipo="primario" type="submit" carregando={enviando || ocupado} desabilitado={enviando || ocupado}>Confirmar</Botao>
        </div>
      </form>
    );
  }
  return <Dialogo aberto={aberto} titulo="Confirme que é você" aoFechar={aoFechar}>{corpo}</Dialogo>;
}
