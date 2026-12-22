'use client';
/**
 * TELA-117 Registrar mudança (spec 0026, RF-MU05 a RF-MU13). Um formulário
 * só para os três tipos; o que foi escrito fica no estado, então a recusa do
 * servidor não apaga nada (`onSubmit` com `preventDefault` e transição). Os
 * horários são os de Brasília e saem como instante (ISO). O servidor confere
 * tudo de novo; a tela só adianta o que já sabe.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { lerMembrosDoGrupo } from '@/app/_acoes/atendimento';
import { registrarMudancaCompleta } from '@/app/_acoes/mudancas';
import type { ReferenciasDeMudanca } from '@/lib/dados/referencias-de-mudanca';
import { instanteDeBrasilia, ROTULOS_DA_VARIANTE, textoDaJanela } from '@/lib/dominio/mudancas/tela';
import type { VarianteDeMudanca } from '@/lib/dominio/registros/tipos';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from './campos';
import { PainelDaConferencia, temConflito, useConferenciaDaJanela } from './conferencia';
import { Questionario, type RespostasDaTela } from './questionario';

export const MENSAGEM_SEM_MODELO = 'Nenhum modelo de mudança padrão está ativo. Quem cadastra modelos é o gestor de mudanças.';
export const MOTIVO_SEM_RESPONSAVEL = 'Escolha o responsável para enviar para aprovação.';

const DESCRICOES: Record<VarianteDeMudanca, string> = {
  normal: 'Passa por avaliação de risco e pela aprovação.',
  padrao: 'Parte de um modelo pré-aprovado e é agendada sem aprovação.',
  emergencial: 'Aprovação rápida dos gestores de mudança. Exige incidente ou justificativa.',
};
const ORDEM: readonly VarianteDeMudanca[] = ['normal', 'padrao', 'emergencial'];

type Campos = Record<string, string>;
const VAZIOS: Campos = {
  titulo: '', descricao: '', grupoId: '', responsavelId: '', servicoId: '', modeloId: '', justificativa: '', planoImplementacao: '',
  planoTeste: '', planoReversao: '', tempoReversaoMinutos: '', justificativaSemTeste: '', justificativaEmergencia: '', janelaInicio: '',
  janelaFim: '', justificativaConflito: '', incidente: '', problema: '',
};

export function FormularioDeRegistro({ referencias, tipoInicial, incidente, problema }: {
  referencias: ReferenciasDeMudanca; tipoInicial: VarianteDeMudanca; incidente: string; problema: string;
}) {
  const router = useRouter();
  const [tipo, setTipo] = useState<VarianteDeMudanca>(tipoInicial);
  const [c, setC] = useState<Campos>({ ...VAZIOS, incidente, problema, grupoId: referencias.gruposDaPessoa.length === 1 ? String(referencias.gruposDaPessoa[0]!.id) : '' });
  const [afetados, setAfetados] = useState<number[]>([]);
  const [respostas, setRespostas] = useState<RespostasDaTela>({});
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  const [recusa, setRecusa] = useState<{ mensagem: string; campos: Record<string, string> } | null>(null);
  const [pendente, iniciar] = useTransition();
  const resumo = useRef<HTMLDivElement>(null);
  const { estado: conferencia, conferir } = useConferenciaDaJanela();
  const set = (nome: string) => (v: string) => setC((x) => ({ ...x, [nome]: v }));

  useEffect(() => {
    let vivo = true;
    const grupo = Number(c.grupoId);
    const ler = grupo > 0 ? lerMembrosDoGrupo(grupo) : Promise.resolve([]);
    void ler.then((m) => { if (vivo) setMembros(m); });
    return () => { vivo = false; };
  }, [c.grupoId]);

  useEffect(() => { if (recusa) resumo.current?.focus(); }, [recusa]);

  const modelo = referencias.modelos.find((m) => String(m.id) === c.modeloId) ?? null;
  const servicoPrincipal = tipo === 'padrao' ? (modelo?.servico_id ?? null) : (c.servicoId ? Number(c.servicoId) : null);
  const criticidade = referencias.servicos.find((s) => s.id === servicoPrincipal)?.criticidade ?? null;
  const semModelo = tipo === 'padrao' && referencias.modelos.length === 0;
  const semResponsavel = !c.responsavelId;

  function conferirAgora(sobre: Partial<Campos> = {}, servicosAfetados = afetados) {
    const v = { ...c, ...sobre };
    const principal = tipo === 'padrao' ? (modelo?.servico_id ?? null) : (v.servicoId ? Number(v.servicoId) : null);
    const servicos = [...new Set([...(principal ? [principal] : []), ...servicosAfetados])];
    void conferir({ servicos, inicio: v.janelaInicio ?? '', fim: v.janelaFim ?? '' });
  }

  function enviar(enviarParaAprovacao: boolean) {
    if (pendente || semModelo || (enviarParaAprovacao && semResponsavel)) return;
    const fd = new FormData();
    fd.set('variante', tipo);
    const comuns = ['titulo', 'descricao', 'grupoId', 'responsavelId', 'incidente', 'problema'];
    const porTipo = tipo === 'padrao'
      ? ['modeloId']
      : ['servicoId', 'justificativa', 'planoImplementacao', 'planoTeste', 'planoReversao', 'tempoReversaoMinutos', 'justificativaSemTeste',
        ...(tipo === 'emergencial' ? ['justificativaEmergencia'] : [])];
    for (const nome of [...comuns, ...porTipo]) fd.set(nome, c[nome] ?? '');
    fd.set('janelaInicio', instanteDeBrasilia(c.janelaInicio ?? '') ?? '');
    fd.set('janelaFim', instanteDeBrasilia(c.janelaFim ?? '') ?? '');
    if (temConflito(conferencia)) fd.set('justificativaConflito', c.justificativaConflito ?? '');
    if (tipo !== 'padrao') {
      fd.set('servicosAfetados', afetados.join(','));
      for (const [nome, v] of Object.entries(respostas)) if (v) fd.set(nome, v);
    }
    if (enviarParaAprovacao) fd.set('enviar', 'true');
    iniciar(async () => {
      const r = await registrarMudancaCompleta(null, fd);
      if (!r.ok) {
        setRecusa({ mensagem: r.mensagem, campos: Object.fromEntries(Object.entries(r.campos ?? {}).filter((e): e is [string, string] => Boolean(e[1]))) });
        return;
      }
      const numero = r.valor.numero;
      router.push(numero ? `${rota('mudanca', { numero })}?registrada=${enviarParaAprovacao ? 'enviada' : 'rascunho'}` : rota('mudancas.calendario'));
    });
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    enviar(tipo === 'emergencial');
  }

  const erro = (nome: string) => recusa?.campos[nome] ?? null;
  const gruposOpcoes: [string, string][] = [['', 'Escolha o grupo'], ...referencias.gruposDaPessoa.map((g) => [String(g.id), g.nome] as [string, string])];
  const membrosOpcoes: [string, string][] = [['', 'Sem responsável'], ...membros.map((m) => [m.id, m.nome] as [string, string])];

  return (
    <form className="flex flex-col gap-6" onSubmit={aoEnviar} noValidate>
      {recusa ? (
        <div ref={resumo} tabIndex={-1} className="faixa tom-critico" role="alert">
          <div className="flex flex-col gap-1">
            <p className="t-corpo-m">{recusa.mensagem}</p>
            {Object.keys(recusa.campos).length > 0 ? (
              <ul>
                {Object.entries(recusa.campos).map(([nome, texto]) => <li key={nome}><a className="atd-link" href={`#m-${nome}`}>{texto}</a></li>)}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      <fieldset className="atd-bloco" id="m-variante">
        <legend className="t-titulo-4">Tipo da mudança</legend>
        {ORDEM.map((v) => (
          <label key={v} className="opcao">
            <input type="radio" name="variante" value={v} checked={tipo === v} onChange={() => { setTipo(v); setRecusa(null); }} />
            <span><strong>{ROTULOS_DA_VARIANTE[v].replace('Mudança ', '').replace(/^./, (x) => x.toUpperCase())}</strong>{`: ${DESCRICOES[v]}`}</span>
          </label>
        ))}
      </fieldset>

      {semModelo ? <EstadoVazio icone="inbox" titulo="Sem modelo ativo" texto={MENSAGEM_SEM_MODELO} /> : null}

      <section className="flex flex-col gap-4" aria-labelledby="titulo-dados">
        <h2 id="titulo-dados" className="t-titulo-4">Dados da mudança</h2>
        <CampoDeTexto id="m-titulo" rotulo="Título" valor={c.titulo ?? ''} aoMudar={set('titulo')} erro={erro('titulo')} obrigatorio />
        <CampoLongo id="m-descricao" rotulo="Descrição" valor={c.descricao ?? ''} aoMudar={set('descricao')} erro={erro('descricao')} />
        {tipo === 'padrao' ? (
          <CampoDeEscolha id="m-modeloId" rotulo="Modelo" valor={c.modeloId ?? ''} desabilitado={semModelo} erro={erro('modeloId')}
            opcoes={[['', 'Escolha o modelo'], ...referencias.modelos.map((m) => [String(m.id), m.nome] as [string, string])]}
            aoMudar={(v) => { const m = referencias.modelos.find((x) => String(x.id) === v); setC((x) => ({ ...x, modeloId: v, grupoId: m?.grupo_id && referencias.gruposDaPessoa.some((g) => g.id === m.grupo_id) ? String(m.grupo_id) : (x.grupoId ?? '') })); }} />
        ) : null}
        <CampoDeEscolha id="m-grupoId" rotulo="Grupo responsável" valor={c.grupoId ?? ''} opcoes={gruposOpcoes} erro={erro('grupoId')} obrigatorio
          aoMudar={(v) => setC((x) => ({ ...x, grupoId: v, responsavelId: '' }))} />
        <CampoDeEscolha id="m-responsavelId" rotulo="Responsável pela implementação" valor={c.responsavelId ?? ''} opcoes={membrosOpcoes} aoMudar={set('responsavelId')} erro={erro('responsavelId')} />
        {tipo !== 'padrao' ? (
          <>
            <CampoDeEscolha id="m-servicoId" rotulo="Serviço principal" valor={c.servicoId ?? ''} erro={erro('servicoId')}
              opcoes={[['', 'Escolha o serviço'], ...referencias.servicos.map((s) => [String(s.id), s.nome] as [string, string])]}
              aoMudar={(v) => { set('servicoId')(v); conferirAgora({ servicoId: v }); }} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="m-servicosAfetados">Serviços afetados</label>
              <select id="m-servicosAfetados" multiple size={5} className="controle" value={afetados.map(String)}
                onChange={(e) => setAfetados(Array.from(e.target.selectedOptions, (o) => Number(o.value)))} onBlur={() => conferirAgora()}>
                {referencias.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
              </select>
              {erro('servicosAfetados') ? <p className="erro-campo">{erro('servicosAfetados')}</p> : null}
            </div>
          </>
        ) : null}
        {tipo === 'emergencial' || incidente ? (
          <CampoDeTexto id="m-incidente" rotulo="Incidente que motivou" valor={c.incidente ?? ''} aoMudar={set('incidente')} erro={erro('incidente')} ajuda="Número, como INC0004512." />
        ) : null}
        {problema ? <CampoDeTexto id="m-problema" rotulo="Problema relacionado" valor={c.problema ?? ''} aoMudar={set('problema')} erro={erro('problema')} /> : null}
      </section>

      {tipo === 'padrao' && modelo ? (
        <section className="atd-bloco" aria-labelledby="titulo-modelo">
          <h2 id="titulo-modelo" className="t-titulo-4">Do modelo</h2>
          <dl className="definicoes">
            <div className="largo"><dt>Descrição do modelo</dt><dd>{modelo.descricao ?? 'Sem descrição'}</dd></div>
            <div className="largo"><dt>Plano de implementação</dt><dd>{modelo.plano_implementacao}</dd></div>
            <div className="largo"><dt>Plano de teste</dt><dd>{modelo.plano_teste}</dd></div>
            <div className="largo"><dt>Plano de reversão</dt><dd>{modelo.plano_reversao}</dd></div>
            <div><dt>Tempo de reversão</dt><dd>{`${modelo.tempo_reversao_minutos} min`}</dd></div>
            <div><dt>Duração máxima da janela</dt><dd>{`${modelo.janela_maxima_minutos} min`}</dd></div>
          </dl>
        </section>
      ) : null}

      <section className="flex flex-col gap-4" aria-labelledby="titulo-janela">
        <h2 id="titulo-janela" className="t-titulo-4">Janela planejada</h2>
        <CampoDeTexto id="m-janelaInicio" tipo="datetime-local" rotulo="Início planejado" ajuda="Horário de Brasília." valor={c.janelaInicio ?? ''} aoMudar={set('janelaInicio')} aoSair={() => conferirAgora()} erro={erro('janelaInicio')} />
        <CampoDeTexto id="m-janelaFim" tipo="datetime-local" rotulo="Fim planejado" ajuda="Horário de Brasília." valor={c.janelaFim ?? ''} aoMudar={set('janelaFim')} aoSair={() => conferirAgora()} erro={erro('janelaFim')} />
        {c.janelaInicio && c.janelaFim ? (
          <p className="ajuda">{textoDaJanela(instanteDeBrasilia(c.janelaInicio), instanteDeBrasilia(c.janelaFim))}</p>
        ) : null}
        <PainelDaConferencia estado={conferencia} />
        {temConflito(conferencia) ? (
          <CampoLongo id="m-justificativaConflito" rotulo="Ciente do conflito: justifique" valor={c.justificativaConflito ?? ''} aoMudar={set('justificativaConflito')} erro={erro('justificativaConflito')} ajuda="De 10 a 1000 caracteres. Sem ela, o rascunho é criado e a justificativa é pedida ao avançar." />
        ) : null}
      </section>

      {tipo !== 'padrao' ? (
        <>
          <section className="flex flex-col gap-4" aria-labelledby="titulo-planos">
            <h2 id="titulo-planos" className="t-titulo-4">Planos</h2>
            <CampoLongo id="m-justificativa" rotulo="Justificativa" valor={c.justificativa ?? ''} aoMudar={set('justificativa')} erro={erro('justificativa')} />
            {tipo === 'emergencial' ? (
              <CampoLongo id="m-justificativaEmergencia" rotulo="Justificativa da emergência" valor={c.justificativaEmergencia ?? ''} aoMudar={set('justificativaEmergencia')} erro={erro('justificativaEmergencia')} ajuda="Dispensada quando há incidente vinculado." />
            ) : null}
            <CampoLongo id="m-planoImplementacao" rotulo="Plano de implementação" valor={c.planoImplementacao ?? ''} aoMudar={set('planoImplementacao')} erro={erro('planoImplementacao')} />
            <CampoLongo id="m-planoTeste" rotulo="Plano de teste" valor={c.planoTeste ?? ''} aoMudar={set('planoTeste')} erro={erro('planoTeste')} />
            {tipo === 'emergencial' ? (
              <CampoLongo id="m-justificativaSemTeste" rotulo="Justificativa de não testar" valor={c.justificativaSemTeste ?? ''} aoMudar={set('justificativaSemTeste')} erro={erro('justificativaSemTeste')} ajuda="Só quando não há plano de teste." />
            ) : null}
            <CampoLongo id="m-planoReversao" rotulo="Plano de reversão" valor={c.planoReversao ?? ''} aoMudar={set('planoReversao')} erro={erro('planoReversao')} />
            <CampoDeTexto id="m-tempoReversaoMinutos" tipo="number" rotulo="Tempo de reversão (minutos)" valor={c.tempoReversaoMinutos ?? ''} aoMudar={set('tempoReversaoMinutos')} erro={erro('tempoReversaoMinutos')} />
          </section>
          <Questionario valores={respostas} aoMudar={setRespostas} criticidade={criticidade} erro={erro('usuarios')} />
        </>
      ) : null}

      {tipo === 'emergencial' ? (
        <Faixa tom="informacao" viva={false}>Quem aprova: o grupo Gestores de mudança, qualquer um deles. A revisão posterior é obrigatória para fechar.</Faixa>
      ) : null}

      {tipo === 'emergencial' && semResponsavel ? <p id="m-motivo-envio" className="ajuda">{MOTIVO_SEM_RESPONSAVEL}</p> : null}
      {semModelo ? <p id="m-motivo-modelo" className="ajuda">{MENSAGEM_SEM_MODELO}</p> : null}
      <div className="flex flex-wrap gap-3">
        <BotaoLink tipo="terciario" href={rota('mudancas.calendario')}>Cancelar</BotaoLink>
        {tipo === 'emergencial' ? (
          <>
            <Botao type="submit" tipo="primario" carregando={pendente} desabilitado={semResponsavel} aria-describedby={semResponsavel ? 'm-motivo-envio' : undefined}>Enviar para aprovação</Botao>
            <Botao carregando={pendente} onClick={() => enviar(false)}>Criar rascunho</Botao>
          </>
        ) : (
          <Botao type="submit" tipo="primario" carregando={pendente} desabilitado={semModelo} aria-describedby={semModelo ? 'm-motivo-modelo' : undefined}>Criar rascunho</Botao>
        )}
      </div>
    </form>
  );
}
