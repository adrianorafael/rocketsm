'use client';
/**
 * TELA-222, motivos de espera (spec 0033, RF-PS13): rótulo, "Pausa o SLA" e
 * ativo, um cartão por motivo, com a trava de cada linha. Mudar a pausa vale
 * para esperas novas; a espera em curso segue até o registro sair dela
 * (RF-PS14).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarMotivoEspera } from '@/app/_acoes/configuracao';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type MotivoNaTela = { codigo: string; rotulo: string; pausaSla: boolean; ativo: boolean; atualizadoEm: string };

export function MotivosDeEspera({ motivos, volta }: { motivos: MotivoNaTela[]; volta: string }) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [pendente, iniciar] = useTransition();

  function enviar(e: FormEvent<HTMLFormElement>, rotulo: string) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarMotivoEspera(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: `Motivo "${rotulo}" gravado.` });
      router.refresh();
    });
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="motivos">
      <h2 id="motivos" className="t-titulo-4">Motivos de espera</h2>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <p className="t-corpo-m">{'Mudar "Pausa o SLA" vale para as esperas que começarem depois. Quem já está em espera continua como está até sair dela.'}</p>
      <ul className="flex flex-col gap-3">
        {motivos.map((m) => (
          <li key={m.codigo}>
            <form className="cartao cartao-p flex flex-col gap-3" noValidate onSubmit={(e) => enviar(e, m.rotulo)}>
              <input type="hidden" name="codigo" value={m.codigo} />
              <input type="hidden" name="atualizadoEm" value={m.atualizadoEm} />
              <div className="campo">
                <label className="campo-rotulo" htmlFor={`motivo-${m.codigo}`}>{`Rótulo (${m.codigo})`}</label>
                <input id={`motivo-${m.codigo}`} name="rotulo" className="controle" maxLength={60} defaultValue={m.rotulo} />
              </div>
              <label className="opcao"><input type="checkbox" name="pausaSla" value="true" defaultChecked={m.pausaSla} />Pausa o SLA</label>
              <label className="opcao"><input type="checkbox" name="ativo" value="true" defaultChecked={m.ativo} />Ativo</label>
              <div className="botoes"><Botao type="submit" carregando={pendente}>Salvar<span className="visualmente-oculto">{` ${m.rotulo}`}</span></Botao></div>
            </form>
          </li>
        ))}
      </ul>
    </section>
  );
}
