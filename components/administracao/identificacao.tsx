'use client';
/**
 * Identificação da instalação (spec 0034, RF-AD08): o diálogo da TELA-201 e a
 * aba Encarregado da TELA-236 usam este formulário. Em sessão sem o segundo
 * fator (aal1), o botão fica preso com o motivo e o caminho (RF-AD24). O
 * banco confere de novo (`privado.exigir_administrador_aal2`).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarIdentificacao } from '@/app/_acoes/configuracao';
import { LIMITES_DA_IDENTIFICACAO, MENSAGENS_DA_IDENTIFICACAO, NOME_DE_FABRICA } from '@/lib/dominio/configuracao/identificacao';
import { comParametro, comVoltar, rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from './mensagem-da-acao';

export type DadosDaIdentificacao = { nome_empresa: string; dpo_nome: string | null; dpo_email: string | null; atualizado_em: string };

/** O motivo e o caminho quando a sessão está em aal1. */
export function AvisoDoSegundoFator({ volta }: { volta: string }) {
  return (
    <p className="t-corpo-m" id="sem-aal2">
      {MENSAGENS_DA_IDENTIFICACAO.semAal2}{' '}
      <Link className="link-acesso" href={comParametro(comVoltar(rota('confirmar-segundo-fator'), volta), 'reconfirmar', '1')}>
        Confirmar agora
      </Link>
    </p>
  );
}

export function FormularioDeIdentificacao({ dados, podeGravar, volta, aoSalvar }: {
  dados: DadosDaIdentificacao; podeGravar: boolean; volta: string; aoSalvar?: (aviso: string) => void;
}) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [pendente, iniciar] = useTransition();

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || !podeGravar) return;
    const fd = new FormData(e.currentTarget);
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarIdentificacao(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: MENSAGENS_DA_IDENTIFICACAO.salva });
      aoSalvar?.(MENSAGENS_DA_IDENTIFICACAO.salva);
      router.refresh();
    });
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar} aria-label="Identificação">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <input type="hidden" name="atualizadoEm" value={dados.atualizado_em} />
      <div className="campo">
        <label className="campo-rotulo" htmlFor="identificacao-empresa">Nome da empresa</label>
        <input
          id="identificacao-empresa" name="nomeEmpresa" className="controle" autoComplete="organization"
          maxLength={LIMITES_DA_IDENTIFICACAO.nomeEmpresa}
          defaultValue={dados.nome_empresa === NOME_DE_FABRICA ? '' : dados.nome_empresa}
        />
      </div>
      <fieldset className="flex flex-col gap-4">
        <legend className="campo-rotulo">Encarregado de dados</legend>
        <p className="ajuda" id="identificacao-publico">{MENSAGENS_DA_IDENTIFICACAO.publico}</p>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="identificacao-dpo-nome">Nome do encarregado</label>
          <input
            id="identificacao-dpo-nome" name="dpoNome" className="controle" autoComplete="off"
            maxLength={LIMITES_DA_IDENTIFICACAO.dpoNome} defaultValue={dados.dpo_nome ?? ''} aria-describedby="identificacao-publico"
          />
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="identificacao-dpo-email">E-mail do encarregado</label>
          <input
            id="identificacao-dpo-email" name="dpoEmail" type="email" className="controle" autoComplete="off"
            maxLength={LIMITES_DA_IDENTIFICACAO.dpoEmail} defaultValue={dados.dpo_email ?? ''} aria-describedby="identificacao-publico"
          />
        </div>
      </fieldset>
      {!podeGravar ? <AvisoDoSegundoFator volta={volta} /> : null}
      <div className="botoes">
        <Botao tipo="primario" type="submit" carregando={pendente} desabilitado={!podeGravar} aria-describedby={podeGravar ? undefined : 'sem-aal2'}>
          Salvar identificação
        </Botao>
      </div>
    </form>
  );
}
