'use client';
/**
 * O erro conhecido do problema (spec 0027, RF-PB20), sem o editor de
 * artigos: gerar, completar e publicar. O que aparece vem do servidor, pelas
 * mesmas condições que o banco confere.
 */
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { gerarErroConhecido } from '@/app/_acoes/conhecimento';
import { completarErroConhecido, publicarErroConhecido } from '@/app/_acoes/problemas';
import { CampoDeEscolha, CampoLongo } from '@/components/atendimento/mudancas/campos';
import { rota } from '@/lib/rotas';
import { Botao } from '@/components/ui/botao';
import { FaixaDaRecusa, useEnvio } from './envio';
import { formularioDoProblema, useProblema } from './provedor';

export type ArtigoDaTela = {
  id: number; numero: string; titulo: string; estado: string; versao: number; categoriaId: number | null;
  sintomas: string; causa: string; contorno: string; podeEditar: boolean;
};

export type DadosDoErroConhecido = {
  artigo: ArtigoDaTela | null;
  categorias: { id: number; nome: string }[];
  /** Nulo: o botão de gerar não aparece. */
  gerar: string | null;
  temRascunhoOculto: boolean;
  /** Nulo: o botão de publicar (ou registrar) aparece. */
  motivoParaNaoPublicar: string | null;
  jaRegistrado: boolean;
};

export function ErroConhecido({ d }: { d: DadosDoErroConhecido }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const a = d.artigo;
  const publicado = a?.estado === 'publicado';

  function gerar() {
    const fd = new FormData();
    fd.set('problemaId', String(dados.id));
    envio.enviar(() => gerarErroConhecido(null, fd), () => 'Rascunho de erro conhecido criado.');
  }
  function publicar() {
    if (!a) return;
    const fd = formularioDoProblema(dados, { numero: dados.numero, artigoId: String(a.id), artigoVersao: String(a.versao) });
    envio.enviar(() => publicarErroConhecido(null, fd), () => 'Erro conhecido registrado.');
  }

  return (
    <section className="atd-bloco" aria-labelledby="titulo-erro-conhecido">
      <h3 id="titulo-erro-conhecido" className="t-titulo-4">Erro conhecido</h3>
      {a ? (
        <p><Link className="atd-link" href={rota('conhecimento.artigo', { numero: a.numero })}><span className="t-mono-m">{a.numero}</span>{` ${a.titulo}`}</Link>{` (${publicado ? 'publicado' : 'rascunho'})`}</p>
      ) : <p className="t-corpo-m text-texto-secundario">Este problema não tem artigo de erro conhecido que você veja.</p>}
      {d.temRascunhoOculto ? <p className="ajuda">Há um rascunho de outra pessoa que você não vê.</p> : null}
      {d.gerar ? <div><Botao onClick={gerar} carregando={envio.pendente}>{d.gerar}</Botao></div> : null}
      {a && a.podeEditar && !publicado ? <Completar key={a.id} a={a} categorias={d.categorias} /> : null}
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      {a && !d.jaRegistrado ? (
        d.motivoParaNaoPublicar === null ? (
          <div><Botao tipo="primario" onClick={publicar} carregando={envio.pendente}>{publicado ? 'Registrar erro conhecido' : 'Publicar e registrar erro conhecido'}</Botao></div>
        ) : <p className="ajuda">{d.motivoParaNaoPublicar}</p>
      ) : null}
    </section>
  );
}

function Completar({ a, categorias }: { a: ArtigoDaTela; categorias: DadosDoErroConhecido['categorias'] }) {
  const { dados, avisar } = useProblema();
  const envio = useEnvio(avisar);
  const gravado = { categoriaId: a.categoriaId === null ? '' : String(a.categoriaId), sintomas: a.sintomas, causa: a.causa, contorno: a.contorno };
  const [edicoes, setEdicoes] = useState<Partial<typeof gravado>>({});
  const v = { ...gravado, ...edicoes };
  const mudar = (nome: keyof typeof gravado) => (x: string) => setEdicoes((e) => ({ ...e, [nome]: x }));

  if (categorias.length === 0) {
    return <p className="ajuda">Você não pode escolher categoria de conhecimento. O coordenador do grupo pode gerar o próprio rascunho e completá-lo.</p>;
  }

  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    for (const [k, x] of Object.entries(v)) fd.set(k, x);
    fd.set('numero', dados.numero);
    fd.set('artigoId', String(a.id));
    fd.set('artigoVersao', String(a.versao));
    envio.enviar(() => completarErroConhecido(null, fd), (r) => {
      setEdicoes({});
      return r.corpoMantido ? { tom: 'alerta' as const, texto: 'Rascunho salvo. O corpo foi editado fora desta tela e foi mantido.' } : 'Rascunho salvo.';
    });
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submeter} noValidate aria-label="Completar o erro conhecido">
      <CampoDeEscolha id="ec-categoria" rotulo="Categoria de conhecimento" valor={v.categoriaId} aoMudar={mudar('categoriaId')} erro={envio.recusa?.campos.categoriaId}
        opcoes={[['', 'Escolha a categoria'], ...categorias.map((c) => [String(c.id), c.nome] as [string, string])]} obrigatorio />
      <CampoLongo id="ec-sintomas" rotulo="Sintomas" valor={v.sintomas} aoMudar={mudar('sintomas')} erro={envio.recusa?.campos.sintomas} />
      <CampoLongo id="ec-causa" rotulo="Causa" valor={v.causa} aoMudar={mudar('causa')} erro={envio.recusa?.campos.causa} />
      <CampoLongo id="ec-contorno" rotulo="Solução de contorno do artigo" valor={v.contorno} aoMudar={mudar('contorno')} erro={envio.recusa?.campos.contorno} />
      <FaixaDaRecusa recusa={envio.recusa} aoAtualizar={envio.limpar} />
      <div><Botao type="submit" carregando={envio.pendente}>Completar o rascunho</Botao></div>
    </form>
  );
}
