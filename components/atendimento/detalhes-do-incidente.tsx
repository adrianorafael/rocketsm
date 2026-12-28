'use client';
/**
 * Aba Detalhes da TELA-106 (spec 0023, RF-Q17 e RF-Q24): os campos e
 * "Editar" para título, descrição, categoria, serviço e sistema afetado
 * (`classificarRegistro`); impacto e urgência à parte, pela matriz
 * (`alterarImpactoNoConsole`, spec 0024, B2), enviados só quando mudam. A
 * categoria sensível atual continua na lista, para não ser trocada sem
 * querer (G0023-01). Erro mantém o que foi digitado. O salvamento manda só
 * os campos que a pessoa mudou; no conflito a tela relê, mostra o que mudou
 * e só então deixa salvar de novo (R0231-01, `lib/dominio/atendimento/detalhes`).
 */
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { alterarImpactoNoConsole, classificarRegistro } from '@/app/_acoes/atendimento';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import {
  camposTocados, iniciarEdicao, rebasear, valoresDosDetalhes, type CampoDosDetalhes, type Edicao,
} from '@/lib/dominio/atendimento/detalhes';
import { useAcoesDoIncidente } from './acoes-do-incidente';

const ROTULOS: Record<CampoDosDetalhes, string> = {
  titulo: 'Título', descricao: 'Descrição', categoriaId: 'Categoria', servicoId: 'Serviço', sistemasAfetados: 'Sistema afetado',
};

export type CamposDosDetalhes = {
  /** A versão do registro que trouxe estes valores. */
  versao: number;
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
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  /** A versão em que o salvamento bateu em conflito: enquanto for a da base, não grava de novo. */
  const [conflitoNaVersao, setConflitoNaVersao] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [errosDosCampos, setErrosDosCampos] = useState<Partial<Record<string, string>>>({});
  const [pendente, iniciar] = useTransition();
  const id = useId();

  // Registro relido com a edição aberta (conflito ou outra ação): a base avança.
  if (edicao && edicao.versao !== campos.versao) setEdicao(rebasear(edicao, campos.versao, valoresDosDetalhes(campos)));

  const categorias = campos.categoria && !dados.referencias.categorias.some((c) => c.id === campos.categoria?.id)
    ? [campos.categoria, ...dados.referencias.categorias]
    : dados.referencias.categorias;

  function fechar() {
    setEdicao(null);
    setConflitoNaVersao(null);
    setErro(null);
    setErrosDosCampos({});
  }

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // O botão inerte só tem `aria-disabled`: o envio se barra aqui.
    if (!edicao || pendente || edicao.versao === conflitoNaVersao) return;
    const fd = new FormData();
    for (const campo of camposTocados(edicao)) fd.set(campo, edicao.valores[campo]);
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('versao', String(edicao.versao));
    const versao = edicao.versao;
    iniciar(async () => {
      const r = await classificarRegistro(null, fd);
      if (r.ok) {
        fechar();
        avisar({ tom: 'sucesso', texto: r.mensagem });
        router.refresh();
        return;
      }
      setErro(r.mensagem);
      setErrosDosCampos(r.campos ?? {});
      if (r.codigo === 'conflito_de_versao') setConflitoNaVersao(versao);
      if (r.reler) router.refresh();
    });
  }

  if (!edicao) {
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
        {podeEditar ? <div><Botao icone="wrench" onClick={() => setEdicao(iniciarEdicao(campos.versao, valoresDosDetalhes(campos)))}>Editar</Botao></div> : null}
        {podeEditar ? <ImpactoEUrgencia key={campos.versao} campos={campos} /> : null}
      </div>
    );
  }

  const mudar = (campo: CampoDosDetalhes) => (e: { target: { value: string } }) => {
    const valor = e.target.value;
    setEdicao((atual) => (atual ? { ...atual, valores: { ...atual.valores, [campo]: valor } } : atual));
  };
  const textoAtual: Record<CampoDosDetalhes, string> = {
    titulo: campos.titulo,
    descricao: campos.descricao ?? 'Não informada',
    categoriaId: campos.categoria?.nome ?? 'Sem categoria',
    servicoId: campos.servico?.nome ?? 'Sem serviço',
    sistemasAfetados: campos.sistemasAfetados ?? 'Não informado',
  };
  const tocados = camposTocados(edicao);
  const aguardandoReleitura = conflitoNaVersao === edicao.versao;

  const erroDe = (nome: string) => (errosDosCampos[nome] ? (
    <p className="erro-campo" id={`${id}-${nome}-erro`}><Icone nome="circle-alert" tamanho={16} />{errosDosCampos[nome]}</p>
  ) : null);

  return (
    <form className="flex flex-col gap-4" onSubmit={salvar} noValidate>
      {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
      <div aria-live="polite">
        {conflitoNaVersao !== null && !aguardandoReleitura ? (
          <Faixa tom="alerta" viva={false}>
            {edicao.mudados.length === 0 ? (
              'Nenhum dos campos deste formulário mudou. Confira o registro e salve de novo.'
            ) : (
              <>
                O que mudou desde que você começou a editar:
                <ul className="list-disc pl-5">
                  {edicao.mudados.map((c) => (
                    <li key={c}>
                      <strong>{ROTULOS[c]}</strong>: agora é <span className="whitespace-pre-wrap">&quot;{textoAtual[c]}&quot;</span>.{' '}
                      {tocados.includes(c) ? 'Você também mudou este campo: ao salvar, o seu valor substitui este.' : 'O formulário já mostra o valor novo.'}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Faixa>
        ) : null}
      </div>
      <div className="grade-campos">
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-titulo`}>Título</label>
          <input id={`${id}-titulo`} name="titulo" className="controle" value={edicao.valores.titulo} onChange={mudar('titulo')} aria-invalid={errosDosCampos.titulo ? true : undefined} aria-describedby={`${id}-titulo-erro`} />
          {erroDe('titulo')}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-categoria`}>Categoria</label>
          <select id={`${id}-categoria`} name="categoriaId" className="controle" value={edicao.valores.categoriaId} onChange={mudar('categoriaId')} aria-describedby={`${id}-categoriaId-erro`}>
            <option value="">Sem categoria</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          {erroDe('categoriaId')}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-servico`}>Serviço</label>
          <select id={`${id}-servico`} name="servicoId" className="controle" value={edicao.valores.servicoId} onChange={mudar('servicoId')} aria-describedby={`${id}-servicoId-erro`}>
            <option value="">Sem serviço</option>
            {dados.referencias.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
          {erroDe('servicoId')}
        </div>
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-sistemas`}>Sistema afetado</label>
          <input id={`${id}-sistemas`} name="sistemasAfetados" className="controle" value={edicao.valores.sistemasAfetados} onChange={mudar('sistemasAfetados')} aria-describedby={`${id}-sistemasAfetados-erro`} />
          {erroDe('sistemasAfetados')}
        </div>
        <div className="campo largo">
          <label className="campo-rotulo" htmlFor={`${id}-descricao`}>Descrição</label>
          <textarea id={`${id}-descricao`} name="descricao" className="controle" value={edicao.valores.descricao} onChange={mudar('descricao')} aria-describedby={`${id}-descricao-erro`} />
          {erroDe('descricao')}
        </div>
      </div>
      <div className="flex gap-3">
        <Botao type="submit" tipo="primario" carregando={pendente} desabilitado={aguardandoReleitura}>Salvar alterações</Botao>
        <Botao tipo="terciario" onClick={fechar}>Descartar</Botao>
      </div>
    </form>
  );
}

const IMPACTOS = [['alto', 'Alto'], ['medio', 'Médio'], ['baixo', 'Baixo']] as const;
const URGENCIAS = [['alta', 'Alta'], ['media', 'Média'], ['baixa', 'Baixa']] as const;

/**
 * Impacto e urgência (spec 0024, B2): a prioridade sai da matriz, sem descer
 * do piso nem desfazer o ajuste do coordenador. O envio só sai com mudança;
 * a `key` pela versão recomeça o formulário depois de cada releitura.
 */
function ImpactoEUrgencia({ campos }: { campos: CamposDosDetalhes }) {
  const { dados, avisar } = useAcoesDoIncidente();
  const router = useRouter();
  const [impacto, setImpacto] = useState(campos.impacto ?? '');
  const [urgencia, setUrgencia] = useState(campos.urgencia ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const id = useId();
  const mudou = impacto !== (campos.impacto ?? '') || urgencia !== (campos.urgencia ?? '');

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mudou || pendente) return;
    const fd = new FormData();
    fd.set('tarefaId', String(dados.id));
    fd.set('numero', dados.numero);
    fd.set('versao', String(campos.versao));
    fd.set('impacto', impacto);
    fd.set('urgencia', urgencia);
    iniciar(async () => {
      const r = await alterarImpactoNoConsole(null, fd);
      if (r.ok) {
        setErro(null);
        avisar({ tom: 'sucesso', texto: r.mensagem });
        router.refresh();
        return;
      }
      setErro(r.mensagem);
      if (r.reler) router.refresh();
    });
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={salvar} noValidate aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`} className="t-titulo-4">Impacto e urgência</h3>
      {erro ? <Faixa tom="critico" viva={false}>{erro}</Faixa> : null}
      <div className="grade-campos">
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-impacto`}>Impacto</label>
          <select id={`${id}-impacto`} className="controle" value={impacto} onChange={(e) => setImpacto(e.target.value)}>
            {campos.impacto ? null : <option value="" disabled>Escolha o impacto</option>}
            {IMPACTOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor={`${id}-urgencia`}>Urgência</label>
          <select id={`${id}-urgencia`} className="controle" value={urgencia} onChange={(e) => setUrgencia(e.target.value)}>
            {campos.urgencia ? null : <option value="" disabled>Escolha a urgência</option>}
            {URGENCIAS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </div>
      </div>
      <p className="ajuda">A prioridade é recalculada pela matriz. Ela não fica abaixo da prioridade já alcançada, e o ajuste do coordenador continua valendo.</p>
      <div><Botao type="submit" tipo="secundario" carregando={pendente} desabilitado={!mudou}>Salvar impacto e urgência</Botao></div>
    </form>
  );
}
