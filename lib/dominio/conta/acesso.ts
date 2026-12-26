/**
 * Registro dos acessos (spec 0030, RF-CP25 e RF-CP26, DA-01, Emenda E7): o
 * user agent vira duas categorias de listas fechadas e o texto é descartado;
 * o IP vira a rede /24 (IPv4) ou /48 (IPv6). Nada mais é guardado. As listas
 * e a máscara são as do `check` de `privado.acessos_da_conta`. Domínio puro
 * (SD-005).
 */
import { gruposIpv6, octetosIpv4 } from '@/lib/dominio/enderecos';

export const NAVEGADORES = ['Chrome', 'Edge', 'Firefox', 'Safari', 'Opera', 'Samsung Internet', 'Outro'] as const;
export const SISTEMAS = ['Windows', 'macOS', 'Linux', 'Android', 'iOS', 'ChromeOS', 'Outro'] as const;
export type Navegador = (typeof NAVEGADORES)[number];
export type Sistema = (typeof SISTEMAS)[number];

/** Acima disso o texto não é olhado (entrada de fora). */
const TAMANHO_MAXIMO_DO_AGENTE = 512;

// A ordem importa: quase todo navegador se declara também Chrome e Safari.
const REGRAS_DE_NAVEGADOR: readonly (readonly [RegExp, Navegador])[] = [
  [/\b(Edg|EdgA|EdgiOS|Edge)\//, 'Edge'],
  [/\b(OPR|OPiOS|Opera)\b/, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(Chrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+ (Mobile\/\w+ )?Safari\//, 'Safari'],
];

const REGRAS_DE_SISTEMA: readonly (readonly [RegExp, Sistema])[] = [
  [/\b(iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bAndroid\b/, 'Android'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bWindows NT\b/, 'Windows'],
  [/\b(Macintosh|Mac OS X)\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
];

function categoria<T extends string>(agente: string | null, regras: readonly (readonly [RegExp, T])[]): T | 'Outro' {
  if (agente === null) return 'Outro';
  const texto = agente.slice(0, TAMANHO_MAXIMO_DO_AGENTE);
  return regras.find(([padrao]) => padrao.test(texto))?.[1] ?? 'Outro';
}

export function navegadorDo(agente: string | null): Navegador {
  return categoria(agente, REGRAS_DE_NAVEGADOR);
}

export function sistemaDo(agente: string | null): Sistema {
  return categoria(agente, REGRAS_DE_SISTEMA);
}

const rede24 = (o: readonly number[]) => `${o[0]}.${o[1]}.${o[2]}.0/24`;

/**
 * A rede aproximada de um IP. O IPv6 que embute um IPv4 (mapeado, compatível,
 * NAT64 `64:ff9b::/96` e 6to4) vale como o IPv4. Sem IP, com zona (`%`), fora
 * do formato ou em faixa que o banco recusa, nulo.
 */
export function redeTruncada(ip: string | null): string | null {
  if (ip === null) return null;
  const quatro = octetosIpv4(ip);
  if (quatro) return rede24(quatro);
  const g = gruposIpv6(ip);
  if (!g) return null;
  const embutido = (alto: number, baixo: number) => rede24([alto >> 8, alto & 0xff, baixo >> 8]);
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [number, number, number, number, number, number, number, number];
  const zeros = (...n: number[]) => n.every((x) => x === 0);
  if (g0 === 0x2002) return embutido(g1, g2);
  if (zeros(g0, g1, g2, g3, g4) && (g5 === 0xffff || g5 === 0)) return embutido(g6, g7);
  if (g0 === 0x64 && g1 === 0xff9b && zeros(g2, g3, g4, g5)) return embutido(g6, g7);
  // `::/48` e `64:ff9b::/48` são recusados pelo `check` do banco (E7).
  if (zeros(g0, g1, g2) || (g0 === 0x64 && g1 === 0xff9b && g2 === 0)) return null;
  return `${g0.toString(16)}:${g1.toString(16)}:${g2.toString(16)}::/48`;
}
