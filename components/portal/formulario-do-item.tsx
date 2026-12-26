'use client';
/**
 * Formulário do item (TELA-014, Figma 39:4224 e erro 39:4661; spec 0015,
 * RF-T07). Desenha a definição vigente, avalia a visibilidade pela porta
 * do domínio e chama a ação `acrescentarLinha` da spec 0007 com as
 * respostas em JSON. A validação é a do servidor: os erros por campo
 * voltam em `campos` e aparecem no campo e na faixa.
 *
 * O envio usa `onSubmit` com `startTransition`, e não `<form action>`,
 * porque o React 19 limpa o formulário depois de uma ação de formulário e a
 * pessoa perderia o que digitou quando o servidor recusa
 * (react.dev/reference/react-dom/components/form; `useActionState` conferido
 * em node_modules/next/dist/docs/app/guides/forms.md).
 */
import { useRouter } from 'next/navigation';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { acrescentarLinha } from '@/app/_acoes/catalogo';
import { LIMITES_DO_FORMULARIO, type Definicao, type Respostas, type Variavel } from '@/lib/dominio/catalogo/formulario';
import { contadorDeCaracteres, rotulosComErro, textoDeFaltas } from '@/lib/dominio/portal/apresentacao';
import {
  AVISO_INFORMACAO_NAO_COLETADA, camposNaoColetadosAgora, desenhavel, deslocamento, obrigatoriaAgora, respostasDoFormulario, tipoDaVariavel, variaveisVisiveis, type ValoresDoFormulario,
} from '@/lib/dominio/portal/formulario';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';

type Props = {
  portalId: number;
  itemId: number;
  usuarioId: string;
  nomePessoa: string;
  definicao: Definicao;
  carrinhoHref: string;
  /** "Sobre este serviço", ao lado do formulário; a faixa de erro fica acima dos dois (quadro 39:4661). */
  lateral: ReactNode;
};

export function valoresDe(form: HTMLFormElement, definicao: Definicao): ValoresDoFormulario {
  const fd = new FormData(form);
  const valores: Record<string, string | string[]> = {};
  for (const v of definicao) {
    const todos = fd.getAll(v.nome_tecnico).filter((x): x is string => typeof x === 'string');
    valores[v.nome_tecnico] = tipoDaVariavel(v) === 'escolha_multipla' ? todos : (todos[0] ?? '');
  }
  return valores;
}

export function offsetAgora(): string {
  return deslocamento(new Date().getTimezoneOffset());
}

function Rotulo({ v, respostas, htmlFor, id }: { v: Variavel; respostas: Respostas; htmlFor?: string; id?: string }) {
  const texto = obrigatoriaAgora(v, respostas) ? v.rotulo : `${v.rotulo} (opcional)`;
  return htmlFor ? <label className="campo-rotulo" htmlFor={htmlFor}>{texto}</label> : <span className="campo-rotulo" id={id}>{texto}</span>;
}

function ErroDoCampo({ id, texto }: { id: string; texto: string }) {
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

export function Campo({ v, respostas, erro }: { v: Variavel; respostas: Respostas; erro: string | undefined }) {
  const id = `campo-${v.nome_tecnico}`;
  const idErro = `erro-${v.nome_tecnico}`;
  const idAjuda = `ajuda-${v.nome_tecnico}`;
  const tipo = tipoDaVariavel(v);
  const invalido = erro ? true : undefined;
  const [usados, setUsados] = useState(0);
  const comuns = { id, name: v.nome_tecnico, 'aria-invalid': invalido, className: 'controle' };

  if (!desenhavel(v)) {
    return (
      <div className="campo">
        <Rotulo v={v} respostas={respostas} id={id} />
        <p className="ajuda">Este campo ainda não pode ser preenchido pelo portal. Fale com a equipe de atendimento.</p>
        {erro ? <ErroDoCampo id={idErro} texto={erro} /> : null}
      </div>
    );
  }

  if (tipo === 'sim_nao' || tipo === 'escolha_multipla') {
    const opcoes = tipo === 'sim_nao'
      ? [{ valor: 'nao', rotulo: 'Não' }, { valor: 'sim', rotulo: 'Sim' }]
      : (v.opcoes ?? []).filter((o) => o.ativa !== false);
    return (
      <fieldset className="flex flex-col gap-1" aria-describedby={erro ? idErro : undefined}>
        <legend className="campo-rotulo">{obrigatoriaAgora(v, respostas) ? v.rotulo : `${v.rotulo} (opcional)`}</legend>
        <div className="flex flex-wrap gap-x-4">
          {opcoes.map((o) => (
            <label key={o.valor} className="opcao">
              <input type={tipo === 'sim_nao' ? 'radio' : 'checkbox'} name={v.nome_tecnico} value={o.valor} aria-invalid={invalido} />
              {o.rotulo}
            </label>
          ))}
        </div>
        {erro ? <ErroDoCampo id={idErro} texto={erro} /> : null}
      </fieldset>
    );
  }

  let controle;
  let ajuda: string | null = null;
  if (tipo === 'texto_longo') {
    const maximo = Math.min(LIMITES_DO_FORMULARIO.textoLongo, v.validacao?.max_caracteres ?? LIMITES_DO_FORMULARIO.textoLongo);
    ajuda = contadorDeCaracteres(usados, maximo);
    controle = <textarea {...comuns} rows={4} maxLength={maximo} aria-describedby={erro ? idErro : idAjuda} onInput={(e) => setUsados([...e.currentTarget.value].length)} />;
  } else if (tipo === 'escolha_unica') {
    controle = (
      <div className="controle-com-icone">
        <select {...comuns} defaultValue="" aria-describedby={erro ? idErro : undefined}>
          <option value="">Escolha uma opção</option>
          {(v.opcoes ?? []).filter((o) => o.ativa !== false).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
        </select>
        <Icone nome="chevron-down" />
      </div>
    );
  } else {
    const tipoHtml = tipo === 'data' ? 'date' : tipo === 'data_hora' ? 'datetime-local' : tipo === 'email' ? 'email' : 'text';
    const maximo = tipo === 'email' ? LIMITES_DO_FORMULARIO.email : tipo === 'texto' ? Math.min(LIMITES_DO_FORMULARIO.texto, v.validacao?.max_caracteres ?? LIMITES_DO_FORMULARIO.texto) : undefined;
    controle = <input {...comuns} type={tipoHtml} inputMode={tipo === 'numero' ? 'decimal' : undefined} maxLength={maximo} aria-describedby={erro ? idErro : undefined} />;
  }
  return (
    <div className="campo">
      <Rotulo v={v} respostas={respostas} htmlFor={id} />
      {controle}
      {erro ? <ErroDoCampo id={idErro} texto={erro} /> : ajuda ? <p className="ajuda" id={idAjuda}>{ajuda}</p> : null}
    </div>
  );
}

export function FormularioDoItem({ portalId, itemId, usuarioId, nomePessoa, definicao, carrinhoHref, lateral }: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const faixaRef = useRef<HTMLDivElement>(null);
  const [estado, despachar, pendente] = useActionState(acrescentarLinha, null);
  const [respostas, setRespostas] = useState<Respostas>({});
  // A faixa fechada vale para aquele erro; um envio novo com erro a mostra de novo.
  const [fechadaPara, setFechadaPara] = useState<unknown>(null);
  // Envio barrado aqui: a condição tornou obrigatório um campo que o portal não coleta (PEND-167).
  const [barrado, setBarrado] = useState<{ texto: string } | null>(null);
  const visiveis = variaveisVisiveis(definicao, respostas);

  useEffect(() => {
    if (!estado) return;
    if (estado.ok) {
      router.push(carrinhoHref);
      router.refresh();
      return;
    }
    // Erro: o foco vai para o primeiro campo marcado, ou para a faixa.
    const primeiro = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (primeiro ?? faixaRef.current)?.focus();
  }, [estado, router, carrinhoHref]);

  useEffect(() => {
    if (barrado) faixaRef.current?.focus();
  }, [barrado]);

  function aoMudar() {
    if (formRef.current) setRespostas(respostasDoFormulario(definicao, valoresDe(formRef.current, definicao), offsetAgora()));
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const atuais = respostasDoFormulario(definicao, valoresDe(e.currentTarget, definicao), offsetAgora());
    if (camposNaoColetadosAgora(definicao, atuais).length > 0) {
      setBarrado({ texto: AVISO_INFORMACAO_NAO_COLETADA });
      return;
    }
    setBarrado(null);
    const fd = new FormData();
    fd.set('portalId', String(portalId));
    fd.set('itemId', String(itemId));
    fd.set('beneficiarios', JSON.stringify([usuarioId]));
    fd.set('quantidade', '1');
    fd.set('respostas', JSON.stringify(atuais));
    startTransition(() => despachar(fd));
  }

  const campos = estado && !estado.ok && 'campos' in estado ? (estado.campos ?? {}) : {};
  const rotulos = rotulosComErro(definicao, campos);
  const doServidor = estado && !estado.ok ? (rotulos.length > 0 ? textoDeFaltas(rotulos) : estado.mensagem) : null;
  const mensagem = barrado?.texto ?? doServidor;
  const vezDaFaixa = barrado ?? estado;

  function fecharFaixa() {
    setFechadaPara(vezDaFaixa);
    // O botão some com a faixa: o foco volta ao primeiro campo marcado, ou ao formulário.
    const primeiro = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (primeiro ?? formRef.current)?.focus();
  }

  return (
    <>
      {mensagem && fechadaPara !== vezDaFaixa ? (
        <div ref={faixaRef} tabIndex={-1}>
          <Faixa
            tom={barrado ? 'alerta' : 'critico'}
            acao={<button type="button" className="botao-icone" onClick={fecharFaixa}><Icone nome="x" /><span className="visualmente-oculto">Fechar o aviso</span></button>}
          >
            {mensagem}
          </Faixa>
        </div>
      ) : null}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <form ref={formRef} tabIndex={-1} className="cartao flex flex-col gap-6 p-6 flex-1 min-w-0 w-full" aria-labelledby="form-titulo" noValidate onSubmit={aoEnviar} onChange={aoMudar}>
          <div className="flex flex-col gap-2">
            <h2 id="form-titulo" className="t-titulo-3">Preencha o pedido</h2>
            <p className="t-corpo-m text-texto-secundario">Todos os campos são obrigatórios, exceto os marcados como opcional.</p>
          </div>
          <div className="campo">
            <span className="campo-rotulo">Para quem é o pedido</span>
            <p className="t-corpo-m">{`Para você, ${nomePessoa}`}</p>
          </div>
          {definicao.filter((v) => visiveis.has(v.nome_tecnico)).map((v) => (
            <Campo key={v.nome_tecnico} v={v} respostas={respostas} erro={campos[v.nome_tecnico]} />
          ))}
          <div className="flex flex-wrap gap-3 pilha-estreita">
            <Botao tipo="primario" type="submit" carregando={pendente}>{pendente ? 'Adicionando ao carrinho' : 'Adicionar ao carrinho'}</Botao>
          </div>
        </form>
        {lateral}
      </div>
    </>
  );
}
