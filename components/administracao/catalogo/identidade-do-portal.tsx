'use client';
/**
 * TELA-216 (spec 0032, seção 17): a cor primária e o texto de boas-vindas do
 * portal. Cor vazia herda a da instalação; o contraste abaixo de 4,5 prende
 * o salvar, e o banco confere de novo (`public.salvar_identidade_do_portal`).
 * Só o tema claro usa a cor: no escuro, o portal fica com as cores do
 * sistema (RF-CA26).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarIdentidadeDoPortal } from '@/app/_acoes/administracao-catalogo';
import { corDoPortal } from '@/lib/dominio/catalogo/marca';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';
import { CampoDaCor, PreviaDaMarca, situacaoDaCor } from './cor-da-marca';

export type IdentidadeNaTela = {
  id: number; nome: string; cor: string | null; texto: string | null; atualizadoEm: string; corDaInstalacao: string;
};

const LIMITE_DO_TEXTO = 1000;

export function FormularioDaIdentidade({ portal, volta }: { portal: IdentidadeNaTela; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [cor, setCor] = useState(portal.cor ?? '');
  const [texto, setTexto] = useState(portal.texto ?? '');
  const situacao = situacaoDaCor(cor);
  const efetiva = situacao.cor ?? (cor.trim() === '' ? corDoPortal(null, portal.corDaInstalacao) : null);
  const textoLongo = texto.length > LIMITE_DO_TEXTO;

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente) return;
    if (situacao.problema || textoLongo) {
      document.getElementById(situacao.problema ? 'identidade-cor' : 'identidade-texto')?.focus();
      return;
    }
    const fd = new FormData();
    fd.set('id', String(portal.id));
    fd.set('atualizadoEm', portal.atualizadoEm);
    fd.set('cor', cor);
    fd.set('texto', texto);
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarIdentidadeDoPortal(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: 'Identidade visual salva.' });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <form className="cartao cartao-p flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
          <h2 className="t-titulo-4">Cor</h2>
          <CampoDaCor id="identidade-cor" rotulo="Cor primária" valor={cor} aoMudar={setCor}
            ajuda={`Usada nos botões principais do portal, só no tema claro. Em branco, herda a da instalação (${portal.corDaInstalacao}).`} />
          {cor.trim() !== '' ? (
            <div><Botao tipo="secundario" onClick={() => setCor('')}>Usar a cor da instalação</Botao></div>
          ) : null}
          <h2 className="t-titulo-4">Texto</h2>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="identidade-texto">Texto de boas-vindas</label>
            <textarea id="identidade-texto" className="controle" rows={4} value={texto} aria-invalid={textoLongo}
              aria-describedby="identidade-texto-ajuda" onChange={(e) => setTexto(e.target.value)} />
            <p id="identidade-texto-ajuda" className={textoLongo ? 'erro-campo' : 'ajuda'}>
              {`${texto.length.toLocaleString('pt-BR')} de 1.000 caracteres. Aparece abaixo do título do início do portal.`}
            </p>
          </div>
          <div className="botoes">
            <Botao type="submit" carregando={pendente} desabilitado={Boolean(situacao.problema) || textoLongo}>Salvar alterações</Botao>
          </div>
        </form>
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="previa-titulo">
          <h2 id="previa-titulo" className="t-titulo-4">Pré-visualização</h2>
          <p className="ajuda">Tema claro. No tema escuro, o portal fica com as cores do sistema, que garantem o contraste.</p>
          <PreviaDaMarca cor={efetiva} titulo={portal.nome}>
            <p className="t-corpo-m whitespace-pre-line">{texto.trim() || 'Como podemos ajudar?'}</p>
          </PreviaDaMarca>
        </section>
      </div>
    </>
  );
}
