/**
 * As telas do perfil (spec 0030, RF-CP01 e RF-CP02): a moldura da conta e as
 * seções. Cada página confere a sessão antes de ler; não há `loading.tsx`
 * acima, para o redirecionamento sair com o status certo.
 * "Integrações" fica fora (não há o que ligar).
 */
import type { ReactNode } from 'react';
import { SecoesDoPerfil } from '@/components/conta/secoes';
import { rota } from '@/lib/rotas';
import { MolduraDaConta } from '../_moldura';

export default function LayoutDoPerfil({ children }: { children: ReactNode }) {
  const secoes = [
    { href: rota('perfil'), rotulo: 'Perfil' },
    { href: rota('perfil.preferencias'), rotulo: 'Preferências' },
    { href: rota('perfil.seguranca'), rotulo: 'Segurança' },
    { href: rota('perfil.meus-dados'), rotulo: 'Meus dados' },
  ];
  return (
    <MolduraDaConta>
      <div className="conta">
        <SecoesDoPerfil secoes={secoes} />
        {children}
      </div>
    </MolduraDaConta>
  );
}
