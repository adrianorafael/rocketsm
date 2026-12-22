'use client';
/**
 * O que o editor de nota precisa de quem o hospeda (TELA-106 e, desde a spec
 * 0026, a TELA-108): o registro, o destino escolhido, o rascunho de cada
 * destino e a mensagem da última ação.
 */
import { createContext, useContext } from 'react';
import type { Mensagem } from '@/components/administracao/mensagem-da-acao';
import type { DestinoDaNota } from '@/lib/dominio/atendimento/editor';

export type ValorDoEditor = {
  dados: { id: number; numero: string; terminal: boolean; termo?: 'incidente' | 'item' | 'tarefa' };
  avisar: (m: Mensagem | null) => void;
  destino: DestinoDaNota;
  escolherDestino: (d: DestinoDaNota) => void;
  rascunhos: Record<DestinoDaNota, string>;
  escrever: (d: DestinoDaNota, texto: string) => void;
};

export const ContextoDoEditor = createContext<ValorDoEditor | null>(null);

export function useContextoDoEditor(): ValorDoEditor {
  const v = useContext(ContextoDoEditor);
  if (!v) throw new Error('useContextoDoEditor fora de um provedor');
  return v;
}
