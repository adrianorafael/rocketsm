/**
 * TELA-210 `/administracao/catalogo/itens/[item]` (spec 0032, RF-CA06 a
 * RF-CA10): dados, quem vê, sensível e publicação. Guarda antes de ler
 * `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoItem } from '@/components/administracao/catalogo/formulario-do-item';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../../_sessao';
import { CabecalhoDoItem, itemDaRota } from '../_item';
import { opcoesDoItem } from '../_opcoes';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Item do catálogo | Administração | FeedSM' };
}

const volta = (id: number) => rota('administracao.catalogo.item', { item: String(id) });

export default async function Item({ params }: { params: Promise<{ item: string }> }) {
  await sessaoDaAdministracao();
  const r = await itemDaRota((await params).item, volta);
  if ('erro' in r) return r.erro;
  const { lido, item } = r;
  return (
    <>
      <CabecalhoDoItem item={item} atual="dados" secao="Item" />
      {item.versao_atual ? null : <p className="t-corpo-m">Para publicar, o item precisa de um formulário publicado (pode ser sem perguntas), na aba Formulário.</p>}
      <FormularioDoItem
        key={item.atualizado_em}
        item={{
          id: item.id, atualizadoEm: item.atualizado_em, nome: item.nome, descricaoCurta: item.descricao_curta ?? '', descricao: item.descricao ?? '',
          categoriaId: item.categoria_id, grupoPadraoId: item.grupo_padrao_id, modeloId: item.modelo_tarefas_id, porPessoa: item.por_pessoa,
          aceitaOutraPessoa: item.aceita_outra_pessoa, quantidadeMaxima: item.quantidade_maxima, sensivel: item.sensivel,
          grupoRestritoId: item.grupo_restrito_id, gruposSensiveis: item.grupos_sensiveis, publicoAnonimo: item.publico_anonimo,
          publicado: item.publicado, acessos: item.acessos.map((a) => ({ grupoId: a.grupo_id, podeSolicitar: a.pode_solicitar })),
        }}
        {...opcoesDoItem(lido)} volta={volta(item.id)}
      />
    </>
  );
}
