/**
 * TELA-215 `/administracao/portais/novo` (spec 0032, RF-CA21): criar portal.
 * O primeiro portal já nasce padrão. Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDoPortal } from '@/components/administracao/catalogo/formulario-do-portal';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerPortaisDaTela } from '../../catalogo/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Novo portal | Administração | FeedSM' };
}

export default async function NovoPortal() {
  const sessao = await sessaoDaAdministracao();
  const lido = (await lerPortaisDaTela(sessao, null))?.lido ?? null;
  const volta = rota('administracao.portais.novo');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Portais', href: rota('administracao.portais') }, { rotulo: 'Novo portal' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Novo portal</h1>
      {lido ? (
        <FormularioDoPortal portal={null} grupos={lido.grupos.map((g) => ({ id: g.id, nome: g.nome }))}
          primeiro={!lido.portais.some((p) => p.padrao)} volta={volta} />
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
