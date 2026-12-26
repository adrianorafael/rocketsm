/**
 * TELA-213 `/administracao/modelos-de-tarefas/novo` (spec 0032, RF-CA19):
 * criar modelo. Sem item ligado, a condição só lista o que for digitado
 * depois de ligar um item; o banco confere. Guarda antes de tudo; sem
 * `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoModelo } from '@/components/administracao/catalogo/formulario-do-modelo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerModelosDaTela } from '../../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Novo modelo de tarefas | Administração | FeedSM' };
}

export default async function NovoModelo() {
  const sessao = await sessaoDaAdministracao();
  const lido = (await lerModelosDaTela(sessao, null))?.lido ?? null;
  const volta = rota('administracao.modelos.novo');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Modelos de tarefas', href: rota('administracao.modelos') }, { rotulo: 'Novo modelo' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Novo modelo de tarefas</h1>
      {lido ? (
        <FormularioDoModelo modelo={null} variaveis={[]} volta={volta}
          grupos={lido.grupos.filter((g) => g.finalidade === 'atendimento').map((g) => ({ id: g.id, nome: g.nome }))} />
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
