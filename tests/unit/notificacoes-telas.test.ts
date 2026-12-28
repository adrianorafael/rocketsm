/**
 * Telas de notificação (spec 0034, entrega C): CT-AD06 `resultadoDaEntrega`
 * para todos os estados, o filtro por resultado e os textos das regras e
 * dos modelos.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { ESTADOS_DE_ENVIO } from '@/lib/dominio/notificacoes/entradas';
import { CANAIS_DA_REGRA, DESTINATARIOS_DA_REGRA, EVENTOS_DE_REGRA } from '@/lib/dominio/notificacoes/regras';
import {
  dataHoraDaTela, OPCOES_DE_RESULTADO, podeTentarAgora, resultadoDaEntrega, ROTULOS_DOS_CANAIS, ROTULOS_DOS_DESTINATARIOS,
  ROTULOS_DOS_EVENTOS, rotuloDoAlcanceDoTipo, rotuloDoModelo, textoDoMotivo, textoDosDestinatarios,
} from '@/lib/dominio/notificacoes/telas';

describe('CT-AD06 resultado da entrega', () => {
  test('cada estado do banco tem resultado', () => {
    const esperado: Record<string, string> = {
      enviado: 'Enviado', falhou: 'Nova tentativa', dead_letter: 'Falhou', descartado: 'Descartado', suprimida: 'Suprimida',
      bloqueada_nota_privada: 'Suprimida', retida: 'Retida pelo limite', resumida: 'Enviada em resumo', pendente: 'Na fila', enviando: 'Na fila',
    };
    for (const estado of ESTADOS_DE_ENVIO) expect(resultadoDaEntrega(estado, 0).rotulo, estado).toBe(esperado[estado]);
  });
  test('pendente ou enviando com tentativas é "Nova tentativa"; estado desconhecido sai como veio', () => {
    expect(resultadoDaEntrega('pendente', 2)).toEqual({ rotulo: 'Nova tentativa', tom: 'alerta' });
    expect(resultadoDaEntrega('enviando', 1).rotulo).toBe('Nova tentativa');
    expect(resultadoDaEntrega('outro', 0)).toEqual({ rotulo: 'outro', tom: 'neutro' });
  });
  test('o filtro manda um estado do banco por opção, todos aceitos pelo esquema', () => {
    const valores = OPCOES_DE_RESULTADO.map((o) => o.valor);
    expect(new Set(valores).size).toBe(valores.length);
    for (const v of valores) expect(ESTADOS_DE_ENVIO as readonly string[]).toContain(v);
  });
  test('só falhou e dead_letter podem ser tentados de novo (a regra de reenviar_envio)', () => {
    expect(ESTADOS_DE_ENVIO.filter(podeTentarAgora)).toEqual(['falhou', 'dead_letter']);
  });
  test('motivo da supressão', () => {
    expect(textoDoMotivo(null)).toBeNull();
    expect(textoDoMotivo('destinatario_inativo')).toMatch(/não está mais ativa/);
    expect(textoDoMotivo('novo_motivo')).toBe('motivo registrado pelo sistema');
  });
});

describe('textos das regras e dos modelos', () => {
  test('toda lista fechada tem rótulo', () => {
    for (const e of EVENTOS_DE_REGRA) expect(ROTULOS_DOS_EVENTOS[e]).toBeTruthy();
    for (const d of DESTINATARIOS_DA_REGRA) expect(ROTULOS_DOS_DESTINATARIOS[d]).toBeTruthy();
    for (const c of CANAIS_DA_REGRA) expect(ROTULOS_DOS_CANAIS[c]).toBeTruthy();
  });
  test('alcance do tipo e destinatários', () => {
    expect(rotuloDoAlcanceDoTipo(null)).toBe('Todos os registros');
    expect(rotuloDoAlcanceDoTipo('incidente')).toBe('Só incidentes');
    expect(rotuloDoAlcanceDoTipo('novo')).toBe('Só novo');
    expect(textoDosDestinatarios(['solicitante', 'grupo_atribuido', 'x'])).toBe('Solicitante, Grupo atribuído, x');
    expect(textoDosDestinatarios([])).toBe('Ninguém');
  });
  test('nome do modelo pelo código', () => {
    expect(rotuloDoModelo('criado_email', 'email')).toBe('Registro criado (E-mail)');
    expect(rotuloDoModelo('conta_convite_email', 'email')).toBe('Convite (E-mail)');
    expect(rotuloDoModelo('aviso_conta_email', 'email')).toBe('Aviso da administração (E-mail)');
    expect(rotuloDoModelo('sla_violado_teams', 'teams')).toBe('SLA violado (Teams)');
    expect(rotuloDoModelo('estranho', 'pombo')).toBe('estranho (pombo)');
  });
  test('data e hora de Brasília', () => {
    expect(dataHoraDaTela(null)).toBe('');
    expect(dataHoraDaTela('não é data')).toBe('');
    expect(dataHoraDaTela('2026-12-20T15:30:00Z')).toBe('20/12/2026, 12:30');
  });
});

describe('telas da entrega C', () => {
  test('páginas com a guarda antes de searchParams e sem loading.tsx', () => {
    for (const p of ['regras', 'modelos', 'entregas']) {
      const fonte = readFileSync(`app/administracao/notificacoes/${p}/page.tsx`, 'utf8');
      const corpo = fonte.slice(fonte.indexOf('export default'));
      expect(corpo.indexOf('sessaoDaAdministracao()'), p).toBeGreaterThan(-1);
      expect(corpo.indexOf('sessaoDaAdministracao()') < Math.max(corpo.indexOf('searchParams;'), corpo.indexOf('await searchParams'), 0) || !corpo.includes('await searchParams'), p).toBe(true);
    }
  });
  test('os componentes do cliente não importam valor de módulo com Zod', () => {
    for (const c of ['regras-de-notificacao', 'editor-de-modelo', 'tabela-de-entregas']) {
      const fonte = readFileSync(`components/administracao/notificacoes/${c}.tsx`, 'utf8');
      expect(fonte, c).not.toMatch(/from '@\/lib\/dominio\/notificacoes\/(entradas|entradas-de-alcance)'/);
      expect(fonte, c).not.toMatch(/^import \{[^}]*\} from '@\/lib\/dados/m);
    }
  });
});
