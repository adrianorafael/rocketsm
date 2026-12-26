'use client';
/**
 * O painel do sino (spec 0030, RF-CP28 a CP30; TELA-114): até 50 avisos, o
 * item inteiro abre por Server Action (POST), "Marcar todas como lidas" para
 * no maior id mostrado, erro com "Tentar de novo" sem fechar.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { abrirAviso, marcarTodosOsAvisos } from '@/app/_acoes/avisos-do-app';
import { Icone } from '@/components/ui/icone';
import { quandoFoi, tituloDoPainel, type ListaDeNotificacoes, type Notificacao } from '@/lib/dominio/conta/notificacoes';
import { rota } from '@/lib/rotas';

type Estado = { fase: 'carregando' } | { fase: 'erro' } | { fase: 'pronta'; lista: ListaDeNotificacoes; agora: Date };

export function PainelDeNotificacoes({ aoFechar, aoContar, aoPerderSessao }: {
  aoFechar: (devolverFoco: boolean) => void;
  aoContar: (naoLidas: number) => void;
  aoPerderSessao: () => void;
}) {
  const [estado, setEstado] = useState<Estado>({ fase: 'carregando' });
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const router = useRouter();

  const ler = useCallback(async () => {
    try {
      const r = await fetch(rota('api.conta.notificacoes'), { cache: 'no-store', credentials: 'same-origin' });
      if (r.status === 401 || r.status === 403) aoPerderSessao();
      if (!r.ok) return setEstado({ fase: 'erro' });
      const lista = (await r.json()) as ListaDeNotificacoes;
      setEstado({ fase: 'pronta', lista, agora: new Date() });
      aoContar(lista.naoLidas);
    } catch {
      setEstado({ fase: 'erro' });
    }
  }, [aoContar, aoPerderSessao]);

  useEffect(() => {
    titulo.current?.focus();
    const t = window.setTimeout(() => void ler(), 0);
    return () => window.clearTimeout(t);
  }, [ler]);

  async function abrir(aviso: Notificacao) {
    if (ocupado) return;
    setOcupado(true);
    setMensagem('');
    try {
      const r = await abrirAviso(aviso.id);
      if (r.tipo === 'ir') {
        aoFechar(false);
        router.push(r.endereco);
        return;
      }
      setMensagem(r.mensagem);
      await ler();
    } finally {
      setOcupado(false);
    }
  }

  async function marcarTodas(ate: number) {
    if (ocupado) return;
    setOcupado(true);
    setMensagem('');
    try {
      const recusa = await marcarTodosOsAvisos(ate);
      if (recusa !== null) setMensagem(recusa);
      await ler();
      titulo.current?.focus();
    } finally {
      setOcupado(false);
    }
  }

  const lista = estado.fase === 'pronta' ? estado.lista : null;
  return (
    <div className="painel-sino" role="dialog" aria-labelledby="titulo-do-sino">
      <div className="cabeca">
        <h2 id="titulo-do-sino" ref={titulo} tabIndex={-1} className="t-titulo-4">{tituloDoPainel(lista?.naoLidas ?? null)}</h2>
        <button type="button" className="botao-icone fechar" onClick={() => aoFechar(true)}>
          <Icone nome="x" />
          <span className="visualmente-oculto">Fechar notificações</span>
        </button>
        {lista && lista.ate !== null && lista.naoLidas > 0 ? (
          <button type="button" className="marcar t-rotulo-m" aria-disabled={ocupado} onClick={() => void marcarTodas(lista.ate!)}>
            Marcar todas como lidas
          </button>
        ) : null}
      </div>
      <p role="status" className="mensagem t-legenda">{mensagem}</p>
      {estado.fase === 'carregando' ? <p className="vazio">Carregando os avisos</p> : null}
      {estado.fase === 'erro' ? (
        <div className="vazio" role="alert">
          <p>Não foi possível carregar os avisos.</p>
          <button type="button" className="marcar t-rotulo-m" onClick={() => { setEstado({ fase: 'carregando' }); void ler(); }}>Tentar de novo</button>
        </div>
      ) : null}
      {lista && lista.itens.length === 0 ? (
        <p className="vazio">Nenhum aviso. Aparecem aqui as respostas, atribuições, aprovações e prazos dos seus registros.</p>
      ) : null}
      {estado.fase === 'pronta' && estado.lista.itens.length > 0 ? (
        <ul>
          {estado.lista.itens.map((a) => (
            <li key={a.id}>
              <button type="button" className={a.lida ? 'aviso' : 'aviso nao-lido'} aria-disabled={ocupado} onClick={() => void abrir(a)}>
                <span className="linha">
                  {a.lida ? null : <span className="ponto" aria-hidden="true" />}
                  <span className="titulo-do-aviso">{a.titulo}</span>
                  {a.lida ? null : <span className="nova t-legenda">Nova</span>}
                </span>
                <span className="texto">{a.texto}</span>
                <span className="t-legenda text-texto-secundario">{quandoFoi(a.criadoEm, estado.agora)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="pe-do-painel t-legenda">
        <span className="text-texto-secundario">Os 50 avisos mais recentes</span>
        <Link className="link-rodape" href={rota('perfil.preferencias')} prefetch={false} onClick={() => aoFechar(false)}>Preferências</Link>
      </div>
    </div>
  );
}
