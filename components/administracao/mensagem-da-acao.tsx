'use client';
/**
 * O resultado de uma ação da administração numa `Faixa` (spec 0021,
 * RF-D14 e RF-D20): sucesso, recusa do domínio ou a mensagem da
 * reautenticação; sem fator verificado, com o link para o cadastro e a volta.
 *
 * Anúncio (revisão R020B-10): uma região viva inserida já com o texto nem
 * sempre é lida, e a troca por outra faixa do mesmo tom reusa o nó. Por isso
 * as duas regiões (`alert` para o crítico, `status` para os outros) ficam
 * sempre montadas, escondidas, e só o texto muda; a cada mensagem nova o
 * texto é limpo e escrito de novo, para a mesma frase repetida ser lida. A
 * faixa visível não é região viva (`viva={false}`).
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { comVoltar, rota } from '@/lib/rotas';
import { Faixa } from '@/components/ui/faixa';

export type Mensagem = { tom: 'sucesso' | 'critico' | 'alerta'; texto: string; semFator?: boolean };

export function MensagemDaAcao({ mensagem, volta }: { mensagem: Mensagem | null; volta: string }) {
  const [anuncio, setAnuncio] = useState<Mensagem | null>(null);
  useEffect(() => {
    const limpar = setTimeout(() => setAnuncio(null), 0);
    const escrever = mensagem ? setTimeout(() => setAnuncio(mensagem), 100) : undefined;
    return () => { clearTimeout(limpar); clearTimeout(escrever); };
  }, [mensagem]);
  return (
    <>
      <p className="visualmente-oculto" role="alert">{anuncio?.tom === 'critico' ? anuncio.texto : ''}</p>
      <p className="visualmente-oculto" role="status">{anuncio && anuncio.tom !== 'critico' ? anuncio.texto : ''}</p>
      {mensagem ? <FaixaDaMensagem mensagem={mensagem} volta={volta} /> : null}
    </>
  );
}

function FaixaDaMensagem({ mensagem, volta }: { mensagem: Mensagem; volta: string }) {
  return (
    <Faixa
      viva={false}
      tom={mensagem.tom}
      acao={mensagem.semFator ? (
        <Link className="link-acesso" href={comVoltar(rota('configurar-segundo-fator'), volta)}>Cadastrar a verificação em duas etapas</Link>
      ) : undefined}
    >
      {mensagem.texto}
    </Faixa>
  );
}

/** Mensagem de uma recusa: a da reautenticação sem fator leva o link; `mais_de_um` e `recente` são alerta. */
export function mensagemDaRecusa(e: { mensagem: string; reautenticacao?: string }): Mensagem {
  if (e.reautenticacao === 'sem_fator') return { tom: 'alerta', texto: e.mensagem, semFator: true };
  if (e.reautenticacao === 'recente' || e.reautenticacao === 'mais_de_um') return { tom: 'alerta', texto: e.mensagem };
  return { tom: 'critico', texto: e.mensagem };
}
