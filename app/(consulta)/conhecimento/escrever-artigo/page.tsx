/**
 * TELA-127 Escrever artigo (spec 0029, RF-CO04). Só quem escreve: o auditor
 * recebe 403 depois da guarda da base.
 */
import type { Metadata } from 'next';
import { EditorDeArtigo } from '@/components/consulta/editor-de-artigo';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { opcoesDoEditor } from '@/lib/casos-de-uso/conhecimento/telas';
import { MENSAGENS_DE_CONHECIMENTO as M } from '@/lib/dominio/conhecimento/mensagens';
import { PAPEIS_QUE_ESCREVEM } from '@/lib/dominio/conhecimento/telas';
import { rota } from '@/lib/rotas';
import { exigirPapel } from '@/lib/sessao';
import { sessaoDaBase } from '../../_sessao';

export const metadata: Metadata = { title: 'Escrever artigo' };

export default async function EscreverArtigo() {
  const { contexto } = await sessaoDaBase();
  await exigirPapel(PAPEIS_QUE_ESCREVEM);
  const opcoes = await opcoesDoEditor(contexto);
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Base de conhecimento', href: rota('conhecimento') }, { rotulo: 'Escrever artigo' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Escrever artigo</h1>
      {!opcoes.ok ? <EstadoVazio erro icone="circle-alert" titulo="O editor não carregou" texto={M.falhaDoBanco} /> : (
        <EditorDeArtigo
          opcoes={opcoes.valor}
          inicial={{
            numero: null, versao: 1, publicado: false, problema: null, visibilidade: 'interno', portais: [], permissoes: null, aviso: null,
            campos: {
              titulo: '', corpo: '', resumo: '', categoriaId: '', servicoId: '', palavrasChave: '', erroConhecido: false,
              problemaNumero: '', sintomas: '', causa: '', contorno: '',
            },
          }}
        />
      )}
    </>
  );
}
