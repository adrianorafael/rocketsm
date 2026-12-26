/**
 * TELA-213 `/administracao/modelos-de-tarefas/[modelo]` (spec 0032,
 * RF-CA19): editar o modelo. Id inválido ou modelo inexistente dão
 * `notFound()`. Guarda antes de ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FormularioDoModelo } from '@/components/administracao/catalogo/formulario-do-modelo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { idDaRota, lerModelosDaTela } from '../../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Modelo de tarefas | Administração | FeedSM' };
}

export default async function Modelo({ params }: { params: Promise<{ modelo: string }> }) {
  const sessao = await sessaoDaAdministracao();
  const id = idDaRota((await params).modelo);
  if (id === null) notFound();
  const leitura = await lerModelosDaTela(sessao, id);
  const volta = rota('administracao.modelo', { modelo: String(id) });
  const migalhas = <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Modelos de tarefas', href: rota('administracao.modelos') }, { rotulo: 'Modelo' }]} />;
  if (leitura === null) {
    return (
      <>
        {migalhas}
        <h1 className="t-titulo-2" tabIndex={-1}>Modelo de tarefas</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o modelo"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const lido = leitura.lido;
  const m = lido?.modelo;
  if (!lido || !m) notFound();
  const variaveis = [...new Set(m.itens.flatMap((i) => i.variaveis))].sort();
  return (
    <>
      {migalhas}
      <h1 className="t-titulo-2" tabIndex={-1}>{m.nome}</h1>
      {m.itens.length > 0 ? (
        <p className="t-corpo-m">{`Usado por: ${m.itens.map((i) => i.nome).join(', ')}.`}</p>
      ) : <p className="t-corpo-m">Nenhum item usa este modelo ainda.</p>}
      <FormularioDoModelo
        key={m.atualizado_em}
        modelo={{
          id: m.id, nome: m.nome, descricao: m.descricao, ativo: m.ativo, atualizadoEm: m.atualizado_em,
          tarefas: m.etapas.map((e) => ({
            chave: `t${e.id}`, id: e.id, etapa: e.ordem, titulo: e.titulo, descricao: e.descricao ?? '', grupoId: e.grupo_id,
            condicao: (e.condicao ?? []).map((c) => ({ variavel: c.variavel, operador: c.operador, valor: c.valor })),
          })),
        }}
        grupos={lido.grupos.filter((g) => g.finalidade === 'atendimento').map((g) => ({ id: g.id, nome: g.nome }))}
        variaveis={variaveis} volta={volta}
      />
    </>
  );
}
