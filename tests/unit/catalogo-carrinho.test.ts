// Carrinho (spec 0007, RF-C06 a RF-C10; CT-C14 a CT-C22).
import { describe, expect, test } from 'vitest';
import {
  conferirLimite, itensDaLinha, LIMITE_DO_CARRINHO, mensagemDeIndisponibilidade, MENSAGENS_DO_CARRINHO,
  MOTIVOS_DE_INDISPONIBILIDADE, prazoEmTexto, validarFormaDaLinha, type LinhaGravada,
} from '@/lib/dominio/catalogo/carrinho';

const EU = 'u-eu';
const comum = { porPessoa: false, aceitaOutraPessoa: true, quantidadeMaxima: 3 };
const porPessoa = { porPessoa: true, aceitaOutraPessoa: true, quantidadeMaxima: 1 };

function mensagem(r: ReturnType<typeof validarFormaDaLinha>): string | null {
  return r.ok ? null : r.erro.message;
}

describe('CT-C14 a CT-C17: forma da linha', () => {
  test('item comum: um beneficiário e quantidade até o máximo', () => {
    expect(validarFormaDaLinha(comum, { beneficiarios: ['b'], quantidade: 3 }, EU)).toEqual({ ok: true, valor: { beneficiarios: ['b'], quantidade: 3 } });
    expect(mensagem(validarFormaDaLinha(comum, { beneficiarios: ['b', 'c'], quantidade: 1 }, EU))).toBe(MENSAGENS_DO_CARRINHO.umBeneficiario);
    for (const q of [0, 4, 1.5]) {
      expect(mensagem(validarFormaDaLinha(comum, { beneficiarios: ['b'], quantidade: q }, EU))).toBe(MENSAGENS_DO_CARRINHO.quantidadeInvalida);
    }
  });

  test('sem beneficiário ou com repetido', () => {
    expect(mensagem(validarFormaDaLinha(comum, { beneficiarios: [], quantidade: 1 }, EU))).toBe(MENSAGENS_DO_CARRINHO.semBeneficiario);
    expect(mensagem(validarFormaDaLinha(porPessoa, { beneficiarios: ['a', 'a'], quantidade: 1 }, EU))).toBe(MENSAGENS_DO_CARRINHO.beneficiarioRepetido);
  });

  test('item por pessoa: até 25 pessoas, uma unidade cada (RN-081)', () => {
    const vinteCinco = Array.from({ length: 25 }, (_, i) => `p${i}`);
    expect(validarFormaDaLinha(porPessoa, { beneficiarios: vinteCinco, quantidade: 1 }, EU).ok).toBe(true);
    expect(mensagem(validarFormaDaLinha(porPessoa, { beneficiarios: [...vinteCinco, 'x'], quantidade: 1 }, EU))).toBe(MENSAGENS_DO_CARRINHO.beneficiariosDemais);
    expect(mensagem(validarFormaDaLinha(porPessoa, { beneficiarios: ['a'], quantidade: 2 }, EU))).toBe(MENSAGENS_DO_CARRINHO.quantidadePorPessoa);
  });

  test('item que não aceita outra pessoa só vai para quem pede (RN-059)', () => {
    const so = { ...comum, aceitaOutraPessoa: false };
    expect(validarFormaDaLinha(so, { beneficiarios: [EU], quantidade: 1 }, EU).ok).toBe(true);
    expect(mensagem(validarFormaDaLinha(so, { beneficiarios: ['b'], quantidade: 1 }, EU))).toBe(MENSAGENS_DO_CARRINHO.soParaVoce);
  });
});

describe('CT-C18 a CT-C20: limite de 20 linhas ou 50 itens (RN-070, P-044)', () => {
  const linha = (id: number, quantidade = 1): LinhaGravada => ({ id, porPessoa: false, beneficiarios: ['b'], quantidade });

  test('itens da linha: beneficiários no item por pessoa, quantidade nos demais', () => {
    expect(itensDaLinha({ porPessoa: true, beneficiarios: ['a', 'b'], quantidade: 1 })).toBe(2);
    expect(itensDaLinha({ porPessoa: false, beneficiarios: ['a'], quantidade: 3 })).toBe(3);
  });

  test('a vigésima primeira linha é recusada', () => {
    const vinte = Array.from({ length: LIMITE_DO_CARRINHO.linhas }, (_, i) => linha(i + 1));
    const r = conferirLimite(vinte, { porPessoa: false, beneficiarios: ['b'], quantidade: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect([r.erro.codigo, r.erro.message]).toEqual(['regra_violada', MENSAGENS_DO_CARRINHO.limite]);
    expect(conferirLimite(vinte.slice(1), { porPessoa: false, beneficiarios: ['b'], quantidade: 1 })).toEqual({ ok: true, valor: { linhas: 20, itens: 20 } });
  });

  test('o quinquagésimo primeiro item é recusado', () => {
    const atuais = [linha(1, 25), { id: 2, porPessoa: true, beneficiarios: Array.from({ length: 24 }, (_, i) => `p${i}`), quantidade: 1 }];
    expect(conferirLimite(atuais, { porPessoa: false, beneficiarios: ['b'], quantidade: 1 })).toEqual({ ok: true, valor: { linhas: 3, itens: 50 } });
    expect(conferirLimite(atuais, { porPessoa: false, beneficiarios: ['b'], quantidade: 2 }).ok).toBe(false);
  });

  test('alterar uma linha tira a antiga da conta', () => {
    const atuais = [linha(1, 49)];
    expect(conferirLimite(atuais, { porPessoa: false, beneficiarios: ['b'], quantidade: 50 }, 1)).toEqual({ ok: true, valor: { linhas: 1, itens: 50 } });
    expect(conferirLimite(atuais, { porPessoa: false, beneficiarios: ['b'], quantidade: 2 }).ok).toBe(false);
  });
});

describe('CT-C21: indisponíveis (RN-075)', () => {
  test('todo motivo tem texto em pt-BR', () => {
    const textos = MOTIVOS_DE_INDISPONIBILIDADE.map(mensagemDeIndisponibilidade);
    expect(textos.every((t) => t.length > 10)).toBe(true);
    expect(mensagemDeIndisponibilidade('despublicado')).toBe('Este item não está mais disponível. Remova do carrinho.');
    expect(mensagemDeIndisponibilidade('sem_permissao')).toMatch(/não pode mais pedir/);
    expect(mensagemDeIndisponibilidade('beneficiario_inativo')).toMatch(/não está mais ativa/);
    expect(mensagemDeIndisponibilidade('beneficiario_sem_acesso')).toMatch(/não pode receber/);
  });
});

describe('CT-C22: prazo típico (RF-C10, RN-096)', () => {
  test.each([
    [null, null],
    [{ minutos: 0, minutosPorDia: 600, vinteQuatroSete: false }, null],
    [{ minutos: 60, minutosPorDia: 600, vinteQuatroSete: false }, 'até 1 hora útil'],
    [{ minutos: 61, minutosPorDia: 600, vinteQuatroSete: false }, 'até 2 horas úteis'],
    [{ minutos: 600, minutosPorDia: 600, vinteQuatroSete: false }, 'até 1 dia útil'],
    [{ minutos: 1200, minutosPorDia: 600, vinteQuatroSete: false }, 'até 2 dias úteis'],
    [{ minutos: 2, minutosPorDia: 0, vinteQuatroSete: false }, 'até 2 dias úteis'],
    [{ minutos: 60, minutosPorDia: 0, vinteQuatroSete: true }, 'até 1 hora'],
    [{ minutos: 240, minutosPorDia: 0, vinteQuatroSete: true }, 'até 4 horas'],
    [{ minutos: 1440, minutosPorDia: 0, vinteQuatroSete: true }, 'até 1 dia'],
    [{ minutos: 2881, minutosPorDia: 0, vinteQuatroSete: true }, 'até 3 dias'],
  ])('%j vira %s', (p, esperado) => {
    expect(prazoEmTexto(p)).toBe(esperado);
  });
});
