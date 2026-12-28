'use client';
/**
 * TELA-207, cartão "Dados" do grupo (spec 0031, RF-M05 e RF-M06): nome,
 * descrição, e-mail, finalidade, grupo pai, "Visível ao grupo pai",
 * "Restrito" e "Ativo". Os campos que a tela não edita (calendário, SLA
 * padrão, canal) vão ocultos com o valor lido, e o `atualizado_em` como
 * veio (CT-M02). Mudar "Restrito" ou desativar com registros abertos abre a
 * confirmação; só o "Confirmar" manda `confirmacao=true`, e ela não vale
 * para o envio seguinte. O diálogo fica fora do formulário (`<form>` não
 * se aninha).
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition, type FormEvent } from 'react';
import { salvarGrupo } from '@/app/_acoes/administracao';
import {
  camposOcultosDoGrupo, confirmacaoDoGrupo, type GrupoNoFormulario, ROTULOS_DAS_FINALIDADES, ROTULOS_DOS_CANAIS,
} from '@/lib/dominio/administracao/estrutura-telas';
import { FINALIDADES_DE_GRUPO } from '@/lib/dominio/administracao/tipos';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export function FormularioDoGrupo({ grupo, pais }: { grupo: GrupoNoFormulario | null; pais: { id: number; nome: string }[] }) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const pendenteDeConfirmar = useRef<FormData | null>(null);
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [paiId, setPaiId] = useState(grupo?.paiId === null || !grupo ? '' : String(grupo.paiId));
  const volta = grupo ? rota('administracao.grupo', { grupo: String(grupo.id) }) : rota('administracao.grupos.novo');

  function enviar(fd: FormData, confirmacao: boolean) {
    fd.set('confirmacao', confirmacao ? 'true' : 'false');
    setMensagem(null);
    iniciar(async () => {
      const r = await salvarGrupo(null, fd);
      if (!r.ok) {
        setErros(r.campos ?? {});
        setMensagem(mensagemDaRecusa(r));
        return;
      }
      setErros({});
      if (!grupo) { router.push(rota('administracao.grupo', { grupo: String(r.valor.id) })); return; }
      setMensagem({ tom: 'sucesso', texto: 'Grupo salvo.' });
      router.refresh();
    });
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    if (!String(fd.get('nome') ?? '').trim()) {
      setErros({ nome: 'Informe o nome do grupo.' });
      document.getElementById('grupo-nome')?.focus();
      return;
    }
    const texto = confirmacaoDoGrupo(grupo, fd.get('restrito') === 'true', fd.get('ativo') === 'true');
    if (texto) { pendenteDeConfirmar.current = fd; setConfirmar(texto); return; }
    enviar(fd, false);
  }

  function aoConfirmar() {
    const fd = pendenteDeConfirmar.current;
    pendenteDeConfirmar.current = null;
    setConfirmar(null);
    if (fd) enviar(fd, true);
  }

  function aoDesistir() {
    pendenteDeConfirmar.current = null;
    setConfirmar(null);
  }

  const ocultos = camposOcultosDoGrupo(grupo);
  const erro = (campo: string) => erros[campo] ? <p id={`grupo-${campo}-erro`} className="erro-campo">{erros[campo]}</p> : null;
  const descrito = (campo: string) => (erros[campo] ? `grupo-${campo}-erro` : undefined);
  return (
    <section className="cartao cartao-p flex flex-col gap-3" aria-labelledby="grupo-dados">
      <h2 id="grupo-dados" className="t-titulo-4">Dados</h2>
      <MensagemDaAcao mensagem={mensagem} volta={volta} />
      <form ref={formulario} className="flex flex-col gap-3" noValidate onSubmit={aoEnviar}>
        {Object.entries(ocultos).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <div className="grade-campos">
          <div className="campo">
            <label className="campo-rotulo" htmlFor="grupo-nome">Nome</label>
            <input id="grupo-nome" name="nome" className="controle" maxLength={120} defaultValue={grupo?.nome ?? ''}
              aria-invalid={Boolean(erros.nome)} aria-describedby={descrito('nome')} />
            {erro('nome')}
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="grupo-email">E-mail do grupo (opcional)</label>
            <input id="grupo-email" name="email" type="email" className="controle" maxLength={254} defaultValue={grupo?.email ?? ''}
              aria-invalid={Boolean(erros.email)} aria-describedby={descrito('email')} />
            {erro('email')}
          </div>
          <div className="campo largo">
            <label className="campo-rotulo" htmlFor="grupo-descricao">Descrição (opcional)</label>
            <textarea id="grupo-descricao" name="descricao" className="controle" rows={2} maxLength={500} defaultValue={grupo?.descricao ?? ''} />
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="grupo-finalidade">Finalidade</label>
            <select id="grupo-finalidade" name="finalidade" className="controle" defaultValue={grupo?.finalidade ?? 'atendimento'}
              aria-describedby="grupo-finalidade-ajuda">
              {FINALIDADES_DE_GRUPO.map((f) => <option key={f} value={f}>{ROTULOS_DAS_FINALIDADES[f]}</option>)}
            </select>
            <p id="grupo-finalidade-ajuda" className="ajuda">A finalidade não muda depois que o grupo recebe registros ou aprovações.</p>
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="grupo-pai">Grupo pai</label>
            <select id="grupo-pai" name="paiId" className="controle" value={paiId} onChange={(e) => setPaiId(e.target.value)}
              disabled={grupo?.temFilhos ?? false} aria-describedby={grupo?.temFilhos ? 'grupo-pai-ajuda' : undefined}>
              <option value="">Nenhum</option>
              {pais.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            {grupo?.temFilhos ? <p id="grupo-pai-ajuda" className="ajuda">Este grupo tem subgrupos e não pode ter pai.</p> : null}
          </div>
        </div>
        {paiId !== '' ? (
          <label className="opcao">
            <input type="checkbox" name="visivelParaGrupoPai" value="true" defaultChecked={grupo?.visivelParaGrupoPai ?? false} />
            Visível ao grupo pai (os membros do pai veem os registros deste grupo)
          </label>
        ) : null}
        <label className="opcao">
          <input type="checkbox" name="restrito" value="true" defaultChecked={grupo?.restrito ?? false} />
          Restrito (atende registros sensíveis)
        </label>
        <label className="opcao">
          <input type="checkbox" name="ativo" value="true" defaultChecked={grupo?.ativo ?? true} />
          Ativo
        </label>
        {grupo ? <p className="ajuda">{`Canal de chat: ${ROTULOS_DOS_CANAIS[grupo.canal]}.`}</p> : null}
        <div className="botoes">
          <Botao type="submit" tipo="primario" carregando={pendente}>{grupo ? 'Salvar alterações' : 'Criar grupo'}</Botao>
        </div>
      </form>
      <Dialogo aberto={confirmar !== null} titulo="Confirmar a mudança do grupo" aoFechar={aoDesistir} bloqueado={pendente}>
        <div className="flex flex-col gap-3">
          <p className="t-corpo-m">{confirmar}</p>
          <div className="botoes">
            <Botao onClick={aoDesistir}>Cancelar</Botao>
            <Botao tipo="primario" onClick={aoConfirmar}>Confirmar</Botao>
          </div>
        </div>
      </Dialogo>
    </section>
  );
}
