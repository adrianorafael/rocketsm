'use client';
/** TELA-118, primeiro passo: a pessoa em nome de quem se pede. Vai para o endereço com a escolha. */
import { useRouter } from 'next/navigation';
import { useRef, type FormEvent } from 'react';
import { buscarPessoasParaPedido } from '@/app/_acoes/pedido-em-nome';
import { ComboboxDePessoa, exigirEscolha } from '@/components/administracao/combobox-de-pessoa';
import { Botao } from '@/components/ui/botao';
import { rota } from '@/lib/rotas';

export function EscolhaDoSolicitante() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (exigirEscolha(e.currentTarget)) return;
    const id = String(new FormData(e.currentTarget).get('solicitante') ?? '');
    if (id === '') {
      formRef.current?.querySelector<HTMLInputElement>('input[role="combobox"]')?.focus();
      return;
    }
    router.push(`${rota('pedido.registrar')}?solicitante=${encodeURIComponent(id)}`);
  }

  return (
    <form ref={formRef} className="cartao flex flex-col gap-4 p-6" noValidate onSubmit={aoEnviar}>
      <ComboboxDePessoa rotulo="Solicitante" nome="solicitante" inicial={null} buscar={buscarPessoasParaPedido} />
      <p className="ajuda">Digite pelo menos 3 letras do nome.</p>
      <div className="flex pilha-estreita"><Botao tipo="primario" type="submit">Continuar</Botao></div>
    </form>
  );
}
