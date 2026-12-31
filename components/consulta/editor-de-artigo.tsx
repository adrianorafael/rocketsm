'use client';
/**
 * TELA-127 Editor de artigo (spec 0029, RF-CO04 a RF-CO09): campos, barra de
 * formatação e prévia, "Quem pode ver" com ação própria e publicação. O
 * rascunho se cria uma vez só: depois de `criarArtigo`, a tela passa a editar
 * aquele número (estado e URL) antes de qualquer outra chamada. Cada ação
 * devolve a versão, que a tela adota; recusa do servidor não limpa o que foi
 * digitado. Sem salvamento automático.
 */
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import {
  conferirProblemaDoArtigo, criarArtigo, definirVisibilidadeDoArtigo, lerArtigo, previaDoArtigo, publicarArtigo, salvarArtigo,
} from '@/app/_acoes/conhecimento';
import { ConteudoDoArtigo } from '@/components/portal/conteudo-do-artigo';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import type { HtmlSeguro } from '@/lib/dominio/conhecimento/markdown';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import {
  formatar, type Formatacao, MENSAGEM_DO_TETO_DA_PREVIA, ROTULOS_DAS_VISIBILIDADES, TETO_DA_PREVIA,
} from '@/lib/dominio/conhecimento/telas';
import { LIMITES_DO_ARTIGO as L, type Visibilidade, VISIBILIDADES } from '@/lib/dominio/conhecimento/tipos';
import type { EstadoDaAcaoDeRegistro } from '@/lib/dominio/registros/estado-da-acao';
import { COMENTARIO_DA_REVISAO_MAXIMO } from '@/lib/dominio/conhecimento/revisoes';
import { useLigacaoDeArtigo } from '@/components/consulta/ligar-artigo';
import { markdownParaEditor } from '@/lib/dominio/conhecimento/editor';
import { MODELOS_DE_ARTIGO } from '@/lib/dominio/conhecimento/modelos';
import { enviarImagem, pedirTextoAlternativo } from '@/components/consulta/editor-rico/enviar-imagem';

// O JavaScript do texto rico só baixa quando a pessoa o abre (spec 0035, RF-BC24).
const EditorRico = dynamic(() => import('@/components/consulta/editor-rico/editor-rico').then((m) => m.EditorRico), {
  ssr: false, loading: () => <p className="ajuda">Carregando o editor…</p>,
});
import { rota } from '@/lib/rotas';

export type CamposDoArtigo = {
  titulo: string; corpo: string; resumo: string; categoriaId: string; servicoId: string; palavrasChave: string;
  erroConhecido: boolean; problemaNumero: string; sintomas: string; causa: string; contorno: string;
};

export type OpcoesDaTela = {
  categorias: { id: number; nome: string }[];
  portais: { id: number; nome: string; publico: boolean }[];
  servicos: { id: number; nome: string }[];
};

export type ArtigoNoEditor = {
  /** Null no artigo novo, até o primeiro "Salvar". */
  numero: string | null;
  versao: number;
  publicado: boolean;
  campos: CamposDoArtigo;
  problema: { id: number; numero: string; titulo: string | null } | null;
  visibilidade: Visibilidade;
  portais: { id: number; nome: string; publico: boolean }[];
  permissoes: { publicar: boolean; tornarPublico: boolean } | null;
  /** "Há um rascunho da versão N, salvo em <data>" quando há próxima versão. */
  aviso: string | null;
};

const ROTULOS_DA_BARRA: Record<Formatacao, string> = { titulo: 'Título', negrito: 'Negrito', item: 'Lista', numeracao: 'Lista numerada', link: 'Link' };

function formData(valores: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(valores)) fd.set(k, v);
  return fd;
}

type Falha = Extract<EstadoDaAcaoDeRegistro<unknown>, { ok: false }>;

/** O editor do artigo (TELA-132): campos, modos Markdown e texto rico, prévia, salvar e publicar. */
export function EditorDeArtigo({ inicial, opcoes }: { inicial: ArtigoNoEditor; opcoes: OpcoesDaTela }) {
  const router = useRouter();
  const [numero, setNumero] = useState(inicial.numero);
  const [versao, setVersao] = useState(inicial.versao);
  const [campos, setCampos] = useState(inicial.campos);
  const [salvo, setSalvo] = useState(() => JSON.stringify(inicial.campos));
  const [salvoEm, setSalvoEm] = useState<string | null>(null);
  const [problema, setProblema] = useState(inicial.problema);
  const [visibilidade, setVisibilidade] = useState(inicial.visibilidade);
  const [portais, setPortais] = useState<number[]>(inicial.portais.map((p) => p.id));
  const [visibilidadeSalva, setVisibilidadeSalva] = useState({ v: inicial.visibilidade, p: inicial.portais.map((p) => p.id) });
  const [permissoes, setPermissoes] = useState(inicial.permissoes);
  const [confirmacao, setConfirmacao] = useState(false);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [falha, setFalha] = useState<{ texto: string; conflito: boolean } | null>(null);
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aba, setAba] = useState<'escrever' | 'previa'>('escrever');
  const [previa, setPrevia] = useState<{ html: HtmlSeguro } | { erro: string } | null>(null);
  const [publicando, setPublicando] = useState(false);
  /** Spec 0035, RF-BC01: o comentário vai só na próxima gravação. */
  const [comentario, setComentario] = useState('');
  const emAndamento = useRef(false);
  const corpo = useRef<HTMLTextAreaElement>(null);
  const ligacao = useLigacaoDeArtigo(corpo, (texto) => mudar('corpo', texto));
  /** Spec 0035, RF-BC20: o mesmo texto em dois modos; o Markdown é sempre a fonte. */
  const [modo, setModo] = useState<'markdown' | 'rico'>('markdown');
  const [avisoDoModo, setAvisoDoModo] = useState('');
  const [aberturaDoRico, setAberturaDoRico] = useState(0);

  function trocarModo(novo: 'markdown' | 'rico') {
    if (novo === modo) return;
    if (novo === 'rico' && !markdownParaEditor(campos.corpo).fiel) {
      setAvisoDoModo('Este texto tem trechos que o texto rico mudaria. Continue no modo Markdown.');
      return;
    }
    setAvisoDoModo('');
    if (novo === 'rico') setAberturaDoRico((n) => n + 1);
    setModo(novo);
  }

  function usarModelo(id: string) {
    const modelo = MODELOS_DE_ARTIGO.find((m) => m.id === id);
    if (!modelo) return;
    if (campos.corpo.trim() !== '' && !window.confirm('Trocar o texto atual pelo modelo?')) return;
    mudar('corpo', modelo.texto);
    if (modo === 'rico') setAberturaDoRico((n) => n + 1);
  }
  const selecao = useRef<{ inicio: number; fim: number } | null>(null);

  const alterado = JSON.stringify(campos) !== salvo;
  const travadoPorErroConhecido = inicial.publicado && inicial.campos.erroConhecido;

  useEffect(() => {
    if (!alterado) return undefined;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    // Os links da própria aplicação não disparam `beforeunload`: confirma no clique.
    const aoClicar = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!link || link.getAttribute('target') === '_blank') return;
      if (!window.confirm('Há texto não salvo. Sair mesmo assim?')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', avisar);
    document.addEventListener('click', aoClicar, true);
    return () => {
      window.removeEventListener('beforeunload', avisar);
      document.removeEventListener('click', aoClicar, true);
    };
  }, [alterado]);

  useEffect(() => {
    if (selecao.current && corpo.current) {
      corpo.current.focus();
      corpo.current.setSelectionRange(selecao.current.inicio, selecao.current.fim);
      selecao.current = null;
    }
  });

  function mudar<K extends keyof CamposDoArtigo>(campo: K, valor: CamposDoArtigo[K]) {
    setCampos((c) => ({ ...c, [campo]: valor }));
  }

  /** Portais oferecidos: os que a pessoa alcança e os que o artigo já tem. */
  const oferecidos = [...opcoes.portais, ...inicial.portais.filter((p) => !opcoes.portais.some((o) => o.id === p.id))];
  const nomesDosPortais = oferecidos.filter((p) => portais.includes(p.id)).map((p) => p.nome);
  const tornandoPublico = visibilidade === 'publico' && visibilidadeSalva.v !== 'publico';
  const visibilidadeMudou = visibilidade !== visibilidadeSalva.v
    || (visibilidade !== 'interno' && JSON.stringify([...portais].sort()) !== JSON.stringify([...visibilidadeSalva.p].sort()));
  const podeTornarPublico = permissoes?.tornarPublico === true || inicial.visibilidade === 'publico';

  function tratar(r: Falha) {
    setErros(r.campos ?? {});
    setFalha({ texto: r.mensagem, conflito: r.codigo === 'conflito_de_versao' });
  }

  /** Uma ação por vez: os botões travam e o segundo clique não chega ao servidor. */
  async function comTrava(passos: () => Promise<void>) {
    if (emAndamento.current) return;
    emAndamento.current = true;
    setOcupado(true);
    setFalha(null);
    setErros({});
    setMensagem('');
    try {
      await passos();
    } catch {
      setFalha({ texto: M.falhaDoBanco, conflito: false });
    } finally {
      emAndamento.current = false;
      setOcupado(false);
    }
  }

  /**
   * Grava o rascunho (cria na primeira vez). Devolve o número e a versão que
   * valem, ou null quando o servidor recusou (a tela já mostra o motivo).
   */
  async function gravar(): Promise<{ numero: string; versao: number } | null> {
    let problemaId: number | null = null;
    if (campos.erroConhecido) {
      if (campos.problemaNumero.trim() === '') {
        setErros({ problema: M.problemaObrigatorio });
        setFalha({ texto: M.problemaObrigatorio, conflito: false });
        return null;
      }
      if (problema && problema.numero === campos.problemaNumero.trim().toUpperCase()) {
        problemaId = problema.id;
      } else {
        const p = await conferirProblemaDoArtigo(null, formData({ registro: campos.problemaNumero }));
        if (!p.ok) {
          setErros({ problema: p.mensagem });
          setFalha({ texto: p.mensagem, conflito: false });
          return null;
        }
        setProblema(p.valor);
        problemaId = p.valor.id;
      }
    }
    const enviados = campos;
    const conteudo = {
      titulo: enviados.titulo, corpo: enviados.corpo, resumo: enviados.resumo, categoriaId: enviados.categoriaId,
      servicoId: enviados.servicoId, palavrasChave: enviados.palavrasChave, erroConhecido: enviados.erroConhecido ? 'true' : '',
      problemaId: problemaId === null ? '' : String(problemaId), sintomas: enviados.sintomas, causa: enviados.causa, contorno: enviados.contorno,
    };
    let feito: { numero: string; versao: number };
    if (numero === null) {
      const r = await criarArtigo(null, formData(conteudo));
      if (!r.ok) { tratar(r); return null; }
      feito = { numero: r.valor.numero, versao: r.valor.versao };
      setNumero(feito.numero);
      setVersao(feito.versao);
      window.history.replaceState(null, '', rota('conhecimento.editar', { numero: feito.numero }));
      const lido = await lerArtigo(null, formData({ numero: feito.numero }));
      if (lido.ok) setPermissoes({ publicar: lido.valor.permissoes.publicar, tornarPublico: lido.valor.permissoes.tornar_publico });
    } else {
      const r = await salvarArtigo(null, formData({ numero, versao: String(versao), comentario, ...conteudo }));
      if (!r.ok) { tratar(r); return null; }
      feito = { numero, versao: r.valor.versao };
      setVersao(feito.versao);
      setComentario('');
    }
    setSalvo(JSON.stringify(enviados));
    setSalvoEm(new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()));
    return feito;
  }

  async function aplicarVisibilidade(alvo: { numero: string; versao: number }): Promise<number | null> {
    const r = await definirVisibilidadeDoArtigo(null, formData({
      numero: alvo.numero, versao: String(alvo.versao), visibilidade,
      portais: visibilidade === 'interno' ? '' : portais.join(','), confirmacao: confirmacao ? 'true' : '',
    }));
    if (!r.ok) { tratar(r); return null; }
    setVersao(r.valor.versao);
    setVisibilidadeSalva({ v: visibilidade, p: visibilidade === 'interno' ? [] : portais });
    setConfirmacao(false);
    return r.valor.versao;
  }

  /** Mostra o título do problema digitado (RF-CO09) ou o motivo, junto do campo. */
  async function conferirProblema() {
    const numeroDigitado = campos.problemaNumero.trim();
    if (numeroDigitado === '' || problema?.numero === numeroDigitado.toUpperCase() && problema.titulo) return;
    const p = await conferirProblemaDoArtigo(null, formData({ registro: numeroDigitado })).catch(() => null);
    if (!p) return;
    if (p.ok) {
      setProblema(p.valor);
      setErros((e) => ({ ...e, problema: undefined }));
    } else {
      setErros((e) => ({ ...e, problema: p.mensagem }));
    }
  }

  const salvarRascunho = () => comTrava(async () => {
    const g = await gravar();
    if (g) setMensagem('Rascunho salvo.');
  });

  const salvarVisibilidade = () => comTrava(async () => {
    if (numero === null) return;
    if (tornandoPublico && !confirmacao) {
      setFalha({ texto: M.confirmeOPublico, conflito: false });
      return;
    }
    if ((await aplicarVisibilidade({ numero, versao })) !== null) setMensagem('Visibilidade salva.');
  });

  const publicar = () => comTrava(async () => {
    setPublicando(false);
    let alvo = numero !== null && !alterado ? { numero, versao } : await gravar();
    if (!alvo) return;
    if (visibilidadeMudou) {
      const v = await aplicarVisibilidade(alvo);
      if (v === null) {
        setMensagem(`O rascunho ${alvo.numero} foi salvo, mas a visibilidade não mudou e nada foi publicado.`);
        return;
      }
      alvo = { numero: alvo.numero, versao: v };
    }
    const r = await publicarArtigo(null, formData({ numero: alvo.numero, versao: String(alvo.versao) }));
    if (!r.ok) {
      tratar(r);
      setMensagem(`O rascunho ${alvo.numero} foi salvo, mas não foi publicado.`);
      return;
    }
    router.push(rota('conhecimento.artigo', { numero: alvo.numero }));
    router.refresh();
  });

  async function verPrevia() {
    setAba('previa');
    if (campos.corpo.length > TETO_DA_PREVIA) {
      setPrevia({ erro: MENSAGEM_DO_TETO_DA_PREVIA });
      return;
    }
    setPrevia(null);
    const r = await previaDoArtigo(null, formData({ corpo: campos.corpo })).catch(() => null);
    setPrevia(r === null ? { erro: M.falhaDoBanco } : r.ok ? { html: r.valor } : { erro: r.mensagem });
  }

  const [avisoDaImagem, setAvisoDaImagem] = useState('');
  const arquivoDaImagem = useRef<HTMLInputElement>(null);

  /** Spec 0035, RF-BC22: a imagem entra como Markdown onde está o cursor. */
  async function inserirImagemNoTexto(f: File | undefined) {
    const t = corpo.current;
    if (!f || !t) return;
    if (numero === null) { setAvisoDaImagem('Salve o rascunho para enviar imagens.'); return; }
    const alt = pedirTextoAlternativo();
    if (alt === null) return;
    const inicio = t.selectionStart;
    setAvisoDaImagem('Enviando a imagem…');
    const r = await enviarImagem(numero, f, alt);
    if (!r.ok) { setAvisoDaImagem(r.erro); return; }
    // O texto de agora, não o de antes do envio: o que a pessoa digitou enquanto esperava fica.
    setCampos((c) => ({ ...c, corpo: `${c.corpo.slice(0, inicio)}${r.markdown}${c.corpo.slice(inicio)}` }));
    setAvisoDaImagem('Imagem inserida.');
  }

  function aplicarFormatacao(como: Formatacao) {
    const t = corpo.current;
    if (!t) return;
    const r = formatar(campos.corpo, t.selectionStart, t.selectionEnd, como);
    selecao.current = { inicio: r.inicio, fim: r.fim };
    mudar('corpo', r.texto);
  }

  const erro = (campo: string) => (erros[campo] ? <span id={`erro-${campo}`} className="erro-campo">{erros[campo]}</span> : null);
  const ligaErro = (campo: string) => ({ 'aria-invalid': erros[campo] ? true : undefined, 'aria-describedby': erros[campo] ? `erro-${campo}` : undefined });

  return (
    <>
      {inicial.aviso ? <Faixa tom="informacao" viva={false}>{inicial.aviso}</Faixa> : null}
      {falha ? (
        <Faixa tom="critico" acao={falha.conflito && numero ? (
          <a className="atd-link" href={rota('conhecimento.artigo', { numero })} target="_blank" rel="noreferrer">Abrir a versão atual em outra aba</a>
        ) : undefined}>
          {falha.texto}
        </Faixa>
      ) : null}
      <p className="t-corpo-m text-texto-secundario" role="status">{[mensagem, salvoEm ? `Salvo às ${salvoEm}.` : null].filter(Boolean).join(' ')}</p>
      <div className="base-editor">
        <form
          className="flex flex-col gap-4 min-w-0"
          onSubmit={(e) => { e.preventDefault(); void salvarRascunho(); }}
          noValidate
        >
          <label className="campo">
            <span className="campo-rotulo">Título</span>
            <input className="controle" value={campos.titulo} maxLength={L.tituloMaximo} onChange={(e) => mudar('titulo', e.target.value)} {...ligaErro('titulo')} />
            {erro('titulo')}
          </label>
          <label className="campo">
            <span className="campo-rotulo">Categoria</span>
            <select className="controle" value={campos.categoriaId} onChange={(e) => mudar('categoriaId', e.target.value)} {...ligaErro('categoriaId')}>
              <option value="">Sem categoria</option>
              {opcoes.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              {campos.categoriaId && !opcoes.categorias.some((c) => String(c.id) === campos.categoriaId)
                ? <option value={campos.categoriaId}>Categoria atual</option> : null}
            </select>
            {erro('categoriaId')}
          </label>
          <div className="flex flex-col gap-2">
            <div className="abas" role="tablist" aria-label="Escrita e prévia">
              <button type="button" role="tab" id="aba-escrever" aria-selected={aba === 'escrever'} aria-controls="painel-escrever" className="aba" onClick={() => setAba('escrever')}>Escrever</button>
              <button type="button" role="tab" id="aba-previa" aria-selected={aba === 'previa'} aria-controls="painel-previa" className="aba" onClick={() => void verPrevia()}>Prévia</button>
            </div>
            <div role="tabpanel" id="painel-escrever" aria-labelledby="aba-escrever" hidden={aba !== 'escrever'} className="campo">
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Modo de escrita" className="flex gap-1">
                  <button type="button" className="botao botao--terciario" aria-pressed={modo === 'markdown'} onClick={() => trocarModo('markdown')}><span>Markdown</span></button>
                  <button type="button" className="botao botao--terciario" aria-pressed={modo === 'rico'} onClick={() => trocarModo('rico')}><span>Texto rico</span></button>
                </div>
                {numero === null ? (
                  <select className="controle" aria-label="Começar de um modelo" value="" onChange={(e) => usarModelo(e.target.value)}>
                    <option value="">Começar de um modelo…</option>
                    {MODELOS_DE_ARTIGO.map((m) => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                  </select>
                ) : null}
              </div>
              {avisoDoModo ? <p className="ajuda" role="status">{avisoDoModo}</p> : null}
              {modo === 'rico' ? (
                <>
                  <span id="rotulo-corpo-rico" className="campo-rotulo">Texto do artigo</span>
                  <EditorRico key={aberturaDoRico} markdown={campos.corpo} aoMudar={(md) => mudar('corpo', md)} rotuloId="rotulo-corpo-rico" numero={numero} />
                </>
              ) : null}
              <div hidden={modo === 'rico'} className="campo">
              <div className="base-barra" role="group" aria-label="Formatação">
                {(Object.keys(ROTULOS_DA_BARRA) as Formatacao[]).map((f) => (
                  <button key={f} type="button" className="botao botao--terciario" onClick={() => aplicarFormatacao(f)}><span>{ROTULOS_DA_BARRA[f]}</span></button>
                ))}
                <button type="button" className="botao botao--terciario" onClick={() => arquivoDaImagem.current?.click()}><span>Imagem</span></button>
                <input ref={arquivoDaImagem} type="file" hidden aria-label="Imagem para o Markdown" accept="image/png,image/jpeg,image/gif,image/webp"
                  onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void inserirImagemNoTexto(f); }} />
              </div>
              <label className="campo">
                <span className="campo-rotulo">Texto do artigo</span>
                <textarea ref={corpo} className="controle base-corpo" rows={16} maxLength={L.corpoMaximo} value={campos.corpo}
                  onChange={(e) => { mudar('corpo', e.target.value); ligacao.conferir(); }} onSelect={ligacao.conferir} onKeyDown={ligacao.aoTeclar}
                  {...ligacao.atributos} aria-invalid={erros.corpo ? true : undefined}
                  aria-describedby={erros.corpo ? 'erro-corpo ajuda-corpo' : 'ajuda-corpo'} />
              </label>
              {ligacao.painel}
              <span className="ajuda" role="status">{avisoDaImagem}</span>
              <span id="ajuda-corpo" className="ajuda">Use # para o título de uma seção (começar em ## pula um nível). Digite [[ e parte do título para ligar outro artigo. Imagens externas aparecem como link.</span>
              </div>
              {erro('corpo')}
            </div>
            <div role="tabpanel" id="painel-previa" aria-labelledby="aba-previa" hidden={aba !== 'previa'} className="base-previa">
              {previa === null ? <p className="t-corpo-m text-texto-secundario" role="status">Preparando a prévia...</p>
                : 'erro' in previa ? <p className="erro-campo" role="alert">{previa.erro}</p>
                  : <ConteudoDoArtigo html={previa.html} />}
            </div>
          </div>
          <label className="campo">
            <span className="campo-rotulo">Palavras-chave (separadas por vírgula)</span>
            <input className="controle" value={campos.palavrasChave} onChange={(e) => mudar('palavrasChave', e.target.value)} {...ligaErro('palavrasChave')} />
            {erro('palavrasChave')}
          </label>
          <details open={campos.erroConhecido || undefined}>
            <summary className="atd-link">Mais campos: resumo, serviço e erro conhecido</summary>
            <div className="flex flex-col gap-4 pt-3">
              <label className="campo">
                <span className="campo-rotulo">Resumo</span>
                <textarea className="controle base-texto" rows={2} maxLength={L.resumoMaximo} value={campos.resumo} onChange={(e) => mudar('resumo', e.target.value)} {...ligaErro('resumo')} />
                {erro('resumo')}
              </label>
              <label className="campo">
                <span className="campo-rotulo">Serviço</span>
                <select className="controle" value={campos.servicoId} onChange={(e) => mudar('servicoId', e.target.value)}>
                  <option value="">Sem serviço</option>
                  {opcoes.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                  {campos.servicoId && !opcoes.servicos.some((s) => String(s.id) === campos.servicoId)
                    ? <option value={campos.servicoId}>Serviço atual</option> : null}
                </select>
              </label>
              <label className="opcao">
                <input type="checkbox" checked={campos.erroConhecido} disabled={travadoPorErroConhecido}
                  onChange={(e) => mudar('erroConhecido', e.target.checked)} />
                É um erro conhecido
              </label>
              {campos.erroConhecido ? (
                <>
                  <label className="campo">
                    <span className="campo-rotulo">Problema (número)</span>
                    <input className="controle" value={campos.problemaNumero} disabled={travadoPorErroConhecido} maxLength={40}
                      onChange={(e) => mudar('problemaNumero', e.target.value)} onBlur={() => void conferirProblema()} {...ligaErro('problema')} />
                    {erro('problema')}
                  </label>
                  {problema && problema.numero === campos.problemaNumero.trim().toUpperCase() && problema.titulo ? (
                    <p className="ajuda">{`${problema.numero}: ${problema.titulo}`}</p>
                  ) : null}
                  {travadoPorErroConhecido ? <p className="ajuda">{M.erroConhecidoFixo}</p> : null}
                </>
              ) : null}
              {([['sintomas', 'Sintomas'], ['causa', 'Causa'], ['contorno', 'Solução de contorno']] as const).map(([campo, rotulo]) => (
                <label key={campo} className="campo">
                  <span className="campo-rotulo">{rotulo}</span>
                  <textarea className="controle base-texto" rows={3} maxLength={L.campoDeErroMaximo} value={campos[campo]}
                    onChange={(e) => mudar(campo, e.target.value)} {...ligaErro(campo)} />
                  {erro(campo)}
                </label>
              ))}
            </div>
          </details>
          {numero ? (
            <label className="campo">
              <span className="campo-rotulo">O que mudou nesta gravação (opcional)</span>
              <input className="controle" value={comentario} maxLength={COMENTARIO_DA_REVISAO_MAXIMO} onChange={(e) => setComentario(e.target.value)} {...ligaErro('comentario')} />
              <span className="ajuda">Aparece no histórico do artigo.</span>
              {erro('comentario')}
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Botao type="submit" carregando={ocupado}>Salvar como rascunho</Botao>
            <Botao tipo="primario" desabilitado={ocupado || permissoes?.publicar === false} onClick={() => { if (!ocupado && permissoes?.publicar !== false) setPublicando(true); }}>Publicar</Botao>
            {numero ? <Link className="atd-link" href={rota('conhecimento.artigo', { numero })}>Ver o artigo</Link> : null}
          </div>
          {permissoes?.publicar === false ? <p className="ajuda">{campos.erroConhecido ? M.semPermissaoParaErroConhecido : M.semPermissaoParaPublicar}</p> : null}
        </form>
        <section className="base-painel" aria-labelledby="titulo-quem">
          <h2 id="titulo-quem" className="t-titulo-4">Quem pode ver</h2>
          <fieldset>
            <legend className="visualmente-oculto">Visibilidade</legend>
            {VISIBILIDADES.filter((v) => v !== 'publico' || podeTornarPublico).map((v) => (
              <label key={v} className="opcao">
                <input type="radio" name="visibilidade" value={v} checked={visibilidade === v} onChange={() => setVisibilidade(v)} />
                {ROTULOS_DAS_VISIBILIDADES[v]}
              </label>
            ))}
          </fieldset>
          {visibilidade !== 'interno' ? (
            <fieldset>
              <legend className="campo-rotulo">Portais</legend>
              {oferecidos.length === 0 ? <p className="ajuda">Você não alcança nenhum portal.</p> : oferecidos.map((p) => (
                <label key={p.id} className="opcao">
                  <input type="checkbox" checked={portais.includes(p.id)}
                    onChange={(e) => setPortais((l) => (e.target.checked ? [...l, p.id] : l.filter((x) => x !== p.id)))} />
                  {p.nome}
                </label>
              ))}
              {erros.portais ? <span className="erro-campo">{erros.portais}</span> : null}
            </fieldset>
          ) : null}
          {tornandoPublico ? (
            <label className="opcao">
              <input type="checkbox" checked={confirmacao} onChange={(e) => setConfirmacao(e.target.checked)} />
              {M.confirmacaoDePublico(nomesDosPortais)}
            </label>
          ) : null}
          <p className="ajuda">{inicial.publicado ? 'A mudança vale na hora, mesmo sem publicar o texto.' : 'A visibilidade vale assim que for salva.'}</p>
          <Botao carregando={ocupado} desabilitado={numero === null} onClick={() => { if (numero !== null) void salvarVisibilidade(); }}>Salvar visibilidade</Botao>
          {numero === null ? <p className="ajuda">Salve o rascunho para mudar quem vê.</p> : null}
        </section>
      </div>
      <Dialogo aberto={publicando} titulo="Publicar o artigo" aoFechar={() => setPublicando(false)}>
        <p className="t-corpo-m">{`Quem vai ver: ${ROTULOS_DAS_VISIBILIDADES[visibilidade]}${visibilidade === 'interno' || nomesDosPortais.length === 0 ? '' : ` (${nomesDosPortais.join(', ')})`}.`}</p>
        {tornandoPublico ? (
          <label className="opcao">
            <input type="checkbox" checked={confirmacao} onChange={(e) => setConfirmacao(e.target.checked)} />
            {M.confirmacaoDePublico(nomesDosPortais)}
          </label>
        ) : null}
        <div className="botoes">
          <Botao onClick={() => setPublicando(false)}>Voltar</Botao>
          <Botao tipo="primario" desabilitado={tornandoPublico && !confirmacao} onClick={() => { if (!(tornandoPublico && !confirmacao)) void publicar(); }}>Publicar</Botao>
        </div>
      </Dialogo>
    </>
  );
}
