'use client';
/**
 * TELA-113, o painel (spec 0029, RF-CO15 a RF-CO23): combobox com lista. O
 * foco fica no campo, as setas mudam o item ativo (`aria-activedescendant`),
 * Enter abre, Esc fecha e devolve o foco; Tab segue a ordem normal e chega às
 * abas, trocadas pelas setas. A digitação espera 300 ms, e a resposta de um
 * termo antigo é descartada. O número digitado vira o item ativo, e Enter
 * abre mesmo antes de a resposta chegar.
 */
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { buscarNoPainelAcao, type RespostaDoPainel } from '@/app/_acoes/busca';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import {
  ESPERA_DA_DIGITACAO_MS, GRUPOS_DA_BUSCA, type GrupoDaBusca, MENSAGENS_DA_BUSCA, queryDaBusca, ROTULOS_DOS_GRUPOS,
  rotaDoItem, TERMO_MAXIMO, termoValido, textoDaContagem, type ResultadoDaBusca,
} from '@/lib/dominio/busca/busca';
import { rota } from '@/lib/rotas';
import { LinhaDeArtigo, LinhaDePessoa, LinhaDeRegistro } from './linha-de-resultado';

type Aba = 'tudo' | GrupoDaBusca;
const ABAS: readonly Aba[] = ['tudo', ...GRUPOS_DA_BUSCA];

type Opcao = {
  chave: string; grupo: GrupoDaBusca; exato: boolean; conteudo: ReactNode; abrir: () => void;
};

type Achado = { termo: string; resposta: RespostaDoPainel };

export function PainelDeBusca({ aberto, aoFechar, atendimento, administrador }: {
  aberto: boolean; aoFechar: () => void; atendimento: boolean; administrador: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const sequencia = useRef(0);
  const enterPendente = useRef<string | null>(null);
  const [termo, setTermo] = useState('');
  const [achado, setAchado] = useState<Achado | null>(null);
  const [aba, setAba] = useState<Aba>('tudo');
  const [ativo, setAtivo] = useState(0);
  const [aviso, setAviso] = useState('');

  const limpo = termo.trim();
  const valido = termoValido(limpo);
  const atual = achado && achado.termo === limpo ? achado.resposta : null;

  const buscar = useCallback(async (t: string) => {
    const n = ++sequencia.current;
    let resposta: RespostaDoPainel;
    try {
      resposta = await buscarNoPainelAcao(t);
    } catch {
      resposta = { tipo: 'aviso', mensagem: MENSAGENS_DA_BUSCA.falha };
    }
    if (n !== sequencia.current) return;
    setAchado({ termo: t, resposta });
    setAtivo(-1);
    setAviso('');
  }, []);

  useEffect(() => {
    if (!aberto || !valido || achado?.termo === limpo) return;
    const t = setTimeout(() => void buscar(limpo), ESPERA_DA_DIGITACAO_MS);
    return () => clearTimeout(t);
  }, [aberto, valido, limpo, achado?.termo, buscar]);

  useEffect(() => {
    if (!aberto) return;
    // Depois do showModal() do Dialogo (o efeito do filho roda antes).
    const t = setTimeout(() => campo.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [aberto]);

  const ir = useCallback((destino: string) => {
    aoFechar();
    router.push(destino);
  }, [aoFechar, router]);

  const anunciar = useCallback((texto: string) => {
    setAviso('');
    setTimeout(() => setAviso(texto), 50);
  }, []);

  const resultado: ResultadoDaBusca | null = atual?.tipo === 'resultado' ? atual.resultado : null;
  const opcoes: Opcao[] = [];
  if (resultado) {
    const mostra = (g: GrupoDaBusca) => aba === 'tudo' || aba === g;
    if (mostra('registros')) {
      for (const item of resultado.registros.itens) {
        const nome = rotaDoItem(item.numero);
        opcoes.push({
          chave: `r-${item.numero}`, grupo: 'registros', exato: item.exato,
          conteudo: <LinhaDeRegistro item={item} semPapel={!atendimento} />,
          abrir: () => (atendimento && nome ? ir(rota(nome, { numero: item.numero })) : anunciar(MENSAGENS_DA_BUSCA.semPapel)),
        });
      }
    }
    if (mostra('artigos')) {
      for (const item of resultado.artigos.itens) {
        opcoes.push({
          chave: `a-${item.numero}`, grupo: 'artigos', exato: item.exato, conteudo: <LinhaDeArtigo item={item} />,
          abrir: () => ir(rota('conhecimento.artigo', { numero: item.numero })),
        });
      }
    }
    if (mostra('pessoas')) {
      for (const item of resultado.pessoas.itens) {
        opcoes.push({
          chave: `p-${item.email}`, grupo: 'pessoas', exato: false,
          conteudo: (
            <>
              <LinhaDePessoa item={item} />
              {administrador && item.id ? null : <span className="t-legenda text-texto-link">Copiar e-mail</span>}
            </>
          ),
          abrir: () => {
            if (administrador && item.id) return ir(rota('administracao.usuario', { usuario: item.id }));
            navigator.clipboard.writeText(item.email)
              .then(() => anunciar(MENSAGENS_DA_BUSCA.copiado), () => anunciar(MENSAGENS_DA_BUSCA.naoCopiado));
          },
        });
      }
    }
  }
  const exato = opcoes.findIndex((o) => o.exato);
  const indice = opcoes.length === 0 ? -1 : ativo >= 0 && ativo < opcoes.length ? ativo : Math.max(exato, 0);
  const idDaOpcao = (i: number) => `${id}-opcao-${i}`;

  // Enter apertado antes da resposta: abre o número exato quando ela chegar.
  useEffect(() => {
    if (!atual || enterPendente.current !== limpo) return;
    enterPendente.current = null;
    if (exato >= 0) opcoes[exato]?.abrir();
  });

  useEffect(() => {
    if (indice >= 0) document.getElementById(`${id}-opcao-${indice}`)?.scrollIntoView({ block: 'nearest' });
  }, [indice, id]);

  function aoTeclarNoCampo(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (opcoes.length === 0) return;
      setAtivo((indice + (e.key === 'ArrowDown' ? 1 : -1) + opcoes.length) % opcoes.length);
      return;
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (atual) {
      opcoes[indice]?.abrir();
    } else if (valido) {
      enterPendente.current = limpo;
      void buscar(limpo);
    }
  }

  function aoTeclarNasAbas(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = (ABAS.indexOf(aba) + (e.key === 'ArrowRight' ? 1 : -1) + ABAS.length) % ABAS.length;
    setAba(ABAS[n]!);
    setAtivo(-1);
    (e.currentTarget.children[n] as HTMLElement | undefined)?.focus();
  }

  const contagem = (a: Aba) => {
    if (!resultado) return null;
    const total = a === 'tudo'
      ? resultado.registros.total + resultado.artigos.total + resultado.pessoas.total
      : resultado[a].total;
    return <span className="contador">{textoDaContagem(total)}</span>;
  };
  const grupos = GRUPOS_DA_BUSCA.filter((g) => opcoes.some((o) => o.grupo === g));
  const vazio = resultado !== null && opcoes.length === 0;
  const paraAPagina = `${rota('buscar')}${queryDaBusca({ termo: limpo, grupo: null, tipo: null, estado: null, dias: null, pagina: 1 })}`;

  return (
    <Dialogo aberto={aberto} titulo="Buscar" aoFechar={aoFechar} folha>
      <div className="painel-de-busca">
        <input
          ref={campo} type="text" className="controle" role="combobox" autoComplete="off" spellCheck={false}
          aria-label="Buscar registros, artigos e pessoas" aria-autocomplete="list" aria-controls={`${id}-lista`}
          aria-expanded={opcoes.length > 0} aria-activedescendant={indice >= 0 ? idDaOpcao(indice) : undefined}
          maxLength={TERMO_MAXIMO} placeholder="Número, assunto ou pessoa" value={termo}
          onChange={(e) => { setTermo(e.target.value); enterPendente.current = null; setAviso(''); }}
          onKeyDown={aoTeclarNoCampo}
        />
        <div className="abas" role="tablist" aria-label="Tipo de resultado" onKeyDown={aoTeclarNasAbas}>
          {ABAS.map((a) => (
            <button
              key={a} type="button" role="tab" className="aba" aria-selected={aba === a} tabIndex={aba === a ? 0 : -1}
              aria-controls={`${id}-lista`} onClick={() => { setAba(a); setAtivo(-1); campo.current?.focus(); }}
            >
              {a === 'tudo' ? 'Tudo' : ROTULOS_DOS_GRUPOS[a]}
              {contagem(a)}
            </button>
          ))}
        </div>
        {atual?.tipo === 'aviso' ? <Faixa tom="alerta">{atual.mensagem}</Faixa> : null}
        <p className="t-legenda text-texto-secundario" role="status">
          {!valido && limpo !== '' ? MENSAGENS_DA_BUSCA.curto : valido && !atual ? 'Buscando...' : aviso}
        </p>
        <div id={`${id}-lista`} role="listbox" aria-label="Resultados" className="resultados">
          {grupos.map((g) => (
            <div key={g} role="group" aria-labelledby={`${id}-${g}`}>
              <p id={`${id}-${g}`} className="t-rotulo-p text-texto-secundario">
                {ROTULOS_DOS_GRUPOS[g]} ({textoDaContagem(resultado![g].total)})
              </p>
              {opcoes.map((o, i) => (o.grupo === g ? (
                <div
                  key={o.chave} id={idDaOpcao(i)} role="option" aria-selected={i === indice} className="opcao"
                  onClick={o.abrir} onMouseMove={() => { if (i !== indice) setAtivo(i); }}
                >
                  {o.conteudo}
                </div>
              ) : null))}
              {resultado![g].mais ? <p className="t-legenda text-texto-secundario">{MENSAGENS_DA_BUSCA.haMais}</p> : null}
            </div>
          ))}
        </div>
        {vazio ? (
          <div className="flex flex-col items-start gap-3">
            <p className="t-corpo-m">Nenhum resultado para “{limpo}”.</p>
            <p className="t-corpo-m text-texto-secundario">Tente outra grafia ou menos palavras. Se souber o número, digite-o, por exemplo inc4512.</p>
            <button type="button" className="botao botao--secundario" onClick={() => { setTermo(''); setAchado(null); campo.current?.focus(); }}>
              Limpar a busca
            </button>
          </div>
        ) : null}
        <p className="t-legenda text-texto-secundario">
          Setas para mover, Enter para abrir, Esc para fechar. {MENSAGENS_DA_BUSCA.soOQueVe}
        </p>
        {valido ? <Link className="link-resultado t-rotulo-m" href={paraAPagina} onClick={aoFechar}>Ver a página completa</Link> : null}
      </div>
    </Dialogo>
  );
}
