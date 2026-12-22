/**
 * TELA-022 e 111: minhas aprovações (spec 0028, RF-RA01 a RA11). Abas e
 * página na query string; o GET só lê. Vazio não é erro nem 403.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { ListaDeAprovacoes, type CartaoDeAprovacao } from '@/components/aprovacoes/lista';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import {
  ABAS_DE_APROVACAO, abaDe, numeroDeAprovacao, ROTULOS_DAS_ABAS, ROTULOS_DOS_ESTADOS, rotuloDoRisco, textoDoNivel,
  VAZIOS_DAS_ABAS, venceu, type ResumoDaAprovacao,
} from '@/lib/dominio/aprovacoes/central';
import { dataEHoraNoFuso, dataNoFuso } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { sessaoDasAprovacoes } from './_sessao';

type Parametros = { searchParams: Promise<{ aba?: string; cursor?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDasAprovacoes();
  return { title: 'Aprovações' };
}

function cartao(a: ResumoDaAprovacao, fuso: string | null, agora: Date): CartaoDeAprovacao {
  const prazo = dataEHoraNoFuso(a.prazoEm, fuso);
  const fatos: [string, string][] = [['Solicitante', a.solicitante ?? 'Não informado']];
  if (a.tipo === 'item_requisicao') fatos.push(['Beneficiário', a.beneficiario ?? 'Não informado']);
  const risco = rotuloDoRisco(a.risco);
  if (risco !== null) fatos.push(['Risco', risco]);
  const inicio = dataEHoraNoFuso(a.janelaInicio, fuso);
  const fim = dataEHoraNoFuso(a.janelaFim, fuso);
  if (inicio !== null && fim !== null) fatos.push(['Janela', `${inicio} a ${fim}`]);
  for (const r of a.respostas) if (r.valor !== null) fatos.push([r.rotulo, r.valor]);
  return {
    numero: a.numero,
    registro: a.registro,
    tipo: a.tipo,
    titulo: a.titulo,
    nivel: textoDoNivel(a.nivel, a.niveisTotal),
    pendente: a.estado === 'pendente',
    estado: ROTULOS_DOS_ESTADOS[a.estado],
    decididaEm: dataNoFuso(a.decididoEm, fuso),
    prazo: a.estado !== 'pendente' || prazo === null ? null : venceu(a.prazoEm, agora) ? `Venceu em ${prazo}` : `Decidir até ${prazo}`,
    vencida: a.estado === 'pendente' && venceu(a.prazoEm, agora),
    delegadaPor: a.delegadaPor,
    solicitante: a.solicitante,
    exigeJustificativa: a.exigeJustificativa,
    fatos,
  };
}

export default async function MinhasAprovacoes({ searchParams }: Parametros) {
  const { contexto, fuso } = await sessaoDasAprovacoes();
  const p = await searchParams;
  const aba = abaDe(p.aba);
  const cursor = numeroDeAprovacao(p.cursor);
  const [pagina, delegacoes] = await Promise.all([
    contexto.dados.aprovacoes.listar(aba, cursor),
    contexto.dados.aprovacoes.lerDelegacoes(),
  ]);
  const base = rota('aprovacoes');
  const agora = contexto.agora();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="t-titulo-2" tabIndex={-1}>Aprovações</h1>
      <nav aria-label="Situação das aprovações">
        <ul className="abas">
          {ABAS_DE_APROVACAO.map((x) => (
            <li key={x}>
              <Link className="aba" href={x === 'pendentes' ? base : `${base}?aba=${x}`} aria-current={x === aba ? 'page' : undefined}>
                {ROTULOS_DAS_ABAS[x]} <span className="contador">{pagina.contagem[x]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {pagina.itens.length === 0 ? (
        <EstadoVazio icone="circle-check" titulo={VAZIOS_DAS_ABAS[aba]} />
      ) : (
        <>
          {aba !== 'decididas' ? (
            <p className="t-legenda text-texto-secundario" id="atalhos-das-aprovacoes">
              Com o foco na lista: J vai à próxima, K à anterior, A aprova (pede confirmação), R rejeita e Enter abre.
            </p>
          ) : null}
          <ListaDeAprovacoes itens={pagina.itens.map((a) => cartao(a, fuso, agora))} />
        </>
      )}
      {pagina.proximo !== null ? (
        <p><Link className="link-texto" href={`${base}?${new URLSearchParams({ aba, cursor: pagina.proximo })}`}>Próxima página</Link></p>
      ) : null}
      {delegacoes.concedida.length + delegacoes.recebida.length > 0 ? (
        <section aria-labelledby="delegacao" className="cartao cartao-p flex flex-col gap-2">
          <h2 id="delegacao" className="t-titulo-4">Delegação</h2>
          {delegacoes.concedida.map((d) => (
            <p key={`c-${d.pessoa}-${d.fimEm}`} className="t-corpo-m">{`${d.pessoa} pode decidir por você até ${dataEHoraNoFuso(d.fimEm, fuso)}.`}</p>
          ))}
          {delegacoes.recebida.map((d) => (
            <p key={`r-${d.pessoa}-${d.fimEm}`} className="t-corpo-m">{`Você pode decidir por ${d.pessoa} até ${dataEHoraNoFuso(d.fimEm, fuso)}.`}</p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
