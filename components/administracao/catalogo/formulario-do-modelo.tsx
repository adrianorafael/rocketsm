'use client';
/**
 * TELA-213 (spec 0032, RF-CA18 e RF-CA19): o modelo de tarefas. Cada tarefa
 * tem a etapa (tarefas da mesma etapa abrem juntas), o título, o grupo e,
 * opcional, a condição pelas respostas do formulário (C2). "Subir" e
 * "Descer" trocam a ordem dentro da lista. O banco confere tudo de novo
 * (`public.salvar_modelo_de_tarefas`): etapas contínuas, grupo de
 * atendimento, condição e lote.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarModeloDeTarefas } from '@/app/_acoes/administracao-catalogo';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type ComparacaoNaTela = { variavel: string; operador: string; valor?: unknown };
export type TarefaNaTela = {
  chave: string; id?: number; etapa: number; titulo: string; descricao: string; grupoId: number | null; condicao: ComparacaoNaTela[];
};
export type ModeloNaTela = { id: number; nome: string; descricao: string | null; ativo: boolean; atualizadoEm: string; tarefas: TarefaNaTela[] };

const OPERADORES: { valor: string; rotulo: string; semValor?: true }[] = [
  { valor: 'igual', rotulo: 'é igual a' }, { valor: 'diferente', rotulo: 'é diferente de' }, { valor: 'contem', rotulo: 'contém' },
  { valor: 'maior', rotulo: 'é maior que' }, { valor: 'menor', rotulo: 'é menor que' },
  { valor: 'preenchida', rotulo: 'está preenchida', semValor: true }, { valor: 'nao_preenchida', rotulo: 'não está preenchida', semValor: true },
];
const MAXIMO_DE_TAREFAS = 100;
let sequencia = 0;
const novaChave = () => `nova-${++sequencia}`;

/** Etapas contínuas a partir de 1, na ordem em que aparecem (a tela renumera ao gravar). */
export function etapasContinuas(tarefas: readonly { etapa: number }[]): number[] {
  const distintas = [...new Set(tarefas.map((t) => t.etapa))].sort((a, b) => a - b);
  return tarefas.map((t) => distintas.indexOf(t.etapa) + 1);
}

export function FormularioDoModelo({ modelo, grupos, variaveis, volta }: {
  modelo: ModeloNaTela | null; grupos: { id: number; nome: string }[]; variaveis: string[]; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [nome, setNome] = useState(modelo?.nome ?? '');
  const [descricao, setDescricao] = useState(modelo?.descricao ?? '');
  const [ativo, setAtivo] = useState(modelo?.ativo ?? true);
  const [tarefas, setTarefas] = useState<TarefaNaTela[]>(
    modelo?.tarefas.length ? modelo.tarefas : [{ chave: novaChave(), etapa: 1, titulo: '', descricao: '', grupoId: null, condicao: [] }],
  );
  const [erro, setErro] = useState<string | null>(null);

  const mudar = (i: number, parcial: Partial<TarefaNaTela>) => setTarefas((ts) => ts.map((t, j) => (j === i ? { ...t, ...parcial } : t)));
  function mover(i: number, d: -1 | 1) {
    setTarefas((ts) => {
      const j = i + d;
      if (j < 0 || j >= ts.length) return ts;
      const copia = [...ts];
      [copia[i], copia[j]] = [copia[j]!, copia[i]!];
      return copia;
    });
  }

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente) return;
    let problema: string | null = null;
    if (!nome.trim()) problema = 'Informe o nome do modelo.';
    else if (tarefas.some((t) => !t.titulo.trim())) problema = 'Toda tarefa precisa de título.';
    else if (tarefas.some((t) => t.grupoId === null)) problema = 'Toda tarefa precisa de um grupo.';
    else if (tarefas.some((t) => t.condicao.some((c) => !c.variavel))) problema = 'Complete a condição das tarefas ou remova a comparação.';
    setErro(problema);
    if (problema) { document.getElementById('modelo-erro')?.focus(); return; }
    const etapas = etapasContinuas(tarefas);
    const fd = new FormData();
    if (modelo) { fd.set('id', String(modelo.id)); fd.set('atualizadoEm', modelo.atualizadoEm); }
    fd.set('dados', JSON.stringify({
      nome: nome.trim(), descricao: descricao.trim() || null, ativo,
      etapas: tarefas.map((t, i) => ({
        ...(t.id ? { id: t.id } : {}), ordem: etapas[i], titulo: t.titulo.trim(), descricao: t.descricao.trim() || null, grupo_id: t.grupoId,
        condicao: t.condicao.length ? t.condicao.map((c) => (OPERADORES.find((o) => o.valor === c.operador)?.semValor
          ? { variavel: c.variavel, operador: c.operador } : { variavel: c.variavel, operador: c.operador, valor: c.valor ?? '' })) : null,
      })),
    }));
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarModeloDeTarefas(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: modelo ? 'Modelo salvo.' : 'Modelo criado.' });
      if (!modelo) router.replace(rota('administracao.modelo', { modelo: String(r.valor.id) }));
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
        <div className="cartao cartao-p flex flex-col gap-3">
          <div className="campo">
            <label className="campo-rotulo" htmlFor="modelo-nome">Nome</label>
            <input id="modelo-nome" className="controle" maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="modelo-descricao">Descrição (opcional)</label>
            <textarea id="modelo-descricao" className="controle" rows={2} maxLength={500} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </div>
          <label className="opcao"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} /> Ativo</label>
        </div>
        <section className="flex flex-col gap-3" aria-labelledby="modelo-tarefas">
          <h2 id="modelo-tarefas" className="t-titulo-4">Tarefas</h2>
          <p className="ajuda">Tarefas com a mesma etapa abrem juntas; a etapa seguinte abre quando todas as da anterior terminam.</p>
          <ol className="flex flex-col gap-3">
            {tarefas.map((t, i) => (
              <li key={t.chave} className="cartao cartao-p flex flex-col gap-3" aria-label={`Tarefa ${i + 1}`}>
                <div className="grid gap-3 md:grid-cols-[8rem_1fr]">
                  <div className="campo">
                    <label className="campo-rotulo" htmlFor={`etapa-${t.chave}`}>Etapa</label>
                    <input id={`etapa-${t.chave}`} className="controle" type="number" min={1} max={50} value={t.etapa}
                      onChange={(e) => mudar(i, { etapa: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
                  </div>
                  <div className="campo">
                    <label className="campo-rotulo" htmlFor={`titulo-${t.chave}`}>Título</label>
                    <input id={`titulo-${t.chave}`} className="controle" maxLength={160} value={t.titulo} onChange={(e) => mudar(i, { titulo: e.target.value })} />
                  </div>
                </div>
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`grupo-${t.chave}`}>Grupo</label>
                  <select id={`grupo-${t.chave}`} className="controle" value={t.grupoId ?? ''} onChange={(e) => mudar(i, { grupoId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Escolha o grupo</option>
                    {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`descricao-${t.chave}`}>Descrição (opcional)</label>
                  <textarea id={`descricao-${t.chave}`} className="controle" rows={2} maxLength={2000} value={t.descricao} onChange={(e) => mudar(i, { descricao: e.target.value })} />
                </div>
                <fieldset className="flex flex-col gap-2">
                  <legend className="campo-rotulo">Condição (opcional)</legend>
                  {t.condicao.length === 0 ? <p className="ajuda">Sem condição: a tarefa sempre abre.</p> : null}
                  {t.condicao.map((c, k) => {
                    const op = OPERADORES.find((o) => o.valor === c.operador);
                    const trocar = (parcial: Partial<ComparacaoNaTela>) => mudar(i, { condicao: t.condicao.map((x, y) => (y === k ? { ...x, ...parcial } : x)) });
                    return (
                      <div key={k} className="flex flex-wrap items-end gap-2">
                        <div className="campo">
                          <label className="campo-rotulo" htmlFor={`cond-var-${t.chave}-${k}`}>Pergunta</label>
                          <select id={`cond-var-${t.chave}-${k}`} className="controle" value={c.variavel} onChange={(e) => trocar({ variavel: e.target.value })}>
                            <option value="">Escolha</option>
                            {(variaveis.includes(c.variavel) || !c.variavel ? variaveis : [c.variavel, ...variaveis]).map((v) => <option key={v} value={v}>{v}</option>)}
                          </select>
                        </div>
                        <div className="campo">
                          <label className="campo-rotulo" htmlFor={`cond-op-${t.chave}-${k}`}>Operação</label>
                          <select id={`cond-op-${t.chave}-${k}`} className="controle" value={c.operador} onChange={(e) => trocar({ operador: e.target.value })}>
                            {OPERADORES.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                          </select>
                        </div>
                        {op?.semValor ? null : (
                          <div className="campo">
                            <label className="campo-rotulo" htmlFor={`cond-valor-${t.chave}-${k}`}>Valor</label>
                            <input id={`cond-valor-${t.chave}-${k}`} className="controle" value={String(c.valor ?? '')} maxLength={500}
                              onChange={(e) => trocar({ valor: e.target.value })} />
                          </div>
                        )}
                        <Botao tipo="terciario" icone="x" onClick={() => mudar(i, { condicao: t.condicao.filter((_, y) => y !== k) })}>Remover comparação</Botao>
                      </div>
                    );
                  })}
                  {t.condicao.length < 10 ? (
                    <div><Botao tipo="terciario" onClick={() => mudar(i, { condicao: [...t.condicao, { variavel: '', operador: 'igual', valor: '' }] })}>Adicionar comparação</Botao></div>
                  ) : null}
                </fieldset>
                <div className="flex flex-wrap gap-2">
                  <Botao tipo="terciario" icone="chevron-up" desabilitado={i === 0} onClick={() => i > 0 && mover(i, -1)}>Subir</Botao>
                  <Botao tipo="terciario" icone="chevron-down" desabilitado={i === tarefas.length - 1} onClick={() => i < tarefas.length - 1 && mover(i, 1)}>Descer</Botao>
                  <Botao tipo="terciario" icone="x" desabilitado={tarefas.length === 1}
                    onClick={() => tarefas.length > 1 && setTarefas((ts) => ts.filter((_, j) => j !== i))}>Remover tarefa</Botao>
                </div>
              </li>
            ))}
          </ol>
          {tarefas.length < MAXIMO_DE_TAREFAS ? (
            <div>
              <Botao onClick={() => setTarefas((ts) => [...ts, {
                chave: novaChave(), etapa: Math.max(...ts.map((x) => x.etapa)), titulo: '', descricao: '', grupoId: null, condicao: [],
              }])}>Adicionar tarefa</Botao>
            </div>
          ) : null}
        </section>
        {erro ? <p id="modelo-erro" tabIndex={-1} className="erro-campo" role="alert">{erro}</p> : null}
        <div className="botoes"><Botao type="submit" tipo="primario" carregando={pendente}>{modelo ? 'Salvar modelo' : 'Criar modelo'}</Botao></div>
      </form>
    </>
  );
}
