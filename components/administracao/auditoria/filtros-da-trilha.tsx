'use client';
/**
 * Filtros da TELA-235 (spec 0034, entrega B, seção 18): período, pessoa
 * pelo combobox, número, tipo de evento da lista fechada e "Incluir
 * demonstração", enviados por GET. O nome da pessoa escolhida vai junto
 * (`pnome`) só para o combobox reabrir preenchido; o banco recebe o id.
 * Texto sem escolha no combobox bloqueia o envio (`exigirEscolha`).
 */
import { useRef } from 'react';
import { ComboboxDePessoa, exigirEscolha } from '@/components/administracao/combobox-de-pessoa';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { TIPOS_DE_EVENTO, type BuscaDaTrilha } from '@/lib/dominio/auditoria/trilha';

export function FiltrosDaTrilha({ busca, caminho, filtrado }: { busca: BuscaDaTrilha; caminho: string; filtrado: boolean }) {
  const formulario = useRef<HTMLFormElement>(null);
  const nome = useRef<HTMLInputElement>(null);
  return (
    <form
      ref={formulario} className="cartao cartao-p grid gap-3 md:grid-cols-2 xl:grid-cols-[10rem_10rem_minmax(12rem,1fr)_10rem_minmax(12rem,1fr)] md:items-end"
      method="get" action={caminho} role="search" aria-label="Filtrar a trilha"
      onSubmit={(e) => {
        if (exigirEscolha(formulario.current)) { e.preventDefault(); return; }
        const campo = formulario.current?.querySelector<HTMLInputElement>('input[role="combobox"]');
        if (nome.current) nome.current.value = campo?.value.trim() ?? '';
      }}
    >
      <div className="campo">
        <label className="campo-rotulo" htmlFor="trilha-de">De</label>
        <input id="trilha-de" name="de" type="date" className="controle" defaultValue={busca.de} required />
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="trilha-ate">Até</label>
        <input id="trilha-ate" name="ate" type="date" className="controle" defaultValue={busca.ate} required />
      </div>
      <ComboboxDePessoa rotulo="Pessoa" nome="pessoa" inicial={busca.pessoa ? { id: busca.pessoa, nome: busca.pessoaNome ?? 'Pessoa escolhida' } : null} />
      <input ref={nome} type="hidden" name="pnome" defaultValue={busca.pessoaNome ?? ''} />
      <div className="campo">
        <label className="campo-rotulo" htmlFor="trilha-numero">Número</label>
        <input id="trilha-numero" name="numero" type="text" className="controle" defaultValue={busca.numero ?? ''} placeholder="INC0000123" autoComplete="off" />
      </div>
      <div className="campo">
        <label className="campo-rotulo" htmlFor="trilha-tipo">Tipo de evento</label>
        <select id="trilha-tipo" name="tipo" className="controle" defaultValue={busca.tipo ?? ''}>
          <option value="">Todos</option>
          {TIPOS_DE_EVENTO.map((t) => <option key={t.codigo} value={t.codigo}>{t.rotulo}</option>)}
        </select>
      </div>
      <label className="flex items-center gap-2 t-corpo-m">
        <input type="checkbox" name="demo" value="1" defaultChecked={busca.demo} />
        Incluir demonstração
      </label>
      <div className="botoes md:col-span-2 xl:col-span-4">
        <Botao type="submit" tipo="primario">Filtrar</Botao>
        {filtrado ? <BotaoLink tipo="terciario" href={caminho}>Limpar filtros</BotaoLink> : null}
      </div>
    </form>
  );
}
