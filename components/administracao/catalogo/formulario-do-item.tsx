'use client';
/**
 * TELA-210 (spec 0032, RF-CA06 a RF-CA10): dados do item, quem vê, sensível
 * e publicação. Tornar visível sem login e trocar "Grupos escolhidos" por
 * todos pedem confirmação (C1, C4); "Visível sem login" só existe com quem
 * vê "Todas as pessoas" e item publicado. O banco confere tudo de novo
 * (`public.salvar_item_do_catalogo`, `publicar_item_do_catalogo`).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { publicarItemDoCatalogo, salvarItemDoCatalogo } from '@/app/_acoes/administracao-catalogo';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type ItemNaTela = {
  id: number; atualizadoEm: string; nome: string; descricaoCurta: string; descricao: string; categoriaId: number | null;
  grupoPadraoId: number | null; modeloId: number | null; porPessoa: boolean; aceitaOutraPessoa: boolean; quantidadeMaxima: number;
  sensivel: boolean; grupoRestritoId: number | null; gruposSensiveis: number[]; publicoAnonimo: boolean; publicado: boolean;
  acessos: { grupoId: number; podeSolicitar: boolean }[];
};
type Opcao = { id: number; nome: string };
type Acesso = { grupoId: number; podeSolicitar: boolean };

export function FormularioDoItem({ item, categorias, gruposDeAtendimento, grupos, modelos, volta }: {
  item: ItemNaTela | null; categorias: (Opcao & { portal: string; ativo: boolean })[]; gruposDeAtendimento: Opcao[]; grupos: Opcao[];
  modelos: Opcao[]; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [v, setV] = useState({
    nome: item?.nome ?? '', descricaoCurta: item?.descricaoCurta ?? '', descricao: item?.descricao ?? '',
    categoriaId: item?.categoriaId ?? null, grupoPadraoId: item?.grupoPadraoId ?? null, modeloId: item?.modeloId ?? null,
    porPessoa: item?.porPessoa ?? false, aceitaOutraPessoa: item?.aceitaOutraPessoa ?? true, quantidadeMaxima: item?.quantidadeMaxima ?? 1,
    sensivel: item?.sensivel ?? false, grupoRestritoId: item?.grupoRestritoId ?? null, gruposSensiveis: item?.gruposSensiveis ?? [],
    publicoAnonimo: item?.publicoAnonimo ?? false,
  });
  const [modo, setModo] = useState<'todos' | 'grupos'>(item && item.acessos.length > 0 ? 'grupos' : 'todos');
  const [acessos, setAcessos] = useState<Acesso[]>(item?.acessos ?? []);
  const [confirmar, setConfirmar] = useState<'publico' | 'todos' | null>(null);
  const [erros, setErros] = useState<Partial<Record<'nome' | 'categoria' | 'grupos' | 'restrito', string>>>({});
  const mudar = (p: Partial<typeof v>) => setV((a) => ({ ...a, ...p }));

  function conferir(): boolean {
    const e: typeof erros = {};
    if (!v.nome.trim()) e.nome = 'Informe o nome do item.';
    if (v.categoriaId === null) e.categoria = 'Escolha a categoria.';
    if (modo === 'grupos' && acessos.length === 0) e.grupos = 'Escolha ao menos um grupo.';
    if (v.sensivel && v.grupoRestritoId === null) e.restrito = 'Item sensível precisa de um grupo restrito.';
    setErros(e);
    const primeiro = e.nome ? 'item-nome' : e.categoria ? 'item-categoria' : e.grupos ? 'item-grupos' : e.restrito ? 'item-restrito' : null;
    if (primeiro) document.getElementById(primeiro)?.focus();
    return primeiro === null;
  }

  function enviar(confirmaPublico: boolean, confirmaTodos: boolean) {
    const fd = new FormData();
    if (item) { fd.set('id', String(item.id)); fd.set('atualizadoEm', item.atualizadoEm); }
    fd.set('dados', JSON.stringify({
      nome: v.nome.trim(), descricao_curta: v.descricaoCurta.trim() || null, descricao: v.descricao.trim() || null,
      categoria_id: v.categoriaId, grupo_padrao_id: v.grupoPadraoId, modelo_tarefas_id: v.modeloId, por_pessoa: v.porPessoa,
      aceita_outra_pessoa: v.aceitaOutraPessoa, quantidade_maxima: v.quantidadeMaxima, sensivel: v.sensivel,
      grupo_restrito_id: v.sensivel ? v.grupoRestritoId : null, grupos_sensiveis: v.sensivel ? v.gruposSensiveis : [],
      publico_anonimo: modo === 'todos' && v.publicoAnonimo,
      publico: modo === 'grupos' ? { modo: 'grupos', grupos: acessos.map((a) => ({ grupo_id: a.grupoId, pode_solicitar: a.podeSolicitar })) } : { modo: 'todos' },
      confirma_publico: confirmaPublico, confirma_todos: confirmaTodos,
    }));
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarItemDoCatalogo(null, fd);
      setConfirmar(null);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: item ? 'Item salvo.' : 'Item criado. Agora monte o formulário e publique.' });
      if (!item) router.replace(rota('administracao.catalogo.item', { item: String(r.valor.id) }));
      router.refresh();
    });
  }

  function aoEnviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (pendente || !conferir()) return;
    if (modo === 'todos' && v.publicoAnonimo && !item?.publicoAnonimo) { setConfirmar('publico'); return; }
    if (modo === 'todos' && (item?.acessos.length ?? 0) > 0) { setConfirmar('todos'); return; }
    enviar(false, false);
  }

  function publicar(publicado: boolean) {
    if (!item || pendente) return;
    const fd = new FormData();
    fd.set('id', String(item.id)); fd.set('atualizadoEm', item.atualizadoEm); fd.set('publicado', String(publicado));
    setMensagem(null);
    iniciar(async () => {
      const r = await publicarItemDoCatalogo(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: publicado ? 'Item publicado no catálogo.' : 'Item retirado do catálogo.' });
      router.refresh();
    });
  }

  const marcarAcesso = (grupoId: number, marcado: boolean) =>
    setAcessos((a) => (marcado ? [...a, { grupoId, podeSolicitar: true }] : a.filter((x) => x.grupoId !== grupoId)));

  return (
    <>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {item ? (
        <div className="cartao cartao-p flex flex-wrap items-center justify-between gap-3">
          <p className="t-corpo-m">{item.publicado ? 'Publicado: aparece no portal para quem vê.' : 'Não publicado: ninguém vê no portal.'}</p>
          {item.publicado
            ? <Botao onClick={() => publicar(false)} carregando={pendente}>Retirar do catálogo</Botao>
            : <Botao tipo="primario" onClick={() => publicar(true)} carregando={pendente}>Publicar</Botao>}
        </div>
      ) : null}
      <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="item-dados">
          <h2 id="item-dados" className="t-titulo-4">Dados</h2>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-nome">Nome</label>
            <input id="item-nome" className="controle" maxLength={160} value={v.nome} onChange={(e) => mudar({ nome: e.target.value })}
              aria-invalid={Boolean(erros.nome)} aria-describedby={erros.nome ? 'item-nome-erro' : undefined} />
            {erros.nome ? <p id="item-nome-erro" className="erro-campo">{erros.nome}</p> : null}
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-descricao-curta">Descrição curta (opcional)</label>
            <input id="item-descricao-curta" className="controle" maxLength={300} value={v.descricaoCurta} onChange={(e) => mudar({ descricaoCurta: e.target.value })} />
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-descricao">Descrição (opcional)</label>
            <textarea id="item-descricao" className="controle" rows={4} maxLength={10000} value={v.descricao} onChange={(e) => mudar({ descricao: e.target.value })} />
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-categoria">Categoria</label>
            <select id="item-categoria" className="controle" value={v.categoriaId ?? ''} onChange={(e) => mudar({ categoriaId: e.target.value ? Number(e.target.value) : null })}
              aria-invalid={Boolean(erros.categoria)} aria-describedby={`item-categoria-ajuda${erros.categoria ? ' item-categoria-erro' : ''}`}>
              <option value="">Escolha a categoria</option>
              {categorias.map((c) => <option key={c.id} value={c.id}>{`${c.portal}: ${c.nome}${c.ativo ? '' : ' (inativa)'}`}</option>)}
            </select>
            <p id="item-categoria-ajuda" className="ajuda">O portal do item é o da categoria.</p>
            {erros.categoria ? <p id="item-categoria-erro" className="erro-campo">{erros.categoria}</p> : null}
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-grupo-padrao">Grupo padrão de atendimento</label>
            <select id="item-grupo-padrao" className="controle" value={v.grupoPadraoId ?? ''} onChange={(e) => mudar({ grupoPadraoId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Nenhum (exigido para publicar)</option>
              {gruposDeAtendimento.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-modelo">Modelo de tarefas (opcional)</label>
            <select id="item-modelo" className="controle" value={v.modeloId ?? ''} onChange={(e) => mudar({ modeloId: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Sem modelo: uma tarefa para o grupo padrão</option>
              {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
            </select>
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="item-quantidade">Quantidade máxima por pedido</label>
            <input id="item-quantidade" className="controle" type="number" min={1} max={50} value={v.quantidadeMaxima}
              onChange={(e) => mudar({ quantidadeMaxima: Math.max(1, Math.min(50, Number(e.target.value) || 1)) })} />
          </div>
          <label className="opcao"><input type="checkbox" checked={v.porPessoa} onChange={(e) => mudar({ porPessoa: e.target.checked })} /> Um item por pessoa beneficiária</label>
          <label className="opcao"><input type="checkbox" checked={v.aceitaOutraPessoa} onChange={(e) => mudar({ aceitaOutraPessoa: e.target.checked })} /> Aceita pedido em nome de outra pessoa</label>
        </section>
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="item-quem-ve">
          <h2 id="item-quem-ve" className="t-titulo-4">Quem vê</h2>
          <fieldset className="campo" id="item-grupos" tabIndex={-1} aria-describedby={erros.grupos ? 'item-grupos-erro' : undefined}>
            <legend className="visualmente-oculto">Quem vê o item</legend>
            <label className="opcao"><input type="radio" name="quem-ve" checked={modo === 'todos'} onChange={() => setModo('todos')} /> Todas as pessoas do portal</label>
            <label className="opcao"><input type="radio" name="quem-ve" checked={modo === 'grupos'} onChange={() => { setModo('grupos'); mudar({ publicoAnonimo: false }); }} /> Grupos escolhidos</label>
            {modo === 'grupos' ? (
              <ul className="flex flex-col gap-1 pl-6">
                {grupos.map((g) => {
                  const a = acessos.find((x) => x.grupoId === g.id);
                  return (
                    <li key={g.id} className="flex flex-wrap items-center gap-3">
                      <label className="opcao"><input type="checkbox" checked={Boolean(a)} onChange={(e) => marcarAcesso(g.id, e.target.checked)} />{` ${g.nome}`}</label>
                      {a ? (
                        <label className="opcao">
                          <input type="checkbox" checked={a.podeSolicitar}
                            onChange={(e) => setAcessos((xs) => xs.map((x) => (x.grupoId === g.id ? { ...x, podeSolicitar: e.target.checked } : x)))} />
                          {' Pode pedir'}
                        </label>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            {erros.grupos ? <p id="item-grupos-erro" className="erro-campo">{erros.grupos}</p> : null}
          </fieldset>
          <div className="campo">
            <label className="opcao">
              <input type="checkbox" checked={v.publicoAnonimo} disabled={modo === 'grupos' || !item?.publicado} aria-describedby="item-anonimo-ajuda"
                onChange={(e) => mudar({ publicoAnonimo: e.target.checked })} />
              {' Visível sem login'}
            </label>
            <p id="item-anonimo-ajuda" className="ajuda">
              {modo === 'grupos' ? 'Indisponível: item com grupos escolhidos nunca é público.'
                : !item?.publicado ? 'Publique o item antes de mostrá-lo sem login.'
                  : 'Aparece no portal aberto sem login, se o portal também for. Para pedir, a pessoa entra.'}
            </p>
          </div>
        </section>
        <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="item-sensivel">
          <h2 id="item-sensivel" className="t-titulo-4">Sensível</h2>
          <label className="opcao"><input type="checkbox" checked={v.sensivel} onChange={(e) => mudar({ sensivel: e.target.checked })} /> Item sensível</label>
          {v.sensivel ? (
            <>
              <div className="campo">
                <label className="campo-rotulo" htmlFor="item-restrito">Grupo restrito</label>
                <select id="item-restrito" className="controle" value={v.grupoRestritoId ?? ''} onChange={(e) => mudar({ grupoRestritoId: e.target.value ? Number(e.target.value) : null })}
                  aria-invalid={Boolean(erros.restrito)} aria-describedby={erros.restrito ? 'item-restrito-erro' : undefined}>
                  <option value="">Escolha o grupo</option>
                  {gruposDeAtendimento.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
                </select>
                {erros.restrito ? <p id="item-restrito-erro" className="erro-campo">{erros.restrito}</p> : null}
              </div>
              <fieldset className="campo">
                <legend className="campo-rotulo">Grupos que também leem o conteúdo sensível</legend>
                {gruposDeAtendimento.map((g) => (
                  <label key={g.id} className="opcao">
                    <input type="checkbox" checked={v.gruposSensiveis.includes(g.id)}
                      onChange={(e) => mudar({ gruposSensiveis: e.target.checked ? [...v.gruposSensiveis, g.id] : v.gruposSensiveis.filter((x) => x !== g.id) })} />
                    {` ${g.nome}`}
                  </label>
                ))}
              </fieldset>
            </>
          ) : null}
        </section>
        <div className="botoes"><Botao type="submit" tipo="primario" carregando={pendente}>{item ? 'Salvar item' : 'Criar item'}</Botao></div>
      </form>
      <Dialogo aberto={confirmar === 'publico'} titulo="Mostrar o item sem login?" aoFechar={() => setConfirmar(null)} bloqueado={pendente}>
        <p className="t-corpo-m">
          {`"${v.nome}" passa a aparecer para quem não entrou, nos portais abertos sem login. Para pedir, a pessoa entra.${(item?.acessos.length ?? 0) > 0 ? ' Os grupos escolhidos deixam de valer: todas as pessoas do portal também veem.' : ''}`}
        </p>
        <div className="botoes">
          <Botao onClick={() => setConfirmar(null)} desabilitado={pendente}>Cancelar</Botao>
          <Botao tipo="primario" onClick={() => enviar(true, (item?.acessos.length ?? 0) > 0)} carregando={pendente}>Mostrar sem login</Botao>
        </div>
      </Dialogo>
      <Dialogo aberto={confirmar === 'todos'} titulo="Abrir o item para todas as pessoas do portal?" aoFechar={() => setConfirmar(null)} bloqueado={pendente}>
        <p className="t-corpo-m">Hoje só os grupos escolhidos veem o item. Depois de salvar, todas as pessoas do portal veem.</p>
        <div className="botoes">
          <Botao onClick={() => setConfirmar(null)} desabilitado={pendente}>Cancelar</Botao>
          <Botao tipo="primario" onClick={() => enviar(!item?.publicoAnonimo && v.publicoAnonimo, true)} carregando={pendente}>Abrir para todos</Botao>
        </div>
      </Dialogo>
    </>
  );
}
