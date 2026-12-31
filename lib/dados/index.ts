/**
 * Acesso a dados (ADR 0025, SD-006): a implementação concreta única de
 * lib/dados, ligada ao cliente que a porta de entrada escolheu. Cada módulo
 * entra aqui com as funções que os casos de uso usam.
 */
import 'server-only';
import { lerSaude, type ClienteComRpc } from './saude';
import * as autenticacao from './autenticacao';
import * as contaSeguranca from './conta-seguranca';
import { criarClienteDescartavel } from '@/lib/supabase/descartavel';
import * as registros from './registros';
import * as origens from './origens';
import * as catalogo from './catalogo';
import * as lgpd from './lgpd';
import * as minhaConta from './minha-conta';
import * as busca from './busca';
import * as conhecimento from './conhecimento';
import * as problemas from './problemas';
import * as mudancas from './mudancas';
import * as referenciasDeMudanca from './referencias-de-mudanca';
import * as referenciasDeProblema from './referencias-de-problema';
import * as administracao from './administracao';
import * as privacidade from './privacidade';
import * as configuracao from './configuracao';
import * as catalogoAdministracao from './catalogo-administracao';
import * as saida from './saida';
import * as auditoria from './auditoria';
import * as notificacoes from './notificacoes';
import * as notificacoesDoApp from './notificacoes-do-app';
import * as portal from './portal';
import * as aprovacoes from './aprovacoes';
import * as atendimento from './atendimento';
import * as pedidoEmNome from './pedido-em-nome';
import { repositorioAcessos, type AcessoDaConta } from './acessos';
import { limitador } from './limite';
import type { AbaDeAprovacao } from '@/lib/dominio/aprovacoes/central';
import type { CursorDaTrilha, FiltrosDaTrilha } from '@/lib/dominio/auditoria/trilha';
import type { RegraDeLimite } from '@/lib/dominio/autenticacao';
import type { TipoDeVinculo } from '@/lib/dominio/registros/tipos';
import type { EstadoDeAtendimento, PedidoValidado } from '@/lib/dominio/lgpd/titular';
import type { ArtigoValidado } from '@/lib/dominio/conhecimento/artigo';
import type { Visibilidade } from '@/lib/dominio/conhecimento/tipos';
import type { NivelDeAcesso, PapelGravavel, TipoDeAcesso } from '@/lib/dominio/administracao/tipos';
import type { CelulaDaMatriz } from '@/lib/dominio/configuracao/matriz';
import type { IdentificacaoConferida } from '@/lib/dominio/configuracao/identificacao';

/** O cliente do usuário visto pelas funções de dados (lib/supabase/servidor.ts satisfaz os dois). */
export type ClienteDeDados = ClienteComRpc & autenticacao.ClienteAuth & registros.ClienteRegistros & origens.ClienteOrigens & catalogo.ClienteCatalogo & lgpd.ClienteLgpd
  & minhaConta.ClienteMinhaConta
  & problemas.ClienteProblemas & mudancas.ClienteMudancas & conhecimento.ClienteConhecimento
  & busca.ClienteBusca
  & administracao.ClienteAdministracao & configuracao.ClienteConfiguracao & catalogoAdministracao.ClienteCatalogoAdministracao & saida.ClienteSaida & notificacoes.ClienteNotificacoes & notificacoesDoApp.ClienteNotificacoesDoApp
  & portal.ClientePortal & aprovacoes.ClienteAprovacoes & atendimento.ClienteAtendimento;

/**
 * Liga as funções de dados a um cliente.
 *
 * @param cliente - Cliente do usuário (ou anon) de lib/supabase/servidor.ts.
 * @returns O objeto `dados` do ContextoExecucao.
 */
export function criarAcessoDados(cliente: ClienteDeDados) {
  return {
    saude: {
      ler: (sinal: AbortSignal) => lerSaude(cliente, sinal),
    },
    // Spec 0030, fase C: o sino (TELA-114).
    notificacoesDoApp: {
      contar: () => notificacoesDoApp.contarNotificacoes(cliente),
      listar: () => notificacoesDoApp.listarNotificacoes(cliente),
      abrir: (id: number) => notificacoesDoApp.abrirNotificacao(cliente, id),
      marcarLidas: (ate: number) => notificacoesDoApp.marcarNotificacoesLidas(cliente, ate),
    },
    aprovacoes: {
      contar: () => aprovacoes.contarAprovacoes(cliente),
      tem: () => aprovacoes.temAprovacoes(cliente),
      listar: (aba: AbaDeAprovacao, cursor: string | null) => aprovacoes.listarAprovacoes(cliente, aba, cursor),
      ler: (numero: string) => aprovacoes.lerAprovacao(cliente, numero),
      lerDelegacoes: () => aprovacoes.lerDelegacoes(cliente),
    },
    autenticacao: {
      lerIdentidade: () => autenticacao.lerIdentidade(cliente),
      lerAutorizacao: (usuarioId: string) => autenticacao.lerAutorizacao(cliente, usuarioId),
      temFatorVerificado: () => autenticacao.temFatorVerificado(cliente),
      entrarComSenha: (email: string, senha: string) => autenticacao.entrarComSenha(cliente, email, senha),
      encerrarSessoes: (escopo: 'local' | 'others') => autenticacao.encerrarSessoes(cliente, escopo),
      pedirLinkDeRedefinicao: (email: string, destino: string) => autenticacao.pedirLinkDeRedefinicao(cliente, email, destino),
      gravarSenha: (senha: string, senhaAtual?: string) => autenticacao.gravarSenha(cliente, senha, senhaAtual),
      // Spec 0030: a senha atual é conferida num cliente sem cookies, que não toca a sessão da pessoa.
      conferirSenhaAtual: (email: string, senha: string) => autenticacao.conferirSenhaAtual(criarClienteDescartavel(), email, senha),
      renovarSessao: () => autenticacao.renovarSessao(cliente),
      trocarCodigoPorSessao: (codigo: string) => autenticacao.trocarCodigoPorSessao(cliente, codigo),
      verificarLinkDoEmail: (tokenHash: string, tipo: 'recovery' | 'invite') => autenticacao.verificarLinkDoEmail(cliente, tokenHash, tipo),
      listarFatores: () => autenticacao.listarFatores(cliente),
      removerFator: (fatorId: string) => autenticacao.removerFator(cliente, fatorId),
      listarFatoresCrus: () => autenticacao.listarFatoresCrus(cliente),
      lerRelogioDosFatores: () => autenticacao.lerRelogioDosFatores(cliente),
      cadastrarFatorTotp: (nome: string) => autenticacao.cadastrarFatorTotp(cliente, nome),
      verificarCodigoDoFator: (fatorId: string, codigo: string) => autenticacao.verificarCodigoDoFator(cliente, fatorId, codigo),
      lerMeuConvite: () => autenticacao.lerMeuConvite(cliente),
      registrarAceiteDaPolitica: (meta: autenticacao.MetadadosDeAuditoria) => autenticacao.registrarAceiteDaPolitica(cliente, meta),
      registrarSegundoFatorCadastrado: (idCorrelacao: string) => autenticacao.registrarSegundoFatorCadastrado(cliente, idCorrelacao),
      registrarTetoDoSegundoFator: (idCorrelacao: string) => autenticacao.registrarTetoDoSegundoFator(cliente, idCorrelacao),
      registrarEventoDeAcesso: (acao: autenticacao.AcaoDeAcesso, meta: autenticacao.MetadadosDeAuditoria) =>
        autenticacao.registrarEventoDeAcesso(cliente, acao, meta),
      concluirDefinicaoDeSenha: (motivo: autenticacao.MotivoDeSenha, meta: autenticacao.MetadadosDeAuditoria) =>
        autenticacao.concluirDefinicaoDeSenha(cliente, motivo, meta),
    },
    // Spec 0004: só RPCs, como a pessoa da sessão (RLS e grants por coluna).
    registros: {
      // Spec 0024, B2: o grave sem problema lê a justificativa à parte (a RPC não a tem).
      lerContexto: async (tarefaId: number) => {
        const c = await registros.lerContexto(cliente, tarefaId);
        if (c?.incidenteGrave && !c.temProblemaVinculado) c.semAnaliseDeCausa = await atendimento.lerSemAnaliseDeCausa(cliente, tarefaId);
        return c;
      },
      registrarIncidente: (i: registros.NovoIncidente, idCorrelacao: string) => registros.registrarIncidente(cliente, i, idCorrelacao),
      mudarEstado: (m: registros.MudancaDeEstado, idCorrelacao: string) => registros.mudarEstado(cliente, m, idCorrelacao),
      atribuir: (a: registros.Atribuicao, idCorrelacao: string) => registros.atribuir(cliente, a, idCorrelacao),
      criarTarefaFilha: (t: registros.NovaTarefaFilha, idCorrelacao: string) => registros.criarTarefaFilha(cliente, t, idCorrelacao),
      adicionarNota: (tarefaId: number, corpo: string, privada: boolean, idCorrelacao: string) =>
        registros.adicionarNota(cliente, tarefaId, corpo, privada, idCorrelacao),
      vincular: (origemId: number, destinoId: number, tipo: TipoDeVinculo, idCorrelacao: string, repetido: string) =>
        registros.vincular(cliente, origemId, destinoId, tipo, idCorrelacao, repetido),
      resolverIncidente: (tarefaId: number, versao: number, codigo: string, solucao: string, idCorrelacao: string) =>
        registros.resolverIncidente(cliente, tarefaId, versao, codigo, solucao, idCorrelacao),
      cancelar: (c: registros.Cancelamento, idCorrelacao: string, motivoInvalido: string) =>
        registros.cancelar(cliente, c, idCorrelacao, motivoInvalido),
      cancelarMeuIncidente: (c: registros.Cancelamento, idCorrelacao: string, motivoInvalido: string) =>
        registros.cancelarMeuIncidente(cliente, c, idCorrelacao, motivoInvalido),
      responderSolucao: (tarefaId: number, versao: number, resolvido: boolean, motivo: string | null, idCorrelacao: string) =>
        registros.responderSolucao(cliente, tarefaId, versao, resolvido, motivo, idCorrelacao),
    },
    // Spec 0007: RPCs e o carrinho pela Data API, como a pessoa da sessão (ou anônimo no portal público).
    catalogo: {
      lerPortal: (slug: string) => catalogo.lerPortal(cliente, slug),
      lerCorDaInstalacao: () => catalogo.lerCorDaInstalacao(cliente),
      lerFormulario: (itemId: number) => catalogo.lerFormulario(cliente, itemId),
      lerCarrinho: (usuarioId: string, portalId: number) => catalogo.lerCarrinho(cliente, usuarioId, portalId),
      lerLinha: (linhaId: number) => catalogo.lerLinha(cliente, linhaId),
      criarCarrinho: (usuarioId: string, portalId: number) => catalogo.criarCarrinho(cliente, usuarioId, portalId),
      acrescentarLinha: (carrinhoId: number, itemId: number, l: catalogo.LinhaAGravar) => catalogo.acrescentarLinha(cliente, carrinhoId, itemId, l),
      alterarLinha: (linhaId: number, l: catalogo.LinhaAGravar) => catalogo.alterarLinha(cliente, linhaId, l),
      removerLinha: (linhaId: number) => catalogo.removerLinha(cliente, linhaId),
      lerDisponibilidade: (carrinhoId: number) => catalogo.lerDisponibilidade(cliente, carrinhoId),
      submeterCarrinho: (e: catalogo.Envio) => catalogo.submeterCarrinho(cliente, e),
      decidirAprovacao: (aprovacaoId: number, decisao: 'aprovada' | 'rejeitada', comentario: string | null) =>
        catalogo.decidirAprovacao(cliente, aprovacaoId, decisao, comentario),
      criarDelegacao: (d: catalogo.DelegacaoAGravar) => catalogo.criarDelegacao(cliente, d),
      minhasAprovacoes: () => catalogo.minhasAprovacoes(cliente),
      cancelarMeuItem: (tarefaId: number, versao: number, motivoId: number, observacao: string | null, idCorrelacao: string) =>
        catalogo.cancelarMeuItem(cliente, tarefaId, versao, motivoId, observacao, idCorrelacao),
      cancelarMinhaRequisicao: (requisicaoId: number, motivoId: number, observacao: string | null, idCorrelacao: string) =>
        catalogo.cancelarMinhaRequisicao(cliente, requisicaoId, motivoId, observacao, idCorrelacao),
      informarNaoAtendido: (tarefaId: number, versao: number, motivo: string, idCorrelacao: string) =>
        catalogo.informarNaoAtendido(cliente, tarefaId, versao, motivo, idCorrelacao),
    },
    // Spec 0008: direitos do titular e administração da LGPD, só RPCs, como a pessoa da sessão.
    conta: {
      lerPerfil: () => minhaConta.lerPerfil(cliente),
      lerAparencia: () => minhaConta.lerAparencia(cliente),
      listarFusos: () => minhaConta.listarFusos(cliente),
      emailDesligado: () => minhaConta.emailDesligado(cliente),
      exportacoes: () => minhaConta.exportacoes(cliente),
      salvarPerfil: (nomeExibicao: string, telefone: string) => minhaConta.salvarPerfil(cliente, nomeExibicao, telefone),
      salvarPreferencias: (p: minhaConta.PreferenciasParaGravar) => minhaConta.salvarPreferencias(cliente, p),
    },
    lgpd: {
      exportarMeusDados: (idCorrelacao: string) => lgpd.exportarMeusDados(cliente, idCorrelacao),
      pedirDireito: (p: PedidoValidado, idCorrelacao: string) => lgpd.pedirDireito(cliente, p, idCorrelacao),
      filaDePedidos: () => lgpd.filaDePedidos(cliente),
      lerPoliticas: () => lgpd.lerPoliticas(cliente),
      lerFinalidades: () => lgpd.lerFinalidades(cliente),
      atenderPedido: (id: number, estado: EstadoDeAtendimento, resposta: string | null, idCorrelacao: string) =>
        lgpd.atenderPedido(cliente, id, estado, resposta, idCorrelacao),
      anonimizarTitular: (a: lgpd.Anonimizacao, idCorrelacao: string) => lgpd.anonimizarTitular(cliente, a, idCorrelacao),
      alterarPolitica: (categoria: string, prazo: number, motivo: string, idCorrelacao: string) =>
        lgpd.alterarPolitica(cliente, categoria, prazo, motivo, idCorrelacao),
      registrarBaseLegal: (codigo: string, baseLegal: string, motivo: string, idCorrelacao: string) =>
        lgpd.registrarBaseLegal(cliente, codigo, baseLegal, motivo, idCorrelacao),
    },
    // Spec 0029, fase B: a busca global, só a RPC, como a pessoa da sessão.
    busca: {
      buscar: (p: busca.ParametrosDaBusca) => busca.buscar(cliente, p),
    },
    // Spec 0010: base de conhecimento, só RPCs, como a pessoa da sessão (ou anônimo no portal público).
    conhecimento: {
      lerArtigo: (numero: string) => conhecimento.lerArtigo(cliente, numero),
      criarArtigo: (a: ArtigoValidado, idCorrelacao: string) => conhecimento.criarArtigo(cliente, a, idCorrelacao),
      salvarArtigo: (id: number, versao: number, a: ArtigoValidado, idCorrelacao: string) =>
        conhecimento.salvarArtigo(cliente, id, versao, a, idCorrelacao),
      definirVisibilidade: (id: number, versao: number, v: Visibilidade, portais: readonly number[], confirmacao: boolean, idCorrelacao: string) =>
        conhecimento.definirVisibilidade(cliente, id, versao, v, portais, confirmacao, idCorrelacao),
      publicarArtigo: (id: number, versao: number, idCorrelacao: string) => conhecimento.publicarArtigo(cliente, id, versao, idCorrelacao),
      arquivarArtigo: (id: number, versao: number, idCorrelacao: string) => conhecimento.arquivarArtigo(cliente, id, versao, idCorrelacao),
      duplicarArtigo: (id: number, idCorrelacao: string) => conhecimento.duplicarArtigo(cliente, id, idCorrelacao),
      restaurarVersao: (id: number, versao: number, numeroVersao: number, idCorrelacao: string) =>
        conhecimento.restaurarVersao(cliente, id, versao, numeroVersao, idCorrelacao),
      gerarErroConhecido: (problemaId: number, idCorrelacao: string) => conhecimento.gerarErroConhecido(cliente, problemaId, idCorrelacao),
      vincularArtigo: (id: number, tarefaId: number, usado: boolean, idCorrelacao: string) =>
        conhecimento.vincularArtigo(cliente, id, tarefaId, usado, idCorrelacao),
      artigosIlegiveis: (tarefaId: number, referencias: readonly string[]) => conhecimento.artigosIlegiveis(cliente, tarefaId, referencias),
      salvarCategoria: (c: conhecimento.CategoriaParaGravar, idCorrelacao: string) => conhecimento.salvarCategoria(cliente, c, idCorrelacao),
      lerArtigoDoPortal: (portal: string, artigo: string) => conhecimento.lerArtigoDoPortal(cliente, portal, artigo),
      buscarArtigos: (f: conhecimento.FiltrosDaBusca) => conhecimento.buscarArtigos(cliente, f),
      sugerirArtigos: (termo: string, portalId: number | null, servicoId: number | null) =>
        conhecimento.sugerirArtigos(cliente, termo, portalId, servicoId),
      listarArtigos: (f: conhecimento.FiltrosDaLista) => conhecimento.listarArtigos(cliente, f),
      versoesDoArtigo: (id: number) => conhecimento.versoesDoArtigo(cliente, id),
      lerVersao: (id: number, numeroVersao: number) => conhecimento.lerVersao(cliente, id, numeroVersao),
      vinculosDoArtigo: (id: number) => conhecimento.vinculosDoArtigo(cliente, id),
      categoriasDoPortal: (portalId: number) => conhecimento.categoriasDoPortal(cliente, portalId),
      // Spec 0035, entrega A: revisões, rever até e avaliação.
      salvarArtigoComComentario: (id: number, versao: number, a: ArtigoValidado, comentario: string | null, idCorrelacao: string) =>
        conhecimento.salvarArtigoComComentario(cliente, id, versao, a, comentario, idCorrelacao),
      lerHistorico: (id: number) => conhecimento.lerHistorico(cliente, id),
      lerRevisao: (id: number, numero: number) => conhecimento.lerRevisao(cliente, id, numero),
      restaurarRevisao: (id: number, versao: number, numero: number, idCorrelacao: string) =>
        conhecimento.restaurarRevisao(cliente, id, versao, numero, idCorrelacao),
      conferirSelos: (id: number) => conhecimento.conferirSelos(cliente, id),
      definirReverAte: (id: number, data: string | null, idCorrelacao: string) => conhecimento.definirReverAte(cliente, id, data, idCorrelacao),
      avaliarArtigo: (numero: string, ajudou: boolean, comentario: string | null) => conhecimento.avaliarArtigo(cliente, numero, ajudou, comentario),
      lerExtrasDoArtigo: (numero: string) => conhecimento.lerExtrasDoArtigo(cliente, numero),
      lerMeuTrabalhoNaBase: () => conhecimento.lerMeuTrabalhoNaBase(cliente),
      resolverArtigosCitados: (numeros: string[], portalId: number | null) => conhecimento.resolverArtigosCitados(cliente, numeros, portalId),
      lerCitadoPor: (id: number) => conhecimento.lerCitadoPor(cliente, id),
      anexarImagemArtigo: (artigoId: number, base64: string) => conhecimento.anexarImagemArtigo(cliente, artigoId, base64),
      lerImagemArtigo: (id: string) => conhecimento.lerImagemArtigo(cliente, id),
      // Telas da base (spec 0029, fase A).
      listarBase: (f: conhecimento.FiltrosDaBase) => conhecimento.listarBase(cliente, f),
      opcoesDoEditor: () => conhecimento.opcoesDoEditor(cliente),
      acharRegistroPorNumero: (numero: string) => conhecimento.acharRegistroPorNumero(cliente, numero),
      categoriasAtivas: () => conhecimento.categoriasAtivas(cliente),
    },
    // Spec 0009: problemas, só RPCs, como a pessoa da sessão (avanços genéricos em `registros`).
    problemas: {
      lerContexto: (tarefaId: number) => problemas.lerContexto(cliente, tarefaId),
      lerDoAtendimento: (numero: string) => problemas.lerDoAtendimento(cliente, numero),
      preparar: (numeros: readonly string[]) => problemas.preparar(cliente, numeros),
      lerReferencias: (usuarioId: string) => referenciasDeProblema.lerReferenciasDeProblema(cliente, usuarioId),
      registrarProblema: (p: problemas.NovoProblema, idCorrelacao: string) => problemas.registrarProblema(cliente, p, idCorrelacao),
      registrarAnalise: (a: problemas.Analise, idCorrelacao: string) => problemas.registrarAnalise(cliente, a, idCorrelacao),
      vincularErroConhecido: (tarefaId: number, versao: number, artigoId: number, idCorrelacao: string) =>
        problemas.vincularErroConhecido(cliente, tarefaId, versao, artigoId, idCorrelacao),
      resolverProblema: (r: problemas.Resolucao, idCorrelacao: string) => problemas.resolverProblema(cliente, r, idCorrelacao),
      fecharProblema: (tarefaId: number, versao: number, justificativa: string | null, idCorrelacao: string) =>
        problemas.fecharProblema(cliente, tarefaId, versao, justificativa, idCorrelacao),
    },
    // Spec 0009: mudanças, modelos, congelamentos e calendário, só RPCs, como a pessoa da sessão.
    mudancas: {
      lerReferencias: (usuarioId: string, gestor: boolean) =>
        referenciasDeMudanca.lerReferenciasDeMudanca(cliente, usuarioId, gestor),
      lerContexto: (tarefaId: number) => mudancas.lerContexto(cliente, tarefaId),
      registrarMudanca: (m: mudancas.NovaMudanca, idCorrelacao: string) => mudancas.registrarMudanca(cliente, m, idCorrelacao),
      salvarMudanca: (tarefaId: number, versao: number, campos: Record<string, unknown>, idCorrelacao: string) =>
        mudancas.salvarMudanca(cliente, tarefaId, versao, campos, idCorrelacao),
      avancarMudanca: (a: mudancas.Avanco, idCorrelacao: string) => mudancas.avancarMudanca(cliente, a, idCorrelacao),
      reprogramarMudanca: (tarefaId: number, versao: number, inicio: Date, fim: Date, justificativaConflito: string | null, idCorrelacao: string) =>
        mudancas.reprogramarMudanca(cliente, tarefaId, versao, inicio, fim, justificativaConflito, idCorrelacao),
      elevarRisco: (tarefaId: number, versao: number, risco: string, justificativa: string, idCorrelacao: string) =>
        mudancas.elevarRisco(cliente, tarefaId, versao, risco, justificativa, idCorrelacao),
      converterEmNormal: (tarefaId: number, versao: number, idCorrelacao: string) => mudancas.converterEmNormal(cliente, tarefaId, versao, idCorrelacao),
      concederExcecao: (tarefaId: number, versao: number, justificativa: string, idCorrelacao: string) =>
        mudancas.concederExcecao(cliente, tarefaId, versao, justificativa, idCorrelacao),
      reverterMudanca: (tarefaId: number, versao: number, motivo: string, idCorrelacao: string) =>
        mudancas.reverterMudanca(cliente, tarefaId, versao, motivo, idCorrelacao),
      registrarResultado: (r: mudancas.ResultadoAGravar, idCorrelacao: string) => mudancas.registrarResultado(cliente, r, idCorrelacao),
      registrarRevisao: (tarefaId: number, versao: number, texto: string, idCorrelacao: string) =>
        mudancas.registrarRevisao(cliente, tarefaId, versao, texto, idCorrelacao),
      criarCongelamento: (c: mudancas.Congelamento) => mudancas.criarCongelamento(cliente, c),
      salvarModelo: (id: number | null, dados: Record<string, unknown>, tarefas: Record<string, unknown>[] | null) =>
        mudancas.salvarModelo(cliente, id, dados, tarefas),
      definirSituacaoModelo: (id: number, situacao: string, justificativa: string | null) =>
        mudancas.definirSituacaoModelo(cliente, id, situacao, justificativa),
      conflitos: (tarefaId: number) => mudancas.conflitos(cliente, tarefaId),
      lerConfiguracao: () => mudancas.lerConfiguracao(cliente),
      salvarModeloConferido: (m: mudancas.ModeloConferido) => mudancas.salvarModeloConferido(cliente, m),
      alterarCongelamento: (id: number, versao: number, c: mudancas.Congelamento) => mudancas.alterarCongelamento(cliente, id, versao, c),
      removerCongelamento: (id: number, versao: number) => mudancas.removerCongelamento(cliente, id, versao),
      calendario: (de: Date, ate: Date) => mudancas.calendario(cliente, de, ate),
      // Spec 0026: as leituras e o registro completo das telas do atendimento.
      lerDoAtendimento: (tarefaId: number) => mudancas.lerDoAtendimento(cliente, tarefaId),
      conferirJanela: (p: mudancas.PedidoDeConferencia) => mudancas.conferirJanela(cliente, p),
      calendarioDoAtendimento: (de: Date, ate: Date, filtros: Record<string, readonly (number | string)[]>) =>
        mudancas.calendarioDoAtendimento(cliente, de, ate, filtros),
      historico: (tarefaId: number, cursor: number | null) => mudancas.historico(cliente, tarefaId, cursor),
      registrarCompleta: (dados: Record<string, unknown>, enviar: boolean, idCorrelacao: string) =>
        mudancas.registrarCompleta(cliente, dados, enviar, idCorrelacao),
    },
    // Spec 0006 RF-I21: criação de origem pelo administrador com MFA (RPC definer).
    integracoes: {
      criarOrigem: (o: origens.NovaOrigem) => origens.criarOrigem(cliente, o),
    },
    // Spec 0011: pessoas, grupos, papéis e sessões, só RPCs definer, como a pessoa da sessão.
    administracao: {
      salvarUsuario: (id: string, atualizadoEm: string, p: administracao.CamposDaPessoa, idCorrelacao: string) =>
        administracao.salvarUsuario(cliente, id, atualizadoEm, p, idCorrelacao),
      convidarUsuario: (
        p: administracao.CamposDaPessoa & { email: string; papeis: readonly PapelGravavel[]; grupos: readonly administracao.GrupoDoPedido[] },
        confirmacao: boolean, idCorrelacao: string,
      ) => administracao.convidarUsuario(cliente, p, confirmacao, idCorrelacao),
      reenviarConvite: (id: number, idCorrelacao: string) => administracao.reenviarConvite(cliente, id, idCorrelacao),
      cancelarConvite: (id: number, idCorrelacao: string) => administracao.cancelarConvite(cliente, id, idCorrelacao),
      desativarUsuario: (id: string, idCorrelacao: string) => administracao.desativarUsuario(cliente, id, idCorrelacao),
      reativarUsuario: (id: string, idCorrelacao: string) => administracao.reativarUsuario(cliente, id, idCorrelacao),
      encerrarSessoesUsuario: (id: string, idCorrelacao: string) => administracao.encerrarSessoesUsuario(cliente, id, idCorrelacao),
      // Spec 0012: troca de e-mail, MFA e importação.
      trocarEmailUsuario: (id: string, novoEmail: string, idCorrelacao: string) =>
        administracao.trocarEmailUsuario(cliente, id, novoEmail, idCorrelacao),
      redefinirMfaUsuario: (id: string, idCorrelacao: string) => administracao.redefinirMfaUsuario(cliente, id, idCorrelacao),
      desbloquearSegundoFatorUsuario: (id: string, idCorrelacao: string) =>
        administracao.desbloquearSegundoFatorUsuario(cliente, id, idCorrelacao),
      importarUsuarios: (
        linhas: readonly administracao.LinhaParaImportar[], modo: 'criar' | 'criar_e_atualizar', enviar: boolean, confirmacao: boolean,
        idCorrelacao: string,
      ) => administracao.importarUsuarios(cliente, linhas, modo, enviar, confirmacao, idCorrelacao),
      liberarConvites: (convites: readonly number[], idCorrelacao: string) => administracao.liberarConvites(cliente, convites, idCorrelacao),
      definirPapeisUsuario: (id: string, papeis: readonly PapelGravavel[], confirmacao: boolean, idCorrelacao: string) =>
        administracao.definirPapeisUsuario(cliente, id, papeis, confirmacao, idCorrelacao),
      definirPapeisConferidos: (
        id: string, esperados: readonly string[], papeis: readonly PapelGravavel[], confirmacao: boolean, idCorrelacao: string,
      ) => administracao.definirPapeisConferidos(cliente, id, esperados, papeis, confirmacao, idCorrelacao),
      salvarDepartamento: (d: administracao.Departamento, idCorrelacao: string) => administracao.salvarDepartamento(cliente, d, idCorrelacao),
      salvarLocalizacao: (l: administracao.Localizacao, idCorrelacao: string) => administracao.salvarLocalizacao(cliente, l, idCorrelacao),
      salvarGrupo: (g: administracao.GrupoAGravar, confirmacao: boolean, idCorrelacao: string) =>
        administracao.salvarGrupo(cliente, g, confirmacao, idCorrelacao),
      incluirMembroGrupo: (grupoId: number, usuarioId: string, coordenador: boolean, idCorrelacao: string) =>
        administracao.incluirMembroGrupo(cliente, grupoId, usuarioId, coordenador, idCorrelacao),
      retirarMembroGrupo: (grupoId: number, usuarioId: string, idCorrelacao: string) =>
        administracao.retirarMembroGrupo(cliente, grupoId, usuarioId, idCorrelacao),
      definirAcessosGrupo: (grupoId: number, acessos: Partial<Record<TipoDeAcesso, NivelDeAcesso>>, idCorrelacao: string) =>
        administracao.definirAcessosGrupo(cliente, grupoId, acessos, idCorrelacao),
      definirGruposSensiveisItem: (itemId: number, grupos: readonly number[], idCorrelacao: string) =>
        administracao.definirGruposSensiveisItem(cliente, itemId, grupos, idCorrelacao),
      listarUsuarios: (f: administracao.FiltrosDePessoas) => administracao.listarUsuarios(cliente, f),
      lerUsuario: (id: string) => administracao.lerUsuario(cliente, id),
      listarGrupos: () => administracao.listarGrupos(cliente),
      lerGrupo: (id: number) => administracao.lerGrupo(cliente, id),
      listarEstrutura: () => administracao.listarEstrutura(cliente),
      matrizDeAcessos: () => administracao.matrizDeAcessos(cliente),
      contagemPorPapel: () => administracao.contagemPorPapel(cliente),
      explicarAcesso: (pessoaId: string, numero: string) => administracao.explicarAcesso(cliente, pessoaId, numero),
      contarPessoasPorEstado: () => administracao.contarPessoasPorEstado(cliente),
      ultimosAcessosDeUsuarios: (usuarios: readonly string[], convites: readonly number[]) =>
        administracao.ultimosAcessosDeUsuarios(cliente, usuarios, convites),
      lerAcessoDeUsuario: (id: string) => administracao.lerAcessoDeUsuario(cliente, id),
      lerModoDeCadastro: () => administracao.lerModoDeCadastro(cliente),
    },
    // Spec 0013: configuração da instalação e do processo, só RPCs definer, como a pessoa da sessão.
    // Spec 0034, seção 19: a política de privacidade, sem sessão.
    privacidade: {
      lerContato: () => privacidade.lerContatoDaPrivacidade(cliente),
    },
    configuracao: {
      lerIdentificacao: () => configuracao.lerIdentificacao(cliente),
      salvarIdentificacao: (v: IdentificacaoConferida, atualizadoEm: string, idCorrelacao: string) =>
        configuracao.salvarIdentificacao(cliente, v, atualizadoEm, idCorrelacao),
      lerParametros: () => configuracao.lerParametros(cliente),
      lerAutenticacao: () => configuracao.lerAutenticacao(cliente),
      lerSla: () => configuracao.lerSla(cliente),
      carregarSlaPadrao: (idCorrelacao: string) => configuracao.carregarSlaPadrao(cliente, idCorrelacao),
      salvarDefinicaoSla: (id: number | null, atualizadoEm: string | null, d: configuracao.DefinicaoParaGravar, idCorrelacao: string) =>
        configuracao.salvarDefinicaoSla(cliente, id, atualizadoEm, d, idCorrelacao),
      salvarCalendario: (id: number | null, atualizadoEm: string | null, c: configuracao.CalendarioParaGravar, idCorrelacao: string) =>
        configuracao.salvarCalendario(cliente, id, atualizadoEm, c, idCorrelacao),
      definirMfaObrigatorio: (papeis: readonly string[], atualizadoEm: string, idCorrelacao: string) =>
        configuracao.definirMfaObrigatorio(cliente, papeis, atualizadoEm, idCorrelacao),
      salvarParametro: (chave: string, valor: unknown, atualizadoEm: string, idCorrelacao: string) =>
        configuracao.salvarParametro(cliente, chave, valor, atualizadoEm, idCorrelacao),
      salvarFusoPadrao: (fuso: string, atualizadoEm: string, idCorrelacao: string) =>
        configuracao.salvarFusoPadrao(cliente, fuso, atualizadoEm, idCorrelacao),
      lerMatrizPrioridade: () => configuracao.lerMatrizPrioridade(cliente),
      definirMatrizPrioridade: (celulas: readonly CelulaDaMatriz[], hash: string, idCorrelacao: string) =>
        configuracao.definirMatrizPrioridade(cliente, celulas, hash, idCorrelacao),
      lerEstadosEMotivos: () => configuracao.lerEstadosEMotivos(cliente),
      salvarRotuloEstado: (tipo: string, estado: string, rotulo: string, atualizadoEm: string, idCorrelacao: string) =>
        configuracao.salvarRotuloEstado(cliente, tipo, estado, rotulo, atualizadoEm, idCorrelacao),
      salvarMotivoEspera: (m: configuracao.MotivoDeEspera, idCorrelacao: string) => configuracao.salvarMotivoEspera(cliente, m, idCorrelacao),
      salvarCodigoResolucao: (c: configuracao.CodigoDeResolucao, idCorrelacao: string) =>
        configuracao.salvarCodigoResolucao(cliente, c, idCorrelacao),
      salvarMotivoCancelamento: (m: configuracao.MotivoDeCancelamento, idCorrelacao: string) =>
        configuracao.salvarMotivoCancelamento(cliente, m, idCorrelacao),
      lerCategoriasEServicos: () => configuracao.lerCategoriasEServicos(cliente),
      contarUsoDeCategorias: () => configuracao.contarUsoDeCategorias(cliente),
      salvarCategoria: (c: configuracao.CategoriaAGravar, idCorrelacao: string) => configuracao.salvarCategoria(cliente, c, idCorrelacao),
      salvarServico: (s: configuracao.ServicoAGravar, idCorrelacao: string) => configuracao.salvarServico(cliente, s, idCorrelacao),
      lerChecklistGoLive: (permiteDemo: boolean) => configuracao.lerChecklistGoLive(cliente, permiteDemo),
      confirmarItemGoLive: (item: string, confirmado: boolean, observacao: string | null, idCorrelacao: string) =>
        configuracao.confirmarItemGoLive(cliente, item, confirmado, observacao, idCorrelacao),
      concluirGoLive: (permiteDemo: boolean, idCorrelacao: string) => configuracao.concluirGoLive(cliente, permiteDemo, idCorrelacao),
      lerCanalTeamsGrupo: (grupoId: number) => configuracao.lerCanalTeamsGrupo(cliente, grupoId),
      definirCanalTeamsGrupo: (grupoId: number, atualizadoEm: string, c: configuracao.CanalCifrado, idCorrelacao: string) =>
        configuracao.definirCanalTeamsGrupo(cliente, grupoId, atualizadoEm, c, idCorrelacao),
      removerCanalTeamsGrupo: (grupoId: number, atualizadoEm: string, idCorrelacao: string) =>
        configuracao.removerCanalTeamsGrupo(cliente, grupoId, atualizadoEm, idCorrelacao),
      // Spec 0016: os eventos do canal do grupo.
      lerEventosCanalGrupo: (grupoId: number) => configuracao.lerEventosCanalGrupo(cliente, grupoId),
      definirEventosCanalGrupo: (grupoId: number, eventos: readonly string[], atualizadoEm: string, idCorrelacao: string) =>
        configuracao.definirEventosCanalGrupo(cliente, grupoId, eventos, atualizadoEm, idCorrelacao),
    },
    // Spec 0015: leituras das telas do portal, pela Data API com a RLS da sessão.
    // Spec 0032 (entrega A): catálogo, modelos de tarefas e portais na administração.
    catalogoAdministracao: {
      lerCatalogo: (f: catalogoAdministracao.FiltroDoCatalogo) => catalogoAdministracao.lerCatalogo(cliente, f),
      lerItem: (id: number | null) => catalogoAdministracao.lerItem(cliente, id),
      lerModelos: (id: number | null) => catalogoAdministracao.lerModelos(cliente, id),
      lerPortais: (slug: string | null) => catalogoAdministracao.lerPortais(cliente, slug),
      salvarCategoria: (id: number | null, em: string | null, d: catalogoAdministracao.DadosDaCategoria, idCorrelacao: string) =>
        catalogoAdministracao.salvarCategoria(cliente, id, em, d, idCorrelacao),
      moverCategoria: (id: number, em: string, direcao: 'subir' | 'descer', idCorrelacao: string) =>
        catalogoAdministracao.moverCategoria(cliente, id, em, direcao, idCorrelacao),
      salvarItem: (id: number | null, em: string | null, d: catalogoAdministracao.DadosDoItem, idCorrelacao: string) =>
        catalogoAdministracao.salvarItem(cliente, id, em, d, idCorrelacao),
      publicarItem: (id: number, em: string, publicado: boolean, idCorrelacao: string) =>
        catalogoAdministracao.publicarItem(cliente, id, em, publicado, idCorrelacao),
      salvarRascunho: (itemId: number, em: string, variaveis: unknown[], idCorrelacao: string) =>
        catalogoAdministracao.salvarRascunho(cliente, itemId, em, variaveis, idCorrelacao),
      publicarFormulario: (itemId: number, em: string, idCorrelacao: string) =>
        catalogoAdministracao.publicarFormulario(cliente, itemId, em, idCorrelacao),
      salvarAprovacoes: (itemId: number, em: string, niveis: catalogoAdministracao.NivelParaGravar[], substitutoId: string | null,
        confirma: boolean, idCorrelacao: string) =>
        catalogoAdministracao.salvarAprovacoes(cliente, itemId, em, niveis, substitutoId, confirma, idCorrelacao),
      salvarModelo: (id: number | null, em: string | null, d: catalogoAdministracao.DadosDoModelo, idCorrelacao: string) =>
        catalogoAdministracao.salvarModelo(cliente, id, em, d, idCorrelacao),
      salvarPortal: (id: number | null, em: string | null, d: catalogoAdministracao.DadosDoPortal, idCorrelacao: string) =>
        catalogoAdministracao.salvarPortal(cliente, id, em, d, idCorrelacao),
      // Spec 0032, seção 17 (entrega B).
      lerIdentidadeDoPortal: (id: number) => catalogoAdministracao.lerIdentidadeDoPortal(cliente, id),
      salvarIdentidadeDoPortal: (id: number, em: string, cor: string | null, texto: string | null, idCorrelacao: string) =>
        catalogoAdministracao.salvarIdentidadeDoPortal(cliente, id, em, cor, texto, idCorrelacao),
      lerMarcaDaInstalacao: () => catalogoAdministracao.lerMarcaDaInstalacao(cliente),
      salvarMarcaDaInstalacao: (em: string, cor: string | null, idCorrelacao: string) =>
        catalogoAdministracao.salvarMarcaDaInstalacao(cliente, em, cor, idCorrelacao),
    },
    portal: {
      lerPortalDeEntrada: () => portal.lerPortalDeEntrada(cliente),
      lerCategorias: (portalId: number) => portal.lerCategorias(cliente, portalId),
      lerCategoria: (portalId: number, categoriaId: number) => portal.lerCategoria(cliente, portalId, categoriaId),
      lerCategoriaDoItem: (portalId: number, itemId: number) => portal.lerCategoriaDoItem(cliente, portalId, itemId),
      lerDetalhesDasLinhas: (carrinhoId: number) => portal.lerDetalhesDasLinhas(cliente, carrinhoId),
      lerMinhasSolicitacoes: (usuarioId: string, portalId: number) => portal.lerMinhasSolicitacoes(cliente, usuarioId, portalId),
      lerEstadosDosItens: (requisicoes: readonly number[]) => portal.lerEstadosDosItens(cliente, requisicoes),
      lerPedido: (numero: string, portalId: number) => portal.lerPedido(cliente, numero, portalId),
      lerNomeDaPessoa: (usuarioId: string) => portal.lerNomeDaPessoa(cliente, usuarioId),
      // Spec 0025: RPCs de forma fixa do solicitante e leituras do relato e do cancelamento.
      buscarNoPortal: (portalId: number, termo: string, tipo: 'servicos' | 'artigos' | null, limite: number, deslocamento: number) =>
        portal.buscarNoPortal(cliente, portalId, termo, tipo, limite, deslocamento),
      listarArtigos: (portalId: number, termo: string | null, categoriaId: number | null, limite: number, deslocamento: number) =>
        portal.listarArtigosDoPortal(cliente, portalId, termo, categoriaId, limite, deslocamento),
      relatarProblema: (r: portal.RelatoAGravar, idCorrelacao: string) => portal.relatarProblema(cliente, r, idCorrelacao),
      lerIncidente: (numero: string) => portal.lerIncidenteDoSolicitante(cliente, numero),
      lerFormatosDasNotas: (numero: string) => portal.lerFormatosDasNotas(cliente, numero),
      previaDoCancelamento: (requisicaoId: number) => portal.previaDoCancelamento(cliente, requisicaoId),
      modoDemonstracaoAtivo: () => portal.modoDemonstracaoAtivo(cliente),
      lerServicosAtivos: () => portal.lerServicosAtivos(cliente),
      lerMotivos: (tipo: 'requisicao' | 'incidente') => portal.lerMotivosDoSolicitante(cliente, tipo),
      lerFusoDaPessoa: (usuarioId: string) => portal.lerFusoDaPessoa(cliente, usuarioId),
      lerNumerosDeDemonstracao: (numeros: readonly string[]) => portal.lerNumerosDeDemonstracao(cliente, numeros),
    },
    // Spec 0034, entrega B: a trilha de auditoria (TELA-235).
    auditoria: {
      lerTrilha: (filtros: FiltrosDaTrilha, cursor: CursorDaTrilha | null, limite: number) => auditoria.lerTrilha(cliente, filtros, cursor, limite),
      lerEvento: (id: number, criadoEm: string) => auditoria.lerEvento(cliente, id, criadoEm),
    },
    // Spec 0014: só RPCs de administrador; nenhuma devolve segredo.
    saida: {
      lerWebhooks: () => saida.lerWebhooksSaida(cliente),
      criarWebhook: (identificador: string, a: saida.AssinaturaAGravar, s: saida.SegredoCifrado, idCorrelacao: string) =>
        saida.criarWebhookSaida(cliente, identificador, a, s, idCorrelacao),
      salvarWebhook: (id: number, atualizadoEm: string, a: saida.AssinaturaAGravar, idCorrelacao: string) =>
        saida.salvarWebhookSaida(cliente, id, atualizadoEm, a, idCorrelacao),
      definirSituacaoWebhook: (id: number, atualizadoEm: string, ativa: boolean, idCorrelacao: string) =>
        saida.definirSituacaoWebhook(cliente, id, atualizadoEm, ativa, idCorrelacao),
      trocarSegredoWebhook: (id: number, atualizadoEm: string, identificador: string, s: saida.SegredoCifrado, idCorrelacao: string) =>
        saida.trocarSegredoWebhook(cliente, id, atualizadoEm, identificador, s, idCorrelacao),
      lerEntregas: (webhookId: number, estado: string | null) => saida.lerEntregasWebhook(cliente, webhookId, estado),
      reenviarEntrega: (entregaId: number, idCorrelacao: string) => saida.reenviarEntregaWebhook(cliente, entregaId, idCorrelacao),
      reenviarDeadLetter: (webhookId: number, desde: Date, ate: Date, idCorrelacao: string) =>
        saida.reenviarDeadLetterWebhook(cliente, webhookId, desde, ate, idCorrelacao),
      lerRegistroDeEntregas: (canal: string | null, estado: string | null, limite?: number) => saida.lerRegistroDeEntregas(cliente, canal, estado, limite),
      lerChamadasDeOrigem: (origemId: number, soFalhas: boolean) => saida.lerChamadasDeOrigem(cliente, origemId, soFalhas),
      lerGrupos: (id: number) => saida.lerGruposWebhook(cliente, id),
      definirGrupos: (id: number, atualizadoEm: string, grupos: readonly number[], idCorrelacao: string) =>
        saida.definirGruposWebhook(cliente, id, atualizadoEm, grupos, idCorrelacao),
      enviarEventoTeste: (id: number, idCorrelacao: string) => saida.enviarEventoTesteWebhook(cliente, id, idCorrelacao),
    },
    notificacoes: {
      lerModelos: () => notificacoes.lerModelosMensagem(cliente),
      salvarModelo: (id: number, atualizadoEm: string, m: { assunto: string | null; corpo: string; ativo: boolean }, idCorrelacao: string) =>
        notificacoes.salvarModeloMensagem(cliente, id, atualizadoEm, m, idCorrelacao),
      restaurarModelo: (id: number, atualizadoEm: string, idCorrelacao: string) =>
        notificacoes.restaurarModeloMensagem(cliente, id, atualizadoEm, idCorrelacao),
      lerRegras: () => notificacoes.lerRegrasNotificacao(cliente),
      salvarRegra: (r: notificacoes.RegraAGravar, idCorrelacao: string) => notificacoes.salvarRegraNotificacao(cliente, r, idCorrelacao),
      lerAlcance: (id: number) => notificacoes.lerAlcanceRegra(cliente, id),
      definirAlcance: (id: number, atualizadoEm: string, a: notificacoes.AlcanceAGravar, idCorrelacao: string) =>
        notificacoes.definirAlcanceRegra(cliente, id, atualizadoEm, a, idCorrelacao),
      enviarTeste: (id: number, idCorrelacao: string) => notificacoes.enviarTesteModelo(cliente, id, idCorrelacao),
      reenviarEnvio: (id: number, idCorrelacao: string) => notificacoes.reenviarEnvio(cliente, id, idCorrelacao),
      lerCanaisComProblema: () => notificacoes.lerCanaisComProblema(cliente),
    },
    // Spec 0023: console do atendimento, leituras `security invoker` e referências pela Data API.
    pedidoEmNome: {
      buscarPessoas: (termo: string) => pedidoEmNome.buscarPessoas(cliente, termo),
      listarPortais: (solicitante: string) => pedidoEmNome.listarPortais(cliente, solicitante),
      listarItens: (solicitante: string, portalId: number, busca: string | null) => pedidoEmNome.listarItens(cliente, solicitante, portalId, busca),
      lerFormulario: (itemId: number, solicitante: string, portalId: number) => pedidoEmNome.lerFormularioEmNome(cliente, itemId, solicitante, portalId),
      submeter: (dados: pedidoEmNome.DadosDoPedidoEmNome, idCorrelacao: string) => pedidoEmNome.submeterEmNome(cliente, dados, idCorrelacao),
    },
    atendimento: {
      registrar: (dados: atendimento.DadosDoRegistro, idCorrelacao: string) => atendimento.registrarNoAtendimento(cliente, dados, idCorrelacao),
      lerMudancasRecentes: (servicoId: number) => atendimento.lerMudancasRecentes(cliente, servicoId),
      tomar: (tarefaId: number, esperado: string, idCorrelacao: string) => atendimento.tomarRegistro(cliente, tarefaId, esperado, idCorrelacao),
      buscarSolicitantes: (padrao: string) => atendimento.buscarSolicitantes(cliente, padrao),
      lerReferenciasDoRegistro: (usuarioId: string) => atendimento.lerReferenciasDoRegistro(cliente, usuarioId),
      lerFila: (p: atendimento.PedidoDaFila) => atendimento.lerFila(cliente, p),
      lerResumo: () => atendimento.lerResumo(cliente),
      lerRegistro: (numero: string) => atendimento.lerRegistro(cliente, numero),
      lerAtividade: (tarefaId: number, filtro: atendimento.FiltroDaAtividade, antes: atendimento.CursorDaAtividade | null, limite: number) =>
        atendimento.lerAtividade(cliente, tarefaId, filtro, antes, limite),
      lerLinhaCompleta: (tarefaId: number, filtro: atendimento.FiltroDaAtividade, notasDasTarefas: boolean,
        antes: atendimento.CursorDaAtividade | null, limite: number) =>
        atendimento.lerLinhaCompleta(cliente, tarefaId, filtro, notasDasTarefas, antes, limite),
      lerHistorico: (tarefaId: number, antes: number | null, limite: number) => atendimento.lerHistorico(cliente, tarefaId, antes, limite),
      lerTarefaDeIncidente: (numero: string) => atendimento.lerTarefaDeIncidente(cliente, numero),
      adicionarNotaFormatada: (tarefaId: number, corpo: string, privada: boolean, idCorrelacao: string) =>
        atendimento.adicionarNotaFormatada(cliente, tarefaId, corpo, privada, idCorrelacao),
      editarNota: (notaId: number, privada: boolean, corpo: string, idCorrelacao: string) =>
        atendimento.editarNota(cliente, notaId, privada, corpo, idCorrelacao),
      excluirNota: (notaId: number, privada: boolean, idCorrelacao: string) => atendimento.excluirNota(cliente, notaId, privada, idCorrelacao),
      assumir: (tarefaId: number, idCorrelacao: string) => atendimento.assumir(cliente, tarefaId, idCorrelacao),
      classificar: (c: atendimento.Classificacao, idCorrelacao: string) => atendimento.classificar(cliente, c, idCorrelacao),
      marcarDuplicado: (tarefaId: number, versao: number, originalNumero: string, idCorrelacao: string) =>
        atendimento.marcarDuplicado(cliente, tarefaId, versao, originalNumero, idCorrelacao),
      desfazerVinculo: (vinculoId: number, idCorrelacao: string) => atendimento.desfazerVinculo(cliente, vinculoId, idCorrelacao),
      lerReaberturas: (tarefaId: number) => atendimento.lerReaberturas(cliente, tarefaId),
      // Spec 0024, entrega B2: prioridade, escalonamento e incidente grave.
      ajustarPrioridade: (tarefaId: number, versao: number, prioridade: string, motivo: string, idCorrelacao: string) =>
        atendimento.ajustarPrioridade(cliente, tarefaId, versao, prioridade, motivo, idCorrelacao),
      voltarPrioridadeCalculada: (tarefaId: number, versao: number, idCorrelacao: string) =>
        atendimento.voltarPrioridadeCalculada(cliente, tarefaId, versao, idCorrelacao),
      alterarImpactoEUrgencia: (tarefaId: number, versao: number, impacto: string, urgencia: string, idCorrelacao: string) =>
        atendimento.alterarImpactoEUrgencia(cliente, tarefaId, versao, impacto, urgencia, idCorrelacao),
      escalar: (e: atendimento.Escalonamento, idCorrelacao: string) => atendimento.escalarRegistro(cliente, e, idCorrelacao),
      definirIncidenteGrave: (tarefaId: number, versao: number, grave: boolean, motivo: string, idCorrelacao: string) =>
        atendimento.definirIncidenteGrave(cliente, tarefaId, versao, grave, motivo, idCorrelacao),
      justificarSemAnaliseDeCausa: (tarefaId: number, versao: number, justificativa: string, idCorrelacao: string) =>
        atendimento.justificarSemAnaliseDeCausa(cliente, tarefaId, versao, justificativa, idCorrelacao),
      lerEstadoDaB2: (tarefaId: number, ajustada: boolean) => atendimento.lerEstadoDaB2(cliente, tarefaId, ajustada),
      lerAprovacoesDoRegistro: (tarefaId: number) => atendimento.lerAprovacoesDoRegistro(cliente, tarefaId),
      lerErrosConhecidosDoRegistro: (tarefaId: number) => atendimento.lerErrosConhecidosDoRegistro(cliente, tarefaId),
      lerFilhosAbertos: (paiId: number) => atendimento.lerFilhosAbertos(cliente, paiId),
      responderAosFilhos: (paiId: number, corpo: string, idCorrelacao: string) => atendimento.responderAosFilhos(cliente, paiId, corpo, idCorrelacao),
      resolverComFilhos: (paiId: number, versao: number, idCorrelacao: string) => atendimento.resolverComFilhos(cliente, paiId, versao, idCorrelacao),
      incluirEmCopia: (tarefaId: number, usuarioId: string, idCorrelacao: string) => atendimento.incluirEmCopia(cliente, tarefaId, usuarioId, idCorrelacao),
      retirarDeCopia: (tarefaId: number, usuarioId: string, idCorrelacao: string) => atendimento.retirarDeCopia(cliente, tarefaId, usuarioId, idCorrelacao),
      lerCalendarios: (ids: readonly number[]) => atendimento.lerCalendarios(cliente, ids),
      lerReferenciasDoIncidente: (tipo?: 'incidente' | 'item_requisicao' | 'tarefa_incidente') => atendimento.lerReferenciasDoIncidente(cliente, tipo),
      // Spec 0028, entrega B: o RITM no console e o cancelamento do pedido.
      lerRitm: (numero: string) => atendimento.lerRitm(cliente, numero),
      lerPreviaDoCancelamento: (numero: string) => atendimento.lerPreviaDoCancelamento(cliente, numero),
      cancelarPedido: (c: atendimento.CancelamentoDoPedido, idCorrelacao: string) => atendimento.cancelarPedido(cliente, c, idCorrelacao),
      lerMembrosDoGrupo: (grupoId: number) => atendimento.lerMembrosDoGrupo(cliente, grupoId),
      lerGrupo: (grupoId: number) => atendimento.lerGrupo(cliente, grupoId),
    },
    // Spec 0030, fase B: os acessos da própria pessoa e a troca de senha.
    contaSeguranca: {
      listarMeusAcessos: () => contaSeguranca.listarMeusAcessos(cliente),
      exportarMeusAcessos: () => contaSeguranca.exportarMeusAcessos(cliente),
      registrarTrocaDeSenhaPropria: (idCorrelacao: string) => contaSeguranca.registrarTrocaDeSenhaPropria(cliente, idCorrelacao),
    },
    // Spec 0030: o registro do acesso usa a conexão do servidor (a sessão não executa a função).
    acessos: {
      registrar: (acesso: AcessoDaConta) => repositorioAcessos().registrar(acesso),
    },
    // Conexão própria (POSTGRES_URL), criada só na primeira tentativa contada.
    limite: {
      permitir: (regra: RegraDeLimite, valor: string) => limitador().permitir(regra, valor),
      zerar: (regra: RegraDeLimite, valor: string) => limitador().zerar(regra, valor),
      // Revisão da spec 0019, achado 2: o login reserva a falha por IP antes do Auth e devolve no acerto.
      reservar: (regra: RegraDeLimite, valor: string) => limitador().reservar(regra, valor),
      devolver: (regra: RegraDeLimite, valor: string, reserva: string) => limitador().devolver(regra, valor, reserva),
    },
  };
}

export type AcessoDados = ReturnType<typeof criarAcessoDados>;
