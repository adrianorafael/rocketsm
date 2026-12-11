// Domínio da spec 0014 (CT-X01, CT-X03 a CT-X06): endereços, URL de
// saída, webhooks, modelos, regras e entradas. A paridade com o SQL fica
// em saida-paridade.test.ts.
import { describe, expect, test } from 'vitest';
import { enderecoNaoPublico, gruposIpv6, ipv6Reservado, octetosIpv4 } from '@/lib/dominio/enderecos';
import {
  EsquemaCriarWebhook, EsquemaLerChamadasDeOrigem, EsquemaLerEntregasWebhook, EsquemaReenviarDeadLetter, EsquemaSalvarWebhook,
  EsquemaSituacaoWebhook,
} from '@/lib/dominio/integracoes/entradas-de-saida';
import { conferirUrlDeSaida, motivoDaUrlDeSaida } from '@/lib/dominio/integracoes/saida';
import {
  aadDoSegredoDoWebhook, baseDaAssinatura, cabecalhoDaAssinatura, cabecalhosDaEntrega, corpoDaEntrega, desfechoDaFalha, desfechoDoStatus,
  ESCADA_DO_WEBHOOK_SEGUNDOS, finalDoSegredo, segredoValido,
} from '@/lib/dominio/integracoes/webhooks-saida';
import { EsquemaLerRegistroDeEntregas, EsquemaPreviaModelo, EsquemaSalvarModelo, EsquemaSalvarRegra } from '@/lib/dominio/notificacoes/entradas';
import { MENSAGENS_DE_NOTIFICACOES } from '@/lib/dominio/notificacoes/mensagens';
import {
  codigoDoModelo, EXEMPLO_DA_PREVIA, mensagemDeConta, mensagemDoEvento, previsualizarModelo, renderizar, TROCA_DE_EMAIL_DE_FABRICA,
  valoresDoEvento,
} from '@/lib/dominio/notificacoes/modelos';
import { motivoDaRegraInvalida } from '@/lib/dominio/notificacoes/regras';

const segredo = `whsec_${'A'.repeat(42)}Z`;

describe('endereços (CTRL-016)', () => {
  test('IPv4 decimal com pontos, nada além', () => {
    expect(octetosIpv4('10.0.0.1')).toEqual([10, 0, 0, 1]); // scan-secrets:allow (faixa reservada, caso de teste)
    expect(octetosIpv4('256.0.0.1')).toBeNull();
    expect(octetosIpv4('10.0.1')).toBeNull();
  });
  test('IPv6 expandido, com IPv4 no fim, e malformado', () => {
    expect(gruposIpv6('::1')).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
    expect(gruposIpv6('::ffff:10.0.0.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x0a00, 1]); // scan-secrets:allow (faixa reservada, caso de teste)
    expect(gruposIpv6('1:2:3:4:5:6:7:8')).toHaveLength(8);
    expect(gruposIpv6('::ffff:300.0.0.1')).toBeNull();
    expect(gruposIpv6('1::2::3')).toBeNull();
    expect(gruposIpv6('1:2:3')).toBeNull();
    expect(gruposIpv6('1:2:3:4:5:6:7::8')).toBeNull();
    expect(gruposIpv6('g::1')).toBeNull();
  });
  test('malformado conta como reservado (falha fechada)', () => {
    expect(ipv6Reservado('zz::1')).toBe(true);
    expect(enderecoNaoPublico('nada')).toBe(true);
    expect(enderecoNaoPublico('2606:4700::1111')).toBe(false);
  });
});

describe('URL de saída (RF-X01)', () => {
  test('texto que o URL não lê e nome com ponto final', () => {
    expect(motivoDaUrlDeSaida('https://')).toBe('malformada');
    expect(motivoDaUrlDeSaida('https://hooks.exemplo.com.br./')).toBe('host');
  });
  test('href que passa do teto depois de normalizado', () => {
    expect(motivoDaUrlDeSaida(`https://hooks.exemplo.com.br/${'é'.repeat(400)}`)).toBe('longa');
  });
  test('devolve a forma normalizada e o host sem colchetes', () => {
    expect(conferirUrlDeSaida(' HTTPS://Hooks.Exemplo.com.br:443/a ')).toEqual({ ok: true, valor: { url: 'https://hooks.exemplo.com.br/a', host: 'hooks.exemplo.com.br' } });
    expect(conferirUrlDeSaida('https://[2606:4700::1111]/')).toEqual({ ok: true, valor: { url: 'https://[2606:4700::1111]/', host: '2606:4700::1111' } });
    const r = conferirUrlDeSaida('http://hooks.exemplo.com.br/');
    expect(r.ok).toBe(false);
  });
});

describe('webhooks de saída (RF-X06, RF-X07)', () => {
  test('segredo: formato e final', () => {
    expect(segredoValido(segredo)).toBe(true);
    expect(segredoValido('whsec_curto')).toBe(false);
    expect(finalDoSegredo(segredo)).toBe('AAAZ');
    expect(aadDoSegredoDoWebhook('u1')).toBe('webhooks_saida:segredo_cifrado:u1');
  });
  test('corpo na ordem da seção 5.1 e a base da assinatura', () => {
    const corpo = corpoDaEntrega({ idEvento: 'e1', evento: 'incidente.criado', ocorridoEm: '2026-12-11T10:00:00.000Z', instalacao: 'servicos.exemplo.com.br', dados: { numero: 'INC1' } });
    expect(Object.keys(JSON.parse(corpo) as object)).toEqual(['id_evento', 'tipo', 'ocorrido_em', 'instalacao', 'dados']);
    expect(baseDaAssinatura(1700000000, corpo)).toBe(`v1:1700000000:${corpo}`);
  });
  test('cabeçalho com uma ou duas assinaturas e os cabeçalhos da entrega', () => {
    expect(cabecalhoDaAssinatura('aa')).toBe('v1=aa');
    expect(cabecalhoDaAssinatura('aa', 'bb')).toBe('v1=aa,v1=bb');
    const c = cabecalhosDaEntrega({ idEvento: 'e1', evento: 'incidente.criado' }, 3, 1700000000, 'v1=aa');
    expect(c['x-feedsm-tentativa']).toBe('3');
    expect(c['x-feedsm-timestamp']).toBe('1700000000');
    expect(c['x-feedsm-assinatura']).toBe('v1=aa');
  });
  test('desfecho do status (RN-596)', () => {
    expect([200, 204, 299].map(desfechoDoStatus)).toEqual(['entregue', 'entregue', 'entregue']);
    expect([408, 429, 500, 503].map(desfechoDoStatus)).toEqual(['transitoria', 'transitoria', 'transitoria', 'transitoria']);
    expect([199, 301, 400, 404, 410].map(desfechoDoStatus)).toEqual(['definitiva', 'definitiva', 'definitiva', 'definitiva', 'definitiva']);
  });
  test('desfecho da falha de rede (RN-595, divergência 5)', () => {
    expect(desfechoDaFalha('destino_nao_publico')).toBe('definitiva');
    expect(['dns', 'tempo', 'rede'].map((f) => desfechoDaFalha(f as 'dns'))).toEqual(['transitoria', 'transitoria', 'transitoria']);
  });
  test('escada de 1 min a 24 h', () => {
    expect(ESCADA_DO_WEBHOOK_SEGUNDOS[0]).toBe(60);
    expect(ESCADA_DO_WEBHOOK_SEGUNDOS.at(-1)).toBe(86_400);
  });
});

describe('modelos (RF-X12, RF-X13, RF-X15)', () => {
  const evento = { tipo_evento: 'nota_publica', resumo: 'Nota pública adicionada', dados: {} };
  const registro = { numero: 'INC1', titulo: ' Título ', sensivel: false, tipo: 'incidente', estado: 'novo', prioridade: null };
  test('renderiza numa passada só, sem expandir o que inseriu', () => {
    expect(renderizar('{{ registro.numero }}-{{link}}', { 'registro.numero': '{{link}}', link: 'x' })).toBe('{{link}}-x');
    expect(renderizar('{{desconhecida}}{{link}}', {})).toBe('');
  });
  test('valores: título aparado, sensível sem título, tipo em pt-BR, prioridade vazia', () => {
    const v = valoresDoEvento(evento, registro);
    expect(v['registro.titulo']).toBe('Título');
    expect(v['registro.tipo']).toBe('Incidente');
    expect(v['registro.prioridade']).toBe('');
    expect(v.link).toBe('');
    expect(valoresDoEvento(evento, { ...registro, sensivel: true, tipo: 'outro' })['registro.titulo']).toBe('');
    expect(valoresDoEvento(evento, { ...registro, tipo: 'outro' })['registro.tipo']).toBe('outro');
  });
  test('mensagem pelo modelo, assunto de reserva e o texto fixo sem modelo', () => {
    const modelo = { codigo: codigoDoModelo('nota_publica', 'email'), canal: 'email', assunto: '{{registro.numero}} {{registro.titulo}}', corpo: '{{evento.frase}} {{link}}' };
    expect(modelo.codigo).toBe('nota_publica_email');
    const m = mensagemDoEvento(modelo, evento, registro, 'https://a.exemplo/x');
    expect(m.assunto).toBe('INC1 Título');
    expect(m.corpo).toContain('https://a.exemplo/x');
    expect(mensagemDoEvento({ ...modelo, assunto: null }, evento, registro).assunto).toMatch(/^\[INC1\] /);
    expect(mensagemDoEvento(undefined, evento, registro)).toEqual(mensagemDoEvento(undefined, evento, registro));
  });
  test('nota privada ignora o modelo (RN-580)', () => {
    const privada = { tipo_evento: 'nota_privada', resumo: 'segredo do resumo', dados: {} };
    const m = mensagemDoEvento({ codigo: 'x', canal: 'app', assunto: '{{evento.frase}}', corpo: 'MODELO' }, privada, registro);
    expect(m.corpo).not.toContain('MODELO');
  });
  test('e-mail de conta pelo modelo ou pelo texto de fábrica (PEND-073)', () => {
    expect(mensagemDeConta(undefined, 'https://l').texto).toContain('https://l');
    expect(mensagemDeConta(undefined, 'https://l').assunto).toBe(TROCA_DE_EMAIL_DE_FABRICA.assunto);
    const proprio = mensagemDeConta({ codigo: 'conta_troca_email', canal: 'email', assunto: null, corpo: 'Abra {{link}}' }, 'https://l');
    expect(proprio).toEqual({ assunto: TROCA_DE_EMAIL_DE_FABRICA.assunto, texto: 'Abra https://l' });
  });
  test('prévia com o registro de exemplo', () => {
    const p = previsualizarModelo({ assunto: null, corpo: '{{registro.numero}} {{link}}' });
    expect(p).toEqual({ assunto: '', corpo: `${EXEMPLO_DA_PREVIA.registro.numero} ${EXEMPLO_DA_PREVIA.link}` });
    expect(previsualizarModelo({ assunto: '{{registro.tipo}}', corpo: 'x' }).assunto).toBe('Incidente');
  });
  test('toda razão de recusa tem mensagem', () => {
    expect(Object.keys(MENSAGENS_DE_NOTIFICACOES.modelo)).toHaveLength(8);
  });
});

describe('regras (RF-X14)', () => {
  const base = { evento: 'criado' as const, tipoRegistro: null, destinatarios: ['solicitante' as const], canais: ['email' as const] };
  test('as restrições do esquema', () => {
    expect(motivoDaRegraInvalida(base)).toBeNull();
    expect(motivoDaRegraInvalida({ ...base, evento: 'nota_privada' })).toBe('nota_privada_destinatario');
    expect(motivoDaRegraInvalida({ ...base, evento: 'nota_privada', destinatarios: ['responsavel'] })).toBe('nota_privada_email');
    expect(motivoDaRegraInvalida({ ...base, evento: 'nota_privada', destinatarios: ['responsavel'], canais: ['app'] })).toBeNull();
    expect(motivoDaRegraInvalida({ ...base, tipoRegistro: 'tarefa_incidente' })).toBe('tarefa_filha_solicitante');
    expect(motivoDaRegraInvalida({ ...base, tipoRegistro: 'tarefa_incidente', destinatarios: ['responsavel'] })).toBeNull();
    expect(motivoDaRegraInvalida({ ...base, tipoRegistro: 'incidente' })).toBeNull();
  });
});

describe('entradas (RF-X20, RF-X21)', () => {
  test('assinatura: listas por vírgula ou array, sem repetir', () => {
    const r = EsquemaCriarWebhook.parse({ nome: ' A ', url: 'https://x.exemplo/', eventos: 'incidente.criado, incidente.criado', tiposRegistro: '' });
    expect(r).toEqual({ nome: 'A', url: 'https://x.exemplo/', eventos: ['incidente.criado'], tiposRegistro: [] });
    expect(EsquemaCriarWebhook.parse({ nome: 'A', url: 'u', eventos: ['mudanca.fechada'], tiposRegistro: ['mudanca'] }).tiposRegistro).toEqual(['mudanca']);
    expect(EsquemaCriarWebhook.safeParse({ nome: 'A', url: 'u', eventos: '', tiposRegistro: '' }).success).toBe(false);
    expect(EsquemaCriarWebhook.safeParse({ nome: 'A', url: 'u', eventos: 'nota_privada.criada' }).success).toBe(false);
    expect(EsquemaCriarWebhook.safeParse({ nome: 'A', url: 'u', eventos: 'incidente.criado' }).success).toBe(true);
    expect(EsquemaCriarWebhook.safeParse({ nome: 'A', url: 'u', eventos: 5 }).success).toBe(false);
    expect(EsquemaSalvarWebhook.safeParse({ id: '1', atualizadoEm: 'v', nome: 'A', url: 'u', eventos: 'incidente.criado' }).success).toBe(true);
  });
  test('situação, filtros e chamadas', () => {
    expect(EsquemaSituacaoWebhook.parse({ id: '2', atualizadoEm: 'v', ativa: 'on' }).ativa).toBe(true);
    expect(EsquemaLerEntregasWebhook.parse({ webhookId: '2', estado: '' }).estado).toBeNull();
    expect(EsquemaLerEntregasWebhook.parse({ webhookId: '2' }).estado).toBeNull();
    expect(EsquemaLerEntregasWebhook.parse({ webhookId: '2', estado: 'dead_letter' }).estado).toBe('dead_letter');
    expect(EsquemaLerChamadasDeOrigem.parse({ origemId: '3' }).soFalhas).toBe(false);
    expect(EsquemaLerRegistroDeEntregas.parse({ canal: 'email', estado: 'falhou' })).toEqual({ canal: 'email', estado: 'falhou' });
  });
  test('reenvio em lote: até 30 dias, em ordem', () => {
    expect(EsquemaReenviarDeadLetter.safeParse({ webhookId: '1', desde: '2026-11-01T00:00:00Z', ate: '2026-12-01T00:00:00Z' }).success).toBe(true);
    expect(EsquemaReenviarDeadLetter.safeParse({ webhookId: '1', desde: '2026-11-01T00:00:00Z', ate: '2026-12-01T00:00:01Z' }).success).toBe(false);
    expect(EsquemaReenviarDeadLetter.safeParse({ webhookId: '1', desde: '2026-12-01T00:00:00Z', ate: '2026-11-01T00:00:00Z' }).success).toBe(false);
    expect(EsquemaReenviarDeadLetter.safeParse({ webhookId: '1', desde: 'nunca', ate: '2026-11-01T00:00:00Z' }).success).toBe(false);
  });
  test('modelo, prévia e regra', () => {
    expect(EsquemaSalvarModelo.parse({ id: '1', atualizadoEm: 'v', assunto: '', corpo: ' x ', ativo: 'true' })).toEqual({ id: 1, atualizadoEm: 'v', assunto: null, corpo: ' x ', ativo: true });
    expect(EsquemaPreviaModelo.safeParse({ corpo: 'x'.repeat(20_001) }).success).toBe(false);
    const regra = EsquemaSalvarRegra.parse({ id: '', atualizadoEm: '', nome: 'R', tipoRegistro: '', evento: 'criado', destinatarios: 'solicitante', canais: ['email', 'email'], ativo: 'on' });
    expect(regra).toMatchObject({ id: null, tipoRegistro: null, canais: ['email'] });
    expect(EsquemaSalvarRegra.safeParse({ id: '3', nome: 'R', evento: 'criado', destinatarios: 'solicitante', canais: 'email' }).success).toBe(false);
    expect(EsquemaSalvarRegra.safeParse({ id: '3', atualizadoEm: 'v', nome: 'R', evento: 'criado', destinatarios: 'x', canais: 'email' }).success).toBe(false);
    expect(EsquemaSalvarRegra.safeParse({ nome: 'R', evento: 'criado', destinatarios: 5, canais: 'email' }).success).toBe(false);
    expect(EsquemaSalvarRegra.safeParse({ nome: 'R', evento: 'criado', canais: 'email' }).success).toBe(false);
  });
});
