// Regras de apresentação e conversão do formulário do portal (spec 0015, CT-T05).
import { describe, expect, test } from 'vitest';
import type { Definicao } from '@/lib/dominio/catalogo/formulario';
import {
  contadorDeCaracteres, dataEHora, itensDoPedido, paraQuem, estaAberto, estadoDe, filtroDe, iniciais, juntar, paginaDe, passaNoFiltro, primeiroNome,
  resumoDasRespostas, resumoDoPedido, resumoDosItens, rotuloDoEnvio, rotulosComErro, subtituloDoCarrinho,
  fechoDaLinhaIndisponivel, textoDeFaltas, textoDeIgnoradas, textoDeIndisponiveis, textoDeServicos,
} from '@/lib/dominio/portal/apresentacao';
import {
  AVISO_INFORMACAO_NAO_COLETADA, camposNaoColetadosAgora, deslocamento, desenhavel, itemBloqueadoPeloPortal, obrigatoriaAgora, respostasDoFormulario, tipoDaVariavel, variaveisVisiveis,
} from '@/lib/dominio/portal/formulario';

describe('estados (CT-T05)', () => {
  test('rótulo, tom e ícone do Figma; código desconhecido vira texto neutro', () => {
    expect(estadoDe('aguardando_aprovacao')).toEqual({ rotulo: 'Aguardando aprovação', tom: 'alerta', icone: 'user-check' });
    expect(estadoDe('em_atendimento').tom).toBe('informacao');
    expect(estadoDe('inventado')).toEqual({ rotulo: 'inventado', tom: 'neutro', icone: 'circle' });
  });

  test('aberto, filtros e página da URL', () => {
    expect(estaAberto('novo')).toBe(true);
    expect(estaAberto('resolvido')).toBe(false);
    expect(filtroDe('concluidas')).toBe('concluidas');
    expect(filtroDe('x')).toBe('abertas');
    expect(filtroDe(undefined)).toBe('abertas');
    expect(paginaDe('3')).toBe(3);
    expect(paginaDe('0')).toBe(1);
    expect(paginaDe('-1')).toBe(1);
    expect(paginaDe(['2'])).toBe(1);
    expect(passaNoFiltro('novo', 'todas')).toBe(true);
    expect(passaNoFiltro('novo', 'abertas')).toBe(true);
    expect(passaNoFiltro('novo', 'concluidas')).toBe(false);
    expect(passaNoFiltro('concluida', 'concluidas')).toBe(true);
  });
});

describe('nomes e listas (CT-T05)', () => {
  test('primeiro nome e iniciais', () => {
    expect(primeiroNome('  Carla Mendes ')).toBe('Carla');
    expect(primeiroNome('')).toBe('');
    expect(iniciais('carla de souza mendes')).toBe('CM');
    expect(iniciais('Carla')).toBe('C');
    expect(iniciais('   ')).toBe('');
  });

  test('plural de serviços e junção com "e"', () => {
    expect(textoDeServicos(1)).toBe('1 serviço');
    expect(textoDeServicos(6)).toBe('6 serviços');
    expect(juntar([])).toBe('');
    expect(juntar(['a'])).toBe('a');
    expect(juntar(['a', 'b', 'c'])).toBe('a, b e c');
  });
});

const DEFINICAO: Definicao = [
  { nome_tecnico: 'perfil', rotulo: 'Perfil de acesso', tipo: 'escolha_unica', obrigatoria: true, opcoes: [{ valor: 'consulta', rotulo: 'Consulta' }] },
  { nome_tecnico: 'centro', rotulo: 'Centro de custo', tipo: 'numero' },
  { nome_tecnico: 'justificativa', rotulo: 'Justificativa', tipo: 'texto_longo' },
  { nome_tecnico: 'cpf', rotulo: 'CPF', sensivel: true },
  { nome_tecnico: 'urgente', rotulo: 'Urgente', tipo: 'sim_nao' },
  { nome_tecnico: 'modulos', rotulo: 'Módulos', tipo: 'escolha_multipla', opcoes: [{ valor: 'fin', rotulo: 'Financeiro' }, { valor: 'rh', rotulo: 'RH' }] },
  { nome_tecnico: 'inicio', rotulo: 'Início', tipo: 'data' },
  { nome_tecnico: 'quando', rotulo: 'Quando', tipo: 'data_hora' },
  { nome_tecnico: 'anexo', rotulo: 'Anexo', tipo: 'anexo' },
  {
    nome_tecnico: 'motivo', rotulo: 'Motivo da urgência', tipo: 'texto',
    condicao_visibilidade: [{ variavel: 'urgente', operador: 'igual', valor: true }],
    obrigatoria_quando: [{ variavel: 'urgente', operador: 'igual', valor: true }],
  },
];

describe('textos do formulário e do carrinho (CT-T05)', () => {
  test('faixa de faltas no singular e no plural, com os rótulos em minúscula', () => {
    expect(textoDeFaltas(['Centro de custo', 'Justificativa'])).toBe(
      'Faltam 2 informações para enviar o pedido: centro de custo e justificativa. Os campos estão marcados abaixo.',
    );
    expect(textoDeFaltas(['Perfil'])).toBe('Falta 1 informação para enviar o pedido: perfil. O campo está marcado abaixo.');
    expect(rotulosComErro(DEFINICAO, { justificativa: 'obrigatoria', perfil: 'obrigatoria', outro: 'x' })).toEqual(['Perfil de acesso', 'Justificativa']);
  });

  test('resumo dos itens de uma REQ, na ordem em que aparecem', () => {
    expect(resumoDosItens([])).toBeNull();
    expect(resumoDosItens(['aguardando_aprovacao', 'em_atendimento', 'aguardando_aprovacao'])).toBe('2 itens aguardando aprovação, 1 em atendimento.');
    expect(resumoDosItens(['novo'])).toBe('1 item novo.');
  });

  test('subtítulo, resumo e rótulo do envio, com e sem linha indisponível', () => {
    const todas = [{ itens: 2, exigeAprovacao: true, disponivel: true }, { itens: 1, exigeAprovacao: false, disponivel: true }];
    expect(subtituloDoCarrinho(todas)).toBe('2 serviços, 3 itens no pedido.');
    expect(resumoDoPedido(todas)).toEqual({ servicos: '2 serviços no carrinho.', itens: '3 itens serão criados.', aprovacao: '2 itens passam por aprovação.' });
    expect(rotuloDoEnvio(todas)).toBe('Enviar pedido');

    const uma = [{ itens: 1, exigeAprovacao: true, disponivel: true }, { itens: 1, exigeAprovacao: false, disponivel: false }];
    expect(subtituloDoCarrinho(uma)).toBe('2 serviços no carrinho, 1 indisponível. 1 item no pedido.');
    expect(resumoDoPedido(uma)).toEqual({ servicos: '1 serviço será enviado. 1 ficou indisponível.', itens: '1 item será criado.', aprovacao: '1 item passa por aprovação.' });
    expect(rotuloDoEnvio(uma)).toBe('Enviar 1 serviço');

    const duas = [{ itens: 1, exigeAprovacao: false, disponivel: true }, { itens: 1, exigeAprovacao: false, disponivel: true }, { itens: 1, exigeAprovacao: false, disponivel: false }, { itens: 1, exigeAprovacao: false, disponivel: false }];
    expect(subtituloDoCarrinho(duas)).toBe('4 serviços no carrinho, 2 indisponíveis. 2 itens no pedido.');
    expect(resumoDoPedido(duas)).toEqual({ servicos: '2 serviços serão enviados. 2 ficaram indisponíveis.', itens: '2 itens serão criados.', aprovacao: null });
  });

  test('faixa de indisponíveis e contador de caracteres', () => {
    expect(textoDeIndisponiveis(1, 2)).toBe('1 serviço do carrinho ficou indisponível e não será enviado. Você pode enviar os outros 2.');
    expect(textoDeIndisponiveis(2, 1)).toBe('2 serviços do carrinho ficaram indisponíveis e não serão enviados. Você pode enviar o outro.');
    expect(contadorDeCaracteres(35, 1000)).toBe('35 de 1.000 caracteres');
  });

  test('linha indisponível e confirmação na concordância do número (achado 9)', () => {
    expect(fechoDaLinhaIndisponivel(0)).toBeNull();
    expect(fechoDaLinhaIndisponivel(1)).toBe('O outro serviço segue normalmente.');
    expect(fechoDaLinhaIndisponivel(3)).toBe('Os outros serviços seguem normalmente.');
    expect(textoDeIgnoradas(1)).toBe('1 serviço ficou no carrinho por estar indisponível.');
    expect(textoDeIgnoradas(2)).toBe('2 serviços ficaram no carrinho por estarem indisponíveis.');
  });

  test('resumo das respostas sem dado sensível nem texto longo', () => {
    expect(resumoDasRespostas(null, {})).toBeNull();
    expect(resumoDasRespostas(DEFINICAO, {})).toBeNull();
    expect(resumoDasRespostas(DEFINICAO, {
      perfil: 'consulta', centro: 3120, justificativa: 'longa', cpf: '000', urgente: false,
      modulos: ['fin', 'outro'], inicio: '2026-12-20', quando: '', motivo: 'x',
    })).toBe('Perfil de acesso: Consulta. Centro de custo: 3120. Urgente: Não. Módulos: Financeiro, outro. Início: 20/12/2026. Motivo da urgência: x.');
    expect(resumoDasRespostas(DEFINICAO, { urgente: true, modulos: [], inicio: 'amanhã', perfil: 'sem-rotulo' }))
      .toBe('Perfil de acesso: sem-rotulo. Urgente: Sim. Início: amanhã.');
  });
});

describe('conversão do formulário HTML (CT-T05)', () => {
  test('tipo padrão e tipos desenhados', () => {
    expect(tipoDaVariavel({ nome_tecnico: 'a', rotulo: 'A' })).toBe('texto');
    expect(desenhavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'anexo' })).toBe(false);
    expect(desenhavel({ nome_tecnico: 'a', rotulo: 'A', tipo: 'email' })).toBe(true);
  });

  test('deslocamento do fuso a partir de getTimezoneOffset', () => {
    expect(deslocamento(180)).toBe('-03:00');
    expect(deslocamento(-330)).toBe('+05:30');
    expect(deslocamento(0)).toBe('+00:00');
  });

  test('converte número com vírgula, sim/não, data e hora com fuso e escolha múltipla', () => {
    const r = respostasDoFormulario(DEFINICAO, {
      perfil: 'consulta', centro: '1.234,5', justificativa: '  ', cpf: '123', urgente: 'sim',
      modulos: ['fin', 'rh'], inicio: '2026-12-20', quando: '2026-12-20T09:30', anexo: 'x', motivo: 'prazo',
    }, '-03:00');
    expect(r).toEqual({
      perfil: 'consulta', centro: 1234.5, cpf: '123', urgente: true, modulos: ['fin', 'rh'],
      inicio: '2026-12-20', quando: '2026-12-20T09:30:00-03:00', motivo: 'prazo',
    });
  });

  test('valor fora do tipo segue como texto para o servidor dizer "tipo"; campo oculto sai', () => {
    const r = respostasDoFormulario(DEFINICAO, {
      centro: 'abc', urgente: 'talvez', quando: 'ontem', modulos: 'rh', motivo: 'oculto', perfil: ['consulta'],
    }, '+00:00');
    expect(r).toEqual({ centro: 'abc', urgente: 'talvez', quando: 'ontem', modulos: ['rh'], perfil: 'consulta' });
    expect(respostasDoFormulario(DEFINICAO, { urgente: 'nao', modulos: [], perfil: [] }, '+00:00')).toEqual({ urgente: false });
    expect(respostasDoFormulario(DEFINICAO, { modulos: '' }, '+00:00')).toEqual({});
  });

  test('visibilidade e obrigatoriedade condicionais', () => {
    expect(variaveisVisiveis(DEFINICAO, {}).has('motivo')).toBe(false);
    expect(variaveisVisiveis(DEFINICAO, { urgente: true }).has('motivo')).toBe(true);
    const motivo = DEFINICAO.find((v) => v.nome_tecnico === 'motivo')!;
    expect(obrigatoriaAgora(motivo, {})).toBe(false);
    expect(obrigatoriaAgora(motivo, { urgente: true })).toBe(true);
    expect(obrigatoriaAgora(DEFINICAO[0]!, {})).toBe(true);
    expect(obrigatoriaAgora(DEFINICAO[1]!, {})).toBe(false);
  });
});

describe('informação que o portal não coleta (spec 0018, CT-E05; PEND-167)', () => {
  const texto = { nome_tecnico: 'motivo', rotulo: 'Motivo', tipo: 'texto', obrigatoria: true } as const;
  const sempre: Definicao = [texto, { nome_tecnico: 'quem', rotulo: 'Quem', tipo: 'usuario', obrigatoria: true }];
  const opcional: Definicao = [texto, { nome_tecnico: 'anexo', rotulo: 'Anexo', tipo: 'anexo' }];
  const comVisibilidade: Definicao = [
    { nome_tecnico: 'outro', rotulo: 'Para outra pessoa', tipo: 'sim_nao' },
    { nome_tecnico: 'quem', rotulo: 'Quem', tipo: 'usuario', obrigatoria: true, condicao_visibilidade: [{ variavel: 'outro', operador: 'igual', valor: true }] },
  ];
  const obrigatoriaQuando: Definicao = [
    { nome_tecnico: 'outro', rotulo: 'Para outra pessoa', tipo: 'sim_nao' },
    { nome_tecnico: 'grupo', rotulo: 'Grupo', tipo: 'grupo', obrigatoria_quando: [{ variavel: 'outro', operador: 'igual', valor: true }] },
  ];

  test('bloqueia só com variável não desenhada, obrigatória e visível sempre', () => {
    expect(itemBloqueadoPeloPortal(sempre)).toBe(true);
    expect(itemBloqueadoPeloPortal(opcional)).toBe(false);
    expect(itemBloqueadoPeloPortal(comVisibilidade)).toBe(false);
    expect(itemBloqueadoPeloPortal(obrigatoriaQuando)).toBe(false);
    expect(itemBloqueadoPeloPortal([texto])).toBe(false);
    expect(itemBloqueadoPeloPortal([{ ...sempre[1]!, condicao_visibilidade: null }])).toBe(true);
  });

  test('no envio, acusa as que a condição tornou visíveis ou obrigatórias', () => {
    expect(camposNaoColetadosAgora(sempre, {})).toEqual(['quem']);
    expect(camposNaoColetadosAgora(opcional, {})).toEqual([]);
    expect(camposNaoColetadosAgora(comVisibilidade, { outro: false })).toEqual([]);
    expect(camposNaoColetadosAgora(comVisibilidade, { outro: true })).toEqual(['quem']);
    expect(camposNaoColetadosAgora(obrigatoriaQuando, {})).toEqual([]);
    expect(camposNaoColetadosAgora(obrigatoriaQuando, { outro: true })).toEqual(['grupo']);
  });

  test('o aviso diz o que fazer, sem supor a equipe', () => {
    expect(AVISO_INFORMACAO_NAO_COLETADA).toContain('Fale com a equipe de atendimento.');
  });
});

describe('detalhe do pedido, TELA-018 (spec 0018, CT-E07)', () => {
  test('data e hora de Brasília como no quadro; data ilegível dá null', () => {
    expect(dataEHora('2026-11-30T13:12:00Z')).toBe('30/11/2026 às 10:12');
    expect(dataEHora('2026-12-01T02:05:00Z')).toBe('30/11/2026 às 23:05');
    expect(dataEHora('ontem')).toBeNull();
  });

  test('para quem: você com o nome, outra pessoa, ou nada', () => {
    expect(paraQuem('u', 'u', 'Carla Mendes')).toBe('Carla Mendes (você)');
    expect(paraQuem('u', 'u', '')).toBe('Você (você)');
    expect(paraQuem('v', 'u', 'Carla')).toBe('Outra pessoa');
    expect(paraQuem(null, 'u', 'Carla')).toBeNull();
  });

  test('itens do pedido com a contagem por estado', () => {
    expect(itensDoPedido([])).toBe('Nenhum item.');
    expect(itensDoPedido(['novo'])).toBe('1 item: 1 novo.');
    expect(itensDoPedido(['em_atendimento', 'novo', 'em_atendimento'])).toBe('3 itens: 2 em atendimento, 1 novo.');
  });
});

// ---------------------------------------------------------------------
// Spec 0025, CT-O02
// ---------------------------------------------------------------------
import {
  autorDaMensagem, dataEHoraNoFuso, dataNoFuso, minutosDeLeitura, rotuloDaUrgencia, textoDeArtigos, textoDeResultados, textoDeSugestoes,
  textoDoCancelamento, textoDoPrazo, tituloDeRelatarDeNovo, URGENCIAS_DO_RELATO,
} from '@/lib/dominio/portal/apresentacao';
import { numeroDeRelatarDeNovo, tipoDaBusca, categoriaDaBase, termoDaUrl } from '@/lib/dominio/portal/entradas';

describe('prazo do solicitante (CT-O02, RF-O17)', () => {
  const agora = new Date('2026-12-19T12:00:00Z');
  test('só as três formas, nunca "Atrasado" nem "No prazo"', () => {
    expect(textoDoPrazo({ situacao: 'em_curso', previstoEm: '2026-12-19T18:30:00Z', aguardandoVoce: false }, 'America/Sao_Paulo', agora))
      .toBe('Previsão de atendimento: 19/12/2026 às 15:30.');
    expect(textoDoPrazo({ situacao: 'pausado', previstoEm: null, aguardandoVoce: true }, null, agora)).toBe('Pausado: aguardando sua resposta');
    expect(textoDoPrazo({ situacao: 'pausado', previstoEm: null, aguardandoVoce: false }, null, agora)).toBe('Pausado');
    expect(textoDoPrazo(null, null, agora)).toBeNull();
    expect(textoDoPrazo({ situacao: 'em_curso', previstoEm: '2026-12-19T11:59:00Z', aguardandoVoce: false }, null, agora)).toBeNull();
    expect(textoDoPrazo({ situacao: 'em_curso', previstoEm: null, aguardandoVoce: false }, null, agora)).toBeNull();
    expect(textoDoPrazo({ situacao: 'em_curso', previstoEm: 'x', aguardandoVoce: false }, null, agora)).toBeNull();
    const todas = [
      textoDoPrazo({ situacao: 'em_curso', previstoEm: '2027-01-01T00:00:00Z', aguardandoVoce: false }, 'Europe/Lisbon', agora),
      textoDoPrazo({ situacao: 'pausado', previstoEm: '2026-01-01T00:00:00Z', aguardandoVoce: false }, null, agora),
    ].join(' ');
    expect(todas).not.toMatch(/Atrasad|No prazo|violad/i);
  });
  test('datas no fuso da pessoa, com o de Brasília de reserva', () => {
    expect(dataEHoraNoFuso('2026-12-19T12:00:00Z', 'Europe/Lisbon')).toBe('19/12/2026 às 12:00');
    expect(dataEHoraNoFuso('2026-12-19T12:00:00Z', 'Fuso/Inexistente')).toBe('19/12/2026 às 09:00');
    expect(dataEHoraNoFuso('2026-12-19T12:00:00Z', null)).toBe('19/12/2026 às 09:00');
    expect(dataEHoraNoFuso(null, null)).toBeNull();
    expect(dataNoFuso('2026-12-20T01:00:00Z', 'America/Sao_Paulo')).toBe('19/12/2026');
    expect(dataNoFuso('nada', null)).toBeNull();
  });
});

describe('cancelamento, urgência e textos (CT-O02)', () => {
  test('textoDoCancelamento: todos, parcial e nenhum', () => {
    expect(textoDoCancelamento(['RITM1', 'RITM2', 'RITM3'], [])).toBe('3 itens cancelados.');
    expect(textoDoCancelamento(['RITM1'], [])).toBe('1 item cancelado.');
    expect(textoDoCancelamento(['A', 'B', 'C'], ['RITM0001311', 'RITM0001314'])).toBe(
      '3 itens cancelados. Os itens RITM0001311 e RITM0001314 já estão em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado neles.');
    expect(textoDoCancelamento(['A'], ['RITM9'])).toBe(
      '1 item cancelado. O item RITM9 já está em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado nele.');
    expect(textoDoCancelamento([], ['X', 'Y'])).toBe('Nenhum item pôde ser cancelado agora. Seu pedido de cancelamento foi registrado em 2 itens.');
    expect(textoDoCancelamento([], [])).toBe('Nenhum item foi cancelado.');
  });
  test('urgência da RN-301 e rótulo curto', () => {
    expect(URGENCIAS_DO_RELATO.map((u) => u.valor)).toEqual(['alta', 'media', 'baixa']);
    expect(URGENCIAS_DO_RELATO[0].rotulo).toBe('Sim, estou parado');
    expect(rotuloDaUrgencia('media')).toBe('Média');
    expect(rotuloDaUrgencia('x')).toBeNull();
    expect(rotuloDaUrgencia(null)).toBeNull();
  });
  test('título de "Relatar de novo" cortado em 200', () => {
    expect(tituloDeRelatarDeNovo('INC0004512', 'VPN cai')).toBe('Retorno de INC0004512: VPN cai');
    expect(tituloDeRelatarDeNovo('INC0004512', 'x'.repeat(300))).toHaveLength(200);
  });
  test('contagens e tempo de leitura', () => {
    expect(textoDeResultados(1)).toBe('1 resultado');
    expect(textoDeResultados(12)).toBe('12 resultados');
    expect(textoDeArtigos(48)).toBe('48 artigos');
    expect(textoDeSugestoes(1)).toBe('1 artigo pode ajudar');
    expect(textoDeSugestoes(3)).toBe('3 artigos podem ajudar');
    expect(minutosDeLeitura(null)).toBe(1);
    expect(minutosDeLeitura('palavra '.repeat(401))).toBe(3);
  });
  test('parâmetros da URL', () => {
    expect(numeroDeRelatarDeNovo('inc0004512')).toBe('INC0004512');
    expect(numeroDeRelatarDeNovo('REQ0000001')).toBeNull();
    expect(numeroDeRelatarDeNovo(['INC0004512'])).toBeNull();
    expect(tipoDaBusca('servicos')).toBe('servicos');
    expect(tipoDaBusca('tudo')).toBeNull();
    expect(categoriaDaBase('12')).toBe(12);
    expect(categoriaDaBase('0')).toBeNull();
    expect(categoriaDaBase('-1')).toBeNull();
    expect(termoDaUrl('  vpn ')).toBe('vpn');
    expect(termoDaUrl('   ')).toBeNull();
    expect(termoDaUrl(undefined)).toBeNull();
  });
});

describe('autor da mensagem do INC (CT-O02, RF-O15)', () => {
  test('você, quem atende com o nome, outra pessoa sem nome e o sistema', () => {
    expect(autorDaMensagem('voce', 'Carla')).toBe('Você');
    expect(autorDaMensagem('atendimento', 'Rafael')).toBe('Rafael, Atendimento');
    expect(autorDaMensagem('atendimento', null)).toBe('Atendimento');
    expect(autorDaMensagem('participante', 'Nome que não pode sair')).toBe('Outra pessoa');
    expect(autorDaMensagem('sistema', null)).toBe('Sistema');
  });
});
