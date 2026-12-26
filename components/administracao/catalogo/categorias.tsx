'use client';
/**
 * TELA-209, aba Categorias (spec 0032, RF-CA04 e RF-CA05): as categorias
 * por portal, com "Subir", "Descer", editar e criar. O ícone sai de uma
 * lista fechada (a mesma do banco). Cada linha leva a própria versão.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { moverCategoriaDoCatalogo, salvarCategoriaDoCatalogo } from '@/app/_acoes/administracao-catalogo';
import { ICONES_DE_CATEGORIA, ROTULOS_DOS_ICONES } from '@/lib/dominio/catalogo/administracao';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Icone, iconeConhecido } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type CategoriaNaTela = {
  id: number; portalId: number; nome: string; descricao: string | null; icone: string | null; ativo: boolean; atualizadoEm: string; itens: number;
};
type Edicao = { categoria: CategoriaNaTela | null; portalId: number };

export function Categorias({ categorias, portais, volta }: {
  categorias: CategoriaNaTela[]; portais: { id: number; nome: string }[]; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erroNome, setErroNome] = useState<string | null>(null);

  function mover(c: CategoriaNaTela, direcao: 'subir' | 'descer') {
    if (pendente) return;
    const fd = new FormData();
    fd.set('id', String(c.id)); fd.set('atualizadoEm', c.atualizadoEm); fd.set('direcao', direcao);
    setMensagem(null);
    iniciar(async () => {
      const r = await moverCategoriaDoCatalogo(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: r.valor.movida ? `"${c.nome}" mudou de posição.` : `"${c.nome}" já está na ponta.` });
      router.refresh();
    });
  }

  function salvar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente || !edicao) return;
    const fd = new FormData(ev.currentTarget);
    const nome = String(fd.get('nome') ?? '').trim();
    if (!nome) { setErroNome('Informe o nome da categoria.'); document.getElementById('categoria-nome')?.focus(); return; }
    setErroNome(null);
    if (edicao.categoria) { fd.set('id', String(edicao.categoria.id)); fd.set('atualizadoEm', edicao.categoria.atualizadoEm); }
    else fd.set('portalId', String(edicao.portalId));
    iniciar(async () => {
      const r = await salvarCategoriaDoCatalogo(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); setEdicao(null); return; }
      setMensagem({ tom: 'sucesso', texto: edicao.categoria ? 'Categoria salva.' : 'Categoria criada.' });
      setEdicao(null);
      router.refresh();
    });
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {portais.length === 0 ? <p className="t-corpo-m">Crie um portal antes das categorias.</p> : portais.map((p) => {
        const doPortal = categorias.filter((c) => c.portalId === p.id);
        return (
          <section key={p.id} className="flex flex-col gap-2" aria-labelledby={`portal-${p.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id={`portal-${p.id}`} className="t-titulo-4">{p.nome}</h2>
              <Botao onClick={() => setEdicao({ categoria: null, portalId: p.id })}>Nova categoria</Botao>
            </div>
            {doPortal.length === 0 ? <p className="t-corpo-m">Nenhuma categoria neste portal.</p> : (
              <ol className="flex flex-col gap-2">
                {doPortal.map((c, i) => (
                  <li key={c.id} className="cartao cartao-p flex flex-wrap items-center gap-3">
                    <Icone nome={iconeConhecido(c.icone)} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-corpo-m">{c.nome}</span>
                      <span className="ajuda">{`${c.itens} ${c.itens === 1 ? 'item' : 'itens'}`}</span>
                    </span>
                    {c.ativo ? null : <Selo tom="neutro" icone="circle-pause">Inativa</Selo>}
                    <span className="flex flex-wrap gap-1">
                      <Botao tipo="terciario" icone="chevron-up" desabilitado={i === 0 || pendente} onClick={() => i > 0 && mover(c, 'subir')}>
                        <span className="visualmente-oculto">{`Subir ${c.nome}`}</span><span aria-hidden="true">Subir</span>
                      </Botao>
                      <Botao tipo="terciario" icone="chevron-down" desabilitado={i === doPortal.length - 1 || pendente}
                        onClick={() => i < doPortal.length - 1 && mover(c, 'descer')}>
                        <span className="visualmente-oculto">{`Descer ${c.nome}`}</span><span aria-hidden="true">Descer</span>
                      </Botao>
                      <Botao tipo="terciario" onClick={() => setEdicao({ categoria: c, portalId: p.id })}>
                        <span className="visualmente-oculto">{`Editar ${c.nome}`}</span><span aria-hidden="true">Editar</span>
                      </Botao>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
      <Dialogo aberto={edicao !== null} titulo={edicao?.categoria ? 'Editar categoria' : 'Nova categoria'} aoFechar={() => setEdicao(null)} bloqueado={pendente} folha>
        {edicao ? (
          <form className="flex flex-col gap-3" noValidate onSubmit={salvar} key={edicao.categoria?.id ?? `nova-${edicao.portalId}`}>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="categoria-nome">Nome</label>
              <input id="categoria-nome" name="nome" className="controle" maxLength={80} defaultValue={edicao.categoria?.nome ?? ''}
                aria-invalid={Boolean(erroNome)} aria-describedby={erroNome ? 'categoria-nome-erro' : undefined} />
              {erroNome ? <p id="categoria-nome-erro" className="erro-campo">{erroNome}</p> : null}
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="categoria-descricao">Descrição (opcional)</label>
              <textarea id="categoria-descricao" name="descricao" className="controle" rows={2} maxLength={300} defaultValue={edicao.categoria?.descricao ?? ''} />
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="categoria-icone">Ícone</label>
              <select id="categoria-icone" name="icone" className="controle" defaultValue={edicao.categoria?.icone ?? ''}>
                <option value="">Sem ícone</option>
                {ICONES_DE_CATEGORIA.map((i) => <option key={i} value={i}>{ROTULOS_DOS_ICONES[i]}</option>)}
              </select>
            </div>
            <label className="opcao">
              <input type="checkbox" name="ativo" defaultChecked={edicao.categoria?.ativo ?? true} /> Ativa
            </label>
            <div className="botoes">
              <Botao onClick={() => setEdicao(null)} desabilitado={pendente}>Cancelar</Botao>
              <Botao type="submit" tipo="primario" carregando={pendente}>Salvar</Botao>
            </div>
          </form>
        ) : null}
      </Dialogo>
    </>
  );
}
