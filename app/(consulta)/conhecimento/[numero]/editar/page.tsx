/**
 * TELA-127 Editar artigo (spec 0029, RF-CO04 e RF-CO09). Com próxima versão
 * em edição, o editor abre nela (nunca no publicado); sem o conteúdo dela, ou
 * com o problema do erro conhecido fora do que a pessoa vê, o formulário não
 * abre e a tela diz por quê.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EditorDeArtigo, type ArtigoNoEditor } from '@/components/consulta/editor-de-artigo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { opcoesDoEditor } from '@/lib/casos-de-uso/conhecimento/telas';
import type { ArtigoParaAtendente } from '@/lib/casos-de-uso/conhecimento/leitura';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { PAPEIS_QUE_ESCREVEM } from '@/lib/dominio/conhecimento/telas';
import { dataEHora } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { exigirPapel } from '@/lib/sessao';
import { artigoDaBase, sessaoDaBase } from '../../../_sessao';
import { numeroDoArtigoDaRota } from '../../_numero';

type Props = { params: Promise<{ numero: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDaBase();
  await exigirPapel(PAPEIS_QUE_ESCREVEM);
  const a = await artigoDaBase(numeroDoArtigoDaRota((await params).numero, 'conhecimento.editar'));
  return { title: a ? `Editar ${a.numero}: ${a.titulo}` : 'Página não encontrada' };
}

function paraOEditor(a: ArtigoParaAtendente): ArtigoNoEditor {
  const proxima = a.proxima_versao?.conteudo ?? null;
  const c = proxima ?? {
    titulo: a.titulo, resumo: a.resumo, corpo: a.corpo, palavras_chave: a.palavras_chave, sintomas: a.sintomas, causa: a.causa,
    contorno: a.contorno, categoria_id: a.categoria?.id ?? null, servico_id: a.servico?.id ?? null,
  };
  const problema = a.problema?.visivel === true ? { id: a.problema.id, numero: a.problema.numero, titulo: null } : null;
  const salvaEm = a.proxima_versao ? dataEHora(a.proxima_versao.atualizado_em) : null;
  return {
    numero: a.numero,
    versao: a.versao,
    publicado: a.estado === 'publicado',
    problema,
    visibilidade: a.visibilidade,
    portais: a.portais.map((p) => ({ id: p.id, nome: p.nome, publico: p.publico })),
    permissoes: { publicar: a.permissoes.publicar, tornarPublico: a.permissoes.tornar_publico },
    aviso: a.proxima_versao ? `Há um rascunho da versão ${a.proxima_versao.numero_versao}, salvo em ${salvaEm ?? 'data não informada'}.` : null,
    campos: {
      titulo: c.titulo, corpo: c.corpo, resumo: c.resumo ?? '', categoriaId: c.categoria_id === null ? '' : String(c.categoria_id),
      servicoId: c.servico_id === null ? '' : String(c.servico_id), palavrasChave: c.palavras_chave.join(', '),
      erroConhecido: a.erro_conhecido, problemaNumero: problema?.numero ?? '', sintomas: c.sintomas ?? '', causa: c.causa ?? '',
      contorno: c.contorno ?? '',
    },
  };
}

export default async function EditarArtigo({ params }: Props) {
  const { contexto } = await sessaoDaBase();
  await exigirPapel(PAPEIS_QUE_ESCREVEM);
  const numero = numeroDoArtigoDaRota((await params).numero, 'conhecimento.editar');
  const a = await artigoDaBase(numero);
  if (a === null) notFound();
  const voltar = rota('conhecimento.artigo', { numero: a.numero });
  const fechado = a.estado === 'arquivado' ? M.arquivadoNaoMuda
    : !a.permissoes.editar ? M.semPermissaoParaEditar
      : a.proxima_versao !== null && a.proxima_versao.conteudo === null
        ? 'Há um rascunho da próxima versão que você não pode ler. Peça a edição a quem o escreveu.'
        : a.erro_conhecido && a.problema?.visivel === false
          ? 'O problema ligado a este erro conhecido não está visível para você. Peça a edição a quem atende o problema.'
          : null;
  const opcoes = fechado === null ? await opcoesDoEditor(contexto) : null;
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Base de conhecimento', href: rota('conhecimento') }, { rotulo: a.numero, href: voltar, mono: true }, { rotulo: 'Editar' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>{`Editar ${a.numero}`}</h1>
      {fechado !== null ? <EstadoVazio icone="lock" titulo="Este artigo não abre no editor" texto={fechado} acao={<BotaoLink href={voltar}>Voltar ao artigo</BotaoLink>} />
        : !opcoes || !opcoes.ok ? <EstadoVazio erro icone="circle-alert" titulo="O editor não carregou" texto={M.falhaDoBanco} />
          : <EditorDeArtigo opcoes={opcoes.valor} inicial={paraOEditor(a)} />}
    </>
  );
}
