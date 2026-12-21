'use client';
/**
 * A ficha da pessoa, TELA-203 (spec 0021, RF-D10 a RF-D16; quadros 72:19282
 * e 72:19900). O formulário de Dados e Papéis é um só, enviado por "Salvar
 * alterações" do cabeçalho (`form`), com `onSubmit`, `preventDefault` e
 * `startTransition`. A trava, os papéis e o e-mail carregados ficam em
 * estado do cliente e mudam só pela resposta da ação (RF-D12, R0021-05): a
 * releitura do servidor depois de salvar não apaga o que foi digitado. As
 * ações do cartão "Acesso e sessões" descartam a edição não salva (com
 * aviso no diálogo) e remontam o formulário com a ficha relida.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  cancelarConvite, desativarUsuario, desbloquearSegundoFatorUsuario, encerrarSessoesUsuario, incluirMembroGrupo, reativarUsuario,
  redefinirMfaUsuario, reenviarConvite, retirarMembroGrupo, salvarFichaDoUsuario,
} from '@/app/_acoes/administracao';
import type { FichaDaPessoa } from '@/lib/dados/administracao';
import type { FichaSalva } from '@/lib/casos-de-uso/administracao/ficha';
import { DESCRICAO_DO_PAPEL, ROTULO_DO_PAPEL, SITUACAO } from '@/lib/dominio/administracao/apresentacao';
import {
  acaoTemDialogo, acoesDaFicha, ALTERACOES_NAO_SALVAS, confirmacaoDoPapel, dialogoDaAcao, PAPEIS_DA_FICHA, papelIncompativel,
  ROTULO_DA_ACAO, segundoFatorEmTexto, sessoesAbertasEmTexto, SUCESSO_DA_ACAO, type AcaoDaFicha, type ConfirmacaoDoPapel,
} from '@/lib/dominio/administracao/ficha';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';
import { ComboboxDePessoa, exigirEscolha } from './combobox-de-pessoa';
import { Dialogo } from '@/components/ui/dialogo';
import { mensagemDaRecusa, MensagemDaAcao, type Mensagem } from './mensagem-da-acao';
import { useAcaoReautenticada } from './reautenticacao';

type Opcao = { id: number; nome: string };
type Acesso = { cadastradoEm: string; ultimoAcesso: string; sessoes: number; fatorDesde: string | null; bloqueado: boolean };
type AcaoDoCartao = AcaoDaFicha | 'desbloquear';
type Estado = EstadoDaAcaoDeRegistro<unknown>;

const ACOES: Record<AcaoDoCartao, (anterior: unknown, f: FormData) => Promise<Estado>> = {
  encerrar_sessoes: encerrarSessoesUsuario, redefinir_fator: redefinirMfaUsuario, desativar: desativarUsuario,
  reenviar_convite: reenviarConvite, cancelar_convite: cancelarConvite, reativar: reativarUsuario,
  desbloquear: desbloquearSegundoFatorUsuario,
};

/** Um despachante estável para o diálogo de reconfirmação: o campo `acao` escolhe a Server Action. */
async function despachar(anterior: unknown, f: FormData): Promise<Estado> {
  const acao = String(f.get('acao')) as AcaoDoCartao;
  f.delete('acao');
  return ACOES[acao](anterior, f);
}

const avisoDe = (valor: unknown): string | null =>
  typeof valor === 'object' && valor !== null && 'aviso' in valor && typeof valor.aviso === 'string' ? valor.aviso : null;

export function FichaDoUsuario(p: {
  ficha: FichaDaPessoa; acesso: Acesso; origem: string; departamentos: Opcao[]; localizacoes: Opcao[]; grupos: Opcao[] | null;
  fusoPadrao: string; fusos: string[]; propria: boolean; reconfirmado: boolean; volta: string;
}) {
  const { ficha, acesso } = p;
  const router = useRouter();
  const [mensagem, setMensagem] = useState<Mensagem | null>(null);
  const [geracao, setGeracao] = useState(0);
  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [pedido, setPedido] = useState<AcaoDoCartao | null>(null);
  const aguardando = useRef(false);
  const ultimaAcao = useRef<AcaoDoCartao | null>(null);
  const leitura = ficha.estado === 'anonimizado';

  // Depois de uma ação do cartão, a ficha relida remonta o formulário limpo.
  useEffect(() => {
    if (!aguardando.current) return;
    aguardando.current = false;
    setGeracao((g) => g + 1);
  }, [ficha]);

  const acao = useAcaoReautenticada(despachar, (e) => {
    if (!e.ok) { setMensagem(mensagemDaRecusa(e)); return; }
    const feita = ultimaAcao.current;
    const aviso = avisoDe(e.valor);
    const texto = SUCESSO_DA_ACAO[feita ?? 'encerrar_sessoes'];
    setMensagem({ tom: 'sucesso', texto: aviso && feita !== 'desbloquear' ? (feita === 'redefinir_fator' ? aviso : `${texto} ${aviso}`) : texto });
    aguardando.current = true;
    setSujo(false);
    router.refresh();
  }, p.volta);

  function rodar(a: AcaoDoCartao) {
    setPedido(null);
    setMensagem(null);
    ultimaAcao.current = a;
    acao.executar(() => {
      const f = new FormData();
      f.set('acao', a);
      if (a === 'reenviar_convite' || a === 'cancelar_convite') f.set('conviteId', String(ficha.convite?.id ?? ''));
      else f.set('usuarioId', ficha.id);
      return f;
    });
  }

  function pedir(a: AcaoDoCartao) {
    if (acao.pendente) return;
    const temDialogo = a === 'desbloquear' ? false : acaoTemDialogo(a);
    if (temDialogo || sujo) setPedido(a);
    else rodar(a);
  }

  const situacao = SITUACAO[ficha.estado];
  const formulario = 'formulario-da-ficha';
  return (
    <>
      <div className="adm-topo">
        <div className="flex flex-col gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="t-titulo-2" tabIndex={-1}>{ficha.nome}</h1>
            <Selo tom={situacao.tom} icone={situacao.icone}>{situacao.rotulo}</Selo>
          </div>
          <p className="t-corpo-g text-texto-secundario">
            {`${ficha.email ? `${ficha.email}. ` : ''}Entrou por ${p.origem}${acesso.cadastradoEm ? ` em ${acesso.cadastradoEm}` : ''}.`}
          </p>
        </div>
        {leitura ? null : (
          <Botao tipo="primario" type="submit" form={formulario} icone="check" carregando={salvando}>Salvar alterações</Botao>
        )}
      </div>
      {p.reconfirmado ? <Faixa tom="sucesso">Código confirmado. Refaça a alteração.</Faixa> : null}
      <MensagemDaAcao mensagem={mensagem} volta={p.volta} />
      <FormularioDaFicha
        key={geracao} id={formulario} ficha={ficha} leitura={leitura} departamentos={p.departamentos} localizacoes={p.localizacoes}
        fusoPadrao={p.fusoPadrao} fusos={p.fusos} volta={p.volta} aoSujar={setSujo} aoOcupar={setSalvando} aoTerminar={setMensagem}
        aoSalvar={() => router.refresh()}
      />
      <CartaoDeGrupos ficha={ficha} grupos={p.grupos} leitura={leitura} aoTerminar={setMensagem} aoMudar={() => router.refresh()} />
      <CartaoDeAcesso ficha={ficha} acesso={acesso} origem={p.origem} propria={p.propria} pendente={acao.pendente} aoPedir={pedir} />
      <DialogoDaAcao
        pedido={pedido} nome={ficha.nome} sessoes={acesso.sessoes} sujo={sujo}
        aoFechar={() => setPedido(null)} aoConfirmar={rodar}
      />
    </>
  );
}

const OCULTOS = new Set(['usuarioId', 'atualizadoEm', 'papeisCarregados', 'emailCarregado', 'confirmacao']);

/**
 * O formulário em texto, para saber se está sujo. Os papéis vão no fim, em
 * ordem; com `gravado`, o e-mail e os papéis saem do que o servidor tem, não
 * dos campos: depois de uma resposta parcial (R020B-06), a base é o que já
 * foi gravado, e o que faltou gravar continua sujo.
 */
function serializar(f: HTMLFormElement, gravado?: { papeis: readonly string[]; email: string }): string {
  const pares: [string, string][] = [];
  const papeis: string[] = [];
  for (const [k, v] of new FormData(f).entries()) {
    if (OCULTOS.has(k) || typeof v !== 'string') continue;
    if (k === 'papel') papeis.push(v);
    else pares.push([k, k === 'email' && gravado ? gravado.email : v]);
  }
  for (const p of [...(gravado ? gravado.papeis : papeis)].sort()) pares.push(['papel', p]);
  return JSON.stringify(pares);
}

function FormularioDaFicha({ id, ficha, leitura, departamentos, localizacoes, fusoPadrao, fusos, volta, aoSujar, aoOcupar, aoTerminar, aoSalvar }: {
  id: string; ficha: FichaDaPessoa; leitura: boolean; departamentos: Opcao[]; localizacoes: Opcao[]; fusoPadrao: string; fusos: string[];
  volta: string; aoSujar: (sujo: boolean) => void; aoOcupar: (ocupado: boolean) => void; aoTerminar: (m: Mensagem | null) => void;
  aoSalvar: () => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const base = useRef<string | null>(null);
  const confirmado = useRef(false);
  // O aviso da resposta parcial ("Os dados foram salvos. Os papéis não..."), para a desistência (R020B-06).
  const parcial = useRef<string | null>(null);
  const [atualizadoEm, setAtualizadoEm] = useState(ficha.atualizado_em);
  const [papeisCarregados, setPapeisCarregados] = useState<string[]>(ficha.papeis);
  const [emailCarregado, setEmailCarregado] = useState(ficha.email ?? '');
  const [marcados, setMarcados] = useState<string[]>(ficha.papeis);
  const [campos, setCampos] = useState<Partial<Record<string, string>>>({});
  const [confirmar, setConfirmar] = useState<ConfirmacaoDoPapel | null>(null);

  useEffect(() => { if (form.current) base.current = serializar(form.current); }, []);
  const conferir = () => { if (form.current && base.current !== null) aoSujar(serializar(form.current) !== base.current); };

  const acao = useAcaoReautenticada(salvarFichaDoUsuario, (e) => {
    // A confirmação do papel, já dada, vai junto no reenvio da resposta parcial (RF-D22).
    if (!(e.ok && e.valor.recusa?.reautenticacao === 'codigo')) confirmado.current = false;
    if (!e.ok) {
      setCampos(e.campos ?? {});
      aoTerminar(mensagemDaRecusa(e));
      return;
    }
    const v: FichaSalva = e.valor;
    setCampos({});
    setAtualizadoEm(v.atualizadoEm);
    setPapeisCarregados(v.papeisCarregados);
    setEmailCarregado(v.emailCarregado);
    if (v.recusa?.reautenticacao === 'codigo') {
      // Só o diálogo do código aparece; o aviso fica guardado para o caso de a pessoa desistir.
      parcial.current = v.aviso;
      aoTerminar(null);
    } else {
      parcial.current = null;
      aoTerminar(v.recusa ? mensagemDaRecusa({ mensagem: v.aviso, reautenticacao: v.recusa.reautenticacao }) : { tom: 'sucesso', texto: v.aviso });
    }
    if (!v.recusa) {
      if (form.current) base.current = serializar(form.current);
      aoSujar(false);
    } else if (form.current && (v.gravadas.dados || v.gravadas.papeis || v.gravadas.email)) {
      base.current = serializar(form.current, { papeis: v.papeisCarregados, email: v.emailCarregado });
      conferir();
    }
    if (v.gravadas.dados || v.gravadas.papeis || v.gravadas.email) aoSalvar();
  }, volta, (v: FichaSalva) => v.recusa?.reautenticacao === 'codigo', () => {
    // "Voltar" no diálogo do código desfaz a confirmação do papel: o próximo salvar pergunta de novo.
    confirmado.current = false;
    // Se uma parte já foi gravada, a tela diz o quê (R020B-06), também depois do erro final do reenvio.
    if (parcial.current) aoTerminar({ tom: 'alerta', texto: parcial.current });
    parcial.current = null;
  });

  useEffect(() => { aoOcupar(acao.pendente); }, [acao.pendente, aoOcupar]);

  function enviar() {
    aoTerminar(null);
    parcial.current = null;
    acao.executar(() => {
      const f = new FormData(form.current!);
      f.set('papeis', f.getAll('papel').map(String).join(','));
      f.delete('papel');
      f.set('confirmacao', confirmado.current ? 'true' : 'false');
      return f;
    });
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (acao.pendente || leitura) return;
    // Gestor digitado e não escolhido: erro no campo, nada sai (R020B-05).
    if (exigirEscolha(form.current)) return;
    const c = confirmacaoDoPapel(ficha.nome, papeisCarregados, marcados);
    if (c && !confirmado.current) { setConfirmar(c); return; }
    enviar();
  }

  function marcar(papel: string, ligado: boolean) {
    setMarcados((m) => (ligado ? [...m, papel] : m.filter((x) => x !== papel)));
  }

  const erro = (nome: string) => campos[nome] ?? null;
  const fusoAtual = ficha.fuso;
  const listaDeFusos = fusos.length > 0 ? fusos : [];
  // O diálogo da confirmação do papel fica FORA do <form> (o do código fica na moldura, R020B-02):
  // formulário aninhado é HTML inválido (o navegador o descarta e a hidratação falha).
  return (
    <>
    <form ref={form} id={id} className="flex flex-col gap-6" noValidate onSubmit={aoEnviar} onChange={conferir} onInput={conferir} aria-label="Cadastro da pessoa">
      <input type="hidden" name="usuarioId" value={ficha.id} />
      <input type="hidden" name="atualizadoEm" value={atualizadoEm} />
      <input type="hidden" name="papeisCarregados" value={papeisCarregados.join(',')} />
      <input type="hidden" name="emailCarregado" value={emailCarregado} />
      <fieldset disabled={leitura} className="flex flex-col gap-6 min-w-0">
        <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="cartao-dados">
          <h2 id="cartao-dados" className="t-titulo-4">Dados</h2>
          <div className="grade-campos">
            <Campo id="ficha-nome" nome="nome" rotulo="Nome" inicial={ficha.nome} erro={erro('nome')} />
            <Campo id="ficha-email" nome="email" rotulo="E-mail" tipo="email" inicial={ficha.email ?? ''} erro={erro('email')} ajuda="Trocar o e-mail pede confirmação no novo endereço." />
            <Campo id="ficha-telefone" nome="telefone" rotulo="Telefone (opcional)" inicial={ficha.telefone ?? ''} erro={erro('telefone')} />
            <Campo id="ficha-cargo" nome="cargo" rotulo="Cargo" inicial={ficha.cargo ?? ''} erro={erro('cargo')} />
            <Selecao id="ficha-departamento" nome="departamentoId" rotulo="Departamento" inicial={ficha.departamento_id} opcoes={departamentos} erro={erro('departamentoId')} />
            <Selecao id="ficha-localizacao" nome="localizacaoId" rotulo="Localização" inicial={ficha.localizacao_id} opcoes={localizacoes} erro={erro('localizacaoId')} />
            <ComboboxDePessoa
              rotulo="Gestor" nome="gestorId" excluir={ficha.id} erroExterno={erro('gestorId')} aoMudar={conferir}
              inicial={ficha.gestor ? { id: String(ficha.gestor.id), nome: ficha.gestor.nome } : null}
            />
            <div className="campo">
              <label className="campo-rotulo" htmlFor="ficha-fuso">Fuso horário</label>
              <div className="controle-com-icone">
                <select id="ficha-fuso" name="fuso" className="controle" defaultValue={fusoAtual ?? ''}
                  aria-invalid={erro('fuso') ? true : undefined} aria-describedby={erro('fuso') ? 'erro-ficha-fuso' : undefined}>
                  <option value="">{`Padrão da instalação (${fusoPadrao})`}</option>
                  {fusoAtual && !listaDeFusos.includes(fusoAtual) ? <option value={fusoAtual}>{fusoAtual}</option> : null}
                  {listaDeFusos.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
                <Icone nome="chevron-down" tamanho={16} />
              </div>
              {erro('fuso') ? <p className="erro-campo" id="erro-ficha-fuso"><Icone nome="circle-alert" tamanho={16} />{erro('fuso')}</p> : null}
            </div>
          </div>
          <div className="flex flex-col">
            <label className="opcao"><input type="checkbox" name="vip" value="true" defaultChecked={ficha.vip} aria-describedby="ficha-vip-descricao" />VIP</label>
            <p id="ficha-vip-descricao" className="ajuda">Destaca a pessoa como solicitante na fila do atendimento.</p>
          </div>
        </section>
        <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="cartao-papeis">
          <h2 id="cartao-papeis" className="t-titulo-4">Papéis</h2>
          <p className="t-corpo-m text-texto-secundario">Uma pessoa pode ter vários papéis. Todo usuário é solicitante.</p>
          <fieldset className="flex flex-col gap-2">
            <legend className="visualmente-oculto">Papéis</legend>
            <label className="opcao"><input type="checkbox" checked disabled readOnly />Solicitante</label>
            {PAPEIS_DA_FICHA.map((papel) => (
              <div key={papel} className="flex flex-col">
                <label className="opcao">
                  <input
                    type="checkbox" name="papel" value={papel} checked={marcados.includes(papel)}
                    disabled={papelIncompativel(papel, marcados)} aria-describedby={`ficha-papel-${papel}`}
                    onChange={(e) => marcar(papel, e.currentTarget.checked)}
                  />
                  {ROTULO_DO_PAPEL[papel]}
                </label>
                <p id={`ficha-papel-${papel}`} className="ajuda">{DESCRICAO_DO_PAPEL[papel]}</p>
              </div>
            ))}
            {erro('papeis') ? <p className="erro-campo"><Icone nome="circle-alert" tamanho={16} />{erro('papeis')}</p> : null}
          </fieldset>
        </section>
      </fieldset>
    </form>
      <Dialogo aberto={confirmar !== null} titulo={confirmar?.titulo ?? ''} aoFechar={() => setConfirmar(null)}>
        {confirmar?.textos.map((t) => <p key={t} className="t-corpo-m">{t}</p>)}
        <div className="botoes">
          <Botao onClick={() => setConfirmar(null)}>Voltar</Botao>
          <Botao tipo="primario" onClick={() => { confirmado.current = true; setConfirmar(null); enviar(); }}>{confirmar?.botao ?? 'Dar o papel'}</Botao>
        </div>
      </Dialogo>
    </>
  );
}

function Campo({ id, nome, rotulo, inicial, erro, ajuda, tipo = 'text' }: {
  id: string; nome: string; rotulo: string; inicial: string; erro: string | null; ajuda?: string; tipo?: 'text' | 'email';
}) {
  const descrito = [ajuda ? `${id}-ajuda` : null, erro ? `erro-${id}` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <input id={id} name={nome} type={tipo} className="controle" defaultValue={inicial} autoComplete="off"
        aria-invalid={erro ? true : undefined} aria-describedby={descrito} />
      {ajuda ? <p id={`${id}-ajuda`} className="ajuda">{ajuda}</p> : null}
      {erro ? <p className="erro-campo" id={`erro-${id}`}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </div>
  );
}

function Selecao({ id, nome, rotulo, inicial, opcoes, erro }: {
  id: string; nome: string; rotulo: string; inicial: number | null; opcoes: Opcao[]; erro: string | null;
}) {
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={id}>{rotulo}</label>
      <div className="controle-com-icone">
        <select id={id} name={nome} className="controle" defaultValue={inicial === null ? '' : String(inicial)}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `erro-${id}` : undefined}>
          <option value="">Nenhum</option>
          {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
        </select>
        <Icone nome="chevron-down" tamanho={16} />
      </div>
      {erro ? <p className="erro-campo" id={`erro-${id}`}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </div>
  );
}

function CartaoDeGrupos({ ficha, grupos, leitura, aoTerminar, aoMudar }: {
  ficha: FichaDaPessoa; grupos: Opcao[] | null; leitura: boolean; aoTerminar: (m: Mensagem | null) => void; aoMudar: () => void;
}) {
  const titulo = useRef<HTMLHeadingElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [erroDoDialogo, setErroDoDialogo] = useState<string | null>(null);
  // Sem a lista dos grupos (a leitura falhou), "Adicionar" não aparece e a faixa diz por quê (R020B-08).
  const livres = (grupos ?? []).filter((g) => !ficha.grupos.some((m) => m.id === g.id));

  async function remover(grupo: { id: number; nome: string }) {
    if (ocupado) return;
    setOcupado(true);
    aoTerminar(null);
    const f = new FormData();
    f.set('grupoId', String(grupo.id));
    f.set('usuarioId', ficha.id);
    const r = await retirarMembroGrupo(null, f);
    setOcupado(false);
    aoTerminar(r.ok ? { tom: 'sucesso', texto: `A pessoa saiu do grupo ${grupo.nome}.` } : mensagemDaRecusa(r));
    titulo.current?.focus();
    if (r.ok) aoMudar();
  }

  async function adicionar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const f = new FormData(e.currentTarget);
    f.set('usuarioId', ficha.id);
    f.set('coordenador', f.get('coordenador') ? 'true' : 'false');
    const nome = livres.find((g) => String(g.id) === f.get('grupoId'))?.nome ?? '';
    setOcupado(true);
    const r = await incluirMembroGrupo(null, f);
    setOcupado(false);
    if (!r.ok) { setErroDoDialogo(r.campos?.grupoId ?? r.mensagem); return; }
    setAberto(false);
    setErroDoDialogo(null);
    aoTerminar({ tom: 'sucesso', texto: `A pessoa entrou no grupo ${nome}.` });
    titulo.current?.focus();
    aoMudar();
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="cartao-grupos">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="cartao-grupos" ref={titulo} tabIndex={-1} className="t-titulo-4">Grupos</h2>
        {leitura || livres.length === 0 ? null : (
          <Botao onClick={() => { setErroDoDialogo(null); setAberto(true); }}>Adicionar a um grupo</Botao>
        )}
      </div>
      <p className="t-corpo-m text-texto-secundario">Os grupos definem o que a pessoa vê e atende.</p>
      {grupos === null && !leitura ? (
        <Faixa tom="critico">Não foi possível carregar os grupos para adicionar. Atualize a página para tentar de novo.</Faixa>
      ) : null}
      {ficha.grupos.length === 0 ? (
        <p className="t-corpo-m">Nenhum grupo. A pessoa só pede itens e abre incidentes pelo portal.</p>
      ) : (
        <table className="tabela-adm">
          <thead><tr><th scope="col">Grupo</th><th scope="col">Função no grupo</th><th scope="col"><span className="visualmente-oculto">Ações</span></th></tr></thead>
          <tbody>
            {ficha.grupos.map((g) => (
              <tr key={g.id}>
                <td><span className="rotulo-celula">Grupo:</span>{g.nome}</td>
                <td>
                  <span className="rotulo-celula">Função no grupo:</span>
                  {g.coordenador ? <Selo tom="informacao" icone="user-check">Coordenação</Selo> : <Selo tom="neutro" icone="users">Membro</Selo>}
                </td>
                <td>
                  {leitura ? null : (
                    <Botao tipo="terciario" carregando={ocupado} onClick={() => void remover(g)} aria-describedby={`grupo-${g.id}`}>Remover</Botao>
                  )}
                  <span id={`grupo-${g.id}`} className="visualmente-oculto">{`do grupo ${g.nome}`}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Dialogo aberto={aberto} titulo={`Adicionar ${ficha.nome} a um grupo`} aoFechar={() => setAberto(false)}>
        <form className="flex flex-col gap-4" noValidate onSubmit={(e) => void adicionar(e)}>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="dialogo-grupo">Grupo</label>
            <div className="controle-com-icone">
              <select id="dialogo-grupo" name="grupoId" className="controle" defaultValue={livres[0]?.id ?? ''}
                aria-invalid={erroDoDialogo ? true : undefined} aria-describedby={erroDoDialogo ? 'erro-dialogo-grupo' : undefined}>
                {livres.map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}
              </select>
              <Icone nome="chevron-down" tamanho={16} />
            </div>
            {erroDoDialogo ? <p className="erro-campo" id="erro-dialogo-grupo"><Icone nome="circle-alert" tamanho={16} />{erroDoDialogo}</p> : null}
          </div>
          <label className="opcao"><input type="checkbox" name="coordenador" value="true" />Coordena este grupo</label>
          <div className="botoes">
            <Botao onClick={() => setAberto(false)}>Voltar</Botao>
            <Botao tipo="primario" type="submit" carregando={ocupado}>Adicionar</Botao>
          </div>
        </form>
      </Dialogo>
    </section>
  );
}

function CartaoDeAcesso({ ficha, acesso, origem, propria, pendente, aoPedir }: {
  ficha: FichaDaPessoa; acesso: Acesso; origem: string; propria: boolean; pendente: boolean; aoPedir: (a: AcaoDoCartao) => void;
}) {
  const acoes = acoesDaFicha({
    estado: ficha.estado, propria, temFator: acesso.fatorDesde !== null, bloqueado: acesso.bloqueado, temConvite: ficha.convite !== null,
  });
  const desbloquear = acoes.tipo === 'acoes' && acoes.desbloquear;
  return (
    <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="cartao-acesso">
      <h2 id="cartao-acesso" className="t-titulo-4">Acesso e sessões</h2>
      <dl className="definicoes">
        <div><dt>Último acesso</dt><dd>{acesso.ultimoAcesso}</dd></div>
        <div><dt>Sessões abertas</dt><dd>{sessoesAbertasEmTexto(acesso.sessoes)}</dd></div>
        <div>
          <dt>Segundo fator</dt>
          <dd>
            {segundoFatorEmTexto(acesso.fatorDesde)}
            {desbloquear ? <Selo tom="alerta" icone="lock">Bloqueado por tentativas</Selo> : null}
          </dd>
        </div>
        <div><dt>Origem do cadastro</dt><dd>{origem.charAt(0).toUpperCase() + origem.slice(1)}</dd></div>
      </dl>
      {desbloquear ? (
        <div className="flex flex-col gap-3">
          <Faixa tom="alerta">
            A verificação em duas etapas desta pessoa está bloqueada por muitas tentativas de código nas últimas 24 horas.
          </Faixa>
          <div className="flex pilha-estreita">
            <Botao icone="lock-open" carregando={pendente} onClick={() => aoPedir('desbloquear')}>Desbloquear segundo fator</Botao>
          </div>
        </div>
      ) : null}
      {acoes.tipo === 'propria' ? (
        <p className="t-corpo-m text-texto-secundario">Para encerrar as suas sessões ou trocar o seu segundo fator, use a sua conta.</p>
      ) : acoes.acoes.length > 0 ? (
        <div className="flex flex-wrap gap-3 pilha-estreita">
          {acoes.acoes.map((a) => (
            <Botao key={a} tipo={a === 'desativar' || a === 'cancelar_convite' ? 'critico' : 'secundario'} carregando={pendente} onClick={() => aoPedir(a)}>
              {ROTULO_DA_ACAO[a]}
            </Botao>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function DialogoDaAcao({ pedido, nome, sessoes, sujo, aoFechar, aoConfirmar }: {
  pedido: AcaoDoCartao | null; nome: string; sessoes: number; sujo: boolean; aoFechar: () => void; aoConfirmar: (a: AcaoDoCartao) => void;
}) {
  let titulo = '';
  let textos: string[] = [];
  let botao = '';
  let critico = false;
  if (pedido === 'desbloquear') {
    titulo = `Desbloquear o segundo fator de ${nome}?`;
    botao = 'Descartar e desbloquear';
  } else if (pedido) {
    ({ titulo, textos, botao, critico } = dialogoDaAcao(pedido, nome, sessoes));
  }
  const corpo: ReactNode = (
    <>
      {sujo ? <p className="t-corpo-m">{ALTERACOES_NAO_SALVAS}</p> : null}
      {textos.map((t) => <p key={t} className="t-corpo-m">{t}</p>)}
    </>
  );
  return (
    <Dialogo aberto={pedido !== null} titulo={titulo} aoFechar={aoFechar}>
      {corpo}
      <div className="botoes">
        <Botao onClick={aoFechar}>Voltar</Botao>
        <Botao tipo={critico ? 'critico' : 'primario'} onClick={() => pedido && aoConfirmar(pedido)}>{botao}</Botao>
      </div>
    </Dialogo>
  );
}
