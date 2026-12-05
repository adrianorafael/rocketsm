/**
 * /manutencao (SD-054): servida pelo proxy.ts com 503 quando
 * FEEDSM_MANUTENCAO=true, sem sessão e sem banco. Sem visual elaborado de
 * propósito: o desenho final vem da Fase 3 (spec 0001, RF-F08).
 */
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Em manutenção | FeedSM',
  robots: { index: false, follow: false },
};

export default function PaginaDeManutencao() {
  return (
    <main>
      <h1>Em manutenção</h1>
      <p>O FeedSM está passando por uma manutenção programada. Tente de novo em alguns minutos.</p>
    </main>
  );
}
