// Leituras estritas, SQLSTATE e casos de uso das telas de problema (spec 0027:
// CT-PB02 e CT-PB14), com o cliente do Supabase simulado.
import { describe, expect, test, vi } from 'vitest';
import type { ContextoRegistros } from '@/lib/casos-de-uso/registros/contexto';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';

vi.mock('server-only', () => ({}));

const dados = await import('@/lib/dados/problemas');
const telas = await import('@/lib/casos-de-uso/problemas/telas');

const cliente = (resposta: { data: unknown; error: unknown }) => ({ rpc: vi.fn(async () => resposta) });
const erro = (code: string, message: string) => ({ data: null, error: { code, message } });

const NOVO = {
  titulo: 'Lentidão', descricao: null, impacto: 'medio' as const, urgencia: 'media' as const, grupoId: 1, servicoId: null,
  categoriaId: null, sistemasAfetados: null, responsavelId: null, incidentes: [5],
};

const COMPLETO = {
  id: 9, numero: 'PRB0000009', estado: 'causa_identificada', versao: 2, pode_ler_interno: true, sensivel: false, pode_atender: true,
  coordena: true,
  analise: { causa_raiz: 'c', metodo: null, contorno: 'reiniciar', solucao_definitiva: null, justificativa_sem_mudanca: null, artigo_id: null },
  causa_identificada: null, incidentes: [], incidentes_ocultos: 0, mudancas_causadoras: [], mudancas_que_resolvem: [], tarefas: [],
  artigos: [{
    id: 3, numero: 'KB0000003', titulo: 'Erro conhecido: x', estado: 'rascunho', versao: 1, visibilidade: 'interno', categoria_id: 4,
    servico_id: null, resumo: null, palavras_chave: [], corpo: 'à mão', sintomas: null, causa: null, contorno: null, proprio: true,
    pode_editar: true, pode_publicar: true,
  }],
  tem_rascunho_oculto: false, categorias: [],
};

describe('leituras estritas (CT-PB02)', () => {
  test('completa, sem o interno e nula; chave a mais é defeito do banco', async () => {
    await expect(dados.lerDoAtendimento(cliente({ data: COMPLETO, error: null }), 'PRB0000009')).resolves.toMatchObject({ id: 9 });
    const reduzida = { id: 9, numero: 'PRB0000009', estado: 'novo', versao: 1, pode_ler_interno: false };
    await expect(dados.lerDoAtendimento(cliente({ data: reduzida, error: null }), 'PRB0000009')).resolves.toEqual(reduzida);
    await expect(dados.lerDoAtendimento(cliente({ data: null, error: null }), 'PRB0000009')).resolves.toBeNull();
    await expect(dados.lerDoAtendimento(cliente({ data: { ...reduzida, titulo: 'x' }, error: null }), 'PRB0000009'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
    await expect(dados.lerDoAtendimento(cliente({ data: { ...COMPLETO, extra: 1 }, error: null }), 'PRB0000009'))
      .rejects.toBeInstanceOf(FalhaDeDependencia);
  });

  test('o 23514 e o 22023 do registro viram mensagem do domínio por causa', async () => {
    const casos: [string, string, string][] = [
      ['23514', 'o incidente já está vinculado a um problema', M.incidenteJaVinculado],
      ['23514', 'vínculo entre demonstração e registro real', M.misturaDeDemonstracao],
      ['23514', 'outra regra interna', M.regraViolada],
      ['22023', 'título obrigatório', M.tituloDoRestrito],
      ['22023', 'responsável fora do grupo', M.entradaInvalida],
    ];
    for (const [code, message, esperada] of casos) {
      const r = await dados.registrarProblema(cliente(erro(code, message)), NOVO, 'c');
      expect(r.ok ? null : r.erro.message).toBe(esperada);
    }
  });
});

function contexto(extra: Record<string, unknown> = {}) {
  const conhecimento = {
    salvarArtigo: vi.fn(async () => ({ ok: true as const, valor: { id: 3, versao: 2, proxima_versao: null } })),
    publicarArtigo: vi.fn(async () => ({ ok: true as const, valor: {} })),
  };
  const problemas = { lerDoAtendimento: vi.fn(async () => ({ ...COMPLETO, ...extra })) };
  const atendimento = { lerRegistro: vi.fn(async () => null) };
  const c = { dados: { conhecimento, problemas, atendimento }, idCorrelacao: 'c', agora: () => new Date() } as unknown as ContextoRegistros;
  return { c, conhecimento, problemas, atendimento };
}

describe('casos de uso das telas', () => {
  const completar = { numero: 'PRB0000009', artigoId: 3, artigoVersao: 1, categoriaId: 4, sintomas: 'Erro', causa: null, contorno: null };

  test('completar mantém o corpo editado fora e repete o problema', async () => {
    const { c, conhecimento } = contexto();
    const r = await telas.completarErroConhecido(c, completar);
    expect(r).toMatchObject({ ok: true, valor: { corpoMantido: true } });
    expect(conhecimento.salvarArtigo).toHaveBeenCalledWith(3, 1, expect.objectContaining({
      corpo: 'à mão', erroConhecido: true, problemaId: 9, categoriaId: 4, sintomas: 'Erro',
    }), 'c');
  });

  test('completar recusa o problema restrito e o artigo que não se edita', async () => {
    const restrito = contexto({ sensivel: true });
    expect((await telas.completarErroConhecido(restrito.c, completar)).ok).toBe(false);
    expect(restrito.conhecimento.salvarArtigo).not.toHaveBeenCalled();
    const alheio = contexto({ artigos: [{ ...COMPLETO.artigos[0]!, pode_editar: false }] });
    expect((await telas.completarErroConhecido(alheio.c, completar)).ok).toBe(false);
    expect(alheio.conhecimento.salvarArtigo).not.toHaveBeenCalled();
  });

  test('quem não coordena não chega a publicar', async () => {
    const { c, conhecimento } = contexto({ coordena: false });
    const r = await telas.publicarErroConhecido(c, { numero: 'PRB0000009', artigoId: 3, artigoVersao: 1, tarefaId: 9, versao: 2 });
    expect(r.ok ? null : r.erro.message).toBe(M.publicarSoCoordenador);
    expect(conhecimento.publicarArtigo).not.toHaveBeenCalled();
  });

  test('mudança não vista: nada é registrado (RF-PB08b)', async () => {
    const { c, atendimento } = contexto();
    const r = await telas.registrarProblemaDaTela(c, { ...NOVO, incidentes: undefined, mudanca: 'CHG0000001' });
    expect(r.ok ? null : r.erro.message).toBe(M.mudancaNaoEncontrada);
    expect(atendimento.lerRegistro).toHaveBeenCalledWith('CHG0000001');
  });

  test('número de outro tipo não vira vínculo', async () => {
    const { c, atendimento } = contexto();
    const r = await telas.vincularNoProblema(c, { tarefaId: 9, numeroDoVinculo: 'CHG0000001', papel: 'incidente' });
    expect(r.ok ? null : r.erro.message).toBe(M.numeroDeOutroTipo);
    expect(atendimento.lerRegistro).not.toHaveBeenCalled();
  });
});
