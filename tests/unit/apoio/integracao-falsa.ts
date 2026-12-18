// Repositório de integração em memória para os casos de uso da spec 0006.
// Imita o que o banco garante: autenticação por tipo (token de webhook não
// abre a API e vice-versa), alcance por origem (REV-016), filtro das notas
// privadas pelo escopo, recusa 42501 da nota privada sem escopo,
// idempotência por (origem, chave) e deduplicação por chave do alerta.
import type {
  ConfiguracaoDaOrigem, EstadoDeIdempotencia, IncidenteDaApi, NotaDaApi, RepositorioIntegracao, TransacaoIntegracao,
} from '@/lib/dados/integracao';
import type { DependenciasDaIntegracao } from '@/lib/casos-de-uso/integracoes/comum';

export const CHAVE_A = `fsm_prod_AAAAAAAA_${'a'.repeat(40)}`;
export const CHAVE_B = `fsm_prod_BBBBBBBB_${'b'.repeat(40)}`;
export const CHAVE_SUSPENSA = `fsm_prod_SSSSSSSS_${'s'.repeat(40)}`;
export const ID_WEBHOOK = 'whk_AlertasProd01';
export const TOKEN_WEBHOOK = 't'.repeat(43);
export const TOKEN_OUTRO = 'u'.repeat(43);

function sem<T extends object, K extends keyof T>(o: T, k: K): Omit<T, K> {
  const c = { ...o };
  delete c[k];
  return c;
}

type Origem = ConfiguracaoDaOrigem & { credencial: string; identificador?: string; ativa: boolean };

export function criarIntegracaoFalsa() {
  const origens: Origem[] = [
    { origem_id: 1, tipo: 'api_rest', credencial: CHAVE_A, ativa: true, auto_resolver: false, exige_idempotencia: false, mapeamento: null,
      escopos: ['incidentes:ler', 'incidentes:escrever', 'notas_publicas:escrever', 'registros:status'] },
    { origem_id: 2, tipo: 'api_rest', credencial: CHAVE_B, ativa: true, auto_resolver: false, exige_idempotencia: true, mapeamento: null,
      escopos: ['incidentes:ler', 'incidentes:escrever', 'notas_privadas:ler', 'notas_privadas:escrever'] },
    { origem_id: 3, tipo: 'api_rest', credencial: CHAVE_SUSPENSA, ativa: false, auto_resolver: false, exige_idempotencia: false, mapeamento: null,
      escopos: ['incidentes:ler'] },
    { origem_id: 4, tipo: 'alertmanager', credencial: TOKEN_WEBHOOK, identificador: ID_WEBHOOK, ativa: true, auto_resolver: true,
      exige_idempotencia: false, mapeamento: null, escopos: [] },
    { origem_id: 5, tipo: 'webhook_generico', credencial: TOKEN_OUTRO, identificador: 'whk_OutraOrigem01', ativa: true, auto_resolver: false,
      exige_idempotencia: false, mapeamento: null, escopos: [] },
  ];
  const incidentes = new Map<string, IncidenteDaApi & { origem: number }>([
    ['INC0000001', { numero: 'INC0000001', titulo: 'Da origem 1', estado: 'novo', origem: 1 }],
    ['INC0000002', { numero: 'INC0000002', titulo: 'Da origem 2', estado: 'novo', origem: 2 }],
  ]);
  const notas: Array<NotaDaApi & { numero: string }> = [
    { numero: 'INC0000002', id: '1', visibilidade: 'publica', texto: 'Pública', criado_em: '2026-12-06T10:00:00Z' },
    { numero: 'INC0000002', id: '2', visibilidade: 'privada', texto: 'Privada', criado_em: '2026-12-06T10:01:00Z' },
  ];
  const idempotencia = new Map<string, { hash: string; status?: number; corpo?: unknown }>();
  const entregas = new Map<number, { origem: number; corpo: unknown; tamanho: number; estado: string; erro?: string }>();
  const eventos = new Map<string, { numero: string; ocorrencias: number }>();
  const alertas: Array<Record<string, unknown>> = [];
  const auth: Array<{ tipo: 'api' | 'webhook'; ip: string | null }> = [];
  const falhas = { processar: false, criar: false, rls: false, transacoes: 0 };
  let proximo = 100;

  function tx(o: Origem): TransacaoIntegracao {
    const alcanca = (numero: string) => { const i = incidentes.get(numero); return i && i.origem === o.origem_id ? i : null; };
    const pode = (e: string) => o.escopos.includes(e);
    return {
      configuracao: async () => ({ origem_id: o.origem_id, tipo: o.tipo, escopos: o.escopos, auto_resolver: o.auto_resolver,
        exige_idempotencia: o.exige_idempotencia, mapeamento: o.mapeamento }),
      criarIncidente: async (d) => {
        if (falhas.criar) throw Object.assign(new Error('falha'), { code: 'XX000' });
        if (d.solicitante_email !== 'ana@exemplo.com.br') return { erro: 'solicitante_desconhecido' as const };
        const numero = `INC${String(proximo++).padStart(7, '0')}`;
        const i = { numero, titulo: String(d.titulo), estado: 'novo', prioridade: 'P2', canal: 'api', origem: o.origem_id };
        incidentes.set(numero, i);
        return sem(i, 'origem');
      },
      lerIncidente: async (n) => { const i = alcanca(n); return i ? (sem(i, 'origem') as IncidenteDaApi) : null; },
      listarNotas: async (n, limite) => alcanca(n)
        ? notas.filter((x) => x.numero === n && (x.visibilidade === 'publica' || pode('notas_privadas:ler')))
          .slice(0, limite).map((x) => sem(x, 'numero'))
        : null,
      adicionarNota: async (n, texto, privada) => {
        if (falhas.rls || (privada && !pode('notas_privadas:escrever'))) throw Object.assign(new Error('rls'), { code: '42501' });
        if (!alcanca(n)) return null;
        const nota = { numero: n, id: String(notas.length + 1), visibilidade: privada ? 'privada' as const : 'publica' as const, texto, criado_em: '2026-12-06T11:00:00Z' };
        notas.push(nota);
        return sem(nota, 'numero');
      },
      statusRegistro: async (n) => { const i = alcanca(n); return i ? { numero: n, tipo: 'incidente', estado: String(i.estado), prioridade: null, atualizado_em: '2026-12-06T10:00:00Z' } : null; },
      iniciarIdempotencia: async (chave, hash): Promise<EstadoDeIdempotencia> => {
        const k = `${o.origem_id}:${chave}`;
        const h = hash.toString('hex');
        const atual = idempotencia.get(k);
        if (!atual) { idempotencia.set(k, { hash: h }); return { estado: 'nova' }; }
        if (atual.hash !== h) return { estado: 'conflito' };
        if (atual.status === undefined) return { estado: 'em_andamento' };
        return { estado: 'concluida', status: atual.status, corpo: atual.corpo };
      },
      concluirIdempotencia: async (chave, status, corpo) => {
        const k = `${o.origem_id}:${chave}`;
        idempotencia.set(k, { ...idempotencia.get(k)!, status, corpo: JSON.parse(JSON.stringify(corpo)) });
      },
      registrarEntrega: async (corpo, tamanho) => {
        const id = entregas.size + 1;
        entregas.set(id, { origem: o.origem_id, corpo, tamanho, estado: 'processando' });
        return { id, id_entrega: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}` };
      },
      concluirEntrega: async (id, estado, erro) => {
        const e = entregas.get(id)!;
        if (e.origem === o.origem_id) Object.assign(e, { estado, erro });
      },
      processarAlerta: async (alerta) => {
        if (falhas.processar) throw Object.assign(new Error('falha'), { code: 'XX000' });
        alertas.push(alerta);
        const k = `${o.origem_id}:${String(alerta.chave_deduplicacao)}`;
        const ev = eventos.get(k);
        if (alerta.status === 'resolvido') return { acao: ev ? 'auto_resolvido' : 'resolvido_sem_registro', numero: ev?.numero ?? null };
        if (ev) { ev.ocorrencias++; return { acao: 'deduplicado', numero: ev.numero }; }
        const numero = `INC${String(proximo++).padStart(7, '0')}`;
        eventos.set(k, { numero, ocorrencias: 1 });
        return { acao: 'criado', numero };
      },
    };
  }

  // Desfaz o que a transação mudou quando o callback lança (como sql.begin).
  async function emTransacao<T>(o: Origem, fn: (t: TransacaoIntegracao) => Promise<T>) {
    falhas.transacoes++;
    const copia = { inc: new Map(incidentes), notas: [...notas], idem: new Map(idempotencia), ent: new Map([...entregas].map(([k, v]) => [k, { ...v }])), ev: new Map([...eventos].map(([k, v]) => [k, { ...v }])), al: alertas.length };
    try {
      return { autenticado: true as const, valor: await fn(tx(o)) };
    } catch (e) {
      incidentes.clear(); copia.inc.forEach((v, k) => incidentes.set(k, v));
      notas.length = 0; notas.push(...copia.notas);
      idempotencia.clear(); copia.idem.forEach((v, k) => idempotencia.set(k, v));
      entregas.clear(); copia.ent.forEach((v, k) => entregas.set(k, v));
      eventos.clear(); copia.ev.forEach((v, k) => eventos.set(k, v));
      alertas.length = copia.al;
      throw e;
    }
  }

  const repo: RepositorioIntegracao = {
    async comChaveApi(_prefixo, chave, ip, fn) {
      auth.push({ tipo: 'api', ip });
      const o = origens.find((x) => x.credencial === chave && x.tipo === 'api_rest' && x.ativa);
      return o ? emTransacao(o, fn) : { autenticado: false };
    },
    async comTokenWebhook(identificador, token, ip, fn) {
      auth.push({ tipo: 'webhook', ip });
      const o = origens.find((x) => x.credencial === token && x.identificador === identificador && x.tipo !== 'api_rest' && x.ativa);
      return o ? emTransacao(o, fn) : { autenticado: false };
    },
  };

  // Linhas gravadas por chave, como public.eventos_limite. `permitir` grava
  // toda tentativa; `reservar` conta e grava no mesmo passo (atômico, como
  // privado.reservar_tentativa_de_limite) e só grava a que cabe; `devolver`
  // apaga a reserva (spec 0022). Cada linha guarda o segundo em que nasceu
  // pelo relógio do falso (`limite.agora`, que o teste avança), para
  // `assentadas` (RF-J13). `limite.lancar` derruba o contador; `limite.erro`
  // escolhe o erro (o 55P03 vem na `cause`, como em lib/dados/limite.ts).
  const contagem = new Map<string, number>();
  const reservas = new Map<string, string>();
  const nascidas = new Map<string, Array<{ reserva: string | null; em: number }>>();
  const devolucoes: string[] = [];
  let proximaReserva = 1;
  const logs: Array<[string, string, Record<string, unknown> | undefined]> = [];
  const limite = { lancar: false, erro: null as unknown, cheio: new Set<string>(), agora: 0 };
  const falhar = () => { throw limite.erro ?? new Error('banco fora'); };
  const nascer = (k: string, reserva: string | null) => nascidas.set(k, [...(nascidas.get(k) ?? []), { reserva, em: limite.agora }]);
  const dep: DependenciasDaIntegracao = {
    repo,
    limite: {
      permitir: async (regra, valor) => {
        if (limite.lancar) falhar();
        const k = `${regra.prefixo}:${valor}`;
        const n = (contagem.get(k) ?? 0) + 1;
        contagem.set(k, n);
        nascer(k, null);
        return !limite.cheio.has(regra.prefixo) && n <= regra.maximo;
      },
      reservar: async (regra, valor) => {
        if (limite.lancar) falhar();
        const k = `${regra.prefixo}:${valor}`;
        const n = contagem.get(k) ?? 0;
        if (limite.cheio.has(regra.prefixo) || n >= regra.maximo) return { cabe: false, reserva: null };
        contagem.set(k, n + 1);
        const id = String(proximaReserva++);
        reservas.set(id, k);
        nascer(k, id);
        return { cabe: true, reserva: id };
      },
      devolver: async (regra, valor, reserva) => {
        if (limite.lancar) falhar();
        const k = `${regra.prefixo}:${valor}`;
        if (reservas.get(reserva) !== k) return;
        reservas.delete(reserva);
        nascidas.set(k, (nascidas.get(k) ?? []).filter((l) => l.reserva !== reserva));
        devolucoes.push(k);
        contagem.set(k, (contagem.get(k) ?? 1) - 1);
      },
      assentadas: async (regra, valor, idade) => {
        if (limite.lancar) falhar();
        return (nascidas.get(`${regra.prefixo}:${valor}`) ?? []).filter((l) => l.em <= limite.agora - idade).length;
      },
    },
    log: {
      aviso: (e, c) => logs.push(['aviso', e, c]),
      erro: (e, c) => logs.push(['erro', e, c]),
    },
  };
  return { dep, origens, incidentes, notas, idempotencia, entregas, eventos, alertas, auth, falhas, contagem, reservas, devolucoes, logs, limite };
}
