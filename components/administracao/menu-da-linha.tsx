'use client';
/**
 * Menu da linha da TELA-202 (spec 0021, RF-D07): botão "Mais ações de
 * <nome>" com `aria-haspopup="menu"` e `aria-expanded`; Esc fecha e devolve
 * o foco. Perfil: "Abrir cadastro". Convite sem conta: "Reenviar convite"
 * (com o diálogo de reconfirmação quando o banco pede, RF-D22) e "Cancelar
 * convite" (com confirmação). Anonimizado: o botão não aparece.
 *
 * O resultado vai para a mensagem da página (`useMensagemDaLista`, revisão
 * R020B-07), que sobrevive à linha sair da lista no `refresh`; fora da lista,
 * fica na linha. O menu fecha também quando o foco sai dele com Tab
 * (revisão R020B-10).
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { cancelarConvite, reenviarConvite } from '@/app/_acoes/administracao';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from './mensagem-da-acao';
import { useMensagemDaLista } from './mensagem-da-lista';
import { useAcaoReautenticada } from './reautenticacao';

export function MenuDaLinha({ nome, ficha, conviteId, volta }: { nome: string; ficha: string | null; conviteId: number | null; volta: string }) {
  const [aberto, setAberto] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const formulario = () => { const fd = new FormData(); fd.set('conviteId', String(conviteId)); return fd; };
  const lista = useMensagemDaLista();
  const mostrar = (m: Mensagem, atualizar: boolean) => {
    if (lista) { lista.mostrar(m, atualizar); return; }
    setMensagem(m);
    if (atualizar) router.refresh();
  };
  const terminar = (sucesso: string) => (e: { ok: boolean; mensagem?: string; reautenticacao?: string }) => {
    if (e.ok) { mostrar({ tom: 'sucesso', texto: sucesso }, true); return; }
    mostrar(mensagemDaRecusa(e as { mensagem: string; reautenticacao?: string }), false);
  };
  const reenvio = useAcaoReautenticada(reenviarConvite, terminar('Convite reenviado.'), volta);
  const cancelamento = useAcaoReautenticada(cancelarConvite, (e) => { setCancelar(false); terminar('Convite cancelado.')(e); }, volta);

  useEffect(() => {
    if (!aberto) return;
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const fora = (ev: MouseEvent) => {
      if (!menu.current?.contains(ev.target as Node) && ev.target !== botao.current) setAberto(false);
    };
    document.addEventListener('mousedown', fora);
    return () => document.removeEventListener('mousedown', fora);
  }, [aberto]);

  // Só quando o foco vai para outro elemento (Tab): sem destino (Safari não
  // foca botão no clique) ou indo para o próprio botão, quem fecha é o clique.
  function saida(e: FocusEvent<HTMLDivElement>) {
    const destino = e.relatedTarget as Node | null;
    if (destino && !menu.current?.contains(destino) && destino !== botao.current) setAberto(false);
  }

  function teclas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') { e.preventDefault(); setAberto(false); botao.current?.focus(); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const itens = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = itens.indexOf(document.activeElement as HTMLElement);
    itens[(i + (e.key === 'ArrowDown' ? 1 : itens.length - 1)) % itens.length]?.focus();
  }

  return (
    <div className="menu-linha">
      <button
        ref={botao} type="button" className="botao-icone" aria-haspopup="menu" aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
      >
        <Icone nome="ellipsis" />
        <span className="visualmente-oculto">{`Mais ações de ${nome}`}</span>
      </button>
      {aberto ? (
        <div ref={menu} role="menu" aria-label={`Ações de ${nome}`} onKeyDown={teclas} onBlur={saida}>
          {ficha ? <Link role="menuitem" href={ficha}>Abrir cadastro</Link> : null}
          {conviteId !== null ? (
            <>
              <button type="button" role="menuitem" onClick={() => { setAberto(false); reenvio.executar(formulario); }}>Reenviar convite</button>
              <button type="button" role="menuitem" onClick={() => { setAberto(false); setCancelar(true); }}>Cancelar convite</button>
            </>
          ) : null}
        </div>
      ) : null}
      {lista ? null : <div className="mt-1"><MensagemDaAcao mensagem={mensagem} volta={volta} /></div>}
      <Dialogo aberto={cancelar} titulo={`Cancelar o convite de ${nome}?`} aoFechar={() => setCancelar(false)}>
        <p className="t-corpo-m">O link enviado deixa de valer. Para convidar de novo, comece outro convite.</p>
        <div className="botoes">
          <Botao onClick={() => setCancelar(false)}>Voltar</Botao>
          <Botao tipo="critico" carregando={cancelamento.pendente} onClick={() => cancelamento.executar(formulario)}>Cancelar convite</Botao>
        </div>
      </Dialogo>
    </div>
  );
}
