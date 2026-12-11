// Jobs da fila de saída com repositório e provedor falsos (spec 0005,
// CT-S31 a CT-S45): despacho, envio, novas tentativas, idempotência,
// bloqueio por nota privada (REV-031), tique e caminho do after().
import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { despacharEventos, planejarDespacho } from '@/lib/casos-de-uso/jobs/despachar';
import { chaveDeIdempotencia, enviarPendentes } from '@/lib/casos-de-uso/jobs/enviar';
import { CADENCIA_SEGUNDOS, IDADE_ENTREGA_PRESA_SEG, IDADE_EXECUCAO_PRESA_SEG, despacharAposCommit, executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import { ESCADA_SEGUNDOS } from '@/lib/dominio/filas/atraso';
import { criarProvedorEmailFalso } from '@/lib/integracoes/email/falso';
import { criarFilasFalsas, eventoDeExemplo } from './jobs-filas-falsas';

const T0 = Date.parse('2027-01-26T12:00:00Z');
const EMAIL = 'p1@exemplo.test'; // scan-secrets:allow (fictício)

function cenario(opcoes: { semProvedor?: boolean; plano?: 'pro' | 'hobby' } = {}) {
  const relogio = { agora: T0 };
  const banco = criarFilasFalsas(relogio);
  const email = criarProvedorEmailFalso();
  const logs: Array<[string, string, Record<string, unknown> | undefined]> = [];
  const dep: DependenciasTique = {
    filas: banco.filas, email: opcoes.semProvedor ? null : email, plano: opcoes.plano ?? 'pro',
    agora: () => new Date(relogio.agora), aleatorio: () => 0.5,
    log: { info: (e, c) => logs.push(['info', e, c]), erro: (e, c) => logs.push(['erro', e, c]) },
  };
  return { relogio, banco, email, dep, logs };
}

describe('planejarDespacho (CT-S31)', () => {
  test('app vira aviso, email vira linha, chat e perfil sem e-mail contam sem_destino', () => {
    const r = eventoDeExemplo({
      destinatarios: [
        { perfil_id: 'a', nome: 'A', email: EMAIL, canais: ['app', 'email', 'email'] },
        { perfil_id: 'b', nome: 'B', email: null, canais: ['email', 'slack', 'teams'] },
      ],
    });
    const p = planejarDespacho(r, 'https://exemplo.test/r/10');
    expect(p.avisos).toHaveLength(1);
    expect(p.linhas).toEqual([expect.objectContaining({ canal: 'email', destino: EMAIL, destinatario_id: 'a', imediato: false })]);
    expect(p.linhas[0]!.corpo).toContain('https://exemplo.test/r/10');
    expect(p.semDestino).toBe(3);
  });

  test('P1 e aprovação saem na hora; registro sensível não leva título', () => {
    expect(planejarDespacho(eventoDeExemplo({ prioridade: 'P1' })).linhas[0]!.imediato).toBe(true);
    expect(planejarDespacho(eventoDeExemplo({ tipo: 'aprovacao_solicitada', prioridade: null })).linhas[0]!.imediato).toBe(true);
    const s = planejarDespacho(eventoDeExemplo({ sensivel: true }));
    expect(JSON.stringify(s)).not.toContain('Título confidencial');
  });
});

describe('modelos no despacho (spec 0014, CT-X05; RF-X13)', () => {
  test('cada canal usa o modelo <evento>_<canal>; sem modelo, o texto fixo', () => {
    const modelos = new Map([
      ['nota_publica_email', { codigo: 'nota_publica_email', canal: 'email', assunto: 'E {{registro.numero}}', corpo: 'Corpo {{link}}' }],
    ]);
    const p = planejarDespacho(eventoDeExemplo(), 'https://exemplo.test/r/10', modelos);
    expect(p.linhas[0]).toMatchObject({ assunto: 'E INC-000010', corpo: 'Corpo https://exemplo.test/r/10' });
    expect(p.avisos[0]!.titulo).toBe(planejarDespacho(eventoDeExemplo()).avisos[0]!.titulo);
  });
  test('nota privada ignora o modelo e sensível não leva título pelo modelo', () => {
    const modelos = new Map([
      ['nota_privada_app', { codigo: 'nota_privada_app', canal: 'app', assunto: 'MODELO', corpo: 'MODELO' }],
      ['nota_publica_app', { codigo: 'nota_publica_app', canal: 'app', assunto: '{{registro.titulo}}!', corpo: '{{registro.titulo}}' }],
    ]);
    const privada = planejarDespacho(eventoDeExemplo({ tipo: 'nota_privada', destinatarios: [{ perfil_id: 'a', nome: 'A', email: null, canais: ['app'] }] }), undefined, modelos);
    expect(JSON.stringify(privada)).not.toContain('MODELO');
    const sensivel = planejarDespacho(eventoDeExemplo({ sensivel: true }), undefined, modelos);
    expect(JSON.stringify(sensivel)).not.toContain('Título confidencial');
  });
  test('o despacho lê os modelos uma vez por lote e só quando há evento', async () => {
    const { banco, dep } = cenario();
    banco.modelos.push({ codigo: 'nota_publica_app', canal: 'app', assunto: 'Do modelo', corpo: 'x' });
    expect(await despacharEventos(dep)).toMatchObject({ eventos: 0, webhooks: 0 });
    banco.eventos.push(eventoDeExemplo());
    await despacharEventos(dep);
    expect(banco.avisos.at(-1)!.titulo).toBe('Do modelo');
  });
});

describe('despacharEventos (CT-S32)', () => {
  test('conta o lote, grava fila e avisos e não despacha duas vezes', async () => {
    const { banco, dep } = cenario();
    banco.eventos.push(eventoDeExemplo({ suprimidos: 2 }), eventoDeExemplo({ tarefa: 11 }));
    const c = await despacharEventos(dep);
    expect(c).toEqual({ eventos: 2, novas: 2, agrupadas: 0, app: 2, suprimidos: 2, sem_destino: 0, ja_despachados: 0, webhooks: 2 });
    expect(banco.webhooksEnfileirados).toHaveLength(2);
    expect(await despacharEventos(dep)).toMatchObject({ eventos: 0 });
    expect(banco.fila.map((l) => l.estado)).toEqual(['pendente', 'pendente']);
  });

  test('evento já despachado por outra instância conta ja_despachados', async () => {
    const { banco, dep } = cenario();
    const e = eventoDeExemplo();
    banco.eventos.push(e);
    const reservarOriginal = banco.filas.despacharEmTransacao;
    banco.filas.despacharEmTransacao = (fn) => reservarOriginal(async (tx) => {
      const [r] = await tx.reservarEventos(1);
      await tx.gravarDespacho(r!.evento.id, [], []);
      e.despachado = false; // simula a corrida: a reserva já tinha devolvido o evento
      return fn({
        reservarEventos: async () => [r!], gravarDespacho: async () => ({ novas: 0, agrupadas: 0, app: 0, ja_despachado: true }),
        modelosAtivos: async () => [], enfileirarWebhooks: async () => 0, destinosDeCanal: async () => [],
      });
    });
    expect(await despacharEventos(dep)).toMatchObject({ eventos: 1, ja_despachados: 1, novas: 0 });
  });
});

describe('enviarPendentes', () => {
  async function comUmaLinha(opcoes: Parameters<typeof cenario>[0] = {}, prioridade = 'P1') {
    const c = cenario(opcoes);
    c.banco.eventos.push(eventoDeExemplo({ prioridade }));
    await despacharEventos(c.dep);
    return c;
  }

  test('CT-S33 sucesso: enviado com o id do provedor e chave estável sem dado legível', async () => {
    const { banco, dep, email } = await comUmaLinha();
    expect(await enviarPendentes(dep)).toMatchObject({ reservados: 1, enviados: 1 });
    const l = banco.fila[0]!;
    expect([l.estado, l.id_externo, l.tentativas]).toEqual(['enviado', 'falso-1', 1]);
    const esperada = `feedsm-${createHash('sha256').update(`${l.id_evento}:email:${EMAIL}`).digest('hex')}`;
    expect(email.chamadas[0]!.chave).toBe(esperada);
    expect(chaveDeIdempotencia(l)).toBe(esperada);
    expect(esperada).not.toContain('exemplo');
    expect(await enviarPendentes(dep)).toMatchObject({ reservados: 0 });
  });

  test('CT-S34 falha transitória: falhou com a próxima da escada e Retry-After', async () => {
    const { banco, dep, email } = await comUmaLinha();
    email.programar({ tipo: 'falha', transitoria: true, codigo: 'resend:429:rate_limit_exceeded', retryAfterSeg: 600 });
    expect(await enviarPendentes(dep)).toMatchObject({ repetir: 1 });
    const l = banco.fila[0]!;
    expect([l.estado, l.erro, l.proxima - T0]).toEqual(['falhou', 'resend:429:rate_limit_exceeded', 600_000]);
  });

  test('CT-S35 escada inteira: seis tentativas com a mesma chave e depois dead_letter, sem nova tentativa', async () => {
    const { banco, dep, email, relogio } = await comUmaLinha();
    const falha = { tipo: 'falha', transitoria: true, codigo: 'resend:503:service_unavailable' } as const;
    email.programar(falha, falha, falha, falha, falha, falha);
    const esperas: number[] = [];
    for (let i = 0; i < 6; i++) {
      await enviarPendentes(dep);
      const l = banco.fila[0]!;
      if (l.estado === 'falhou') esperas.push((l.proxima - relogio.agora) / 1000);
      relogio.agora = l.proxima;
    }
    expect(esperas).toEqual([...ESCADA_SEGUNDOS]);
    expect([banco.fila[0]!.estado, banco.fila[0]!.tentativas]).toEqual(['dead_letter', 6]);
    expect(new Set(email.chamadas.map((c) => c.chave)).size).toBe(1);
    relogio.agora += 86_400_000;
    expect(await enviarPendentes(dep)).toMatchObject({ reservados: 0 });
    expect(email.chamadas).toHaveLength(6);
  });

  test('CT-S36 falha definitiva vai direto para dead_letter', async () => {
    const { banco, dep, email } = await comUmaLinha();
    email.programar({ tipo: 'falha', transitoria: false, codigo: 'resend:422:validation_error' });
    expect(await enviarPendentes(dep)).toMatchObject({ dead_letter: 1 });
    expect(banco.fila[0]!.estado).toBe('dead_letter');
  });

  test('CT-S37 linha bloqueada por nota privada nunca é reservada nem enviada (REV-031)', async () => {
    const { banco, dep, email, relogio } = await comUmaLinha();
    banco.fila[0]!.estado = 'bloqueada_nota_privada';
    for (let i = 0; i < 5; i++) {
      expect(await enviarPendentes(dep)).toMatchObject({ reservados: 0 });
      expect(await executarTique(dep, { chaveExecucao: `b-${i}` })).toMatchObject({ status: 'ok' });
      relogio.agora += 3_600_000;
    }
    expect(email.chamadas).toHaveLength(0);
    expect([banco.fila[0]!.estado, banco.fila[0]!.tentativas]).toEqual(['bloqueada_nota_privada', 0]);
  });

  test('CT-S38 sem provedor nada vai à rede e a tentativa não é gasta', async () => {
    const { banco, dep, email } = await comUmaLinha({ semProvedor: true });
    expect(await enviarPendentes(dep)).toMatchObject({ sem_provedor: 1 });
    const l = banco.fila[0]!;
    expect([l.estado, l.tentativas, l.proxima - T0]).toEqual(['pendente', 0, 3_600_000]);
    expect(email.chamadas).toHaveLength(0);
  });

  test('CT-S39 canal de chat sem adaptador volta a pendente', async () => {
    const { banco, dep, email } = await comUmaLinha();
    banco.fila[0]!.canal = 'slack';
    expect(await enviarPendentes(dep)).toMatchObject({ sem_provedor: 1 });
    expect(email.chamadas).toHaveLength(0);
  });

  test('CT-S40 adaptador que lança vira falha transitória', async () => {
    const { banco, dep, email } = await comUmaLinha();
    email.programar('lancar');
    expect(await enviarPendentes(dep)).toMatchObject({ repetir: 1 });
    expect(banco.fila[0]!.erro).toBe('falso:excecao');
  });

  test('CT-S41 prazo esgotado devolve as linhas restantes sem gastar tentativa', async () => {
    const { banco, dep, email } = await comUmaLinha();
    expect(await enviarPendentes(dep, { prazo: new Date(T0) })).toMatchObject({ reservados: 1, devolvidos: 1 });
    expect([banco.fila[0]!.estado, banco.fila[0]!.tentativas]).toEqual(['pendente', 0]);
    expect(email.chamadas).toHaveLength(0);
  });

  test('CT-S42 linha tirada de enviando por outra mão não é sobrescrita e conta perdidos', async () => {
    const { banco, dep } = await comUmaLinha();
    const concluir = banco.filas.concluirEnvio;
    banco.filas.concluirEnvio = async (id, ...resto) => {
      banco.fila.find((l) => l.id === id)!.estado = 'descartado';
      return concluir(id, ...resto);
    };
    expect(await enviarPendentes(dep)).toMatchObject({ enviados: 1, perdidos: 1 });
    expect(banco.fila[0]!.estado).toBe('descartado');
  });

  test('duas execuções simultâneas não enviam a mesma linha duas vezes', async () => {
    const { dep, email } = await comUmaLinha();
    const [a, b] = await Promise.all([enviarPendentes(dep), enviarPendentes(dep)]);
    expect(a.reservados + b.reservados).toBe(1);
    expect(email.chamadas).toHaveLength(1);
  });

  test('linha comum espera os 2 min do agrupamento antes de sair', async () => {
    const { dep, relogio } = await comUmaLinha({}, 'P3');
    expect(await enviarPendentes(dep)).toMatchObject({ reservados: 0 });
    relogio.agora += 120_000;
    expect(await enviarPendentes(dep)).toMatchObject({ enviados: 1 });
  });
});

describe('executarTique (CT-S43 e CT-S44)', () => {
  test('CT-S43 roda as etapas, grava a execução e não repete a mesma ocorrência', async () => {
    const { banco, dep, logs } = cenario();
    banco.eventos.push(eventoDeExemplo({ prioridade: 'P1' }));
    const r = await executarTique(dep, { chaveExecucao: 'ce-1', prazoMs: 100_000 });
    expect(r.status).toBe('ok');
    const ex = banco.execucoes[0]!;
    expect(ex).toMatchObject({ resultado: 'ok', itens: 3 + 1 + 1, erro: undefined });
    expect(ex.detalhes).toMatchObject({
      cadencia_segundos: 60,
      etapas: {
        sla: { resultado: 'ok', alertas: 2 }, despacho: { resultado: 'ok', eventos: 1 }, envios: { resultado: 'ok', enviados: 1 },
        entregas_presas: { resultado: 'ok', fechadas: 0 },
        entradas: { resultado: 'pendente_de_spec' }, webhooks_saida: { resultado: 'desligada' }, segredos: { resultado: 'desligada' }, antivirus: { resultado: 'pendente_de_spec' },
      },
    });
    expect(await executarTique(dep, { chaveExecucao: 'ce-1' })).toEqual({ status: 'repetido' });
    expect(banco.execucoes).toHaveLength(1);
    expect(logs.map((l) => l[1])).toEqual(['job.tique', 'job.tique']);
    expect(JSON.stringify(logs)).not.toContain('exemplo.test');
  });

  test('cadência do Hobby e despacho em vários lotes', async () => {
    const { banco, dep } = cenario({ plano: 'hobby' });
    for (let i = 0; i < 150; i++) banco.eventos.push(eventoDeExemplo({ destinatarios: [] }));
    await executarTique(dep);
    expect(banco.execucoes[0]!.detalhes).toMatchObject({ cadencia_segundos: CADENCIA_SEGUNDOS.hobby, etapas: { despacho: { eventos: 150 } } });
    expect(banco.execucoes[0]!.chave).toBeUndefined();
  });

  test('CT-S44 erro numa etapa deixa parcial; em todas, erro; o código vai para o log sem mensagem', async () => {
    const { banco, dep, logs } = cenario();
    banco.falhas.sla = Object.assign(new Error('relation x does not exist'), { code: '42P01' });
    expect(await executarTique(dep)).toMatchObject({ status: 'parcial' });
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'parcial', erro: '1 etapa(s) com erro' });
    expect(logs.find((l) => l[0] === 'erro')).toEqual(['erro', 'job.etapa', { job: 'tique.sla', execucao_id: 1, codigo_erro: '42P01' }]);
    banco.falhas.despacho = new TypeError('x');
    banco.falhas.envios = 'texto' as unknown as Error;
    expect(await executarTique(dep)).toMatchObject({ status: 'parcial' });
    banco.falhas.entregas = new Error('y');
    const r = await executarTique(dep);
    expect(r).toMatchObject({ status: 'erro', etapas: { despacho: { codigo: 'TypeError' }, envios: { codigo: 'desconhecido' } } });
  });
});

describe('fecho da execução presa (PEND-029, CT-S56)', () => {
  test('CT-S56 a execução presa vira erro abandonada antes da nova, e a contagem vai para detalhes', async () => {
    const { banco, dep } = cenario();
    banco.execucoes.push({ id: 1, resultado: 'em_execucao', presa: true });
    const r = await executarTique(dep);
    expect(r).toMatchObject({ status: 'ok', execucaoId: 2 });
    expect(banco.execucoes[0]).toMatchObject({ resultado: 'erro', erro: 'abandonada' });
    expect(banco.execucoes[1]!.detalhes).toMatchObject({ abandonadas_fechadas: 1 });
  });

  test('CT-S57 falha no fecho vai para o log e o tique roda mesmo assim', async () => {
    const { banco, dep, logs } = cenario();
    banco.falhas.fechar = Object.assign(new Error('x'), { code: '57014' });
    expect(await executarTique(dep)).toMatchObject({ status: 'ok' });
    expect(banco.execucoes[0]!.detalhes).toMatchObject({ abandonadas_fechadas: 0 });
    expect(logs.find((l) => l[0] === 'erro')).toEqual(['erro', 'job.etapa', { job: 'tique.fecho', codigo_erro: '57014' }]);
  });

  test('a idade é três vezes o maxDuration da rota', () => {
    expect(IDADE_EXECUCAO_PRESA_SEG).toBe(360);
    expect(IDADE_ENTREGA_PRESA_SEG).toBe(900);
  });

  test('CT-S61 entrega de webhook presa em processando vira erro, sem reprocessar, e a contagem vai para detalhes (spec 0006)', async () => {
    const { banco, dep, logs } = cenario();
    banco.entregas.push({ estado: 'processando', presa: true }, { estado: 'processando' }, { estado: 'pendente', presa: true });
    const r = await executarTique(dep);
    expect(r).toMatchObject({ status: 'ok', etapas: { entregas_presas: { resultado: 'ok', fechadas: 1 } } });
    expect(banco.entregas.map((e) => e.estado)).toEqual(['erro', 'processando', 'pendente']);
    expect(banco.execucoes[0]!.detalhes).toMatchObject({ etapas: { entregas_presas: { fechadas: 1 } } });
    banco.falhas.entregas = Object.assign(new Error('x'), { code: '57014' });
    expect(await executarTique(dep)).toMatchObject({ status: 'parcial', etapas: { entregas_presas: { resultado: 'erro', codigo: '57014' } } });
    expect(logs.find((l) => l[0] === 'erro')).toEqual(['erro', 'job.etapa', { job: 'tique.entregas_presas', execucao_id: 2, codigo_erro: '57014' }]);
  });
});

describe('despacharAposCommit (CT-S45)', () => {
  test('despacha e envia só o registro da ação, e o tique não reenvia', async () => {
    const { banco, dep, email, logs } = cenario();
    banco.eventos.push(eventoDeExemplo({ tarefa: 10, prioridade: 'P1' }), eventoDeExemplo({ tarefa: 11, prioridade: 'P1' }));
    await despacharAposCommit(dep, 10);
    expect(email.chamadas).toHaveLength(1);
    expect(banco.eventos.map((e) => e.despachado)).toEqual([true, false]);
    await executarTique(dep);
    expect(email.chamadas).toHaveLength(2);
    expect(email.entregues.size).toBe(2);
    expect(logs[0]).toEqual(['info', 'job.pos_commit', { job: 'pos_commit', tarefa_id: 10, status: 200 }]);
    await despacharAposCommit(dep, 99);
    expect(logs.at(-1)).toEqual(['info', 'job.pos_commit', { job: 'pos_commit', tarefa_id: 99, status: 204 }]);
  });

  test('envio do pós-commit para antes de vencer a reserva', async () => {
    const { banco, dep, email, relogio } = cenario();
    banco.eventos.push(eventoDeExemplo({ tarefa: 10, prioridade: 'P1' }));
    const enviar = email.enviar.bind(email);
    email.enviar = async (...a) => { relogio.agora += 61_000; return enviar(...a); };
    banco.eventos.push(eventoDeExemplo({ tarefa: 10, prioridade: 'P1' }));
    await despacharAposCommit(dep, 10);
    expect(email.chamadas).toHaveLength(1);
    expect(banco.fila.map((l) => [l.estado, l.tentativas])).toEqual([['enviado', 1], ['pendente', 0]]);
  });

  test('erro vai para o log e não lança', async () => {
    const { banco, dep, logs } = cenario();
    banco.falhas.despacho = Object.assign(new Error('x'), { code: '57014' });
    await expect(despacharAposCommit(dep, 10)).resolves.toBeUndefined();
    expect(logs).toEqual([['erro', 'job.pos_commit', { job: 'pos_commit', tarefa_id: 10, codigo_erro: '57014' }]]);
  });
});
