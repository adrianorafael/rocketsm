// Spec 0016, CT-Y03 e parte de CT-Y04: canal do Teams com repositório,
// envio e limite falsos (cartão, limite por URL, definitiva, transitória,
// prazo), despacho com canal de grupo e recifragem da chave de dados.
import { describe, expect, test } from 'vitest';
import { chaveDoCanal, criarCanalTeams, INTERVALO_DO_LIMITE_MS, type DependenciasCanalTeams } from '@/lib/casos-de-uso/jobs/canal-teams';
import { aadDoDadoCifrado, recifrarDadosCifrados } from '@/lib/casos-de-uso/jobs/dados-cifrados';
import { despacharEventos, planejarDespacho } from '@/lib/casos-de-uso/jobs/despachar';
import { enviarPendentes } from '@/lib/casos-de-uso/jobs/enviar';
import { executarTique, type DependenciasTique } from '@/lib/casos-de-uso/jobs/tique';
import type { SegredoARecifrar } from '@/lib/dados/filas';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';
import { aadDoCanalTeams } from '@/lib/dominio/notificacoes/canal-teams';
import type { ResultadoDoEnvio } from '@/lib/integracoes/http/saida';
import { criarFilasFalsas, eventoDeExemplo } from './jobs-filas-falsas';

const T0 = Date.parse('2026-12-11T12:00:00Z');
const URL_A = 'https://prod-01.exemplo.logic.azure.test/workflows/a/triggers/manual/paths/invoke?sig=AAAA';
const URL_B = 'https://prod-01.exemplo.logic.azure.test/workflows/b/triggers/manual/paths/invoke?sig=BBBB';

const cifraFalsa = (texto: string, aad: string) => ({ cifrado: Buffer.from(`${aad}|${texto}`), nonce: Buffer.alloc(12, 1) });
function decifraFalsa(cifrado: Buffer, _nonce: Buffer, aad: string): string {
  const [a, ...resto] = cifrado.toString().split('|');
  if (a !== aad) throw new Error('aad');
  return resto.join('|');
}

/** Limitador em memória com a semântica do Postgres: janela deslizante, conta toda tentativa de `permitir`. */
function limiteFalso(relogio: { agora: number }) {
  const marcas = new Map<string, number[]>();
  const chaves: string[] = [];
  const recentes = (regra: RegraDeLimite, valor: string) =>
    (marcas.get(`${regra.prefixo}:${valor}`) ?? []).filter((t) => t > relogio.agora - regra.janelaSegundos * 1000);
  return {
    chaves,
    limite: {
      async bloqueado(regra: RegraDeLimite, valor: string) {
        return recentes(regra, valor).length >= regra.maximo;
      },
      async permitir(regra: RegraDeLimite, valor: string) {
        const k = `${regra.prefixo}:${valor}`;
        chaves.push(k);
        const lista = [...recentes(regra, valor), relogio.agora];
        marcas.set(k, lista);
        return lista.length <= regra.maximo;
      },
    },
  };
}

function cenario(opcoes: { canais?: Record<number, string>; respostas?: ResultadoDoEnvio[] } = {}) {
  const relogio = { agora: T0 };
  const canais = opcoes.canais ?? { 7: URL_A };
  const postados: Array<{ url: string; corpo: string; em: number; cabecalhos: Record<string, string> }> = [];
  const respostas = [...(opcoes.respostas ?? [])];
  const { limite, chaves } = limiteFalso(relogio);
  const dep: DependenciasCanalTeams = {
    saida: {
      canalTeamsParaEnvio: async (g) => (canais[g] ? cifraFalsa(canais[g]!, aadDoCanalTeams(g)) : null),
    },
    decifrar: decifraFalsa,
    postar: async (url, corpo, cabecalhos) => {
      postados.push({ url, corpo, em: relogio.agora, cabecalhos });
      return respostas.shift() ?? { tipo: 'resposta', status: 202, retryAfter: null };
    },
    limite,
    agora: () => new Date(relogio.agora),
    esperar: async (ms) => { relogio.agora += ms; },
  };
  return { relogio, dep, postados, chaves, canal: criarCanalTeams(dep) };
}

const linha = (destino = 'grupo:7') => ({ destino, assunto: '[INC-1] Novo', corpo: 'Registro criado. Abrir: https://servicos.exemplo.test/r/1' });

describe('canal do Teams (RF-Y07)', () => {
  test('envia o cartão à URL decifrada, com JSON e chave do limite sem a URL', async () => {
    const { canal, postados, chaves } = cenario();
    expect(await canal.enviar(linha())).toEqual({ tipo: 'enviado' });
    expect(postados).toHaveLength(1);
    expect(postados[0]!.url).toBe(URL_A);
    expect(postados[0]!.cabecalhos).toEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(postados[0]!.corpo).attachments[0].content.body[0].text).toBe('\\[INC-1\\] Novo');
    expect(chaves).toEqual([`teams_url:${chaveDoCanal(URL_A)}`]);
    expect(chaves.join()).not.toContain('azure');
  });

  test('destino malformado, canal removido e URL que não decifra são definitivos, sem rede', async () => {
    const { canal, dep, postados } = cenario({ canais: { 7: URL_A } });
    expect(await canal.enviar(linha('https://exemplo.test'))).toEqual({ tipo: 'falha', transitoria: false, codigo: 'destino_invalido' });
    expect(await canal.enviar(linha('grupo:8'))).toEqual({ tipo: 'falha', transitoria: false, codigo: 'canal_removido' });
    const outro = criarCanalTeams({ ...dep, saida: { canalTeamsParaEnvio: async () => cifraFalsa(URL_A, aadDoCanalTeams(9)) } });
    expect(await outro.enviar(linha())).toEqual({ tipo: 'falha', transitoria: false, codigo: 'canal_nao_decifrou' });
    expect(postados).toHaveLength(0);
  });

  test('status e falhas de rede pela regra do webhook de saída', async () => {
    const { canal } = cenario({
      respostas: [
        { tipo: 'resposta', status: 429, retryAfter: '30' }, { tipo: 'resposta', status: 503, retryAfter: null },
        { tipo: 'resposta', status: 302, retryAfter: null }, { tipo: 'resposta', status: 404, retryAfter: null },
        { tipo: 'falha', falha: 'destino_nao_publico' }, { tipo: 'falha', falha: 'dns' }, { tipo: 'falha', falha: 'tempo' },
      ],
    });
    const r = [];
    for (let i = 0; i < 7; i++) r.push(await canal.enviar(linha()));
    expect(r).toEqual([
      { tipo: 'falha', transitoria: true, codigo: 'http_429', retryAfterSeg: 30 },
      { tipo: 'falha', transitoria: true, codigo: 'http_503', retryAfterSeg: undefined },
      { tipo: 'falha', transitoria: false, codigo: 'http_302', retryAfterSeg: undefined },
      { tipo: 'falha', transitoria: false, codigo: 'http_404', retryAfterSeg: undefined },
      { tipo: 'falha', transitoria: false, codigo: 'destino_nao_publico' },
      { tipo: 'falha', transitoria: true, codigo: 'dns' },
      { tipo: 'falha', transitoria: true, codigo: 'tempo' },
    ]);
  });

  test('RN-594: nunca mais de 3 por segundo por URL; outra URL não espera', async () => {
    const { canal, postados } = cenario({ canais: { 7: URL_A, 8: URL_B } });
    for (let i = 0; i < 7; i++) expect(await canal.enviar(linha())).toEqual({ tipo: 'enviado' });
    expect(await canal.enviar(linha('grupo:8'))).toEqual({ tipo: 'enviado' });
    const deA = postados.filter((p) => p.url === URL_A).map((p) => p.em);
    for (const t of deA) expect(deA.filter((x) => x > t - 1000 && x <= t).length).toBeLessThanOrEqual(3);
    expect(deA.at(-1)! - T0).toBeGreaterThanOrEqual(2 * INTERVALO_DO_LIMITE_MS);
    // A linha do grupo 8 saiu sem esperar depois da última do grupo 7.
    expect(postados.at(-1)!.em).toBe(deA.at(-1));
  });

  test('sem vez dentro do prazo, volta sem enviar; limitador fora do ar também', async () => {
    const { canal, dep, relogio, postados } = cenario();
    for (let i = 0; i < 3; i++) await canal.enviar(linha());
    expect(await canal.enviar(linha(), new Date(relogio.agora + 100))).toEqual({ tipo: 'sem_vez' });
    const quebrado = criarCanalTeams({ ...dep, limite: { bloqueado: async () => { throw new Error('banco'); }, permitir: async () => true } });
    expect(await quebrado.enviar(linha())).toEqual({ tipo: 'sem_vez' });
    expect(postados).toHaveLength(3);
  });

  test('sem prazo, espera no máximo esperaMaximaMs (padrão 5 s) e usa o relógio real', async () => {
    const { dep } = cenario();
    const sempreBloqueado = { bloqueado: async () => true, permitir: async () => false };
    let esperado = 0;
    const canal = criarCanalTeams({
      ...dep, limite: sempreBloqueado, agora: () => new Date(T0 + esperado), esperar: async (ms) => { esperado += ms; },
    });
    expect(await canal.enviar(linha())).toEqual({ tipo: 'sem_vez' });
    expect(esperado).toBeLessThanOrEqual(5_000);
    expect(esperado).toBeGreaterThan(4_000);
    // Sem `agora` nem `esperar` injetados: o padrão com prazo já vencido não espera.
    const real = criarCanalTeams({ saida: dep.saida, decifrar: dep.decifrar, postar: dep.postar, limite: sempreBloqueado });
    expect(await real.enviar(linha(), new Date(Date.now() - 1))).toEqual({ tipo: 'sem_vez' });
  });

  test('o padrão de espera usa o temporizador', async () => {
    const { dep } = cenario();
    let vezes = 0;
    const umaVez = { bloqueado: async () => vezes++ === 0, permitir: async () => true };
    const canal = criarCanalTeams({ saida: dep.saida, decifrar: dep.decifrar, postar: dep.postar, limite: umaVez });
    expect(await canal.enviar(linha())).toEqual({ tipo: 'enviado' });
  });
});

describe('envio da fila com o canal (RF-Y07)', () => {
  function fila(respostas?: ResultadoDoEnvio[]) {
    const c = cenario({ respostas });
    const banco = criarFilasFalsas(c.relogio);
    const push = (destino: string) => banco.fila.push({
      id: banco.fila.length + 1, id_evento: `e0000000-0000-4000-8000-00000000000${banco.fila.length}`, canal: 'teams', destino,
      destinatario_id: null, tarefa_id: 1, assunto: 'A', corpo: 'C', tentativas: 0, estado: 'pendente', proxima: c.relogio.agora,
    });
    return { ...c, banco, push };
  }

  test('2xx vira enviado; transitória repete pela escada; definitiva vai a dead_letter', async () => {
    const { banco, push, canal, relogio } = fila([
      { tipo: 'resposta', status: 202, retryAfter: null }, { tipo: 'resposta', status: 500, retryAfter: null },
      { tipo: 'resposta', status: 400, retryAfter: null },
    ]);
    push('grupo:7'); push('grupo:7'); push('grupo:7');
    const c = await enviarPendentes({ filas: banco.filas, email: null, teams: canal, agora: () => new Date(relogio.agora), aleatorio: () => 0.5 });
    expect(c).toMatchObject({ reservados: 3, enviados: 1, repetir: 1, dead_letter: 1, sem_provedor: 0 });
    expect(banco.fila.map((l) => [l.estado, l.erro])).toEqual([['enviado', undefined], ['falhou', 'http_500'], ['dead_letter', 'http_400']]);
  });

  test('PEND-104: 25 linhas para a mesma URL saem na mesma execução, 3 por segundo', async () => {
    const { banco, push, canal, relogio, postados } = fila();
    for (let i = 0; i < 25; i++) push('grupo:7');
    const c = await enviarPendentes(
      { filas: banco.filas, email: null, teams: canal, agora: () => new Date(relogio.agora) },
      { prazo: new Date(T0 + 60_000) },
    );
    expect(c).toMatchObject({ reservados: 25, enviados: 25, devolvidos: 0 });
    for (const p of postados) expect(postados.filter((x) => x.em > p.em - 1000 && x.em <= p.em).length).toBeLessThanOrEqual(3);
  });

  test('sem vez no prazo, a linha volta sem gastar tentativa; sem canal, fica sem_provedor', async () => {
    const { banco, push, canal, relogio } = fila();
    for (let i = 0; i < 5; i++) push('grupo:7');
    const c = await enviarPendentes(
      { filas: banco.filas, email: null, teams: canal, agora: () => new Date(relogio.agora) },
      { prazo: new Date(T0 + 200) },
    );
    expect(c).toMatchObject({ enviados: 3, devolvidos: 2 });
    expect(banco.fila.filter((l) => l.estado === 'pendente').map((l) => [l.tentativas, l.erro])).toEqual([[0, 'limite_do_canal'], [0, 'limite_do_canal']]);
    push('grupo:7');
    relogio.agora += 2_000;
    expect(await enviarPendentes({ filas: banco.filas, email: null, agora: () => new Date(relogio.agora) })).toMatchObject({ sem_provedor: 3 });
  });

  test('exceção do canal vira falha transitória', async () => {
    const { banco, push, relogio } = fila();
    push('grupo:7');
    const c = await enviarPendentes({
      filas: banco.filas, email: null, agora: () => new Date(relogio.agora), aleatorio: () => 0.5,
      teams: { enviar: async () => { throw new Error('x'); } },
    });
    expect(c).toMatchObject({ repetir: 1 });
    expect(banco.fila[0]!.erro).toBe('teams:excecao');
  });
});

describe('despacho com o canal de grupo (RF-Y06, CT-Y04)', () => {
  test('uma linha teams por grupo, sem destinatário; SLA violado e incidente grave na hora', () => {
    const r = eventoDeExemplo({ tipo: 'sla_alerta', destinatarios: [] });
    const p = planejarDespacho(r, 'https://exemplo.test/r/10', new Map(), [
      { grupo_id: 7, eventos: ['sla_alerta'] }, { grupo_id: 8, eventos: ['incidente_grave'] },
    ]);
    expect(p.linhas.map((l) => [l.canal, l.destino, l.destinatario_id, l.imediato])).toEqual([
      ['teams', 'grupo:7', null, false], ['teams', 'grupo:8', null, true],
    ]);
    expect(p.semDestino).toBe(0);
  });

  test('usa o modelo <evento>_teams; sensível sai sem título; P1 na hora', () => {
    const modelos = new Map([['criado_teams', { codigo: 'criado_teams', canal: 'teams', assunto: 'T {{registro.titulo}}', corpo: '{{registro.numero}}' }]]);
    const p = planejarDespacho(eventoDeExemplo({ tipo: 'criado', sensivel: true, prioridade: 'P1', destinatarios: [] }), undefined, modelos, [{ grupo_id: 7, eventos: ['registro_criado'] }]);
    expect(p.linhas[0]).toMatchObject({ canal: 'teams', corpo: 'INC-000010', imediato: true });
    expect(JSON.stringify(p)).not.toContain('Título confidencial');
  });

  test('o despacho pergunta ao banco os grupos de cada evento', async () => {
    const banco = criarFilasFalsas({ agora: T0 });
    const e = eventoDeExemplo({ tipo: 'criado', destinatarios: [] });
    banco.eventos.push(e);
    banco.canais.set(e.evento.id, [{ grupo_id: 7, eventos: ['registro_criado'] }]);
    expect(await despacharEventos({ filas: banco.filas })).toMatchObject({ eventos: 1, novas: 1 });
    expect(banco.fila[0]).toMatchObject({ canal: 'teams', destino: 'grupo:7', destinatario_id: null });
  });
});

describe('recifragem da chave de dados (RF-Y03, PEND-103)', () => {
  const linhaDeDado = (sobre: Partial<SegredoARecifrar> = {}): SegredoARecifrar => {
    const base = { tabela: 'respostas_sensiveis', coluna: 'valor_cifrado', chave: '42:cpf_titular', versao: 1, ...sobre };
    const aad = aadDoDadoCifrado(base) ?? 'x';
    return { ...base, ...cifraFalsa('valor-sensivel-ficticio', aad), ...sobre };
  };

  test('AAD por coluna; coluna desconhecida e chave fora do formato são nulas', () => {
    expect(aadDoDadoCifrado(linhaDeDado())).toBe('respostas_sensiveis:valor_cifrado:42:cpf_titular');
    expect(aadDoDadoCifrado(linhaDeDado({ chave: '42:CPF' }))).toBeNull();
    expect(aadDoDadoCifrado(linhaDeDado({ tabela: 'perfis', coluna: 'email' }))).toBeNull();
  });

  test('recifra com a chave atual e o mesmo AAD; conta o que não decifra e o que mudou no caminho', async () => {
    const gravados: Array<{ chave: string; versao: number; texto: string }> = [];
    const lista = [
      linhaDeDado(), linhaDeDado({ chave: '43:cpf_titular' }),
      linhaDeDado({ chave: '44:cpf_titular', cifrado: cifraFalsa('x', 'errado').cifrado }),
      linhaDeDado({ tabela: 'perfis', coluna: 'email' }),
    ];
    const c = await recifrarDadosCifrados({
      versaoAtual: 2, decifrar: decifraFalsa, cifrar: cifraFalsa,
      saida: {
        dadosARecifrar: async (versao, lote) => (versao === 2 && lote === 50 ? lista : []),
        regravarDadoCifrado: async (s, novo) => {
          gravados.push({ chave: s.chave, versao: novo.versao, texto: decifraFalsa(novo.cifrado, novo.nonce, aadDoDadoCifrado(s)!) });
          return s.chave === '42:cpf_titular';
        },
      },
    });
    expect(c).toEqual({ lidos: 4, recifrados: 1, trocados_no_caminho: 1, sem_chave: 1, desconhecidos: 1 });
    expect(gravados).toEqual([
      { chave: '42:cpf_titular', versao: 2, texto: 'valor-sensivel-ficticio' }, { chave: '43:cpf_titular', versao: 2, texto: 'valor-sensivel-ficticio' },
    ]);
  });

  test('etapa dados_cifrados no tique; sem dependência, desligada', async () => {
    const banco = criarFilasFalsas({ agora: T0 });
    const base: DependenciasTique = {
      filas: banco.filas, email: null, plano: 'pro', agora: () => new Date(T0), log: { info: () => undefined, erro: () => undefined },
    };
    expect(await executarTique(base)).toMatchObject({ etapas: { dados_cifrados: { resultado: 'desligada' } } });
    const r = await executarTique({
      ...base,
      dadosCifrados: {
        versaoAtual: 2, decifrar: decifraFalsa, cifrar: cifraFalsa,
        saida: { dadosARecifrar: async () => [linhaDeDado()], regravarDadoCifrado: async () => true },
      },
    });
    expect(r).toMatchObject({ etapas: { dados_cifrados: { resultado: 'ok', recifrados: 1 } } });
  });
});
