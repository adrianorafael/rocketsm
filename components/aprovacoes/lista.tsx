'use client';
/**
 * A lista de aprovações (TELA-022 e 111; spec 0028, RF-RA04 a RA10). Aprovar
 * grava com um clique; a tecla A pede confirmação. Depois de decidir, o foco
 * vai ao título do próximo item, nunca a um botão.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { DialogoDeDecisao, semRepeticao, useDecisao, type Decisao, type ModoDoDialogo } from './decisao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { atalhoDe } from '@/lib/dominio/aprovacoes/central';
import { rota } from '@/lib/rotas';

export type CartaoDeAprovacao = {
  numero: string; registro: string; tipo: string; titulo: string; nivel: string; pendente: boolean; estado: string;
  decididaEm: string | null; prazo: string | null; vencida: boolean; delegadaPor: string | null; solicitante: string | null;
  exigeJustificativa: boolean; fatos: [string, string][];
};

type Aberto = { item: CartaoDeAprovacao; modo: ModoDoDialogo };

export function ListaDeAprovacoes({ itens }: { itens: CartaoDeAprovacao[] }) {
  const router = useRouter();
  const lista = useRef<HTMLDivElement>(null);
  const proximoFoco = useRef<string | null>(null);
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const { pendente, decidir } = useDecisao();

  const tituloDe = (numero: string) => lista.current?.querySelector<HTMLElement>(`[data-titulo="${numero}"]`) ?? null;

  useEffect(() => {
    const numero = proximoFoco.current;
    if (numero === null) return;
    proximoFoco.current = null;
    (tituloDe(numero) ?? document.querySelector<HTMLElement>('#conteudo h1'))?.focus();
  }, [itens]);

  function concluir(item: CartaoDeAprovacao, decisao: Decisao, comentario: string) {
    const i = itens.findIndex((x) => x.numero === item.numero);
    const vizinho = itens[i + 1]?.numero ?? itens[i - 1]?.numero ?? '';
    setErro('');
    setAviso('');
    decidir(item.numero, decisao, comentario, (r) => {
      setAberto(null);
      if (!r.ok && !r.indisponivel) return setErro(r.mensagem);
      if (r.ok) setAviso(decisao === 'aprovada' ? `Aprovação registrada: ${item.numero}.` : `Rejeição registrada: ${item.numero}.`);
      else setErro(r.mensagem);
      proximoFoco.current = vizinho;
      router.refresh();
    });
  }

  function aprovar(item: CartaoDeAprovacao) {
    if (pendente) return;
    if (item.exigeJustificativa) setAberto({ item, modo: 'justificar' });
    else concluir(item, 'aprovada', '');
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    const alvo = e.target as HTMLElement;
    const artigo = alvo.closest<HTMLElement>('article[data-numero]');
    const atalho = atalhoDe({
      key: e.key, repeat: e.repeat, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey,
      emCampo: alvo.closest('input, textarea, select, dialog') !== null,
    });
    if (!atalho || !artigo) return;
    const i = itens.findIndex((x) => x.numero === artigo.dataset.numero);
    const item = itens[i];
    if (!item) return;
    // Enter num link ou botão é o do próprio elemento.
    if (atalho === 'abrir' && !alvo.hasAttribute('data-titulo')) return;
    e.preventDefault();
    if (atalho === 'proximo' || atalho === 'anterior') {
      const outro = itens[i + (atalho === 'proximo' ? 1 : -1)];
      if (outro) tituloDe(outro.numero)?.focus();
    } else if (atalho === 'abrir') {
      router.push(rota('aprovacao', { numero: item.numero }));
    } else if (item.pendente && !pendente) {
      setAberto({ item, modo: atalho === 'rejeitar' ? 'rejeitar' : item.exigeJustificativa ? 'justificar' : 'confirmar' });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Região montada desde o início: o resultado é anunciado sem tirar o foco. */}
      <p className="t-corpo-m" role="status">{aviso}</p>
      {erro ? <Faixa tom="alerta">{erro}</Faixa> : null}
      <div ref={lista} className="flex flex-col gap-3" onKeyDown={aoTeclar}>
        {itens.map((a) => (
          <article key={a.numero} data-numero={a.numero} className="cartao cartao-p flex flex-col gap-2" aria-labelledby={`t-${a.numero}`}>
            <p className="flex flex-wrap items-center gap-3 t-legenda text-texto-secundario">
              <span className="t-mono-m">{a.numero}</span>
              <span className="t-mono-m">{a.registro}</span>
              <span>{a.nivel}</span>
              {a.delegadaPor ? <span>{`Delegada por ${a.delegadaPor}`}</span> : null}
              {a.pendente ? null : <span>{`${a.estado}${a.decididaEm ? ` em ${a.decididaEm}` : ''}`}</span>}
            </p>
            <h2 id={`t-${a.numero}`} className="t-titulo-4" tabIndex={-1} data-titulo={a.numero}>{a.titulo}</h2>
            {a.prazo ? (
              <p className="flex items-center gap-2 t-corpo-m">
                <Icone nome={a.vencida ? 'circle-alert' : 'info'} tamanho={16} />{a.prazo}
              </p>
            ) : null}
            <dl className="definicoes">
              {a.fatos.map(([rotulo, valor], i) => (
                <div key={`${rotulo}-${i}`} className="contents"><dt>{rotulo}</dt><dd>{valor}</dd></div>
              ))}
            </dl>
            <div className="flex flex-wrap items-center gap-3">
              {a.pendente ? (
                <span className="flex flex-wrap gap-3" onKeyDown={semRepeticao}>
                  <Botao tipo="primario" desabilitado={pendente} onClick={() => aprovar(a)}>{`Aprovar ${a.numero}`}</Botao>
                  <Botao tipo="secundario" desabilitado={pendente} onClick={() => { if (!pendente) setAberto({ item: a, modo: 'rejeitar' }); }}>{`Rejeitar ${a.numero}`}</Botao>
                </span>
              ) : null}
              <Link className="link-texto" href={rota('aprovacao', { numero: a.numero })}>{`Ver ${a.numero}`}</Link>
            </div>
          </article>
        ))}
      </div>
      <DialogoDeDecisao
        key={aberto?.item.numero ?? 'fechado'}
        modo={aberto?.modo ?? null}
        numero={aberto?.item.numero ?? ''}
        registro={aberto?.item.registro ?? ''}
        tipo={aberto?.item.tipo ?? ''}
        solicitante={aberto?.item.solicitante ?? null}
        exigeJustificativa={aberto?.item.exigeJustificativa ?? false}
        pendente={pendente}
        aoFechar={() => setAberto(null)}
        aoConfirmar={(decisao, comentario) => { if (aberto) concluir(aberto.item, decisao, comentario); }}
      />
    </div>
  );
}
