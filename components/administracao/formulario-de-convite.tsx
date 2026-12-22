'use client';
/**
 * Formulário da TELA-204 (spec 0021, RF-D17 e RF-D18; quadros 73:13359,
 * 73:13629 e 73:13771). `onSubmit` com `preventDefault` e `startTransition`
 * (o React 19 limparia os campos com `<form action>`). Marcar Administrador
 * pede a confirmação e, no envio, a reautenticação (diálogo do RF-D22).
 * E-mail repetido: o erro no campo, o foco nele e, quando há, o link para o
 * cadastro da pessoa. Sucesso: volta à lista com o aviso.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { convidarUsuarioPelaTela } from '@/app/_acoes/administracao';
import { DESCRICAO_DO_PAPEL, ROTULO_DO_PAPEL } from '@/lib/dominio/administracao/apresentacao';
import { TEXTOS_DO_MODO, type ModoDeCadastro } from '@/lib/dominio/administracao/modo-de-cadastro';
import type { PapelGravavel } from '@/lib/dominio/administracao/tipos';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { guardarAviso } from './aviso-pendente';
import { ComboboxDePessoa, exigirEscolha } from './combobox-de-pessoa';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from './mensagem-da-acao';
import { useAcaoReautenticada } from './reautenticacao';
import { SeletorDeGrupos } from './seletor-de-grupos';

const PAPEIS_DO_CONVITE: PapelGravavel[] = ['agente', 'coordenador', 'gestor_de_mudancas', 'administrador'];

export function FormularioDeConvite({ modo, departamentos, grupos }: {
  modo: ModoDeCadastro; departamentos: { id: number; nome: string }[]; grupos: { id: number; nome: string }[];
}) {
  const textos = TEXTOS_DO_MODO[modo];
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const email = useRef<HTMLInputElement>(null);
  const [campos, setCampos] = useState<Partial<Record<string, string>>>({});
  const [existente, setExistente] = useState<{ id: string; nome: string } | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const confirmado = useRef(false);
  const volta = rota('administracao.usuarios.convidar');

  const montar = () => {
    const fd = new FormData(form.current!);
    fd.set('papeis', fd.getAll('papel').map(String).join(','));
    fd.delete('papel');
    fd.set('confirmacao', confirmado.current ? 'true' : 'false');
    return fd;
  };
  const acao = useAcaoReautenticada(convidarUsuarioPelaTela, (e) => {
    if (e.ok) {
      guardarAviso(e.valor.aviso);
      router.push(rota('administracao.usuarios'));
      return;
    }
    confirmado.current = false;
    setCampos(e.campos ?? {});
    setExistente(e.existente ?? null);
    if (e.campos?.email) { setMensagem(null); email.current?.focus(); return; }
    setMensagem(mensagemDaRecusa(e));
  }, volta, undefined, () => { confirmado.current = false; });

  function enviar() {
    setMensagem(null);
    acao.executar(montar);
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (acao.pendente) return;
    // Gestor digitado e não escolhido: erro no campo, nada sai (R020B-05).
    if (exigirEscolha(e.currentTarget)) return;
    const fd = new FormData(e.currentTarget);
    if (fd.getAll('papel').includes('administrador') && !confirmado.current) {
      setConfirmar(String(fd.get('nome') ?? '').trim() || 'a pessoa');
      return;
    }
    enviar();
  }

  const erro = (nome: string) => campos[nome] ?? null;
  // Os diálogos ficam FORA do <form> (o do código tem um <form> próprio; aninhado é HTML inválido).
  return (
    <>
    <form ref={form} className="flex flex-col gap-6" noValidate onSubmit={aoEnviar} aria-label="Convidar usuário">
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="quem-e">
        <h2 id="quem-e" className="t-titulo-4">Quem é</h2>
        <div className="grade-campos">
          <Campo id="convite-nome" nome="nome" rotulo="Nome" erro={erro('nome')} autoComplete="off" />
          <div className="campo">
            <label className="campo-rotulo" htmlFor="convite-email">E-mail</label>
            <input ref={email} id="convite-email" name="email" type="email" className="controle" autoComplete="off"
              aria-invalid={erro('email') ? true : undefined} aria-describedby={erro('email') ? 'erro-convite-email' : undefined} />
            {erro('email') ? (
              <p className="erro-campo" id="erro-convite-email"><Icone nome="circle-alert" tamanho={16} />{erro('email')}</p>
            ) : null}
            {erro('email') && existente ? (
              <Link className="link-acesso" href={rota('administracao.usuario', { usuario: existente.id })}>{`Abrir o cadastro de ${existente.nome}`}</Link>
            ) : null}
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="convite-departamento">Departamento</label>
            <div className="controle-com-icone">
              <select id="convite-departamento" name="departamentoId" className="controle" defaultValue="">
                <option value="">Nenhum</option>
                {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </select>
              <Icone nome="chevron-down" tamanho={16} />
            </div>
          </div>
          <ComboboxDePessoa rotulo="Gestor" nome="gestorId" inicial={null} erroExterno={erro('gestorId')} />
        </div>
      </section>
      <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="o-que-pode">
        <h2 id="o-que-pode" className="t-titulo-4">O que pode fazer</h2>
        <p className="t-corpo-m text-texto-secundario">Todo usuário é solicitante. Marque os outros papéis só se a pessoa atende ou administra.</p>
        <fieldset className="flex flex-col gap-2">
          <legend className="visualmente-oculto">Papéis</legend>
          {PAPEIS_DO_CONVITE.map((p) => (
            <div key={p} className="flex flex-col">
              <label className="opcao"><input type="checkbox" name="papel" value={p} aria-describedby={`descricao-${p}`} />{ROTULO_DO_PAPEL[p]}</label>
              <p id={`descricao-${p}`} className="ajuda">{DESCRICAO_DO_PAPEL[p]}</p>
            </div>
          ))}
          {erro('papeis') ? <p className="erro-campo"><Icone nome="circle-alert" tamanho={16} />{erro('papeis')}</p> : null}
        </fieldset>
        <SeletorDeGrupos grupos={grupos} nome="grupos" />
      </section>
      {textos.faixaDaValidade ? <Faixa tom="informacao">O convite expira no prazo do provedor de autenticação. Se expirar, reenvie pela lista de usuários.</Faixa> : null}
      <div className="flex gap-3 flex-wrap pilha-estreita">
        <Botao tipo="primario" type="submit" icone="send" carregando={acao.pendente}>{textos.botao}</Botao>
        <BotaoLink href={rota('administracao.usuarios')}>Cancelar</BotaoLink>
      </div>
    </form>
      <Dialogo aberto={confirmar !== null} titulo={`Dar o papel de administrador a ${confirmar ?? 'a pessoa'}?`} aoFechar={() => setConfirmar(null)}>
        <p className="t-corpo-m">A pessoa poderá configurar toda a instalação, inclusive pessoas e papéis. A ação fica registrada na auditoria e os outros administradores são avisados.</p>
        <div className="botoes">
          <Botao onClick={() => setConfirmar(null)}>Voltar</Botao>
          <Botao tipo="primario" onClick={() => { confirmado.current = true; setConfirmar(null); enviar(); }}>Dar o papel</Botao>
        </div>
      </Dialogo>
    </>
  );
}

function Campo({ id, nome, rotulo, erro, autoComplete }: { id: string; nome: string; rotulo: string; erro: string | null; autoComplete?: string }) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <input id={id} name={nome} className="controle" autoComplete={autoComplete}
        aria-invalid={erro ? true : undefined} aria-describedby={erro ? `erro-${id}` : undefined} />
      {erro ? <p className="erro-campo" id={`erro-${id}`}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </div>
  );
}
