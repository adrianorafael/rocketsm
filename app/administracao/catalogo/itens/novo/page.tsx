/**
 * TELA-210 `/administracao/catalogo/itens/novo` (spec 0032, RF-CA06): criar
 * item. O item nasce não publicado. Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoItem } from '@/components/administracao/catalogo/formulario-do-item';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../../_sessao';
import { lerItemDaTela } from '../../_leitura';
import { opcoesDoItem } from '../_opcoes';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Novo item | Administração | FeedSM' };
}

export default async function NovoItem() {
  const sessao = await sessaoDaAdministracao();
  const lido = (await lerItemDaTela(sessao, null))?.lido ?? null;
  const volta = rota('administracao.catalogo.item.novo');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Catálogo', href: rota('administracao.catalogo') }, { rotulo: 'Novo item' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Novo item</h1>
      {lido ? <FormularioDoItem item={null} {...opcoesDoItem(lido)} volta={volta} /> : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
