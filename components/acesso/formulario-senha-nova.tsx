'use client';
/**
 * Formulário de senha nova da TELA-004 (redefinir pelo link, quadros 33:625
 * e 33:702) e da TELA-008 (primeiro acesso, quadros 73:10480 e 73:10585).
 * Spec 0018, RF-E05. A regra aparece antes de digitar; os erros vêm da ação
 * por campo (`senha`, `confirmacao`) e ficam no campo, ligados por
 * `aria-describedby`. Os campos de senha não guardam o valor depois do erro.
 */
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { redefinirSenha, trocarSenhaNoPrimeiroAcesso } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { ErroDeCampo } from './comum';

const ACOES = { redefinir: redefinirSenha, primeiro_acesso: trocarSenhaNoPrimeiroAcesso } as const;
const REGRA = 'Mínimo de 12 caracteres. Uma frase fácil de lembrar é uma boa senha.';

export function FormularioSenhaNova({ motivo, voltar, botao }: { motivo: keyof typeof ACOES; voltar: string | null; botao: string }) {
  const [estado, despachar, pendente] = useActionState(ACOES[motivo], null);
  const formRef = useRef<HTMLFormElement>(null);
  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};
  // Erro sem campo (o Auth recusou, a conclusão falhou): fica embaixo da senha.
  const erroSenha = campos.senha ?? (estado && !estado.ok && !campos.confirmacao ? estado.mensagem : undefined);
  const erroConfirmacao = campos.confirmacao;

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
    <form ref={formRef} className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Nova senha">
      {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
      <div className="campo">
        <label className="campo-rotulo" htmlFor="senha">Nova senha</label>
        <input
          id="senha"
          name="senha"
          type="password"
          className="controle"
          autoComplete="new-password"
          maxLength={72}
          required
          autoFocus
          aria-invalid={erroSenha ? true : undefined}
          aria-describedby={erroSenha ? 'erro-senha' : 'regra-senha'} // scan-secrets:allow (ids de elemento, não credencial)
        />
        {erroSenha ? <ErroDeCampo id="erro-senha" texto={erroSenha} /> : <p className="ajuda" id="regra-senha">{REGRA}</p>}
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="confirmacao">Repetir a nova senha</label>
        <input
          id="confirmacao"
          name="confirmacao"
          type="password"
          className="controle"
          autoComplete="new-password"
          maxLength={72}
          required
          aria-invalid={erroConfirmacao ? true : undefined}
          aria-describedby={erroConfirmacao ? 'erro-confirmacao' : undefined}
        />
        {erroConfirmacao ? <ErroDeCampo id="erro-confirmacao" texto={erroConfirmacao} /> : null}
      </div>
      <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Salvando' : botao}</Botao>
    </form>
  );
}
