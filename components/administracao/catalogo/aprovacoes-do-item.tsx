'use client';
/**
 * TELA-212 (spec 0032, RF-CA16 e RF-CA17): os níveis de aprovação do item,
 * cada um com o modo (todos ou qualquer um), o prazo e as regras de quem
 * aprova, e o substituto do item. Tirar todos os níveis de um item que
 * tinha aprovação pede confirmação. O banco confere tudo de novo
 * (`public.salvar_aprovacoes_do_item`): grupo, pessoa e serviço ativos,
 * lote e a lista fechada de modos.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { salvarAprovacoesDoItem } from '@/app/_acoes/administracao-catalogo';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { ComboboxDePessoa, exigirEscolha } from '../combobox-de-pessoa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type TipoDeAprovador = 'gestor_beneficiario' | 'gestor_solicitante' | 'dono_servico' | 'grupo' | 'pessoa_fixa';
export type RegraNaTela = { chave: string; tipo: TipoDeAprovador; grupoId: number | null; pessoa: { id: string; nome: string } | null; servicoId: number | null };
export type NivelNaTela = { chave: string; modo: 'todos' | 'qualquer_um'; prazoHoras: number; exigeJustificativa: boolean; regras: RegraNaTela[] };

const TIPOS: { valor: TipoDeAprovador; rotulo: string }[] = [
  { valor: 'gestor_beneficiario', rotulo: 'Gestor de quem recebe' }, { valor: 'gestor_solicitante', rotulo: 'Gestor de quem pede' },
  { valor: 'dono_servico', rotulo: 'Dono do serviço' }, { valor: 'grupo', rotulo: 'Um grupo' }, { valor: 'pessoa_fixa', rotulo: 'Uma pessoa' },
];
let sequencia = 0;
const novaChave = () => `n${++sequencia}`;
const novaRegra = (): RegraNaTela => ({ chave: novaChave(), tipo: 'gestor_beneficiario', grupoId: null, pessoa: null, servicoId: null });

export function AprovacoesDoItem({ itemId, atualizadoEm, inicial, substituto, grupos, servicos, volta }: {
  itemId: number; atualizadoEm: string; inicial: NivelNaTela[]; substituto: { id: string; nome: string } | null;
  grupos: { id: number; nome: string }[]; servicos: { id: number; nome: string }[]; volta: string;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [niveis, setNiveis] = useState<NivelNaTela[]>(inicial);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const mudarNivel = (i: number, p: Partial<NivelNaTela>) => setNiveis((ns) => ns.map((n, j) => (j === i ? { ...n, ...p } : n)));
  const mudarRegra = (i: number, k: number, p: Partial<RegraNaTela>) =>
    mudarNivel(i, { regras: niveis[i]!.regras.map((r, y) => (y === k ? { ...r, ...p } : r)) });

  function enviar(confirmaSemAprovacao: boolean) {
    const dados = new FormData(form.current ?? undefined);
    const lista = niveis.map((n) => ({
      modo: n.modo, prazo_horas: n.prazoHoras, exige_justificativa: n.exigeJustificativa,
      regras: n.regras.map((r) => r.tipo === 'grupo' ? { tipo_aprovador: 'grupo', grupo_id: r.grupoId }
        : r.tipo === 'dono_servico' ? { tipo_aprovador: 'dono_servico', servico_id: r.servicoId }
          : r.tipo === 'pessoa_fixa' ? { tipo_aprovador: 'pessoa_fixa', pessoa_id: String(dados.get(`pessoa-${r.chave}`) ?? '') }
            : { tipo_aprovador: r.tipo }),
    }));
    const fd = new FormData();
    fd.set('itemId', String(itemId)); fd.set('atualizadoEm', atualizadoEm); fd.set('niveis', JSON.stringify(lista));
    fd.set('substitutoId', String(dados.get('substituto') ?? '')); fd.set('confirmaSemAprovacao', String(confirmaSemAprovacao));
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarAprovacoesDoItem(null, fd);
      setConfirmar(false);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: r.valor.niveis ? `Aprovações salvas: ${r.valor.niveis} ${r.valor.niveis === 1 ? 'nível' : 'níveis'}.` : 'Item salvo sem aprovação.' });
      router.refresh();
    });
  }

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente || exigirEscolha(form.current)) return;
    const dados = new FormData(form.current ?? undefined);
    let problema: string | null = null;
    for (const n of niveis) {
      if (n.regras.length === 0) problema = 'Todo nível precisa de ao menos uma regra.';
      else if (n.regras.some((r) => (r.tipo === 'grupo' && r.grupoId === null) || (r.tipo === 'dono_servico' && r.servicoId === null)
        || (r.tipo === 'pessoa_fixa' && !dados.get(`pessoa-${r.chave}`)))) problema = 'Complete cada regra: escolha o grupo, o serviço ou a pessoa.';
      if (problema) break;
    }
    setErro(problema);
    if (problema) { document.getElementById('aprovacoes-erro')?.focus(); return; }
    if (niveis.length === 0 && inicial.length > 0) { setConfirmar(true); return; }
    enviar(false);
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form ref={form} className="flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
        {niveis.length === 0 ? <p className="t-corpo-m">Sem aprovação: o pedido segue direto para o atendimento.</p> : null}
        <ol className="flex flex-col gap-3">
          {niveis.map((n, i) => (
            <li key={n.chave} className="cartao cartao-p flex flex-col gap-3">
              <h2 className="t-titulo-4">{`Nível ${i + 1}`}</h2>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`modo-${n.chave}`}>Quem precisa aprovar</label>
                  <select id={`modo-${n.chave}`} className="controle" value={n.modo} onChange={(e) => mudarNivel(i, { modo: e.target.value as NivelNaTela['modo'] })}>
                    <option value="todos">Todos aprovam</option><option value="qualquer_um">Qualquer um aprova</option>
                  </select>
                </div>
                <div className="campo">
                  <label className="campo-rotulo" htmlFor={`prazo-${n.chave}`}>Prazo (horas)</label>
                  <input id={`prazo-${n.chave}`} className="controle" type="number" min={1} max={720} value={n.prazoHoras}
                    onChange={(e) => mudarNivel(i, { prazoHoras: Math.max(1, Math.min(720, Number(e.target.value) || 1)) })} />
                </div>
              </div>
              <label className="opcao">
                <input type="checkbox" checked={n.exigeJustificativa} onChange={(e) => mudarNivel(i, { exigeJustificativa: e.target.checked })} /> Exige justificativa ao recusar
              </label>
              <fieldset className="flex flex-col gap-2">
                <legend className="campo-rotulo">Regras</legend>
                {n.regras.map((r, k) => (
                  <div key={r.chave} className="flex flex-wrap items-end gap-2">
                    <div className="campo">
                      <label className="campo-rotulo" htmlFor={`tipo-${r.chave}`}>Quem aprova</label>
                      <select id={`tipo-${r.chave}`} className="controle" value={r.tipo} onChange={(e) => mudarRegra(i, k, { tipo: e.target.value as TipoDeAprovador })}>
                        {TIPOS.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
                      </select>
                    </div>
                    {r.tipo === 'grupo' ? (
                      <div className="campo">
                        <label className="campo-rotulo" htmlFor={`grupo-${r.chave}`}>Grupo</label>
                        <select id={`grupo-${r.chave}`} className="controle" value={r.grupoId ?? ''} onChange={(e) => mudarRegra(i, k, { grupoId: e.target.value ? Number(e.target.value) : null })}>
                          <option value="">Escolha</option>
                          {grupos.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                        </select>
                      </div>
                    ) : r.tipo === 'dono_servico' ? (
                      <div className="campo">
                        <label className="campo-rotulo" htmlFor={`servico-${r.chave}`}>Serviço</label>
                        <select id={`servico-${r.chave}`} className="controle" value={r.servicoId ?? ''} onChange={(e) => mudarRegra(i, k, { servicoId: e.target.value ? Number(e.target.value) : null })}>
                          <option value="">Escolha</option>
                          {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                        </select>
                      </div>
                    ) : r.tipo === 'pessoa_fixa' ? (
                      <ComboboxDePessoa rotulo="Pessoa" nome={`pessoa-${r.chave}`} inicial={r.pessoa} />
                    ) : null}
                    <Botao tipo="terciario" icone="x" desabilitado={n.regras.length === 1}
                      onClick={() => n.regras.length > 1 && mudarNivel(i, { regras: n.regras.filter((_, y) => y !== k) })}>Remover regra</Botao>
                  </div>
                ))}
                {n.regras.length < 20 ? <div><Botao tipo="terciario" onClick={() => mudarNivel(i, { regras: [...n.regras, novaRegra()] })}>Adicionar regra</Botao></div> : null}
              </fieldset>
              <div><Botao tipo="terciario" icone="x" onClick={() => setNiveis((ns) => ns.filter((_, j) => j !== i))}>Remover nível</Botao></div>
            </li>
          ))}
        </ol>
        {niveis.length < 10 ? (
          <div>
            <Botao onClick={() => setNiveis((ns) => [...ns, { chave: novaChave(), modo: 'todos', prazoHoras: 48, exigeJustificativa: true, regras: [novaRegra()] }])}>
              Adicionar nível
            </Botao>
          </div>
        ) : null}
        <section className="cartao cartao-p flex flex-col gap-2" aria-labelledby="aprovacoes-substituto">
          <h2 id="aprovacoes-substituto" className="t-titulo-4">Substituto</h2>
          <p className="ajuda">Recebe a aprovação quando a regra não acha quem aprove (gestor ausente, pessoa inativa).</p>
          <ComboboxDePessoa rotulo="Aprovador substituto (opcional)" nome="substituto" inicial={substituto} />
        </section>
        {erro ? <p id="aprovacoes-erro" tabIndex={-1} className="erro-campo" role="alert">{erro}</p> : null}
        <div className="botoes"><Botao type="submit" tipo="primario" carregando={pendente}>Salvar aprovações</Botao></div>
      </form>
      <Dialogo aberto={confirmar} titulo="Deixar o item sem aprovação?" aoFechar={() => setConfirmar(false)} bloqueado={pendente}>
        <p className="t-corpo-m">Os pedidos novos seguem direto para o atendimento. Os que já esperam aprovação continuam como estão.</p>
        <div className="botoes">
          <Botao onClick={() => setConfirmar(false)} desabilitado={pendente}>Cancelar</Botao>
          <Botao tipo="critico" onClick={() => enviar(true)} carregando={pendente}>Salvar sem aprovação</Botao>
        </div>
      </Dialogo>
    </>
  );
}
