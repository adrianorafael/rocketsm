'use client';
/** "Copiar e-mail" de quem não é administrador (spec 0029, RF-CO19; D-07). */
import { useState } from 'react';
import { Botao } from '@/components/ui/botao';
import { MENSAGENS_DA_BUSCA } from '@/lib/dominio/busca/busca';

export function CopiarEmail({ nome, email }: { nome: string; email: string }) {
  const [aviso, setAviso] = useState('');
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Botao
        tipo="secundario"
        onClick={() => {
          setAviso('');
          navigator.clipboard.writeText(email)
            .then(() => setAviso(MENSAGENS_DA_BUSCA.copiado), () => setAviso(MENSAGENS_DA_BUSCA.naoCopiado));
        }}
      >
        Copiar e-mail<span className="visualmente-oculto"> de {nome}</span>
      </Botao>
      <span className="t-legenda text-texto-secundario" role="status">{aviso}</span>
    </span>
  );
}
