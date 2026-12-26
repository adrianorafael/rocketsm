/**
 * TELA-026 `/meu-perfil/seguranca` (spec 0030, fase B, RF-CP20 a RF-CP25):
 * senha, verificação em duas etapas, outros dispositivos e acessos dos
 * últimos 30 dias. A troca de senha obrigatória pendente vai à tela dela
 * (`exigirSessao`). Cada bloco tem uma ação principal.
 */
import type { Metadata } from 'next';
import { SairDosOutros } from '@/components/conta/sair-dos-outros';
import { SegundoFator } from '@/components/conta/segundo-fator';
import { TrocaDeSenha } from '@/components/conta/troca-de-senha';
import { Faixa } from '@/components/ui/faixa';
import { lerSegurancaDaConta } from '@/lib/casos-de-uso/conta/seguranca';
import { SITUACOES_DO_ACESSO, dataEHora, descricaoDoAcesso } from '@/lib/dominio/conta/seguranca';
import { comVoltar, rota } from '@/lib/rotas';
import { contextoDaSessao, exigirSessao } from '@/lib/sessao';
import { sessaoDaConta } from '../../_sessao';

export const metadata: Metadata = { title: 'Segurança da conta' };

export default async function SegurancaDaConta() {
  await sessaoDaConta();
  const sessao = await exigirSessao();
  const { fator, acessos, fuso } = await lerSegurancaDaConta({ ...contextoDaSessao(sessao), usuarioId: sessao.usuarioId, agora: () => new Date() });
  const linhas = acessos?.map((a) => ({
    chave: `${a.quando} ${a.situacao} ${a.navegador ?? ''} ${a.rede ?? ''}`,
    quando: dataEHora(a.quando, fuso),
    acesso: descricaoDoAcesso(a),
    rede: a.rede ?? 'Não registrada',
    situacao: SITUACOES_DO_ACESSO[a.situacao],
  }));

  return (
    <>
      <h1 className="t-titulo-2" tabIndex={-1}>Segurança da conta</h1>
      <TrocaDeSenha />
      <SegundoFator
        estado={fator.tipo === 'um' ? { ...fator, ativadoEm: dataEHora(fator.ativadoEm, fuso) }
          : fator.tipo === 'varios' ? { ...fator, aplicativos: fator.aplicativos.map((a) => ({ ...a, ativadoEm: dataEHora(a.ativadoEm, fuso) })) }
          : fator}
        mfaExigido={sessao.autorizacao.mfaExigido}
        ativar={comVoltar(rota('configurar-segundo-fator'), rota('perfil.seguranca'))}
      />
      <SairDosOutros />
      <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="bloco-acessos">
        <h2 className="t-titulo-4" id="bloco-acessos">Sessões e acessos</h2>
        <p className="t-corpo-m text-texto-secundario">Acessos dos últimos 30 dias, do mais recente ao mais antigo.</p>
        {!linhas ? (
          <Faixa tom="alerta">Não foi possível carregar os acessos agora. Tente de novo em alguns minutos.</Faixa>
        ) : linhas.length === 0 ? (
          <p className="t-corpo-m">Nenhum acesso nos últimos 30 dias.</p>
        ) : (
          <>
            <table className="tabela-adm hidden md:table">
              <caption className="visualmente-oculto">Sessões e acessos</caption>
              <thead>
                <tr><th scope="col">Data e hora</th><th scope="col">Navegador e sistema</th><th scope="col">Rede aproximada</th><th scope="col">Situação</th></tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={`${i} ${l.chave}`}><td>{l.quando}</td><td>{l.acesso}</td><td>{l.rede}</td><td>{l.situacao}</td></tr>
                ))}
              </tbody>
            </table>
            <ul className="flex flex-col gap-3 md:hidden" aria-label="Sessões e acessos">
              {linhas.map((l, i) => (
                <li key={`${i} ${l.chave}`} className="cartao cartao-p flex flex-col gap-1">
                  <p className="t-corpo-m-forte">{l.acesso}</p>
                  <p className="t-legenda text-texto-secundario">{l.quando}</p>
                  <p className="t-legenda text-texto-secundario">Rede aproximada: {l.rede}</p>
                  <p className="t-legenda">{l.situacao}</p>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="t-corpo-m">Não reconhece um acesso? Saia dos outros dispositivos e troque a senha.</p>
      </section>
    </>
  );
}
