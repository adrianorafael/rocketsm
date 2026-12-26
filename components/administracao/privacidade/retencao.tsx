'use client';
/**
 * TELA-236, aba Retenção (spec 0034, RF-AD24, condições C3 e C4): prazo de
 * cada categoria dentro da faixa e a base legal de cada finalidade, sempre
 * com motivo. Reduzir prazo pede a confirmação que diz o que se perde. A base
 * proposta aparece como sugestão; quem confirmou não é mostrado.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { alterarPrazoDeRetencao, registrarBaseLegal } from '@/app/_acoes/privacidade';
import { AJUDA_DO_MOTIVO, LIMITES_DA_TELA, MENSAGENS_DA_PRIVACIDADE as T, reducaoDePrazo, textoDoPrazo } from '@/lib/dominio/lgpd/tela';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { AvisoDoSegundoFator } from '../identificacao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type PoliticaNaTela = { categoria: string; descricao: string; unidade: string; prazo: number; minimo: number; maximo: number };
export type FinalidadeNaTela = { codigo: string; finalidade: string; proposta: string; base: string | null; confirmadaEm: string | null };

type Aberto = { tipo: 'prazo'; politica: PoliticaNaTela } | { tipo: 'base'; finalidade: FinalidadeNaTela };

export function RetencaoEBases({ politicas, finalidades, podeGravar, volta }: {
  politicas: PoliticaNaTela[]; finalidades: FinalidadeNaTela[]; podeGravar: boolean; volta: string;
}) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [reducao, setReducao] = useState<FormData | null>(null);
  const [base, setBase] = useState('');
  const [pendente, iniciar] = useTransition();

  const fechar = () => { setAberto(null); setReducao(null); };
  const travado = !podeGravar || pendente;

  function gravar(acao: typeof alterarPrazoDeRetencao | typeof registrarBaseLegal, fd: FormData, sucesso: string) {
    setMensagem(null);
    iniciar(async () => {
      const r = await acao(null, fd);
      fechar();
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: sucesso });
      router.refresh();
    });
  }

  function enviarPrazo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || aberto?.tipo !== 'prazo') return;
    const fd = new FormData(e.currentTarget);
    if (!reducao && reducaoDePrazo(aberto.politica.prazo, Number(fd.get('prazo')))) { setReducao(fd); return; }
    gravar(alterarPrazoDeRetencao, reducao ?? fd, T.prazoGravado);
  }

  function enviarBase(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    gravar(registrarBaseLegal, new FormData(e.currentTarget), T.baseGravada);
  }

  const prazo = aberto?.tipo === 'prazo' ? aberto.politica : null;
  const finalidade = aberto?.tipo === 'base' ? aberto.finalidade : null;

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {!podeGravar ? <AvisoDoSegundoFator volta={volta} /> : null}
      <section className="flex flex-col gap-3" aria-labelledby="prazos">
        <h2 id="prazos" className="t-titulo-4">Prazos de retenção</h2>
        <table className="tabela-adm">
          <caption className="visualmente-oculto">Prazos de retenção por categoria</caption>
          <thead>
            <tr>
              <th scope="col">Categoria</th><th scope="col">Prazo</th><th scope="col">Faixa</th>
              <th scope="col"><span className="visualmente-oculto">Ações</span></th>
            </tr>
          </thead>
          <tbody>
            {politicas.map((p) => (
              <tr key={p.categoria}>
                <td><span className="rotulo-celula">Categoria:</span>{p.descricao}</td>
                <td><span className="rotulo-celula">Prazo:</span>{textoDoPrazo(p.prazo, p.unidade)}</td>
                <td><span className="rotulo-celula">Faixa:</span>{`${textoDoPrazo(p.minimo, p.unidade)} a ${textoDoPrazo(p.maximo, p.unidade)}`}</td>
                <td>
                  {p.minimo === p.maximo ? null : (
                    <Botao desabilitado={travado} onClick={() => { if (podeGravar) setAberto({ tipo: 'prazo', politica: p }); }}>Alterar prazo</Botao>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="bases">
        <h2 id="bases" className="t-titulo-4">Bases legais</h2>
        <ul className="flex flex-col gap-3">
          {finalidades.map((f) => (
            <li key={f.codigo} className="cartao cartao-p flex flex-col gap-2">
              <p className="t-corpo-m">{f.finalidade}</p>
              <p className="t-rotulo-p text-texto-secundario">{`Sugestão: ${f.proposta}`}</p>
              <p className="t-corpo-m">{f.base ? `Base legal: ${f.base}` : T.semConfirmacao}</p>
              {f.confirmadaEm ? <p className="t-rotulo-p">{T.confirmadaEm(f.confirmadaEm)}</p> : null}
              <div className="botoes">
                <Botao desabilitado={travado} onClick={() => { if (podeGravar) { setBase(f.base ?? ''); setAberto({ tipo: 'base', finalidade: f }); } }}>
                  {f.base ? 'Alterar base legal' : 'Confirmar base legal'}
                </Botao>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <Dialogo aberto={prazo !== null} titulo="Alterar prazo de retenção" aoFechar={fechar} folha>
        {prazo ? (
          <form key={prazo.categoria} className="flex flex-col gap-4" noValidate onSubmit={enviarPrazo}>
            <input type="hidden" name="categoria" value={prazo.categoria} />
            <p className="t-corpo-m">{prazo.descricao}</p>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="prazo-novo">{`Prazo em ${prazo.unidade}`}</label>
              <input
                id="prazo-novo" name="prazo" type="number" className="controle" min={prazo.minimo} max={prazo.maximo}
                defaultValue={prazo.prazo} onChange={() => setReducao(null)}
              />
              <p className="ajuda">{`De ${prazo.minimo} a ${prazo.maximo}.`}</p>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="motivo-prazo">Motivo</label>
              <textarea id="motivo-prazo" name="motivo" className="controle" rows={3} maxLength={LIMITES_DA_TELA.motivo.maximo} onChange={() => setReducao(null)} />
              <p className="ajuda">{AJUDA_DO_MOTIVO} {T.motivo}</p>
            </div>
            {reducao ? (
              <p className="erro-campo" role="alert">
                {T.reducao(textoDoPrazo(prazo.prazo, prazo.unidade), textoDoPrazo(Number(reducao.get('prazo')), prazo.unidade))}
              </p>
            ) : null}
            <div className="botoes">
              <Botao onClick={fechar}>Voltar</Botao>
              <Botao tipo={reducao ? 'critico' : 'primario'} type="submit" carregando={pendente}>{reducao ? 'Reduzir o prazo' : 'Gravar prazo'}</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
      <Dialogo aberto={finalidade !== null} titulo="Base legal" aoFechar={fechar} folha>
        {finalidade ? (
          <form key={finalidade.codigo} className="flex flex-col gap-4" noValidate onSubmit={enviarBase}>
            <input type="hidden" name="codigo" value={finalidade.codigo} />
            <p className="t-corpo-m">{finalidade.finalidade}</p>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="base-legal">Base legal</label>
              <textarea id="base-legal" name="baseLegal" className="controle" rows={3} maxLength={LIMITES_DA_TELA.baseLegal} value={base} onChange={(e) => setBase(e.target.value)} />
              <p className="ajuda">{`Sugestão: ${finalidade.proposta}`}</p>
              <div className="botoes"><Botao onClick={() => setBase(finalidade.proposta)}>Usar a sugestão</Botao></div>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="motivo-base">Motivo</label>
              <textarea id="motivo-base" name="motivo" className="controle" rows={3} maxLength={LIMITES_DA_TELA.motivo.maximo} />
              <p className="ajuda">{AJUDA_DO_MOTIVO} {T.motivo}</p>
            </div>
            <div className="botoes">
              <Botao onClick={fechar}>Voltar</Botao>
              <Botao tipo="primario" type="submit" carregando={pendente}>Registrar base legal</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </>
  );
}
