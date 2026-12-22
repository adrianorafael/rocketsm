'use client';
/**
 * "Restaurar versão N" (spec 0029, RF-CO14): a versão passa a valer na hora.
 * Em artigo público, a confirmação da RN-723 com os portais e a visibilidade
 * que a versão tinha.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { restaurarVersaoDoArtigo } from '@/app/_acoes/conhecimento';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { ROTULOS_DAS_VISIBILIDADES } from '@/lib/dominio/conhecimento/telas';
import type { Visibilidade } from '@/lib/dominio/conhecimento/tipos';
import { rota } from '@/lib/rotas';

export function RestaurarVersao({ numero, versao, numeroVersao, publico, portais, visibilidadeDaVersao, temRascunho }: {
  numero: string; versao: number; numeroVersao: number; publico: boolean; portais: string[]; visibilidadeDaVersao: Visibilidade; temRascunho: boolean;
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [confirmado, setConfirmado] = useState(false);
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
      fd.set('numeroVersao', String(numeroVersao));
      const r = await restaurarVersaoDoArtigo(null, fd);
      setAberto(false);
      if (!r.ok) { setFalha(r.mensagem); return; }
      router.push(rota('conhecimento.artigo', { numero }));
      router.refresh();
    } catch {
      setFalha(M.falhaDoBanco);
    } finally {
      emAndamento.current = false;
      setOcupado(false);
    }
  }

  const travado = publico && !confirmado;
  return (
    <div className="flex flex-col items-start gap-2">
      <Botao onClick={() => { setConfirmado(false); setAberto(true); }}>{`Restaurar versão ${numeroVersao}`}</Botao>
      {falha ? <Faixa tom="critico">{falha}</Faixa> : null}
      <Dialogo aberto={aberto} titulo={`Restaurar a versão ${numeroVersao}`} aoFechar={() => setAberto(false)}>
        <p className="t-corpo-m">
          {`A versão ${numeroVersao} passa a valer agora.${temRascunho ? ' O rascunho pendente continua; publicá-lo depois substitui o que você restaurou.' : ''}`}
        </p>
        {publico ? (
          <>
            <p className="t-corpo-m">{`Visibilidade que a versão ${numeroVersao} tinha: ${ROTULOS_DAS_VISIBILIDADES[visibilidadeDaVersao]}.`}</p>
            <label className="opcao">
              <input type="checkbox" checked={confirmado} onChange={(e) => setConfirmado(e.target.checked)} />
              {M.confirmacaoDePublico(portais)}
            </label>
          </>
        ) : null}
        <div className="botoes">
          <Botao onClick={() => setAberto(false)}>Voltar</Botao>
          <Botao tipo="primario" carregando={ocupado} desabilitado={travado} onClick={() => { if (!travado) void restaurar(); }}>Restaurar</Botao>
        </div>
      </Dialogo>
    </div>
  );
}
