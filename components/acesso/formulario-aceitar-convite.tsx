'use client';
/**
 * Formulário da TELA-005 (aceitar convite, quadro 33:788) e da TELA-006
 * (primeiro administrador, quadros 33:949 e 33:1000). Spec 0019, RF-G04 a RF-G07.
 *
 * O link da política abre em outra aba, para não perder o que foi digitado.
 * O e-mail vem do convite e aparece desabilitado, fora do envio (o servidor
 * não lê e-mail do formulário), com o estado desabilitado do `CampoTexto`
 * (`.controle:disabled` em app/globals.css, quadros 33:827 e 33:1000;
 * reconferência da 0019, PEND-227). A caixa da política é obrigatória e o
 * servidor confere (`politica=sim`); a do segundo fator só existe na
 * TELA-006, marcada, e leva ao cadastro do aplicativo autenticador depois
 * da senha. Erros por campo, como no formulário de senha nova; os campos de
 * senha não guardam o valor depois do erro.
 */
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { aceitarConvite } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { ErroDeCampo } from './comum';

const REGRA = 'Mínimo de 12 caracteres.';

export function FormularioAceitarConvite({ email, primeiroAdministrador, voltar, politica }: { email: string; primeiroAdministrador: boolean; voltar: string | null; politica: string }) {
  const [estado, despachar, pendente] = useActionState(aceitarConvite, null);
  const [avisoFechado, setAvisoFechado] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};
  const erroSenha = campos.senha ?? (estado && !estado.ok && !campos.confirmacao && !campos.politica ? estado.mensagem : undefined);
  const erroConfirmacao = campos.confirmacao;
  const erroPolitica = campos.politica;

  useEffect(() => {
    if (!estado || estado.ok || !formRef.current) return;
    for (const campo of formRef.current.querySelectorAll<HTMLInputElement>('input[type="password"]')) campo.value = '';
    formRef.current.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  }

  return (
    <form ref={formRef} className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Criar a senha">
      {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
      <div className="campo">
        <label className="campo-rotulo" htmlFor="email">E-mail</label>
        <input id="email" type="email" className="controle" value={email} disabled readOnly aria-describedby="ajuda-email" />
        <p className="ajuda" id="ajuda-email">
          {primeiroAdministrador ? 'O e-mail foi definido na instalação.' : 'O e-mail vem do convite e não pode ser trocado aqui.'}
        </p>
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="senha">Senha</label>
        <input
          id="senha"
          name="senha"
          type="password"
          className="controle"
          autoComplete="new-password"
          placeholder="Crie uma senha" // scan-secrets:allow (texto de placeholder)
          required
          autoFocus
          aria-invalid={erroSenha ? true : undefined}
          aria-describedby={erroSenha ? 'erro-senha regra-senha' : 'regra-senha'} // scan-secrets:allow (ids de elemento, não credencial)
        />
        {erroSenha ? <ErroDeCampo id="erro-senha" texto={erroSenha} /> : null}
        <p className="ajuda" id="regra-senha">{REGRA}</p>
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="confirmacao">Repetir a senha</label>
        <input
          id="confirmacao"
          name="confirmacao"
          type="password"
          className="controle"
          autoComplete="new-password"
          placeholder="Digite a senha de novo" // scan-secrets:allow (texto de placeholder)
          required
          aria-invalid={erroConfirmacao ? true : undefined}
          aria-describedby={erroConfirmacao ? 'erro-confirmacao' : undefined}
        />
        {erroConfirmacao ? <ErroDeCampo id="erro-confirmacao" texto={erroConfirmacao} /> : null}
      </div>
      {primeiroAdministrador && !avisoFechado ? (
        <Faixa
          tom="alerta"
          acao={<button type="button" className="botao-icone" onClick={() => setAvisoFechado(true)}><Icone nome="x" /><span className="visualmente-oculto">Fechar o aviso</span></button>}
        >
          Recomendado: ative a verificação em duas etapas. A conta de administrador controla toda a instalação.
        </Faixa>
      ) : null}
      <div className="campo">
        <label className="opcao">
          <input
            type="checkbox"
            name="politica"
            value="sim"
            required
            aria-invalid={erroPolitica ? true : undefined}
            aria-describedby={erroPolitica ? 'erro-politica' : undefined}
          />
          Li e aceito a política de privacidade
        </label>
        {erroPolitica ? <ErroDeCampo id="erro-politica" texto={erroPolitica} /> : null}
        {/* Fora do rótulo: dentro dele, o link teria menos de 44 px e marcaria a caixa ao ser tocado. */}
        <Link className="link-acesso" href={politica} target="_blank" rel="noopener">Ler a política de privacidade</Link>
      </div>
      {primeiroAdministrador ? (
        <label className="opcao">
          <input type="checkbox" name="segundoFator" value="sim" defaultChecked />
          Ativar a verificação em duas etapas agora
        </label>
      ) : null}
      <Botao tipo="primario" type="submit" largo carregando={pendente}>
        {pendente ? 'Salvando' : primeiroAdministrador ? 'Criar senha e continuar' : 'Criar senha e entrar'}
      </Botao>
    </form>
  );
}
