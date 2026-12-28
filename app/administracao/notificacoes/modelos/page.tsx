/**
 * TELA-225 Notificações: modelo de mensagem (spec 0034, entrega C, RF-AD11
 * e RF-AD12). A lista dos modelos e o editor do escolhido (`?modelo=`),
 * com as variáveis da família e a prévia ao lado. O endereço do teste é o
 * do próprio perfil (`ler_meu_perfil`), mostrado antes de enviar.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { EditorDeModelo } from '@/components/administracao/notificacoes/editor-de-modelo';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { lerModelos } from '@/lib/casos-de-uso/administracao/notificacoes';
import { rotuloDoModelo } from '@/lib/dominio/notificacoes/telas';
import { comParametro, rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerComFalha } from '../../sla/_leitura';
import { CabecalhoDeNotificacoes } from '../_abas';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Modelos de mensagem | Administração | FeedSM' };
}

export default async function Modelos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const pedido = (await searchParams).modelo;
  const caminho = rota('administracao.notificacoes.modelos');
  const [lidos, perfil] = await Promise.all([
    lerComFalha(sessao, 'administracao.modelos_falhou', () => lerModelos(sessao.contexto)),
    sessao.sessao.dados.conta.lerPerfil().catch(() => null),
  ]);
  const modelos = lidos ? [...lidos.modelos].sort((a, b) => rotuloDoModelo(a.codigo, a.canal).localeCompare(rotuloDoModelo(b.codigo, b.canal), 'pt-BR')) : [];
  const escolhido = modelos.find((m) => String(m.id) === pedido) ?? modelos[0] ?? null;
  return (
    <>
      <CabecalhoDeNotificacoes aba="modelos" />
      {!lidos ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar os modelos"
          texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
          acao={<BotaoLink icone="refresh-cw" href={caminho}>Tentar de novo</BotaoLink>} />
      ) : !escolhido ? (
        <p className="t-corpo-m">Nenhum modelo de mensagem cadastrado.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
          <nav aria-label="Modelos de mensagem" className="cartao cartao-p">
            <ul className="flex flex-col gap-1">
              {modelos.map((m) => (
                <li key={m.id}>
                  <Link className="link-acesso" href={comParametro(caminho, 'modelo', String(m.id))} aria-current={m.id === escolhido.id ? 'page' : undefined}>
                    {rotuloDoModelo(m.codigo, m.canal)}{m.ativo ? '' : ' (inativo)'}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <EditorDeModelo key={`${escolhido.id}:${escolhido.atualizado_em}`} modelo={escolhido} email={perfil?.email ?? null}
            volta={comParametro(caminho, 'modelo', String(escolhido.id))} />
        </div>
      )}
    </>
  );
}
