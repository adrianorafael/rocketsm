'use client';
/**
 * "Seção da administração" abaixo de 768 px (spec 0021, RF-D03): a seleção
 * dos quadros de 360, com a única seção que existe. Trocar a opção navega;
 * com uma opção só, nada muda.
 */
import { useRouter } from 'next/navigation';

export function SecaoEstreita({ destino }: { destino: string }) {
  const router = useRouter();
  return (
    <div className="adm-secao-estreita campo">
      <label className="campo-rotulo" htmlFor="secao-da-administracao">Seção da administração</label>
      <select id="secao-da-administracao" className="controle" defaultValue={destino} onChange={(e) => router.push(e.target.value)}>
        <option value={destino}>Usuários</option>
      </select>
    </div>
  );
}
