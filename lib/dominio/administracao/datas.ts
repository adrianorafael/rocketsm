/**
 * Datas das telas da administração (spec 0021), sem Zod: o Client Component
 * pode importar valor daqui (a CSP sem `unsafe-eval` recusa o Zod 4 no
 * navegador). Fuso IANA por `Intl.DateTimeFormat`, sem biblioteca.
 */

const formatadores = new Map<string, Intl.DateTimeFormat>();

function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat('pt-BR', {
      timeZone: fuso, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    formatadores.set(fuso, f);
  }
  return f;
}

type Partes = { dia: string; mes: string; ano: string; hora: string; minuto: string };

/** As partes do instante no fuso; fuso que o runtime não conhece dá `null`. */
export function partesNoFuso(instante: Date, fuso: string): Partes | null {
  if (Number.isNaN(instante.getTime())) return null;
  try {
    const p: Partial<Record<string, string>> = Object.fromEntries(formatador(fuso).formatToParts(instante).map((x) => [x.type, x.value]));
    /* v8 ignore next -- defesa: o formatToParts devolve sempre as cinco partes pedidas */
    if (!p.day || !p.month || !p.year || !p.hour || !p.minute) return null;
    return { dia: p.day, mes: p.month, ano: p.year, hora: p.hour, minuto: p.minute };
  } catch {
    return null;
  }
}

/** "17/12/2026 às 14:05" no fuso dado; `null` quando a data ou o fuso não se leem. */
export function dataEHoraNoFuso(instante: Date, fuso: string): string | null {
  const p = partesNoFuso(instante, fuso);
  return p ? `${p.dia}/${p.mes}/${p.ano} às ${p.hora}:${p.minuto}` : null;
}

/** "17/12/2026" no fuso dado; `null` quando a data ou o fuso não se leem. */
export function dataNoFuso(instante: Date, fuso: string): string | null {
  const p = partesNoFuso(instante, fuso);
  return p ? `${p.dia}/${p.mes}/${p.ano}` : null;
}
