'use client';
/**
 * TELA-208, "Exportar CSV" (spec 0031, RF-M10, CT-M04): baixa o texto de
 * `matrizEmCsv`, que veio pronto do servidor, por um `Blob` no navegador.
 * O texto é constante do código, sem dado de pessoa (nenhuma fórmula).
 */
import { Botao } from '@/components/ui/botao';

export function ExportarMatriz({ csv }: { csv: string }) {
  function baixar() {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'matriz-de-permissoes.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return <Botao icone="copy" onClick={baixar}>Exportar CSV</Botao>;
}
