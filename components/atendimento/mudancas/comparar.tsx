'use client';
/**
 * "Comparar" um par de mudanças em conflito (spec 0026, TELA-110, RF-MU32).
 * O par e os textos vêm prontos do servidor; o diálogo não lê nada.
 */
import { useState } from 'react';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';

export type LadoDoPar = { numero: string; titulo: string; janela: string; podeReagendar: boolean };

export function CompararConflito({ a, b, servicos, sobreposicao }: { a: LadoDoPar; b: LadoDoPar; servicos: string; sobreposicao: string }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Botao tipo="secundario" onClick={() => setAberto(true)}>{`Comparar ${a.numero} e ${b.numero}`}</Botao>
      <Dialogo aberto={aberto} titulo="Comparar mudanças em conflito" aoFechar={() => setAberto(false)} folha>
        <p className="t-corpo-m">{sobreposicao}</p>
        <p className="t-corpo-m text-texto-secundario">{`Serviços em comum: ${servicos}`}</p>
        {[a, b].map((l) => (
          <section key={l.numero} className="atd-bloco" aria-label={l.numero}>
            <p className="t-mono-m">{l.numero}</p>
            <p className="t-titulo-4">{l.titulo}</p>
            <p className="t-corpo-m">{l.janela}</p>
            <div className="flex flex-wrap gap-2">
              <BotaoLink href={rota('mudanca', { numero: l.numero })}>{`Abrir ${l.numero}`}</BotaoLink>
              {l.podeReagendar ? <BotaoLink tipo="terciario" href={`${rota('mudanca', { numero: l.numero })}?acao=reagendar`}>{`Reagendar ${l.numero}`}</BotaoLink> : null}
            </div>
          </section>
        ))}
      </Dialogo>
    </>
  );
}
