'use client';
/**
 * TELA-243, serviços (spec 0031, RF-M16): a tabela com dono, grupo padrão,
 * criticidade (selo com texto), janela e situação, e o diálogo de criar e
 * editar. Nome repetido aparece no campo. Grupo ou dono atual desativado
 * continua escolhível, marcado "(inativo)", para salvar não o apagar.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarServico } from '@/app/_acoes/configuracao';
import { MAXIMO_DE_SISTEMAS, ROTULOS_DAS_CRITICIDADES, sistemasDoTexto } from '@/lib/dominio/administracao/estrutura-telas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import { ComboboxDePessoa, exigirEscolha } from '../combobox-de-pessoa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';
import type { GrupoDeOpcao } from './categorias-de-registro';

export type ServicoNaTela = {
  id: number; nome: string; descricao: string | null; criticidade: keyof typeof ROTULOS_DAS_CRITICIDADES; grupoId: number | null;
  grupo: string | null; dono: { id: string; nome: string } | null; janela: string | null; sistemas: string[]; ativo: boolean; atualizadoEm: string;
};

const TOM_DA_CRITICIDADE = { alta: 'critico', media: 'alerta', baixa: 'neutro' } as const;

export function Servicos({ servicos, grupos, volta }: { servicos: ServicoNaTela[]; grupos: GrupoDeOpcao[]; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [edicao, setEdicao] = useState<{ servico: ServicoNaTela | null } | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});

  function abrir(servico: ServicoNaTela | null) { setErros({}); setEdicao({ servico }); }

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || !edicao || exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    const novos: Partial<Record<string, string>> = {};
    if (!String(fd.get('nome') ?? '').trim()) novos.nome = 'Informe o nome do serviço.';
    const sistemas = sistemasDoTexto(String(fd.get('sistemasTexto') ?? ''));
    if (sistemas.length > MAXIMO_DE_SISTEMAS) novos.sistemas = `Informe até ${MAXIMO_DE_SISTEMAS} sistemas, um por linha.`;
    setErros(novos);
    if (Object.keys(novos).length) { document.getElementById(novos.nome ? 'servico-nome' : 'servico-sistemas')?.focus(); return; }
    fd.delete('sistemasTexto');
    fd.set('sistemas', sistemas.join('\n'));
    const s = edicao.servico;
    if (s) { fd.set('id', String(s.id)); fd.set('atualizadoEm', s.atualizadoEm); }
    iniciar(async () => {
      const r = await salvarServico(null, fd);
      if (!r.ok) {
        const campos = r.campos ?? {};
        if (Object.keys(campos).length) { setErros(campos); return; }
        if (/nome/i.test(r.mensagem) && r.codigo === 'regra_violada') { setErros({ nome: r.mensagem }); return; }
        setMensagem(mensagemDaRecusa(r));
        setEdicao(null);
        return;
      }
      setMensagem({ tom: 'sucesso', texto: s ? 'Serviço salvo.' : 'Serviço criado.' });
      setEdicao(null);
      router.refresh();
    });
  }

  const s = edicao?.servico ?? null;
  const gruposDoDialogo = grupos.filter((g) => g.ativo || g.id === s?.grupoId);
  const erro = (c: string) => (erros[c] ? <p id={`servico-${c}-erro`} className="erro-campo">{erros[c]}</p> : null);
  const descrito = (c: string) => (erros[c] ? `servico-${c}-erro` : undefined);
  return (
    <div className="flex flex-col gap-3">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="flex justify-end"><Botao tipo="primario" onClick={() => abrir(null)}>Novo serviço</Botao></div>
      {servicos.length === 0 ? <p className="t-corpo-m">Nenhum serviço. Os serviços dizem o que a TI atende, quem é o dono e qual grupo recebe os registros.</p> : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">Serviços</caption>
            <thead>
              <tr>
                <th scope="col">Serviço</th><th scope="col">Dono</th><th scope="col">Grupo padrão</th><th scope="col">Criticidade</th>
                <th scope="col">Janela de manutenção</th><th scope="col">Situação</th><th scope="col"><span className="visualmente-oculto">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {servicos.map((v) => (
                <tr key={v.id}>
                  <th scope="row">{v.nome}</th>
                  <td>{v.dono?.nome ?? 'Sem dono'}</td>
                  <td>{v.grupo ?? 'Nenhum'}</td>
                  <td><Selo tom={TOM_DA_CRITICIDADE[v.criticidade]} icone="circle-dot">{ROTULOS_DAS_CRITICIDADES[v.criticidade]}</Selo></td>
                  <td>{v.janela ?? 'Não informada'}</td>
                  <td>{v.ativo ? <Selo tom="sucesso" icone="circle-check">Ativo</Selo> : <Selo tom="neutro" icone="circle-pause">Inativo</Selo>}</td>
                  <td><Botao tipo="terciario" onClick={() => abrir(v)}>Editar<span className="visualmente-oculto">{` ${v.nome}`}</span></Botao></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialogo aberto={edicao !== null} titulo={s ? 'Editar serviço' : 'Novo serviço'} aoFechar={() => setEdicao(null)} bloqueado={pendente} folha>
        {edicao ? (
          <form className="flex flex-col gap-3" noValidate onSubmit={salvar} key={s?.id ?? 'novo'}>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-nome">Nome</label>
              <input id="servico-nome" name="nome" className="controle" maxLength={120} defaultValue={s?.nome ?? ''}
                aria-invalid={Boolean(erros.nome)} aria-describedby={descrito('nome')} />
              {erro('nome')}
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-descricao">Descrição (opcional)</label>
              <textarea id="servico-descricao" name="descricao" className="controle" rows={2} maxLength={1000} defaultValue={s?.descricao ?? ''}
                aria-invalid={Boolean(erros.descricao)} aria-describedby={descrito('descricao')} />
              {erro('descricao')}
            </div>
            <ComboboxDePessoa rotulo="Dono (opcional)" nome="donoId" inicial={s?.dono ?? null} erroExterno={erros.donoId ?? null} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-grupo">Grupo padrão</label>
              <select id="servico-grupo" name="grupoSuporteId" className="controle" defaultValue={s?.grupoId === null || !s ? '' : String(s.grupoId)}>
                <option value="">Nenhum</option>
                {gruposDoDialogo.map((g) => <option key={g.id} value={g.id}>{g.ativo ? g.nome : `${g.nome} (inativo)`}</option>)}
              </select>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-criticidade">Criticidade</label>
              <select id="servico-criticidade" name="criticidade" className="controle" defaultValue={s?.criticidade ?? 'media'}>
                {(Object.keys(ROTULOS_DAS_CRITICIDADES) as (keyof typeof ROTULOS_DAS_CRITICIDADES)[]).map((c) => <option key={c} value={c}>{ROTULOS_DAS_CRITICIDADES[c]}</option>)}
              </select>
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-janela">Janela de manutenção (opcional)</label>
              <input id="servico-janela" name="janelaManutencao" className="controle" maxLength={200} defaultValue={s?.janela ?? ''}
                aria-invalid={Boolean(erros.janelaManutencao)} aria-describedby={descrito('janelaManutencao')} />
              {erro('janelaManutencao')}
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="servico-sistemas">Sistemas afetados (um por linha, opcional)</label>
              <textarea id="servico-sistemas" name="sistemasTexto" className="controle" rows={3} defaultValue={s?.sistemas.join('\n') ?? ''}
                aria-invalid={Boolean(erros.sistemas)} aria-describedby={descrito('sistemas')} />
              {erro('sistemas')}
            </div>
            <label className="opcao"><input type="checkbox" name="ativo" value="true" defaultChecked={s?.ativo ?? true} />Ativo</label>
            <div className="botoes">
              <Botao onClick={() => setEdicao(null)} desabilitado={pendente}>Cancelar</Botao>
              <Botao type="submit" tipo="primario" carregando={pendente}>Salvar</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </div>
  );
}
