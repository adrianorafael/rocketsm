'use client';
/**
 * Combobox de pessoa (spec 0021, RF-D16): o Gestor na ficha e no convite.
 * `role="combobox"` com a lista `role="listbox"`, setas, Enter e Esc; a busca
 * chama a Server Action `listarUsuarios` com `estado=ativo` e o termo (2
 * caracteres no mínimo, 300 ms depois da última tecla), até 20 nomes, e
 * anuncia "<n> pessoas encontradas". O valor enviado é o id escolhido;
 * texto sem escolha não vale. A própria pessoa não aparece (o servidor
 * recusa de novo). Desde a spec 0024, `buscar` troca a busca (o solicitante
 * da TELA-112 é buscado por quem atende, não pelo administrador).
 *
 * Texto sem escolha (revisão R020B-05): o campo fica marcado com
 * `data-sem-escolha`, e o formulário chama `exigirEscolha` antes de enviar:
 * sem isso, o campo escondido ia vazio e o servidor gravava "sem gestor". A
 * busca que falha anuncia "Não foi possível buscar agora.", não "0 pessoas".
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { listarUsuarios } from '@/app/_acoes/administracao';
import { Icone } from '@/components/ui/icone';

type Opcao = { id: string; nome: string; email: string | null };

/** Devolve as pessoas do termo, ou `null` quando a busca falhou. */
export type BuscaDePessoas = (termo: string) => Promise<Opcao[] | null>;

const buscarPelaAdministracao: BuscaDePessoas = async (termo) => {
  const fd = new FormData();
  fd.set('termo', termo);
  fd.set('estado', 'ativo');
  const r = await listarUsuarios(null, fd);
  if (!r?.ok) return null;
  return r.valor.itens.filter((p): p is typeof p & { id: string } => p.id !== null).map((p) => ({ id: p.id, nome: p.nome, email: p.email }));
};

const SEM_ESCOLHA = 'feedsm:sem-escolha';
export const BUSCA_FALHOU = 'Não foi possível buscar agora.';

/**
 * Antes de enviar o formulário: se algum combobox de pessoa tem texto sem
 * escolha, mostra o erro nele, põe o foco nele e devolve `true` (não envie).
 *
 * @param formulario - O `<form>` da tela.
 */
export function exigirEscolha(formulario: HTMLFormElement | null): boolean {
  const campo = formulario?.querySelector<HTMLInputElement>('input[role="combobox"][data-sem-escolha="true"]');
  if (!campo) return false;
  campo.dispatchEvent(new Event(SEM_ESCOLHA));
  campo.focus();
  return true;
}

export function ComboboxDePessoa({ rotulo, nome, inicial, excluir, erroExterno, aoMudar, buscar = buscarPelaAdministracao }: {
  rotulo: string; nome: string; inicial: { id: string; nome: string } | null; excluir?: string; erroExterno?: string | null;
  aoMudar?: () => void;
  buscar?: BuscaDePessoas;
}) {
  const id = useId();
  const [texto, setTexto] = useState(inicial?.nome ?? '');
  const [escolhido, setEscolhido] = useState<{ id: string; nome: string } | null>(inicial);
  const [opcoes, setOpcoes] = useState<Opcao[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const [anuncio, setAnuncio] = useState('');
  const [semEscolha, setSemEscolha] = useState(false);
  const pedido = useRef(0);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const campo = entrada.current;
    if (!campo) return;
    const marcar = () => setSemEscolha(true);
    campo.addEventListener(SEM_ESCOLHA, marcar);
    return () => campo.removeEventListener(SEM_ESCOLHA, marcar);
  }, []);

  useEffect(() => {
    const termo = texto.trim();
    if (escolhido && termo === escolhido.nome) return;
    if (termo.length < 2) return;
    const meu = ++pedido.current;
    const t = setTimeout(async () => {
      const achados = await buscar(termo).catch(() => null);
      if (meu !== pedido.current) return;
      if (achados === null) {
        setOpcoes([]);
        setAberto(false);
        setAnuncio(BUSCA_FALHOU);
        return;
      }
      const lista = achados.filter((p) => p.id !== excluir).slice(0, 20);
      setOpcoes(lista);
      setAberto(true);
      setAtivo(-1);
      setAnuncio(lista.length === 1 ? '1 pessoa encontrada' : `${lista.length} pessoas encontradas`);
    }, 300);
    return () => clearTimeout(t);
  }, [texto, escolhido, excluir, buscar]);

  function escolher(o: Opcao) {
    setEscolhido({ id: o.id, nome: o.nome });
    setTexto(o.nome);
    setAberto(false);
    setSemEscolha(false);
    aoMudar?.();
  }

  function teclas(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!aberto) { setAberto(opcoes.length > 0); return; }
      const n = opcoes.length;
      if (n > 0) setAtivo((a) => (e.key === 'ArrowDown' ? (a + 1) % n : (a - 1 + n) % n));
    } else if (e.key === 'Enter' && aberto && ativo >= 0) {
      e.preventDefault();
      escolher(opcoes[ativo]!);
    } else if (e.key === 'Escape' && aberto) {
      e.preventDefault();
      setAberto(false);
    }
  }

  const erro = erroExterno ?? (semEscolha ? 'Escolha uma pessoa da lista.' : null);
  const lista = `${id}-lista`;
  return (
    <div className="campo">
      <label className="campo-rotulo" htmlFor={`${id}-campo`}>{rotulo}</label>
      <div className="relative">
        <input
          ref={entrada} id={`${id}-campo`} type="text" role="combobox" className="controle" autoComplete="off" value={texto}
          data-sem-escolha={texto.trim() !== '' && !escolhido ? 'true' : undefined}
          aria-expanded={aberto} aria-controls={lista} aria-autocomplete="list"
          aria-activedescendant={aberto && ativo >= 0 ? `${id}-op-${ativo}` : undefined}
          aria-invalid={erro ? true : undefined} aria-describedby={erro ? `${id}-erro` : undefined}
          onChange={(e) => {
            setTexto(e.target.value);
            if (escolhido) { setEscolhido(null); aoMudar?.(); }
            setSemEscolha(false);
            if (e.target.value.trim().length < 2) { setOpcoes([]); setAberto(false); }
          }}
          onKeyDown={teclas}
          onBlur={() => setSemEscolha(texto.trim() !== '' && !escolhido)}
        />
        <ul id={lista} role="listbox" aria-label={rotulo} className="lista-combobox" hidden={!aberto || opcoes.length === 0}>
          {opcoes.map((o, i) => (
            <li
              key={o.id} id={`${id}-op-${i}`} role="option" aria-selected={i === ativo}
              onMouseDown={(e) => { e.preventDefault(); escolher(o); }}
            >
              {o.email ? `${o.nome} (${o.email})` : o.nome}
            </li>
          ))}
        </ul>
      </div>
      <input type="hidden" name={nome} value={escolhido?.id ?? ''} />
      <p className="visualmente-oculto" aria-live="polite">{anuncio}</p>
      {erro ? <p className="erro-campo" id={`${id}-erro`}><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </div>
  );
}
