/**
 * TELA-220 `/administracao/calendarios/novo` (spec 0033, RF-PS09): novo
 * calendário, com o fuso padrão da instalação. Guarda antes de tudo; sem
 * `loading.tsx`.
 */
import type { Metadata } from 'next';
import { FormularioDeCalendario } from '@/components/administracao/sla/formulario-de-calendario';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { fusosDoRuntime, lerSlaDaTela } from '../../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Novo calendário | Administração | FeedSM' };
}

export default async function NovoCalendario() {
  const sessao = await sessaoDaAdministracao();
  const sla = await lerSlaDaTela(sessao);
  const volta = rota('administracao.calendarios.novo');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'SLA e calendários', href: rota('administracao.sla') }, { rotulo: 'Novo calendário' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Novo calendário</h1>
      {sla ? (
        <FormularioDeCalendario calendario={null} fusos={fusosDoRuntime()} fusoPadrao={sla.fuso_padrao} volta={volta} voltaDoSalvar={rota('administracao.sla')} />
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o SLA"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
