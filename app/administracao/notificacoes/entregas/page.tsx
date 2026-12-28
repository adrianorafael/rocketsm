/**
 * TELA-244 Entregas de notificação (spec 0034, entrega C, RF-AD13 a
 * RF-AD15). Só o administrador: as 200 entregas mais recentes da fila,
 * filtradas por canal e resultado (um estado do banco por opção), a faixa
 * das pessoas com canal "com problema" e o detalhe com "Tentar agora".
 * Nunca assunto, corpo nem endereço. Guarda antes de `searchParams`.
 */
import type { Metadata } from 'next';
import { TabelaDeEntregas } from '@/components/administracao/notificacoes/tabela-de-entregas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { lerCanaisComProblema, lerEntregas } from '@/lib/casos-de-uso/administracao/notificacoes';
import { CANAIS_DAS_ENTREGAS, LINHAS_DAS_ENTREGAS, OPCOES_DE_RESULTADO, ROTULOS_DOS_CANAIS } from '@/lib/dominio/notificacoes/telas';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { lerComFalha } from '../../sla/_leitura';
import { CabecalhoDeNotificacoes } from '../_abas';

export async function generateMetadata(): Promise<Metadata> {
  await sessaoDaAdministracao();
  return { title: 'Entregas de notificação | Administração | FeedSM' };
}

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function Entregas({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sessao = await sessaoDaAdministracao();
  const busca = await searchParams;
  const canal = (CANAIS_DAS_ENTREGAS as readonly string[]).includes(um(busca.canal)) ? um(busca.canal) : null;
  const estado = OPCOES_DE_RESULTADO.some((o) => o.valor === um(busca.resultado)) ? um(busca.resultado) : null;
  const caminho = rota('administracao.notificacoes.entregas');
  const [linhas, problemas] = await Promise.all([
    lerComFalha(sessao, 'administracao.entregas_falhou', () => lerEntregas(sessao.contexto, { canal, estado })),
    lerComFalha(sessao, 'administracao.canais_falhou', () => lerCanaisComProblema(sessao.contexto)),
  ]);
  const filtrado = canal !== null || estado !== null;
  return (
    <>
      <CabecalhoDeNotificacoes aba="entregas" />
      {problemas && problemas.length > 0 ? (
        <Faixa tom="alerta" viva={false}>
          {`Canal com problema: ${problemas.slice(0, 5).map((p) => `${p.nome} (${ROTULOS_DOS_CANAIS[p.canal as 'email'] ?? p.canal})`).join(', ')}${problemas.length > 5 ? ` e mais ${problemas.length - 5}` : ''}. As mensagens para esses endereços estão falhando.`}
        </Faixa>
      ) : null}
      <form className="cartao cartao-p grid gap-3 md:grid-cols-[12rem_14rem_auto] md:items-end" method="get" action={caminho} role="search" aria-label="Filtrar entregas">
        <div className="campo">
          <label className="campo-rotulo" htmlFor="entregas-canal">Canal</label>
          <select id="entregas-canal" name="canal" className="controle" defaultValue={canal ?? ''}>
            <option value="">Todos</option>
            {CANAIS_DAS_ENTREGAS.map((c) => <option key={c} value={c}>{ROTULOS_DOS_CANAIS[c]}</option>)}
          </select>
        </div>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="entregas-resultado">Resultado</label>
          <select id="entregas-resultado" name="resultado" className="controle" defaultValue={estado ?? ''}>
            <option value="">Todos</option>
            {OPCOES_DE_RESULTADO.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </select>
        </div>
        <div className="botoes"><Botao type="submit" tipo="primario">Filtrar</Botao>{filtrado ? <BotaoLink tipo="terciario" href={caminho}>Limpar filtros</BotaoLink> : null}</div>
      </form>
      {!linhas ? (
        <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar as entregas"
          texto="A conexão com o servidor falhou." acao={<BotaoLink icone="refresh-cw" href={caminho}>Tentar de novo</BotaoLink>} />
      ) : linhas.length === 0 ? (
        <EstadoVazio icone="inbox" titulo={filtrado ? 'Nenhuma entrega com esses filtros' : 'Nenhuma entrega ainda'}
          texto={filtrado ? 'Mude o canal ou o resultado.' : 'As mensagens enviadas pelas regras aparecem aqui.'} />
      ) : (
        <>
          {linhas.length >= LINHAS_DAS_ENTREGAS ? <p className="t-corpo-m">{`Mostrando as ${LINHAS_DAS_ENTREGAS} mais recentes.`}</p> : null}
          <TabelaDeEntregas linhas={linhas} volta={caminho} />
        </>
      )}
    </>
  );
}
