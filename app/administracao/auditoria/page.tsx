/**
 * TELA-235 Trilha de auditoria (spec 0034, entrega B, seção 18). Só o
 * administrador nesta entrega (o auditor é a PEND-633 e a exportação, a
 * PEND-634). Filtros por GET, lista paginada por cursor com "Anterior" pela
 * pilha de cursores no endereço, e o detalhe por `?evento=`, abaixo da lista
 * e, a partir de 1536 px, ao lado. A leitura passa por
 * `ler_trilha_de_auditoria` e `ler_evento_de_auditoria`, que aplicam o
 * predicado, a máscara e o registro de acesso: filtrar por pessoa ou abrir
 * registro sensível fica gravado a cada leitura; por isso todo link para a
 * própria página leva `prefetch={false}` (uma pré-busca seria um acesso que
 * ninguém fez). Guarda antes de `searchParams`.
 */
import type { Metadata } from 'next';
import { DetalheDoEvento, TabelaDaTrilha } from '@/components/administracao/auditoria/tabela-da-trilha';
import { FiltrosDaTrilha } from '@/components/administracao/auditoria/filtros-da-trilha';
import { BotaoLink } from '@/components/ui/botao';
import { Migalhas } from '@/components/ui/migalhas';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { lerEventoDaTrilha, lerPaginaDaTrilha } from '@/lib/casos-de-uso/administracao/auditoria';
import { enderecoDaTrilha, lerBuscaDaTrilha } from '@/lib/dominio/auditoria/trilha';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Auditoria | Administração | FeedSM' };
}

export default async function Auditoria({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const busca = lerBuscaDaTrilha(await searchParams, new Date());
  const caminho = rota('administracao.auditoria');
  const [pagina, evento] = await Promise.all([
    lerComFalha(sessao, 'administracao.trilha_falhou', () => lerPaginaDaTrilha(sessao.contexto, busca)),
    busca.evento
      // Embrulhado para separar a falha (null) do evento que não se vê ({ e: null }).
      ? lerComFalha(sessao, 'administracao.evento_falhou', async () => {
        const r = await lerEventoDaTrilha(sessao.contexto, busca.evento!.id, busca.evento!.criadoEm);
        return r.ok ? { ok: true as const, valor: { e: r.valor } } : r;
      })
      : Promise.resolve(undefined),
  ]);
  const filtrado = busca.pessoa !== null || busca.numero !== null || busca.tipo !== null || busca.demo;
  const semEvento = { evento: null };
  const atual = enderecoDaTrilha(caminho, busca, semEvento);
  const detalhe = evento === undefined ? null : evento === null ? (
    <Faixa tom="critico" viva={false}>Não foi possível carregar o evento. Tente de novo.</Faixa>
  ) : <DetalheDoEvento evento={evento.e} fechar={atual} />;
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Auditoria' }]} />
      <header className="flex flex-col gap-1">
        <h1 className="t-titulo-2" tabIndex={-1}>Auditoria</h1>
        <p className="t-corpo-m text-texto-secundario">Quem fez o quê, quando e por onde. A trilha só pode ser lida: nada aqui se edita ou se apaga.</p>
      </header>
      {busca.erro ? <Faixa tom="alerta" viva={false}>{`${busca.erro} Mostrando os últimos 7 dias.`}</Faixa> : null}
      {busca.pessoa ? <p className="t-corpo-m">Filtrar por pessoa fica registrado como acesso a dado pessoal.</p> : null}
      <FiltrosDaTrilha busca={busca} caminho={caminho} filtrado={filtrado} />
      <div className={`grid gap-4 ${detalhe ? '2xl:grid-cols-[minmax(0,1fr)_32rem]' : ''}`}>
        <div className="flex flex-col gap-3 min-w-0">
          {!pagina ? (
            <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar a trilha"
              texto="A conexão com o servidor falhou." acao={<BotaoLink icone="refresh-cw" prefetch={false} href={atual}>Tentar de novo</BotaoLink>} />
          ) : pagina.linhas.length === 0 ? (
            <EstadoVazio icone="inbox" titulo={filtrado ? 'Nenhum evento com esses filtros' : 'Nenhum evento no período'}
              texto={filtrado ? 'Mude os filtros ou o período.' : 'Escolha outro período.'} />
          ) : (
            <>
              <p className="t-corpo-m" aria-live="polite">
                {pagina.total_limitado ? 'Mais de 1.000 eventos. Use os filtros para encontrar o que procura.' : `${pagina.total} ${pagina.total === 1 ? 'evento' : 'eventos'} no período.`}
              </p>
              <TabelaDaTrilha
                linhas={pagina.linhas} aberto={busca.evento?.id ?? null}
                endereco={(l) => enderecoDaTrilha(caminho, busca, { evento: { id: l.id, criado_em: l.criado_em } })}
              />
              <nav className="paginacao justify-between" aria-label="Páginas da trilha">
                {busca.pilha.length > 0 ? (
                  <BotaoLink tipo="terciario" icone="chevron-left" prefetch={false} href={enderecoDaTrilha(caminho, busca, { pilha: busca.pilha.slice(0, -1), evento: null })}>Anterior</BotaoLink>
                ) : <span />}
                {pagina.proximo ? (
                  <BotaoLink tipo="terciario" prefetch={false} href={enderecoDaTrilha(caminho, busca, { pilha: [...busca.pilha, pagina.proximo], evento: null })}>Próxima</BotaoLink>
                ) : null}
              </nav>
            </>
          )}
        </div>
        {detalhe}
      </div>
    </>
  );
}
