'use client';
/**
 * TELA-118, passo do formulário (spec 0028, RF-RA29 e RA31): os mesmos campos
 * da TELA-014, o beneficiário quando o item aceita e o comentário. A chave de
 * idempotência nasce uma vez por formulário (RN-079). Envio por `onSubmit`
 * para o React não limpar o que a pessoa digitou quando o servidor recusa.
 */
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { buscarPessoasParaPedido, enviarPedidoEmNome } from '@/app/_acoes/pedido-em-nome';
import { ComboboxDePessoa, exigirEscolha } from '@/components/administracao/combobox-de-pessoa';
import { Campo, offsetAgora, valoresDe } from '@/components/portal/formulario-do-item';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import type { Respostas } from '@/lib/dominio/catalogo/formulario';
import { AVISO_INFORMACAO_NAO_COLETADA, camposNaoColetadosAgora, respostasDoFormulario, variaveisVisiveis } from '@/lib/dominio/portal/formulario';
import type { FormularioEmNome } from '@/lib/dominio/requisicoes/em-nome';
import { rota } from '@/lib/rotas';

type Props = { formulario: FormularioEmNome; solicitante: string; solicitanteNome: string; portalId: number };

export function FormularioDePedidoEmNome({ formulario, solicitante, solicitanteNome, portalId }: Props) {
  const { definicao } = formulario;
  const formRef = useRef<HTMLFormElement>(null);
  const resultadoRef = useRef<HTMLDivElement>(null);
  const [estado, despachar, pendente] = useActionState(enviarPedidoEmNome, null);
  const [respostas, setRespostas] = useState<Respostas>({});
  const [chave] = useState(() => crypto.randomUUID());
  const [barrado, setBarrado] = useState<string | null>(null);
  const visiveis = variaveisVisiveis(definicao, respostas);

  useEffect(() => {
    if (!estado) return;
    const primeiro = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (primeiro ?? resultadoRef.current)?.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (pendente || exigirEscolha(form)) return;
    const atuais = respostasDoFormulario(definicao, valoresDe(form, definicao), offsetAgora());
    if (camposNaoColetadosAgora(definicao, atuais).length > 0) {
      setBarrado(AVISO_INFORMACAO_NAO_COLETADA);
      return;
    }
    setBarrado(null);
    const original = new FormData(form);
    const fd = new FormData();
    fd.set('solicitanteId', solicitante);
    fd.set('beneficiarioId', String(original.get('beneficiarioId') ?? ''));
    fd.set('portalId', String(portalId));
    fd.set('itemId', String(formulario.id));
    fd.set('respostas', JSON.stringify(atuais));
    fd.set('comentario', String(original.get('comentario-do-pedido') ?? ''));
    fd.set('chave', chave);
    startTransition(() => despachar(fd));
  }

  if (estado?.ok) {
    return (
      <div ref={resultadoRef} tabIndex={-1} className="cartao flex flex-col gap-3 p-6">
        <h2 className="t-titulo-3">Pedido aberto</h2>
        <p className="t-corpo-m">{`Pedido ${estado.pedido.requisicao}, item ${estado.pedido.itens.join(', ')}.`}</p>
        <p className="t-corpo-m">{estado.pedido.repetido ? 'Este pedido já tinha sido enviado.' : 'O solicitante foi avisado.'}</p>
        <ul className="flex flex-wrap gap-4">
          {estado.pedido.itens.map((numero) => (
            <li key={numero}><Link className="link" href={rota('requisicao', { numero })}>{`Abrir ${numero}`}</Link></li>
          ))}
          <li><Link className="link" href={rota('pedido.registrar')}>Novo pedido</Link></li>
        </ul>
      </div>
    );
  }

  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};
  const mensagem = barrado ?? (estado && !estado.ok ? estado.mensagem : null);
  return (
    <>
      {mensagem ? (
        <div ref={resultadoRef} tabIndex={-1}>
          <Faixa tom={barrado ? 'alerta' : 'critico'}>{mensagem}</Faixa>
        </div>
      ) : null}
      <form
        ref={formRef} className="cartao flex flex-col gap-6 p-6" aria-labelledby="pedido-titulo" noValidate onSubmit={aoEnviar}
        onChange={() => { if (formRef.current) setRespostas(respostasDoFormulario(definicao, valoresDe(formRef.current, definicao), offsetAgora())); }}
      >
        <div className="flex flex-col gap-2">
          <h2 id="pedido-titulo" className="t-titulo-3">{formulario.nome}</h2>
          <p className="t-corpo-m text-texto-secundario">{`Pedido em nome de ${solicitanteNome}. Todos os campos são obrigatórios, exceto os marcados como opcional.`}</p>
        </div>
        {formulario.aceitaOutraPessoa ? (
          <div className="flex flex-col gap-1">
            <ComboboxDePessoa rotulo="Para quem é o item (opcional)" nome="beneficiarioId" inicial={null} buscar={buscarPessoasParaPedido} />
            <p className="ajuda">{`Sem escolha, o item é para ${solicitanteNome}.`}</p>
          </div>
        ) : null}
        {definicao.filter((v) => visiveis.has(v.nome_tecnico)).map((v) => (
          <Campo key={v.nome_tecnico} v={v} respostas={respostas} erro={campos[v.nome_tecnico]} />
        ))}
        <div className="campo">
          <label className="campo-rotulo" htmlFor="comentario-do-pedido">Comentário (opcional)</label>
          <textarea id="comentario-do-pedido" name="comentario-do-pedido" className="controle" rows={3} maxLength={2000} />
        </div>
        <div className="flex flex-wrap gap-3 pilha-estreita">
          <Botao tipo="primario" type="submit" carregando={pendente}>{pendente ? 'Abrindo o pedido' : 'Abrir o pedido'}</Botao>
        </div>
      </form>
    </>
  );
}
