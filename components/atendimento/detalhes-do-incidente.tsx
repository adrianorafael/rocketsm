'use client';
/**
 * Aba Detalhes da TELA-106 (spec 0023, RF-Q17 e RF-Q24): os campos e
 * "Editar" para título, descrição, categoria, serviço e sistema afetado
 * (`classificarRegistro`); impacto e urgência só leitura nesta leva. A
 * categoria sensível atual continua na lista, para não ser trocada sem
 * querer (G0023-01). Erro mantém o que foi digitado; conflito relê.
 */
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { classificarRegistro } from '@/app/_acoes/atendimento';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { useAcoesDoIncidente } from './acoes-do-incidente';

export type CamposDosDetalhes = {
  titulo: string; descricao: string | null; categoria: { id: number; nome: string } | null; servico: { id: number; nome: string } | null;
  sistemasAfetados: string | null; impacto: string | null; urgencia: string | null;
};

function Linha({ rotulo, valor }: { rotulo: string; valor: string | null }) {
  return (
    <div>
      <dt>{rotulo}</dt>
      <dd>{valor ?? 'Não informado'}</dd>
    </div>
  );
}

export function DetalhesDoIncidente({ campos, podeEditar }: { campos: CamposDosDetalhes; podeEditar: boolean }) {
  const { dados, avisar } = useAcoesDoIncidente();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [errosDosCampos, setErrosDosCampos] = useState<Partial<Record<string, string>>>({});
  const [pendente, iniciar] = useTransition();
  const id = useId();
  const categorias = campos.categoria && !dados.referencias.categorias.some((c) => c.id === campos.categoria?.id)
    ? [campos.categoria, ...dados.referencias.categorias]
    : dados.referencias.categorias;

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('versao', String(dados.versao));
    iniciar(async () => {
      const r = await classificarRegistro(null, fd);
      if (r.ok) {
        setErro(null);
        setErrosDosCampos({});
        setEditando(false);
        avisar({ tom: 'sucesso', texto: r.mensagem });
        router.refresh();
        return;
      }
      setErro(r.mensagem);
      setErrosDosCampos(r.campos ?? {});
      if (r.reler) router.refresh();
    });
  }

  if (!editando) {
    return (
      <div className="flex flex-col gap-4">
        <dl className="definicoes">
          <Linha rotulo="Título" valor={campos.titulo} />
          <Linha rotulo="Categoria" valor={campos.categoria?.nome ?? null} />
          <Linha rotulo="Serviço" valor={campos.servico?.nome ?? null} />
          <Linha rotulo="Sistema afetado" valor={campos.sistemasAfetados} />
          <Linha rotulo="Impacto" valor={campos.impacto} />
          <Linha rotulo="Urgência" valor={campos.urgencia} />
          <div className="largo"><dt>Descrição</dt><dd className="whitespace-pre-wrap">{campos.descricao ?? 'Não informada'}</dd></div>
        </dl>
        {podeEditar ? <div><Botao icone="wrench" onClick={() => setEditando(true)}>Editar</Botao></div> : null}
      </div>
    );
  }

  const erroDe = (nome: string) => (errosDosCampos[nome] ? (
    <p className="erro-campo" id={`${id}-${nome}-erro`}><Icone nome="circle-alert" tamanho={16} />{errosDosCampos[nome]}</p>
  ) : null);

  return (
    <form className="flex flex-col gap-4" onSubmit={salvar} noValidate>
      {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
      <div className="grade-campos">
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-titulo`}>Título</label>
          <input id={`${id}-titulo`} name="titulo" className="controle" defaultValue={campos.titulo} aria-invalid={errosDosCampos.titulo ? true : undefined} aria-describedby={`${id}-titulo-erro`} />
          {erroDe('titulo')}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-categoria`}>Categoria</label>
          <select id={`${id}-categoria`} name="categoriaId" className="controle" defaultValue={campos.categoria?.id ?? ''} aria-describedby={`${id}-categoriaId-erro`}>
            <option value="">Sem categoria</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          {erroDe('categoriaId')}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-servico`}>Serviço</label>
          <select id={`${id}-servico`} name="servicoId" className="controle" defaultValue={campos.servico?.id ?? ''} aria-describedby={`${id}-servicoId-erro`}>
            <option value="">Sem serviço</option>
            {dados.referencias.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          {erroDe('servicoId')}
        </div>
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-sistemas`}>Sistema afetado</label>
          <input id={`${id}-sistemas`} name="sistemasAfetados" className="controle" defaultValue={campos.sistemasAfetados ?? ''} aria-describedby={`${id}-sistemasAfetados-erro`} />
          {erroDe('sistemasAfetados')}
        </div>
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-descricao`}>Descrição</label>
          <textarea id={`${id}-descricao`} name="descricao" className="controle" defaultValue={campos.descricao ?? ''} aria-describedby={`${id}-descricao-erro`} />
          {erroDe('descricao')}
        </div>
      </div>
      <div className="flex gap-3">
        <Botao type="submit" tipo="primario" carregando={pendente}>Salvar alterações</Botao>
        <Botao tipo="terciario" onClick={() => { setEditando(false); setErro(null); setErrosDosCampos({}); }}>Descartar</Botao>
      </div>
    </form>
  );
}
