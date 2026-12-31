'use client';
/**
 * Ações da aba "Histórico" (spec 0035, RF-BC03 e RF-BC04): restaurar uma
 * revisão no rascunho, com confirmação, e conferir os selos.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { conferirSelosDoArtigo, restaurarRevisaoDoArtigo } from '@/app/_acoes/conhecimento';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { textoDosSelos } from '@/lib/dominio/conhecimento/revisoes';

export function RestaurarRevisao({ numero, versao, revisao, publicado }: {
  numero: string; versao: number; revisao: number; publicado: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const emAndamento = useRef(false);

  async function restaurar() {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setOcupado(true);
    setFalha(null);
    try {
      const fd = new FormData();
      fd.set('numero', numero);
      fd.set('versao', String(versao));
      fd.set('revisao', String(revisao));
      const r = await restaurarRevisaoDoArtigo(null, fd);
      setAberto(false);
      if (!r.ok) { setFalha(r.mensagem); return; }
      router.refresh();
    } catch {
      setFalha(M.falhaDoBanco);
    } finally {
      emAndamento.current = false;
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Botao onClick={() => setAberto(true)}>{`Restaurar a revisão ${revisao}`}</Botao>
      {falha ? <Faixa tom="critico">{falha}</Faixa> : null}
      <Dialogo aberto={aberto} titulo={`Restaurar a revisão ${revisao}`} aoFechar={() => setAberto(false)}>
        <p className="t-corpo-m">
          {publicado
            ? `O texto da revisão ${revisao} vira o rascunho da próxima versão. Quem lê continua vendo a versão publicada até você publicar.`
            : `O texto da revisão ${revisao} vira o rascunho. Nada se perde: o texto atual continua no histórico.`}
        </p>
        <div className="flex flex-wrap gap-2 justify-end">
          <Botao onClick={() => setAberto(false)}>Cancelar</Botao>
          <Botao tipo="primario" carregando={ocupado} onClick={() => void restaurar()}>Restaurar</Botao>
        </div>
      </Dialogo>
    </div>
  );
}

export function ConferirSelos({ numero }: { numero: string }) {
  const [resultado, setResultado] = useState<{ tom: 'sucesso' | 'critico'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function conferir() {
    if (ocupado) return;
    setOcupado(true);
    setResultado(null);
    try {
      const fd = new FormData();
      fd.set('numero', numero);
      const r = await conferirSelosDoArtigo(null, fd);
      if (!r.ok) { setResultado({ tom: 'critico', texto: r.mensagem }); return; }
      setResultado({ tom: r.valor.quebrada_em === null ? 'sucesso' : 'critico', texto: textoDosSelos(r.valor) });
    } catch {
      setResultado({ tom: 'critico', texto: M.falhaDoBanco });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Botao carregando={ocupado} onClick={() => void conferir()}>Conferir selos</Botao>
      <div aria-live="polite">{resultado ? <Faixa tom={resultado.tom} viva={false}>{resultado.texto}</Faixa> : null}</div>
    </div>
  );
}
