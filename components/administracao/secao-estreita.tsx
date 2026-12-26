'use client';
/**
 * "Seção da administração" abaixo de 768 px (spec 0021, RF-D03): a seleção
 * dos quadros de 360, com as seções que existem. Trocar a opção navega; a
 * opção marcada é a da página aberta.
 */
import { usePathname, useRouter } from 'next/navigation';

export type Secao = { destino: string; rotulo: string };

export function SecaoEstreita({ secoes }: { secoes: readonly Secao[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const atual = secoes.find((s) => caminho === s.destino || caminho.startsWith(`${s.destino}/`)) ?? secoes[0];
  return (
    <div className="adm-secao-estreita campo">
      <label className="campo-rotulo" htmlFor="secao-da-administracao">Seção da administração</label>
      <select
        key={atual?.destino} id="secao-da-administracao" className="controle" defaultValue={atual?.destino}
        onChange={(e) => router.push(e.target.value)}
      >
        {secoes.map((s) => <option key={s.destino} value={s.destino}>{s.rotulo}</option>)}
      </select>
    </div>
  );
}
