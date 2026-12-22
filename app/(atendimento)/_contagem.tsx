/** A contagem "do meu grupo" na moldura do console (spec 0023, RF-Q04; a central de aprovações usa a mesma moldura). */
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
