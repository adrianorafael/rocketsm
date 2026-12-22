'use client';
/**
 * Envio das ações das telas de problema (spec 0027): chama a Server Action,
 * mostra a recusa (nunca a mensagem do banco) e, no conflito de versão, a
 * frase própria com "Atualizar". Depois de aceita, avisa e relê.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { Mensagem } from '@/components/administracao/mensagem-da-acao';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export type Recusa = { mensagem: string; conflito: boolean; campos: Partial<Record<string, string>> };

export function useEnvio(avisar: (m: Mensagem | null) => void) {
  const router = useRouter();
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [pendente, iniciar] = useTransition();
  function enviar<T>(acao: () => Promise<EstadoDaAcaoDeRegistro<T>>, aceita: (valor: T) => Mensagem | string) {
    if (pendente) return;
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) {
        const conflito = r.codigo === 'conflito_de_versao';
        setRecusa({ mensagem: conflito ? M.conflitoDeVersao : r.mensagem, conflito, campos: r.campos ?? {} });
        return;
      }
      setRecusa(null);
      const m = aceita(r.valor);
      avisar(typeof m === 'string' ? { tom: 'sucesso', texto: m } : m);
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
