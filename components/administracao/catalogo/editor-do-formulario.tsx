'use client';
/**
 * TELA-211 (spec 0032, RF-CA11 a RF-CA15): o editor do formulário do item.
 * As perguntas ficam num rascunho ("Salvar rascunho") e só valem para quem
 * pede depois de "Publicar formulário", que cria a versão seguinte; o
 * pedido já feito continua com a versão dele. Antes de publicar, a tela
 * confere a definição pela mesma porta do banco (`problemaDaDefinicao`) e
 * aponta a pergunta com problema.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { publicarFormularioDoItem, salvarRascunhoDoFormulario } from '@/app/_acoes/administracao-catalogo';
import { MAXIMO_DE_COMPARACOES, MAXIMO_DE_OPCOES, MAXIMO_DE_VARIAVEIS, mensagemDoProblema, problemaDaDefinicao, TIPOS_DA_DEFINICAO, type TipoDaDefinicao } from '@/lib/dominio/catalogo/definicao';
import {
  CAMPOS_DE_VALIDACAO, definicaoDoEditor, ehEscolha, nomeTecnicoSugerido, operadoresPara, operadorSemValor, ROTULOS_DOS_OPERADORES,
  ROTULOS_DOS_TIPOS, type ComparacaoEditada, type VariavelEditada,
} from '@/lib/dominio/catalogo/editor-do-formulario';
import { Botao } from '@/components/ui/botao';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

const AVISOS: Record<string, string> = {
  pessoa_ou_grupo_obrigatorio: 'Há pergunta obrigatória de pessoa ou grupo: confira se quem pede consegue escolher.',
  carrinhos_com_versao_antiga: 'Há carrinhos com a versão anterior: quem enviar será pedido para responder de novo.',
  item_anonimo: 'O item aparece sem login: as perguntas ficam visíveis para quem não entrou.',
  condicao_do_modelo_sem_variavel: 'Alguma condição do modelo de tarefas cita uma pergunta que não existe mais.',
};

let sequencia = 0;
const novaChave = () => `p${++sequencia}`;

function Comparacoes({ titulo, lista, anteriores, aoMudar, id }: {
  titulo: string; lista: ComparacaoEditada[]; anteriores: VariavelEditada[]; aoMudar: (l: ComparacaoEditada[]) => void; id: string;
}) {
  const trocar = (k: number, p: Partial<ComparacaoEditada>) => aoMudar(lista.map((c, i) => (i === k ? { ...c, ...p } : c)));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="campo-rotulo">{titulo}</legend>
      {anteriores.length === 0 ? <p className="ajuda">Só pode citar perguntas que vêm antes desta.</p> : null}
      {lista.map((c, k) => {
        const citada = anteriores.find((a) => a.nomeTecnico === c.variavel);
        return (
          <div key={k} className="flex flex-wrap items-end gap-2">
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`${id}-var-${k}`}>Pergunta</label>
              <select id={`${id}-var-${k}`} className="controle" value={c.variavel} onChange={(e) => trocar(k, { variavel: e.target.value })}>
                <option value="">Escolha</option>
                {anteriores.map((a) => <option key={a.chave} value={a.nomeTecnico}>{a.rotulo || a.nomeTecnico}</option>)}
              </select>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor={`${id}-op-${k}`}>Operação</label>
              <select id={`${id}-op-${k}`} className="controle" value={c.operador} onChange={(e) => trocar(k, { operador: e.target.value })}>
                {operadoresPara(citada?.tipo).map((o) => <option key={o} value={o}>{ROTULOS_DOS_OPERADORES[o]}</option>)}
              </select>
            </div>
            {operadorSemValor(c.operador) ? null : citada?.tipo === 'sim_nao' ? (
              <div className="campo">
                <label className="campo-rotulo" htmlFor={`${id}-valor-${k}`}>Valor</label>
                <select id={`${id}-valor-${k}`} className="controle" value={c.valor} onChange={(e) => trocar(k, { valor: e.target.value })}>
                  <option value="">Escolha</option><option value="true">Sim</option><option value="false">Não</option>
                </select>
              </div>
            ) : citada && ehEscolha(citada.tipo) && c.operador !== 'contem' && citada.tipo === 'escolha_unica' ? (
              <div className="campo">
                <label className="campo-rotulo" htmlFor={`${id}-valor-${k}`}>Valor</label>
                <select id={`${id}-valor-${k}`} className="controle" value={c.valor} onChange={(e) => trocar(k, { valor: e.target.value })}>
                  <option value="">Escolha</option>
                  {citada.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo || o.valor}</option>)}
                </select>
              </div>
            ) : (
              <div className="campo">
                <label className="campo-rotulo" htmlFor={`${id}-valor-${k}`}>Valor</label>
                <input id={`${id}-valor-${k}`} className="controle" value={c.valor} maxLength={500}
                  inputMode={citada?.tipo === 'numero' || citada?.tipo === 'grupo' ? 'decimal' : undefined}
                  aria-describedby={citada?.tipo === 'escolha_multipla' && c.operador !== 'contem' ? `${id}-valor-${k}-ajuda` : undefined}
                  onChange={(e) => trocar(k, { valor: e.target.value })} />
                {citada?.tipo === 'escolha_multipla' && c.operador !== 'contem'
                  ? <p id={`${id}-valor-${k}-ajuda`} className="ajuda">Valores separados por vírgula.</p> : null}
              </div>
            )}
            <Botao tipo="terciario" icone="x" onClick={() => aoMudar(lista.filter((_, i) => i !== k))}>Remover</Botao>
          </div>
        );
      })}
      {anteriores.length > 0 && lista.length < MAXIMO_DE_COMPARACOES ? (
        <div><Botao tipo="terciario" onClick={() => aoMudar([...lista, { variavel: '', operador: 'igual', valor: '' }])}>Adicionar comparação</Botao></div>
      ) : null}
    </fieldset>
  );
}

export function EditorDoFormulario({ itemId, atualizadoEm, inicial, temRascunho, versao, volta }: {
  itemId: number; atualizadoEm: string; inicial: VariavelEditada[]; temRascunho: boolean; versao: number | null; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [vars, setVars] = useState<VariavelEditada[]>(inicial);
  const [problema, setProblema] = useState<{ chave: string; texto: string } | null>(null);
  const [mudou, setMudou] = useState(false);

  const mudarVars = (f: (vs: VariavelEditada[]) => VariavelEditada[]) => { setVars(f); setMudou(true); setProblema(null); };
  const mudar = (i: number, p: Partial<VariavelEditada>) => mudarVars((vs) => vs.map((v, j) => (j === i ? { ...v, ...p } : v)));
  function mover(i: number, d: -1 | 1) {
    mudarVars((vs) => {
      const j = i + d;
      if (j < 0 || j >= vs.length) return vs;
      const c = [...vs];
      [c[i], c[j]] = [c[j]!, c[i]!];
      return c;
    });
  }
  function adicionar() {
    mudarVars((vs) => [...vs, {
      chave: novaChave(), nomeTecnico: '', rotulo: '', ajuda: '', tipo: 'texto', obrigatoria: false, opcoes: [], validacao: {}, visibilidade: [], obrigatoriaQuando: [],
    }]);
  }

  function conferir(): boolean {
    const p = problemaDaDefinicao(definicaoDoEditor(vars));
    if (!p) return true;
    const v = vars[p.posicao - 1];
    setProblema({ chave: v?.chave ?? '', texto: mensagemDoProblema(p, v?.rotulo || null) });
    document.getElementById(v ? `pergunta-${v.chave}` : 'formulario-problema')?.focus();
    return false;
  }

  function salvarEPublicar(publicar: boolean) {
    if (pendente || (!publicar && !mudou)) return;
    if (publicar && !conferir()) return;
    setMensagem(null);
    iniciar(async () => {
      let versaoDoPai = atualizadoEm;
      if (mudou || (publicar && !temRascunho)) {
        const fd = new FormData();
        fd.set('itemId', String(itemId)); fd.set('atualizadoEm', versaoDoPai); fd.set('variaveis', JSON.stringify(definicaoDoEditor(vars)));
        const r = await salvarRascunhoDoFormulario(null, fd);
        if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
        versaoDoPai = r.valor.atualizado_em;
        setMudou(false);
      }
      if (!publicar) { setMensagem({ tom: 'sucesso', texto: 'Rascunho salvo. Quem pede continua vendo a versão publicada.' }); router.refresh(); return; }
      const fd = new FormData();
      fd.set('itemId', String(itemId)); fd.set('atualizadoEm', versaoDoPai);
      const r = await publicarFormularioDoItem(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); router.refresh(); return; }
      const avisos = r.valor.avisos.map((a) => AVISOS[a] ?? a);
      setMensagem({ tom: 'sucesso', texto: [`Versão ${r.valor.versao} publicada. Pedidos já feitos continuam com a versão deles.`, ...avisos].join(' ') });
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <p className="t-corpo-m">
        {`${versao ? `Versão publicada: ${versao}.` : 'Ainda sem versão publicada.'}${temRascunho ? ' Há um rascunho salvo, mostrado abaixo.' : ''}`}
      </p>
      {problema ? <p id="formulario-problema" tabIndex={-1} className="erro-campo" role="alert">{problema.texto}</p> : null}
      {vars.length === 0 ? <p className="t-corpo-m">Sem perguntas: quem pede só confirma o pedido.</p> : null}
      <ol className="flex flex-col gap-3">
        {vars.map((v, i) => {
          const campos = CAMPOS_DE_VALIDACAO[v.tipo] ?? [];
          const comProblema = problema?.chave === v.chave;
          return (
            <li key={v.chave} id={`pergunta-${v.chave}`} tabIndex={-1} className="cartao cartao-p flex flex-col gap-3"
              aria-label={`Pergunta ${i + 1}${v.rotulo ? `: ${v.rotulo}` : ''}`} aria-describedby={comProblema ? 'formulario-problema' : undefined}>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`rotulo-${v.chave}`}>Pergunta</label>
                  <input id={`rotulo-${v.chave}`} className="controle" maxLength={160} value={v.rotulo}
                    onChange={(e) => {
                      const sugerido = nomeTecnicoSugerido(v.rotulo);
                      mudar(i, { rotulo: e.target.value, ...(v.nomeTecnico === '' || v.nomeTecnico === sugerido ? { nomeTecnico: nomeTecnicoSugerido(e.target.value) } : {}) });
                    }} />
                </div>
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`nome-${v.chave}`}>Nome técnico</label>
                  <input id={`nome-${v.chave}`} className="controle font-mono" maxLength={60} value={v.nomeTecnico} aria-describedby={`nome-${v.chave}-ajuda`}
                    onChange={(e) => mudar(i, { nomeTecnico: e.target.value.trim() })} />
                  <p id={`nome-${v.chave}-ajuda`} className="ajuda">Usado nas condições e no modelo de tarefas. Letras minúsculas, números e _.</p>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`tipo-${v.chave}`}>Tipo de resposta</label>
                  <select id={`tipo-${v.chave}`} className="controle" value={v.tipo}
                    onChange={(e) => mudar(i, { tipo: e.target.value as TipoDaDefinicao, validacao: {}, opcoes: ehEscolha(e.target.value) ? (v.opcoes.length ? v.opcoes : [{ valor: '', rotulo: '', ativa: true }]) : [] })}>
                    {TIPOS_DA_DEFINICAO.map((t) => <option key={t} value={t}>{ROTULOS_DOS_TIPOS[t]}</option>)}
                  </select>
                </div>
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`ajuda-${v.chave}`}>Ajuda (opcional)</label>
                  <input id={`ajuda-${v.chave}`} className="controle" maxLength={500} value={v.ajuda} onChange={(e) => mudar(i, { ajuda: e.target.value })} />
                </div>
              </div>
              <label className="opcao"><input type="checkbox" checked={v.obrigatoria} onChange={(e) => mudar(i, { obrigatoria: e.target.checked })} /> Obrigatória</label>
              {ehEscolha(v.tipo) ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="campo-rotulo">Opções</legend>
                  {v.opcoes.map((o, k) => {
                    const trocar = (p: Partial<typeof o>) => mudar(i, { opcoes: v.opcoes.map((x, y) => (y === k ? { ...x, ...p } : x)) });
                    return (
                      <div key={k} className="flex flex-wrap items-end gap-2">
                        <div className="campo">
                          <label className="campo-rotulo" htmlFor={`op-rotulo-${v.chave}-${k}`}>Texto</label>
                          <input id={`op-rotulo-${v.chave}-${k}`} className="controle" maxLength={160} value={o.rotulo}
                            onChange={(e) => trocar({ rotulo: e.target.value, ...(o.valor === '' || o.valor === nomeTecnicoSugerido(o.rotulo) ? { valor: nomeTecnicoSugerido(e.target.value) } : {}) })} />
                        </div>
                        <div className="campo">
                          <label className="campo-rotulo" htmlFor={`op-valor-${v.chave}-${k}`}>Valor gravado</label>
                          <input id={`op-valor-${v.chave}-${k}`} className="controle font-mono" maxLength={100} value={o.valor} onChange={(e) => trocar({ valor: e.target.value })} />
                        </div>
                        <label className="opcao"><input type="checkbox" checked={o.ativa} onChange={(e) => trocar({ ativa: e.target.checked })} /> Ativa</label>
                        <Botao tipo="terciario" icone="x" desabilitado={v.opcoes.length === 1}
                          onClick={() => v.opcoes.length > 1 && mudar(i, { opcoes: v.opcoes.filter((_, y) => y !== k) })}>Remover opção</Botao>
                      </div>
                    );
                  })}
                  {v.opcoes.length < MAXIMO_DE_OPCOES ? (
                    <div><Botao tipo="terciario" onClick={() => mudar(i, { opcoes: [...v.opcoes, { valor: '', rotulo: '', ativa: true }] })}>Adicionar opção</Botao></div>
                  ) : null}
                </fieldset>
              ) : null}
              {campos.length ? (
                <fieldset className="flex flex-wrap items-end gap-3">
                  <legend className="campo-rotulo">Regras da resposta (opcional)</legend>
                  {campos.map((c) => c.tipo === 'booleano' ? (
                    <label key={c.chave} className="opcao">
                      <input type="checkbox" checked={v.validacao[c.chave] === 'true'}
                        onChange={(e) => mudar(i, { validacao: { ...v.validacao, [c.chave]: e.target.checked ? 'true' : '' } })} />
                      {` ${c.rotulo}`}
                    </label>
                  ) : (
                    <div key={c.chave} className="campo">
                      <label className="campo-rotulo" htmlFor={`val-${c.chave}-${v.chave}`}>{c.rotulo}</label>
                      <input id={`val-${c.chave}-${v.chave}`} className="controle" inputMode={c.tipo === 'inteiro' ? 'numeric' : 'decimal'}
                        value={v.validacao[c.chave] ?? ''} onChange={(e) => mudar(i, { validacao: { ...v.validacao, [c.chave]: e.target.value } })} />
                    </div>
                  ))}
                </fieldset>
              ) : null}
              <Comparacoes id={`vis-${v.chave}`} titulo="Mostrar só quando (opcional)" lista={v.visibilidade} anteriores={vars.slice(0, i)}
                aoMudar={(l) => mudar(i, { visibilidade: l })} />
              <Comparacoes id={`obr-${v.chave}`} titulo="Obrigatória só quando (opcional)" lista={v.obrigatoriaQuando} anteriores={vars.slice(0, i)}
                aoMudar={(l) => mudar(i, { obrigatoriaQuando: l })} />
              <div className="flex flex-wrap gap-2">
                <Botao tipo="terciario" icone="chevron-up" desabilitado={i === 0} onClick={() => i > 0 && mover(i, -1)}>Subir</Botao>
                <Botao tipo="terciario" icone="chevron-down" desabilitado={i === vars.length - 1} onClick={() => i < vars.length - 1 && mover(i, 1)}>Descer</Botao>
                <Botao tipo="terciario" icone="x" onClick={() => mudarVars((vs) => vs.filter((_, j) => j !== i))}>Remover pergunta</Botao>
              </div>
            </li>
          );
        })}
      </ol>
      {vars.length < MAXIMO_DE_VARIAVEIS ? <div><Botao onClick={adicionar}>Adicionar pergunta</Botao></div> : null}
      <div className="botoes">
        <Botao onClick={() => salvarEPublicar(false)} carregando={pendente} desabilitado={!mudou}>Salvar rascunho</Botao>
        <Botao tipo="primario" onClick={() => salvarEPublicar(true)} carregando={pendente}>Publicar formulário</Botao>
      </div>
    </>
  );
}
