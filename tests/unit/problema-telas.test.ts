// Regras puras das telas de problema (spec 0027: CT-PB01, CT-PB09 e CT-PB15
// na parte do corpo do artigo).
import { describe, expect, test } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { MENSAGENS_DE_PROBLEMA as M } from '@/lib/dominio/problemas/mensagens';
import {
  acoesDoProblema, analiseEditavel, corpoAoCompletar, corpoDoErroConhecido, motivoParaNaoPublicar, resumoDosIncidentes, textoPadraoDaResolucao,
} from '@/lib/dominio/problemas/telas';
import { leAConfiguracao } from '@/lib/dominio/mudancas/papeis';

const ATENDE = { podeAtender: true, coordena: false };
const COORDENA = { podeAtender: true, coordena: true };
const LEITOR = { podeAtender: false, coordena: false };

describe('ações por estado e papel (CT-PB01, RF-PB17)', () => {
  test('o agente comum não recebe as decisões do coordenador', () => {
    expect(acoesDoProblema('novo', ATENDE)).toEqual(['iniciar_analise']);
    expect(acoesDoProblema('em_analise', ATENDE)).toEqual(['causa_identificada']);
    expect(acoesDoProblema('causa_identificada', ATENDE)).toEqual(['resolver', 'voltar_analise']);
    expect(acoesDoProblema('erro_conhecido', ATENDE)).toEqual(['resolver']);
    expect(acoesDoProblema('resolvido', ATENDE)).toEqual([]);
  });

  test('o coordenador registra erro conhecido, fecha, reabre e cancela', () => {
    expect(acoesDoProblema('causa_identificada', COORDENA)).toEqual(['resolver', 'erro_conhecido', 'voltar_analise', 'cancelar']);
    expect(acoesDoProblema('erro_conhecido', COORDENA)).toEqual(['resolver', 'cancelar']);
    expect(acoesDoProblema('resolvido', COORDENA)).toEqual(['fechar', 'reabrir']);
  });

  test('terminal e leitor não têm ação nem edição', () => {
    for (const estado of ['fechado', 'cancelado']) {
      expect(acoesDoProblema(estado, COORDENA)).toEqual([]);
      expect(analiseEditavel(estado, true)).toBe(false);
    }
    expect(acoesDoProblema('novo', LEITOR)).toEqual([]);
    expect(analiseEditavel('em_analise', false)).toBe(false);
    expect(analiseEditavel('em_analise', true)).toBe(true);
  });

  test('os ocultos entram só na contagem (RF-PB11)', () => {
    expect(resumoDosIncidentes([], 0)).toBe('Nenhum incidente');
    expect(resumoDosIncidentes([{ estado: 'novo' }], 0)).toBe('1 incidente, sendo 1 aberto');
    expect(resumoDosIncidentes([{ estado: 'novo' }, { estado: 'fechado' }], 2)).toBe('4 incidentes, sendo 1 aberto entre os que você vê');
  });
});

describe('erro conhecido (RF-PB20)', () => {
  const gravado = { sintomas: 'Erro 500', causa: 'Disco cheio', contorno: null };

  test('o corpo tem o formato de gerar_erro_conhecido', () => {
    expect(corpoDoErroConhecido(gravado)).toBe('## Sintomas\n\nErro 500\n\n## Causa\n\nDisco cheio\n\n## Solução de contorno\n\nA descrever.');
    // O mesmo texto da migração: se o SQL mudar os títulos, este teste falha.
    const pasta = 'supabase/migrations';
    const arquivo = readdirSync(pasta).find((f) => f.includes('recusa_erro_conhecido_de_problema_sensivel'))!;
    const sql = readFileSync(`${pasta}/${arquivo}`, 'utf8');
    for (const parte of ["'## Sintomas'", "'## Causa'", "'## Solução de contorno'", "'A descrever.'"]) expect(sql).toContain(parte);
  });

  test('remonta só o corpo ainda igual ao modelo; o editado fora fica', () => {
    const novo = { sintomas: 'Erro 500', causa: 'Disco cheio', contorno: 'Limpar o disco' };
    expect(corpoAoCompletar({ ...gravado, corpo: corpoDoErroConhecido(gravado) }, novo)).toEqual({ corpo: corpoDoErroConhecido(novo), mantido: false });
    expect(corpoAoCompletar({ ...gravado, corpo: 'Escrito à mão' }, novo)).toEqual({ corpo: 'Escrito à mão', mantido: true });
  });

  test('publicar só com todas as condições do banco', () => {
    const ok = { estado: 'causa_identificada', coordena: true, sensivel: false, contornoPreenchido: true, podePublicar: true, visibilidade: 'interno' };
    expect(motivoParaNaoPublicar(ok)).toBeNull();
    expect(motivoParaNaoPublicar({ ...ok, sensivel: true })).toBe(M.restritoSemErroConhecido);
    expect(motivoParaNaoPublicar({ ...ok, estado: 'em_analise' })).toBe(M.publicarEstado);
    expect(motivoParaNaoPublicar({ ...ok, coordena: false })).toBe(M.publicarSoCoordenador);
    expect(motivoParaNaoPublicar({ ...ok, contornoPreenchido: false })).toBe(M.publicarSemContorno);
    expect(motivoParaNaoPublicar({ ...ok, visibilidade: 'publico' })).toBe(M.publicarVisibilidade);
    expect(motivoParaNaoPublicar({ ...ok, podePublicar: false })).toBe(M.publicarSemPermissao);
  });
});

describe('CT-PB04 guardas das páginas da spec 0027', () => {
  const paginas = [
    ['app/(atendimento)/problemas/[numero]/page.tsx', 'sessaoDoAtendimento'],
    ['app/(atendimento)/problemas/registrar-problema/page.tsx', 'sessaoDoAtendimento'],
    ['app/(configuracao-de-mudancas)/mudancas/configuracao/page.tsx', 'sessaoDaConfiguracao'],
  ] as const;

  test.each(paginas)('%s chama a guarda antes de params e searchParams', (arquivo, guarda) => {
    const fonte = readFileSync(join(process.cwd(), arquivo), 'utf8');
    for (const corpo of fonte.split(/export (?:default )?async function /).slice(1)) {
      const chamada = corpo.indexOf(`await ${guarda}()`);
      expect(chamada).toBeGreaterThan(-1);
      const leitura = corpo.search(/await (params|searchParams)|\(await params\)/);
      if (leitura > -1) expect(chamada).toBeLessThan(leitura);
    }
  });

  test('não há loading.tsx no grupo da configuração nem acima das páginas', () => {
    for (const pasta of [
      'app', 'app/(configuracao-de-mudancas)', 'app/(configuracao-de-mudancas)/mudancas',
      'app/(configuracao-de-mudancas)/mudancas/configuracao', 'app/(atendimento)/problemas',
    ]) {
      expect(existsSync(join(process.cwd(), pasta, 'loading.tsx'))).toBe(false);
    }
  });
});

describe('textos e papéis (RF-PB18, RF-PB23)', () => {
  test('o texto padrão da resolução cita o problema', () => {
    expect(textoPadraoDaResolucao('PRB0000001')).toBe('Resolvido pela correção do PRB0000001.');
  });

  test('só o gestor de mudanças e o administrador leem a configuração', () => {
    expect(leAConfiguracao(['gestor_de_mudancas'])).toBe(true);
    expect(leAConfiguracao(['administrador'])).toBe(true);
    expect(leAConfiguracao(['agente', 'coordenador'])).toBe(false);
  });
});

describe('contagem dos incidentes (RF-PB11)', () => {
  test('nenhum, um, vários e com ocultos', () => {
    expect(resumoDosIncidentes([], 0)).toBe('Nenhum incidente');
    expect(resumoDosIncidentes([{ estado: 'em_atendimento' }], 0)).toBe('1 incidente, sendo 1 aberto');
    expect(resumoDosIncidentes([{ estado: 'resolvido' }, { estado: 'novo' }, { estado: 'novo' }], 0)).toBe('3 incidentes, sendo 2 abertos');
    expect(resumoDosIncidentes([{ estado: 'novo' }], 2)).toBe('3 incidentes, sendo 1 aberto entre os que você vê');
    expect(acoesDoProblema('estado_que_nao_existe', COORDENA)).toEqual([]);
  });
});
