/**
 * TELA-042: uma aprovação (spec 0028, RF-RA12 a RA14). Abrir nunca decide: o
 * GET só lê pela função de forma fixa; a decisão é Server Action. Fora do
 * alcance é 404, o mesmo do número que não existe.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Decidir } from '@/components/aprovacoes/decidir';
import { NotaFormatada } from '@/components/portal/conteudo-do-artigo';
import { Faixa } from '@/components/ui/faixa';
import {
  numeroDeAprovacao, ROTULOS_DOS_ESTADOS, rotuloDoRisco, TEXTOS_DO_CANCELAMENTO, textoDaDecisaoAnterior, textoDoNivel,
  venceu,
} from '@/lib/dominio/aprovacoes/central';
import { dataEHoraNoFuso } from '@/lib/dominio/portal/apresentacao';
import { rota } from '@/lib/rotas';
import { sessaoDasAprovacoes } from '../_sessao';

type Parametros = { params: Promise<{ numero: string }> };

async function lerPagina(params: Parametros['params']) {
  const s = await sessaoDasAprovacoes();
  const numero = numeroDeAprovacao((await params).numero);
  const a = numero === null ? null : await s.contexto.dados.aprovacoes.ler(numero);
  if (!a) notFound();
  return { ...s, a };
}

export async function generateMetadata({ params }: Parametros): Promise<Metadata> {
  const { a } = await lerPagina(params);
  return { title: `Aprovação ${a.numero}` };
}

function Bloco({ titulo, texto }: { titulo: string; texto: string | null }) {
  return texto ? (
    <section className="flex flex-col gap-1">
      <h2 className="t-titulo-4">{titulo}</h2>
      <p className="t-corpo-m whitespace-pre-wrap">{texto}</p>
    </section>
  ) : null;
}

export default async function UmaAprovacao({ params }: Parametros) {
  const { a, fuso, contexto } = await lerPagina(params);
  const quando = (iso: string | null) => dataEHoraNoFuso(iso, fuso);
  const fatos: [string, string | null][] = [
    ['Registro', a.registro],
    ['Nível', textoDoNivel(a.nivel, a.niveisTotal)],
    ['Solicitante', a.solicitante],
    ['Beneficiário', a.beneficiario],
    ['Pedido em', quando(a.criadoEm)],
    [venceu(a.prazoEm, contexto.agora()) && a.estado === 'pendente' ? 'Venceu em' : 'Decidir até', a.estado === 'pendente' ? quando(a.prazoEm) : null],
    ['Delegada por', a.delegadaPor],
    ['Risco', rotuloDoRisco(a.risco)],
    ['Janela', a.janelaInicio && a.janelaFim ? `${quando(a.janelaInicio)} a ${quando(a.janelaFim)}` : null],
  ];
  return (
    <div className="flex flex-col gap-6 coluna-leitura">
      <p><Link className="link-texto" href={rota('aprovacoes')}>Aprovações</Link></p>
      <h1 className="t-titulo-2" tabIndex={-1}>{`${a.numero}: ${a.titulo}`}</h1>
      <p className="t-corpo-m text-texto-secundario">Abrir esta página não decide nada: a decisão só vale quando você confirma.</p>
      <dl className="definicoes">
        {fatos.filter((f): f is [string, string] => f[1] !== null).map(([rotulo, valor]) => (
          <div key={rotulo} className="contents"><dt>{rotulo}</dt><dd>{valor}</dd></div>
        ))}
      </dl>
      {a.respostas.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="t-titulo-4">Respostas do formulário</h2>
          <dl className="definicoes">
            {a.respostas.map((r, i) => (
              <div key={`${r.rotulo}-${i}`} className="contents"><dt>{r.rotulo}</dt><dd>{r.valor ?? 'Não respondido'}</dd></div>
            ))}
          </dl>
        </section>
      ) : null}
      {a.mudanca ? (
        <>
          <Bloco titulo="Descrição" texto={a.mudanca.descricao} />
          <Bloco titulo="Justificativa" texto={a.mudanca.justificativa} />
          <Bloco titulo="Plano de implementação" texto={a.mudanca.planoImplementacao} />
          <Bloco titulo="Plano de teste" texto={a.mudanca.planoTeste} />
          <Bloco titulo="Plano de reversão" texto={a.mudanca.planoReversao} />
        </>
      ) : null}
      {a.notas.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="t-titulo-4">Notas públicas</h2>
          <ul className="flex flex-col gap-2">
            {a.notas.map((n, i) => (
              <li key={i} className="cartao cartao-p flex flex-col gap-1">
                <span className="t-legenda text-texto-secundario">{`${n.autor ?? 'Sistema'}, ${quando(n.em)}`}</span>
                {n.formato === 'markdown_nota' ? (
                  <div className="corpo-nota corpo-nota--formatado"><NotaFormatada texto={n.corpo} /></div>
                ) : (
                  <span className="t-corpo-m whitespace-pre-wrap">{n.corpo}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {a.historico.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h2 className="t-titulo-4">Outras aprovações do registro</h2>
          <ul className="flex flex-col gap-2">
            {a.historico.map((h) => (
              <li key={h.numero} className="t-corpo-m">
                {`${h.numero}, ${textoDoNivel(h.nivel, null)}: ${h.aprovador ?? 'Pessoa não encontrada'}${h.delegadoDe ? ` (em delegação de ${h.delegadoDe})` : ''}, ${ROTULOS_DOS_ESTADOS[h.estado]}${h.decididoEm ? ` em ${quando(h.decididoEm)}` : ''}.`}
                {h.comentario ? <span className="block text-texto-secundario">{h.comentario}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {a.estado === 'cancelada' ? (
        <Faixa tom="informacao">{`Esta aprovação foi cancelada. ${TEXTOS_DO_CANCELAMENTO[a.motivoDoCancelamento ?? 'outro']}`}</Faixa>
      ) : a.decisao ? (
        <div className="flex flex-col gap-2">
          <Faixa tom="informacao">{textoDaDecisaoAnterior(quando(a.decididoEm), a.decisao.minha ? 'você' : a.decisao.por)}</Faixa>
          <p className="t-corpo-m">{`Decisão: ${ROTULOS_DOS_ESTADOS[a.estado]}.`}</p>
          {a.decisao.comentario ? <p className="t-corpo-m text-texto-secundario whitespace-pre-wrap">{a.decisao.comentario}</p> : null}
        </div>
      ) : a.podeDecidir ? (
        <Decidir numero={a.numero} solicitante={a.solicitante} exigeJustificativa={a.exigeJustificativa} />
      ) : (
        <Faixa tom="informacao">Esta aprovação ainda não espera a sua decisão.</Faixa>
      )}
    </div>
  );
}
