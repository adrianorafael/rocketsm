'use client';
/**
 * TELA-019 Relatar um problema (spec 0025, RF-O07 a RF-O11; quadros 44:5514,
 * 44:5769 e a confirmação). O formulário fica sem controle do React: o envio
 * usa `onSubmit` com `preventDefault` e `startTransition` (com `<form action>`
 * o React 19 limparia o que a pessoa digitou quando o servidor recusa).
 *
 * Sugestões (RF-O08): depois de 400 ms sem digitar e com 3 caracteres no
 * título, a tela chama `sugerirArtigos`. A região é viva e nunca recebe o
 * foco; falha ou limite da sugestão só esvazia a lista. O rascunho fica no
 * `sessionStorage` sob `feedsm-relato:<id da pessoa>`, e as chaves de outras
 * pessoas são apagadas ao carregar (G0025-12).
 */
import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { sugerirArtigos } from '@/app/_acoes/conhecimento';
import { relatarProblema } from '@/app/_acoes/portal';
import type { Sugestao } from '@/lib/dados/conhecimento';
import {
  contadorDeCaracteres, dataEHoraNoFuso, textoDeSugestoes, URGENCIAS_DO_RELATO,
} from '@/lib/dominio/portal/apresentacao';
import {
  CAMPOS_DO_RELATO, LIMITES_DO_RELATO as L, MENSAGENS_DO_RELATO as M, PREFIXO_DO_RASCUNHO, SUGESTAO,
} from '@/lib/dominio/portal/relato';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Selecao } from '@/components/ui/selecao';

type Rascunho = { de: string | null; titulo: string; descricao: string; servicoId: string; urgencia: string };

type Props = {
  slug: string;
  portalId: number;
  usuarioId: string;
  servicos: { id: number; nome: string }[];
  deNovo: { numero: string; titulo: string } | null;
  /** `perfis.fuso` da pessoa; nulo usa o fuso que o banco devolve no relato (RF-O22). */
  fuso: string | null;
};

function lerRascunho(chave: string): Rascunho | null {
  try {
    const bruto = window.sessionStorage.getItem(chave);
    if (bruto === null) return null;
    const r = JSON.parse(bruto) as Partial<Rascunho>;
    const texto = (x: unknown) => (typeof x === 'string' ? x : '');
    return { de: typeof r.de === 'string' ? r.de : null, titulo: texto(r.titulo), descricao: texto(r.descricao), servicoId: texto(r.servicoId), urgencia: texto(r.urgencia) };
  } catch {
    return null;
  }
}

/** Apaga o rascunho da própria pessoa: depois do envio aceito e no "Cancelar" (seção 9 da spec 0025). */
function apagarRascunho(chave: string): void {
  try {
    window.sessionStorage.removeItem(chave);
  } catch {
    // sessionStorage indisponível: não há rascunho.
  }
}

/** Apaga o rascunho de qualquer outra pessoa que usou este navegador (G0025-12). */
function descartarRascunhosDeOutros(chave: string): void {
  try {
    const s = window.sessionStorage;
    const outras: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k !== null && k.startsWith(PREFIXO_DO_RASCUNHO) && k !== chave) outras.push(k);
    }
    for (const k of outras) s.removeItem(k);
  } catch {
    // sessionStorage indisponível (modo privado restrito): sem rascunho.
  }
}

function ErroDoCampo({ id, texto }: { id: string; texto: string }) {
  return <p className="erro-campo" id={id}><Icone nome="circle-alert" tamanho={16} />{texto}</p>;
}

function Confirmacao({ numero, previsao, slug }: { numero: string; previsao: string | null; slug: string }) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  return (
    <div className="flex flex-col gap-6 w-full max-w-(--layout-coluna-media) mx-auto">
      <div className="flex items-center gap-3">
        <Icone nome="circle-check" tamanho={24} className="text-estado-sucesso-texto" />
        <h1 ref={titulo} tabIndex={-1} className="t-titulo-1">{M.enviado}</h1>
      </div>
      <div className="cartao flex flex-col gap-2 p-4" role="status">
        <p className="t-corpo-g">Número do registro: <span className="t-mono-m">{numero}</span></p>
        {previsao ? <p className="t-corpo-m text-texto-secundario">{`Primeira resposta prevista para ${previsao}.`}</p> : null}
        <p className="t-corpo-m text-texto-secundario">Você acompanha o andamento em Minhas solicitações.</p>
      </div>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <BotaoLink tipo="primario" href={rota('portal.solicitacao', { portal: slug, numero })}>Acompanhar</BotaoLink>
        <BotaoLink tipo="secundario" href={rota('portal', { portal: slug })}>Voltar ao início</BotaoLink>
      </div>
    </div>
  );
}

export function RelatarProblema({ slug, portalId, usuarioId, servicos, deNovo, fuso }: Props) {
  const chave = `${PREFIXO_DO_RASCUNHO}${usuarioId}`;
  const formRef = useRef<HTMLFormElement>(null);
  const faixaRef = useRef<HTMLDivElement>(null);
  const [estado, despachar, pendente] = useActionState(relatarProblema, null);
  const [usados, setUsados] = useState(0);
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([]);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pedido = useRef(0);

  // Ao carregar: descarta o rascunho dos outros e devolve o da pessoa, se for do mesmo "Relatar de novo".
  useEffect(() => {
    descartarRascunhosDeOutros(chave);
    const r = lerRascunho(chave);
    const form = formRef.current;
    if (!r || !form || r.de !== (deNovo?.numero ?? null)) return;
    const campo = (nome: string) => form.elements.namedItem(nome);
    const titulo = campo('titulo');
    const descricao = campo('descricao');
    const servico = campo('servicoId');
    if (titulo instanceof HTMLInputElement) titulo.value = r.titulo;
    if (descricao instanceof HTMLTextAreaElement) { descricao.value = r.descricao; setUsados([...r.descricao].length); }
    if (servico instanceof HTMLSelectElement && [...servico.options].some((o) => o.value === r.servicoId)) servico.value = r.servicoId;
    for (const u of form.querySelectorAll<HTMLInputElement>('input[name="urgencia"]')) u.checked = u.value === r.urgencia;
  }, [chave, deNovo]);

  useEffect(() => () => { if (espera.current) clearTimeout(espera.current); }, []);

  useEffect(() => {
    if (!estado) return;
    if (estado.ok) {
      apagarRascunho(chave);
      return;
    }
    faixaRef.current?.focus();
  }, [estado, chave]);

  if (estado?.ok) {
    return <Confirmacao numero={estado.valor.numero} previsao={dataEHoraNoFuso(estado.valor.primeiraRespostaEm, fuso ?? estado.valor.fuso)} slug={slug} />;
  }

  function guardar(form: HTMLFormElement) {
    const fd = new FormData(form);
    const valor = (n: string) => { const v = fd.get(n); return typeof v === 'string' ? v : ''; };
    const r: Rascunho = { de: deNovo?.numero ?? null, titulo: valor('titulo'), descricao: valor('descricao'), servicoId: valor('servicoId'), urgencia: valor('urgencia') };
    try { window.sessionStorage.setItem(chave, JSON.stringify(r)); } catch { /* sem rascunho */ }
  }

  function pedirSugestoes(form: HTMLFormElement) {
    if (espera.current) clearTimeout(espera.current);
    const fd = new FormData(form);
    const titulo = String(fd.get('titulo') ?? '').trim();
    const servicoId = String(fd.get('servicoId') ?? '');
    if ([...titulo].length < SUGESTAO.minimo) {
      pedido.current += 1;
      setSugestoes([]);
      return;
    }
    espera.current = setTimeout(() => {
      const meu = ++pedido.current;
      const envio = new FormData();
      envio.set('portalId', String(portalId));
      if (servicoId) envio.set('servicoId', servicoId);
      envio.set('termo', titulo);
      sugerirArtigos(null, envio).then((r) => {
        if (meu !== pedido.current) return;
        setSugestoes(r.ok ? r.valor.slice(0, SUGESTAO.maximo) : []);
      }, () => {
        if (meu === pedido.current) setSugestoes([]);
      });
    }, SUGESTAO.esperaMs);
  }

  function aoMudar(e: FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    guardar(form);
    const alvo = e.target as HTMLElement & { name?: string };
    if (alvo.name === 'titulo' || alvo.name === 'servicoId') pedirSugestoes(form);
  }

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    fd.set('portal', slug);
    if (deNovo) fd.set('relacionado', deNovo.numero);
    startTransition(() => despachar(fd));
  }

  const campos = estado && !estado.ok ? (estado.campos ?? {}) : {};
  const comErro = CAMPOS_DO_RELATO.filter((c) => campos[c.campo]);
  const tom = estado && !estado.ok && estado.codigo === 'limite_de_taxa' ? 'alerta' : 'critico';
  const erroDe = (campo: string) => campos[campo];

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="t-titulo-1">Relatar um problema</h1>
        <p className="t-corpo-g text-texto-secundario">Conte o que está acontecendo. A equipe de atendimento recebe o seu relato e responde por aqui.</p>
      </div>
      {estado && !estado.ok ? (
        <div ref={faixaRef} tabIndex={-1}>
          <Faixa tom={tom}>
            {comErro.length > 0 ? (
              <span className="flex flex-col gap-1">
                <span>{M.resumoDoErro}</span>
                <ul className="list-disc pl-5">
                  {comErro.map((c) => <li key={c.campo}><a className="link-texto" href={`#relato-${c.campo}`}>{c.rotulo}</a></li>)}
                </ul>
              </span>
            ) : estado.mensagem}
          </Faixa>
        </div>
      ) : null}
      <div className="flex flex-col lg:flex-row items-start gap-8">
        <section
          className="w-full lg:w-(--layout-coluna-lateral) flex-none lg:order-2"
          aria-labelledby={sugestoes.length > 0 ? 'sugestoes-titulo' : undefined}
          aria-label={sugestoes.length > 0 ? undefined : 'Artigos sugeridos'}
        >
          <div aria-live="polite" className="flex flex-col gap-3">
            {sugestoes.length > 0 ? (
              <div className="cartao flex flex-col gap-3 p-4">
                <h2 id="sugestoes-titulo" className="t-titulo-4">{textoDeSugestoes(sugestoes.length)}</h2>
                <ul className="flex flex-col gap-3">
                  {sugestoes.map((s) => (
                    <li key={s.id} className="flex flex-col gap-1">
                      <Link className="link-texto" href={rota('portal.artigo', { portal: slug, artigo: s.slug })}>{s.titulo}</Link>
                      {s.resumo ? <span className="t-legenda text-texto-secundario">{s.resumo}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </section>
        <form
          ref={formRef}
          className="cartao flex flex-col gap-6 p-6 flex-1 min-w-0 w-full"
          aria-label="Relato do problema"
          noValidate
          onSubmit={aoEnviar}
          onChange={aoMudar}
        >
          <div className="campo">
            <label className="campo-rotulo" htmlFor="relato-titulo">O que está acontecendo?</label>
            <input
              id="relato-titulo"
              name="titulo"
              type="text"
              className="controle"
              maxLength={L.tituloMaximo}
              defaultValue={deNovo?.titulo ?? ''}
              autoComplete="off"
              aria-invalid={erroDe('titulo') ? true : undefined}
              aria-describedby={erroDe('titulo') ? 'erro-relato-titulo' : undefined}
            />
            {erroDe('titulo') ? <ErroDoCampo id="erro-relato-titulo" texto={erroDe('titulo') ?? ''} /> : null}
          </div>
          <div className="campo">
            <label className="campo-rotulo" htmlFor="relato-descricao">Descreva o problema</label>
            <textarea
              id="relato-descricao"
              name="descricao"
              className="controle"
              rows={6}
              maxLength={L.descricaoMaxima}
              aria-invalid={erroDe('descricao') ? true : undefined}
              aria-describedby={erroDe('descricao') ? 'erro-relato-descricao' : 'ajuda-relato-descricao'}
              onInput={(e) => setUsados([...e.currentTarget.value].length)}
            />
            {erroDe('descricao')
              ? <ErroDoCampo id="erro-relato-descricao" texto={erroDe('descricao') ?? ''} />
              : <p className="ajuda" id="ajuda-relato-descricao">{contadorDeCaracteres(usados, L.descricaoMaxima)}</p>}
          </div>
          <div id="relato-servicoId" className="flex flex-col gap-1">
            <Selecao
              id="relato-servico"
              rotulo="Serviço afetado (opcional)"
              nome="servicoId"
              valor=""
              opcoes={[['', 'Não sei ou não está na lista'], ...servicos.map((s): [string, string] => [String(s.id), s.nome])]}
            />
            {erroDe('servicoId') ? <ErroDoCampo id="erro-relato-servico" texto={erroDe('servicoId') ?? ''} /> : null}
          </div>
          <fieldset id="relato-urgencia" className="flex flex-col gap-1" aria-describedby={erroDe('urgencia') ? 'erro-relato-urgencia' : undefined}>
            <legend className="campo-rotulo">Isso impede seu trabalho agora?</legend>
            <div className="flex flex-col gap-1">
              {URGENCIAS_DO_RELATO.map((u) => (
                <label key={u.valor} className="opcao">
                  <input type="radio" name="urgencia" value={u.valor} />
                  {u.rotulo}
                </label>
              ))}
            </div>
            {erroDe('urgencia') ? <ErroDoCampo id="erro-relato-urgencia" texto={erroDe('urgencia') ?? ''} /> : null}
          </fieldset>
          <div className="flex flex-wrap gap-3 pilha-estreita">
            <Botao tipo="primario" type="submit" carregando={pendente}>{pendente ? 'Enviando' : 'Enviar'}</Botao>
            <BotaoLink tipo="secundario" href={rota('portal', { portal: slug })} onClick={() => apagarRascunho(chave)}>Cancelar</BotaoLink>
          </div>
        </form>
      </div>
    </>
  );
}
