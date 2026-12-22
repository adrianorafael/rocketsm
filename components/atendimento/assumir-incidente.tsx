'use client';
/**
 * O botão da TELA-115: sem responsável, assume; com outra pessoa, confirma
 * antes (a confirmação vale para quem estava na tela: se mudou, o banco não
 * grava e a página relê).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { assumirPelaTela } from '@/app/_acoes/atendimento';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';

export function AssumirIncidente({ tarefaId, numero, responsavel, podeAssumir }: {
  tarefaId: number; numero: string; responsavel: { id: string; nome: string } | null; podeAssumir: boolean;
}) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [resposta, setResposta] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [pendente, iniciar] = useTransition();

  function assumir(esperado: string | null) {
    if (pendente) return;
    const fd = new FormData();
    fd.set('tarefaId', String(tarefaId));
    fd.set('numero', numero);
    fd.set('esperado', esperado ?? '');
    iniciar(async () => {
      const r = await assumirPelaTela(null, fd).catch(() => null);
      setConfirmando(false);
      setResposta(r ?? { ok: false, mensagem: 'Não foi possível assumir agora. Tente de novo.' });
      router.refresh();
    });
  }

  return (
    <>
      {resposta ? <Faixa tom={resposta.ok ? 'sucesso' : 'critico'}>{resposta.mensagem}</Faixa> : null}
      {podeAssumir && !resposta?.ok ? (
        <div>
          <Botao tipo="primario" carregando={pendente} onClick={() => (responsavel ? setConfirmando(true) : assumir(null))}>Assumir</Botao>
        </div>
      ) : null}
      <Dialogo aberto={confirmando && responsavel !== null} titulo="Assumir de outra pessoa" aoFechar={() => setConfirmando(false)}>
        <p className="t-corpo-m">{A.confirmarTomada(responsavel?.nome ?? '')}</p>
        <div className="flex flex-wrap gap-3">
          <Botao tipo="primario" carregando={pendente} onClick={() => assumir(responsavel?.id ?? null)}>Assumir mesmo assim</Botao>
          <Botao tipo="terciario" onClick={() => setConfirmando(false)}>Voltar</Botao>
        </div>
      </Dialogo>
    </>
  );
}
