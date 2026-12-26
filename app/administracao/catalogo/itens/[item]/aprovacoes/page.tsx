/**
 * TELA-212 `/administracao/catalogo/itens/[item]/aprovacoes` (spec 0032,
 * RF-CA16 e RF-CA17): níveis de aprovação e substituto. Guarda antes de
 * ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { AprovacoesDoItem } from '@/components/administracao/catalogo/aprovacoes-do-item';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../../../_sessao';
import { CabecalhoDoItem, itemDaRota } from '../../_item';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Aprovações do item | Administração | FeedSM' };
}

const volta = (id: number) => rota('administracao.catalogo.aprovacoes', { item: String(id) });

export default async function Aprovacoes({ params }: { params: Promise<{ item: string }> }) {
  await sessaoDaAdministracao();
  const r = await itemDaRota((await params).item, volta);
  if ('erro' in r) return r.erro;
  const { lido, item } = r;
  return (
    <>
      <CabecalhoDoItem item={item} atual="aprovacoes" secao="Aprovações" />
      <AprovacoesDoItem
        key={item.atualizado_em}
        itemId={item.id} atualizadoEm={item.atualizado_em} substituto={item.substituto}
        grupos={lido.grupos.filter((g) => g.finalidade !== 'cab').map((g) => ({ id: g.id, nome: g.nome }))} servicos={lido.servicos}
        inicial={item.niveis.map((n) => ({
          chave: `nivel-${n.id}`, modo: n.modo === 'qualquer_um' ? 'qualquer_um' : 'todos', prazoHoras: n.prazo_horas, exigeJustificativa: n.exige_justificativa,
          regras: n.regras.map((g, k) => ({
            chave: `regra-${n.id}-${k}`, tipo: g.tipo_aprovador, grupoId: g.grupo_id, servicoId: g.servico_id,
            pessoa: g.pessoa_id ? { id: g.pessoa_id, nome: g.pessoa ?? 'Pessoa' } : null,
          })),
        }))}
        volta={volta(item.id)}
      />
    </>
  );
}
