'use client';
/**
 * TELA-208, "Por que esta pessoa vê este registro?" (spec 0031, RF-M11;
 * RF-329): a pessoa pela busca, o número do registro e as frases do caso de
 * uso. Registro sensível que o administrador não lê é recusado pelo banco
 * (`28S01`, emenda C1) com a mensagem própria; o título só aparece quando a
 * RPC o devolve.
 */
import { useState, useTransition, type FormEvent } from 'react';
import { explicarAcesso } from '@/app/_acoes/administracao';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { ComboboxDePessoa, exigirEscolha } from '../combobox-de-pessoa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

type Resposta = { numero: string; titulo: string | null; ve: boolean; atende: boolean; sensivel: boolean; frases: string[] };

export function ExplicarAcesso() {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const [erroNumero, setErroNumero] = useState<string | null>(null);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    if (!fd.get('pessoaId')) { setMensagem({ tom: 'critico', texto: 'Escolha a pessoa.' }); return; }
    if (!String(fd.get('numero') ?? '').trim()) { setErroNumero('Informe o número do registro, como INC0001234.'); document.getElementById('explicar-numero')?.focus(); return; }
    setErroNumero(null);
    setMensagem(null);
    setResposta(null);
    iniciar(async () => {
      const r = await explicarAcesso(null, fd);
      if (!r.ok) {
        if (r.campos?.numero) { setErroNumero(r.campos.numero); return; }
        setMensagem(mensagemDaRecusa(r));
        return;
      }
      setResposta(r.valor);
    });
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="explicar-acesso">
      <h2 id="explicar-acesso" className="t-titulo-4">Por que esta pessoa vê este registro?</h2>
      <MensagemDaAcao mensagem={mensagem} volta={rota('administracao.papeis')} />
      <form className="flex flex-col gap-3" noValidate onSubmit={enviar}>
        <div className="grade-campos">
          <ComboboxDePessoa rotulo="Pessoa" nome="pessoaId" inicial={null} />
          <div className="campo">
            <label className="campo-rotulo" htmlFor="explicar-numero">Número do registro</label>
            <input id="explicar-numero" name="numero" className="controle" maxLength={20} autoComplete="off"
              aria-invalid={Boolean(erroNumero)} aria-describedby={erroNumero ? 'explicar-numero-erro' : undefined} />
            {erroNumero ? <p id="explicar-numero-erro" className="erro-campo">{erroNumero}</p> : null}
          </div>
        </div>
        <div className="botoes"><Botao type="submit" carregando={pendente}>Explicar</Botao></div>
      </form>
      <div role="status" className="flex flex-col gap-2">
        {resposta ? (
          <>
            <p className="t-rotulo-m">{resposta.titulo ? `${resposta.numero}: ${resposta.titulo}` : resposta.numero}</p>
            <p className="t-corpo-m">{resposta.ve ? (resposta.atende ? 'A pessoa vê e atende este registro.' : 'A pessoa vê este registro, sem atender.') : 'A pessoa não vê este registro.'}</p>
            {resposta.frases.length ? <ul className="flex list-disc flex-col gap-1 pl-5">{resposta.frases.map((f) => <li key={f} className="t-corpo-m">{f}</li>)}</ul> : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
