// `/` por papel (spec 0023, CT-Q09; RF-Q03): quem tem papel de atendimento
// vai ao console; o solicitante segue para o portal, como antes.
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
let papeis: string[] = [];
let portal: string | null = 'ti';
const redirect = vi.fn((destino: string) => { throw new Error(`redirect:${destino}`); });
vi.mock('next/navigation', () => ({ redirect: (d: string) => redirect(d) }));
vi.mock('@/lib/sessao', () => ({
  exigirSessao: async () => ({ usuarioId: 'u', idCorrelacao: 'c', dados: {}, autorizacao: { papeis } }),
}));
vi.mock('@/lib/casos-de-uso/portal/telas', () => ({ lerPortalDeEntrada: async () => portal }));

const { default: Entrada } = await import('@/app/page');

beforeEach(() => {
  redirect.mockClear();
  portal = 'ti';
});

describe('CT-Q09 página inicial', () => {
  test.each([['agente'], ['coordenador'], ['gestor_de_mudancas']])('%s vai para /atendimento', async (papel) => {
    papeis = ['solicitante', papel];
    await expect(Entrada()).rejects.toThrow('redirect:/atendimento');
  });

  test('o solicitante, o administrador e o auditor sem papel de atendimento vão ao portal', async () => {
    for (const p of [['solicitante'], ['solicitante', 'administrador'], ['auditor']]) {
      papeis = p;
      await expect(Entrada()).rejects.toThrow('redirect:/portais/ti');
    }
  });

  test('sem portal e sem papel de atendimento, o vazio', async () => {
    papeis = ['solicitante'];
    portal = null;
    const pagina = await Entrada();
    expect(redirect).not.toHaveBeenCalled();
    expect(JSON.stringify(pagina)).toContain('Nenhum portal disponível para você');
  });
});
