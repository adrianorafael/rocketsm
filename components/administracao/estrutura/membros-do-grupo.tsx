'use client';
/**
 * TELA-207, cartão "Membros" (spec 0031, RF-M07): a lista com situação e a
 * marca de coordenador; incluir pela busca de pessoas (texto sem escolha
 * não envia, `exigirEscolha`); dar ou tirar a marca reenvia a inclusão com
 * ela; retirar pede confirmação. Grupo inativo não recebe membro novo. O
 * resultado vai para a mensagem do cartão: o `router.refresh()` pode tirar
 * a linha.
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { incluirMembroGrupo, retirarMembroGrupo } from '@/app/_acoes/administracao';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Selo } from '@/components/ui/selo';
import { ComboboxDePessoa, exigirEscolha } from '../combobox-de-pessoa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export type MembroNaTela = { id: string; nome: string; ativo: boolean; coordenador: boolean };

export function MembrosDoGrupo({ grupoId, ativo, membros }: { grupoId: number; ativo: boolean; membros: MembroNaTela[] }) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [retirar, setRetirar] = useState<MembroNaTela | null>(null);
  const [chave, setChave] = useState(0);
  const volta = rota('administracao.grupo', { grupo: String(grupoId) });

  function chamar(
    acao: (anterior: null, fd: FormData) => Promise<{ ok: true } | { ok: false; mensagem: string; reautenticacao?: string }>,
    fd: FormData, sucesso: string, depois?: () => void,
  ) {
    setMensagem(null);
    iniciar(async () => {
      const r = await acao(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: sucesso });
      depois?.();
      router.refresh();
    });
  }

  function incluir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    if (!fd.get('usuarioId')) { setMensagem({ tom: 'critico', texto: 'Escolha a pessoa a incluir.' }); return; }
    fd.set('grupoId', String(grupoId));
    chamar(incluirMembroGrupo, fd, 'Pessoa incluída no grupo.', () => setChave((c) => c + 1));
  }

  function marcar(m: MembroNaTela) {
    if (pendente) return;
    const fd = new FormData();
    fd.set('grupoId', String(grupoId)); fd.set('usuarioId', m.id); fd.set('coordenador', m.coordenador ? 'false' : 'true');
    chamar(incluirMembroGrupo, fd, m.coordenador ? `${m.nome} deixou de coordenar o grupo.` : `${m.nome} passou a coordenar o grupo.`);
  }

  function confirmarRetirada() {
    const m = retirar;
    setRetirar(null);
    if (!m) return;
    const fd = new FormData();
    fd.set('grupoId', String(grupoId)); fd.set('usuarioId', m.id);
    chamar(retirarMembroGrupo, fd, `${m.nome} saiu do grupo.`);
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="grupo-membros">
      <h2 id="grupo-membros" className="t-titulo-4">Membros</h2>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      {ativo ? (
        <form ref={formulario} key={chave} className="flex flex-col gap-3" noValidate onSubmit={incluir}>
          <ComboboxDePessoa rotulo="Pessoa a incluir" nome="usuarioId" inicial={null} />
          <label className="opcao"><input type="checkbox" name="coordenador" value="true" />Coordenador do grupo</label>
          <div className="botoes"><Botao type="submit" carregando={pendente}>Incluir no grupo</Botao></div>
        </form>
      ) : <p className="t-corpo-m">O grupo está desativado e não recebe membros novos.</p>}
      {membros.length === 0 ? <p className="t-corpo-m">Nenhum membro ainda.</p> : (
        <ul className="flex flex-col gap-2">
          {membros.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-2 border-b border-borda-sutil pb-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="t-corpo-m">{m.nome}</span>
                <span className="flex flex-wrap gap-1">
                  {m.coordenador ? <Selo tom="informacao" icone="user-check">Coordenador</Selo> : null}
                  {m.ativo ? null : <Selo tom="neutro" icone="circle-pause">Conta desativada</Selo>}
                </span>
              </span>
              <span className="flex flex-wrap gap-1">
                {ativo ? (
                  <Botao tipo="terciario" onClick={() => marcar(m)} desabilitado={pendente}>
                    {m.coordenador ? 'Tirar coordenação' : 'Tornar coordenador'}<span className="visualmente-oculto">{` de ${m.nome}`}</span>
                  </Botao>
                ) : null}
                <Botao tipo="terciario" onClick={() => setRetirar(m)} desabilitado={pendente}>
                  Retirar<span className="visualmente-oculto">{` ${m.nome}`}</span>
                </Botao>
              </span>
            </li>
          ))}
        </ul>
      )}
      <Dialogo aberto={retirar !== null} titulo="Retirar do grupo" aoFechar={() => setRetirar(null)} bloqueado={pendente}>
        <div className="flex flex-col gap-3">
          <p className="t-corpo-m">{retirar ? `${retirar.nome} deixa de ver e atender os registros pelo grupo. Os registros atribuídos a essa pessoa continuam com ela.` : ''}</p>
          <div className="botoes">
            <Botao onClick={() => setRetirar(null)}>Cancelar</Botao>
            <Botao tipo="primario" onClick={confirmarRetirada}>Retirar</Botao>
          </div>
        </div>
      </Dialogo>
    </section>
  );
}
