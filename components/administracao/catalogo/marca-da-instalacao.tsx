'use client';
/**
 * TELA-217 (spec 0032, seção 17): a cor primária da instalação, herdada por
 * todo portal sem cor própria. Vazia volta à de fábrica (`COR_DE_FABRICA`), com a
 * qual o portal fica com as cores do sistema. O nome da empresa e o
 * encarregado têm um só escritor, a identificação (spec 0034): a tela só
 * leva até ela.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarMarcaDaInstalacao } from '@/app/_acoes/administracao-catalogo';
import { COR_DE_FABRICA } from '@/lib/dominio/catalogo/marca';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';
import { CampoDaCor, PreviaDaMarca, situacaoDaCor } from './cor-da-marca';

export function FormularioDaMarca({ cor: corLida, atualizadoEm, volta }: { cor: string; atualizadoEm: string; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [cor, setCor] = useState(corLida === COR_DE_FABRICA ? '' : corLida);
  const situacao = situacaoDaCor(cor);

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente) return;
    if (situacao.problema) { document.getElementById('marca-cor')?.focus(); return; }
    const fd = new FormData();
    fd.set('atualizadoEm', atualizadoEm);
    fd.set('cor', cor);
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarMarcaDaInstalacao(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: 'Marca salva.' });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <form className="cartao cartao-p flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
            <h2 className="t-titulo-4">Cor</h2>
            <CampoDaCor id="marca-cor" rotulo="Cor primária" valor={cor} aoMudar={setCor}
              ajuda="Usada nos botões principais dos portais sem cor própria, só no tema claro. Em branco, os portais ficam com as cores do sistema." />
            <div className="botoes">
              <Botao type="submit" carregando={pendente} desabilitado={Boolean(situacao.problema)}>Salvar alterações</Botao>
            </div>
          </form>
          <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="marca-identificacao">
            <h2 id="marca-identificacao" className="t-titulo-4">Nome da empresa e encarregado</h2>
            <p className="t-corpo-m">
              {'O nome da empresa e o encarregado de dados ficam na identificação da instalação, que também aparece na política de privacidade.'}
            </p>
            <p><Link className="link inline-flex items-center min-h-(--layout-alvo-toque-minimo)" href={rota('administracao.privacidade')}>Abrir a identificação da instalação</Link></p>
          </section>
        </div>
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="previa-marca-titulo">
          <h2 id="previa-marca-titulo" className="t-titulo-4">Pré-visualização</h2>
          <p className="ajuda">Tema claro. No tema escuro, os portais ficam com as cores do sistema.</p>
          <PreviaDaMarca cor={situacao.cor} titulo="Portal sem cor própria">
            <p className="t-corpo-m">Como podemos ajudar?</p>
          </PreviaDaMarca>
        </section>
      </div>
    </>
  );
}
