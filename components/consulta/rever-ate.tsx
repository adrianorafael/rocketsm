'use client';
/**
 * Data de rever do artigo (spec 0035, RF-BC05): quem edita escolhe o dia em
 * que alguém confirma que o texto continua certo; vazio tira a data.
 */
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { definirReverAteDoArtigo } from '@/app/_acoes/conhecimento';
import { Botao } from '@/components/ui/botao';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';

export function ReverAte({ numero, inicial }: { numero: string; inicial: string | null }) {
  const id = useId();
  const router = useRouter();
  const [data, setData] = useState(inicial ?? '');
  const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const fd = new FormData();
      fd.set('numero', numero);
      fd.set('data', data);
      const r = await definirReverAteDoArtigo(null, fd);
      if (!r.ok) { setMensagem({ erro: true, texto: r.mensagem }); return; }
      setMensagem({ erro: false, texto: data ? 'Data de rever salva.' : 'Data de rever retirada.' });
      router.refresh();
    } catch {
      setMensagem({ erro: true, texto: M.falhaDoBanco });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void salvar(e)}>
      <label className="campo" htmlFor={`${id}-data`}>
        <span className="campo-rotulo">Rever até</span>
        <input id={`${id}-data`} className="controle" type="date" value={data} onChange={(e) => setData(e.target.value)}
          aria-describedby={`${id}-ajuda`} />
        <span id={`${id}-ajuda`} className="ajuda">Até três anos. Passada a data, o artigo aparece em &quot;A rever&quot;.</span>
      </label>
      <Botao type="submit" carregando={ocupado}>Salvar data</Botao>
      <p aria-live="polite" className={mensagem?.erro ? 'erro-campo w-full' : 't-corpo-m text-texto-secundario w-full'}>{mensagem?.texto ?? ''}</p>
    </form>
  );
}
