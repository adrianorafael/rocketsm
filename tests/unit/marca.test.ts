/**
 * Spec 0032, seção 17 (CT-CA04): contraste e derivação da cor da marca. A
 * paridade com `privado.contraste_com_branco` usa as mesmas fixtures
 * (ADC14 em `qa/banco/catalogo-administracao.sql`).
 */
import { describe, expect, test } from 'vitest';
import casos from '../fixtures/marca-casos.json';
import {
  COR_DE_FABRICA, CONTRASTE_MINIMO, contrasteComBranco, corAceita, corDoPortal, corNormalizada, coresDoBotao, folhaDaMarca,
  MENSAGENS_DA_COR, razaoComDuasCasas, situacaoDaCor,
} from '@/lib/dominio/catalogo/marca';

describe('contraste da marca', () => {
  test.each(casos.casos)('$cor: razão $razao, aceita $aceita', ({ cor, razao, aceita, hover, ativo }) => {
    expect(razaoComDuasCasas(cor)).toBe(razao);
    expect(corAceita(cor)).toBe(aceita);
    expect(coresDoBotao(cor)).toEqual({ fundo: cor, hover, ativo });
    // Escurecer nunca derruba o contraste: as três passam quando a base passa.
    if (aceita) {
      expect(contrasteComBranco(hover)).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
      expect(contrasteComBranco(ativo)).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
    }
  });

  test('as fixtures têm os dois lados de 4,5', () => {
    expect(casos.casos.some((c) => c.aceita && c.razao < 4.6)).toBe(true);
    expect(casos.casos.some((c) => !c.aceita && c.razao > 4.4)).toBe(true);
  });

  test('normalização e cor do portal', () => {
    expect(corNormalizada(' #14603a ')).toBe('#14603A');
    expect(corNormalizada('#14603')).toBeNull();
    expect(corNormalizada('red')).toBeNull();
    expect(corNormalizada(null)).toBeNull();
    expect(corDoPortal('#14603a', '#000000')).toBe('#14603A');
    expect(corDoPortal(null, '#1E2B47')).toBe('#1E2B47');
    expect(corDoPortal(null, COR_DE_FABRICA)).toBeNull();
    expect(corDoPortal('', null)).toBeNull();
  });

  test('a folha só sai para cor válida e aceita, e só no tema claro', () => {
    const f = folhaDaMarca('14603A');
    expect(f).toContain('html[data-tema="claro"] [data-marca] {');
    expect(f).toContain('@media not (prefers-color-scheme: dark) { html:not([data-tema]) [data-marca] {');
    expect(f).toContain('--acao-primaria-fundo: #14603A;');
    expect(f).toContain('--color-acao-primaria-fundo-hover: #115131;');
    expect(f).not.toContain('escuro');
    expect(folhaDaMarca('777777')).toBe('');
    expect(folhaDaMarca('14603A;}body{color:red')).toBe('');
    expect(folhaDaMarca(null)).toBe('');
  });

  test('situação da cor digitada', () => {
    expect(situacaoDaCor('  ')).toEqual({ cor: null, razao: null, problema: null });
    expect(situacaoDaCor('azul').problema).toBe(MENSAGENS_DA_COR.formato);
    expect(situacaoDaCor('#777777')).toEqual({ cor: '#777777', razao: 4.47, problema: MENSAGENS_DA_COR.contraste });
    expect(situacaoDaCor('#14603a')).toEqual({ cor: '#14603A', razao: 7.59, problema: null });
  });
});
