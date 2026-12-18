'use client';
/**
 * O aviso que uma tela deixa para a próxima (spec 0021, RF-D18: "Convite
 * enviado para <nome>." ao voltar à lista), guardado na memória do navegador
 * entre as duas rotas, nunca na URL (o nome da pessoa não vai a log nem ao
 * histórico). Lido uma vez e apagado.
 */
import { useEffect, useState } from 'react';
import { Faixa } from '@/components/ui/faixa';

let pendente: string | null = null;

/** Guarda o aviso para a próxima tela que desenhar `AvisoPendente`. */
export function guardarAviso(texto: string): void {
  pendente = texto;
}

export function AvisoPendente() {
  const [texto] = useState<string | null>(() => pendente);
  useEffect(() => {
    pendente = null;
  }, []);
  return texto ? <Faixa tom="sucesso">{texto}</Faixa> : null;
}
