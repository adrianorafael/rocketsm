'use client';
/**
 * Bloco "Verificação em duas etapas" da TELA-026 (spec 0030, RF-CP21 a
 * RF-CP23 e Emenda E2). As datas chegam formatadas do servidor; nenhum id de
 * fator passa por aqui (a lista vai pela posição).
 */
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import {
  concluirTrocaDeAplicativo, descartarCadastro, iniciarTrocaDeAplicativo, removerAplicativo, removerVerificacaoEmDuasEtapas,
} from '@/app/_acoes/conta-seguranca';
import { ErroDeCampo } from '@/components/acesso/comum';
import { useAcaoReautenticada } from '@/components/administracao/reautenticacao';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { chaveEmGrupos } from '@/lib/dominio/chave-do-fator';
import { rota } from '@/lib/rotas';
import { rotuloDeRemover, rotuloDoAplicativo, tituloDosAplicativos, type EstadoDoSegundoFator } from '@/lib/dominio/conta/seguranca';
import { Confirmacao } from './confirmacao';

const VOLTA = rota('perfil.seguranca');

type Aviso = { tom: 'sucesso' | 'alerta' | 'critico'; texto: string } | null;

export function SegundoFator({ estado, mfaExigido, ativar }: { estado: EstadoDoSegundoFator; mfaExigido: boolean; ativar: string }) {
  const router = useRouter();
  const [aviso, setAviso] = useState<Aviso>(null);

  function concluir(texto: string, tom: 'sucesso' | 'alerta' = 'sucesso') {
    setAviso({ tom, texto });
    router.refresh();
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="bloco-fator">
      <h2 className="t-titulo-4" id="bloco-fator">{estado.tipo === 'varios' ? tituloDosAplicativos(estado.aplicativos.length) : 'Verificação em duas etapas'}</h2>
      {aviso ? <Faixa tom={aviso.tom}>{aviso.texto}</Faixa> : null}
      {estado.tipo === 'indisponivel' ? (
        <Faixa tom="alerta" acao={<Botao onClick={() => router.refresh()}>Tentar de novo</Botao>}>Não foi possível conferir agora. Tente de novo em alguns minutos.</Faixa>
      ) : estado.tipo === 'sem_fator' ? (
        <>
          <p className="t-corpo-m text-texto-secundario">Recomendada: além da senha, um código do aplicativo autenticador. Ativar pode encerrar as sessões em outros aparelhos.</p>
          <div><BotaoLink tipo="primario" href={ativar}>Ativar</BotaoLink></div>
        </>
      ) : estado.tipo === 'um' ? (
        <UmAplicativo ativadoEm={estado.ativadoEm} incompleto={estado.incompleto} mfaExigido={mfaExigido} concluir={concluir} recusar={setAviso} />
      ) : (
        <Aplicativos aplicativos={estado.aplicativos} concluir={concluir} recusar={setAviso} />
      )}
    </section>
  );
}

type Retorno = { concluir: (texto: string, tom?: 'sucesso' | 'alerta') => void; recusar: (aviso: Aviso) => void };

function UmAplicativo({ ativadoEm, incompleto, mfaExigido, concluir, recusar }: { ativadoEm: string; incompleto: boolean; mfaExigido: boolean } & Retorno) {
  const [trocando, setTrocando] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [cadastro, setCadastro] = useState<{ qr: string; chave: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const codigo = useRef<HTMLFormElement>(null);

  function fechar() {
    setTrocando(false);
    setRemovendo(false);
    setCadastro(null);
    setErro(null);
  }
  const falha = (mensagem: string) => { fechar(); recusar({ tom: 'critico', texto: mensagem }); };

  const comecar = useAcaoReautenticada(iniciarTrocaDeAplicativo, (e) => {
    if (e.ok) setCadastro(e.valor);
    else falha(e.mensagem);
  }, VOLTA);
  const confirmar = useAcaoReautenticada(concluirTrocaDeAplicativo, (e) => {
    if (e.ok) {
      fechar();
      concluir(e.valor.aviso ?? 'Aplicativo trocado.', e.valor.aviso ? 'alerta' : 'sucesso');
    } else if (e.campos?.codigo) setErro(e.campos.codigo);
    else falha(e.mensagem);
  }, VOLTA);
  const remover = useAcaoReautenticada(removerVerificacaoEmDuasEtapas, (e) => {
    if (e.ok) { fechar(); concluir('Verificação em duas etapas removida. As outras sessões foram encerradas.'); }
    else falha(e.mensagem);
  }, VOLTA);
  const descartar = useAcaoReautenticada(descartarCadastro, (e) => {
    if (e.ok) concluir('Cadastro incompleto descartado.');
    else falha(e.mensagem);
  }, VOLTA);

  function enviarCodigo(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (confirmar.pendente) return;
    setErro(null);
    confirmar.executar(() => new FormData(codigo.current!));
  }

  return (
    <>
      <p className="t-corpo-m">Ativada em {ativadoEm}.</p>
      {incompleto ? (
        <Faixa tom="alerta" viva={false} acao={<Botao carregando={descartar.pendente} onClick={() => descartar.executar(() => new FormData())}>Descartar</Botao>}>
          Há um cadastro de aplicativo que não terminou.
        </Faixa>
      ) : null}
      {mfaExigido ? <p className="t-legenda text-texto-secundario">A verificação em duas etapas é obrigatória para o seu papel.</p> : null}
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <Botao tipo="primario" onClick={() => { recusar(null); setTrocando(true); }}>Trocar de aplicativo</Botao>
        {mfaExigido ? null : <Botao tipo="secundario" onClick={() => { recusar(null); setRemovendo(true); }}>Remover verificação</Botao>}
      </div>

      <Dialogo aberto={trocando} titulo="Trocar de aplicativo" aoFechar={fechar} bloqueado={comecar.pendente || confirmar.pendente} folha>
        {cadastro ? (
          <form ref={codigo} className="flex flex-col gap-4" noValidate onSubmit={enviarCodigo} aria-label="Confirmar o aplicativo novo">
            <p className="t-corpo-m">Leia o QR code com o aplicativo novo ou digite a chave.</p>
            <div className="qr-do-fator">
              {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava atributo style, recusado pela CSP (spec 0015); a imagem é um data: já conferido no servidor */}
              <img src={cadastro.qr} alt="QR code para o aplicativo autenticador" width={162} height={162} />
            </div>
            <p className="chave-do-fator">{chaveEmGrupos(cadastro.chave)}</p>
            <div className="campo">
              <label className="campo-rotulo" htmlFor="codigo-novo">Código do aplicativo novo</label>
              <input
                id="codigo-novo" name="codigo" className="controle" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required
                aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'erro-codigo-novo' : undefined}
              />
              {erro ? <ErroDeCampo id="erro-codigo-novo" texto={erro} /> : null}
            </div>
            <div><Botao tipo="primario" type="submit" carregando={confirmar.pendente}>Confirmar o aplicativo novo</Botao></div>
          </form>
        ) : (
          <>
            <p className="t-corpo-m">Se o seu papel é privilegiado, as ações sensíveis ficam bloqueadas por 24 horas depois da troca.</p>
            <p className="t-corpo-m">Confirmar o aplicativo novo pode encerrar as sessões em outros aparelhos. O antigo só sai depois do código do novo.</p>
            <div><Botao tipo="primario" carregando={comecar.pendente} onClick={() => { if (!comecar.pendente) comecar.executar(() => new FormData()); }}>Começar</Botao></div>
          </>
        )}
      </Dialogo>

      <Confirmacao
        aberto={removendo} titulo="Remover a verificação em duas etapas?" confirmar="Remover" carregando={remover.pendente}
        aoVoltar={fechar} aoConfirmar={() => { if (!remover.pendente) remover.executar(() => new FormData()); }}
      >
        <p className="t-corpo-m">A conta volta a pedir só a senha, e as outras sessões são encerradas.</p>
      </Confirmacao>
    </>
  );
}

function Aplicativos({ aplicativos, concluir, recusar }: { aplicativos: { posicao: number; ativadoEm: string }[] } & Retorno) {
  const [alvo, setAlvo] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const total = aplicativos.length;

  function fechar() {
    setAlvo(null);
    setErro(null);
  }
  const { executar, pendente } = useAcaoReautenticada(removerAplicativo, (e) => {
    if (e.ok) { fechar(); concluir('Aplicativo removido.'); }
    else if (e.campos?.codigo) setErro(e.campos.codigo);
    else { fechar(); recusar({ tom: 'critico', texto: e.mensagem }); }
  }, VOLTA);

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendente) return;
    setErro(null);
    executar(() => new FormData(formulario.current!));
  }
  // Com dois, o código é o do que fica; com mais, o de qualquer um dos que ficam.
  const doCodigo = alvo === null ? '' : total === 2 ? `do aplicativo ${alvo === 0 ? 'novo' : 'antigo'}` : 'de um aplicativo que fica';

  return (
    <>
      <p className="t-corpo-m text-texto-secundario">A conta aceita o código de qualquer um deles. Deixe só o que você usa.</p>
      <ul className="flex flex-col gap-3">
        {aplicativos.map((a) => (
          <li key={a.posicao} className="flex flex-wrap items-center gap-3 pilha-estreita">
            <p className="t-corpo-m flex-1">{rotuloDoAplicativo(a.posicao, total)}, ativado em {a.ativadoEm}</p>
            <Botao tipo={a.posicao === 0 ? 'primario' : 'secundario'} onClick={() => { recusar(null); setAlvo(a.posicao); }}>
              {rotuloDeRemover(a.posicao, total)}
            </Botao>
          </li>
        ))}
      </ul>
      <Dialogo aberto={alvo !== null} titulo="Remover aplicativo" aoFechar={fechar} bloqueado={pendente}>
        {alvo === null ? null : (
          <form ref={formulario} key={alvo} className="flex flex-col gap-4" noValidate onSubmit={enviar} aria-label="Remover aplicativo">
            <input type="hidden" name="posicao" value={alvo} />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="codigo-remover">Código {doCodigo}</label>
              <input
                id="codigo-remover" name="codigo" className="controle" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required
                aria-invalid={erro ? true : undefined} aria-describedby={erro ? 'erro-codigo-remover' : undefined}
              />
              {erro ? <ErroDeCampo id="erro-codigo-remover" texto={erro} /> : null}
            </div>
            <div><Botao tipo="critico" type="submit" carregando={pendente}>Remover</Botao></div>
          </form>
        )}
      </Dialogo>
    </>
  );
}
