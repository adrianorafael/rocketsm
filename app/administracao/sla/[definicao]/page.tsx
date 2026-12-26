/**
 * TELA-219 `/administracao/sla/[definicao]` (spec 0033, RF-PS06 a RF-PS08):
 * editar a definição. O id precisa ser número e a definição precisa estar
 * entre as vigentes (a substituída não abre): os dois dão `notFound()`.
 * Guarda antes de ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FormularioDeDefinicao } from '@/components/administracao/sla/formulario-de-definicao';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { calendarioDaTela, definicaoDaTela, idDaRota, lerSlaDaTela } from '../_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Definição de SLA | Administração | FeedSM' };
}

export default async function Definicao({ params }: { params: Promise<{ definicao: string }> }) {
  const sessao = await sessaoDaAdministracao();
  const id = idDaRota((await params).definicao);
  if (id === null) notFound();
  const sla = await lerSlaDaTela(sessao);
  const volta = rota('administracao.sla.definicao', { definicao: String(id) });
  const migalhas = <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'SLA e calendários', href: rota('administracao.sla') }, { rotulo: 'Definição' }]} />;
  if (!sla) {
    return (
      <>
        {migalhas}
        <h1 className="t-titulo-2" tabIndex={-1}>Definição de SLA</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o SLA"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const lida = sla.definicoes.find((d) => d.id === id);
  if (!lida) notFound();
  return (
    <>
      {migalhas}
      <h1 className="t-titulo-2" tabIndex={-1}>{lida.nome}</h1>
      <FormularioDeDefinicao
        definicao={definicaoDaTela(lida)} calendarios={sla.calendarios.map(calendarioDaTela)}
        agora={new Date().toISOString()} volta={volta} voltaDoSalvar={rota('administracao.sla')}
      />
    </>
  );
}
