// Log estruturado e correlação (spec 0001: RF-F04, RF-F05; CT-007 a CT-011).
import { describe, expect, test } from 'vitest';
import { ehUuid, idCorrelacaoDe, idCurto } from '@/lib/observabilidade/correlacao';
import { criarLog, montarEvento, montarVersao, pilhaSemMensagem, type Nivel } from '@/lib/observabilidade/log';

const BASE = { instalacao: 'seu-slug', versao: '0.1.0+abc1234', agora: () => new Date('2026-12-05T13:42:07.118Z') };

describe('correlação (SD-081)', () => {
  test('aceita UUID recebido e o devolve em minúsculas (CT-007)', () => {
    expect(idCorrelacaoDe('0B9E6C1E-1F2A-4C3D-8E4F-5A6B7C8D9E0F')).toBe('0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f');
  });

  test('gera um novo para valor ausente, inválido ou com injeção (CT-008)', () => {
    const gerar = () => '11111111-2222-4333-8444-555555555555';
    for (const recebido of [null, undefined, '', 'abc', '0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f\nx: y', "' or 1=1 --"]) {
      expect(idCorrelacaoDe(recebido, gerar)).toBe(gerar());
    }
    expect(ehUuid(idCorrelacaoDe(null))).toBe(true);
  });

  test('forma curta com 8 caracteres (SD-011)', () => {
    expect(idCurto('0b9e6c1e-1f2a-4c3d-8e4f-5a6b7c8d9e0f')).toBe('0b9e6c1e');
  });
});

describe('log (SD-080, SD-082)', () => {
  test('uma linha JSON com os campos fixos (CT-009)', () => {
    const linhas: string[] = [];
    const log = criarLog({ ...BASE, nivelMinimo: 'info', escrever: (l) => linhas.push(l) });
    log.info('registro.estado_alterado', { id_correlacao: 'x', status: 200, ator_tipo: 'usuario' });
    expect(linhas).toHaveLength(1);
    expect(JSON.parse(linhas[0]!)).toEqual({
      ts: '2026-12-05T13:42:07.118Z', nivel: 'info', evento: 'registro.estado_alterado', instalacao: 'seu-slug',
      versao: '0.1.0+abc1234', id_correlacao: 'x', status: 200, ator_tipo: 'usuario',
    });
  });

  test('campo fora da lista fechada é descartado e contado: e-mail e corpo não passam (CT-010)', () => {
    const campos = { email: 'usuario.a@example.com', corpo: '{"senha":"x"}', titulo: 'Impressora', rota: '/api/saude' };
    const evento = montarEvento('erro', 'saude.falhou', campos, BASE);
    const texto = JSON.stringify(evento);
    expect(texto).not.toContain('usuario.a@example.com');
    expect(texto).not.toContain('senha');
    expect(texto).not.toContain('Impressora');
    expect(evento.rota).toBe('/api/saude');
    expect(evento.campos_descartados).toBe(3);
  });

  test('pilha só em erro; número legível só em aviso e erro; objeto aninhado descartado', () => {
    expect(montarEvento('info', 'a.b', { pilha: 'p', tarefa_numero: 'INC0004512' }, BASE).campos_descartados).toBe(2);
    const aviso = montarEvento('aviso', 'a.b', { pilha: 'p', tarefa_numero: 'INC0004512' }, BASE);
    expect(aviso.tarefa_numero).toBe('INC0004512');
    expect(aviso.pilha).toBeUndefined();
    expect(montarEvento('erro', 'a.b', { pilha: 'p' }, BASE).pilha).toBe('p');
    expect(montarEvento('erro', 'a.b', { rota: { x: 1 } } as never, BASE).campos_descartados).toBe(1);
  });

  test('nome de evento fora do padrão modulo.acao vira log.evento_invalido', () => {
    expect(montarEvento('info', 'Usuario Marina entrou', undefined, BASE).evento).toBe('log.evento_invalido');
  });

  test('nível mínimo filtra e erro vai para a saída de erro (CT-011)', () => {
    const saida: Array<[string, Nivel]> = [];
    const log = criarLog({ ...BASE, nivelMinimo: 'aviso', escrever: (l, n) => saida.push([l, n]) });
    log.debug('a.b');
    log.info('a.b');
    log.aviso('a.b');
    log.erro('a.b');
    expect(saida.map(([, n]) => n)).toEqual(['aviso', 'erro']);
  });

  test('versão com SHA curto (SD-080)', () => {
    expect(montarVersao('0.1.0', 'a1b2c3d4e5f6')).toBe('0.1.0+a1b2c3d');
    expect(montarVersao('0.1.0', undefined)).toBe('0.1.0');
  });

  test('pilha sem a mensagem, que pode ecoar dado do banco (SD-082)', () => {
    const erro = new Error('duplicate key value violates unique constraint (email)=(usuario.a@example.com)');
    const pilha = pilhaSemMensagem(erro);
    expect(pilha).toBeDefined();
    expect(pilha).not.toContain('usuario.a@example.com');
    expect(pilha!.startsWith('Error')).toBe(true);
    expect(pilhaSemMensagem('texto')).toBeUndefined();
  });
});
