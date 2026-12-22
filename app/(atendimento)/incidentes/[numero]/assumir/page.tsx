/**
 * TELA-115 Assumir (spec 0024, RF-IN22). O GET só lê; gravar é a Server
 * Action do botão. Quem não vê o incidente recebe o mesmo 404 do número que
 * não existe.
 */
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { relogioPrincipal } from '@/lib/casos-de-uso/atendimento/registro';
import { numeroCanonico, rotaDoNumero } from '@/lib/dominio/atendimento/numero';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { rota } from '@/lib/rotas';
import { AssumirIncidente } from '@/components/atendimento/assumir-incidente';
import { SemLeituraInterna } from '@/components/atendimento/sem-leitura-interna';
import { BotaoLink } from '@/components/ui/botao';
import { EtiquetaEstado } from '@/components/ui/etiqueta-estado';
import { Faixa } from '@/components/ui/faixa';
import { registroDoAtendimento, sessaoDoAtendimento } from '../../../_sessao';

type Props = { params: Promise<{ numero: string }> };

async function incidenteDe(params: Props['params']): Promise<string> {
  const numero = numeroCanonico((await params).numero);
  if (numero === null || rotaDoNumero(numero) !== 'incidente') notFound();
  return numero;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: `Assumir ${await incidenteDe(params)}` };
}

export default async function Assumir({ params }: Props) {
  const { sessao, contexto } = await sessaoDoAtendimento();
  const numero = await incidenteDe(params);
  const lido = await registroDoAtendimento(numero);
  if (lido === null) notFound();
  if (!lido.podeLerInterno) return <SemLeituraInterna ehSolicitante={lido.ehSolicitante} portal={null} />;
  const t = lido.registro;
  const relogio = relogioPrincipal(lido, contexto.agora(), null);
  const meu = t.responsavel_id === sessao.usuarioId;
  const bloqueio = t.terminal ? A.assumirEncerrado : t.grupo_id === null ? A.assumirSemGrupo : null;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="t-mono-m text-texto-secundario">{t.numero}</p>
        <h1 className="t-titulo-2" tabIndex={-1}>{t.titulo}</h1>
        <div><EtiquetaEstado codigo={t.estado} /></div>
      </div>
      <dl className="definicoes">
        <div><dt>Prioridade</dt><dd>{t.prioridade ?? A.naoDisponivel}</dd></div>
        <div><dt>SLA</dt><dd>{relogio.texto}</dd></div>
        <div><dt>Grupo</dt><dd>{t.grupo_nome ?? 'Sem grupo'}</dd></div>
        <div><dt>Responsável</dt><dd>{t.responsavel_nome ?? 'Sem responsável'}</dd></div>
      </dl>
      {bloqueio ? <Faixa tom="alerta" viva={false}>{bloqueio}</Faixa> : meu ? <Faixa tom="informacao" viva={false}>{A.jaResponsavel}</Faixa> : null}
      <AssumirIncidente
        tarefaId={t.id} numero={t.numero} podeAssumir={bloqueio === null && !meu}
        responsavel={t.responsavel_id === null ? null : { id: t.responsavel_id, nome: t.responsavel_nome ?? 'outra pessoa' }}
      />
      <div className="flex flex-wrap gap-3">
        <BotaoLink tipo="secundario" href={rota('incidente', { numero: t.numero })}>Abrir o incidente</BotaoLink>
        <BotaoLink tipo="terciario" href={rota('filas.do-meu-grupo')}>Ver minha fila</BotaoLink>
      </div>
    </div>
  );
}
