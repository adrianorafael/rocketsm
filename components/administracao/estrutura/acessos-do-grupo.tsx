'use client';
/**
 * TELA-207, cartão "Acesso por tipo de registro" (spec 0031, RF-M08): um
 * `fieldset` por tipo com os quatro níveis e o efeito em texto. Só os
 * tipos alterados vão a `definirAcessosGrupo` (CT-M03): mandar os outros
 * desfaria o que outra pessoa gravou neles. Nada alterado não chama nada.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { definirAcessosGrupo } from '@/app/_acoes/administracao';
import {
  acessosAlterados, EFEITOS_DOS_NIVEIS, ROTULOS_DOS_NIVEIS, ROTULOS_DOS_TIPOS_DE_ACESSO,
} from '@/lib/dominio/administracao/estrutura-telas';
import { NIVEIS_DE_ACESSO, TIPOS_DE_ACESSO, type NivelDeAcesso, type TipoDeAcesso } from '@/lib/dominio/administracao/tipos';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export function AcessosDoGrupo({ grupoId, niveis }: { grupoId: number; niveis: Record<TipoDeAcesso, NivelDeAcesso> }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [atuais, setAtuais] = useState(niveis);
  const [lidos, setLidos] = useState(niveis);
  // Nova leitura do servidor (depois de gravar ou de atualizar): recomeça dela. Compara o conteúdo, não a
  // referência: o refresh de outro cartão da página manda um objeto novo com os mesmos níveis.
  if (JSON.stringify(lidos) !== JSON.stringify(niveis)) { setLidos(niveis); setAtuais(niveis); }

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const mudados = acessosAlterados(lidos, atuais);
    if (Object.keys(mudados).length === 0) { setMensagem({ tom: 'alerta', texto: 'Nada a salvar: nenhum nível mudou.' }); return; }
    const fd = new FormData();
    fd.set('grupoId', String(grupoId));
    for (const [tipo, nivel] of Object.entries(mudados)) fd.set(tipo, nivel);
    setMensagem(null);
    iniciar(async () => {
      const r = await definirAcessosGrupo(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: 'Acesso por tipo salvo.' });
      router.refresh();
    });
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="grupo-acessos">
      <h2 id="grupo-acessos" className="t-titulo-4">Acesso por tipo de registro</h2>
      <MensagemDaAcao mensagem={mensagem} volta={rota('administracao.grupo', { grupo: String(grupoId) })} />
      <form className="flex flex-col gap-4" noValidate onSubmit={salvar}>
        {TIPOS_DE_ACESSO.map((tipo) => (
          <fieldset key={tipo} className="flex flex-col gap-1">
            <legend className="t-rotulo-m">{ROTULOS_DOS_TIPOS_DE_ACESSO[tipo]}</legend>
            <div className="flex flex-wrap gap-x-4">
              {NIVEIS_DE_ACESSO.map((n) => (
                <label key={n} className="opcao">
                  <input type="radio" name={`nivel-${tipo}`} value={n} checked={atuais[tipo] === n}
                    onChange={() => setAtuais((a) => ({ ...a, [tipo]: n }))} />
                  {ROTULOS_DOS_NIVEIS[n]}
                </label>
              ))}
            </div>
            <p className="ajuda">{EFEITOS_DOS_NIVEIS[atuais[tipo]]}</p>
          </fieldset>
        ))}
        <div className="botoes"><Botao type="submit" tipo="primario" carregando={pendente}>Salvar acessos</Botao></div>
      </form>
    </section>
  );
}
