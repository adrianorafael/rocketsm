'use client';
/**
 * Reconfirmação do código dentro da tela (spec 0021, RF-D22): quando a ação
 * responde `reautenticacao_exigida`, abre o diálogo "Confirme que é você";
 * no acerto, reenvia o pedido uma vez, montado do estado ATUAL do formulário
 * (nunca de um FormData congelado). Se o reenvio pede o código de novo, o
 * diálogo mostra "Não foi possível confirmar agora. Entre de novo para
 * continuar." com o "Entrar de novo para confirmar" do plano B (RF-D24,
 * `entrarDeNovoParaConfirmar`) e não reabre sozinho;
 * `fator_nao_estabelecido` fecha o diálogo e devolve a mensagem à tela. A
 * volta de reserva é a TELA-002 com `reconfirmar=1` (RF-D21).
 *
 * Um diálogo só por tela (revisão R020B-02): `ProvedorDeReautenticacao`, na
 * moldura da administração, desenha o diálogo; cada `useAcaoReautenticada`
 * pede a ele. O conteúdo remonta a cada abertura (`key`), com ids de
 * `useId`: o campo nunca reabre com o código ou o erro da vez anterior
 * (R020B-04).
 *
 * Desistir (R020B-03): "Voltar", "Fechar" e Esc durante a conferência do
 * código cancelam a ação: o reenvio não sai. O código, se o servidor já o
 * aceitou, continua valendo para a sessão (a próxima ação privilegiada nos
 * 540 s seguintes não pede de novo). Depois que o reenvio sai, ele não volta:
 * o diálogo trava o fechamento enquanto ele roda, e se o navegador fecha
 * assim mesmo (Esc repetido), a tela mostra o resultado do reenvio.
 *
 * As ações são Server Actions chamadas direto (a conferência de Origin do
 * Next continua); nenhum valor de módulo com Zod é importado aqui.
 */
import {
  createContext, startTransition, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition,
  type FormEvent, type ReactNode,
} from 'react';
import { entrarDeNovoParaConfirmar, reconfirmarSegundoFator } from '@/app/_acoes/autenticacao';
import { ControleDaReconfirmacao } from '@/lib/dominio/administracao/reconfirmacao';
import { comParametro, comVoltar, rota } from '@/lib/rotas';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';
import { Dialogo } from '@/components/ui/dialogo';

export const NAO_FOI_POSSIVEL_CONFIRMAR = 'Não foi possível confirmar agora. Entre de novo para continuar.';

type Acao<T> = (anterior: unknown, formulario: FormData) => Promise<EstadoDaAcaoDeRegistro<T>>;

/** Quem abriu o diálogo: o reenvio no acerto e o "desistir" de quem pediu. */
type Dono = { aoConfirmar: () => void; aoDesistir: () => void };

/** O diálogo aberto; `id` é a geração (muda a cada abertura e a cada fechamento). */
type Aberto = { id: number; volta: string; erroFinal: string | null; ocupado: boolean };

type Reautenticacao = {
  /** Abre o diálogo para um dono e devolve a geração. */
  abrir: (volta: string, dono: Dono) => number;
  /** Se a geração ainda é a do diálogo aberto (ninguém desistiu nem fechou). */
  vigente: (geracao: number) => boolean;
  /** O reenvio pediu o código de novo: o estado final, com o plano B. */
  mostrarErroFinal: (geracao: number) => void;
  /** Fecha sem desistir (a ação terminou). */
  fechar: (geracao: number) => void;
  /** O reenvio está rodando: "Confirmar" carrega e o diálogo não fecha. */
  ocupar: (geracao: number, ocupado: boolean) => void;
};

const ContextoDaReautenticacao = createContext<Reautenticacao | null>(null);

/**
 * O diálogo "Confirme que é você" da tela, um só (R020B-02). Fica fora dos
 * formulários da tela (`<form>` aninhado é HTML inválido).
 */
export function ProvedorDeReautenticacao({ children }: { children: ReactNode }) {
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [controle] = useState(() => new ControleDaReconfirmacao<Dono>());

  const api = useMemo<Reautenticacao>(() => ({
    abrir(volta, novo) {
      const g = controle.abrir(novo);
      setAberto({ id: g, volta, erroFinal: null, ocupado: false });
      return g;
    },
    vigente: (g) => controle.vigente(g),
    mostrarErroFinal(g) {
      if (!controle.vigente(g)) return;
      setAberto((a) => (a ? { ...a, erroFinal: NAO_FOI_POSSIVEL_CONFIRMAR, ocupado: false } : a));
    },
    fechar(g) {
      if (controle.fechar(g)) setAberto(null);
    },
    ocupar(g, ocupado) {
      if (!controle.vigente(g)) return;
      setAberto((a) => (a && a.ocupado !== ocupado ? { ...a, ocupado } : a));
    },
  }), [controle]);

  // A pessoa fechou ("Voltar", "Fechar", Esc), ou o diálogo fechou depois da ação: nada mais deste pedido vale.
  const desistir = useCallback(() => {
    setAberto(null);
    controle.desistir()?.aoDesistir();
  }, [controle]);

  const confirmar = useCallback((g: number) => controle.donoVigente(g)?.aoConfirmar(), [controle]);

  return (
    <ContextoDaReautenticacao.Provider value={api}>
      {children}
      <Dialogo aberto={aberto !== null} titulo="Confirme que é você" aoFechar={desistir} bloqueado={aberto?.ocupado ?? false}>
        {aberto ? (
          <ConteudoDaReconfirmacao
            key={aberto.id} geracao={aberto.id} volta={aberto.volta} erroFinal={aberto.erroFinal} ocupado={aberto.ocupado}
            vigente={api.vigente} aoVoltar={desistir} aoConfirmar={confirmar}
          />
        ) : null}
      </Dialogo>
    </ContextoDaReautenticacao.Provider>
  );
}

/**
 * Executa uma Server Action com o diálogo de reconfirmação da tela.
 *
 * @param acao - A Server Action (assinatura de `useActionState`).
 * @param aoTerminar - Recebe o estado final (sucesso ou recusa que não é a do código).
 * @param volta - A tela atual, para a reserva e para o plano B.
 * @param pedeCodigo - Diz se uma resposta `ok` é parcial e ainda pede o código.
 * @param aoDesistir - Chamado quando a pessoa fecha o diálogo sem que o reenvio saia (desfaz confirmações já dadas).
 * @throws Error fora de `ProvedorDeReautenticacao`.
 */
export function useAcaoReautenticada<T>(
  acao: Acao<T>, aoTerminar: (estado: EstadoDaAcaoDeRegistro<T>) => void, volta: string,
  pedeCodigo?: (valor: T) => boolean,
  aoDesistir?: () => void,
) {
  const dialogo = useContext(ContextoDaReautenticacao);
  if (!dialogo) throw new Error('useAcaoReautenticada fora de ProvedorDeReautenticacao');
  const [pendente, iniciar] = useTransition();
  const montar = useRef<(() => FormData) | null>(null);
  const pedido = useRef<number | null>(null);
  const terminar = useRef(aoTerminar);
  const parcial = useRef(pedeCodigo);
  const desistir = useRef(aoDesistir);
  const reenviarRef = useRef<() => void>(() => {});
  useEffect(() => { terminar.current = aoTerminar; parcial.current = pedeCodigo; desistir.current = aoDesistir; });

  const abrirDialogo = useCallback(() => {
    pedido.current = dialogo.abrir(volta, {
      aoConfirmar: () => reenviarRef.current(),
      aoDesistir: () => { pedido.current = null; desistir.current?.(); },
    });
  }, [dialogo, volta]);

  const tratar = useCallback((e: EstadoDaAcaoDeRegistro<T>, reenvio: boolean) => {
    const g = pedido.current;
    // Resposta parcial (a ficha gravou uma parte e a seguinte pediu o código):
    // o formulário adota o que gravou antes, e o reenvio sai do estado novo.
    const pedeDeNovo = (e.ok && parcial.current?.(e.valor)) || (!e.ok && e.reautenticacao === 'codigo');
    if (pedeDeNovo) {
      if (e.ok) terminar.current(e);
      if (!reenvio) { abrirDialogo(); return; }
      // O reenvio pediu o código de novo: não reabre sozinho (é o caso do plano B).
      if (g !== null) dialogo.mostrarErroFinal(g);
      return;
    }
    if (g !== null) dialogo.fechar(g);
    pedido.current = null;
    terminar.current(e);
  }, [abrirDialogo, dialogo]);

  const executar = useCallback((m: () => FormData) => {
    montar.current = m;
    iniciar(async () => tratar(await acao(null, m()), false));
  }, [acao, tratar]);

  const reenviar = useCallback(() => {
    const m = montar.current;
    const g = pedido.current;
    // Desistiu antes do reenvio sair: nada sai (R020B-03).
    if (!m || g === null || !dialogo.vigente(g)) return;
    iniciar(async () => tratar(await acao(null, m()), true));
  }, [acao, tratar, dialogo]);
  useEffect(() => { reenviarRef.current = reenviar; }, [reenviar]);

  // Enquanto o reenvio roda, o diálogo não fecha (o pedido já foi ao servidor).
  useEffect(() => { if (pedido.current !== null) dialogo.ocupar(pedido.current, pendente); }, [pendente, dialogo]);

  return { executar, pendente };
}

function ConteudoDaReconfirmacao({ geracao, volta, erroFinal, ocupado, vigente, aoVoltar, aoConfirmar }: {
  geracao: number; volta: string; erroFinal: string | null; ocupado: boolean;
  vigente: (g: number) => boolean; aoVoltar: () => void; aoConfirmar: (g: number) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLInputElement>(null);
  const id = useId();
  const idCampo = `${id}-codigo`;
  const idErro = `${id}-erro`;
  const reserva = comParametro(comVoltar(rota('confirmar-segundo-fator'), volta), 'reconfirmar', '1');

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviando || ocupado) return;
    const fd = new FormData(e.currentTarget);
    setEnviando(true);
    startTransition(async () => {
      const r = await reconfirmarSegundoFator(null, fd);
      // A pessoa desistiu enquanto o código era conferido: o reenvio não sai.
      if (!vigente(geracao)) return;
      setEnviando(false);
      if (r.ok) { setErro(null); aoConfirmar(geracao); return; }
      setErro(r.campos?.codigo ?? r.mensagem);
      if (campo.current) { campo.current.value = ''; campo.current.focus(); }
    });
  }

  if (erroFinal) {
    return (
      <form className="flex flex-col gap-4" action={entrarDeNovoParaConfirmar}>
        <p className="erro-campo" role="alert"><Icone nome="circle-alert" tamanho={16} />{erroFinal}</p>
        <p className="t-corpo-m">Ao entrar de novo, o que não foi salvo nesta tela se perde.</p>
        <input type="hidden" name="voltar" value={volta} />
        <div className="botoes">
          <Botao onClick={aoVoltar}>Voltar</Botao>
          <Botao tipo="primario" type="submit">Entrar de novo para confirmar</Botao>
        </div>
      </form>
    );
  }
  return (
    <form className="flex flex-col gap-4" noValidate onSubmit={aoEnviar}>
      <p className="t-corpo-m">Digite o código de 6 dígitos que aparece agora no seu aplicativo autenticador.</p>
      <div className="campo">
        <label className="campo-rotulo" htmlFor={idCampo}>Código de verificação</label>
        <input
          ref={campo} id={idCampo} name="codigo" className="controle" inputMode="numeric" autoComplete="one-time-code"
          maxLength={6} required autoFocus aria-invalid={erro ? true : undefined} aria-describedby={erro ? idErro : undefined}
        />
        {erro ? <p className="erro-campo" id={idErro}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
      </div>
      <a className="link-acesso" href={reserva}>Confirmar em outra tela</a>
      <div className="botoes">
        <Botao onClick={aoVoltar} desabilitado={ocupado}>Voltar</Botao>
        <Botao tipo="primario" type="submit" carregando={enviando || ocupado} desabilitado={enviando || ocupado}>Confirmar</Botao>
      </div>
    </form>
  );
}
