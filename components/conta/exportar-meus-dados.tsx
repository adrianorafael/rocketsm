'use client';
/**
 * "Exportar meus dados" (spec 0030, RF-CP16 a RF-CP18). O conteúdo vira um
 * `Blob` só na memória da página: nunca vai para o endereço, o
 * `localStorage` nem o log. O erro não conta no limite (o banco decide).
 */
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useEffect, useState, type FormEvent } from 'react';
import { exportar } from '@/app/_acoes/meus-dados';
import { MensagemDaAcao } from '@/components/administracao/mensagem-da-acao';
import { Botao } from '@/components/ui/botao';
import { rota } from '@/lib/rotas';

export function ExportarMeusDados({ contador, liberaEm, esgotado }: { contador: string; liberaEm: string | null; esgotado: boolean }) {
  const [estado, enviar, pendente] = useActionState(exportar, null);
  const [arquivo, setArquivo] = useState<{ url: string; nome: string } | null>(null);
  const roteador = useRouter();
  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendente || esgotado) return;
    startTransition(() => enviar(new FormData()));
  };
  useEffect(() => {
    if (!estado?.ok) return;
    const url = URL.createObjectURL(new Blob([estado.valor.conteudo], { type: 'application/json' }));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o endereço do Blob só existe no navegador
    setArquivo({ url, nome: estado.valor.nome });
    roteador.refresh();
    return () => URL.revokeObjectURL(url);
  }, [estado, roteador]);
  const mensagem = pendente ? null
    : estado?.ok ? { tom: 'sucesso' as const, texto: 'Arquivo pronto para baixar.' }
      : estado ? { tom: 'critico' as const, texto: estado.mensagem } : null;
  return (
    <form onSubmit={aoEnviar} aria-label="Exportação">
      <MensagemDaAcao mensagem={mensagem} volta={rota('perfil.meus-dados')} />
      <p className="t-corpo-m">{contador}</p>
      {esgotado && liberaEm ? <p className="ajuda" id="libera-em">{`Uma nova exportação fica disponível em ${liberaEm}.`}</p> : null}
      <p className="visualmente-oculto" role="status">{pendente ? 'Gerando o arquivo.' : ''}</p>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <Botao tipo="primario" type="submit" carregando={pendente} desabilitado={esgotado} aria-describedby={esgotado ? 'libera-em' : undefined}>
          {pendente ? 'Gerando' : 'Exportar meus dados'}
        </Botao>
        {arquivo ? <a className="botao botao--secundario" href={arquivo.url} download={arquivo.nome}><span>{`Baixar ${arquivo.nome}`}</span></a> : null}
      </div>
    </form>
  );
}
