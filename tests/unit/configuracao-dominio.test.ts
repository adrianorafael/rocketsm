// Domínio da configuração (spec 0013, CT-W01): parâmetros, matriz,
// hierarquia de categoria na árvore, checklist, URL do Teams e as entradas
// Zod com as mensagens. A paridade com o banco está em
// configuracao-paridade.test.ts.
import { describe, expect, test } from 'vitest';
import { avaliarCategoria, hierarquiaDeCategoriaValida, type NoDeCategoria } from '@/lib/dominio/configuracao/categorias';
import { avaliarChecklist } from '@/lib/dominio/configuracao/checklist';
import {
  EsquemaConfirmarItem, EsquemaDefinirCanalTeams, EsquemaDefinirMatriz, EsquemaSalvarCategoria, EsquemaSalvarCodigoResolucao,
  EsquemaSalvarMotivoCancelamento, EsquemaSalvarParametro, EsquemaSalvarServico, interpretarValor,
} from '@/lib/dominio/configuracao/entradas';
import { celulasAlteradas, type CelulaDaMatriz, matrizDePrioridadeValida } from '@/lib/dominio/configuracao/matriz';
import { MENSAGENS_DA_CONFIGURACAO as M } from '@/lib/dominio/configuracao/mensagens';
import { mensagemDoParametro, motivoDoParametroInvalido } from '@/lib/dominio/configuracao/parametros';
import { conferirUrlDoTeams, gruposIpv6, ipv4Reservado, ipv6Reservado } from '@/lib/dominio/configuracao/teams';
import { CHAVES_DE_PARAMETRO, ITENS_AUTOMATICOS, ITENS_MANUAIS } from '@/lib/dominio/configuracao/tipos';
import { MATRIZ_PADRAO } from '@/lib/dominio/registros/prioridade';

const FABRICA: CelulaDaMatriz[] = Object.entries(MATRIZ_PADRAO).flatMap(([impacto, linha]) =>
  Object.entries(linha).map(([urgencia, prioridade]) => ({ impacto, urgencia, prioridade }) as CelulaDaMatriz));

describe('parâmetros', () => {
  test('as seis chaves da tela', () => {
    expect([...CHAVES_DE_PARAMETRO].sort()).toEqual([
      'anexo_tamanho_maximo_mb', 'anexo_tipos_permitidos', 'carrinho_validade_dias', 'incidente_dias_confirmacao',
      'itens_por_pagina', 'nota_janela_edicao_minutos',
    ]);
  });
  test('mais de 50 tipos é lista inválida', () => {
    const tipos = Array.from({ length: 51 }, (_, i) => `application/x-tipo${i}`);
    expect(motivoDoParametroInvalido('anexo_tipos_permitidos', tipos)).toBe('lista');
    expect(motivoDoParametroInvalido('anexo_tipos_permitidos', tipos.slice(0, 50))).toBeNull();
  });
  test('chave herdada do protótipo não é chave', () => {
    expect(motivoDoParametroInvalido('toString', 3)).toBe('chave');
  });
  test('mensagem de cada motivo', () => {
    expect(mensagemDoParametro('x', 'chave')).toBe(M.parametroDesconhecido);
    expect(mensagemDoParametro('anexo_tipos_permitidos', 'lista')).toBe(M.listaDeTipos);
    expect(mensagemDoParametro('anexo_tipos_permitidos', 'ativo')).toBe(M.tipoAtivo);
    expect(mensagemDoParametro('anexo_tamanho_maximo_mb', 'faixa')).toBe('O máximo permitido é 25 MB');
    expect(mensagemDoParametro('incidente_dias_confirmacao', 'faixa')).toBe('Informe um número inteiro de 1 a 10.');
    expect(mensagemDoParametro('itens_por_pagina', 'inteiro')).toBe('Informe um número inteiro de 10 a 100.');
  });
  test('valor do formulário interpretado pela chave', () => {
    expect(interpretarValor('itens_por_pagina', ' 25 ')).toBe(25);
    expect(interpretarValor('itens_por_pagina', '2.5')).toBe(2.5);
    expect(interpretarValor('itens_por_pagina', 'vinte')).toBe('vinte');
    expect(interpretarValor('itens_por_pagina', 7)).toBe(7);
    expect(interpretarValor('anexo_tipos_permitidos', 'application/pdf, image/png\nimage/jpeg')).toEqual(['application/pdf', 'image/png', 'image/jpeg']);
  });
});

describe('matriz', () => {
  test('a de fábrica vale e conta as células trocadas', () => {
    expect(matrizDePrioridadeValida(FABRICA)).toBe(true);
    const nova = FABRICA.map((c) => (c.impacto === 'baixo' && c.urgencia === 'baixa' ? { ...c, prioridade: 'P3' as const } : c));
    expect(celulasAlteradas(FABRICA, nova)).toBe(1);
    expect(celulasAlteradas(FABRICA, FABRICA)).toBe(0);
  });
});

describe('categorias', () => {
  const arvore: NoDeCategoria[] = [
    { id: 1, tipo: 'incidente', paiId: null, ativo: true },
    { id: 2, tipo: 'incidente', paiId: 1, ativo: true },
    { id: 3, tipo: 'incidente', paiId: 2, ativo: true },
    { id: 4, tipo: 'incidente', paiId: null, ativo: false },
    { id: 5, tipo: 'problema', paiId: null, ativo: true },
    { id: 6, tipo: 'incidente', paiId: null, ativo: true },
    { id: 7, tipo: 'incidente', paiId: 6, ativo: true },
    { id: 8, tipo: 'incidente', paiId: 4, ativo: true },
  ];
  const pedir = (id: number | null, paiId: number | null, extra: Partial<{ tipo: string; ativo: boolean }> = {}) =>
    avaliarCategoria(arvore, { id, paiId, tipo: 'incidente', ativo: true, ...extra });

  test('a regra pura na ordem do banco', () => {
    expect(hierarquiaDeCategoriaValida(0, 0, true, true, false)).toBeNull();
    expect(hierarquiaDeCategoriaValida(3, 0, false, false, true)).toBe('ciclo');
  });
  test('raiz nova, filha e neta valem; bisneta não', () => {
    expect(pedir(null, null)).toBeNull();
    expect(pedir(null, 1)).toBeNull();
    expect(pedir(null, 2)).toBeNull();
    expect(pedir(null, 3)).toBe('profundidade');
  });
  test('pai inexistente, de outro tipo e inativo', () => {
    expect(pedir(null, 99)).toBe('pai_inexistente');
    expect(pedir(null, 5)).toBe('tipo');
    expect(pedir(null, 4)).toBe('pai_inativo');
  });
  test('pai inativo que não mudou continua valendo', () => {
    expect(pedir(8, 4)).toBeNull();
  });
  test('ciclo e subárvore funda demais', () => {
    expect(pedir(1, 3)).toBe('ciclo');
    expect(pedir(1, 1)).toBe('ciclo');
    expect(pedir(1, 7)).toBe('profundidade');
    expect(pedir(6, null)).toBeNull();
  });
  test('desativar com filha ativa e desativar a folha', () => {
    expect(pedir(1, null, { ativo: false })).toBe('filha_ativa');
    expect(pedir(3, 2, { ativo: false })).toBeNull();
    expect(pedir(4, null, { ativo: false })).toBeNull();
  });
  test('dado corrompido com laço não trava a leitura', () => {
    const torta: NoDeCategoria[] = [
      { id: 10, tipo: 'incidente', paiId: 11, ativo: true },
      { id: 11, tipo: 'incidente', paiId: 10, ativo: true },
      { id: 12, tipo: 'incidente', paiId: 13, ativo: true },
    ];
    expect(avaliarCategoria(torta, { id: null, paiId: 10, tipo: 'incidente', ativo: true })).toBeNull();
    expect(avaliarCategoria(torta, { id: 10, paiId: null, tipo: 'incidente', ativo: true })).toBeNull();
    expect(avaliarCategoria(torta, { id: null, paiId: 12, tipo: 'incidente', ativo: true })).toBeNull();
  });
});

describe('checklist', () => {
  test('treze itens, sete automáticos e seis manuais, na ordem', () => {
    const a = avaliarChecklist({});
    expect(a.itens.map((i) => i.item)).toEqual([...ITENS_AUTOMATICOS, ...ITENS_MANUAIS]);
    expect(a.itens.filter((i) => i.tipo === 'manual')).toHaveLength(6);
    expect(a.concluivel).toBe(false);
  });
});

describe('URL do Teams', () => {
  const ok = (url: string) => conferirUrlDoTeams(url);
  test('URL do Workflows aceita, com os quatro últimos caracteres', () => {
    const r = ok(' https://prod-00.westus.logic.azure.com:443/workflows/abc/triggers/manual/paths/invoke?sig=X9F2A ');
    expect(r).toEqual({ ok: true, valor: {
      url: 'https://prod-00.westus.logic.azure.com/workflows/abc/triggers/manual/paths/invoke?sig=X9F2A', final: '9F2A' } });
  });
  test.each([
    'https://8.8.8.8/fluxo', 'https://exemplo.com.br./fluxo', 'https://[2606:4700::1111]/fluxo', 'https://[64:ff9b::808:808]/fluxo',
  ])('público aceito: %s', (url) => {
    expect(ok(url).ok).toBe(true);
  });
  test.each([
    '', 'nao é url', 'https://[::1/fluxo', 'http://exemplo.com/fluxo', 'https://usuario:senha@exemplo.com/fluxo', 'https://usuario@exemplo.com/fluxo', // scan-secrets:allow (URL fictícia de teste)
    'https://exemplo.com:8443/fluxo', 'https://localhost/fluxo', 'https://api.localhost/fluxo', 'https://intranet/fluxo',
    'https://127.0.0.1/fluxo', 'https://0x7f000001/fluxo', 'https://10.1.2.3/fluxo', 'https://169.254.169.254/latest', // scan-secrets:allow (endereço reservado de teste de SSRF)
    'https://192.168.0.10/fluxo', 'https://[::1]/fluxo', 'https://[::ffff:127.0.0.1]/fluxo', 'https://[fe80::1]/fluxo', // scan-secrets:allow (endereço reservado de teste de SSRF)
    'https://[fc00::1]/fluxo', 'https://[2001:db8::1]/fluxo', 'https://exemplo.com/a b', `https://exemplo.com/${'a'.repeat(2048)}`,
  ])('recusada: %s', (url) => {
    expect(ok(url)).toEqual({ ok: false, erro: expect.objectContaining({ codigo: 'entrada_invalida', message: M.urlDoTeams }) });
  });
  test('faixas de IPv4 fora da pública', () => {
    const reservados = [[0, 1, 2], [10, 0, 0], [127, 0, 0], [224, 0, 0], [255, 255, 255], [100, 64, 0], [100, 127, 0], [169, 254, 1],
      [172, 16, 0], [172, 31, 0], [192, 0, 0], [192, 0, 2], [192, 168, 1], [198, 18, 0], [198, 19, 0], [198, 51, 100], [203, 0, 113]];
    for (const r of reservados) expect(ipv4Reservado(r)).toBe(true);
    const publicos = [[8, 8, 8], [100, 63, 0], [100, 128, 0], [169, 253, 0], [172, 15, 0], [172, 32, 0], [192, 0, 1], [192, 169, 0],
      [198, 20, 0], [198, 51, 101], [203, 0, 114], [203, 1, 113], [198, 52, 100]];
    for (const p of publicos) expect(ipv4Reservado(p)).toBe(false);
  });
  test('IPv6 expandido e malformado', () => {
    expect(gruposIpv6('::')).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(gruposIpv6('1:2:3:4:5:6:7:8')).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(gruposIpv6('::ffff:10.0.0.1')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x0a00, 1]); // scan-secrets:allow (endereço reservado de teste de SSRF)
    for (const m of ['zz::1', '1::2::3', '1:2:3', '1:2:3:4::5:6:7:8', '::ffff:300.1.1.1', '12345::1']) expect(gruposIpv6(m)).toBeNull();
  });
  test('faixas de IPv6 fora da pública', () => {
    for (const r of ['::', '::1', '::ffff:7f00:1', '::a00:1', '64:ff9b::a00:1', 'fec0::1', 'ff02::1', '2001:db8::', 'lixo']) {
      expect(ipv6Reservado(r)).toBe(true);
    }
    for (const p of ['::ffff:808:808', '::808:808', '2001:db9::1', '2606:4700::1111', '64:ff9b:1::a00:1']) expect(ipv6Reservado(p)).toBe(false);
  });
});

describe('entradas', () => {
  test('parâmetro: chave da lista e valor em texto, número ou lista', () => {
    expect(EsquemaSalvarParametro.safeParse({ chave: 'itens_por_pagina', valor: '25', atualizadoEm: 'v' }).success).toBe(true);
    expect(EsquemaSalvarParametro.safeParse({ chave: 'outra', valor: '25', atualizadoEm: 'v' }).success).toBe(false);
    expect(EsquemaSalvarParametro.safeParse({ chave: 'itens_por_pagina', valor: { a: 1 }, atualizadoEm: 'v' }).success).toBe(false);
  });
  test('matriz em JSON, lista ou texto quebrado', () => {
    const hash = 'a'.repeat(32);
    expect(EsquemaDefinirMatriz.parse({ celulas: JSON.stringify(FABRICA), hash }).celulas).toHaveLength(9);
    expect(EsquemaDefinirMatriz.parse({ celulas: FABRICA, hash }).celulas).toHaveLength(9);
    expect(EsquemaDefinirMatriz.safeParse({ celulas: '{quebrado', hash }).success).toBe(false);
    expect(EsquemaDefinirMatriz.safeParse({ celulas: FABRICA, hash: 'xyz' }).success).toBe(false);
  });
  test('código de resolução: formato, ordem e criação sem versão', () => {
    const r = EsquemaSalvarCodigoResolucao.parse({ codigo: 'contorno', tipo: 'incidente', rotulo: ' Contorno ', ativo: 'on', ordem: '' });
    expect(r).toEqual({ codigo: 'contorno', atualizadoEm: null, tipo: 'incidente', rotulo: 'Contorno', ativo: true, ordem: 0 });
    expect(EsquemaSalvarCodigoResolucao.safeParse({ codigo: 'X', tipo: 'incidente', rotulo: 'a' }).success).toBe(false);
    expect(EsquemaSalvarCodigoResolucao.safeParse({ codigo: 'abc', tipo: 'incidente', rotulo: 'a', ordem: '1000' }).success).toBe(false);
  });
  test('motivo de cancelamento e categoria', () => {
    expect(EsquemaSalvarMotivoCancelamento.parse({ tipo: 'mudanca', rotulo: 'Duplicado', uso: 'ambos', ordem: '2' }))
      .toMatchObject({ id: null, atualizadoEm: null, exigeTexto: false, ativo: false, ordem: 2 });
    expect(EsquemaSalvarCategoria.parse({ tipo: 'incidente', nome: 'Rede', paiId: '3', sensivel: 'true', grupoRestritoId: '' }))
      .toMatchObject({ id: null, paiId: 3, sensivel: true, grupoRestritoId: null });
  });
  test('serviço: sistemas por vírgula ou linha, sem repetir', () => {
    const base = { nome: 'E-mail', criticidade: 'alta' };
    expect(EsquemaSalvarServico.parse({ ...base, sistemas: 'Exchange,\n Gateway ', descricao: '  ' }))
      .toMatchObject({ sistemas: ['Exchange', 'Gateway'], descricao: null, donoId: null });
    expect(EsquemaSalvarServico.parse({ ...base, sistemas: ['ERP'] }).sistemas).toEqual(['ERP']);
    expect(EsquemaSalvarServico.parse(base).sistemas).toEqual([]);
    expect(EsquemaSalvarServico.safeParse({ ...base, sistemas: 'ERP, erp' }).success).toBe(false);
    expect(EsquemaSalvarServico.safeParse({ ...base, sistemas: 3 }).success).toBe(false);
  });
  test('checklist e canal do Teams', () => {
    expect(EsquemaConfirmarItem.safeParse({ item: 'backup_agendado', confirmado: 'on' }).success).toBe(true);
    expect(EsquemaConfirmarItem.safeParse({ item: 'nome_da_empresa', confirmado: 'on' }).success).toBe(false);
    expect(EsquemaDefinirCanalTeams.safeParse({ grupoId: '1', atualizadoEm: 'v', url: 'x'.repeat(3000) }).success).toBe(false);
  });
  test('mensagens com número', () => {
    expect(M.rotulo(60)).toBe('Escreva um rótulo de 1 a 60 caracteres.');
    expect(M.textoAte(300)).toBe('O texto tem até 300 caracteres.');
    expect(M.terminadoEm('9F2A')).toBe('terminado em 9F2A');
  });
});
