'use client';
/** O que as partes da TELA-107 compartilham: o problema, a versão e a mensagem da última ação. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { MensagemDaAcao, type Mensagem } from '@/components/administracao/mensagem-da-acao';
import { ContextoDoEditor } from '@/components/atendimento/contexto-do-editor';
import type { DestinoDaNota } from '@/lib/dominio/atendimento/editor';

export type DadosDoProblema = { id: number; numero: string; versao: number; estado: string; terminal: boolean; aqui: string };

type Valor = { dados: DadosDoProblema; avisar: (m: Mensagem | null) => void };

const Contexto = createContext<Valor | null>(null);

export function useProblema(): Valor {
  const v = useContext(Contexto);
  if (!v) throw new Error('useProblema fora de ProvedorDoProblema');
  return v;
}

export function ProvedorDoProblema({ dados, mensagemInicial, children }: { dados: DadosDoProblema; mensagemInicial: Mensagem | null; children: ReactNode }) {
  const [mensagem, setMensagem] = useState<Mensagem | null>(mensagemInicial);
  const [destino, setDestino] = useState<DestinoDaNota>('privada');
  const [rascunhos, setRascunhos] = useState<Record<DestinoDaNota, string>>({ privada: '', publica: '' });
  return (
    <Contexto.Provider value={{ dados, avisar: setMensagem }}>
      <ContextoDoEditor.Provider value={{
        dados: { id: dados.id, numero: dados.numero, terminal: dados.terminal }, avisar: setMensagem, destino, escolherDestino: setDestino,
        rascunhos, escrever: (d, texto) => setRascunhos((r) => ({ ...r, [d]: texto })),
      }}
      >
        <MensagemDaAcao mensagem={mensagem} volta={dados.aqui} />
        {children}
      </ContextoDoEditor.Provider>
    </Contexto.Provider>
  );
}

/** Os campos comuns das ações com versão. */
export function formularioDoProblema(dados: DadosDoProblema, campos: Record<string, string> = {}): FormData {
  const fd = new FormData();
  fd.set('tarefaId', String(dados.id));
  fd.set('versao', String(dados.versao));
  for (const [k, v] of Object.entries(campos)) fd.set(k, v);
  return fd;
}
