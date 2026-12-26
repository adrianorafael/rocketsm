'use client';
/**
 * As preferências (spec 0030, RF-CP09 a RF-CP15): página inicial, tema,
 * densidade, fuso e a grade dos avisos. Envio pelo `onSubmit`, para manter as
 * escolhas quando o servidor recusa; tema e densidade valem na hora (cookie).
 */
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from 'react';
import { salvarPreferencias } from '@/app/_acoes/conta';
import { MensagemDaAcao } from '@/components/administracao/mensagem-da-acao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import type { LinhaDeAviso, Portal } from '@/lib/dominio/conta/preferencias';
import { rota } from '@/lib/rotas';

export type PreferenciasIniciais = {
  pagina: string; portal: number | null; tema: string; densidade: string; fuso: string; redefinida: boolean; desligados: string[];
};

function Opcao({ nome, valor, marcado, rotulo }: { nome: string; valor: string; marcado: boolean; rotulo: string }) {
  return (
    <label className="opcao">
      <input type="radio" name={nome} value={valor} defaultChecked={marcado} />
      {rotulo}
    </label>
  );
}

export function FormularioDePreferencias({ inicial, portais, fusos, linhas }: {
  inicial: PreferenciasIniciais; portais: Portal[]; fusos: string[]; linhas: LinhaDeAviso[];
}) {
  const [estado, enviar, pendente] = useActionState(salvarPreferencias, null);
  const formulario = useRef<HTMLFormElement>(null);
  const erros = estado && !estado.ok ? estado.campos ?? {} : {};
  useEffect(() => {
    if (!estado || estado.ok) return;
    const campo = Object.keys(estado.campos ?? {})[0];
    if (campo) formulario.current?.querySelector<HTMLElement>(`[name="${campo}"]`)?.focus();
  }, [estado]);
  const aoEnviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendente) return;
    const dados = new FormData(e.currentTarget);
    startTransition(() => enviar(dados));
  };
  const erroDe = (campo: string) => (erros[campo] ? <p className="erro-campo">{erros[campo]}</p> : null);
  const outroFuso = inicial.fuso !== '' && !fusos.includes(inicial.fuso);
  return (
    <form ref={formulario} onSubmit={aoEnviar} noValidate aria-label="Preferências">
      <MensagemDaAcao mensagem={estado ? { tom: estado.ok ? 'sucesso' : 'critico', texto: estado.mensagem } : null} volta={rota('perfil.preferencias')} />
      {/* A `key` remonta só os campos, com os valores salvos: no formulário inteiro, a mensagem da ação se perderia. */}
      <div className="contents" key={JSON.stringify(inicial)}>
      <fieldset>
        <legend className="t-titulo-4">Página inicial</legend>
        {inicial.redefinida ? <Faixa tom="informacao">Sua página inicial foi redefinida: o portal escolhido não está mais disponível.</Faixa> : null}
        <Opcao nome="pagina" valor="feed" marcado={inicial.pagina === 'feed'} rotulo="Padrão do seu papel" />
        {portais.length > 0 ? <Opcao nome="pagina" valor="portal" marcado={inicial.pagina === 'portal'} rotulo="Portal" /> : null}
        {inicial.pagina === 'paineis' ? <Opcao nome="pagina" valor="paineis" marcado rotulo="Painéis" /> : null}
        {portais.length > 0 ? (
          <div className="campo">
            <label className="campo-rotulo" htmlFor="portal-inicial">Qual portal</label>
            <div className="controle-com-icone">
              <select id="portal-inicial" name="portal" className="controle" defaultValue={String(inicial.portal ?? portais[0]?.id ?? '')}>
                {portais.map((p) => <option key={p.id} value={String(p.id)}>{p.nome}</option>)}
              </select>
              <Icone nome="chevron-down" tamanho={16} />
            </div>
          </div>
        ) : <input type="hidden" name="portal" value="" />}
        {erroDe('pagina')}{erroDe('portal')}
      </fieldset>
      <fieldset>
        <legend className="t-titulo-4">Tema</legend>
        <Opcao nome="tema" valor="sistema" marcado={inicial.tema === 'sistema'} rotulo="O do aparelho" />
        <Opcao nome="tema" valor="claro" marcado={inicial.tema === 'claro'} rotulo="Claro" />
        <Opcao nome="tema" valor="escuro" marcado={inicial.tema === 'escuro'} rotulo="Escuro" />
        {erroDe('tema')}
      </fieldset>
      <fieldset>
        <legend className="t-titulo-4">Densidade</legend>
        <Opcao nome="densidade" valor="confortavel" marcado={inicial.densidade === 'confortavel'} rotulo="Confortável" />
        <Opcao nome="densidade" valor="compacta" marcado={inicial.densidade === 'compacta'} rotulo="Compacta" />
        {erroDe('densidade')}
      </fieldset>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="fuso">Fuso horário</label>
        <div className="controle-com-icone">
          <select id="fuso" name="fuso" className="controle" defaultValue={inicial.fuso} aria-describedby="ajuda-fuso">
            <option value="">Da instalação</option>
            {outroFuso ? <option value={inicial.fuso}>{inicial.fuso}</option> : null}
            {fusos.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <Icone nome="chevron-down" tamanho={16} />
        </div>
        <p className="ajuda" id="ajuda-fuso">Vale nas datas e horas do portal, das aprovações e da exportação dos seus dados.</p>
        {erroDe('fuso')}
      </div>
      <fieldset>
        <legend className="t-titulo-4">Avisos</legend>
        <p className="ajuda">Você só recebe e-mail quando a instalação tem um aviso ativo para o evento. Os avisos de conta e de segurança não são configuráveis.</p>
        <table className="grade-avisos">
          <caption className="visualmente-oculto">Canais de cada aviso</caption>
          <thead>
            <tr><th scope="col">Aviso</th><th scope="col">No FeedSM</th><th scope="col">E-mail</th></tr>
          </thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.evento}>
                <th scope="row">
                  <span className="t-corpo-m">{l.rotulo}</span>
                  {l.apoio ? <span className="ajuda"><br />{l.apoio}</span> : null}
                </th>
                <td>
                  <label className="opcao">
                    <span className="rotulo-da-coluna">No FeedSM</span>
                    <input type="checkbox" checked disabled readOnly aria-label={`No FeedSM: ${l.rotulo}`} />
                    <span className="ajuda">Obrigatória no app</span>
                  </label>
                </td>
                <td>
                  <label className="opcao">
                    <span className="rotulo-da-coluna">E-mail</span>
                    {l.obrigatorio ? (
                      <input type="checkbox" checked disabled readOnly aria-label={`E-mail: ${l.rotulo}`} />
                    ) : (
                      <input type="checkbox" name="email" value={l.evento} defaultChecked={!inicial.desligados.includes(l.evento)} aria-label={`E-mail: ${l.rotulo}`} />
                    )}
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {erroDe('email_desligado')}
      </fieldset>
      </div>
      <div className="flex flex-wrap gap-3 pilha-estreita">
        <Botao tipo="primario" type="submit" carregando={pendente}>Salvar preferências</Botao>
        <Botao tipo="terciario" onClick={() => formulario.current?.reset()}>Descartar</Botao>
      </div>
    </form>
  );
}
