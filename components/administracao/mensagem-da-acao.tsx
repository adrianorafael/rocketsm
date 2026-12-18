'use client';
/**
 * O resultado de uma ação da administração numa `Faixa` (spec 0021,
 * RF-D14 e RF-D20): sucesso, recusa do domínio ou a mensagem da
 * reautenticação; sem fator verificado, com o link para o cadastro e a volta.
 */
import Link from 'next/link';
import { comVoltar, rota } from '@/lib/rotas';
import { Faixa } from '@/components/ui/faixa';

export type Mensagem = { tom: 'sucesso' | 'critico' | 'alerta'; texto: string; semFator?: boolean };

export function MensagemDaAcao({ mensagem, volta }: { mensagem: Mensagem | null; volta: string }) {
  if (!mensagem) return null;
  return (
    <Faixa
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
