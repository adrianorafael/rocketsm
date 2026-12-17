'use client';
/**
 * Formulário da TELA-002 (spec 0018, RF-E03; quadros 33:362 e 33:431):
 * campo único de 6 dígitos, com teclado numérico no celular e o
 * preenchimento do código pelo sistema. O erro fica no próprio campo,
 * ligado por `aria-describedby`, e o foco volta para ele (apagado).
 */
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { verificarSegundoFator } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { ErroDeCampo } from './comum';

export function FormularioSegundoFator({ voltar, reconfirmar = false }: { voltar: string | null; reconfirmar?: boolean }) {
  const [estado, despachar, pendente] = useActionState(verificarSegundoFator, null);
  const codigoRef = useRef<HTMLInputElement>(null);
  const erro = estado && !estado.ok ? (estado.campos?.codigo ?? estado.mensagem) : null;

  useEffect(() => {
    if (!estado || estado.ok || !codigoRef.current) return;
    codigoRef.current.value = '';
    codigoRef.current.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  }

  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Confirmar o código">
      {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
      {reconfirmar ? <input type="hidden" name="reconfirmar" value="1" /> : null}
      <div className="campo">
        <label className="campo-rotulo" htmlFor="codigo">Código de verificação</label>
        <input
          ref={codigoRef}
          id="codigo"
          name="codigo"
          className="controle"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          required
          autoFocus
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? 'erro-codigo' : undefined}
        />
        {erro ? <ErroDeCampo id="erro-codigo" texto={erro} /> : null}
      </div>
      <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Confirmando' : 'Confirmar'}</Botao>
    </form>
  );
}
