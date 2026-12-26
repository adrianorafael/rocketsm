// `/` por papel (spec 0023, CT-Q09; RF-Q03): quem tem papel de atendimento
// vai ao console; o solicitante segue para o portal, como antes.
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
let papeis: string[] = [];
let portal: string | null = 'ti';
let perfil: unknown = null;
const avisos: string[] = [];
vi.mock('@/lib/observabilidade', () => ({ log: { aviso: (evento: string) => avisos.push(evento) } }));
const redirect = vi.fn((destino: string) => { throw new Error(`redirect:${destino}`); });
vi.mock('next/navigation', () => ({ redirect: (d: string) => redirect(d) }));
vi.mock('@/lib/sessao', () => ({
  exigirSessao: async () => ({
    usuarioId: 'u', idCorrelacao: 'c', autorizacao: { papeis },
    dados: { conta: { lerPerfil: async () => { if (perfil === null) throw new Error('indisponível'); return perfil; } } },
  }),
}));
vi.mock('@/lib/casos-de-uso/portal/telas', () => ({ lerPortalDeEntrada: async () => portal }));

const { default: Entrada } = await import('@/app/page');

beforeEach(() => {
  redirect.mockClear();
  portal = 'ti';
  perfil = null;
  avisos.length = 0;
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

describe('CT-CP06 a página inicial escolhida (spec 0030, RF-CP09)', () => {
  const escolha = (pagina: string, id: number | null) => ({
    preferencias: { pagina_inicial: pagina, portal_inicial_id: id }, portais: [{ id: 7, slug: 'rh', nome: 'RH' }],
  });

  test('o portal escolhido vale também para quem atende', async () => {
    papeis = ['solicitante', 'agente'];
    perfil = escolha('portal', 7);
    await expect(Entrada()).rejects.toThrow('redirect:/portais/rh');
  });

  test('portal fora do alcance ou padrão do papel: segue o papel', async () => {
    papeis = ['solicitante'];
    for (const p of [escolha('portal', 9), escolha('feed', 7)]) {
      perfil = p;
      await expect(Entrada()).rejects.toThrow('redirect:/portais/ti');
    }
    expect(avisos).toEqual([]);
  });

  test('leitura indisponível não barra a entrada', async () => {
    papeis = ['agente'];
    await expect(Entrada()).rejects.toThrow('redirect:/atendimento');
    expect(avisos).toEqual(['conta.pagina_inicial_indisponivel']);
  });
});
