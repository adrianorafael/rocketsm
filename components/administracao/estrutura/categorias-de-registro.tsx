'use client';
/**
 * TELA-242, categorias de um tipo (spec 0031, RF-M13 a RF-M15): a árvore
 * pelo pai, com "Sensível" e o grupo, a situação e o uso; o diálogo de
 * criar e editar (nome, pai do mesmo tipo, "Sensível", grupo e "Ativa"). O
 * tipo não muda. Desativar uma categoria em uso e mudar "Sensível" pedem
 * confirmação dentro do próprio diálogo, com o aviso de que os registros
 * que já existem não mudam (o "ao menos" da emenda C4).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarCategoria } from '@/app/_acoes/configuracao';
import {
  arvoreEmOrdem, AVISO_DO_SENSIVEL, avisoDeDesativarCategoria, textoDoUso, type TipoDaAbaDeCategoria,
} from '@/lib/dominio/administracao/estrutura-telas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type CategoriaDaAba = {
  id: number; pai_id: number | null; nome: string; sensivel: boolean; grupoId: number | null; ativo: boolean; atualizadoEm: string;
  emUso: boolean; registros: number | undefined;
};
export type GrupoDeOpcao = { id: number; nome: string; ativo: boolean };

export function CategoriasDeRegistro({ tipo, rotuloDoTipo, categorias, grupos, volta }: {
  tipo: TipoDaAbaDeCategoria; rotuloDoTipo: string; categorias: CategoriaDaAba[]; grupos: GrupoDeOpcao[]; volta: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [edicao, setEdicao] = useState<{ categoria: CategoriaDaAba | null } | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; fd: FormData } | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [sensivel, setSensivel] = useState(false);
  const nomes = new Map(grupos.map((g) => [g.id, g.nome]));
  const arvore = arvoreEmOrdem(categorias);

  function abrir(categoria: CategoriaDaAba | null) {
    setErros({}); setAviso(null); setSensivel(categoria?.sensivel ?? false); setEdicao({ categoria });
  }
  function fechar() { setEdicao(null); setAviso(null); }

  function gravar(fd: FormData) {
    const nova = edicao?.categoria === null;
    setAviso(null);
    iniciar(async () => {
      const r = await salvarCategoria(null, fd);
      if (!r.ok) {
        const campos = r.campos ?? {};
        if (campos.nome || campos.grupoRestritoId || /nome/i.test(r.mensagem)) {
          setErros(campos.nome || campos.grupoRestritoId ? campos : { nome: r.mensagem });
          return;
        }
        setMensagem(mensagemDaRecusa(r));
        fechar();
        return;
      }
      setMensagem({ tom: 'sucesso', texto: nova ? 'Categoria criada.' : 'Categoria salva.' });
      fechar();
      router.refresh();
    });
  }

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || !edicao) return;
    const fd = new FormData(e.currentTarget);
    const c = edicao.categoria;
    const novos: Partial<Record<string, string>> = {};
    if (!String(fd.get('nome') ?? '').trim()) novos.nome = 'Informe o nome da categoria.';
    if (fd.get('sensivel') === 'true' && !fd.get('grupoRestritoId')) novos.grupoRestritoId = 'Categoria sensível precisa de um grupo de atendimento.';
    setErros(novos);
    if (Object.keys(novos).length) { document.getElementById(novos.nome ? 'categoria-nome' : 'categoria-grupo')?.focus(); return; }
    fd.set('tipo', tipo);
    if (c) { fd.set('id', String(c.id)); fd.set('atualizadoEm', c.atualizadoEm); }
    const textos: string[] = [];
    if (c && c.ativo && fd.get('ativo') !== 'true' && (c.emUso || (c.registros ?? 0) > 0)) textos.push(avisoDeDesativarCategoria(c.registros));
    if ((c?.sensivel ?? false) !== (fd.get('sensivel') === 'true') && (c !== null || fd.get('sensivel') === 'true')) textos.push(AVISO_DO_SENSIVEL);
    if (textos.length) { setAviso({ texto: textos.join(' '), fd }); return; }
    gravar(fd);
  }

  const c = edicao?.categoria ?? null;
  // Pai: mesmo tipo, ativa, nunca a própria; a atual continua, mesmo inativa.
  const pais = categorias.filter((p) => p.id !== c?.id && (p.ativo || p.id === c?.pai_id));
  const gruposDoDialogo = grupos.filter((g) => g.ativo || g.id === c?.grupoId);
  return (
    <div className="flex flex-col gap-3">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="flex justify-end"><Botao tipo="primario" onClick={() => abrir(null)}>Nova categoria</Botao></div>
      {arvore.length === 0 ? <p className="t-corpo-m">{`Nenhuma categoria de ${rotuloDoTipo.toLowerCase()}. As categorias organizam os registros e orientam os relatórios.`}</p> : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">{`Categorias de ${rotuloDoTipo}`}</caption>
            <thead>
              <tr><th scope="col">Categoria</th><th scope="col">Acesso</th><th scope="col">Uso</th><th scope="col">Situação</th><th scope="col"><span className="visualmente-oculto">Ações</span></th></tr>
            </thead>
            <tbody>
              {arvore.map(({ item: k, profundidade }) => (
                <tr key={k.id}>
                  <th scope="row" className={profundidade === 0 ? undefined : profundidade === 1 ? 'pl-8' : 'pl-14'}>
                    {profundidade > 0 ? <span className="visualmente-oculto">{`Subcategoria, nível ${profundidade + 1}: `}</span> : null}
                    {k.nome}
                  </th>
                  <td>
                    {k.sensivel
                      ? <span className="inline-flex flex-wrap items-center gap-1"><Icone nome="lock" tamanho={16} />{`Sensível: ${k.grupoId === null ? 'sem grupo' : (nomes.get(k.grupoId) ?? 'grupo indisponível')}`}</span>
                      : 'Comum'}
                  </td>
                  <td>{k.sensivel ? (k.emUso ? 'Em uso' : 'Sem uso') : textoDoUso(k.registros, k.emUso)}</td>
                  <td>{k.ativo ? <Selo tom="sucesso" icone="circle-check">Ativa</Selo> : <Selo tom="neutro" icone="circle-pause">Inativa</Selo>}</td>
                  <td><Botao tipo="terciario" onClick={() => abrir(k)}>Editar<span className="visualmente-oculto">{` ${k.nome}`}</span></Botao></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialogo aberto={edicao !== null} titulo={c ? 'Editar categoria' : 'Nova categoria'} aoFechar={fechar} bloqueado={pendente} folha>
        {edicao ? (
          <form className="flex flex-col gap-3" noValidate onSubmit={salvar} key={c?.id ?? 'nova'}>
            <p className="ajuda">{`Tipo: ${rotuloDoTipo}. O tipo não muda.`}</p>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="categoria-nome">Nome</label>
              <input id="categoria-nome" name="nome" className="controle" maxLength={80} defaultValue={c?.nome ?? ''} disabled={aviso !== null}
                aria-invalid={Boolean(erros.nome)} aria-describedby={erros.nome ? 'categoria-nome-erro' : undefined} />
              {erros.nome ? <p id="categoria-nome-erro" className="erro-campo">{erros.nome}</p> : null}
            </div>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="categoria-pai">Categoria pai</label>
              <select id="categoria-pai" name="paiId" className="controle" defaultValue={c?.pai_id === null || !c ? '' : String(c.pai_id)} disabled={aviso !== null}>
                <option value="">Nenhuma (categoria de primeiro nível)</option>
                {pais.map((p) => <option key={p.id} value={p.id}>{p.ativo ? p.nome : `${p.nome} (inativa)`}</option>)}
              </select>
            </div>
            <label className="opcao">
              <input type="checkbox" name="sensivel" value="true" checked={sensivel} onChange={(e) => setSensivel(e.target.checked)} disabled={aviso !== null} />
              Sensível (só o grupo escolhido e quem tem acesso por outra regra veem os registros)
            </label>
            {sensivel ? (
              <div className="campo">
                <label className="campo-rotulo" htmlFor="categoria-grupo">Grupo que atende os registros sensíveis</label>
                <select id="categoria-grupo" name="grupoRestritoId" className="controle" defaultValue={c?.grupoId === null || !c ? '' : String(c.grupoId)}
                  disabled={aviso !== null} aria-invalid={Boolean(erros.grupoRestritoId)} aria-describedby={erros.grupoRestritoId ? 'categoria-grupo-erro' : undefined}>
                  <option value="">Escolha o grupo</option>
                  {gruposDoDialogo.map((g) => <option key={g.id} value={g.id}>{g.ativo ? g.nome : `${g.nome} (inativo)`}</option>)}
                </select>
                {erros.grupoRestritoId ? <p id="categoria-grupo-erro" className="erro-campo">{erros.grupoRestritoId}</p> : null}
              </div>
            ) : null}
            <label className="opcao"><input type="checkbox" name="ativo" value="true" defaultChecked={c?.ativo ?? true} disabled={aviso !== null} />Ativa</label>
            {aviso ? (
              <div className="flex flex-col gap-3" role="alert">
                <p className="t-corpo-m">{aviso.texto}</p>
                <div className="botoes">
                  <Botao onClick={() => setAviso(null)} desabilitado={pendente}>Voltar</Botao>
                  <Botao tipo="primario" carregando={pendente} onClick={() => { if (!pendente) gravar(aviso.fd); }}>Confirmar e salvar</Botao>
                </div>
              </div>
            ) : (
              <div className="botoes">
                <Botao onClick={fechar} desabilitado={pendente}>Cancelar</Botao>
                <Botao type="submit" tipo="primario" carregando={pendente}>Salvar</Botao>
              </div>
            )}
          </form>
        ) : null}
      </Dialogo>
    </div>
  );
}
