'use client';
/**
 * Ações do cabeçalho do artigo (spec 0029, RF-CO11): "Editar" à vista e, em
 * "Mais ações", duplicar, ver no portal e arquivar (com confirmação). Só
 * aparece o que a pessoa pode.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { arquivarArtigo, duplicarArtigo } from '@/app/_acoes/conhecimento';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { rota } from '@/lib/rotas';

export type AcoesPermitidas = {
  editar: boolean;
  duplicar: boolean;
  arquivar: boolean;
  /** Os portais em que o artigo publicado aparece. */
  noPortal: { nome: string; href: string }[];
};

export function AcoesDoArtigo({ numero, versao, permitidas }: { numero: string; versao: number; permitidas: AcoesPermitidas }) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const emAndamento = useRef(false);

  async function comTrava(passo: () => Promise<void>) {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setOcupado(true);
    setFalha(null);
    try {
      await passo();
    } catch {
      setFalha(M.falhaDoBanco);
    } finally {
      emAndamento.current = false;
      setOcupado(false);
    }
  }

  const duplicar = () => comTrava(async () => {
    const fd = new FormData();
    fd.set('numero', numero);
    const r = await duplicarArtigo(null, fd);
    if (!r.ok) { setFalha(r.mensagem); return; }
    router.push(rota('conhecimento.editar', { numero: r.valor.numero }));
  });

  const arquivar = () => comTrava(async () => {
    const fd = new FormData();
    fd.set('numero', numero);
    fd.set('versao', String(versao));
    const r = await arquivarArtigo(null, fd);
    setConfirmando(false);
    if (!r.ok) { setFalha(r.mensagem); return; }
    router.refresh();
  });

  const temMais = permitidas.duplicar || permitidas.arquivar || permitidas.noPortal.length > 0;
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="acoes">
        {permitidas.editar ? <BotaoLink tipo="primario" href={rota('conhecimento.editar', { numero })}>Editar</BotaoLink> : null}
        {temMais ? (
          <details className="base-menu">
            <summary className="botao botao--secundario"><Icone nome="ellipsis" /><span>Mais ações</span></summary>
            <div>
              {permitidas.duplicar ? <Botao tipo="terciario" carregando={ocupado} onClick={() => void duplicar()}>Duplicar como rascunho</Botao> : null}
              {permitidas.noPortal.map((p) => (
                <BotaoLink key={p.href} tipo="terciario" href={p.href}>{permitidas.noPortal.length === 1 ? 'Ver no portal' : `Ver no portal ${p.nome}`}</BotaoLink>
              ))}
              {permitidas.arquivar ? <Botao tipo="terciario" onClick={() => setConfirmando(true)}>Arquivar</Botao> : null}
            </div>
          </details>
        ) : null}
      </div>
      {falha ? <Faixa tom="critico">{falha}</Faixa> : null}
      <Dialogo aberto={confirmando} titulo="Arquivar o artigo" aoFechar={() => setConfirmando(false)}>
        <p className="t-corpo-m">O artigo sai da busca, do portal e das sugestões. Arquivar não pode ser desfeito; para reaproveitar o texto, duplique como rascunho.</p>
        <div className="botoes">
          <Botao onClick={() => setConfirmando(false)}>Voltar</Botao>
          <Botao tipo="critico" carregando={ocupado} onClick={() => void arquivar()}>Arquivar</Botao>
        </div>
      </Dialogo>
    </div>
  );
}
