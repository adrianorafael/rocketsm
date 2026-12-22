'use client';
/** Envio das ações da TELA-129 (spec 0027): recusa sem a mensagem do banco, sucesso anunciado e releitura. */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';

export function useEnvioDaConfiguracao() {
  const router = useRouter();
  const [recusa, setRecusa] = useState<{ mensagem: string; campos: Partial<Record<string, string>> } | null>(null);
  const [pendente, iniciar] = useTransition();
  function enviar<T>(acao: () => Promise<EstadoDaAcaoDeRegistro<T>>, depois: () => void) {
    if (pendente) return;
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) {
        setRecusa({ mensagem: r.mensagem, campos: r.campos ?? {} });
        // No conflito, relê: o que foi digitado continua no formulário.
        if (r.codigo === 'conflito_de_versao') router.refresh();
        return;
      }
      setRecusa(null);
      depois();
      router.refresh();
    });
  }
  return { recusa, limpar: () => setRecusa(null), pendente, enviar };
}
