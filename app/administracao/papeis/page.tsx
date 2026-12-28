/**
 * TELA-208 `/administracao/papeis` (spec 0031, RF-M10 e RF-M11): a matriz
 * papel por funcionalidade (constante do código, com o CSV), as pessoas por
 * papel com o link para a lista filtrada, o acesso dos grupos por tipo e a
 * pergunta "Por que esta pessoa vê este registro?". Guarda antes de tudo
 * (C5); sem `loading.tsx`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { ExplicarAcesso } from '@/components/administracao/estrutura/explicar-acesso';
import { ExportarMatriz } from '@/components/administracao/estrutura/exportar-matriz';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { matrizDePermissoes } from '@/lib/casos-de-uso/administracao/consulta';
import { ROTULO_DO_PAPEL } from '@/lib/dominio/administracao/apresentacao';
import { niveisCompletos, ROTULOS_DOS_NIVEIS, ROTULOS_DOS_TIPOS_DE_ACESSO } from '@/lib/dominio/administracao/estrutura-telas';
import { LEGENDA_DA_MATRIZ, ORDEM_DOS_PAPEIS, type Celula } from '@/lib/dominio/administracao/matriz';
import { PAPEIS_GRAVAVEIS, TIPOS_DE_ACESSO } from '@/lib/dominio/administracao/tipos';
import { comParametro, rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../_sessao';
import { lerComFalha } from '../sla/_leitura';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Papéis | Administração | FeedSM' };
}

/** A célula em texto: a letra vira a frase da legenda, com a nota (nenhuma célula só com cor). */
function textoDaCelula(c: Celula): string {
  const base = LEGENDA_DA_MATRIZ[c.permissao];
  const frase = base.charAt(0).toUpperCase() + base.slice(1);
  return c.nota ? `${frase} (${c.nota})` : frase;
}

export default async function Papeis() {
  const sessao = await sessaoDaAdministracao();
  const lido = await lerComFalha(sessao, 'administracao.papeis_falhou', () => matrizDePermissoes(sessao.contexto));
  const volta = rota('administracao.papeis');
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração', href: rota('administracao') }, { rotulo: 'Papéis' }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-titulo-2" tabIndex={-1}>Papéis</h1>
        {lido ? <ExportarMatriz csv={lido.csv} /> : null}
      </div>
      {!lido ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os papéis"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={volta}>Tentar de novo</BotaoLink>} />
      ) : (
        <>
          <section className="flex flex-col gap-3" aria-labelledby="papeis-matriz">
            <h2 id="papeis-matriz" className="t-titulo-4">O que cada papel faz</h2>
            <div className="hidden md:block">
              {/* A região rola sozinha: precisa de foco pelo teclado e de nome (axe, scrollable-region-focusable). */}
              <div className="cartao tabela-fixa" tabIndex={0} role="region" aria-label="Permissões por papel">
                <table className="tabela-adm">
                  <caption className="visualmente-oculto">Permissões por papel e funcionalidade</caption>
                  <thead>
                    <tr>
                      <th scope="col">Funcionalidade</th>
                      {ORDEM_DOS_PAPEIS.map((p) => <th key={p} scope="col">{ROTULO_DO_PAPEL[p]}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {lido.papeis.map((l) => (
                      <tr key={l.funcionalidade}>
                        <th scope="row">{l.funcionalidade}</th>
                        {ORDEM_DOS_PAPEIS.map((p) => <td key={p}>{textoDaCelula(l.papeis[p])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex flex-col gap-3 md:hidden">
              {ORDEM_DOS_PAPEIS.map((p) => (
                <details key={p} className="cartao cartao-p">
                  <summary className="t-rotulo-m resumo-alvo">{ROTULO_DO_PAPEL[p]}</summary>
                  <dl className="flex flex-col gap-2">
                    {lido.papeis.map((l) => (
                      <div key={l.funcionalidade}>
                        <dt className="t-corpo-p text-texto-secundario">{l.funcionalidade}</dt>
                        <dd className="t-corpo-m">{textoDaCelula(l.papeis[p])}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              ))}
            </div>
          </section>
          <section className="flex flex-col gap-3" aria-labelledby="papeis-pessoas">
            <h2 id="papeis-pessoas" className="t-titulo-4">Pessoas por papel</h2>
            <ul className="grade-cartoes">
              {PAPEIS_GRAVAVEIS.map((p) => {
                const n = lido.pessoasPorPapel[p] ?? 0;
                return (
                  <li key={p} className="cartao cartao-p flex flex-col gap-1">
                    <span className="t-rotulo-m">{ROTULO_DO_PAPEL[p]}</span>
                    <Link className="link-acesso" href={comParametro(rota('administracao.usuarios'), 'papel', p)}>
                      {`${n} ${n === 1 ? 'pessoa' : 'pessoas'}`}<span className="visualmente-oculto">{` com o papel ${ROTULO_DO_PAPEL[p]}`}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="flex flex-col gap-3" aria-labelledby="papeis-grupos">
            <h2 id="papeis-grupos" className="t-titulo-4">Acesso dos grupos por tipo de registro</h2>
            {lido.grupos.length === 0 ? <p className="t-corpo-m">Nenhum grupo de atendimento.</p> : (
              <div className="cartao tabela-fixa" tabIndex={0} role="region" aria-label="Acesso dos grupos por tipo">
                <table className="tabela-adm">
                  <caption className="visualmente-oculto">Nível de acesso de cada grupo por tipo de registro</caption>
                  <thead>
                    <tr>
                      <th scope="col">Grupo</th>
                      {TIPOS_DE_ACESSO.map((t) => <th key={t} scope="col">{ROTULOS_DOS_TIPOS_DE_ACESSO[t]}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {lido.grupos.map((g) => {
                      const n = niveisCompletos(g.niveis);
                      return (
                        <tr key={g.id}>
                          <th scope="row">
                            <Link className="link-acesso" href={rota('administracao.grupo', { grupo: String(g.id) })}>{g.ativo ? g.nome : `${g.nome} (inativo)`}</Link>
                          </th>
                          {TIPOS_DE_ACESSO.map((t) => <td key={t}>{ROTULOS_DOS_NIVEIS[n[t]]}</td>)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
      <ExplicarAcesso />
    </>
  );
}
