// Portas do e2e: livres a cada execução, para dois worktrees rodarem ao mesmo
// tempo. As variáveis E2E_PORTA_SUPABASE, E2E_PORTA_POSTGRES e E2E_PORTA_APP
// fixam uma porta. O Next grava no build as NEXT_PUBLIC_* (a URL do Supabase
// falso e a do site), então E2E_SEM_BUILD=1 precisa reusar as portas do build:
// elas ficam em .next/e2e-portas.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';

const ARQUIVO = '.next/e2e-portas.json';

/** Escuta na porta 0 em todas ao mesmo tempo (para não repetir) e libera. */
async function portasLivres(quantas) {
  const servidores = await Promise.all(Array.from({ length: quantas }, () => new Promise((resolver, rejeitar) => {
    const s = createServer();
    s.on('error', rejeitar);
    s.listen(0, '127.0.0.1', () => resolver(s));
  })));
  const portas = servidores.map((s) => s.address().port);
  await Promise.all(servidores.map((s) => new Promise((r) => s.close(r))));
  return portas;
}

function doBuild() {
  try {
    return JSON.parse(readFileSync(ARQUIVO, 'utf8'));
  } catch {
    throw new Error(`E2E_SEM_BUILD=1 sem ${ARQUIVO}: faça uma execução com build antes`);
  }
}

export async function escolherPortas() {
  const livres = await portasLivres(3);
  const anteriores = process.env.E2E_SEM_BUILD ? doBuild() : {};
  const fixa = (nome) => (process.env[nome] ? Number(process.env[nome]) : undefined);
  const portas = {
    supabase: fixa('E2E_PORTA_SUPABASE') ?? anteriores.supabase ?? livres[0],
    postgres: fixa('E2E_PORTA_POSTGRES') ?? livres[1],
    app: fixa('E2E_PORTA_APP') ?? anteriores.app ?? livres[2],
  };
  if (process.env.E2E_SEM_BUILD && (portas.supabase !== anteriores.supabase || portas.app !== anteriores.app)) {
    throw new Error(`E2E_SEM_BUILD=1: o build usa as portas ${anteriores.supabase} e ${anteriores.app}; refaça o build para trocar`);
  }
  return portas;
}

/** Depois do `next build`, que recria a pasta .next. */
export function guardarPortasDoBuild(portas) {
  writeFileSync(ARQUIVO, JSON.stringify({ supabase: portas.supabase, app: portas.app }));
}
