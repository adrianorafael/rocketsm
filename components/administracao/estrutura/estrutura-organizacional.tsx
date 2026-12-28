'use client';
/**
 * TELA-241, departamentos e localizações (spec 0031, RF-M12): a tabela da
 * aba aberta e o diálogo de criar e editar (nome, gestor no departamento,
 * ativo). A tela não promete encaminhamento de aprovação pelo gestor do
 * departamento. O diálogo fica fora de qualquer outro formulário.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarDepartamento, salvarLocalizacao } from '@/app/_acoes/administracao';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import { ComboboxDePessoa, exigirEscolha } from '../combobox-de-pessoa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type ItemDaEstrutura = {
  id: number; nome: string; ativo: boolean; atualizadoEm: string; pessoas: number; gestor: { id: string; nome: string } | null;
};
export type AbaDaEstrutura = 'departamentos' | 'localizacoes';

export function EstruturaOrganizacional({ aba, itens, volta }: { aba: AbaDaEstrutura; itens: ItemDaEstrutura[]; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [edicao, setEdicao] = useState<{ item: ItemDaEstrutura | null } | null>(null);
  const [erroNome, setErroNome] = useState<string | null>(null);
  const departamento = aba === 'departamentos';
  const singular = departamento ? 'departamento' : 'localização';

  function abrir(item: ItemDaEstrutura | null) { setErroNome(null); setEdicao({ item }); }

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || !edicao || exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    if (!String(fd.get('nome') ?? '').trim()) { setErroNome(`Informe o nome ${departamento ? 'do departamento' : 'da localização'}.`); document.getElementById('estrutura-nome')?.focus(); return; }
    if (edicao.item) { fd.set('id', String(edicao.item.id)); fd.set('atualizadoEm', edicao.item.atualizadoEm); }
    setErroNome(null);
    const novo = edicao.item === null;
    iniciar(async () => {
      const r = await (departamento ? salvarDepartamento(null, fd) : salvarLocalizacao(null, fd));
      if (!r.ok) {
        if (r.campos?.nome) { setErroNome(r.campos.nome); return; }
        if (r.codigo === 'regra_violada' && /nome/i.test(r.mensagem)) { setErroNome(r.mensagem); return; }
        setMensagem(mensagemDaRecusa(r));
        setEdicao(null);
        return;
      }
      setMensagem({ tom: 'sucesso', texto: novo ? `${departamento ? 'Departamento criado' : 'Localização criada'}.` : 'Alterações salvas.' });
      setEdicao(null);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="flex justify-end">
        <Botao tipo="primario" onClick={() => abrir(null)}>{departamento ? 'Novo departamento' : 'Nova localização'}</Botao>
      </div>
      {itens.length === 0 ? (
        <p className="t-corpo-m">{departamento ? 'Nenhum departamento. Departamentos agrupam as pessoas e dizem quem é o gestor.' : 'Nenhuma localização. Localizações dizem onde cada pessoa trabalha.'}</p>
      ) : (
        <div className="cartao overflow-x-auto">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">{departamento ? 'Departamentos' : 'Localizações'}</caption>
            <thead>
              <tr>
                <th scope="col">Nome</th>{departamento ? <th scope="col">Gestor</th> : null}<th scope="col">Pessoas</th>
                <th scope="col">Situação</th><th scope="col"><span className="visualmente-oculto">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <th scope="row">{i.nome}</th>
                  {departamento ? <td>{i.gestor ? i.gestor.nome : <Selo tom="alerta" icone="triangle-alert">Sem gestor</Selo>}</td> : null}
                  <td>{i.pessoas}</td>
                  <td>{i.ativo ? <Selo tom="sucesso" icone="circle-check">Ativo</Selo> : <Selo tom="neutro" icone="circle-pause">Inativo</Selo>}</td>
                  <td>
                    <Botao tipo="terciario" onClick={() => abrir(i)}>Editar<span className="visualmente-oculto">{` ${i.nome}`}</span></Botao>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Dialogo aberto={edicao !== null} titulo={edicao?.item ? `Editar ${singular}` : departamento ? 'Novo departamento' : 'Nova localização'}
        aoFechar={() => setEdicao(null)} bloqueado={pendente} folha>
        {edicao ? (
          <form className="flex flex-col gap-3" noValidate onSubmit={salvar} key={edicao.item?.id ?? 'novo'}>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="estrutura-nome">Nome</label>
              <input id="estrutura-nome" name="nome" className="controle" maxLength={120} defaultValue={edicao.item?.nome ?? ''}
                aria-invalid={Boolean(erroNome)} aria-describedby={erroNome ? 'estrutura-nome-erro' : undefined} />
              {erroNome ? <p id="estrutura-nome-erro" className="erro-campo">{erroNome}</p> : null}
            </div>
            {departamento ? <ComboboxDePessoa rotulo="Gestor (opcional)" nome="gestorId" inicial={edicao.item?.gestor ?? null} /> : null}
            <label className="opcao"><input type="checkbox" name="ativo" value="true" defaultChecked={edicao.item?.ativo ?? true} />Ativo</label>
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
