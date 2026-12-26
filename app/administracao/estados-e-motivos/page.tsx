/**
 * TELA-222 `/administracao/estados-e-motivos` (spec 0033, RF-PS13): abas
 * por tipo com os estados só em leitura (nome técnico e rótulo) e os
 * motivos de espera, pelas RPCs da spec 0013. Guarda antes de
 * `searchParams`; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { MotivosDeEspera } from '@/components/administracao/processo/motivos-de-espera';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { lerEstadosEMotivos } from '@/lib/casos-de-uso/administracao/configuracao';
import { comParametro, rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Estados e motivos | Administração | FeedSM' };
}

const ROTULOS_DOS_TIPOS: Record<string, string> = {
  incidente: 'Incidente', requisicao: 'Requisição', item_requisicao: 'Item de requisição', tarefa_catalogo: 'Tarefa do catálogo',
  tarefa_incidente: 'Tarefa de incidente', problema: 'Problema', tarefa_problema: 'Tarefa de problema', mudanca: 'Mudança',
  tarefa_mudanca: 'Tarefa de mudança', aprovacao: 'Aprovação',
};

export default async function EstadosEMotivos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const pedida = (await searchParams).aba;
  const lidos = await lerComFalha(sessao, 'administracao.estados_falhou', () => lerEstadosEMotivos(sessao.contexto));
  const caminho = rota('administracao.estados-e-motivos');
  const tipos = lidos ? [...new Set(lidos.estados.map((e) => e.tipo))] : [];
  const aba = typeof pedida === 'string' && tipos.includes(pedida) ? pedida : tipos[0] ?? '';
  const volta = aba ? comParametro(caminho, 'aba', aba) : caminho;
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Estados e motivos' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Estados e motivos</h1>
      {!lidos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os estados"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <>
          <nav className="abas" aria-label="Tipos de registro">
            {tipos.map((t) => (
              <Link key={t} className="aba" href={comParametro(caminho, 'aba', t)} aria-current={t === aba ? 'page' : undefined}>
                {ROTULOS_DOS_TIPOS[t] ?? t}
              </Link>
            ))}
          </nav>
          <section className="flex flex-col gap-3" aria-labelledby="estados">
            <h2 id="estados" className="t-titulo-4">{`Estados de ${(ROTULOS_DOS_TIPOS[aba] ?? aba).toLowerCase()}`}</h2>
            <p className="t-corpo-m">Os rótulos aparecem em leitura: a edição entra quando as telas passarem a lê-los do banco.</p>
            <table className="tabela-adm">
              <caption className="visualmente-oculto">{`Estados de ${ROTULOS_DOS_TIPOS[aba] ?? aba}`}</caption>
              <thead><tr><th scope="col">Nome técnico</th><th scope="col">Rótulo</th><th scope="col">Final</th></tr></thead>
              <tbody>
                {lidos.estados.filter((e) => e.tipo === aba).sort((a, b) => a.ordem - b.ordem).map((e) => (
                  <tr key={e.estado}>
                    <td><span className="rotulo-celula">Nome técnico:</span><code>{e.estado}</code></td>
                    <td><span className="rotulo-celula">Rótulo:</span>{e.rotulo}</td>
                    <td><span className="rotulo-celula">Final:</span>{e.terminal ? 'Sim' : 'Não'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <MotivosDeEspera
            volta={volta}
            motivos={lidos.motivos_espera.map((m) => ({ codigo: m.codigo, rotulo: m.rotulo, pausaSla: m.pausa_sla, ativo: m.ativo, atualizadoEm: m.atualizado_em }))}
          />
        </>
      )}
    </>
  );
}
