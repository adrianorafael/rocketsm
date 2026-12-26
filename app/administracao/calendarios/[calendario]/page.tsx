/**
 * TELA-220 `/administracao/calendarios/[calendario]` (spec 0033, RF-PS09 a
 * RF-PS11): editar o calendário. Id fora do número ou calendário que não
 * existe dão `notFound()`. Guarda antes de ler `params`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FormularioDeCalendario } from '@/components/administracao/sla/formulario-de-calendario';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { fusosDoRuntime, idDaRota, lerSlaDaTela } from '../../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Calendário | Administração | FeedSM' };
}

export default async function Calendario({ params }: { params: Promise<{ calendario: string }> }) {
  const sessao = await sessaoDaAdministracao();
  const id = idDaRota((await params).calendario);
  if (id === null) notFound();
  const sla = await lerSlaDaTela(sessao);
  const volta = rota('administracao.calendario', { calendario: String(id) });
  const migalhas = <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'SLA e calendários', href: rota('administracao.sla') }, { rotulo: 'Calendário' }]} />;
  if (!sla) {
    return (
      <>
        {migalhas}
        <h1 className="t-titulo-2" tabIndex={-1}>Calendário</h1>
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o SLA"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      </>
    );
  }
  const c = sla.calendarios.find((x) => x.id === id);
  if (!c) notFound();
  return (
    <>
      {migalhas}
      <h1 className="t-titulo-2" tabIndex={-1}>{c.nome}</h1>
      {c.definicoes_ativas > 0 ? <p className="t-corpo-m">{`Usado por ${c.definicoes_ativas} ${c.definicoes_ativas === 1 ? 'definição ativa' : 'definições ativas'}: não pode ser desativado.`}</p> : null}
      <FormularioDeCalendario
        calendario={{
          id: c.id, atualizadoEm: c.atualizado_em, nome: c.nome, fuso: c.fuso, vinteQuatroSete: c.vinte_quatro_sete, ativo: c.ativo,
          horarios: c.horarios.map((h) => ({ diaSemana: h.dia_semana, inicio: h.inicio, fim: h.fim })), feriados: c.feriados,
          relogiosEmCurso: c.relogios_em_curso,
        }}
        fusos={fusosDoRuntime()} fusoPadrao={sla.fuso_padrao} volta={volta} voltaDoSalvar={rota('administracao.sla')}
      />
    </>
  );
}
