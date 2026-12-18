// O diálogo "Confirme que é você" (spec 0021, RF-D22; revisões R020B-02, R020B-03, R020B-04 e R020B-12).
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ControleDaReconfirmacao } from '@/lib/dominio/administracao/reconfirmacao';

type Dono = { nome: string };

describe('ControleDaReconfirmacao (R020B-03)', () => {
  test('acerto com a geração vigente: o dono reenvia', () => {
    const c = new ControleDaReconfirmacao<Dono>();
    const g = c.abrir({ nome: 'ficha' });
    expect(c.donoVigente(g)?.nome).toBe('ficha');
  });

  test('fechar durante a conferência do código: o acerto que chega depois não reenvia', () => {
    const c = new ControleDaReconfirmacao<Dono>();
    const g = c.abrir({ nome: 'desbloquear' });
    expect(c.desistir()?.nome).toBe('desbloquear');
    expect(c.vigente(g)).toBe(false);
    expect(c.donoVigente(g)).toBeNull();
  });

  test('o fechamento do diálogo depois da ação não chama o "desistir" de ninguém', () => {
    const c = new ControleDaReconfirmacao<Dono>();
    const g = c.abrir({ nome: 'papel' });
    expect(c.fechar(g)).toBe(true);
    expect(c.desistir()).toBeNull();
  });

  test('abertura nova invalida a anterior; fechar com geração velha não fecha a nova', () => {
    const c = new ControleDaReconfirmacao<Dono>();
    const g1 = c.abrir({ nome: 'um' });
    const g2 = c.abrir({ nome: 'dois' });
    expect(c.vigente(g1)).toBe(false);
    expect(c.fechar(g1)).toBe(false);
    expect(c.donoVigente(g2)?.nome).toBe('dois');
  });
});

describe('um diálogo por tela, ids únicos e plano B (R020B-02, R020B-04, R020B-12)', () => {
  const fonte = readFileSync('components/administracao/reautenticacao.tsx', 'utf8');

  test('nenhum id fixo no campo do código; ids de useId', () => {
    expect(fonte).not.toMatch(/id="codigo-reconfirmacao"|id="erro-codigo-reconfirmacao"/);
    expect(fonte).toMatch(/useId\(\)/);
  });

  test('o conteúdo remonta a cada abertura (key pela geração)', () => {
    expect(fonte).toMatch(/<ConteudoDaReconfirmacao\s+key=\{aberto\.id\}/);
  });

  test('o hook não desenha diálogo próprio: só o provedor', () => {
    expect(fonte.match(/<Dialogo\b/g)).toHaveLength(1);
    for (const tela of ['ficha-do-usuario', 'menu-da-linha', 'formulario-de-convite']) {
      expect(readFileSync(`components/administracao/${tela}.tsx`, 'utf8')).not.toMatch(/\.dialogo\}/);
    }
    expect(readFileSync('components/administracao/moldura.tsx', 'utf8')).toMatch(/<ProvedorDeReautenticacao>/);
  });

  test('o estado final tem a ação de entrar de novo (plano B, RF-D24)', () => {
    expect(fonte).toMatch(/action=\{entrarDeNovoParaConfirmar\}/);
    expect(fonte).toMatch(/name="voltar"/);
  });
});
