/**
 * TELA-207 `/administracao/grupos/novo` (spec 0031, RF-M05): só o cartão
 * "Dados"; membros e acessos aparecem depois de criar. Guarda antes de
 * tudo (C5); sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoGrupo } from '@/components/administracao/estrutura/formulario-do-grupo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerListaDeGrupos, paisPossiveis } from '../_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Novo grupo | Administração | FeedSM' };
}

export default async function NovoGrupo() {
  const sessao = await sessaoDaAdministracao();
  const grupos = await lerListaDeGrupos(sessao);
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Grupos', href: rota('administracao.grupos') }, { rotulo: 'Novo grupo' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Novo grupo</h1>
      {!grupos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os grupos"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={rota('administracao.grupos.novo')}>Tentar de novo</BotaoLink>} />
      ) : <FormularioDoGrupo grupo={null} pais={paisPossiveis(grupos, null, null)} />}
    </>
  );
}
