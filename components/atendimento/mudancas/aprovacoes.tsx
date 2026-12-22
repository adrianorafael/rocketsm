'use client';
/**
 * Aba Aprovações (spec 0026, RF-MU22 a RF-MU24): os níveis, quem decidiu e,
 * para quem tem a vez, "Aprovar", "Aprovar com ressalva" (`aprovada` com
 * comentário, que só a tela exige) e "Rejeitar", num diálogo fora de qualquer
 * formulário. O servidor recusa o envolvido e o nível fora de ordem de novo.
 */
import { useState, type FormEvent } from 'react';
import { decidirAprovacao } from '@/app/_acoes/catalogo';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { JUSTIFICATIVA_DA_TELA } from '@/lib/dominio/mudancas/tela';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { useMudanca } from './acoes';
import { CampoLongo } from './campos';
import { FaixaDaRecusa, useEnvioDaMudanca, type EstadoDaTela } from './envio';

export type AprovacaoDaTela = {
  id: number; numero: string; conjunto: number; nivel: number; estado: string; aprovadorNome: string | null; comentario: string | null;
  decididoEm: string | null; exigeJustificativa: boolean; podeDecidir: boolean; minha: boolean;
};

const ESTADOS: Record<string, string> = { pendente: 'Pendente', aprovada: 'Aprovada', rejeitada: 'Rejeitada', cancelada: 'Cancelada' };
type Decisao = 'aprovar' | 'ressalva' | 'rejeitar';
const TITULOS: Record<Decisao, string> = { aprovar: 'Aprovar', ressalva: 'Aprovar com ressalva', rejeitar: 'Rejeitar' };
export const MENSAGEM_DE_ENVOLVIDO = 'Você está envolvido nesta mudança e não pode aprová-la.';
export const AGUARDANDO_NIVEL = 'Aguardando o nível anterior.';

export function Aprovacoes({ itens }: { itens: AprovacaoDaTela[] }) {
  const [pedido, setPedido] = useState<{ aprovacao: AprovacaoDaTela; decisao: Decisao } | null>(null);
  if (itens.length === 0) return <p className="t-corpo-m text-texto-secundario">A aprovação começa quando a mudança vai para aprovação.</p>;
  const conjuntos = [...new Set(itens.map((a) => a.conjunto))];
  return (
    <>
      {conjuntos.map((c) => (
        <div key={c} className="flex flex-col gap-2">
          {conjuntos.length > 1 ? <h3 className="t-titulo-4">{`Rodada ${c}`}</h3> : null}
          <ul className="flex flex-col gap-3">
            {itens.filter((a) => a.conjunto === c).map((a) => {
              const esperando = a.estado === 'pendente' && itens.some((b) => b.conjunto === c && b.nivel < a.nivel && b.estado === 'pendente');
              return (
                <li key={a.id} className="atd-bloco">
                  <p className="t-rotulo-m">{`Nível ${a.nivel}: ${a.aprovadorNome ?? 'Aprovador'}`}</p>
                  <p className="t-corpo-m">{ESTADOS[a.estado] ?? a.estado}{a.decididoEm ? `, em ${dataEHora(a.decididoEm) ?? ''}` : ''}</p>
                  {a.comentario ? <p className="t-corpo-m">{a.comentario}</p> : null}
                  {esperando ? <p className="ajuda">{AGUARDANDO_NIVEL}</p> : null}
                  {a.minha && a.estado === 'pendente' && !esperando && !a.podeDecidir ? <p className="ajuda">{MENSAGEM_DE_ENVOLVIDO}</p> : null}
                  {a.podeDecidir ? (
                    <div className="acoes">
                      <Botao tipo="primario" onClick={() => setPedido({ aprovacao: a, decisao: 'aprovar' })}>Aprovar</Botao>
                      <Botao onClick={() => setPedido({ aprovacao: a, decisao: 'ressalva' })}>Aprovar com ressalva</Botao>
                      <Botao tipo="critico" onClick={() => setPedido({ aprovacao: a, decisao: 'rejeitar' })}>Rejeitar</Botao>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {pedido ? <Decidir key={`${pedido.aprovacao.id}-${pedido.decisao}`} {...pedido} fechar={() => setPedido(null)} /> : null}
    </>
  );
}

function Decidir({ aprovacao, decisao, fechar }: { aprovacao: AprovacaoDaTela; decisao: Decisao; fechar: () => void }) {
  const { avisar } = useMudanca();
  const envio = useEnvioDaMudanca(avisar);
  const [comentario, setComentario] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const obrigatorio = decisao !== 'aprovar' || aprovacao.exigeJustificativa;
  const minimo = decisao === 'rejeitar' ? JUSTIFICATIVA_DA_TELA.minima : 1;

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (obrigatorio && comentario.trim().length < minimo) {
      setErro(decisao === 'rejeitar' ? 'Escreva o motivo, com 10 caracteres ou mais.' : 'Escreva o comentário.');
      return;
    }
    setErro(null);
    const fd = new FormData();
    fd.set('aprovacaoId', String(aprovacao.id));
    fd.set('decisao', decisao === 'rejeitar' ? 'rejeitada' : 'aprovada');
    fd.set('comentario', comentario);
    fd.set('exigeJustificativa', String(aprovacao.exigeJustificativa));
    envio.enviar(() => decidirAprovacao(null, fd) as Promise<EstadoDaTela>, decisao === 'rejeitar' ? 'Mudança rejeitada por você.' : 'Aprovação registrada.', fechar);
  }

  return (
    <Dialogo aberto titulo={TITULOS[decisao]} aoFechar={fechar} folha>
      <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
        <CampoLongo id="d-comentario" rotulo={decisao === 'rejeitar' ? 'Motivo' : obrigatorio ? 'Comentário' : 'Comentário (opcional)'} valor={comentario} aoMudar={setComentario} erro={erro} />
        <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={fechar} />
        <div className="flex flex-wrap gap-3">
          <Botao type="submit" tipo={decisao === 'rejeitar' ? 'critico' : 'primario'} carregando={envio.pendente}>{TITULOS[decisao]}</Botao>
          <Botao tipo="terciario" onClick={fechar}>Voltar</Botao>
        </div>
      </form>
    </Dialogo>
  );
}
