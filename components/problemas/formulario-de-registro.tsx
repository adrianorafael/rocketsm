'use client';
/**
 * TELA-116 Registrar problema (spec 0027, RF-PB04 a RF-PB08b). O que foi
 * escrito fica no estado, então a recusa do servidor não apaga nada. Os
 * incidentes vêm da prévia do servidor; o que a pessoa não vê é "não
 * encontrado" e o que ela não atende sai da lista enviada.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition, type FormEvent } from 'react';
import { lerMembrosDoGrupo } from '@/app/_acoes/atendimento';
import { prepararProblema, registrarProblemaNaTela } from '@/app/_acoes/problemas';
import { CampoDeEscolha, CampoDeTexto, CampoLongo } from '@/components/atendimento/mudancas/campos';
import type { PreparacaoDeProblema } from '@/lib/dados/problemas';
import type { ReferenciasDeProblema } from '@/lib/dados/referencias-de-problema';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { ROTULOS_DA_PRIORIDADE, ROTULOS_DA_URGENCIA, ROTULOS_DO_IMPACTO } from '@/lib/dominio/problemas/telas';
import { IMPACTOS, prioridadeDaMatriz, URGENCIAS, type Impacto, type Urgencia } from '@/lib/dominio/registros/prioridade';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';

export const AVISO_DO_RESTRITO = 'O INC é restrito: escreva o título e a descrição sem copiar dados dele.';

type Item = PreparacaoDeProblema['itens'][number];

/** O que impede o incidente de ir na lista; nulo quando vai. */
function motivoDeFora(i: Item): string | null {
  if (!i.encontrado) return 'Incidente não encontrado';
  if (i.ja_tem_problema) return 'Este incidente já está ligado a um problema';
  if (!i.pode_vincular) return 'Você vê este incidente, mas não o atende';
  return null;
}

export function FormularioDeRegistro({ referencias, preparacao, mudanca, voltar }: {
  referencias: ReferenciasDeProblema; preparacao: PreparacaoDeProblema | null; mudanca: string; voltar: string;
}) {
  const router = useRouter();
  const copia = preparacao?.copia ?? null;
  const doGrupo = referencias.grupos.some((g) => g.id === copia?.grupo_id) ? String(copia?.grupo_id)
    : referencias.grupos.length === 1 ? String(referencias.grupos[0]!.id) : '';
  const [c, setC] = useState({
    titulo: copia?.titulo ?? '', descricao: copia?.descricao ?? '',
    servicoId: referencias.servicos.some((s) => s.id === copia?.servico_id) ? String(copia?.servico_id) : '',
    categoriaId: '', sistemasAfetados: '', impacto: copia?.impacto ?? '', urgencia: copia?.urgencia ?? '', grupoId: doGrupo, responsavelId: '',
  });
  const [itens, setItens] = useState<Item[]>(preparacao?.itens ?? []);
  const [numero, setNumero] = useState('');
  const [avisoDaLista, setAvisoDaLista] = useState<string | null>(null);
  const [membros, setMembros] = useState<{ id: string; nome: string }[]>([]);
  const [recusa, setRecusa] = useState<{ mensagem: string; campos: Record<string, string> } | null>(null);
  const [pendente, iniciar] = useTransition();
  const [buscando, buscar] = useTransition();
  const resumo = useRef<HTMLDivElement>(null);
  const set = (nome: keyof typeof c) => (v: string) => setC((x) => ({ ...x, [nome]: v }));

  useEffect(() => {
    let vivo = true;
    const grupo = Number(c.grupoId);
    const ler = grupo > 0 ? lerMembrosDoGrupo(grupo) : Promise.resolve([]);
    void ler.then((m) => { if (vivo) setMembros(m); });
    return () => { vivo = false; };
  }, [c.grupoId]);

  useEffect(() => { if (recusa) resumo.current?.focus(); }, [recusa]);

  const restrito = itens[0]?.sensivel === true;
  const enviados = itens.filter((i) => motivoDeFora(i) === null);
  const prioridade = c.impacto && c.urgencia && referencias.matriz
    ? prioridadeDaMatriz(c.impacto as Impacto, c.urgencia as Urgencia, referencias.matriz) : null;

  function incluir() {
    const n = numeroCanonico(numero);
    if (n === null || rotaDoNumero(n) !== 'incidente') return setAvisoDaLista('Informe o número de um incidente, como INC0004512.');
    if (itens.some((i) => i.numero === n)) return setAvisoDaLista('O incidente já está na lista.');
    buscar(async () => {
      const r = await prepararProblema([n]);
      const item = r.ok ? r.valor.itens[0] : undefined;
      if (!item) return setAvisoDaLista(r.ok ? 'Incidente não encontrado' : r.mensagem);
      setItens((x) => [...x, item]);
      setNumero('');
      setAvisoDaLista(null);
    });
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries(c)) fd.set(k, v);
    fd.set('mudanca', mudanca);
    if (enviados.length > 0) fd.set('incidentes', enviados.map((i) => i.id).join(','));
    iniciar(async () => {
      const r = await registrarProblemaNaTela(null, fd);
      if (!r.ok) {
        setRecusa({ mensagem: r.mensagem, campos: Object.fromEntries(Object.entries(r.campos ?? {}).filter((x): x is [string, string] => Boolean(x[1]))) });
        return;
      }
      const prb = r.valor.numero;
      router.push(prb ? `${rota('problema', { numero: prb })}?registrado=${r.valor.mudancaNaoVinculada ? 'sem_mudanca' : '1'}` : rota('filas'));
    });
  }

  const erro = (nome: string) => recusa?.campos[nome] ?? null;
  const quantos = Object.keys(recusa?.campos ?? {}).length;

  return (
    <form className="flex flex-col gap-6" onSubmit={aoEnviar} noValidate>
      {recusa ? (
        <div ref={resumo} tabIndex={-1} className="faixa tom-critico" role="alert">
          <div className="flex flex-col gap-1">
            <p className="t-corpo-m">{quantos > 0 ? `Revise ${quantos === 1 ? '1 campo' : `${quantos} campos`} antes de registrar o problema.` : recusa.mensagem}</p>
            {quantos > 0 ? <ul>{Object.entries(recusa.campos).map(([nome, texto]) => <li key={nome}><a className="atd-link" href={`#p-${nome}`}>{texto}</a></li>)}</ul> : null}
          </div>
        </div>
      ) : null}
      {restrito ? <Faixa tom="alerta" viva={false}>{AVISO_DO_RESTRITO}</Faixa> : null}
      {mudanca ? <p className="ajuda">{`Depois de registrado, o problema é ligado à mudança ${mudanca} como causada por ela.`}</p> : null}

      <section className="flex flex-col gap-4" aria-labelledby="titulo-dados">
        <h2 id="titulo-dados" className="t-titulo-4">Dados do problema</h2>
        <CampoDeTexto id="p-titulo" rotulo="Título" valor={c.titulo} aoMudar={set('titulo')} erro={erro('titulo')} obrigatorio={enviados.length === 0 || restrito} />
        <CampoLongo id="p-descricao" rotulo="Descrição" valor={c.descricao} aoMudar={set('descricao')} erro={erro('descricao')} />
        <CampoDeEscolha id="p-servicoId" rotulo="Serviço afetado" valor={c.servicoId} aoMudar={set('servicoId')} erro={erro('servicoId')}
          opcoes={[['', 'Escolha o serviço'], ...referencias.servicos.map((s) => [String(s.id), s.nome] as [string, string])]} />
        <CampoDeEscolha id="p-categoriaId" rotulo="Categoria" valor={c.categoriaId} aoMudar={set('categoriaId')} erro={erro('categoriaId')}
          opcoes={[['', 'Sem categoria'], ...referencias.categorias.map((s) => [String(s.id), s.nome] as [string, string])]} />
        <CampoLongo id="p-sistemasAfetados" rotulo="Sistemas afetados" valor={c.sistemasAfetados} aoMudar={set('sistemasAfetados')} erro={erro('sistemasAfetados')} />
        <CampoDeEscolha id="p-impacto" rotulo="Impacto" valor={c.impacto} aoMudar={set('impacto')} erro={erro('impacto')} obrigatorio
          opcoes={[['', 'Escolha o impacto'], ...IMPACTOS.map((i) => [i, ROTULOS_DO_IMPACTO[i]!] as [string, string])]} />
        <CampoDeEscolha id="p-urgencia" rotulo="Urgência" valor={c.urgencia} aoMudar={set('urgencia')} erro={erro('urgencia')} obrigatorio
          opcoes={[['', 'Escolha a urgência'], ...URGENCIAS.map((u) => [u, ROTULOS_DA_URGENCIA[u]!] as [string, string])]} />
        <p className="t-corpo-m" aria-live="polite">{prioridade ? `Prioridade calculada: ${ROTULOS_DA_PRIORIDADE[prioridade]}` : 'A prioridade aparece com impacto e urgência.'}</p>
        <CampoDeEscolha id="p-grupoId" rotulo="Grupo responsável" valor={c.grupoId} erro={erro('grupoId')} obrigatorio
          opcoes={[['', 'Escolha o grupo'], ...referencias.grupos.map((g) => [String(g.id), g.nome] as [string, string])]}
          aoMudar={(v) => setC((x) => ({ ...x, grupoId: v, responsavelId: '' }))} />
        <CampoDeEscolha id="p-responsavelId" rotulo="Responsável" valor={c.responsavelId} aoMudar={set('responsavelId')} erro={erro('responsavelId')}
          opcoes={[['', 'Sem responsável'], ...membros.map((m) => [m.id, m.nome] as [string, string])]} />
      </section>

      <section className="atd-bloco" aria-labelledby="titulo-incidentes" id="p-incidentes">
        <h2 id="titulo-incidentes" className="t-titulo-4">Incidentes</h2>
        {itens.length === 0 ? <p className="t-corpo-m text-texto-secundario">Nenhum incidente. O problema pode ser registrado sem nenhum.</p> : (
          <ul className="flex flex-col gap-2">
            {itens.map((i) => (
              <li key={i.numero} className="flex flex-wrap items-center gap-3">
                <span className="t-mono-m">{i.numero}</span>
                {motivoDeFora(i) ? <span className="ajuda">{motivoDeFora(i)}</span> : null}
                <Botao tipo="terciario" aria-label={`Remover ${i.numero}`} onClick={() => setItens((x) => x.filter((y) => y.numero !== i.numero))}>Remover</Botao>
              </li>
            ))}
          </ul>
        )}
        <CampoDeTexto id="p-numero" rotulo="Vincular incidente" valor={numero} aoMudar={setNumero} erro={avisoDaLista} ajuda="Número, como INC0004512." />
        <div><Botao carregando={buscando} onClick={incluir}>Vincular</Botao></div>
      </section>

      <div className="flex flex-wrap gap-3">
        <BotaoLink tipo="terciario" href={voltar}>Cancelar</BotaoLink>
        <Botao type="submit" tipo="primario" carregando={pendente}>Registrar problema</Botao>
      </div>
    </form>
  );
}
