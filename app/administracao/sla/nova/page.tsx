/**
 * TELA-219 `/administracao/sla/nova` (spec 0033, RF-PS06): nova definição.
 * Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDeDefinicao } from '@/components/administracao/sla/formulario-de-definicao';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { calendarioDaTela, lerSlaDaTela } from '../_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Nova definição de SLA | Administração | FeedSM' };
}

export default async function NovaDefinicao() {
  const sessao = await sessaoDaAdministracao();
  const sla = await lerSlaDaTela(sessao);
  const volta = rota('administracao.sla.nova');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'SLA e calendários', href: rota('administracao.sla') }, { rotulo: 'Nova definição' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Nova definição de SLA</h1>
      {sla ? (
        <FormularioDeDefinicao
          definicao={null} calendarios={sla.calendarios.map(calendarioDaTela)} agora={new Date().toISOString()}
          volta={volta} voltaDoSalvar={rota('administracao.sla')}
        />
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o SLA"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
