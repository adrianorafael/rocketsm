'use client';
/** O questionário de risco com a soma viva (spec 0026, RF-MU07). */
import { CHAVES_DO_QUESTIONARIO, PERGUNTAS_DE_RISCO, respostasDoFormulario, somaDoRisco } from '@/lib/dominio/mudancas/tela';
import { Icone } from '@/components/ui/icone';

export type RespostasDaTela = Partial<Record<(typeof CHAVES_DO_QUESTIONARIO)[number], string>>;

export function Questionario({ valores, aoMudar, criticidade, erro, desabilitado }: {
  valores: RespostasDaTela; aoMudar: (v: RespostasDaTela) => void; criticidade: string | null; erro?: string | null; desabilitado?: boolean;
}) {
  const soma = somaDoRisco(respostasDoFormulario(valores), criticidade);
  return (
    <fieldset className="atd-bloco" id="m-usuarios" aria-describedby={erro ? 'm-usuarios-erro' : undefined}>
      <legend className="t-titulo-4">Questionário de risco</legend>
      {CHAVES_DO_QUESTIONARIO.map((chave) => (
        <fieldset key={chave} className="flex flex-wrap gap-3">
          <legend className="t-rotulo-m">{PERGUNTAS_DE_RISCO[chave].rotulo}</legend>
          {Object.entries(PERGUNTAS_DE_RISCO[chave].opcoes).map(([v, r]) => (
            <label key={v} className="opcao">
              <input type="radio" name={chave} value={v} checked={valores[chave] === v} disabled={desabilitado} onChange={() => aoMudar({ ...valores, [chave]: v })} />
              {r}
            </label>
          ))}
        </fieldset>
      ))}
      <p className="t-rotulo-m" role="status">{soma ?? 'Responda as quatro perguntas para ver a soma.'}</p>
      {erro ? <p className="erro-campo" id="m-usuarios-erro"><Icone nome="circle-alert" tamanho={16} />{erro}</p> : null}
    </fieldset>
  );
}
