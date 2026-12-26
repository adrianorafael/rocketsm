'use client';
/**
 * TELA-221 (spec 0033, RF-PS12): a matriz de impacto e urgência. Abre em
 * leitura; "Editar" troca as nove células por seletores. Grava a matriz
 * inteira com a trava pelo hash; o aviso diz que só os cálculos depois da
 * gravação usam a matriz nova.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { definirMatrizPrioridade } from '@/app/_acoes/configuracao';
import type { CelulaDaMatriz } from '@/lib/dominio/configuracao/matriz';
import { IMPACTOS, PRIORIDADES, URGENCIAS } from '@/lib/dominio/registros/prioridade';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

const ROTULOS_DO_IMPACTO: Record<string, string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };
const ROTULOS_DA_URGENCIA: Record<string, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

export function MatrizDePrioridade({ celulas, hash, volta }: { celulas: CelulaDaMatriz[]; hash: string; volta: string }) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [rascunho, setRascunho] = useState<CelulaDaMatriz[]>(celulas);
  const [pendente, iniciar] = useTransition();
  const valor = (lista: CelulaDaMatriz[], impacto: string, urgencia: string) =>
    lista.find((c) => c.impacto === impacto && c.urgencia === urgencia)?.prioridade ?? '';

  function mudar(impacto: string, urgencia: string, prioridade: string) {
    setRascunho((r) => r.map((c) => (c.impacto === impacto && c.urgencia === urgencia ? { ...c, prioridade: prioridade as CelulaDaMatriz['prioridade'] } : c)));
  }

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData();
    fd.set('celulas', JSON.stringify(rascunho));
    fd.set('hash', hash);
    setMensagem(null);
    iniciar(async () => {
      const r = await definirMatrizPrioridade(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setEditando(false);
      setMensagem({ tom: 'sucesso', texto: r.valor.alteradas === 0 ? 'Nenhuma célula mudou.' : `Matriz gravada: ${r.valor.alteradas} ${r.valor.alteradas === 1 ? 'célula mudou' : 'células mudaram'}.` });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <p className="cartao cartao-p t-corpo-m">A matriz vale para os cálculos feitos depois da gravação. Registros existentes mantêm a prioridade que já têm.</p>
      <form className="flex flex-col gap-4" noValidate onSubmit={enviar}>
        <table className="tabela-adm">
          <caption className="visualmente-oculto">Prioridade por impacto e urgência</caption>
          <thead>
            <tr>
              <th scope="col">Impacto</th>
              {URGENCIAS.map((u) => <th key={u} scope="col">{`Urgência ${ROTULOS_DA_URGENCIA[u]?.toLowerCase()}`}</th>)}
            </tr>
          </thead>
          <tbody>
            {IMPACTOS.map((i) => (
              <tr key={i}>
                <th scope="row">{ROTULOS_DO_IMPACTO[i]}</th>
                {URGENCIAS.map((u) => (
                  <td key={u}>
                    <span className="rotulo-celula">{`Urgência ${ROTULOS_DA_URGENCIA[u]?.toLowerCase()}:`}</span>
                    {editando ? (
                      <select
                        className="controle" aria-label={`Impacto ${ROTULOS_DO_IMPACTO[i]?.toLowerCase()}, urgência ${ROTULOS_DA_URGENCIA[u]?.toLowerCase()}`}
                        value={valor(rascunho, i, u)} onChange={(e) => mudar(i, u, e.target.value)}
                      >
                        {PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    ) : valor(celulas, i, u)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="botoes">
          {editando ? (
            <>
              <Botao onClick={() => { setEditando(false); setRascunho(celulas); }}>Cancelar</Botao>
              <Botao tipo="primario" type="submit" carregando={pendente}>Salvar matriz</Botao>
            </>
          ) : <Botao onClick={() => { setRascunho(celulas); setEditando(true); }}>Editar</Botao>}
        </div>
      </form>
    </>
  );
}
