'use client';
/**
 * Nome de exibição e telefone (spec 0030, RF-CP05, RF-CP06 e RF-CP08). O
 * envio é pelo `onSubmit` (com `<form action>` o React limparia o que a pessoa
 * digitou quando o servidor recusa); "Descartar" volta aos valores carregados.
 */
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { salvarPerfil } from '@/app/_acoes/conta';
import { MensagemDaAcao } from '@/components/administracao/mensagem-da-acao';
import { Botao } from '@/components/ui/botao';
import { rota } from '@/lib/rotas';

export function FormularioDoPerfil({ nomeExibicao, telefone }: { nomeExibicao: string; telefone: string }) {
  const [estado, enviar, pendente] = useActionState(salvarPerfil, null);
  const formulario = useRef<HTMLFormElement>(null);
  const erros = estado && !estado.ok ? estado.campos ?? {} : {};
  useEffect(() => {
    if (!estado || estado.ok) return;
    const campo = Object.keys(estado.campos ?? {})[0];
    if (campo) formulario.current?.querySelector<HTMLElement>(`[name="${campo}"]`)?.focus();
  }, [estado]);
  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendente) return;
    const dados = new FormData(e.currentTarget);
    startTransition(() => enviar(dados));
  };
  return (
    <form ref={formulario} onSubmit={aoEnviar} noValidate aria-label="Dados que você altera">
      <MensagemDaAcao mensagem={estado ? { tom: estado.ok ? 'sucesso' : 'critico', texto: estado.mensagem } : null} volta={rota('perfil')} />
      <div className="campo">
        <label className="campo-rotulo" htmlFor="nome-exibicao">Nome de exibição</label>
        <input id="nome-exibicao" name="nome_exibicao" className="controle" defaultValue={nomeExibicao} autoComplete="nickname"
          aria-invalid={erros.nome_exibicao ? true : undefined} aria-describedby={erros.nome_exibicao ? 'erro-nome-exibicao' : 'ajuda-nome-exibicao'} />
        {erros.nome_exibicao
          ? <p className="erro-campo" id="erro-nome-exibicao">{erros.nome_exibicao}</p>
          : <p className="ajuda" id="ajuda-nome-exibicao">Aparece no lugar do seu nome. Deixe vazio para usar o nome do cadastro.</p>}
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="telefone">Telefone</label>
        <input id="telefone" name="telefone" type="tel" className="controle" defaultValue={telefone} autoComplete="tel"
          aria-invalid={erros.telefone ? true : undefined} aria-describedby={erros.telefone ? 'erro-telefone' : undefined} />
        {erros.telefone ? <p className="erro-campo" id="erro-telefone">{erros.telefone}</p> : null}
      </div>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <Botao tipo="primario" type="submit" carregando={pendente}>Salvar</Botao>
        <Botao tipo="terciario" onClick={() => formulario.current?.reset()}>Descartar</Botao>
      </div>
    </form>
  );
}
