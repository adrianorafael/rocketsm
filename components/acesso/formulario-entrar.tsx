'use client';
/**
 * Formulário da TELA-001 (spec 0018, RF-E02; quadros 33:120 e 33:274).
 * Chama a ação `entrar` (spec 0003); o erro é uma faixa única acima do
 * formulário, anunciada como alerta, que não diz qual campo está errado
 * (CTRL-026). O e-mail fica; a senha é apagada e o placeholder pede para
 * digitá-la de novo, como o quadro.
 *
 * `onSubmit` com `startTransition`, e não `<form action>`: o React 19 limpa o
 * formulário depois de uma ação de formulário, e o e-mail sumiria.
 */
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { entrar } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';

export function FormularioEntrar({ voltar, recuperarHref, reconfirmar = false }: { voltar: string | null; recuperarHref: string; reconfirmar?: boolean }) {
  const [estado, despachar, pendente] = useActionState(entrar, null);
  const [fechadaPara, setFechadaPara] = useState<unknown>(null);
  const faixaRef = useRef<HTMLDivElement>(null);
  const senhaRef = useRef<HTMLInputElement>(null);
  const erro = estado && !estado.ok ? estado.mensagem : null;

  useEffect(() => {
    if (!estado || estado.ok) return;
    if (senhaRef.current) senhaRef.current.value = '';
    faixaRef.current?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  }

  function fecharFaixa() {
    setFechadaPara(estado);
    senhaRef.current?.focus();
  }

  return (
    <>
      {erro && fechadaPara !== estado ? (
        <div ref={faixaRef} tabIndex={-1}>
          <Faixa
            tom="critico"
            acao={<button type="button" className="botao-icone" onClick={fecharFaixa}><Icone nome="x" /><span className="visualmente-oculto">Fechar o aviso</span></button>}
          >
            {erro}
          </Faixa>
        </div>
      ) : null}
      <form className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Entrar">
        {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
        {reconfirmar ? <input type="hidden" name="reconfirmar" value="1" /> : null}
        <div className="campo">
          <label className="campo-rotulo" htmlFor="email">E-mail</label>
          <input id="email" name="email" type="email" className="controle" autoComplete="username" inputMode="email" maxLength={254} required autoFocus />
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="senha">Senha</label>
          <input
            ref={senhaRef}
            id="senha"
            name="senha"
            type="password"
            className="controle"
            autoComplete="current-password"
            maxLength={256}
            required
            placeholder={erro ? 'Digite a senha de novo' : 'Digite a sua senha'}
          />
        </div>
        <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Entrando' : 'Entrar'}</Botao>
      </form>
      <Link className="link-acesso" href={recuperarHref}>Esqueci minha senha</Link>
    </>
  );
}
