/**
 * O que as três páginas do item (spec 0032, TELA-210 a 212) têm em comum:
 * a leitura com `notFound()` para id inválido ou item inexistente, o estado
 * de erro e o cabeçalho com as abas.
 */
import 'server-only';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AbasDoItem } from '@/components/administracao/catalogo/abas-do-item';
import { BotaoLink } from '@/components/ui/botao';
import { EstadoVazio } from '@/components/ui/estado-vazio';
import { Migalhas } from '@/components/ui/migalhas';
import { Selo } from '@/components/ui/selo';
import type { ItemDaAdministracao, LeituraDoItem } from '@/lib/dados/catalogo-administracao';
import { rota } from '@/lib/rotas';
import { sessaoDaAdministracao } from '../../_sessao';
import { idDaRota, lerItemDaTela } from '../_leitura';

export type ItemLido = { lido: LeituraDoItem; item: ItemDaAdministracao };

/** Lê o item da rota; devolve o JSX do erro quando o banco falha. */
export async function itemDaRota(parametro: string, volta: (id: number) => string): Promise<ItemLido | { erro: ReactNode }> {
  const sessao = await sessaoDaAdministracao();
  const id = idDaRota(parametro);
  if (id === null) notFound();
  const leitura = await lerItemDaTela(sessao, id);
  if (leitura === null) {
    return {
      erro: (
        <>
          <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Catálogo', href: rota('administracao.catalogo') }, { rotulo: 'Item' }]} />
          <h1 className="t-titulo-2" tabIndex={-1}>Item do catálogo</h1>
          <EstadoVazio erro icone="circle-alert" titulo="Não foi possível carregar o item"
            texto="A conexão com o servidor falhou. Nenhuma alteração foi perdida."
            acao={<BotaoLink icone="refresh-cw" href={volta(id)}>Tentar de novo</BotaoLink>} />
        </>
      ),
    };
  }
  const lido = leitura.lido;
  if (!lido?.item) notFound();
  return { lido, item: lido.item };
}

export function CabecalhoDoItem({ item, atual, secao }: { item: ItemDaAdministracao; atual: 'dados' | 'formulario' | 'aprovacoes'; secao: string }) {
  return (
    <>
      <Migalhas itens={[{ rotulo: 'Administração' }, { rotulo: 'Catálogo', href: rota('administracao.catalogo') }, { rotulo: secao }]} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="t-titulo-2" tabIndex={-1}>{item.nome}</h1>
        {item.publicado ? <Selo tom="sucesso" icone="circle-check">Publicado</Selo> : <Selo tom="neutro" icone="circle-pause">Não publicado</Selo>}
        {item.sensivel ? <Selo tom="critico" icone="lock">Sensível</Selo> : null}
        {item.demonstracao ? <Selo tom="neutro" icone="info">Demonstração</Selo> : null}
      </div>
      <AbasDoItem id={item.id} atual={atual} />
    </>
  );
}
