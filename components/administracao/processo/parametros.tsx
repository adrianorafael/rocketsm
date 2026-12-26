'use client';
/**
 * TELA-237 (spec 0033, RF-PS15): parâmetros gerais. Editáveis: fuso,
 * fechamento automático do incidente e janela de edição de nota, cada um
 * com a própria trava (`atualizado_em`). Os demais aparecem em leitura com
 * o aviso de que ainda não têm efeito; o formato do número também.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarFusoPadrao, salvarParametro } from '@/app/_acoes/configuracao';
import { FAIXAS_DOS_PARAMETROS } from '@/lib/dominio/configuracao/tipos';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type ParametroNaTela = { chave: string; valor: unknown; descricao: string | null; atualizadoEm: string };

const EDITAVEIS: Record<string, { rotulo: string; unidade: string }> = {
  incidente_dias_confirmacao: { rotulo: 'Fechamento automático do incidente resolvido', unidade: 'dias úteis' },
  nota_janela_edicao_minutos: { rotulo: 'Janela de edição de nota', unidade: 'minutos' },
};
const SEM_EFEITO: Record<string, string> = {
  anexo_tamanho_maximo_mb: 'Tamanho máximo de anexo (MB)',
  anexo_tipos_permitidos: 'Tipos de anexo permitidos',
  itens_por_pagina: 'Itens por página',
  carrinho_validade_dias: 'Validade do carrinho (dias)',
};

const texto = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v));

export function ParametrosGerais({ parametros, fuso, fusoAtualizadoEm, fusos, exemploDoNumero, volta }: {
  parametros: ParametroNaTela[]; fuso: string; fusoAtualizadoEm: string; fusos: string[]; exemploDoNumero: string; volta: string;
}) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [pendente, iniciar] = useTransition();
  const opcoesDeFuso = fusos.includes(fuso) ? fusos : [fuso, ...fusos];

  function gravar(acao: typeof salvarParametro | typeof salvarFusoPadrao, e: FormEvent<HTMLFormElement>, sucesso: string) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    setMensagem(null);
    iniciar(async () => {
      const r = await acao(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: sucesso });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form className="cartao cartao-p flex flex-col gap-3" noValidate onSubmit={(e) => gravar(salvarFusoPadrao, e, 'Fuso gravado.')}>
        <input type="hidden" name="atualizadoEm" value={fusoAtualizadoEm} />
        <div className="campo">
          <label className="campo-rotulo" htmlFor="fuso-padrao">Fuso padrão da instalação</label>
          <select id="fuso-padrao" name="fuso" className="controle" defaultValue={fuso}>
            {opcoesDeFuso.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <p className="ajuda">Vale para calendários novos, datas das telas e do e-mail. Calendários existentes mantêm o próprio fuso.</p>
        </div>
        <div className="botoes"><Botao type="submit" carregando={pendente}>Salvar fuso</Botao></div>
      </form>
      {parametros.filter((p) => p.chave in EDITAVEIS).map((p) => {
        const e = EDITAVEIS[p.chave]!;
        const faixa = FAIXAS_DOS_PARAMETROS[p.chave as keyof typeof FAIXAS_DOS_PARAMETROS];
        return (
          <form key={p.chave} className="cartao cartao-p flex flex-col gap-3" noValidate onSubmit={(ev) => gravar(salvarParametro, ev, `${e.rotulo}: gravado.`)}>
            <input type="hidden" name="chave" value={p.chave} />
            <input type="hidden" name="atualizadoEm" value={p.atualizadoEm} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`parametro-${p.chave}`}>{`${e.rotulo} (${e.unidade})`}</label>
              <input id={`parametro-${p.chave}`} name="valor" type="number" className="controle" min={faixa.minimo} max={faixa.maximo} defaultValue={texto(p.valor)} />
              <p className="ajuda">{`De ${faixa.minimo} a ${faixa.maximo}.${p.descricao ? ` ${p.descricao}` : ''}`}</p>
            </div>
            <div className="botoes"><Botao type="submit" carregando={pendente}>Salvar</Botao></div>
          </form>
        );
      })}
      <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="sem-efeito">
        <h2 id="sem-efeito" className="t-titulo-4">Em leitura</h2>
        <dl className="flex flex-col gap-2">
          <div><dt className="campo-rotulo">Formato do número de registro</dt><dd className="t-corpo-m">{`Prefixo do tipo e sete algarismos, como ${exemploDoNumero}.`}</dd></div>
          {parametros.filter((p) => p.chave in SEM_EFEITO).map((p) => (
            <div key={p.chave}>
              <dt className="campo-rotulo">{SEM_EFEITO[p.chave]}</dt>
              <dd className="t-corpo-m">{`${texto(p.valor)}. Ainda sem efeito nesta versão.`}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
