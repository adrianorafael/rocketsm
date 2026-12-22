'use client';
/**
 * Formulário da TELA-112 e a faixa "Mudança recente neste serviço" da
 * TELA-125 (spec 0024, RF-IN20 e RF-IN21). O que foi escrito fica no estado,
 * então a recusa do servidor não apaga nada. A prévia usa a matriz e as
 * metas lidas na abertura; o banco recalcula ao gravar. Nada é marcado como
 * causa sem clique. `Ctrl+Enter` envia.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from 'react';
import { lerMembrosDoGrupo, lerMudancasDoServico, registrarIncidenteNoConsole } from '@/app/_acoes/atendimento';
import type { ReferenciasDoRegistro } from '@/lib/dados/atendimento';
import {
  CANAIS_DO_REGISTRO, definicaoAplicavel, rotuloDoCanal, textoDaMeta,
} from '@/lib/dominio/atendimento/registrar';
import { IMPACTOS, prioridadeDaMatriz, URGENCIAS, type Impacto, type Urgencia } from '@/lib/dominio/registros/prioridade';
import { rota } from '@/lib/rotas';
import { exigirEscolha } from '@/components/administracao/combobox-de-pessoa';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { ComboboxDeSolicitante } from './combobox-de-solicitante';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from './mudancas/campos';

export const ROTULOS_DO_IMPACTO: Record<Impacto, string> = { alto: 'Alto', medio: 'Médio', baixo: 'Baixo' };
export const ROTULOS_DA_URGENCIA: Record<Urgencia, string> = { alta: 'Alta', media: 'Média', baixa: 'Baixa' };

type Campos = Record<string, string>;
const VAZIOS: Campos = {
  canal: 'agente', servicoId: '', categoriaId: '', titulo: '', descricao: '', impacto: 'baixo', urgencia: 'media', grupoId: '',
  responsavelId: '', sistemasAfetados: '',
};

type Recente = { id: number; numero: string; titulo: string };

export function FormularioDeIncidente({ referencias }: { referencias: ReferenciasDoRegistro }) {
  const router = useRouter();
  const [c, setC] = useState<Campos>({ ...VAZIOS, grupoId: referencias.grupos.length === 1 ? String(referencias.grupos[0]!.id) : '' });
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  const [recentes, setRecentes] = useState<Recente[]>([]);
  const [causa, setCausa] = useState<number | null>(null);
  const [recusa, setRecusa] = useState<{ mensagem: string; campos: Record<string, string> } | null>(null);
  const [pendente, iniciar] = useTransition();
  const resumo = useRef<HTMLDivElement>(null);
  const pedidoDeMudancas = useRef(0);
  const set = (nome: string) => (v: string) => setC((x) => ({ ...x, [nome]: v }));

  useEffect(() => {
    let vivo = true;
    const grupo = Number(c.grupoId);
    const ler = grupo > 0 ? lerMembrosDoGrupo(grupo) : Promise.resolve([]);
    void ler.then((m) => { if (vivo) setMembros(m); }).catch(() => { if (vivo) setMembros([]); });
    return () => { vivo = false; };
  }, [c.grupoId]);

  useEffect(() => { if (recusa) resumo.current?.focus(); }, [recusa]);

  function escolherServico(v: string) {
    const sugerido = referencias.servicos.find((s) => String(s.id) === v)?.grupoSuporteId ?? null;
    setC((x) => ({
      ...x, servicoId: v,
      grupoId: x.grupoId || (referencias.grupos.some((g) => g.id === sugerido) ? String(sugerido) : ''),
    }));
    setRecentes([]);
    setCausa(null);
    const meu = ++pedidoDeMudancas.current;
    if (v) void lerMudancasDoServico(Number(v)).then((m) => { if (meu === pedidoDeMudancas.current) setRecentes(m); }).catch(() => undefined);
  }

  const prioridade = prioridadeDaMatriz(c.impacto as Impacto, c.urgencia as Urgencia, referencias.matriz);
  const meta = (metrica: 'resposta' | 'resolucao') =>
    textoDaMeta(definicaoAplicavel(referencias.definicoes, metrica, prioridade)?.duracaoMinutos ?? null);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    for (const [nome, valor] of Object.entries(c)) fd.set(nome, valor);
    fd.set('mudancaId', causa === null ? '' : String(causa));
    iniciar(async () => {
      const r = await registrarIncidenteNoConsole(null, fd).catch(() => null);
      if (r === null) {
        setRecusa({ mensagem: 'Não foi possível registrar agora. Tente de novo.', campos: {} });
        return;
      }
      if (!r.ok) {
        setRecusa({ mensagem: r.mensagem, campos: Object.fromEntries(Object.entries(r.campos ?? {}).filter((p): p is [string, string] => Boolean(p[1]))) });
        return;
      }
      router.push(`${rota('incidente', { numero: r.numero })}${r.causaFalhou ? '?causa=falhou' : ''}`);
    });
  }

  function atalho(e: KeyboardEvent<HTMLFormElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  }

  const erro = (nome: string) => recusa?.campos[nome] ?? null;

  return (
    <form className="flex flex-col gap-6" onSubmit={enviar} onKeyDown={atalho} noValidate>
      {recusa ? (
        <div ref={resumo} tabIndex={-1} className="faixa tom-critico" role="alert">
          <div className="flex flex-col gap-1">
            <p className="t-corpo-m">{recusa.mensagem}</p>
            {Object.keys(recusa.campos).length > 0 ? (
              <ul>
                {Object.entries(recusa.campos).map(([nome, texto]) => <li key={nome}><a className="atd-link" href={`#r-${nome}`}>{texto}</a></li>)}
              </ul>
            ) : null}
          </div>
        </div>
      ) : null}

      <section className="flex flex-col gap-4" aria-labelledby="titulo-quem">
        <h2 id="titulo-quem" className="t-titulo-4">Quem e por onde</h2>
        <div id="r-solicitanteId" tabIndex={-1}><ComboboxDeSolicitante erro={erro('solicitanteId')} /></div>
        <CampoDeEscolha id="r-canal" rotulo="Canal" valor={c.canal ?? 'agente'} aoMudar={set('canal')} erro={erro('canal')}
          opcoes={CANAIS_DO_REGISTRO.map((x) => [x, rotuloDoCanal(x)])} />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="titulo-oque">
        <h2 id="titulo-oque" className="t-titulo-4">O que aconteceu</h2>
        <CampoDeEscolha id="r-servicoId" rotulo="Serviço" valor={c.servicoId ?? ''} aoMudar={escolherServico} erro={erro('servicoId')}
          opcoes={[['', 'Sem serviço'], ...referencias.servicos.map((s) => [String(s.id), s.nome] as [string, string])]} />
        {recentes.length > 0 ? (
          <section className="atd-bloco" aria-labelledby="titulo-recente">
            <h3 id="titulo-recente" className="t-rotulo-m">Mudança recente neste serviço</h3>
            <ul className="flex flex-col gap-2">
              {recentes.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-3">
                  <span className="t-mono-m">{m.numero}</span>
                  <span>{m.titulo}</span>
                  {causa === m.id ? (
                    <>
                      <span className="t-rotulo-p">Possível causa marcada</span>
                      <Botao tipo="terciario" onClick={() => setCausa(null)}>{`Desmarcar ${m.numero}`}</Botao>
                    </>
                  ) : <Botao onClick={() => setCausa(m.id)}>{`Marcar ${m.numero} como causa`}</Botao>}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <CampoDeEscolha id="r-categoriaId" rotulo="Categoria" valor={c.categoriaId ?? ''} aoMudar={set('categoriaId')} erro={erro('categoriaId')}
          opcoes={[['', 'Sem categoria'], ...referencias.categorias.map((x) => [String(x.id), x.nome] as [string, string])]} />
        <CampoDeTexto id="r-titulo" rotulo="Título" valor={c.titulo ?? ''} aoMudar={set('titulo')} erro={erro('titulo')} obrigatorio />
        <CampoLongo id="r-descricao" rotulo="Descrição" valor={c.descricao ?? ''} aoMudar={set('descricao')} erro={erro('descricao')} obrigatorio />
        <CampoDeTexto id="r-sistemasAfetados" rotulo="Sistema afetado" valor={c.sistemasAfetados ?? ''} aoMudar={set('sistemasAfetados')} erro={erro('sistemasAfetados')} />
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="titulo-prioridade">
        <h2 id="titulo-prioridade" className="t-titulo-4">Impacto e urgência</h2>
        <CampoDeEscolha id="r-impacto" rotulo="Impacto" valor={c.impacto ?? 'baixo'} aoMudar={set('impacto')} erro={erro('impacto')}
          opcoes={IMPACTOS.map((x) => [x, ROTULOS_DO_IMPACTO[x]])} />
        <CampoDeEscolha id="r-urgencia" rotulo="Urgência" valor={c.urgencia ?? 'media'} aoMudar={set('urgencia')} erro={erro('urgencia')}
          opcoes={URGENCIAS.map((x) => [x, ROTULOS_DA_URGENCIA[x]])} />
        <p className="t-corpo-m" role="status">{`Prioridade prevista ${prioridade}. Meta de resposta: ${meta('resposta')}. Meta de resolução: ${meta('resolucao')}.`}</p>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="titulo-atribuicao">
        <h2 id="titulo-atribuicao" className="t-titulo-4">Atribuição</h2>
        <CampoDeEscolha id="r-grupoId" rotulo="Grupo" valor={c.grupoId ?? ''} erro={erro('grupoId')} obrigatorio
          opcoes={[['', 'Escolha o grupo'], ...referencias.grupos.map((g) => [String(g.id), g.nome] as [string, string])]}
          aoMudar={(v) => setC((x) => ({ ...x, grupoId: v, responsavelId: '' }))} />
        <CampoDeEscolha id="r-responsavelId" rotulo="Responsável" valor={c.responsavelId ?? ''} aoMudar={set('responsavelId')} erro={erro('responsavelId')}
          opcoes={[['', 'Sem responsável'], ...membros.map((m) => [m.id, m.nome] as [string, string])]} />
      </section>

      {referencias.grupos.length === 0 ? <Faixa tom="alerta">Você não atende incidente em nenhum grupo. Peça ao administrador para revisar o seu acesso.</Faixa> : null}
      <div className="flex flex-wrap gap-3">
        <BotaoLink tipo="terciario" href={rota('filas.do-meu-grupo')}>Cancelar</BotaoLink>
        <Botao type="submit" tipo="primario" carregando={pendente} desabilitado={referencias.grupos.length === 0}>Registrar incidente</Botao>
      </div>
    </form>
  );
}
