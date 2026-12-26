/**
 * TELA-211 `/administracao/catalogo/itens/[item]/formulario` (spec 0032,
 * RF-CA11 a RF-CA15): o editor do formulário. Abre o rascunho, se houver,
 * senão a versão publicada. Guarda antes de ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { EditorDoFormulario } from '@/components/administracao/catalogo/editor-do-formulario';
import { variavelEditada } from '@/lib/dominio/catalogo/editor-do-formulario';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../../../_sessao';
import { CabecalhoDoItem, itemDaRota } from '../../_item';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Formulário do item | Administração | FeedSM' };
}

const volta = (id: number) => rota('administracao.catalogo.formulario', { item: String(id) });

export default async function Formulario({ params }: { params: Promise<{ item: string }> }) {
  await sessaoDaAdministracao();
  const r = await itemDaRota((await params).item, volta);
  if ('erro' in r) return r.erro;
  const { item } = r;
  return (
    <>
      <CabecalhoDoItem item={item} atual="formulario" secao="Formulário" />
      <EditorDoFormulario
        key={item.atualizado_em}
        itemId={item.id} atualizadoEm={item.atualizado_em} temRascunho={item.tem_rascunho} versao={item.versao_atual?.versao ?? null}
        inicial={item.rascunho.map((v, i) => variavelEditada(v, `g${i}`))} volta={volta(item.id)}
      />
    </>
  );
}
