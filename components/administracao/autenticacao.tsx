'use client';
/**
 * Os cartões da TELA-234 (spec 0033, RF-PS16 a RF-PS18). "E-mail e senha" em
 * leitura; "Verificação em duas etapas" grava por papel, com a confirmação
 * do efeito imediato e a reconfirmação do código (spec 0021, RF-D22). O
 * diálogo fica fora do formulário (`<form>` aninhado é HTML inválido).
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { definirMfaObrigatorio } from '@/app/_acoes/configuracao';
import {
  AVISO_SEM_MFA_DO_ADMINISTRADOR, confirmacaoDoMfa, type ConfirmacaoDoMfa, PAPEIS_DE_MFA, ROTULOS_DOS_PAPEIS_DE_MFA,
} from '@/lib/dominio/configuracao/autenticacao';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { MensagemDaAcao, mensagemDaRecusa, type Mensagem } from './mensagem-da-acao';
import { useAcaoReautenticada } from './reautenticacao';

export function FormularioDoMfa({ papeis, atualizadoEm, reconfirmado }: {
  papeis: readonly string[]; atualizadoEm: string; reconfirmado: boolean;
}) {
  const router = useRouter();
  const volta = rota('administracao.autenticacao');
  const [marcados, setMarcados] = useState<string[]>([...papeis]);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [confirmar, setConfirmar] = useState<ConfirmacaoDoMfa | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // Depois de gravar, a leitura nova traz a trava nova; o formulário a adota (ajuste durante o render).
  const [base, setBase] = useState(atualizadoEm);
  if (base !== atualizadoEm) {
    setBase(atualizadoEm);
    setMarcados([...papeis]);
  }

  const acao = useAcaoReautenticada(definirMfaObrigatorio, (e) => {
    if (!e.ok) { setMensagem(mensagemDaRecusa(e)); return; }
    setMensagem({ tom: 'sucesso', texto: 'Exigência salva.' });
    router.refresh();
  }, volta);

  function gravar() {
    setConfirmar(null);
    setMensagem(null);
    acao.executar(() => new FormData(form.current!));
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (acao.pendente) return;
    const c = confirmacaoDoMfa(papeis, marcados);
    if (!c) { setMensagem({ tom: 'alerta', texto: 'Nada mudou.' }); return; }
    setConfirmar(c);
  }

  const alternar = (papel: string, ligado: boolean) =>
    setMarcados((m) => (ligado ? [...m, papel] : m.filter((x) => x !== papel)));

  return (
    <>
      {reconfirmado ? <Faixa tom="sucesso">Código confirmado. Refaça a alteração.</Faixa> : null}
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form ref={form} className="cartao cartao-p flex flex-col gap-4" aria-labelledby="cartao-mfa" onSubmit={aoEnviar} noValidate>
        <h2 id="cartao-mfa" className="t-titulo-4">Verificação em duas etapas</h2>
        <p className="t-corpo-m text-texto-secundario">Marque os papéis que precisam do segundo fator para usar o FeedSM.</p>
        {marcados.includes('administrador') ? null : <Faixa tom="alerta" viva={false}>{AVISO_SEM_MFA_DO_ADMINISTRADOR}</Faixa>}
        <input type="hidden" name="atualizadoEm" value={atualizadoEm} />
        <fieldset className="flex flex-col gap-2">
          <legend className="visualmente-oculto">Papéis que exigem a segunda etapa</legend>
          {PAPEIS_DE_MFA.map((papel) => (
            <label key={papel} className="opcao">
              <input
                type="checkbox" name="papel" value={papel} checked={marcados.includes(papel)}
                onChange={(e) => alternar(papel, e.target.checked)}
              />
              {ROTULOS_DOS_PAPEIS_DE_MFA[papel]}
            </label>
          ))}
        </fieldset>
        <div className="botoes">
          <Botao tipo="primario" type="submit" icone="check" carregando={acao.pendente}>Salvar exigência</Botao>
        </div>
      </form>
      <Dialogo aberto={confirmar !== null} titulo="Mudar a verificação em duas etapas" aoFechar={() => setConfirmar(null)}>
        {confirmar?.textos.map((t) => <p key={t} className="t-corpo-m">{t}</p>)}
        <div className="botoes">
          <Botao onClick={() => setConfirmar(null)}>Voltar</Botao>
          <Botao tipo="primario" onClick={gravar}>Confirmar</Botao>
        </div>
      </Dialogo>
    </>
  );
}
