'use client';
/**
 * TELA-003 (spec 0018, RF-E04; quadros 33:496, 33:522, 33:560 e 33:588).
 * Um campo e um botão; depois do envio, sempre o estado "link enviado", com
 * qualquer e-mail de formato válido (a ação responde igual, exista ou não a
 * conta: RN-509, CTRL-026). O foco vai para o título da confirmação.
 * Com o link inválido, a faixa fica ligada ao campo E-mail por
 * `aria-describedby` (revisão da spec 0018, achado 9): a região viva que já
 * está na página ao carregar não é anunciada, e o foco vai direto ao campo.
 */
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { recuperarAcesso } from '@/app/_acoes/autenticacao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { CabecalhoDeAcesso, ErroDeCampo } from './comum';

export function FormularioRecuperar({ entrarHref, linkInvalido }: { entrarHref: string; linkInvalido: boolean }) {
  const [estado, despachar, pendente] = useActionState(recuperarAcesso, null);
  const [email, setEmail] = useState('');
  const [avisoFechado, setAvisoFechado] = useState(false);
  const tituloRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLInputElement>(null);
  const enviado = estado?.ok === true;
  const erro = estado && !estado.ok ? (estado.campos?.email ?? estado.mensagem) : null;

  useEffect(() => {
    if (!estado) return;
    if (estado.ok) tituloRef.current?.querySelector('h1')?.focus();
    else campoRef.current?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    setEmail(String(fd.get('email') ?? '').trim());
    startTransition(() => despachar(fd));
  }

  if (enviado) {
    return (
      <>
        <div ref={tituloRef}>
          <CabecalhoDeAcesso titulo="Confira o seu e-mail">
            {`Se ${email} estiver cadastrado, o link para criar uma nova senha chega em alguns minutos.`}
          </CabecalhoDeAcesso>
        </div>
        {avisoFechado ? null : (
          <Faixa
            tom="informacao"
            acao={<button type="button" className="botao-icone" onClick={() => setAvisoFechado(true)}><Icone nome="x" /><span className="visualmente-oculto">Fechar o aviso</span></button>}
          >
            Não chegou? Confira a caixa de spam ou peça um novo link daqui a 2 minutos.
          </Faixa>
        )}
        <BotaoLink tipo="secundario" largo href={entrarHref}>Voltar para o login</BotaoLink>
      </>
    );
  }

  return (
    <>
      <CabecalhoDeAcesso titulo="Recuperar acesso">Informe o seu e-mail. Se ele estiver cadastrado, enviaremos um link para criar uma nova senha.</CabecalhoDeAcesso>
      {linkInvalido ? <Faixa tom="alerta" id="aviso-link">O link para criar a senha não vale mais. Peça um novo abaixo.</Faixa> : null}
      <form className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Recuperar acesso">
        <div className="campo">
          <label className="campo-rotulo" htmlFor="email">E-mail</label>
          <input
            ref={campoRef}
            id="email"
            name="email"
            type="email"
            className="controle"
            autoComplete="username"
            inputMode="email"
            maxLength={254}
            required
            autoFocus
            aria-invalid={erro ? true : undefined}
            aria-describedby={[erro ? 'erro-email' : null, linkInvalido ? 'aviso-link' : null].filter(Boolean).join(' ') || undefined}
          />
          {erro ? <ErroDeCampo id="erro-email" texto={erro} /> : null}
        </div>
        <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Enviando' : 'Enviar link'}</Botao>
      </form>
      <Link className="link-acesso" href={entrarHref}>Voltar para o login</Link>
    </>
  );
}
