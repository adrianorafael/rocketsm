'use client';
/**
 * "Este artigo ajudou?" (spec 0035, RF-BC06), no console e no portal. Uma
 * resposta por pessoa, que muda a qualquer hora; o "não" aceita um
 * comentário que só quem escreve na categoria lê.
 */
import { useId, useRef, useState } from 'react';
import { avaliarArtigo } from '@/app/_acoes/conhecimento';
import { Botao } from '@/components/ui/botao';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { COMENTARIO_DA_AVALIACAO_MAXIMO } from '@/lib/dominio/conhecimento/revisoes';

export function AvaliacaoDoArtigo({ numero, inicial }: { numero: string; inicial: { ajudou: boolean; comentario: string | null } | null }) {
  const id = useId();
  const [ajudou, setAjudou] = useState<boolean | null>(inicial?.ajudou ?? null);
  const [comentario, setComentario] = useState(inicial?.comentario ?? '');
  const [pedindoComentario, setPedindoComentario] = useState(false);
  const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const emAndamento = useRef(false);

  async function enviar(sim: boolean, texto: string | null) {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setOcupado(true);
    setMensagem(null);
    try {
      const fd = new FormData();
      fd.set('numero', numero);
      fd.set('ajudou', sim ? 'sim' : 'nao');
      if (texto) fd.set('comentario', texto);
      const r = await avaliarArtigo(null, fd);
      if (!r.ok) { setMensagem({ erro: true, texto: r.mensagem }); return; }
      setAjudou(sim);
      setPedindoComentario(false);
      setMensagem({ erro: false, texto: sim ? 'Obrigado pela resposta.' : 'Obrigado. Quem escreve o artigo vai ler o seu comentário.' });
    } catch {
      setMensagem({ erro: true, texto: M.falhaDoBanco });
    } finally {
      emAndamento.current = false;
      setOcupado(false);
    }
  }

  return (
    <section className="cartao flex flex-col gap-3 p-4" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`} className="t-titulo-4">Este artigo ajudou?</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${id}-titulo`}>
        <Botao aria-pressed={ajudou === true} carregando={ocupado && !pedindoComentario} onClick={() => void enviar(true, null)}>Sim</Botao>
        <Botao aria-pressed={ajudou === false} onClick={() => { setPedindoComentario(true); setMensagem(null); }}>Não</Botao>
      </div>
      {pedindoComentario ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void enviar(false, comentario.trim() || null); }}>
          <label className="campo">
            <span className="campo-rotulo">O que faltou? (opcional)</span>
            <textarea className="controle" rows={3} value={comentario} onChange={(e) => setComentario(e.target.value)} />
            <span className="ajuda">{`Até ${COMENTARIO_DA_AVALIACAO_MAXIMO.toLocaleString('pt-BR')} caracteres. Só quem escreve o artigo lê.`}</span>
          </label>
          <div><Botao type="submit" tipo="primario" carregando={ocupado}>Enviar</Botao></div>
        </form>
      ) : null}
      <p aria-live="polite" className={mensagem?.erro ? 'erro-campo' : 't-corpo-m text-texto-secundario'}>{mensagem?.texto ?? ''}</p>
    </section>
  );
}
