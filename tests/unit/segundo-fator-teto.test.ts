// Reconferência da spec 0019 (PEND-226): o teto do dia do segundo fator tem
// duas portas. O app conta pelas chaves de LIMITES (lib/dominio/autenticacao.ts)
// montadas por `chaveDeLimite` (lib/dados/limite.ts); o banco confere a chave
// cheia e apaga as chaves no desbloqueio pela migração 20261218100800 (cópias
// vigentes em 20261222100400 e, do teto, em 20261224100100, desde a emenda
// da PEND-353; as anteriores do teto, 20261222100200 e 20261223200100,
// continuam conferidas), e a
// leitura de acesso da administração (spec 0021, migração 20261220100000)
// diz "bloqueado" pela mesma chave, o mesmo máximo e a mesma janela. Mudar
// uma exige mudar as outras.
import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import { LIMITES } from '@/lib/dominio/autenticacao';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/env', () => ({ env: { POSTGRES_URL: 'postgres://ficticio' } }));

const MIGRACAO = readFileSync('supabase/migrations/20261218100800_registra_teto_e_desbloqueio_do_segundo_fator.sql', 'utf8');
const COPIA_DO_TETO = readFileSync('supabase/migrations/20261222100200_avisa_bloqueio_do_segundo_fator_por_tipo.sql', 'utf8');
const COPIA_DO_TETO_COM_ADMINISTRACAO = readFileSync('supabase/migrations/20261223200100_avisa_administracao_no_teto_do_segundo_fator.sql', 'utf8');
const COPIA_DO_TETO_SEM_CHAVE = readFileSync('supabase/migrations/20261224100100_trava_teto_sem_a_chave.sql', 'utf8');
const COPIA_DO_DESBLOQUEIO = readFileSync('supabase/migrations/20261222100400_avisa_desbloqueio_por_tipo.sql', 'utf8');
const LEITURA_DE_ACESSO = readFileSync('supabase/migrations/20261220100000_cria_leituras_de_acesso_da_administracao.sql', 'utf8');
const USUARIO = '0b9e6c1e-1f2a-4c3d-8e4f-00000000000a';

describe('teto do dia do segundo fator: app e banco (PEND-226)', () => {
  test('o prefixo das duas chaves e o formato de chaveDeLimite são os do banco', async () => {
    const { chaveDeLimite } = await import('@/lib/dados/limite');
    expect(chaveDeLimite(LIMITES.segundoFatorDia.prefixo, USUARIO.toUpperCase())).toBe(`segundo_fator_dia:${USUARIO}`);
    expect(chaveDeLimite(LIMITES.segundoFator.prefixo, USUARIO)).toBe(`segundo_fator:${USUARIO}`);
    expect(MIGRACAO).toContain(`e.chave = '${LIMITES.segundoFatorDia.prefixo}:' || v_uid::text`);
    expect(MIGRACAO).toContain(
      `e.chave in ('${LIMITES.segundoFator.prefixo}:' || p_usuario::text, '${LIMITES.segundoFatorDia.prefixo}:' || p_usuario::text)`, // scan-sql:allow: texto da migração comparado, nunca executado
    );
  });

  test('o máximo e a janela do banco são os de LIMITES.segundoFatorDia', () => {
    expect(MIGRACAO).toContain(`if v_total < ${LIMITES.segundoFatorDia.maximo} then`);
    expect(LIMITES.segundoFatorDia.janelaSegundos).toBe(24 * 60 * 60);
    expect(MIGRACAO).toContain(`e.criado_em > now() - interval '24 hours'`);
  });

  test('as cópias vigentes da 0.20.3 conferem a mesma chave, o mesmo máximo e a mesma janela', () => {
    expect(COPIA_DO_TETO).toContain(`e.chave = '${LIMITES.segundoFatorDia.prefixo}:' || v_uid::text`);
    expect(COPIA_DO_TETO).toContain(`if v_total < ${LIMITES.segundoFatorDia.maximo} then`);
    expect(COPIA_DO_TETO).toContain(`e.criado_em > now() - interval '24 hours'`);
    expect(COPIA_DO_DESBLOQUEIO).toContain(
      `e.chave in ('${LIMITES.segundoFator.prefixo}:' || p_usuario::text, '${LIMITES.segundoFatorDia.prefixo}:' || p_usuario::text)`, // scan-sql:allow: texto da migração comparado, nunca executado
    );
  });

  test('CT-G14 a cópia vigente do teto (PEND-232) confere a mesma chave, o mesmo máximo e a mesma janela', () => {
    expect(COPIA_DO_TETO_COM_ADMINISTRACAO).toContain(`e.chave = '${LIMITES.segundoFatorDia.prefixo}:' || v_uid::text`);
    expect(COPIA_DO_TETO_COM_ADMINISTRACAO).toContain(`if v_total < ${LIMITES.segundoFatorDia.maximo} then`);
    expect(COPIA_DO_TETO_COM_ADMINISTRACAO).toContain(`e.criado_em > now() - interval '24 hours'`);
  });

  test('CT-D19 a cópia vigente do teto (PEND-353) confere a mesma chave, o mesmo máximo e a mesma janela, com a trava sem a chave', () => {
    expect(COPIA_DO_TETO_SEM_CHAVE).toContain(`e.chave = '${LIMITES.segundoFatorDia.prefixo}:' || v_uid::text`);
    expect(COPIA_DO_TETO_SEM_CHAVE).toContain(`if v_total < ${LIMITES.segundoFatorDia.maximo} then`);
    expect(COPIA_DO_TETO_SEM_CHAVE).toContain(`e.criado_em > now() - interval '24 hours'`);
    expect(COPIA_DO_TETO_SEM_CHAVE).toContain('  perform 1 from public.perfis p where p.id = v_uid for no key update;\n');
    expect(COPIA_DO_TETO_SEM_CHAVE).not.toMatch(/ for update;/);
  });

  test('a leitura de acesso da administração usa a chave, o máximo e a janela do teto (spec 0021)', () => {
    expect(LEITURA_DE_ACESSO).toContain(`select count(*) >= ${LIMITES.segundoFatorDia.maximo}`);
    expect(LEITURA_DE_ACESSO).toContain(`e.chave = '${LIMITES.segundoFatorDia.prefixo}:' || p_usuario::text`);
    expect(LEITURA_DE_ACESSO).toContain(`e.criado_em > now() - interval '24 hours'`);
  });
});
