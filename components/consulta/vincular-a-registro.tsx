'use client';
/** "Vincular a registro" (spec 0029, RF-CO13): o número e a marca "usado na resolução". */
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useState } from 'react';
import { vincularArtigoPorNumero } from '@/app/_acoes/conhecimento';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export function VincularARegistro({ numero }: { numero: string }) {
  const router = useRouter();
  const [registro, setRegistro] = useState('');
  const [usado, setUsado] = useState(false);
  const [estado, despachar, pendente] = useActionState(async (anterior: unknown, fd: FormData) => {
    const r = await vincularArtigoPorNumero(anterior, fd);
    if (r.ok) {
      setRegistro('');
      setUsado(false);
      router.refresh();
    }
    return r;
  }, null);

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (pendente) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => despachar(fd));
      }}
    >
      <input type="hidden" name="numero" value={numero} />
      <label className="campo">
        <span className="campo-rotulo">Número do registro</span>
        <input className="controle" name="registro" value={registro} maxLength={40} required onChange={(e) => setRegistro(e.target.value)} />
      </label>
      <label className="opcao">
        <input type="checkbox" name="usadoNaResolucao" value="true" checked={usado} onChange={(e) => setUsado(e.target.checked)} />
        Usado na resolução
      </label>
      <Botao type="submit" carregando={pendente}>Vincular a registro</Botao>
      {estado && !estado.ok ? <Faixa tom="critico">{estado.mensagem}</Faixa> : null}
      {estado?.ok ? <Faixa tom="sucesso">Registro vinculado.</Faixa> : null}
    </form>
  );
}
