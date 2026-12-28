'use client';
/**
 * "Seção da administração" abaixo de 768 px (spec 0021, RF-D03; spec 0033,
 * RF-PS01): a seleção com todas as seções da lista. Trocar a opção navega;
 * a opção marcada é a da tela aberta.
 */
import { usePathname, useRouter } from 'next/navigation';
import { rota } from '@/lib/rotas';
import { SECOES_DA_ADMINISTRACAO } from './secoes';

export function SecaoEstreita() {
  const router = useRouter();
  const caminho = usePathname();
  const destinos = SECOES_DA_ADMINISTRACAO.flatMap((s) => s.itens.map((i) => ({ ...i, href: rota(i.rota) })));
  const atual = destinos.find((d) => caminho === d.href || (!d.exato && caminho.startsWith(`${d.href}/`)))?.href ?? destinos[0]?.href;
  return (
    <div className="adm-secao-estreita campo">
      <label className="campo-rotulo" htmlFor="secao-da-administracao">Seção da administração</label>
      <select key={atual} id="secao-da-administracao" className="controle" defaultValue={atual} onChange={(e) => router.push(e.target.value)}>
        {destinos.map((d) => <option key={d.href} value={d.href}>{d.rotulo}</option>)}
      </select>
    </div>
  );
}
