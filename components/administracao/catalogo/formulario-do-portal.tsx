'use client';
/**
 * TELA-215 (spec 0032, RF-CA21 a 23): configuração do portal. Ligar a
 * navegação sem login abre a confirmação com os itens e artigos públicos do
 * portal; trocar "Grupos escolhidos" por todos também confirma (C1, C4). O
 * banco confere tudo de novo (`public.salvar_portal`).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarPortalDaAdministracao } from '@/app/_acoes/administracao-catalogo';
import { slugDoPortalValido, slugSugerido } from '@/lib/dominio/catalogo/administracao';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type PortalNaTela = {
  id: number; nome: string; slug: string; descricao: string | null; publico: boolean; ativo: boolean; padrao: boolean;
  demonstracao: boolean; atualizadoEm: string; grupos: number[];
  itensPublicos: { id: number; nome: string }[]; artigosPublicos: { id: number; titulo: string }[];
};
type Grupo = { id: number; nome: string };
type Confirmacao = 'publico' | 'todos' | null;

export function FormularioDoPortal({ portal, grupos, primeiro, volta }: {
  portal: PortalNaTela | null; grupos: Grupo[]; primeiro: boolean; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [nome, setNome] = useState(portal?.nome ?? '');
  const [slug, setSlug] = useState(portal?.slug ?? '');
  const [slugTocado, setSlugTocado] = useState(portal !== null);
  const [descricao, setDescricao] = useState(portal?.descricao ?? '');
  const [modo, setModo] = useState<'todos' | 'grupos'>(portal && portal.grupos.length > 0 ? 'grupos' : 'todos');
  const [escolhidos, setEscolhidos] = useState<number[]>(portal?.grupos ?? []);
  const [publico, setPublico] = useState(portal?.publico ?? false);
  const [ativo, setAtivo] = useState(portal?.ativo ?? true);
  const [padrao, setPadrao] = useState(portal?.padrao ?? primeiro);
  const [confirmar, setConfirmar] = useState<Confirmacao>(null);
  const [erros, setErros] = useState<Partial<Record<'nome' | 'slug' | 'grupos', string>>>({});
  const abertoAntes = Boolean(portal?.publico && portal.ativo);

  function conferir(): boolean {
    const e: typeof erros = {};
    if (!nome.trim() || nome.trim().length > 120) e.nome = 'Informe o nome do portal (até 120 caracteres).';
    if (!slugDoPortalValido(slug)) e.slug = 'Use letras minúsculas, números e hífens (até 60), diferente de "novo".';
    if (modo === 'grupos' && escolhidos.length === 0) e.grupos = 'Escolha ao menos um grupo.';
    setErros(e);
    const primeiroCampo = e.nome ? 'portal-nome' : e.slug ? 'portal-slug' : e.grupos ? 'portal-grupos' : null;
    if (primeiroCampo) document.getElementById(primeiroCampo)?.focus();
    return primeiroCampo === null;
  }

  function enviar(confirmaPublico: boolean, confirmaTodos: boolean) {
    const fd = new FormData();
    if (portal) { fd.set('id', String(portal.id)); fd.set('atualizadoEm', portal.atualizadoEm); }
    fd.set('dados', JSON.stringify({
      nome: nome.trim(), slug, descricao: descricao.trim() || null, publico: modo === 'todos' && publico, ativo, padrao,
      acesso: modo === 'grupos' ? { modo: 'grupos', grupos: escolhidos } : { modo: 'todos' },
      confirma_publico: confirmaPublico, confirma_todos: confirmaTodos,
    }));
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarPortalDaAdministracao(null, fd);
      setConfirmar(null);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: portal ? 'Portal salvo.' : 'Portal criado.' });
      if (!portal || r.valor.slug !== portal.slug) router.replace(rota('administracao.portal', { portal: r.valor.slug }));
      router.refresh();
    });
  }

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente || !conferir()) return;
    const ficaraPublico = modo === 'todos' && publico && ativo;
    if (ficaraPublico && !abertoAntes) { setConfirmar('publico'); return; }
    if (modo === 'todos' && (portal?.grupos.length ?? 0) > 0 && !publico) { setConfirmar('todos'); return; }
    enviar(false, false);
  }

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form className="cartao cartao-p flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="portal-nome">Nome</label>
          <input id="portal-nome" className="controle" value={nome} maxLength={120} aria-invalid={Boolean(erros.nome)}
            aria-describedby={erros.nome ? 'portal-nome-erro' : undefined}
            onChange={(e) => { setNome(e.target.value); if (!slugTocado) setSlug(slugSugerido(e.target.value)); }} />
          {erros.nome ? <p id="portal-nome-erro" className="erro-campo">{erros.nome}</p> : null}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="portal-slug">Endereço</label>
          <input id="portal-slug" className="controle font-mono" value={slug} maxLength={60} aria-invalid={Boolean(erros.slug)}
            aria-describedby={`portal-slug-ajuda${erros.slug ? ' portal-slug-erro' : ''}`}
            onChange={(e) => { setSlug(e.target.value.trim()); setSlugTocado(true); }} />
          <p id="portal-slug-ajuda" className="ajuda">
            {`O portal abre em /portais/${slug || '...'}.${portal && slug !== portal.slug ? ' O endereço antigo continua redirecionando para o novo.' : ''}`}
          </p>
          {erros.slug ? <p id="portal-slug-erro" className="erro-campo">{erros.slug}</p> : null}
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="portal-descricao">Descrição (opcional)</label>
          <textarea id="portal-descricao" className="controle" rows={3} maxLength={500} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        <fieldset className="campo" id="portal-grupos" tabIndex={-1} aria-describedby={erros.grupos ? 'portal-grupos-erro' : undefined}>
          <legend className="campo-rotulo">Quem acessa</legend>
          <label className="opcao"><input type="radio" name="modo" checked={modo === 'todos'} onChange={() => setModo('todos')} /> Todas as pessoas autenticadas</label>
          <label className="opcao"><input type="radio" name="modo" checked={modo === 'grupos'} onChange={() => { setModo('grupos'); setPublico(false); }} /> Grupos escolhidos</label>
          {modo === 'grupos' ? (
            <div className="flex flex-col gap-1 pl-6">
              {grupos.length === 0 ? <p className="ajuda">Nenhum grupo ativo para escolher.</p> : grupos.map((g) => (
                <label key={g.id} className="opcao">
                  <input type="checkbox" checked={escolhidos.includes(g.id)}
                    onChange={(e) => setEscolhidos((atual) => e.target.checked ? [...atual, g.id] : atual.filter((x) => x !== g.id))} />
                  {` ${g.nome}`}
                </label>
              ))}
            </div>
          ) : null}
          {erros.grupos ? <p id="portal-grupos-erro" className="erro-campo">{erros.grupos}</p> : null}
        </fieldset>
        <div className="campo">
          <label className="opcao">
            <input type="checkbox" checked={publico} disabled={modo === 'grupos'} aria-describedby="portal-publico-ajuda"
              onChange={(e) => setPublico(e.target.checked)} />
            {' Navegação sem login'}
          </label>
          <p id="portal-publico-ajuda" className="ajuda">
            {modo === 'grupos'
              ? 'Indisponível: portal com grupos escolhidos nunca é público.'
              : 'Quem não entrou vê os itens e artigos marcados como públicos. Para pedir, a pessoa entra.'}
          </p>
        </div>
        <label className="opcao"><input type="checkbox" checked={ativo} disabled={portal?.padrao ?? false} onChange={(e) => setAtivo(e.target.checked)} /> Ativo</label>
        <div className="campo">
          <label className="opcao">
            <input type="checkbox" checked={padrao} disabled={(portal?.padrao ?? false) || (portal?.demonstracao ?? false)} aria-describedby="portal-padrao-ajuda"
              onChange={(e) => setPadrao(e.target.checked)} />
            {' Portal padrão'}
          </label>
          <p id="portal-padrao-ajuda" className="ajuda">
            {portal?.padrao ? 'Para trocar o padrão, marque outro portal como padrão.' : 'O padrão é o que abre para quem entra sem escolher portal.'}
          </p>
        </div>
        <div className="botoes"><Botao type="submit" carregando={pendente}>{portal ? 'Salvar portal' : 'Criar portal'}</Botao></div>
      </form>
      <Dialogo aberto={confirmar === 'publico'} titulo="Abrir o portal sem login?" aoFechar={() => setConfirmar(null)} bloqueado={pendente}>
        <p className="t-corpo-m">
          {`Quem não entrou passa a ver ${portal?.itensPublicos.length ?? 0} item(ns) e ${portal?.artigosPublicos.length ?? 0} artigo(s) marcados como públicos neste portal.`}
        </p>
        {(portal?.itensPublicos.length ?? 0) + (portal?.artigosPublicos.length ?? 0) > 0 ? (
          <ul className="list-disc pl-6 t-corpo-m">
            {portal?.itensPublicos.map((i) => <li key={`i${i.id}`}>{`Item: ${i.nome}`}</li>)}
            {portal?.artigosPublicos.map((a) => <li key={`a${a.id}`}>{`Artigo: ${a.titulo}`}</li>)}
          </ul>
        ) : null}
        <div className="botoes">
          <Botao tipo="secundario" onClick={() => setConfirmar(null)} desabilitado={pendente}>Cancelar</Botao>
          <Botao onClick={() => enviar(true, false)} carregando={pendente}>Abrir sem login</Botao>
        </div>
      </Dialogo>
      <Dialogo aberto={confirmar === 'todos'} titulo="Abrir para todas as pessoas autenticadas?" aoFechar={() => setConfirmar(null)} bloqueado={pendente}>
        <p className="t-corpo-m">Hoje só os grupos escolhidos acessam. Depois de salvar, toda pessoa autenticada acessa o portal.</p>
        <div className="botoes">
          <Botao tipo="secundario" onClick={() => setConfirmar(null)} desabilitado={pendente}>Cancelar</Botao>
          <Botao onClick={() => enviar(false, true)} carregando={pendente}>Abrir para todos</Botao>
        </div>
      </Dialogo>
    </>
  );
}
