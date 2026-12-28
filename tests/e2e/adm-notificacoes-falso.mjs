// Notificações no Supabase falso (spec 0034, entrega C: TELA-224, 225 e
// 244), nos formatos de lib/dados/notificacoes.ts e lib/dados/saida.ts. As
// regras começam vazias (o checklist do go-live avisa quando não há regra):
// o e2e das notificações põe as de exemplo com `exemplo()`. Não é o banco:
// as regras reais estão em qa/banco (saida.sql, limites-e-regras.sql).

const ERRO = (status, code, message = code) => ({ status, corpo: { code, message, details: null, hint: null } });
let relogio = Date.UTC(2026, 11, 20, 12, 0, 0);
const marca = () => new Date((relogio += 1000)).toISOString();
const VARIAVEIS = ['registro.numero', 'registro.tipo', 'registro.titulo', 'registro.estado', 'registro.prioridade', 'evento.frase', 'link'];

function modelo(id, codigo, canal, assunto, corpo, p = {}) {
  return { id, codigo, canal, assunto, corpo, ativo: true, de_fabrica: true, restauravel: false, atualizado_em: marca(), variaveis: VARIAVEIS, ...p };
}

export function estadoDasNotificacoes() {
  return {
    regras: [],
    testes: 0,
    reenvios: [],
    modelos: [
      modelo(1, 'criado_email', 'email', '{{registro.numero}} foi aberto', 'Olá. {{evento.frase}}\nAcompanhe em {{link}}'),
      modelo(2, 'estado_alterado_email', 'email', '{{registro.numero}}: {{registro.estado}}', 'O registro mudou para {{registro.estado}}.\n{{link}}',
        { de_fabrica: false, restauravel: true }),
      modelo(3, 'criado_teams', 'teams', null, '{{registro.numero}} aberto: {{registro.titulo}}'),
    ],
    entregas: [
      { id: 503, tipo_evento: 'criado', canal: 'email', estado: 'enviado', tentativas: 1, ultimo_erro: null, motivo_supressao: null, numero: 'INC0000123',
        destinatario: 'Juliana Prado', criado_em: '2026-12-20T14:00:00Z', enviado_em: '2026-12-20T14:00:05Z', proxima_tentativa_em: null },
      { id: 502, tipo_evento: 'estado_alterado', canal: 'email', estado: 'dead_letter', tentativas: 5, ultimo_erro: 'Caixa de correio inexistente (550)',
        motivo_supressao: null, numero: 'INC0000124', destinatario: 'Rafael Souza', criado_em: '2026-12-20T13:00:00Z', enviado_em: null, proxima_tentativa_em: null },
      { id: 501, tipo_evento: 'nota_privada', canal: 'teams', estado: 'bloqueada_nota_privada', tentativas: 0, ultimo_erro: null, motivo_supressao: null,
        numero: 'INC0000125', destinatario: null, criado_em: '2026-12-20T12:00:00Z', enviado_em: null, proxima_tentativa_em: null },
    ],
    problemas: [{ usuario_id: 'e2e00000-0000-4000-8000-000000000012', nome: 'Rafael Souza', canal: 'email', codigo: 'email_invalido', desde: '2026-12-19T10:00:00Z' }],
  };
}

/** As regras de exemplo da TELA-224. */
export function regrasDeExemplo() {
  return [
    { id: 11, nome: 'Aviso de abertura ao solicitante', tipo_registro: null, evento: 'criado', destinatarios: ['solicitante'], canais: ['email', 'app'],
      ativo: true, desativada_em: null, desativada_por: null, atualizado_em: marca() },
    { id: 12, nome: 'Nota privada para quem atende', tipo_registro: 'incidente', evento: 'nota_privada', destinatarios: ['responsavel', 'grupo_atribuido'],
      canais: ['app'], ativo: true, desativada_em: null, desativada_por: null, atualizado_em: marca() },
    { id: 13, nome: 'SLA violado ao coordenador', tipo_registro: null, evento: 'sla_violado', destinatarios: ['coordenador'], canais: ['email'],
      ativo: false, desativada_em: '2026-12-18T09:00:00Z', desativada_por: 'Bruno Alves', atualizado_em: marca() },
  ];
}

/** @param {() => ReturnType<typeof estadoDasNotificacoes>} estado */
export function rpcsDasNotificacoes(estado) {
  const regra = (id) => {
    const r = estado().regras.find((x) => x.id === id);
    if (!r) throw ERRO(404, 'P0002', 'regra');
    return r;
  };
  const exigirModelo = (id) => {
    const m = estado().modelos.find((x) => x.id === id);
    if (!m) throw ERRO(404, 'P0002', 'modelo');
    return m;
  };
  return {
    ler_regras_notificacao: () => estado().regras,
    salvar_regra_notificacao: (a) => {
      const r = regra(a.p_id);
      if (r.atualizado_em !== a.p_atualizado_em) throw ERRO(409, '40001', 'versao');
      if (a.p_evento === 'nota_privada' && a.p_canais.includes('email')) throw ERRO(400, '23514', 'nota privada');
      Object.assign(r, {
        nome: a.p_nome, tipo_registro: a.p_tipo_registro, evento: a.p_evento, destinatarios: a.p_destinatarios, canais: a.p_canais,
        desativada_em: a.p_ativo ? null : r.ativo ? marca() : r.desativada_em, desativada_por: a.p_ativo ? null : r.ativo ? 'Renata Farias' : r.desativada_por,
        ativo: a.p_ativo, atualizado_em: marca(),
      });
      return r;
    },
    ler_modelos_mensagem: () => ({ modelos: estado().modelos, variaveis: VARIAVEIS }),
    salvar_modelo_mensagem: (a) => {
      const m = exigirModelo(a.p_id);
      if (m.atualizado_em !== a.p_atualizado_em) throw ERRO(409, '40001', 'versao');
      if (/\{\{\s*desconhecida\s*\}\}/.test(a.p_corpo)) throw ERRO(400, '23514', 'modelo');
      Object.assign(m, { assunto: a.p_assunto, corpo: a.p_corpo, ativo: a.p_ativo, de_fabrica: false, restauravel: true, atualizado_em: marca() });
      return m;
    },
    restaurar_modelo_mensagem: (a) => {
      const m = exigirModelo(a.p_id);
      if (!m.restauravel) throw ERRO(400, '22023', 'sem fabrica');
      Object.assign(m, { assunto: '{{registro.numero}} mudou', corpo: 'Texto de fábrica. {{link}}', de_fabrica: true, restauravel: false, atualizado_em: marca() });
      return m;
    },
    enviar_teste_modelo: (a) => {
      const m = exigirModelo(a.p_id);
      if (m.canal !== 'email') throw ERRO(400, '22023', 'canal');
      estado().testes += 1;
      return { enfileirado: true };
    },
    ler_registro_de_entregas: ({ p_canal, p_estado, p_limite }) => estado().entregas
      .filter((e) => (!p_canal || e.canal === p_canal) && (!p_estado || e.estado === p_estado)).slice(0, p_limite ?? 50),
    reenviar_envio: ({ p_id }) => {
      const e = estado().entregas.find((x) => x.id === p_id);
      if (!e) throw ERRO(404, 'P0002', 'envio');
      if (!['falhou', 'dead_letter'].includes(e.estado)) throw ERRO(400, '22023', 'estado');
      Object.assign(e, { estado: 'pendente', proxima_tentativa_em: marca() });
      estado().reenvios.push(p_id);
      return { reenviado: true };
    },
    ler_canais_com_problema: () => estado().problemas,
  };
}
