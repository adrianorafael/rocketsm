'use client';
/**
 * "Janela e conflitos" (spec 0026, RF-MU08): chama a conferência quando a
 * janela e o serviço estão preenchidos, descarta a resposta atrasada e
 * anuncia numa região viva sempre montada (só quando o texto muda). Conflito
 * e congelamento não impedem o rascunho.
 */
import Link from 'next/link';
import { useCallback, useRef, useState } from 'react';
import { conferirJanela } from '@/app/_acoes/mudancas';
import type { ConferenciaDaJanela } from '@/lib/dados/mudancas';
import { instanteDeBrasilia, periodoCurto, textoDoCongelamento, textoDosConflitosOcultos } from '@/lib/dominio/mudancas/tela';
import { MENSAGENS_DE_MUDANCA as M } from '@/lib/dominio/mudancas/mensagens';
import { rota } from '@/lib/rotas';

export const CONFERENCIA_INDISPONIVEL = 'Não foi possível conferir a janela agora. A conferência é feita de novo ao avançar.';

export type PedidoDeConferenciaDaTela = { servicos: number[]; inicio: string; fim: string; tarefaId?: number };

export type EstadoDaConferencia = { situacao: 'vazia' } | { situacao: 'ok'; resultado: ConferenciaDaJanela } | { situacao: 'falha'; mensagem: string };

export function temConflito(e: EstadoDaConferencia): boolean {
  return e.situacao === 'ok' && (e.resultado.conflitos.length > 0 || e.resultado.conflitos_ocultos > 0);
}

/** `inicio` e `fim` são os valores dos campos `datetime-local`, em Brasília. */
export function useConferenciaDaJanela() {
  const [estado, setEstado] = useState<EstadoDaConferencia>({ situacao: 'vazia' });
  const vez = useRef(0);
  const conferir = useCallback(async ({ servicos, inicio, fim, tarefaId }: PedidoDeConferenciaDaTela) => {
    const i = instanteDeBrasilia(inicio);
    const f = instanteDeBrasilia(fim);
    const meu = ++vez.current;
    if (servicos.length === 0 || !i || !f || f <= i) {
      setEstado({ situacao: 'vazia' });
      return;
    }
    let r: Awaited<ReturnType<typeof conferirJanela>> | null = null;
    try {
      r = await conferirJanela({ servicos, inicio: i, fim: f, tarefaId: tarefaId ?? null });
    } catch {
      r = null;
    }
    if (meu !== vez.current) return;
    if (r?.ok) setEstado({ situacao: 'ok', resultado: r.valor });
    else setEstado({ situacao: 'falha', mensagem: r?.mensagem === M.limiteDaConferencia ? M.limiteDaConferencia : CONFERENCIA_INDISPONIVEL });
  }, []);
  return { estado, conferir };
}

export function PainelDaConferencia({ estado }: { estado: EstadoDaConferencia }) {
  return (
    <section className="atd-bloco" aria-label="Janela e conflitos">
      <h2 className="t-titulo-4">Janela e conflitos</h2>
      <div role="status" className="flex flex-col gap-2 t-corpo-m">
        {estado.situacao === 'vazia' ? <p className="text-texto-secundario">Preencha a janela e o serviço para conferir conflitos e congelamentos.</p> : null}
        {estado.situacao === 'falha' ? <p>{estado.mensagem}</p> : null}
        {estado.situacao === 'ok' ? (
          <>
            {estado.resultado.conflitos.length === 0 && estado.resultado.conflitos_ocultos === 0 && estado.resultado.congelamentos.length === 0 ? <p>Sem conflito</p> : null}
            {estado.resultado.conflitos.map((c) => <p key={c.id}>{`Conflito com ${c.numero} ${c.titulo}, ${periodoCurto(c.janela_inicio, c.janela_fim)}`}</p>)}
            {estado.resultado.conflitos_ocultos > 0 ? <p>{textoDosConflitosOcultos(estado.resultado.conflitos_ocultos)}</p> : null}
            {estado.resultado.congelamentos.map((g) => <p key={g.id}>{textoDoCongelamento(g.nome, g.inicio, g.fim)}</p>)}
          </>
        ) : null}
      </div>
      <p><Link className="atd-link" href={rota('mudancas.calendario')}>Ver calendário de mudanças</Link></p>
    </section>
  );
}
