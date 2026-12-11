/**
 * Esqueleto (PADRAO-05): aparece só depois de 300 ms; a região fica com
 * `aria-busy` e um texto para o leitor de tela. `data-esqueleto` marca a
 * região para o foco na troca de rota (components/portal/foco-no-titulo.tsx):
 * enquanto ela está na tela, o conteúdo ainda não chegou.
 */
export function Esqueleto({ cartoes = 3, rotulo = 'Carregando' }: { cartoes?: number; rotulo?: string }) {
  return (
    <div aria-busy="true" data-esqueleto="" className="flex flex-col gap-4">
      <p className="visualmente-oculto" role="status">{rotulo}</p>
      <div className="esqueleto esqueleto-atrasado h-10 w-1/2" />
      <div className="esqueleto esqueleto-atrasado h-6 w-2/3" />
      {Array.from({ length: cartoes }, (_, i) => (
        <div key={i} className="esqueleto esqueleto-atrasado h-28 w-full" />
      ))}
    </div>
  );
}
