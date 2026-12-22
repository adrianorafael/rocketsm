'use client';
/**
 * Tabela da fila (TELA-101, RF-Q09 e RF-Q12): o número é o único link da
 * linha; abaixo de 768 px cada linha vira cartão com os mesmos dados (a
 * seção C troca o `display`). "Carregar mais 50" acrescenta as linhas
 * seguintes pela leitura por POST `lerMaisDaFila`, sem mover o foco, e
 * anuncia a quantidade numa região viva educada.
 *
 * Tudo o que a tabela desenha chega pronto do servidor (textos do relógio,
 * rótulos, links de ordenação): este módulo não importa valor de módulo com
 * Zod (AGENTS.md).
 */
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { lerMaisDaFila } from '@/app/_acoes/atendimento';
import type { CursorDaFila } from '@/lib/dados/atendimento';
import type { LinhaApresentada } from '@/lib/casos-de-uso/atendimento/fila';
import { Botao } from '@/components/ui/botao';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { Selo } from '@/components/ui/selo';

/** Cabeçalho de coluna: ordenável (com o link e o `aria-sort`) ou não. */
export type Coluna = { rotulo: string; href?: string; aria?: 'ascending' | 'descending' | 'none' };

/** O destino do número de cada linha, montado no servidor por `rota()`. */
export type LinhaDaTabela = LinhaApresentada & { href: string };

const ROTULO_SEM_RESPONSAVEL = 'Sem responsável';
const NAO_DISPONIVEL = 'Não disponível';
const SLA_INDISPONIVEL = 'SLA não disponível para você';

function textoDeCarregados(n: number): string {
  return n === 1 ? '1 registro carregado' : `${n} registros carregados`;
}

function textoDoTotal(mostrando: number, total: number, limitado: boolean): string {
  const de = limitado ? 'mais de 1.000' : total.toLocaleString('pt-BR');
  return `Mostrando ${mostrando.toLocaleString('pt-BR')} de ${de} ${!limitado && total === 1 ? 'registro' : 'registros'}`;
}

function Celula({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <td><span className="rotulo-celula">{rotulo}:</span>{children}</td>;
}

export function TabelaDaFila({ legenda, colunas, linhasIniciais, cursorInicial, total, totalLimitado, fila, grupoId, consulta, hrefs }: {
  legenda: string;
  colunas: readonly Coluna[];
  linhasIniciais: readonly LinhaDaTabela[];
  cursorInicial: CursorDaFila | null;
  total: number;
  totalLimitado: boolean;
  fila: string;
  grupoId: number | null;
  /** A query string da página, sem o `?` (o mesmo parse da página no servidor). */
  consulta: string;
  /** Prefixo da rota de cada tipo, para as linhas carregadas depois (montado por `rota()` no servidor). */
  hrefs: Record<string, string>;
}) {
  const [linhas, setLinhas] = useState<readonly LinhaDaTabela[]>(linhasIniciais);
  const [cursor, setCursor] = useState<CursorDaFila | null>(cursorInicial);
  const [anuncio, setAnuncio] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function carregarMais() {
    if (pendente || cursor === null) return;
    const fd = new FormData();
    fd.set('fila', fila);
    if (grupoId !== null) fd.set('grupoId', String(grupoId));
    fd.set('consulta', consulta);
    fd.set('cursor', JSON.stringify(cursor));
    iniciar(async () => {
      const r = await lerMaisDaFila(fd);
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      setErro(null);
      const novas = r.pagina.linhas.map((l) => ({ ...l, href: `${hrefs[l.tipo] ?? hrefs.registro}/${l.numero}` }));
      setLinhas((atuais) => [...atuais, ...novas]);
      setCursor(r.pagina.cursor);
      setAnuncio(textoDeCarregados(novas.length));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <table className="atd-tabela">
        <caption className="visualmente-oculto">{legenda}</caption>
        <thead>
          <tr>
            {colunas.map((c) => (
              <th key={c.rotulo} scope="col" aria-sort={c.aria}>
                {c.href ? (
                  <Link href={c.href}>
                    {c.rotulo}
                    {c.aria === 'ascending' ? <Icone nome="chevron-up" tamanho={16} /> : c.aria === 'descending' ? <Icone nome="chevron-down" tamanho={16} /> : null}
                  </Link>
                ) : c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id}>
              <td className="numero"><Link href={l.href}>{l.numero}</Link></td>
              <Celula rotulo="Assunto">
                <span className="flex flex-col">
                  <span>{l.titulo}</span>
                  {l.incidenteGrave || l.filhasAbertas > 0 ? (
                    <span className="selos">
                      {l.incidenteGrave ? <Selo tom="critico" icone="triangle-alert">Incidente grave</Selo> : null}
                      {l.filhasAbertas > 0 ? (
                        <Selo tom="neutro" icone="circle-dot">{l.filhasAbertas === 1 ? '1 tarefa aberta' : `${l.filhasAbertas} tarefas abertas`}</Selo>
                      ) : null}
                    </span>
                  ) : null}
                </span>
              </Celula>
              <Celula rotulo="Estado"><EtiquetaEstado codigo={l.estado} /></Celula>
              <Celula rotulo="Prioridade">{l.podeLerInterno ? (l.prioridade ?? 'Sem prioridade') : NAO_DISPONIVEL}</Celula>
              <Celula rotulo="Prazo de SLA">
                {l.relogio ? (
                  <span className={`etiqueta tom-${l.relogio.tom}`}><Icone nome={l.relogio.icone} tamanho={16} />{l.relogio.texto}</span>
                ) : SLA_INDISPONIVEL}
              </Celula>
              <Celula rotulo="Responsável">{l.responsavelNome ?? ROTULO_SEM_RESPONSAVEL}</Celula>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="t-corpo-m text-texto-secundario">{textoDoTotal(linhas.length, total, totalLimitado)}</p>
      <p className="visualmente-oculto" role="status">{anuncio}</p>
      {erro ? <Faixa tom="critico">{erro}</Faixa> : null}
      {cursor !== null ? (
        <div>
          <Botao carregando={pendente} onClick={carregarMais}>Carregar mais 50</Botao>
        </div>
      ) : null}
    </div>
  );
}
