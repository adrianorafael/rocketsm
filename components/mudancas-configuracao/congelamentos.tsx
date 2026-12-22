'use client';
/**
 * Aba "Janelas e regras" da TELA-129 (spec 0027, RF-PB26): os congelamentos.
 * Janela encerrada não se altera nem se remove; remover pede confirmação.
 */
import { useState, type FormEvent } from 'react';
import { alterarCongelamento, criarCongelamento, removerCongelamento } from '@/app/_acoes/mudancas';
import { CampoDeTexto, CampoLongo } from '@/components/atendimento/mudancas/campos';
import type { CongelamentoDaConfiguracao } from '@/lib/dados/mudancas';
import { campoDeBrasilia, instanteDeBrasilia, textoDaJanela } from '@/lib/dominio/mudancas/tela';
import { Botao } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Faixa } from '@/components/ui/faixa';
import { useEnvioDaConfiguracao } from './envio';

type Opcao = { id: number; nome: string };
type Aberto = { id: number | null; remover: boolean } | null;

export function Congelamentos({ itens, servicos, podeGerir, agora }: {
  itens: CongelamentoDaConfiguracao[]; servicos: Opcao[]; podeGerir: boolean; agora: string;
}) {
  const [aberto, setAberto] = useState<Aberto>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const atual = aberto?.id == null ? null : (itens.find((c) => c.id === aberto.id) ?? null);
  const fechar = () => setAberto(null);
  const feito = (texto: string) => { setAberto(null); setMensagem(texto); };
  return (
    <section className="flex flex-col gap-4" aria-label="Janelas e regras">
      {mensagem ? <Faixa tom="sucesso">{mensagem}</Faixa> : null}
      {podeGerir ? <div><Botao tipo="primario" onClick={() => { setMensagem(null); setAberto({ id: null, remover: false }); }}>Novo congelamento</Botao></div> : null}
      {itens.length === 0 ? <EstadoVazio icone="inbox" titulo="Nenhum congelamento" texto="Os períodos sem mudanças aparecem aqui." /> : (
        <ul className="flex flex-col gap-3">
          {itens.map((c) => {
            const encerrado = Date.parse(c.fim) < Date.parse(agora);
            return (
              <li key={c.id} className="atd-bloco">
                <h2 className="t-titulo-4">{c.nome}</h2>
                <dl className="definicoes">
                  <div className="largo"><dt>Período</dt><dd>{textoDaJanela(c.inicio, c.fim)}</dd></div>
                  <div className="largo"><dt>Serviços</dt><dd>{c.todos_servicos ? 'Todos' : c.servicos.map((s) => s.nome).join(', ')}</dd></div>
                  <div className="largo"><dt>Motivo</dt><dd>{c.motivo}</dd></div>
                  <div><dt>Criado por</dt><dd>{c.criado_por ?? 'Não informado'}</dd></div>
                </dl>
                {encerrado ? <p className="ajuda">Encerrado: não muda nem se remove.</p> : podeGerir ? (
                  <div className="acoes">
                    <Botao aria-label={`Alterar o congelamento ${c.nome}`} onClick={() => { setMensagem(null); setAberto({ id: c.id, remover: false }); }}>Alterar</Botao>
                    <Botao tipo="terciario" aria-label={`Remover o congelamento ${c.nome}`} onClick={() => { setMensagem(null); setAberto({ id: c.id, remover: true }); }}>Remover</Botao>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <Dialogo aberto={aberto !== null} titulo={aberto?.remover ? 'Remover o congelamento' : aberto?.id == null ? 'Novo congelamento' : 'Alterar o congelamento'} aoFechar={fechar}>
        {aberto === null ? null : aberto.remover ? (
          atual ? <Remover c={atual} voltar={fechar} feito={() => feito('Congelamento removido.')} /> : null
        ) : (
          <Formulario key={aberto.id ?? 'novo'} c={atual} servicos={servicos} voltar={fechar} feito={() => feito('Congelamento salvo.')} />
        )}
      </Dialogo>
    </section>
  );
}

function Remover({ c, voltar, feito }: { c: CongelamentoDaConfiguracao; voltar: () => void; feito: () => void }) {
  const envio = useEnvioDaConfiguracao();
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('id', String(c.id));
    fd.set('versao', String(c.versao));
    envio.enviar(() => removerCongelamento(null, fd), feito);
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
      <p className="t-corpo-m">{`Remover "${c.nome}"? As mudanças deixam de ser barradas neste período.`}</p>
      {envio.recusa ? <Faixa tom="critico">{envio.recusa.mensagem}</Faixa> : null}
      <div className="acoes">
        <Botao tipo="terciario" onClick={voltar}>Voltar</Botao>
        <Botao type="submit" tipo="primario" carregando={envio.pendente}>Remover</Botao>
      </div>
    </form>
  );
}

function Formulario({ c, servicos, voltar, feito }: { c: CongelamentoDaConfiguracao | null; servicos: Opcao[]; voltar: () => void; feito: () => void }) {
  const envio = useEnvioDaConfiguracao();
  const [nome, setNome] = useState(c?.nome ?? '');
  const [inicio, setInicio] = useState(campoDeBrasilia(c ? new Date(c.inicio) : null));
  const [fim, setFim] = useState(campoDeBrasilia(c ? new Date(c.fim) : null));
  const [motivo, setMotivo] = useState(c?.motivo ?? '');
  const [escolhidos, setEscolhidos] = useState<number[]>(c?.servicos.map((s) => s.id) ?? []);
  const erro = (campo: string) => envio.recusa?.campos[campo];
  function submeter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData();
    fd.set('nome', nome);
    fd.set('inicio', instanteDeBrasilia(inicio) ?? '');
    fd.set('fim', instanteDeBrasilia(fim) ?? '');
    fd.set('motivo', motivo);
    fd.set('servicos', escolhidos.join(','));
    if (c) {
      fd.set('id', String(c.id));
      fd.set('versao', String(c.versao));
    }
    envio.enviar(() => (c ? alterarCongelamento(null, fd) : criarCongelamento(null, fd)), feito);
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submeter} noValidate>
      <CampoDeTexto id="co-nome" rotulo="Nome" valor={nome} aoMudar={setNome} erro={erro('nome')} obrigatorio />
      <CampoDeTexto id="co-inicio" tipo="datetime-local" rotulo="Início" ajuda="Horário de Brasília." valor={inicio} aoMudar={setInicio} erro={erro('inicio')} obrigatorio />
      <CampoDeTexto id="co-fim" tipo="datetime-local" rotulo="Fim" ajuda="Horário de Brasília." valor={fim} aoMudar={setFim} erro={erro('fim')} obrigatorio />
      <div className="campo">
        <label className="campo-rotulo" htmlFor="co-servicos">Serviços (nenhum escolhido vale para todos)</label>
        <select id="co-servicos" multiple size={5} className="controle" value={escolhidos.map(String)}
          onChange={(e) => setEscolhidos(Array.from(e.target.selectedOptions, (o) => Number(o.value)))}>
          {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
        </select>
        {erro('servicos') ? <p className="erro-campo">{erro('servicos')}</p> : null}
      </div>
      <CampoLongo id="co-motivo" rotulo="Motivo" valor={motivo} aoMudar={setMotivo} erro={erro('motivo')} obrigatorio />
      {envio.recusa ? <Faixa tom="critico">{envio.recusa.mensagem}</Faixa> : null}
      <div className="acoes">
        <Botao tipo="terciario" onClick={voltar}>Voltar</Botao>
        <Botao type="submit" tipo="primario" carregando={envio.pendente}>Salvar congelamento</Botao>
      </div>
    </form>
  );
}
