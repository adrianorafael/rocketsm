// Spec 0016, CT-Y01: AAD das respostas sensíveis, eventos e destino do
// canal, cartão do Teams, famílias de variáveis e mensagens de conta.
import { describe, expect, test } from 'vitest';
import { aadDaRespostaSensivel, chaveDaRespostaSensivel } from '@/lib/dominio/catalogo/respostas-sensiveis';
import { EsquemaDefinirEventosCanal } from '@/lib/dominio/configuracao/entradas';
import {
  aadDoCanalTeams, canalImediato, cartaoDoTeams, destinoDoGrupo, EVENTOS_DO_CANAL, grupoDoDestino, LIMITE_DO_CANAL,
  neutralizarMarkdown, TETO_DO_CARTAO_BYTES,
} from '@/lib/dominio/notificacoes/canal-teams';
import {
  CONVITE_DE_FABRICA, DEFINIR_SENHA_DE_FABRICA, mensagemDeConta, previsualizarModelo, TROCA_DE_EMAIL_DE_FABRICA,
  VARIAVEIS_DE_AVISO, VARIAVEIS_DE_CONTA, VARIAVEIS_DO_MODELO, variaveisDaFamilia,
} from '@/lib/dominio/notificacoes/modelos';

describe('respostas sensíveis (RF-Y02, divergência 13)', () => {
  test('AAD com o item e o nome técnico', () => {
    expect(aadDaRespostaSensivel(42, 'cpf_titular')).toBe('respostas_sensiveis:valor_cifrado:42:cpf_titular');
  });
  test('chave <item>:<nome> lida de volta; fora do formato é nula', () => {
    expect(chaveDaRespostaSensivel('42:cpf_titular')).toEqual({ itemRequisicaoId: 42, nomeTecnico: 'cpf_titular' });
    for (const ruim of ['', '0:a', '42:', '42:Cpf', '42:a:b', 'x:a', '-1:a']) expect(chaveDaRespostaSensivel(ruim)).toBeNull();
    // 19 dígitos passam do regex, mas não cabem num inteiro seguro.
    expect(chaveDaRespostaSensivel('9999999999999999999:a')).toBeNull();
  });
});

describe('canal do Teams (RF-Y04, RF-Y06, RF-Y07)', () => {
  test('lista fechada dos eventos, na ordem da tela', () => {
    expect(EVENTOS_DO_CANAL).toEqual(['registro_criado', 'atribuido_sem_responsavel', 'sla_alerta', 'sla_violado', 'incidente_grave']);
  });
  test('SLA violado e incidente grave saem na hora', () => {
    expect(canalImediato(['sla_violado'])).toBe(true);
    expect(canalImediato(['registro_criado', 'incidente_grave'])).toBe(true);
    expect(canalImediato(['registro_criado', 'sla_alerta'])).toBe(false);
    expect(canalImediato([])).toBe(false);
  });
  test('destino grupo:<id> de ida e volta; outra forma é nula', () => {
    expect(destinoDoGrupo(7)).toBe('grupo:7');
    expect(grupoDoDestino('grupo:7')).toBe(7);
    for (const ruim of ['grupo:0', 'grupo:07', 'grupo:', 'https://exemplo.test/x', 'grupo:7 ', 'grupo:12345678901234567']) {
      expect(grupoDoDestino(ruim)).toBeNull();
    }
  });
  test('AAD do canal e regra do limite (RN-594)', () => {
    expect(aadDoCanalTeams(3)).toBe('grupos:canal_teams_url_cifrada:3');
    expect(LIMITE_DO_CANAL).toEqual({ prefixo: 'teams_url', maximo: 3, janelaSegundos: 1 });
  });
  test('Markdown básico neutralizado', () => {
    expect(neutralizarMarkdown('**negrito** _it_ [x](https://mal.test) `c` # t > q ~r~ |t| ![i](u) <b>'))
      .toBe('\\*\\*negrito\\*\\* \\_it\\_ \\[x\\]\\(https://mal.test\\) \\`c\\` \\# t \\> q \\~r\\~ \\|t\\| \\!\\[i\\]\\(u\\) \\<b\\>');
    expect(neutralizarMarkdown('- item\n  + outro\n1. um\n10. dez\nsem-lista 2.5')).toBe('\\- item\n  \\+ outro\n1\\. um\n10\\. dez\nsem-lista 2.5');
    expect(neutralizarMarkdown('a\\b')).toBe('a\\\\b');
  });
  test('cartão adaptável sem botões, montado por JSON', () => {
    const json = JSON.parse(cartaoDoTeams({ assunto: '[INC-1] **Novo**', corpo: 'Abrir: https://exemplo.test/r/1' }));
    expect(json.type).toBe('message');
    const card = json.attachments[0];
    expect(card.contentType).toBe('application/vnd.microsoft.card.adaptive');
    expect(card.content.type).toBe('AdaptiveCard');
    expect(card.content.actions).toBeUndefined();
    expect(card.content.body.map((b: { text: string }) => b.text)).toEqual(['\\[INC-1\\] \\*\\*Novo\\*\\*', 'Abrir: https://exemplo.test/r/1']);
  });
  test('título cortado em 300 e cartão cortado em 24 KB com reticências', () => {
    const json = JSON.parse(cartaoDoTeams({ assunto: 'a'.repeat(400), corpo: 'x' }));
    expect(json.attachments[0].content.body[0].text).toHaveLength(300);
    for (const corpo of ['é'.repeat(30_000), '*'.repeat(20_000), '"'.repeat(20_000), 'ação '.repeat(10_000)]) {
      const c = cartaoDoTeams({ assunto: 'T', corpo });
      expect(Buffer.byteLength(c, 'utf8')).toBeLessThanOrEqual(TETO_DO_CARTAO_BYTES);
      const texto: string = JSON.parse(c).attachments[0].content.body[1].text;
      expect(texto.endsWith('…')).toBe(true);
      expect(texto.endsWith('\\…')).toBe(false);
    }
  });
});

describe('famílias de variáveis (RF-Y09)', () => {
  test('por prefixo do código', () => {
    expect(variaveisDaFamilia('conta_convite_email')).toBe(VARIAVEIS_DE_CONTA);
    expect(variaveisDaFamilia('aviso_conta_email')).toBe(VARIAVEIS_DE_AVISO);
    expect(variaveisDaFamilia('nota_publica_email')).toBe(VARIAVEIS_DO_MODELO);
  });
  test('prévia usa os valores de exemplo da família', () => {
    expect(previsualizarModelo({ codigo: 'aviso_conta_email', assunto: '{{aviso.titulo}}', corpo: '{{aviso.texto}}' }).assunto)
      .toBe('Papéis de administração alterados');
    expect(previsualizarModelo({ codigo: 'conta_convite_email', assunto: null, corpo: 'Olá, {{pessoa.nome}}: {{link}}' }).corpo)
      .toBe('Olá, Juliana Prado: https://servicos.exemplo.com.br/incidentes/INC0004512');
    expect(previsualizarModelo({ assunto: '{{registro.numero}}', corpo: '{{aviso.titulo}}' })).toEqual({ assunto: 'INC0004512', corpo: '' });
  });
});

describe('mensagens de conta (RF-Y13)', () => {
  const LINK = 'https://servicos.exemplo.test/auth/confirmar?t=abc';
  test('convite e definição de senha de fábrica, com o nome', () => {
    const c = mensagemDeConta(undefined, LINK, CONVITE_DE_FABRICA, 'Ana');
    expect(c.assunto).toBe('Seu acesso ao FeedSM');
    expect(c.texto).toContain('Olá, Ana.');
    expect(c.texto).toContain(LINK);
    expect(mensagemDeConta(undefined, LINK, DEFINIR_SENHA_DE_FABRICA).assunto).toBe('Defina a sua senha no FeedSM');
  });
  test('modelo ativo prevalece; assunto vazio cai no de fábrica', () => {
    const m = { codigo: 'conta_convite_email', canal: 'email', assunto: '  ', corpo: '{{pessoa.nome}}: {{link}}' };
    expect(mensagemDeConta(m, LINK, CONVITE_DE_FABRICA, 'Ana')).toEqual({ assunto: 'Seu acesso ao FeedSM', texto: `Ana: ${LINK}` });
    expect(mensagemDeConta({ ...m, assunto: null }, LINK).assunto).toBe(TROCA_DE_EMAIL_DE_FABRICA.assunto);
  });
});

describe('entrada dos eventos do canal (RF-Y14)', () => {
  const base = { grupoId: '4', atualizadoEm: '2026-12-11T10:00:00Z' };
  test('lista em texto ou array, sem repetição e ordenada; ausente desliga tudo', () => {
    expect(EsquemaDefinirEventosCanal.parse({ ...base, eventos: 'sla_violado\nregistro_criado, sla_violado' }).eventos)
      .toEqual(['registro_criado', 'sla_violado']);
    expect(EsquemaDefinirEventosCanal.parse({ ...base, eventos: ['incidente_grave'] }).eventos).toEqual(['incidente_grave']);
    expect(EsquemaDefinirEventosCanal.parse(base).eventos).toEqual([]);
    expect(EsquemaDefinirEventosCanal.parse({ ...base, eventos: '' }).eventos).toEqual([]);
  });
  test('evento fora da lista e tipo errado são recusados', () => {
    expect(EsquemaDefinirEventosCanal.safeParse({ ...base, eventos: 'nota_privada' }).success).toBe(false);
    expect(EsquemaDefinirEventosCanal.safeParse({ ...base, eventos: 7 }).success).toBe(false);
  });
});
