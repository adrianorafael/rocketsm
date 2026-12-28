/**
 * Tabela e detalhe da TELA-235 (spec 0034, entrega B, seção 18). Cada linha
 * abre o detalhe pelo endereço (`?evento=` com a âncora `#detalhe-do-evento`,
 * que leva o detalhe à vista abaixo da lista), num link na coluna "Quando":
 * Tab vai de link em link, Enter abre (as setas não percorrem as linhas,
 * como na TELA-202, divergência 6 da spec 0021). O detalhe mostra antes e
 * depois lado a lado, só os campos que mudaram primeiro, com a carga já
 * mascarada pelo banco. Nenhuma ação de editar, apagar ou exportar. Os
 * links não fazem pré-busca: a leitura da página grava o acesso.
 */
import Link from 'next/link';
import type { EventoDaTrilha, LinhaDaTrilha } from '@/lib/dados/auditoria';
import { rotuloDoAutor, rotuloDoCanal, rotuloDoEvento, valorDoCampo } from '@/lib/dominio/auditoria/trilha';
import { dataHoraDaTela } from '@/lib/dominio/notificacoes/telas';
import { BotaoLink } from '@/components/ui/botao';
import { Selo } from '@/components/ui/selo';

export function TabelaDaTrilha({ linhas, endereco, aberto }: {
  linhas: readonly LinhaDaTrilha[]; endereco: (l: LinhaDaTrilha) => string; aberto: number | null;
}) {
  return (
    <div className="cartao overflow-x-auto" tabIndex={0} role="region" aria-label="Trilha de auditoria">
      <table className="tabela-adm">
        <caption className="visualmente-oculto">Eventos da trilha, do mais recente para o mais antigo</caption>
        <thead>
          <tr>
            <th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">Evento</th>
            <th scope="col">Alvo</th><th scope="col">Canal</th><th scope="col">IP</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.id} aria-current={l.id === aberto ? 'true' : undefined}>
              <td data-rotulo="Quando">
                <Link href={`${endereco(l)}#detalhe-do-evento`} prefetch={false} className="link inline-flex items-center min-h-(--layout-alvo-toque-minimo)">{dataHoraDaTela(l.criado_em)}</Link>
              </td>
              <td data-rotulo="Quem">{rotuloDoAutor(l.autor, l.ator_tipo)}</td>
              <td data-rotulo="Evento">
                {rotuloDoEvento(l)}
                {l.demonstracao ? <> <Selo tom="informacao" icone="info">Demonstração</Selo></> : null}
              </td>
              <td data-rotulo="Alvo">{l.alvo ?? ''}</td>
              <td data-rotulo="Canal">{rotuloDoCanal(l.canal)}</td>
              <td data-rotulo="IP" className="font-mono">{l.ip ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function chaves(e: EventoDaTrilha): string[] {
  const todas = new Set<string>([
    ...Object.keys((e.antes ?? {}) as Record<string, unknown>), ...Object.keys((e.depois ?? {}) as Record<string, unknown>),
  ]);
  const mudaram = e.campos.filter((c) => todas.has(c));
  return [...mudaram, ...[...todas].filter((c) => !mudaram.includes(c)).sort()];
}

/** O detalhe do evento aberto; `null` vira "não encontrado". */
export function DetalheDoEvento({ evento, fechar }: { evento: EventoDaTrilha | null; fechar: string }) {
  if (!evento) {
    return (
      <section id="detalhe-do-evento" className="cartao cartao-p flex flex-col gap-3 2xl:sticky 2xl:top-4 2xl:self-start" aria-labelledby="detalhe-titulo">
        <h2 id="detalhe-titulo" className="t-titulo-3">Evento não encontrado</h2>
        <p className="t-corpo-m">O evento não existe ou você não tem acesso a ele.</p>
        <div><BotaoLink tipo="terciario" prefetch={false} href={fechar}>Fechar detalhe</BotaoLink></div>
      </section>
    );
  }
  const antes = (evento.antes ?? {}) as Record<string, unknown>;
  const depois = (evento.depois ?? {}) as Record<string, unknown>;
  const mascarado = depois.lgpd === 'mascarado' || antes.lgpd === 'mascarado';
  const lista = chaves(evento);
  return (
    <section id="detalhe-do-evento" className="cartao cartao-p flex flex-col gap-3 2xl:sticky 2xl:top-4 2xl:self-start" aria-labelledby="detalhe-titulo">
      <h2 id="detalhe-titulo" className="t-titulo-3">{rotuloDoEvento(evento)}</h2>
      <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 t-corpo-m">
        <dt>Quando</dt><dd>{dataHoraDaTela(evento.criado_em)}</dd>
        <dt>Quem</dt><dd>{rotuloDoAutor(evento.autor, evento.ator_tipo)}</dd>
        <dt>Alvo</dt><dd>{evento.alvo ?? ''}</dd>
        <dt>Canal</dt><dd>{rotuloDoCanal(evento.canal)}</dd>
        <dt>IP</dt><dd className="font-mono">{evento.ip ?? ''}</dd>
      </dl>
      {mascarado ? <p className="t-corpo-m">O conteúdo foi ocultado pela política de privacidade (LGPD).</p> : null}
      {!mascarado && lista.length > 0 ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Antes e depois">
          <table className="tabela-adm">
            <caption className="visualmente-oculto">Campos do evento, antes e depois</caption>
            <thead><tr><th scope="col">Campo</th><th scope="col">Antes</th><th scope="col">Depois</th></tr></thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c}>
                  <th scope="row">{c}{evento.campos.includes(c) ? <> <Selo tom="alerta" icone="circle-dot">Mudou</Selo></> : null}</th>
                  <td data-rotulo="Antes" className="font-mono break-all">{valorDoCampo(antes[c])}</td>
                  <td data-rotulo="Depois" className="font-mono break-all">{valorDoCampo(depois[c])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div><BotaoLink tipo="terciario" prefetch={false} href={fechar}>Fechar detalhe</BotaoLink></div>
    </section>
  );
}
