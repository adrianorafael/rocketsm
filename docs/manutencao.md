# Manutenção e evolução: FeedSM

É o documento de quem vai **mexer** no sistema: o README diz o que o app é e como subir; este diz onde mudar cada coisa e como não quebrar (R13).

**Versão atual:** `0.17.1` · **Última migração:** `20261217101300_agrupa_avisos_de_seguranca` · **Revisado em:** `2026-12-11`

---

## 1. Mapa: onde mudar cada coisa

Camadas da ADR 0025: `app/` (entrada) chama `lib/casos-de-uso/`, que usa `lib/dominio/` (puro) e `lib/dados/` (o único que fala com o Supabase, por um cliente recebido no `ContextoExecucao`).

| Para mudar… | Mexa em | E atualize também |
| --- | --- | --- |
| Uma regra de negócio | `lib/dominio/<arquivo>.ts` (puro) e o caso de uso em `lib/casos-de-uso/` | Teste unitário, spec, CHANGELOG |
| Uma consulta | `lib/dados/<arquivo>.ts`, exposto por `criarAcessoDados` em `lib/dados/index.ts` | Teste unitário com cliente falso |
| Uma tabela ou política | Nova migração (`npx supabase migration new <verbo>_<objeto>`), RLS ligada no mesmo arquivo da tabela; nunca editar migração já aplicada | `qa/banco/bateria.sql`, `npm run db:ensaio`, `npm run db:tipos` |
| Uma variável de ambiente | `lib/env.ts`, `.env.example`, painel da Vercel nos três ambientes | README, `tests/unit/env.test.ts` (CT-001 confere as chaves) |
| Um código de erro | `lib/dominio/erros.ts` (código e status HTTP da SD-011) | CT-012 |
| Um campo de log | Lista fechada em `lib/observabilidade/log.ts` (SD-080) | CT-010, revisão de dado pessoal (SD-082) |
| Um cabeçalho de segurança | `next.config.ts` (fixos) ou `lib/seguranca/csp.ts` (CSP com nonce) | CT-026, CT-027 |
| A página de manutenção | `app/(publico)/manutencao/page.tsx`; liberações em `lib/seguranca/manutencao.ts` | CT-022 a CT-024 |
| Uma rota | Pasta em `app/`, nome em `ROTAS` de `lib/rotas.ts`, 301 da antiga em `next.config.ts` | CT-030 |
| Uma tela do portal | Página em `app/(publico)/portais/[portal]/`, leitura em `lib/casos-de-uso/portal/telas.ts` e `lib/dados/portal.ts`, texto e regra de apresentação em `lib/dominio/portal/`, componentes em `components/` | `tests/unit/portal-*.test.ts`, `npm run test:e2e` (CT-T08), spec 0015 |
| A entrada `/`, a política de privacidade e o rodapé do portal | `app/page.tsx` (portal de entrada, `lerPortalDeEntrada`), `app/(publico)/politica-de-privacidade/page.tsx` (texto provisório até a tela de textos legais), `RodapePortal` em `components/portal/cabecalho-portal.tsx` | `tests/unit/portal-dados.test.ts`, `npm run test:e2e`, spec 0015 (desvios 16 e 17) |
| Uma tela de entrada (login, segundo fator, recuperação, senha nova) | Página em `app/(acesso)/` com o layout do painel da marca, formulário em `components/acesso/`, ação em `app/_acoes/autenticacao.ts`; o link do e-mail em `app/(acesso)/confirmar-acesso/route.ts`; a volta ao endereço de origem em `destinoDeVolta` e `TELAS_DE_ENTRADA` (`lib/rotas.ts`) | `tests/unit/autenticacao-acoes.test.ts`, `tests/unit/rotas.test.ts`, `npm run test:e2e` (Auth falso e Postgres local), spec 0018 |
| O foco no título na troca de rota | `components/portal/foco-no-titulo.tsx`; o esqueleto marca `[data-esqueleto]` em `components/ui/esqueleto.tsx` | `npm run test:e2e` (foco depois de cada troca), spec 0015 (desvio 14) |
| Uma cor, espaço, raio ou texto | Só pelo bloco `@theme` do handoff, copiado sem mudança na seção A de `app/globals.css`; componente novo na seção C, com `var(--...)` | `tests/unit/telas-tema.test.ts` (CT-T01, CT-T02) |
| O seed | `scripts/seed.ts` (hoje esqueleto, ADR 0019) | CT-B12 |
| Quem pode abrir uma página ou ação | `exigirSessao`, `exigirPapel` ou `exigirAdministracao` de `lib/sessao.ts` no início; a regra em `decidirAcesso` (`lib/dominio/autenticacao.ts`) | `tests/unit/autorizacao.test.ts`, spec 0003 |
| A prova de que a senha foi trocada | `privado.senhas_conhecidas` e `public.concluir_definicao_de_senha()` (migração `20261205140000`); nunca guardar o hash, só o resumo | AUT31 a AUT42, `npm run db:ensaio:regressao` |
| Papel, lote ou exigência de MFA da sessão | `public.minha_autorizacao()` (nova migração) e `lib/dados/autenticacao.ts`; nunca o claim do JWT | `qa/banco/autenticacao.sql`, CT-A01 a CT-A05 |
| Uma ação de autenticação | `app/_acoes/autenticacao.ts` (porta) e `lib/casos-de-uso/autenticacao/` | `tests/unit/autenticacao-acoes.test.ts` |
| Uma transição de estado | `TRANSICOES` em `lib/dominio/registros/maquina.ts` e a semente de `public.transicoes_estado` em nova migração (as duas iguais) | `tests/unit/registros-paridade.test.ts`, `qa/banco/registros.sql`, spec 0004 |
| Uma ação de registro | `app/_acoes/registros.ts`, `lib/casos-de-uso/registros/`, regra em `lib/dominio/registros/regras.ts`, RPC em nova migração | `tests/unit/registros-casos-de-uso.test.ts`, `npm run test:cobertura` |
| O que sai de um registro para a tela | `serializarRegistro` em `lib/dominio/registros/serializador.ts` (allowlist; nota privada só com `podeLerInterno`) | `tests/unit/registros-serializador.test.ts` |
| Uma mensagem de login ou senha | `MENSAGENS` em `lib/dominio/autenticacao.ts` (pt-BR, sem revelar se o e-mail existe) | CT-A14, CT-A17 |
| Um limite de taxa | `LIMITES` em `lib/dominio/autenticacao.ts` (CTRL-009); contador em `lib/dados/limite.ts` | `tests/unit/limite.test.ts` |
| A renovação da sessão | `lib/supabase/proxy.ts`, chamado por `proxy.ts` | CT-A30 |
| O prazo ou o escalonamento de SLA | SQL de `privado.*` em nova migração e a porta em `lib/dominio/sla/` (as duas iguais) | `tests/fixtures/sla-casos.json`, `tests/unit/sla-paridade.test.ts`, `qa/banco/sla.sql`, spec 0005 |
| O texto de uma notificação | `lib/dominio/notificacoes/mensagem.ts` (sem título em sensível, sem corpo de nota) | `tests/unit/notificacoes-mensagem.test.ts` |
| A escada de novas tentativas | `ESCADA_SEGUNDOS` em `lib/dominio/filas/atraso.ts` | `tests/unit/filas-atraso.test.ts`, `tests/unit/jobs-despacho-e-envio.test.ts` |
| Uma etapa do tique | `lib/casos-de-uso/jobs/tique.ts`; acesso ao banco em `lib/dados/filas.ts`; agenda em `vercel.json` | `tests/unit/jobs-despacho-e-envio.test.ts`, `tests/unit/agenda-vercel.test.ts` |
| O provedor de e-mail | Adaptador em `lib/integracoes/email/` que implementa `ProvedorEmail` | `tests/unit/resend.test.ts` |
| Uma operação da API pública | `lib/casos-de-uso/integracoes/api.ts` (ordem: corpo, IP, credencial, escopo, limite, validação, idempotência, efeito); escopo em `lib/dominio/integracoes/escopos.ts`; corpo em `lib/dominio/integracoes/entradas-da-api.ts`; SQL em nova migração, invoker sob a RLS de `feedsm_integracao` | `tests/unit/integracoes-api.test.ts`, `qa/banco/integracoes.sql`, spec 0006 |
| O webhook de entrada ou uma predefinição | `lib/casos-de-uso/integracoes/webhook.ts`; mapeador e JSONPath em `lib/dominio/integracoes/`; predefinição em `predefinicoes.ts` | `tests/unit/integracoes-mapeador.test.ts`, `tests/unit/integracoes-webhook.test.ts`, `npm run test:cobertura` |
| O formulário dinâmico do item | `lib/dominio/catalogo/formulario.ts` e `privado.validar_respostas` em nova migração (as duas iguais) | `tests/fixtures/formulario-casos.json`, `tests/unit/catalogo-paridade.test.ts`, `qa/banco/catalogo.sql`, spec 0007 |
| O limite ou a forma da linha do carrinho | `lib/dominio/catalogo/carrinho.ts` e o gatilho `trg_itens_carrinho_limite` ou `privado.motivo_indisponivel` em nova migração | `tests/unit/catalogo-carrinho.test.ts`, `qa/banco/catalogo.sql`, Prova 7 |
| Uma ação de catálogo, pedido ou aprovação | `app/_acoes/catalogo.ts`, `lib/casos-de-uso/catalogo/`, `lib/dados/catalogo.ts` | `tests/unit/catalogo-casos-de-uso.test.ts` |
| Quem aprova e o efeito da decisão | `privado.criar_aprovacoes_nivel`, `privado.resultado_do_nivel` e o gatilho `trg_aprovacoes_efeito`; a porta em `lib/dominio/aprovacoes/decisao.ts` | `tests/unit/aprovacoes.test.ts`, `qa/banco/catalogo.sql`, Prova 8 |
| O avanço das SCTASK ou o estado da REQ | `privado.avancar_item_requisicao`, `privado.calcular_estado_requisicao`; a porta em `lib/dominio/requisicoes/fluxo.ts` | `tests/unit/requisicoes.test.ts`, `qa/banco/catalogo.sql` |
| Um prazo de retenção padrão ou uma categoria nova | Seed e limites de `public.politicas_retencao` em nova migração; o bloco da categoria em `privado.executar_retencao` (só linhas terminais, em lote); o corte em `lib/dominio/lgpd/retencao.ts` e `privado.corte_por_prazo` (as duas iguais) | `tests/fixtures/lgpd-casos.json`, `tests/unit/lgpd-paridade.test.ts`, `qa/banco/lgpd.sql`, spec 0008 |
| O que a anonimização apaga ou mantém | `privado.anonimizar_titular` e `privado.anonimizar_registro`; a redação da trilha em `privado.registrar_auditoria` (migração 20261208100100) e a máscara em `privado.mascarar_carga_auditoria` | `qa/banco/lgpd.sql` (LGP09 a LGP11, LGP16), Prova 10 |
| O conteúdo da exportação do titular | `public.exportar_meus_dados` em nova migração e o esquema estrito `EsquemaDaExportacao` em `lib/dominio/lgpd/titular.ts`, juntos (chave a mais faz a ação falhar) | `tests/unit/lgpd-titular.test.ts`, `qa/banco/lgpd.sql` (LGP12, LGP13), Prova 9 |
| A etapa de retenção do tique ou os adaptadores do Auth e do Storage | `lib/casos-de-uso/jobs/retencao.ts` (janela, lote, orçamento, `PortaLgpdExterna`), `lib/dados/retencao.ts`; o adaptador real entra em `lib/supabase/admin.ts` e em `lib/casos-de-uso/jobs/dependencias.ts` | `tests/unit/jobs-retencao.test.ts` |
| O risco, a janela, o plano de aprovação ou o resultado do nível da CHG | `lib/dominio/mudancas/{risco,janela,aprovacao}.ts` e `privado.pontuar_risco`, `faixa_risco`, `janelas_sobrepoem`, `plano_aprovacao_mudanca`, `resultado_nivel_mudanca` em nova migração (as duas iguais) | `tests/fixtures/mudancas-casos.json`, `tests/unit/mudancas-paridade.test.ts`, `qa/banco/problemas-e-mudancas.sql` (MUD01), spec 0009 |
| Uma guarda de avanço do PRB ou da CHG | `lib/dominio/problemas/guardas.ts` ou `lib/dominio/mudancas/guardas.ts` e `privado.conferir_avanco_problema` ou `privado.conferir_avanco_mudanca` em nova migração (as duas iguais); o sinal novo entra em `public.contexto_de_problema` ou `contexto_de_mudanca` e no esquema estrito de `lib/dados/problemas.ts` ou `lib/dados/mudancas.ts` | `tests/unit/problemas.test.ts`, `tests/unit/mudancas.test.ts`, `qa/banco/problemas-e-mudancas.sql`, Prova 11 |
| Quem aprova a CHG e o efeito da decisão | `privado.aprovadores_mudanca`, `privado.criar_aprovacoes_mudanca` e o gatilho `trg_aprovacoes_efeito_mudanca` (migração 20261209100200) | `qa/banco/problemas-e-mudancas.sql` (MUD12 a MUD15, MUD22, MUD25), Prova 11 |
| Uma ação de problema, mudança, modelo ou congelamento | `app/_acoes/problemas.ts` ou `app/_acoes/mudancas.ts` (adaptador comum em `app/_acoes/executar.ts`), `lib/casos-de-uso/{problemas,mudancas}/`, `lib/dados/{problemas,mudancas}.ts` | `tests/unit/problemas-e-mudancas-casos-de-uso.test.ts` |
| Uma regra do artigo (grafo, termo de busca, slug, normalização, referências em nota) | `lib/dominio/conhecimento/` e o SQL de `privado.transicao_artigo_valida`, `termo_de_busca`, `slug_do_titulo`, `normalizar_texto_artigo` em nova migração (as duas iguais) | `tests/fixtures/conhecimento-casos.json`, `tests/unit/conhecimento-paridade.test.ts`, `qa/banco/conhecimento.sql` (KB01), spec 0010 |
| Quem edita, publica ou arquiva um artigo | `privado.pode_editar_artigo`, `pode_publicar_artigo`, `pode_arquivar_artigo` (pelo grupo da categoria, RF-327) em nova migração; a mensagem em `lib/dominio/conhecimento/maquina.ts` | `qa/banco/conhecimento.sql`, `tests/unit/conhecimento-dominio.test.ts` |
| Quem lê um artigo | Política `artigos_select` e `privado.pode_ler_artigo_interno` em nova migração | `qa/banco/conhecimento.sql` (KB07), Prova 12 |
| O HTML do corpo do artigo | `lib/dominio/conhecimento/markdown.ts` (escape completo, esquemas de link permitidos) | `tests/unit/conhecimento-dominio.test.ts` (CT-K11) |
| Uma ação da base de conhecimento | `app/_acoes/conhecimento.ts`, `lib/casos-de-uso/conhecimento/`, `lib/dados/conhecimento.ts` | `tests/unit/conhecimento-casos-de-uso.test.ts` |
| A combinação de papéis, o ciclo de gestores ou a hierarquia do grupo | `lib/dominio/administracao/{papeis,pessoas,grupos}.ts` e `privado.papeis_combinam`, `gestor_cria_ciclo`, `hierarquia_de_grupo_valida` em nova migração (as duas iguais) | `tests/fixtures/administracao-casos.json`, `tests/unit/administracao-paridade.test.ts`, `qa/banco/administracao.sql` (ADM01), spec 0011 |
| O corte de sessões ou o início da sessão | `privado.usuario_ativo()`, `privado.inicio_da_sessao()` e `privado.cortar_sessoes` em nova migração | `qa/banco/administracao.sql` (ADM14, ADM15), Prova 13 |
| A matriz de permissões ou o "por que vê" | `lib/dominio/administracao/matriz.ts` (com o documento de papéis) e `explicacao.ts`; `privado.motivos_de_acesso` em nova migração, junto do esquema Zod do motivo | `tests/unit/administracao-dominio.test.ts`, `qa/banco/administracao.sql` (ADM13) |
| A etapa `contas` do tique ou o adaptador do Auth Admin | `lib/casos-de-uso/jobs/contas.ts` (`PortaContasExterna`, despacho exaustivo pelo tipo, lote, reserva), `lib/dados/contas.ts` (`privado.reservar_pedidos_de_conta`), `lib/supabase/admin.ts` (chamadas do Auth Admin e do Storage) e `lib/casos-de-uso/jobs/dependencias.ts` (onde o adaptador é montado) | `tests/unit/jobs-contas.test.ts`, `tests/unit/supabase-admin.test.ts`, RB-14 |
| O repasse das aprovações de quem é desativado | `privado.repassar_aprovacoes` em nova migração, a partir da cópia de 20261217100500 (ordem: delegado, sequência da RN-415, gestores de mudança) | `qa/banco/contas.sql` (CNT08), spec 0012 |
| A importação de pessoas por CSV | `lib/dominio/administracao/importacao.ts` (leitor, colunas, limites, frases), `lib/casos-de-uso/administracao/importacao.ts`; `public.importar_usuarios` e `privado.importar_linha` em nova migração (os códigos de erro das duas pontas em `MOTIVOS_DA_LINHA`) | `tests/unit/administracao-importacao.test.ts`, `qa/banco/contas.sql` (CNT07) |
| A troca de e-mail ou a redefinição do MFA | `public.trocar_email_usuario`, `public.redefinir_mfa_usuario` e o gatilho `trg_auth_users_sincronizar_email` em nova migração; o texto do e-mail em `lib/dominio/administracao/contas.ts` | `tests/unit/administracao-contas.test.ts`, `qa/banco/contas.sql` (CNT03 a CNT05) |
| O que a anonimização apaga ou o prazo do convite encerrado | Nova cópia inteira de `privado.anonimizar_titular` ou `privado.executar_retencao` (partir de 20261212100300 e 20261212100200) | `qa/banco/contas.sql` (CNT09, CNT14), `qa/banco/lgpd.sql`, Prova 14 |
| Uma ação de pessoas, grupos ou papéis | `app/_acoes/administracao.ts`, `lib/casos-de-uso/administracao/`, `lib/dados/administracao.ts` | `tests/unit/administracao-casos-de-uso.test.ts` |
| A faixa de um parâmetro, a matriz, a hierarquia de categoria ou um item do checklist de go-live | `lib/dominio/configuracao/` e `privado.parametro_invalido`, `matriz_prioridade_valida`, `hierarquia_de_categoria_valida`, `avaliar_go_live` (e `fatos_go_live`) em nova migração, com as fixtures de `tests/fixtures/configuracao-casos.json` | `tests/unit/configuracao-paridade.test.ts`, `qa/banco/configuracao.sql` (CFG01, CFG03), Prova 15 |
| Um segredo cifrado na aplicação (canal do Teams, segredo do webhook de saída) | `lib/cifragem.ts` (ADR 0023) e as RPCs `definir_canal_teams_grupo`, `remover_canal_teams_grupo`, `criar_webhook_saida` e `trocar_segredo_webhook`; coluna cifrada nova também em `aadDoSegredo` (`lib/casos-de-uso/jobs/segredos.ts`), `privado.segredos_a_recifrar` e `privado.regravar_segredo` | `tests/unit/cifragem.test.ts`, `tests/unit/jobs-webhooks-saida.test.ts`, `qa/banco/configuracao.sql` (CFG11), `qa/banco/saida.sql` (SAI03, SAI08) |
| O fato "permite demonstração" do checklist de go-live | `instalacao.permite_demo` (só o provisionamento grava, espelho de `FEEDSM_PERMITE_DEMO`) e `privado.fatos_go_live` (20261213100400); o parâmetro das RPCs não tem efeito | `qa/banco/configuracao.sql` (CFG12), Prova 16 |
| Uma ação da configuração | `app/_acoes/configuracao.ts`, `lib/casos-de-uso/administracao/configuracao.ts`, `lib/dados/configuracao.ts` | `tests/unit/configuracao-casos-de-uso.test.ts` |
| O que um destino de webhook aceita | `lib/dominio/integracoes/saida.ts` e `lib/dominio/enderecos.ts`, e `privado.url_de_saida_invalida` e `ip_reservado` em nova migração (as duas iguais); o DNS e a fixação do IP em `lib/integracoes/http/saida.ts` | `tests/fixtures/saida-casos.json`, `tests/unit/saida-paridade.test.ts`, `tests/unit/http-saida.test.ts`, `qa/banco/saida.sql` (SAI01, SAI05), Prova 17 |
| O corpo, a assinatura ou a escada do webhook de saída | `lib/dominio/integracoes/webhooks-saida.ts`; a carga e o mapa de eventos em `privado.carga_webhook` e `privado.evento_de_webhook`; a etapa em `lib/casos-de-uso/jobs/webhooks-saida.ts` | `tests/unit/saida-dominio.test.ts`, `tests/unit/jobs-webhooks-saida.test.ts`, `qa/banco/saida.sql` (SAI07) |
| As variáveis ou a validação de um modelo de mensagem | `lib/dominio/notificacoes/modelos.ts` e `privado.modelo_invalido` em nova migração (as duas iguais); modelo novo só por migração, com o texto de fábrica | `tests/fixtures/saida-casos.json`, `tests/unit/saida-paridade.test.ts`, `qa/banco/saida.sql` (SAI01, SAI04) |
| A troca da chave de integrações | `FEEDSM_VERSAO_CHAVE_INTEGRACOES` e `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES_ANTERIOR` no painel; a etapa `segredos` do tique recifra em lotes | `tests/unit/env.test.ts`, `tests/unit/jobs-webhooks-saida.test.ts`, `qa/banco/saida.sql` (SAI08) |
| A troca da chave de dados | `FEEDSM_VERSAO_CHAVE_DADOS` e `FEEDSM_CHAVE_DADOS_ANTERIOR` no painel; a etapa `dados_cifrados` do tique recifra em lotes. Coluna nova cifrada com a chave de dados entra em `aadDoDadoCifrado` (`lib/casos-de-uso/jobs/dados-cifrados.ts`), `privado.dados_a_recifrar` e `privado.regravar_dado_cifrado`, juntos | `tests/unit/jobs-canal-e-dados.test.ts`, `qa/banco/canais.sql` (CAN05) |
| Quem recebe um evento no canal do Teams | `privado.destinos_de_canal` (mapa da divergência 1 da spec 0016) e a lista de `grupos.canal_eventos` (check da coluna e `EVENTOS_DO_CANAL` em `lib/dominio/notificacoes/canal-teams.ts`, juntos) | `qa/banco/canais.sql` (CAN03), `tests/unit/jobs-canal-e-dados.test.ts` |
| O cartão, o limite por URL ou os desfechos do envio ao Teams | `lib/dominio/notificacoes/canal-teams.ts` (cartão, Markdown, 24 KB, `LIMITE_DO_CANAL`) e `lib/casos-de-uso/jobs/canal-teams.ts` (ordem do envio, vez no limite, desfechos) | `tests/unit/canais-dominio.test.ts`, `tests/unit/jobs-canal-e-dados.test.ts` |
| O que a fila do Teams aceita | `privado.conferir_saida_ao_canal` (gatilho `trg_fila_envios_conferir_canal`) em nova migração | `qa/banco/canais.sql` (CAN08), Prova 18 |
| As famílias de variáveis ou a renderização no banco | `variaveisDaFamilia` e `renderizar` em `lib/dominio/notificacoes/modelos.ts` e `privado.variaveis_da_familia` e `renderizar_modelo` em nova migração (as duas iguais) | `tests/fixtures/canais-casos.json`, `tests/unit/canais-paridade.test.ts`, `qa/banco/canais.sql` (CAN01) |
| Um aviso da administração por e-mail ou o aviso de desativação | `privado.avisar_pessoas`, `enfileirar_aviso_por_email` e `avisar_desativacao` em nova migração; o modelo `aviso_conta_email` | `qa/banco/canais.sql` (CAN06, CAN07) |
| O convite ou o link de senha pelo modelo | `lib/supabase/admin.ts` (`criarConta`, `generateLink` com `invite` e `recovery`) e os modelos `conta_convite_email` e `conta_definir_senha_email` | `tests/unit/supabase-admin.test.ts`, RB-14 |
| Uma ação de notificações ou de webhooks de saída | `app/_acoes/notificacoes.ts`, `app/_acoes/integracoes-de-saida.ts`, `lib/casos-de-uso/administracao/`, `lib/dados/notificacoes.ts`, `lib/dados/saida.ts` | `tests/unit/saida-casos-de-uso.test.ts`, `tests/unit/limites-e-regras-casos-de-uso.test.ts` |
| O limite de e-mails por hora ou as isenções | `privado.vigiar_limite_de_email` (gatilho `trg_fila_envios_vigiar_limite_de_email`, nome escolhido para rodar depois de `trg_fila_envios_sem_nota_privada`), a conta comum `privado.motivo_de_retencao_de_email` (o limite de 20), a trava sem espera `privado.travar_endereco_de_email` e `privado.email_conta_no_limite`, em nova migração (spec 0017, 0.16.1); a janela de 10 minutos do aviso de segurança isento em `privado.avisar_seguranca_da_conta`, chamada por `public.definir_papeis_usuario` (0.17.1) | `qa/banco/limites-e-regras.sql` (LIM03, LIM04, LIM14, LIM15, LIM17), Provas 19, 23, 24, 25, 28 e 30 |
| O limite de testes ou o reenvio | `privado.conferir_limite_de_testes` (5 por hora, pela trilha ACAO) e `public.reenviar_envio` (reconfere o destinatário, com o interno por todos os eventos de `detalhes.eventos`, e passa pela conta do limite), em nova migração | `qa/banco/limites-e-regras.sql` (LIM12, LIM13), Provas 21, 22 e 29 |
| Quando a falha marca o canal "com problema" | `falhaDoEndereco` em `lib/dominio/notificacoes/canal-com-problema.ts` (hoje só o 400 `validation_error` do Resend) | `tests/unit/canal-com-problema.test.ts` |
| O resumo da hora | `privado.gerar_resumos_email` (id do resumo determinístico por endereço e hora, complementar por endereço, hora e menor id quando o da hora já existe; decide de novo a retida por trava ocupada) e a etapa `resumos_email` em `lib/casos-de-uso/jobs/tique.ts` | `qa/banco/limites-e-regras.sql` (LIM05, LIM14c), Prova 27, `tests/unit/limites-e-regras-casos-de-uso.test.ts` |
| As condições de uma regra de notificação | `motivoDasCondicoes` em `lib/dominio/notificacoes/alcance.ts` e `privado.condicoes_de_regra_invalidas` em nova migração (as duas iguais); o casamento em `privado.regra_casa` e os extras em `privado.reservar_eventos` (recriada por cópia) | `tests/fixtures/regras-casos.json`, `tests/unit/regras-paridade.test.ts`, `qa/banco/limites-e-regras.sql` (LIM01, LIM07, LIM08), Prova 20 |
| O canal com problema | `privado.marcar_canal_com_problema` (chamada pela etapa `envios` em `lib/casos-de-uso/jobs/enviar.ts`), o gatilho `trg_fila_envios_desmarcar_problema` e `public.reenviar_envio` | `qa/banco/limites-e-regras.sql` (LIM11) |

## 2. Rotina

| Tarefa | Frequência | Como | Responsável |
| --- | --- | --- | --- |
| Atualizar dependências | Quando o Dependabot abrir | Ler o CHANGELOG do pacote, `npm ci`, a CI inteira, preview | a definir |
| e2e das telas | Toda mudança de tela, componente, CSP ou proxy | `NODE_PATH=<pasta com o playwright> npm run test:e2e` (sobrescreve `.next/`: rode `npm run build` antes de publicar) | desenvolvedor |
| Ensaio do banco | Toda mudança de migração | `npm run db:ensaio` (também na CI) | desenvolvedor |
| Ligar a manutenção | Antes de migração com risco | `FEEDSM_MANUTENCAO=true` no painel e novo deploy; `/api/saude` continua no ar | operador |
| Backup e restauração | Ver docs/10-system-design/observabilidade-e-operacao.md | a definir quando houver projeto | operador |

## 3. Como diagnosticar

| Sintoma | Onde olhar primeiro | Causa mais comum |
| --- | --- | --- |
| Build para no `prebuild` | Mensagem de `lib/env.ts` com o nome da variável | Variável ausente num ambiente, ou `POSTGRES_URL` na porta 5432 em Preview ou Production |
| `/api/saude` em 503 | Log `saude.falhou` pelo `id_correlacao` do cabeçalho `x-feedsm-correlacao` | Banco fora, lento além de 250 ms, ou `public.saude()` sem grant |
| Script ou estilo bloqueado no navegador | Console do navegador (a CSP bloqueia fora do `next dev`, spec 0015) | Página estática sem o nonce (o layout usa `connection()`), atributo `style` em componente, `next/image` ou `next/font` (gravam estilo sem nonce), ou página padrão do Next sem `error.tsx` e `not-found.tsx` |
| Pessoa presa em `/entrar` com sessão válida | `minha_autorizacao()` sem linha (sem perfil) ou `ativo = false` | Perfil não criado, ou conta desativada |
| Login sempre "Não foi possível entrar agora." | Log `autenticacao.limite_indisponivel` | `POSTGRES_URL` errada ou pooler fora: o limitador falha fechado |
| `/api/saude` em 429 | Log `saude.limitada` | Monitor com intervalo curto demais, ou vários monitores atrás do mesmo IP |
| Tique em 401 | Log `job.tique` com `codigo_erro` `nao_autorizado` | `CRON_SECRET` ausente no ambiente ou diferente da que a Vercel manda |
| E-mail não sai | `execucoes_job.detalhes.etapas.envios` e `fila_envios.ultimo_erro` | Variáveis do provedor ausentes (`sem_provedor`), domínio não verificado no Resend (`dead_letter` com 403) ou linha `bloqueada_nota_privada` |
| Tique não roda | Schedules no painel da Vercel e `execucoes_job` com `nome = 'tique'` | Schedule inativo no ambiente, manutenção ligada (o proxy reescreve para 503) ou cadência do Hobby |
| Commit recusado | Mensagem do hook | Hook de `commit-msg` recusa atribuição de IA; `pre-commit` roda os scanners |

## 4. Decisões que limitam a evolução

- [ADR 0025](00-controle/registro-de-decisoes/0025-camadas-e-acesso-a-dados.md): camadas e acesso a dados.
- [ADR 0019](00-controle/registro-de-decisoes/0019-primeiro-admin-por-seed.md): primeiro administrador por convite, nunca senha em variável.
- [ADR 0008](00-controle/registro-de-decisoes/0008-integracoes-por-papel-postgres-dedicado.md): papel `feedsm_integracao` sob RLS.
- Specs [0001](../specs/0001-fundacao.md), [0002](../specs/0002-banco-e-rls.md), [0003](../specs/0003-autenticacao-e-autorizacao.md), [0004](../specs/0004-nucleo-de-registros.md) e [0005](../specs/0005-sla-filas-e-jobs.md).

## 5. Dívida técnica registrada

| Item | Por que existe | Risco de deixar | Plano |
| --- | --- | --- | --- |
| Seed é esqueleto | Convite do administrador e marca `troca_de_senha_pendente` ficaram fora da spec 0003 | Baixo: sai com código 2 | Spec do seed e do convite |
| Job `limpeza_limites` (SD-137) não existe | A spec 0005 trouxe o tique, mas só com SLA, despacho e envio | Baixo: `eventos_limite` cresce sem limpeza; o índice por chave e data mantém a contagem rápida | Spec de retenção e limpeza |
| Slack e Teams só com interface e dublê | Destino e segredo cifrado vêm com a spec das integrações de chat | Baixo: esses canais contam `sem_destino` no tique | Spec das integrações de chat |
| E-mail e webhook de saída sem link para o registro (PEND-100) | Não há tela de registro do agente; a rota do solicitante da spec 0015 (`portal.solicitacao`) pede o slug do portal, que o despacho e o webhook não têm; a TELA-018 (spec 0018) só abre REQ, e INC e RITM ainda têm o aviso provisório | Baixo: o e-mail traz o número | Spec da primeira tela de registro (`linkDoRegistro` em `despacharEventos`) |
| Link de recuperação a verificar num projeto (PEND-192 proposta) | `/confirmar-acesso` (spec 0018) aceita o link padrão (`?code=`, PKCE) e o do modelo com `token_hash`; o modelo "Reset Password" do projeto e as Redirect URLs (`<site>/confirmar-acesso`) não foram conferidos num Supabase real | Médio: sem a URL na lista, o Auth manda o link para o Site URL e a pessoa cai em `/recuperar-acesso?link=invalido` | No provisionamento: pôr `<site>/confirmar-acesso` nas Redirect URLs; se o modelo usar `token_hash`, o link é `{{ .SiteURL }}/confirmar-acesso?token_hash={{ .TokenHash }}&type=recovery` |
| Convite sem tela (PEND-190 proposta) e cadastro do segundo fator sem tela (PEND-191 proposta) | O quadro do convite pede dados que nenhuma leitura sem senha traz; o servidor não tem `mfa.enroll` | Alto: quem chega por convite ou tem MFA exigido sem fator fica sem tela; bloqueia o go-live | Próxima spec das telas de entrada |
| `typescript` 6 e `eslint` 9 | Faixas de peer de `eslint-config-next` e plugins | Baixo | Quando os plugins aceitarem as versões novas (Dependabot) |
| Tela de integrações não existe | Espera o design (P-050); `criarOrigemIntegracao` e `testarMapeamento` estão prontos | Baixo: origem só pelo caso de uso | Spec da tela de Administração > Integrações |
| Migrações nunca aplicadas num Supabase real | Não há projeto | Médio | CT-B08 a CT-B11 na primeira instalação |
