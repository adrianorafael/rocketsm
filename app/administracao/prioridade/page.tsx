/**
 * TELA-221 `/administracao/prioridade` (spec 0033, RF-PS12): a matriz de
 * prioridade e o histórico com autor e data, pelas RPCs da spec 0013.
 * Guarda antes de tudo; sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import { MatrizDePrioridade } from '@/components/administracao/processo/matriz-de-prioridade';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { lerMatrizPrioridade } from '@/lib/casos-de-uso/administracao/configuracao';
import { dataEHoraNoFuso } from '@/lib/dominio/administracao/datas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Matriz de prioridade | Administração | FeedSM' };
}

const FUSO = 'America/Sao_Paulo';

export default async function Prioridade() {
  const sessao = await sessaoDaAdministracao();
  const matriz = await lerComFalha(sessao, 'administracao.matriz_falhou', () => lerMatrizPrioridade(sessao.contexto));
  const volta = rota('administracao.prioridade');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Matriz de prioridade' }]} />
      <h1 className="t-titulo-2" tabIndex={-1}>Matriz de prioridade</h1>
      {matriz ? (
        <>
          <MatrizDePrioridade celulas={matriz.celulas} hash={matriz.hash} volta={volta} />
          <section className="flex flex-col gap-3" aria-labelledby="historico">
            <h2 id="historico" className="t-titulo-4">Histórico</h2>
            {matriz.versoes.length === 0 ? <p className="t-corpo-m">Nenhuma alteração gravada.</p> : (
              <ul className="flex flex-col gap-2">
                {matriz.versoes.map((v) => (
                  <li key={v.versao} className="cartao cartao-p t-corpo-m">
                    {`Versão ${v.versao}, ${dataEHoraNoFuso(new Date(v.criado_em), FUSO) ?? v.criado_em}, por ${v.autor ?? 'sistema'}`}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar a matriz"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      )}
    </>
  );
}
