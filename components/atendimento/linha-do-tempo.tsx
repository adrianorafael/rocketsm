'use client';
/**
 * Linha do tempo da TELA-106 (spec 0023, RF-Q18): notas e eventos, da mais
 * nova para a mais antiga. Nota pública e privada se distinguem por cinco
 * sinais que não dependem de cor (rótulo escrito, ícone, faixa lateral,
 * borda contínua ou tracejada e fundo). Nota excluída ou oculta aparece
 * como marcador (só chega a quem lê o interno). "Carregar anteriores" traz
 * 30 por vez pela leitura por POST `lerMaisAtividade`, sem mover o foco, e
 * anuncia a quantidade. Datas no horário de Brasília.
 */
import { useState, useTransition } from 'react';
import { lerMaisAtividade } from '@/app/_acoes/atendimento';
import type { ItemApresentado } from '@/lib/casos-de-uso/atendimento/registro';
import type { CursorDaAtividade } from '@/lib/dados/atendimento';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';

function Item({ i }: { i: ItemApresentado }) {
  const quando = dataEHora(i.criadoEm) ?? '';
  const autor = i.atorNome ?? 'Sistema';
  if (i.tipo === 'evento') {
    return (
      <li className="atd-evento">
        <Icone nome="circle-dot" tamanho={16} />
        <span>{i.resumo ?? 'Evento'} · {autor} · <time dateTime={i.criadoEm}>{quando}</time></span>
      </li>
    );
  }
  const privada = i.tipo === 'nota_privada';
  const marcador = i.excluidaEm ?? i.ocultaEm;
  return (
    <li className={`atd-nota atd-nota--${privada ? 'privada' : 'publica'}`}>
      <p className="cabeca">
        <Icone nome={privada ? 'lock' : 'message-square'} tamanho={16} />
        <strong>{privada ? 'Nota privada' : 'Nota pública'}</strong>
        <span>{autor}</span>
        <time dateTime={i.criadoEm}>{quando}</time>
        {i.editadaEm ? <span>(editada)</span> : null}
      </p>
      {marcador ? (
        <p className="corpo-nota text-texto-secundario">
          {i.excluidaEm ? `Nota excluída por ${autor} em ${dataEHora(i.excluidaEm) ?? ''}` : `Nota oculta em ${dataEHora(marcador) ?? ''}`}
        </p>
      ) : <p className="corpo-nota">{i.corpo}</p>}
    </li>
  );
}

export function LinhaDoTempo({ tarefaId, numero, filtro, itensIniciais, cursorInicial, vazio }: {
  tarefaId: number; numero: string; filtro: 'tudo' | 'notas' | 'mudancas'; itensIniciais: readonly ItemApresentado[];
  cursorInicial: CursorDaAtividade | null; vazio: string;
}) {
  const [itens, setItens] = useState<readonly ItemApresentado[]>(itensIniciais);
  const [cursor, setCursor] = useState<CursorDaAtividade | null>(cursorInicial);
  const [anuncio, setAnuncio] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function carregar() {
    if (pendente || cursor === null) return;
    const fd = new FormData();
    fd.set('tarefaId', String(tarefaId));
    fd.set('numero', numero);
    fd.set('filtro', filtro);
    fd.set('cursor', JSON.stringify(cursor));
    iniciar(async () => {
      const r = await lerMaisAtividade(fd);
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      setErro(null);
      setItens((a) => [...a, ...r.pagina.itens]);
      setCursor(r.pagina.cursor);
      const n = r.pagina.itens.length;
      setAnuncio(n === 1 ? '1 item anterior carregado' : `${n} itens anteriores carregados`);
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {itens.length === 0 ? <p className="t-corpo-m text-texto-secundario">{vazio}</p> : (
        <ol className="atd-tempo" aria-label="Linha do tempo">
          {itens.map((i) => <Item key={`${i.tipo}-${i.id}`} i={i} />)}
        </ol>
      )}
      <p className="visualmente-oculto" role="status">{anuncio}</p>
      {erro ? <Faixa tom="critico">{erro}</Faixa> : null}
      {cursor !== null ? <div><Botao carregando={pendente} onClick={carregar}>Carregar anteriores</Botao></div> : null}
    </div>
  );
}
