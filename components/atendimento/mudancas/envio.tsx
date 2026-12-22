'use client';
/**
 * Envio das ações da TELA-108 (spec 0026): chama a Server Action, mostra a
 * recusa no diálogo (nunca a mensagem do banco), e, no conflito de versão,
 * a frase do RF-MU29 com "Atualizar". Depois de aceita, avisa e relê.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { Mensagem } from '@/components/administracao/mensagem-da-acao';
import type { CodigoDeErro } from '@/lib/dominio/erros';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export type EstadoDaTela =
  | { ok: true }
  | { ok: false; codigo: CodigoDeErro | 'falha_de_dependencia'; mensagem: string; campos?: Partial<Record<string, string>> };

export type Recusa = { mensagem: string; conflito: boolean; campos: Partial<Record<string, string>> };

export function useEnvioDaMudanca(avisar: (m: Mensagem | null) => void) {
  const router = useRouter();
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [pendente, iniciar] = useTransition();
  function enviar(acao: () => Promise<EstadoDaTela>, sucesso: string, depois?: () => void) {
    if (pendente) return;
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) {
        const conflito = r.codigo === 'conflito_de_versao';
        setRecusa({ mensagem: conflito ? M.conflitoDeVersao : r.mensagem, conflito, campos: r.campos ?? {} });
        return;
      }
      setRecusa(null);
      avisar({ tom: 'sucesso', texto: sucesso });
      depois?.();
      router.refresh();
    });
  }
  return { recusa, limpar: () => setRecusa(null), pendente, enviar };
}

export function FaixaDaRecusa({ recusa, aoAtualizar }: { recusa: Recusa | null; aoAtualizar?: () => void }) {
  const router = useRouter();
  if (!recusa) return null;
  const detalhes = Object.values(recusa.campos).filter(Boolean);
  return (
    <Faixa tom="critico" acao={recusa.conflito ? <Botao onClick={() => { aoAtualizar?.(); router.refresh(); }}>Atualizar</Botao> : undefined}>
      {recusa.mensagem}{detalhes.length > 0 ? ` ${detalhes.join(' ')}` : ''}
    </Faixa>
  );
}
