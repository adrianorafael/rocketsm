'use client';
/**
 * TELA-224 (spec 0034, entrega C, RF-AD09 e RF-AD10): as regras agrupadas
 * por evento, um formulário por regra. Só os canais e "Ativa" mudam; nome,
 * tipo, evento e destinatários voltam como foram lidos, e o alcance
 * (condições, pessoas, grupos) não passa por aqui. As restrições do banco
 * (nota privada, tarefa interna) são conferidas antes de enviar
 * (`motivoDaRegraInvalida`); o banco confere de novo.
 */
import { useRouter } from 'next/navigation';
import { useState, useTransition, type FormEvent } from 'react';
import { salvarRegraNotificacao } from '@/app/_acoes/notificacoes';
import type { RegraDeNotificacao } from '@/lib/dados/notificacoes';
import { MENSAGENS_DE_NOTIFICACOES as M } from '@/lib/dominio/notificacoes/mensagens';
import {
  CANAIS_DA_REGRA, EVENTOS_DE_REGRA, motivoDaRegraInvalida, type CanalDaRegra, type DestinatarioDaRegra, type EventoDeRegra,
} from '@/lib/dominio/notificacoes/regras';
import {
  dataHoraDaTela, ROTULOS_DOS_CANAIS, ROTULOS_DOS_EVENTOS, rotuloDoAlcanceDoTipo, textoDosDestinatarios,
} from '@/lib/dominio/notificacoes/telas';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from '../mensagem-da-acao';

export function RegrasDeNotificacao({ regras }: { regras: readonly RegraDeNotificacao[] }) {
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const grupos = EVENTOS_DE_REGRA.map((e) => ({ evento: e, regras: regras.filter((r) => r.evento === e) })).filter((g) => g.regras.length);
  const outras = regras.filter((r) => !(EVENTOS_DE_REGRA as readonly string[]).includes(r.evento));
  return (
    <div className="flex flex-col gap-4">
      <Faixa tom="informacao" viva={false}>A nota privada nunca vai ao solicitante, por e-mail nem a canal de grupo, qualquer que seja a regra.</Faixa>
      <MensagemDaAcao mensagem={mensagem} volta={rota('administracao.notificacoes.regras')} />
      {regras.length === 0 ? <p className="t-corpo-m">Nenhuma regra cadastrada. As regras de fábrica entram com a instalação.</p> : null}
      {[...grupos, ...(outras.length ? [{ evento: 'outros', regras: outras }] : [])].map((g) => (
        <section key={g.evento} className="flex flex-col gap-2" aria-labelledby={`evento-${g.evento}`}>
          <h2 id={`evento-${g.evento}`} className="t-titulo-4">{ROTULOS_DOS_EVENTOS[g.evento as EventoDeRegra] ?? 'Outros eventos'}</h2>
          <ul className="flex flex-col gap-2">
            {g.regras.map((r) => <li key={r.id}><LinhaDaRegra regra={r} aoTerminar={setMensagem} /></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}

function LinhaDaRegra({ regra, aoTerminar }: { regra: RegraDeNotificacao; aoTerminar: (m: Mensagem) => void }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [canais, setCanais] = useState<readonly string[]>(regra.canais);
  const [ativo, setAtivo] = useState(regra.ativo);
  const [erro, setErro] = useState<string | null>(null);
  const [lida, setLida] = useState(regra.atualizado_em);
  // Nova leitura do servidor: recomeça dela.
  if (lida !== regra.atualizado_em) { setLida(regra.atualizado_em); setCanais(regra.canais); setAtivo(regra.ativo); }
  const mudou = ativo !== regra.ativo || [...canais].sort().join() !== [...regra.canais].sort().join();
  const idErro = `regra-${regra.id}-erro`;

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    if (!mudou) { setErro('Nada a salvar: nenhum canal nem a ativação mudou.'); return; }
    if (canais.length === 0) { setErro('Escolha ao menos um canal, ou desligue "Ativa".'); return; }
    const motivo = motivoDaRegraInvalida({
      evento: regra.evento as EventoDeRegra, tipoRegistro: regra.tipo_registro,
      destinatarios: regra.destinatarios as DestinatarioDaRegra[], canais: canais as CanalDaRegra[],
    });
    if (motivo !== null) { setErro(M.regra[motivo]); return; }
    setErro(null);
    const fd = new FormData();
    fd.set('id', String(regra.id));
    fd.set('atualizadoEm', regra.atualizado_em);
    fd.set('nome', regra.nome);
    fd.set('tipoRegistro', regra.tipo_registro ?? '');
    fd.set('evento', regra.evento);
    for (const d of regra.destinatarios) fd.append('destinatarios', d);
    for (const c of canais) fd.append('canais', c);
    fd.set('ativo', ativo ? 'true' : 'false');
    iniciar(async () => {
      const r = await salvarRegraNotificacao(null, fd);
      if (!r.ok) { aoTerminar(mensagemDaRecusa(r)); return; }
      aoTerminar({ tom: 'sucesso', texto: `Regra "${regra.nome}" salva.` });
      router.refresh();
    });
  }

  return (
    <form className="cartao cartao-p flex flex-col gap-3" noValidate onSubmit={salvar} aria-label={`Regra ${regra.nome}`}>
      <div className="flex flex-col gap-1">
        <p className="t-rotulo-m">{regra.nome}</p>
        <p className="t-corpo-m">{`${rotuloDoAlcanceDoTipo(regra.tipo_registro)}. Para: ${textoDosDestinatarios(regra.destinatarios)}.`}</p>
        {!regra.ativo && regra.desativada_em ? (
          <p className="ajuda">{`Desativada${regra.desativada_por ? ` por ${regra.desativada_por}` : ''} em ${dataHoraDaTela(regra.desativada_em)}.`}</p>
        ) : null}
      </div>
      <fieldset className="flex flex-col gap-1" aria-describedby={erro ? idErro : undefined}>
        <legend className="t-rotulo-m">Canais</legend>
        <div className="flex flex-wrap gap-x-4">
          {CANAIS_DA_REGRA.map((c) => (
            <label key={c} className="opcao">
              <input type="checkbox" checked={canais.includes(c)}
                onChange={(e) => setCanais((atuais) => (e.target.checked ? [...atuais, c] : atuais.filter((x) => x !== c)))} />
              {ROTULOS_DOS_CANAIS[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="opcao"><input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />Ativa</label>
      {erro ? <p id={idErro} className="erro-campo" role="alert">{erro}</p> : null}
      <div className="botoes"><Botao type="submit" tipo="primario" carregando={pendente}>Salvar regra<span className="visualmente-oculto">{` ${regra.nome}`}</span></Botao></div>
    </form>
  );
}
