/**
 * A contagem de "Do meu grupo" na navegação (spec 0023, RF-Q04), usada pela
 * moldura do atendimento e, para quem atende, pelas da base de conhecimento (spec 0029,
 * RF-CO02) e da central de aprovações (spec 0028, RF-RA11).
 */
import { resumoDoAtendimento } from './_sessao';

export async function ContagemDoGrupo() {
  const resumo = await resumoDoAtendimento();
  if (!resumo || resumo.do_meu_grupo === 0) return null;
  const n = resumo.do_meu_grupo > 1000 ? '1000+' : String(resumo.do_meu_grupo);
  return (
    <span className="contagem">
      {n}
      <span className="visualmente-oculto"> registros do meu grupo</span>
    </span>
  );
}
