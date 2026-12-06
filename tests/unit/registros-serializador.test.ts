// Serializador único de saída (spec 0004: RF-N16; CT-N15, CT-N16; ADR 0006, RN-035, RN-351).
// Teste de propriedade com gerador semeado: notas aleatórias, marcadores
// únicos nos corpos privados, conferência sobre o JSON inteiro da saída.
import { describe, expect, test } from 'vitest';
import {
  type NotaParaSaida,
  notaVisivel,
  type RegistroParaSaida,
  serializarRegistro,
} from '@/lib/dominio/registros/serializador';

/** Gerador pseudoaleatório determinístico (mulberry32): a mesma semente reproduz a falha. */
function gerador(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const REGISTRO: RegistroParaSaida = {
  id: 7,
  numero: 'INC0000007',
  tipo: 'incidente',
  estado: 'em_atendimento',
  motivoEspera: null,
  titulo: 'VPN não conecta',
  descricao: 'Desde cedo',
  urgencia: 'alta',
  impacto: 'medio-SEGREDO-IMPACTO',
  prioridade: 'P1-SEGREDO-PRIORIDADE',
  solicitanteId: '00000000-0000-0000-0000-000000000010',
  grupoAtribuidoId: 424242,
  responsavelId: 'responsavel-SEGREDO',
  categoriaId: 3,
  servicoId: null,
  sistemasAfetados: 'VPN',
  reatribuicoes: 919191,
  reaberturas: 818181,
  motivoCancelamentoId: 717171,
  observacaoCancelamento: 'observacao-SEGREDO',
  versao: 4,
  resolvidoEm: null,
  fechadoEm: null,
  criadoEm: '2026-12-05T12:00:00Z',
  atualizadoEm: '2026-12-05T13:00:00Z',
};

const SEGREDOS_DO_REGISTRO = ['SEGREDO-IMPACTO', 'SEGREDO-PRIORIDADE', '424242', 'responsavel-SEGREDO', '919191', '818181', '717171', 'observacao-SEGREDO'];
const CHAVES_INTERNAS = ['prioridade', 'impacto', 'grupoAtribuidoId', 'responsavelId', 'reatribuicoes', 'reaberturas', 'motivoCancelamentoId', 'observacaoCancelamento', 'interno', 'excluida', 'oculta'];

function notasAleatorias(sorteio: () => number, quantidade: number): NotaParaSaida[] {
  return Array.from({ length: quantidade }, (_, i) => {
    const privada = sorteio() < 0.5;
    const excluida = sorteio() < 0.2;
    const oculta = sorteio() < 0.2;
    const marcador = `${privada ? 'PRIVADA' : excluida || oculta ? 'RETIRADA' : 'PUBLICA'}-${i}-${Math.floor(sorteio() * 1e9)}`;
    return {
      id: i + 1,
      privada,
      autorId: sorteio() < 0.1 ? null : `autor-${i}`,
      corpo: `Texto ${marcador} da nota`,
      criadoEm: '2026-12-05T12:00:00Z',
      editadaEm: sorteio() < 0.3 ? '2026-12-05T12:05:00Z' : null,
      excluidaEm: excluida ? '2026-12-05T12:10:00Z' : null,
      ocultaEm: oculta ? '2026-12-05T12:11:00Z' : null,
    };
  });
}

function chavesDe(valor: unknown, acumulado = new Set<string>()): Set<string> {
  if (Array.isArray(valor)) valor.forEach((v) => chavesDe(v, acumulado));
  else if (valor && typeof valor === 'object') {
    for (const [k, v] of Object.entries(valor)) {
      acumulado.add(k);
      chavesDe(v, acumulado);
    }
  }
  return acumulado;
}

describe('serializador único de saída (CT-N15, CT-N16)', () => {
  test('propriedade: em 500 casos aleatórios, nenhuma nota privada nem campo interno sai para quem não lê o interno', () => {
    for (let semente = 1; semente <= 500; semente++) {
      const sorteio = gerador(semente);
      const notas = notasAleatorias(sorteio, Math.floor(sorteio() * 30));
      const json = JSON.stringify(serializarRegistro(REGISTRO, notas, { podeLerInterno: false }));
      const contexto = `semente ${semente}`;
      expect(json, contexto).not.toMatch(/PRIVADA-/);
      expect(json, contexto).not.toMatch(/RETIRADA-/);
      for (const segredo of SEGREDOS_DO_REGISTRO) expect(json, `${contexto}: ${segredo}`).not.toContain(segredo);
      const chaves = chavesDe(JSON.parse(json));
      for (const chave of CHAVES_INTERNAS) expect(chaves.has(chave), `${contexto}: ${chave}`).toBe(false);
      // Toda nota pública ativa sai, e nenhuma nota sai como interna.
      const publicasAtivas = notas.filter((n) => !n.privada && !n.excluidaEm && !n.ocultaEm);
      const saida = JSON.parse(json) as { notas: { id: number; visibilidade: string }[] };
      expect(saida.notas.map((n) => n.id), contexto).toEqual(publicasAtivas.map((n) => n.id));
      expect(saida.notas.every((n) => n.visibilidade === 'publica'), contexto).toBe(true);
    }
  });

  test('propriedade: quem lê o interno recebe todas as notas, marcadas, e o bloco interno', () => {
    for (let semente = 1; semente <= 200; semente++) {
      const sorteio = gerador(semente);
      const notas = notasAleatorias(sorteio, Math.floor(sorteio() * 30));
      const saida = serializarRegistro(REGISTRO, notas, { podeLerInterno: true });
      expect(saida.notas).toHaveLength(notas.length);
      saida.notas.forEach((n, i) => {
        const original = notas[i]!;
        expect(n.visibilidade).toBe(original.privada ? 'interna' : 'publica');
        expect(n.excluida).toBe(original.excluidaEm !== null);
        expect(n.oculta).toBe(original.ocultaEm !== null);
      });
      expect(saida.interno?.prioridade).toBe(REGISTRO.prioridade);
    }
  });

  test('allowlist: campo novo no registro de entrada não sai sem decisão', () => {
    const comCampoNovo = { ...REGISTRO, campoNovoDoBanco: 'NAO-DEVE-SAIR' } as RegistroParaSaida;
    for (const podeLerInterno of [false, true]) {
      expect(JSON.stringify(serializarRegistro(comCampoNovo, [], { podeLerInterno }))).not.toContain('NAO-DEVE-SAIR');
    }
  });

  test('leitor sem a marca explícita conta como quem não lê o interno', () => {
    const notas = notasAleatorias(gerador(42), 10);
    const saida = serializarRegistro(REGISTRO, notas, { podeLerInterno: 'sim' as unknown as boolean });
    expect(saida.interno).toBeUndefined();
    expect(JSON.stringify(saida)).not.toMatch(/PRIVADA-/);
  });

  test('notaVisivel segue a mesma regra', () => {
    const [nota] = notasAleatorias(gerador(7), 1);
    const privada = { ...nota!, privada: true, excluidaEm: null, ocultaEm: null };
    expect(notaVisivel(privada, { podeLerInterno: false })).toBe(false);
    expect(notaVisivel(privada, { podeLerInterno: true })).toBe(true);
    expect(notaVisivel({ ...privada, privada: false }, { podeLerInterno: false })).toBe(true);
  });
});
