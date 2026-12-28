/**
 * TELA-101, fila "Do meu grupo" (spec 0023, RF-Q08); com `?responsavel=nenhum`,
 * a aba "Sem responsável". A guarda vem antes de `searchParams` (RF-Q01, CT-Q07).
 * Com `?movido=<número>&para=<grupo>`, a faixa "INC... foi para <grupo>." de
 * quem atribuiu o registro a um grupo que não vê (divergência 13): o número
 * passa pelo padrão e o nome do grupo vem do banco, nunca da URL.
 */
import type { Metadata } from 'next';
import { RotaDaFila, semResponsavelDe, type Parametros } from '@/components/atendimento/rota-da-fila';
import { idDoGrupo } from '@/lib/dominio/atendimento/fila';
import { MENSAGENS_DO_ATENDIMENTO as A } from '@/lib/dominio/atendimento/mensagens';
import { numeroCanonico } from '@/lib/dominio/atendimento/numero';
import { rota } from '@/lib/rotas';
import { Faixa } from '@/components/ui/faixa';
import { resumoDoAtendimento, registraPedido, sessaoDoAtendimento } from '../../_sessao';

function tituloDe(parametros: Parametros): string {
  return semResponsavelDe('do_meu_grupo', parametros) ? 'Sem responsável' : 'Do meu grupo';
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Parametros> }): Promise<Metadata> {
  await sessaoDoAtendimento();
  return { title: tituloDe(await searchParams) };
}

async function avisoDoMovido(parametros: Parametros) {
  const { sessao } = await sessaoDoAtendimento();
  const numero = typeof parametros.movido === 'string' ? numeroCanonico(parametros.movido) : null;
  const grupoId = typeof parametros.para === 'string' ? idDoGrupo(parametros.para) : null;
  if (numero === null || grupoId === null) return null;
  const grupo = await sessao.dados.atendimento.lerGrupo(grupoId).catch(() => null);
  return grupo ? <Faixa tom="sucesso">{A.foiParaOutroGrupo(numero, grupo.nome)}</Faixa> : null;
}

export default async function DoMeuGrupo({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { contexto, sessao } = await sessaoDoAtendimento();
  const [parametros, resumo] = await Promise.all([searchParams, resumoDoAtendimento()]);
  const aviso = await avisoDoMovido(parametros);
  return (
    <RotaDaFila
      contexto={contexto} pedido={registraPedido(sessao)} resumo={resumo} parametros={parametros} fila="do_meu_grupo" aba="do_meu_grupo"
      titulo={tituloDe(parametros)} base={rota('filas.do-meu-grupo')} aviso={aviso}
    />
  );
}
