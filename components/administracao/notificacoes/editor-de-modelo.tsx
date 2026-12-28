'use client';
/**
 * TELA-225, o editor do modelo escolhido (spec 0034, entrega C, RF-AD11 e
 * RF-AD12): assunto (no e-mail), corpo, "Ativo", as variáveis da família e
 * a prévia ao lado, renderizada no navegador pela mesma função do servidor
 * (`previsualizarModelo`, texto puro, nunca HTML). A conferência do modelo
 * (`motivoDoModeloInvalido`, a mesma porta do banco) roda antes de enviar e
 * aponta o campo. Os diálogos do teste e da restauração ficam fora do
 * formulário (`<form>` aninhado é inválido).
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { enviarTesteDoModelo, restaurarModeloMensagem, salvarModeloMensagem } from '@/app/_acoes/notificacoes';
import type { ModeloDeMensagem } from '@/lib/dados/notificacoes';
import { MENSAGENS_DE_NOTIFICACOES as M } from '@/lib/dominio/notificacoes/mensagens';
import { LIMITES_DO_MODELO, motivoDoModeloInvalido, previsualizarModelo, type MotivoDoModelo } from '@/lib/dominio/notificacoes/modelos';
import { rotuloDoModelo } from '@/lib/dominio/notificacoes/telas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

/** O motivo que é do assunto (o resto aponta o corpo). */
function motivoDoAssunto(codigo: string, assunto: string): MotivoDoModelo | null {
  const m = motivoDoModeloInvalido({ codigo, canal: 'app', assunto, corpo: '{{link}}' });
  return m === 'link_obrigatorio' ? null : m;
}

export function EditorDeModelo({ modelo, email, volta }: { modelo: ModeloDeMensagem; email: string | null; volta: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [assunto, setAssunto] = useState(modelo.assunto ?? '');
  const [corpo, setCorpo] = useState(modelo.corpo);
  const [ativo, setAtivo] = useState(modelo.ativo);
  const [erros, setErros] = useState<{ assunto?: string; corpo?: string }>({});
  const [dialogo, setDialogo] = useState<'teste' | 'restaurar' | null>(null);
  const email_ = modelo.canal === 'email';
  const alterado = assunto !== (modelo.assunto ?? '') || corpo !== modelo.corpo || ativo !== modelo.ativo;
  const previa = previsualizarModelo({ codigo: modelo.codigo, assunto: email_ ? assunto : null, corpo });
  const nome = rotuloDoModelo(modelo.codigo, modelo.canal);

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const deAssunto = email_ ? motivoDoAssunto(modelo.codigo, assunto) : null;
    const geral = motivoDoModeloInvalido({ codigo: modelo.codigo, canal: modelo.canal, assunto: email_ ? assunto : null, corpo });
    if (deAssunto !== null || geral !== null) {
      const novos = deAssunto !== null ? { assunto: M.modelo[deAssunto] } : { corpo: M.modelo[geral as MotivoDoModelo] };
      setErros(novos);
      document.getElementById(novos.assunto ? 'modelo-assunto' : 'modelo-corpo')?.focus();
      return;
    }
    setErros({});
    const fd = new FormData();
    fd.set('id', String(modelo.id));
    fd.set('atualizadoEm', modelo.atualizado_em);
    fd.set('assunto', email_ ? assunto : (modelo.assunto ?? ''));
    fd.set('corpo', corpo);
    fd.set('ativo', ativo ? 'true' : 'false');
    iniciar(async () => {
      const r = await salvarModeloMensagem(null, fd);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: 'Modelo salvo.' });
      router.refresh();
    });
  }

  function enviarTeste() {
    const fd = new FormData();
    fd.set('id', String(modelo.id));
    iniciar(async () => {
      const r = await enviarTesteDoModelo(null, fd);
      setDialogo(null);
      setMensagem(r.ok ? { tom: 'sucesso', texto: M.testeEnviado } : mensagemDaRecusa(r));
    });
  }

  function restaurar() {
    const fd = new FormData();
    fd.set('id', String(modelo.id));
    fd.set('atualizadoEm', modelo.atualizado_em);
    iniciar(async () => {
      const r = await restaurarModeloMensagem(null, fd);
      setDialogo(null);
      if (!r.ok) { setMensagem(mensagemDaRecusa(r)); return; }
      setMensagem({ tom: 'sucesso', texto: 'Modelo restaurado ao texto de fábrica.' });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <h2 className="t-titulo-4">{nome}</h2>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <div className="grid gap-4 lg:grid-cols-2">
        <form className="cartao cartao-p flex flex-col gap-3 min-w-0" noValidate onSubmit={salvar} aria-label={`Editar ${nome}`}>
          {email_ ? (
            <div className="campo">
              <label className="campo-rotulo" htmlFor="modelo-assunto">Assunto</label>
              <input id="modelo-assunto" className="controle" value={assunto} maxLength={LIMITES_DO_MODELO.assunto}
                onChange={(e) => setAssunto(e.target.value)} aria-invalid={Boolean(erros.assunto)}
                aria-describedby={erros.assunto ? 'modelo-assunto-erro' : undefined} />
              {erros.assunto ? <p id="modelo-assunto-erro" className="erro-campo">{erros.assunto}</p> : null}
            </div>
          ) : null}
          <div className="campo">
            <label className="campo-rotulo" htmlFor="modelo-corpo">Texto da mensagem</label>
            <textarea id="modelo-corpo" className="controle" rows={10} value={corpo} onChange={(e) => setCorpo(e.target.value)}
              aria-invalid={Boolean(erros.corpo)} aria-describedby={`modelo-variaveis${erros.corpo ? ' modelo-corpo-erro' : ''}`} />
            {erros.corpo ? <p id="modelo-corpo-erro" className="erro-campo">{erros.corpo}</p> : null}
          </div>
          <div id="modelo-variaveis" className="flex flex-col gap-1">
            <p className="t-rotulo-m">Variáveis deste modelo</p>
            <ul className="flex flex-wrap gap-2">
              {modelo.variaveis.map((v) => <li key={v} className="min-w-0 break-all"><code className="t-mono">{`{{${v}}}`}</code></li>)}
            </ul>
          </div>
          <label className="opcao"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Ativo</label>
          <div className="flex flex-wrap gap-2 pilha-estreita">
            <Botao type="submit" tipo="primario" carregando={pendente}>Salvar modelo</Botao>
            {email_ ? <Botao onClick={() => setDialogo('teste')} desabilitado={pendente}>Enviar teste para mim</Botao> : null}
            {modelo.restauravel ? <Botao tipo="terciario" onClick={() => setDialogo('restaurar')} desabilitado={pendente}>Restaurar o modelo de fábrica</Botao> : null}
          </div>
        </form>
        <section className="cartao cartao-p flex flex-col gap-2 min-w-0" aria-labelledby="modelo-previa">
          <h3 id="modelo-previa" className="t-rotulo-m">Prévia com um registro de exemplo</h3>
          {email_ ? <p className="t-corpo-m"><strong>{previa.assunto || '(sem assunto)'}</strong></p> : null}
          <p className="t-corpo-m whitespace-pre-wrap break-words">{previa.corpo}</p>
        </section>
      </div>
      <Dialogo aberto={dialogo === 'teste'} titulo="Enviar teste para mim" aoFechar={() => setDialogo(null)} bloqueado={pendente}>
        <div className="flex flex-col gap-3">
          <p className="t-corpo-m">{email ? `O teste vai para ${email}, com o texto salvo do modelo e um registro de exemplo.` : 'O teste vai para o e-mail do seu perfil, com o texto salvo do modelo.'}</p>
          {alterado ? <p className="t-corpo-m">Há alterações não salvas: o teste usa o texto que está salvo.</p> : null}
          <div className="botoes">
            <Botao onClick={() => setDialogo(null)} desabilitado={pendente}>Cancelar</Botao>
            <Botao tipo="primario" carregando={pendente} onClick={() => { if (!pendente) enviarTeste(); }}>Enviar teste</Botao>
          </div>
        </div>
      </Dialogo>
      <Dialogo aberto={dialogo === 'restaurar'} titulo="Restaurar o modelo de fábrica?" aoFechar={() => setDialogo(null)} bloqueado={pendente}>
        <div className="flex flex-col gap-3">
          <p className="t-corpo-m">O assunto e o texto voltam ao original do FeedSM. O texto atual é perdido.</p>
          <div className="botoes">
            <Botao onClick={() => setDialogo(null)} desabilitado={pendente}>Cancelar</Botao>
            <Botao tipo="primario" carregando={pendente} onClick={() => { if (!pendente) restaurar(); }}>Restaurar</Botao>
          </div>
        </div>
      </Dialogo>
    </div>
  );
}
