'use client';
/**
 * Linha do tempo da TELA-106 (spec 0023, RF-Q18; spec 0024, leva A2): notas e
 * eventos, da mais nova para a mais antiga. Nota pública e privada se
 * distinguem por cinco sinais que não dependem de cor (rótulo escrito, ícone,
 * faixa lateral, borda contínua ou tracejada e fundo). Nota excluída ou
 * oculta aparece como marcador (só chega a quem lê o interno). O autor edita
 * e exclui a própria nota quando o banco diz que pode. "Carregar anteriores"
 * traz 30 por vez pela leitura por POST `lerMaisAtividade`, sem mover o foco,
 * e anuncia a quantidade. Datas no horário de Brasília.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { editarNotaNoConsole, excluirNotaNoConsole, lerMaisAtividade } from '@/app/_acoes/atendimento';
import type { ItemApresentado } from '@/lib/casos-de-uso/atendimento/registro';
import type { CursorDaAtividade } from '@/lib/dados/atendimento';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { NotaFormatada } from '@/components/portal/conteudo-do-artigo';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { CampoDeNota } from './campo-de-nota';

type Escolha = { tipo: 'editar' | 'excluir'; item: ItemApresentado };

function Item({ i, escolher }: { i: ItemApresentado; escolher: (e: Escolha) => void }) {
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
  const nome = `${privada ? 'nota privada' : 'nota pública'} de ${quando}`;
  return (
    <li className={`atd-nota atd-nota--${privada ? 'privada' : 'publica'}`}>
      <p className="cabeca">
        <Icone nome={privada ? 'lock' : 'message-square'} tamanho={16} />
        <strong>{privada ? 'Nota privada' : 'Nota pública'}</strong>
        {i.tarefaNumero ? <span className="t-mono-m">Tarefa {i.tarefaNumero}</span> : null}
        <span>{autor}</span>
        <time dateTime={i.criadoEm}>{quando}</time>
        {i.editadaEm && !marcador ? <span>(editada em {dataEHora(i.editadaEm) ?? ''})</span> : null}
      </p>
      {marcador ? (
        <p className="corpo-nota text-texto-secundario">
          {i.excluidaEm ? `Nota excluída por ${autor} em ${dataEHora(i.excluidaEm) ?? ''}` : `Nota oculta em ${dataEHora(marcador) ?? ''}`}
        </p>
      ) : i.formato === 'markdown_nota' ? (
        <div className="corpo-nota corpo-nota--formatado"><NotaFormatada texto={i.corpo ?? ''} /></div>
      ) : <p className="corpo-nota">{i.corpo}</p>}
      {i.alteravel ? (
        <p className="flex flex-wrap gap-3">
          <button type="button" className="link-acesso" onClick={() => escolher({ tipo: 'editar', item: i })}>
            Editar<span className="visualmente-oculto"> {nome}</span>
          </button>
          <button type="button" className="link-acesso" onClick={() => escolher({ tipo: 'excluir', item: i })}>
            Excluir<span className="visualmente-oculto"> {nome}</span>
          </button>
        </p>
      ) : null}
    </li>
  );
}

/** Editar ou excluir a nota escolhida; o diálogo de excluir só confirma. */
function AlterarNota({ tarefaId, escolha, fechar, pronto }: {
  tarefaId: number; escolha: Escolha; fechar: () => void; pronto: (mensagem: string) => void;
}) {
  const [texto, setTexto] = useState(escolha.item.corpo ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const editar = escolha.tipo === 'editar';

  function gravar(e?: FormEvent) {
    e?.preventDefault();
    if (pendente) return;
    const fd = new FormData();
    fd.set('tarefaId', String(tarefaId));
    fd.set('notaId', String(escolha.item.id));
    fd.set('privada', escolha.item.tipo === 'nota_privada' ? 'true' : 'false');
    if (editar) fd.set('corpo', texto);
    iniciar(async () => {
      const r = await (editar ? editarNotaNoConsole : excluirNotaNoConsole)(null, fd);
      if (!r.ok) {
        setErro(r.campos?.corpo ?? r.mensagem);
        return;
      }
      pronto(r.mensagem);
    });
  }

  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={gravar}>
      {erro ? <Faixa tom="critico">{erro}</Faixa> : null}
      {editar ? <CampoDeNota rotulo="Texto da nota" valor={texto} aoMudar={setTexto} aoEnviar={() => gravar()} /> : (
        <p className="t-corpo-m">A nota sai do portal e, aqui, fica só o aviso de que foi excluída.</p>
      )}
      <div className="botoes">
        <Botao tipo="terciario" onClick={fechar}>Voltar</Botao>
        <Botao type="submit" tipo={editar ? 'primario' : 'critico'} carregando={pendente}>{editar ? 'Salvar nota' : 'Excluir nota'}</Botao>
      </div>
    </form>
  );
}

export function LinhaDoTempo({ tarefaId, numero, filtro, notasDasTarefas = false, itensIniciais, cursorInicial, vazio }: {
  tarefaId: number; numero: string; filtro: 'tudo' | 'notas' | 'mudancas'; notasDasTarefas?: boolean;
  itensIniciais: readonly ItemApresentado[]; cursorInicial: CursorDaAtividade | null; vazio: string;
}) {
  const router = useRouter();
  const [lidos, setLidos] = useState(itensIniciais);
  const [itens, setItens] = useState<readonly ItemApresentado[]>(itensIniciais);
  const [cursor, setCursor] = useState<CursorDaAtividade | null>(cursorInicial);
  const [anuncio, setAnuncio] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [pendente, iniciar] = useTransition();

  // A página releu (nota nova, editada ou excluída): a lista recomeça.
  if (lidos !== itensIniciais) {
    setLidos(itensIniciais);
    setItens(itensIniciais);
    setCursor(cursorInicial);
  }

  function carregar() {
    if (pendente || cursor === null) return;
    const fd = new FormData();
    fd.set('tarefaId', String(tarefaId));
    fd.set('numero', numero);
    fd.set('filtro', filtro);
    if (notasDasTarefas) fd.set('tarefas', '1');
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
          {itens.map((i) => <Item key={`${i.tipo}-${i.id}`} i={i} escolher={setEscolha} />)}
        </ol>
      )}
      <p className="visualmente-oculto" role="status">{anuncio}</p>
      {erro ? <Faixa tom="critico">{erro}</Faixa> : null}
      {cursor !== null ? <div><Botao carregando={pendente} onClick={carregar}>Carregar anteriores</Botao></div> : null}
      <Dialogo aberto={escolha !== null} titulo={escolha?.tipo === 'excluir' ? 'Excluir nota' : 'Editar nota'} aoFechar={() => setEscolha(null)}>
        {escolha ? (
          <AlterarNota
            key={`${escolha.tipo}-${escolha.item.id}`} tarefaId={tarefaId} escolha={escolha} fechar={() => setEscolha(null)}
            pronto={(mensagem) => {
              setEscolha(null);
              setAnuncio(mensagem);
              router.refresh();
            }}
          />
        ) : null}
      </Dialogo>
    </div>
  );
}
