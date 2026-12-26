'use client';
/** Bloco "Outros dispositivos" da TELA-026 (spec 0030, RF-CP24): usa a ação que já existe. */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { sairDosOutrosDispositivos } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Confirmacao } from './confirmacao';

export function SairDosOutros() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ tom: 'sucesso' | 'critico'; texto: string } | null>(null);

  function confirmar() {
    if (pendente) return;
    iniciar(async () => {
      const r = await sairDosOutrosDispositivos();
      setAberto(false);
      setAviso(r.ok ? { tom: 'sucesso', texto: r.mensagem ?? 'Os outros dispositivos foram desconectados.' } : { tom: 'critico', texto: r.mensagem });
      router.refresh();
    });
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="bloco-dispositivos">
      <h2 className="t-titulo-4" id="bloco-dispositivos">Outros dispositivos</h2>
      <p className="t-corpo-m text-texto-secundario">Encerre a sua conta em todos os lugares, menos neste.</p>
      {aviso ? <Faixa tom={aviso.tom}>{aviso.texto}</Faixa> : null}
      <div><Botao tipo="secundario" onClick={() => { setAviso(null); setAberto(true); }}>Sair dos outros dispositivos</Botao></div>
      <Confirmacao
        aberto={aberto} titulo="Sair dos outros dispositivos?" confirmar="Sair dos outros" carregando={pendente}
        aoVoltar={() => setAberto(false)} aoConfirmar={confirmar}
      >
        <p className="t-corpo-m">A sessão atual continua. Um aparelho já conectado pode levar até o fim da validade do acesso dele para sair.</p>
      </Confirmacao>
    </section>
  );
}
