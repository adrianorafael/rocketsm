# Spec: Problemas, mudanças e calendário de mudanças no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0009-problemas-e-mudancas` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-10 |
| **Versão alvo** | 0.8.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a conduzir o problema (PRB) e a mudança (CHG) pelas regras de `03-regras-de-negocio/problemas.md` e `mudancas.md`, sem tela (P-050): o PRB nasce sozinho ou a partir de incidentes, recebe causa raiz, contorno, solução definitiva e o vínculo com o artigo de erro conhecido, e ao ser resolvido resolve os incidentes escolhidos que a pessoa pode resolver; a CHG nasce padrão (de modelo ativo), normal ou emergencial, tem janela, planos, questionário de risco, conflito e congelamento conferidos, recebe as aprovações pelo risco (dono do serviço, gestores de mudança, CAB por maioria), vai a `agendada` só com o conjunto aprovado, é implementada dentro da janela, revisada e fechada com resultado e, na emergencial, com a revisão pós-implementação.

Princípio desta spec, o mesmo da 0007: **o banco é a barreira, o servidor é a mensagem**. A pessoa que atende o registro pode chamar `mudar_estado_registro` ou atualizar `tarefas` direto pela Data API; por isso cada guarda que depende de dado (causa raiz, artigo publicado, janela, congelamento, conjunto de aprovações, CTASK por fase, resultado, revisão) fica num gatilho, e o domínio repete as mesmas guardas para devolver a mensagem antes de gravar. As duas portas das regras numéricas (pontuação do risco, sobreposição de janelas, resultado do nível por maioria) são provadas pelas mesmas fixtures (`tests/fixtures/mudancas-casos.json`).

## 2. O que já existe e não se repete

A spec 0004 e as migrações dela já cobrem, e esta spec só usa:

- o grafo de PRB e das três variantes de CHG em `public.transicoes_estado` e `lib/dominio/registros/maquina.ts` (161 arestas, paridade em `tests/unit/registros-paridade.test.ts`): **nenhuma aresta nova**. Reprogramar a padrão é mudar a janela sem mudar o estado; converter em normal é trocar a variante no rascunho; reverter é `em_implementacao` para `em_revisao`;
- quem pode cada transição (agente, coordenador, gestor de mudanças, responsável, sistema) e as guardas genéricas (`grupo_preenchido`, `nota`, `motivo_cancelamento`, `sem_filhas_abertas`, `duplicado_de_aberto`);
- `mudar_estado_registro`, `atribuir_registro`, `adicionar_nota`, `vincular_registros`, `cancelar_registro` (que cancela as PTASK e CTASK abertas) e `contexto_de_acao`;
- os vínculos `causado_por` (INC para PRB e para CHG) e `resolve` (CHG para PRB) e o limite de um PRB por INC (RN-021, `20261206100000`);
- as tabelas `problemas`, `mudancas`, `tarefas_mudanca` (com a fase), `aprovacoes` (com `conjunto`, `nivel` e `modo`, que aceita `maioria`) e `artigos` (com `erro_conhecido` e `problema_id`);
- da spec 0007: `decidir_aprovacao` (aprovador ou delegado, rejeição com 10 caracteres, só o nível corrente), a delegação com escopo `mudancas` (`privado.delegacao_cobre`), `minhas_aprovacoes` e o calendário de dias úteis (`privado.dias_uteis_entre`, `privado.calendario_do_registro`).

## 3. Fora de escopo

- Telas e rotas: página do PRB, da CHG, calendário `/mudancas/calendario` (RF-137), pauta do CAB. Esperam o design (P-050). Aqui ficam a leitura do calendário e a lista de conflitos para a tela.
- Base de conhecimento: gerar, revisar e publicar o artigo de erro conhecido (RN-207 "Gerar artigo", RF-284), destaque na busca (RN-208), faixa "Corrigido em" (RN-218). Aqui o PRB só se liga a um artigo que já existe, marcado como erro conhecido daquele PRB, e a transição confere que ele está publicado.
- Notificações e jobs: aviso dos 10 dias úteis de observação (RN-217), lembrete e vencimento da revisão pós-implementação (RN-269), marca "Janela expirada" e alerta do fim da janela (RN-274, RN-275), rejeição automática por prazo (RN-414), notificação sem agrupamento da emergencial (RN-268). Os eventos de atividade já nascem pelos gatilhos da spec 0004; o despacho é o da spec 0005.
- Efeito automático do duplicado (RN-024, RN-220: os INC passam ao PRB que fica) e a proposta automática ao PRB quando a CHG `resolve` fecha (RN-022, RN-216): ficam como nota privada no PRB, sem tela de proposta.
- Sugestão de CHG recente ao registrar INC (RF-141, painel lateral): depende da tela; o vínculo `causado_por` e seu efeito na CHG estão aqui.
- Anexos dos planos (RN-257), ressalva do aprovador no topo da CHG (RF-134): telas.
- Fase 2: RF-118, RF-119, RF-142, RF-143, RF-144 e o modo `maioria` em níveis de item de catálogo (P-048).

## 4. Requisitos funcionais

### Problema

| # | Requisito |
| --- | --- |
| RF-P01 | Registrar PRB (RF-110, RN-201 a RN-203): `public.registrar_problema` com título (5 a 160), descrição, impacto, urgência, grupo, serviço, categoria, sistemas afetados e responsável opcionais; nasce em `novo`, canal `agente`, prioridade pela matriz, `origem_problema = proativo`. Só quem atende `problema` no grupo (política `tarefas_insert`). |
| RF-P02 | PRB a partir de incidentes (RF-090, RN-200, RN-210): a mesma RPC com a lista de INC (1 a 50) cria o PRB `reativo`, copia do primeiro INC o que não veio (título, descrição, serviço, categoria) e vincula cada INC por `causado_por` na mesma transação. INC que a pessoa não vê é "não encontrado"; INC já ligado a outro PRB recusa tudo (RN-021). |
| RF-P03 | Análise (RF-113, RN-202, RN-205, RN-206): `public.registrar_analise_problema` grava causa raiz, método (`cinco_porques`, `ishikawa`, `linha_do_tempo`, `outro`), solução de contorno e solução definitiva, cada texto até 10.000 caracteres, só em estado não terminal e com a versão lida. O contorno vale em qualquer estado não terminal (RN-206). |
| RF-P04 | Guardas de avanço do PRB, no domínio e no banco: `novo` para `em_analise` exige serviço (RN-202); para `causa_identificada`, causa raiz de pelo menos 30 caracteres (RN-205); para `erro_conhecido`, causa, contorno e artigo vinculado, publicado e marcado como erro conhecido do próprio PRB (RN-207); para `resolvido`, solução definitiva de pelo menos 30 caracteres e uma evidência: CHG `resolve` fechada com `sucesso` ou `sucesso_com_ressalvas`, ou a justificativa "corrigido sem mudança" (RN-213), e nenhuma PTASK aberta (RN-212); `resolvido` para `fechado`, 10 dias úteis desde a resolução pelo calendário do PRB ou justificativa de 10 a 1.000 caracteres (RN-217). |
| RF-P05 | Erro conhecido como vínculo (RF-114, RN-207, P-011): `public.vincular_erro_conhecido(prb, versao, artigo)` liga o artigo marcado como erro conhecido daquele PRB (qualquer estado do artigo); a transição a `erro_conhecido` confere a publicação. A criação e a publicação do artigo são da spec da base de conhecimento. |
| RF-P06 | Efeitos do PRB por gatilho: ao chegar a `causa_identificada`, cada INC vinculado recebe a nota privada "Causa identificada no PRBnnnnnnn" (RN-205); ao ir a `cancelado`, "Problema PRBnnnnnnn cancelado" (RN-220). O vínculo continua como histórico. |
| RF-P07 | Resolver o PRB e os incidentes (RF-117, RN-213, RN-215): `public.resolver_problema(prb, versao, solucao, justificativa_sem_mudanca, incidentes, texto)` grava a solução, leva o PRB a `resolvido` e, para cada INC escolhido entre os vinculados, em `novo`, `em_atendimento` ou `em_espera`, que a pessoa pode atender, com categoria e sem ITASK aberta, resolve com `resolvido_definitivo` e o texto (padrão da RN-215, editável, 20 a 5.000). Devolve `resolvidos` e `pendentes` com o motivo (`nao_vinculado`, `sem_permissao`, `sem_categoria`, `tarefas_abertas`, `falhou`); os de outro grupo recebem a nota privada de sugestão. INC terminal ou `resolvido` não é tocado nem listado (desvio 2). |
| RF-P08 | Fechar o PRB (RN-217): `public.fechar_problema(prb, versao, justificativa)` grava a justificativa quando o período de observação não terminou e leva a `fechado`. Reabrir (RN-219) e cancelar (RN-220) continuam pelas RPCs da spec 0004. |

### Mudança

| # | Requisito |
| --- | --- |
| RF-P09 | Registrar CHG (RF-130, RN-250, RN-251): `public.registrar_mudanca(variante, titulo, descricao, grupo, responsavel, servico, modelo)` cria em `rascunho`. Normal e emergencial: só quem atende `mudanca` no grupo ou o gestor de mudanças. Padrão: modelo obrigatório, ativo (RN-252, RF-132), copia descrição, serviço, planos, risco `baixo` e as CTASK do modelo. |
| RF-P10 | Editar a CHG (RN-251, RN-253, RN-255, RN-257, RN-260): `public.salvar_mudanca(chg, versao, campos)` grava justificativa, planos, tempo de reversão (1 a 10.080 minutos), justificativa do plano de teste "não se aplica" (emergencial), justificativa da emergência, janela, serviços afetados (até 20) e respostas do questionário. Planos, serviços e respostas só em `rascunho` e, as respostas, também em `avaliacao` (RN-260); planos da padrão nunca (RN-253); janela em `rascunho`, `avaliacao` e `agendada` (reprogramação, RF-P17). Janela com fim depois do início e no máximo 72 horas (RN-255). |
| RF-P11 | Risco (RF-133, RN-258, RN-259): `pontuarRisco` e `privado.pontuar_risco` somam as cinco perguntas (usuários afetados, criticidade do serviço principal pelo cadastro, indisponibilidade, histórico, reversão testada) de 0 a 18; 0 a 5 `baixo`, 6 a 11 `medio`, 12 a 18 `alto`. O banco recalcula ao gravar respostas ou serviço (gatilho). `public.elevar_risco_mudanca` só pelo gestor, em `avaliacao`, só para cima, com justificativa de 10 a 500 caracteres; o risco gravado é o maior entre o calculado e o elevado. Padrão: sempre `baixo`. |
| RF-P12 | Conflito (RF-138, RN-262): duas CHG em `avaliacao`, `aguardando_aprovacao`, `agendada` ou `em_implementacao` estão em conflito quando compartilham um serviço (principal ou afetado) e as janelas se sobrepõem (início de uma antes do fim da outra e vice-versa). `public.conflitos_da_mudanca(chg)` lista as CHG em conflito. Conflito não bloqueia: entrar em `avaliacao`, em `aguardando_aprovacao` ou em `agendada` (padrão), e reprogramar, com conflito exige a justificativa "ciente do conflito" (10 a 1.000 caracteres), gravada na CHG. |
| RF-P13 | Congelamento (RF-139, RN-263, RN-264): `public.congelamentos_mudanca` (nome, início, fim, todos os serviços ou lista, motivo), cadastrado pelo gestor de mudanças ou pelo administrador (`public.criar_congelamento`). CHG padrão e normal com janela sobreposta a congelamento que abranja algum dos seus serviços não vão a `agendada` nem a `aguardando_aprovacao`. A emergencial vai, e o banco grava o aviso na CHG. `public.conceder_excecao_congelamento` pelo gestor, com justificativa, libera só aquela CHG normal. |
| RF-P14 | Avançar pela aresta do grafo com `public.avancar_mudanca(chg, versao, para, nota, justificativa_conflito, justificativa_fora_do_prazo, justificativa_inicio)`, que grava as justificativas que vieram e muda o estado; as guardas e os efeitos são dos gatilhos (desvio 1). Sair do rascunho (RN-251, RN-268): título, descrição, justificativa, serviço, responsável, grupo, janela, três planos e tempo de reversão; normal e emergencial com o questionário respondido; emergencial aceita o plano de teste vazio com a justificativa "não se aplica" e exige INC vinculado (`causado_por` ao contrário: vínculo `relacionado` ou `causado_por` com um INC) ou a justificativa da emergência. |
| RF-P15 | Enviar para aprovação (RF-134, RN-256, RN-265, RN-268): a normal, de `avaliacao`, pelo gestor, com antecedência de 3 dias úteis pelo calendário da CHG ou justificativa de "aceite fora do prazo"; a emergencial, do `rascunho`, pelo solicitante ou responsável. CTASK de planejamento terminais (RN-277). Ao entrar em `aguardando_aprovacao`, o banco cria um conjunto novo de APR pelo plano fixo da RN-265: normal `baixo`, nível 1 gestores de mudança em `qualquer_um`; `medio`, nível 1 dono do serviço principal e nível 2 gestores em `qualquer_um`; `alto`, nível 1 dono do serviço e nível 2 o CAB em `maioria`; emergencial, nível único gestores em `qualquer_um` com prazo de 4 horas; reprogramação (RF-P17), nível único gestores. Solicitante e responsável ficam fora de toda APR (RN-265); dono excluído ou ausente cai nos gestores; nível sem ninguém recusa o envio. |
| RF-P16 | Decisão do conjunto (RN-266, RN-270, RN-271, P-060 proposta): o efeito da decisão numa APR de CHG avalia o nível (`todos`, `qualquer_um` e `maioria`: aprova com mais da metade aprovada, rejeita quando a maioria fica impossível); aprovado, cria o próximo nível ou, sem próximo, leva a CHG a `agendada` (o congelamento é conferido de novo, RN-270); rejeitado, cancela as pendentes do conjunto e devolve a CHG a `rascunho` com o motivo em nota privada. A CHG só chega a `agendada` vinda de `aguardando_aprovacao` com o conjunto corrente aprovado, por qualquer caminho. |
| RF-P17 | Reprogramar (RN-272): `public.reprogramar_mudanca(chg, versao, inicio, fim, justificativa_conflito)` numa CHG `agendada`: na padrão, a janela muda e a CHG continua `agendada` (com conflito, congelamento e máximo do modelo conferidos); na normal e na emergencial, a CHG volta a `aguardando_aprovacao` com o nível único dos gestores. |
| RF-P18 | Agendar a padrão (RN-252, RN-253): `agendada` só com janela dentro da duração máxima do modelo, modelo ainda ativo, sem congelamento e CTASK de planejamento terminais; grava "pré-aprovada pelo modelo" no evento. `public.converter_em_normal(chg, versao)` só em `rascunho`, padrão para normal (RN-250, RN-253); o tipo não muda em nenhum outro caso. |
| RF-P19 | Implementar (RF-131, RN-273, RN-274, RN-276): `agendada` para `em_implementacao` de 15 minutos antes do início até o fim da janela; antes disso só o gestor, com justificativa; depois do fim, nunca (janela expirada: reprogramar ou cancelar). Ao entrar, as CTASK `pendente` de implementação e teste abrem; ao entrar em `em_revisao`, as de revisão. |
| RF-P20 | Concluir e reverter (RN-277, RN-278, RN-283): concluir exige CTASK de implementação e teste terminais; `public.reverter_mudanca(chg, versao, motivo)` cancela as CTASK de implementação e teste abertas ("Mudança revertida"), grava resultado `revertida` e o motivo, e leva a `em_revisao`. |
| RF-P21 | Resultado e revisão (RF-140, RN-269, RN-278, RN-279, RN-282): `public.registrar_resultado_mudanca` só em `em_revisao`, pelo responsável ou gestor: `sucesso`, `sucesso_com_ressalvas`, `falha` ou `revertida`, com "o que aconteceu e o que aprendemos" (30 a 5.000) para as três últimas, início e fim reais. `public.registrar_revisao_pos_implementacao` só pelo gestor, em `em_revisao`, na emergencial. Fechar exige resultado, texto quando exigido, todas as CTASK terminais e, na emergencial, a revisão. Depois de `fechada`, nada disso muda. |
| RF-P22 | Incidente causado por mudança (RF-141, RN-282, RN-023): ao gravar `causado_por` de INC para CHG, a CHG em `em_revisao` com resultado `sucesso` recebe a nota privada "CHGnnnnnnn causou o INCnnnnnnn. Revise o resultado antes de fechar." e a CHG em `em_implementacao`, "Avalie a reversão". O contexto da CHG traz a contagem de INC causados. |
| RF-P23 | Modelo de mudança padrão (RF-132, RN-252, RN-254): `public.modelos_mudanca` (nome, descrição, serviço, grupo, planos, tempo de reversão, janela máxima em minutos, situação `ativo`, `suspenso` ou `inativo`, quem ativou e quando) e `public.tarefas_modelo_mudanca` (título, fase, grupo). `public.salvar_modelo_mudanca` e `public.definir_situacao_modelo` só pelo gestor; ativar grava quem e quando (a pré-aprovação) e reativar um suspenso exige justificativa. A CHG padrão fechada com `falha` ou `revertida` conta para o modelo: a segunda em 90 dias suspende o modelo. |
| RF-P24 | CTASK por fase (RN-276): `criar_tarefa_filha` (mesma assinatura) cria a CTASK de implementação, teste e revisão em `pendente` enquanto a CHG não chegou à fase, e `aberta` depois; planejamento sempre `aberta`. |
| RF-P25 | Calendário (RF-137, RN-261): `public.calendario_mudancas(de, ate)` devolve as CHG que a pessoa vê em `avaliacao` até `em_revisao` com janela no intervalo (até 92 dias), com número, título, variante, risco, estado, serviços, conflito e congelamento, e os congelamentos do intervalo. O solicitante que não atende não recebe nada. |
| RF-P26 | Contexto da decisão: `public.contexto_de_problema(prb)` e `public.contexto_de_mudanca(chg)` (`security definer`, só para quem lê o interno do registro) devolvem os sinais das guardas (textos preenchidos, artigo, evidência da CHG, dias úteis, janela, conflitos, congelamento, conjunto de aprovações, CTASK por fase e estado, resultado, revisão, INC causados). |
| RF-P27 | Casos de uso e Server Actions sem tela em `app/_acoes/problemas.ts` e `app/_acoes/mudancas.ts`, uma por caso de uso: `exigirSessao` ou `exigirPapel`, Zod, caso de uso, mensagens do domínio. |

## 5. Requisitos não funcionais

- `lib/dominio/problemas/` e `lib/dominio/mudancas/` cobertos a 100% (linhas, ramos, funções, instruções) por `npm run test:cobertura`, sem banco; os demais domínios continuam a 100%, inclusive `registros`, que esta spec não altera.
- Mensagens em pt-BR num só lugar por módulo (R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Nenhuma chamada usa a secret key (ADR 0025).

## 6. Modelo de dados

Três migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura removida, nenhuma aresta nova.

`20261209100000_cria_problemas_e_mudancas.sql`:

| Objeto | Papel |
| --- | --- |
| `problemas.metodo_analise`, `solucao_definitiva`, `justificativa_sem_mudanca`, `justificativa_fechamento` | RF-P03, RF-P04, RF-P08 |
| `mudancas.modelo_id`, `respostas_risco`, `pontuacao_risco`, `risco_elevado`, `justificativa_risco`, `tempo_reversao_minutos`, `justificativa_sem_teste`, `justificativa_emergencia`, `justificativa_conflito`, `justificativa_fora_do_prazo`, `justificativa_inicio`, `aviso_congelamento`, `excecao_congelamento`, `excecao_congelamento_por_id`, `motivo_reversao`, `licoes`, `inicio_real`, `fim_real`, `revisao_pos_implementacao`, `revisado_por_id`, `revisado_em` | RF-P10 a RF-P21 |
| `public.servicos_mudanca (mudanca_id, servico_id)` | serviços afetados (RN-262) |
| `public.modelos_mudanca`, `public.tarefas_modelo_mudanca` | RF-P23 |
| `public.congelamentos_mudanca`, `public.servicos_congelamento` | RF-P13 |
| políticas `problemas_insert`, `problemas_update`, `mudancas_insert`, `mudancas_update`, grants por coluna | o atendente grava pelas RPCs invoker; `risco`, `risco_elevado`, `resultado`, `tipo_mudanca`, `revisao_pos_implementacao` e a exceção sem grant de update |
| `privado.pontuar_risco`, `privado.faixa_risco`, `privado.servicos_da_mudanca`, `privado.conflitos_mudanca`, `privado.congelamento_da_mudanca`, `privado.resultado_nivel_mudanca`, `privado.aprovacao_mudanca_concluida`, `privado.criar_aprovacoes_mudanca` | regras do banco |
| RPCs de RF-P01 a RF-P26 | invoker para o que o atendente grava sob a RLS; definer, com `auth.uid()`, conta ativa, MFA e papel conferidos, para as colunas protegidas (ADR 0034 proposta) |

`20261209100100_protege_avanco_de_problemas_e_mudancas.sql`: gatilhos `before` em `tarefas` (`privado.conferir_avanco_problema`, `privado.conferir_avanco_mudanca`) e em `mudancas` (`privado.conferir_dados_mudanca`: o que muda em qual estado, tipo, risco, resultado, padrão só de modelo ativo). Migração própria para a prova de regressão (Prova 11).

`20261209100200_cria_efeitos_de_problemas_e_mudancas.sql`: gatilhos de efeito: APR ao entrar em `aguardando_aprovacao`, decisão do conjunto (`trg_aprovacoes_efeito_mudanca`), APR pendentes canceladas ao voltar a `rascunho` e ao cancelar, CTASK por fase, notas nos INC, nota da CHG que causou incidente, suspensão do modelo; `criar_tarefa_filha` com a fase (mesma assinatura) e `privado.envolvido_no_registro` (mesma assinatura) com o responsável da CHG.

Tabela nova com RLS, as restritivas `_mfa` e `_demo_isolado` e a política no mesmo arquivo.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/{problemas,mudancas}.ts` chamam `lib/sessao.ts` e `lib/casos-de-uso/{problemas,mudancas}/*`, que decidem em `lib/dominio/{registros,problemas,mudancas}/*` (puro) e gravam por `lib/dados/{problemas,mudancas}.ts` (só `rpc`).

## 8. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão e papel → sinais do banco (`contexto_de_acao` e o contexto do tipo; invisível é 404) → domínio (`decidirTransicao` da spec 0004 e as guardas do tipo) → RPC → banco (RLS, grants, gatilhos de guarda, transição, versão).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Padrão nasce agendada?** RF-132 diz que a CHG padrão "nasce `agendada`"; RN-252 e o workflow, que nasce em `rascunho` e vai a `agendada` quando o responsável escolhe a janela. Vale RN-252 (o grafo não tem início em `agendada`).
2. **Evidência da resolução do PRB**: RF-111 diz "solução definitiva ou CHG fechada"; RN-213, solução definitiva **e** CHG fechada com sucesso ou justificativa. Vale RN-213.
3. **Fechar o PRB**: RF-111 diz "revisão concluída pelo coordenador"; RN-217, 10 dias úteis de observação ou justificativa. Vale RN-217.
4. **Erro conhecido automático**: RF-114 diz que publicar o artigo leva o PRB a `erro_conhecido`; RN-207 e o workflow, que o coordenador faz a transição e o banco confere a publicação. Vale RN-207.
5. **Texto da resolução em lote**: RF-117 "Resolvido pela correção do PRB..."; RN-215 traz o texto padrão editável. Vale RN-215.
6. **Maioria do CAB**: RN-265, RN-266 e RF-134 pedem `maioria` no nível do CAB no MVP; P-048 deixou `maioria` para a Fase 2 dizendo que ela "só aparecia" no painel. Vale RN-266 só para o nível da CHG; o RITM continua avaliando `maioria` como `todos` (spec 0007). Premissa proposta P-060.
7. **"Grupo Gestores de mudança"**: RN-265 e RN-268 falam de um grupo; o esquema tem o papel `gestor_de_mudancas` (P-013) e nenhum grupo fixo. Vale o papel: o nível "gestores" vai a cada pessoa ativa com o papel. O CAB é o grupo da CHG (`grupo_cab_id`) ou o `instalacao.grupo_cab_padrao_id`. O plano de aprovação é a tabela fixa da RN-265; `niveis_aprovacao` de mudança não é lido no MVP. Premissa proposta P-061.
8. **Iniciar fora da janela**: RN-273 deixa o gestor iniciar "fora disso" com justificativa; RN-274 diz que a janela expirada só se reprograma ou cancela. Vale: antes da janela, o gestor com justificativa; depois do fim, ninguém (RN-274, mais específica).
9. **Quem fecha a CHG**: RF-140 diz o gestor; RN-279, RN-281 e o workflow, o responsável ou o gestor. Vale RN-279.
10. **Tipo depois do rascunho**: RF-130 diz que o tipo não muda depois de sair do rascunho; RN-250 e RN-253, que só muda de padrão para normal, e só no rascunho. Vale RN-250.
11. **Quando o conflito pede justificativa**: RN-262 diz "para avançar de estado"; o workflow cita a justificativa ao enviar para avaliação e ao agendar. Vale: ao entrar em `avaliacao`, `aguardando_aprovacao` e `agendada` (padrão) e ao reprogramar; as transições seguintes não pedem de novo.
12. **Prazo das APR de mudança** (RN-267): o menor entre o prazo padrão e "1 dia útil antes da janela". Aqui em horas corridas: o menor entre 72 horas e 24 horas antes do início, nunca menos de 1 hora; a emergencial, 4 horas. A contagem em dias úteis fica a verificar com a tela (desvio).
13. **Emergencial ligada a incidente** (RN-268, RF-135): "vínculo com o INC que motivou". O grafo de vínculos só admite `causado_por` do INC para a CHG ou `relacionado`; vale qualquer um dos dois.
14. **Problema a partir de incidente**: RN-020 e RN-200 falam de INC "vinculado"; vale `causado_por` do INC para o PRB (P-052).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dezenove Server Actions (seis de problema, treze de mudança, modelo e congelamento); 22 RPCs públicas novas e uma recriada com a mesma assinatura (`criar_tarefa_filha`), só `authenticated`; cinco tabelas novas, todas com RLS, `_mfa` e `_demo_isolado` (desvio 1) |
| **Autorização** | Papel do banco para entrar na ação; `pode_atender_tarefa` e o contexto para decidir; RLS e grants por coluna nas RPCs invoker; papel `gestor_de_mudancas` conferido no banco para elevar risco, revisão pós-implementação, exceção, modelos e congelamentos |
| **Guardas no banco** | Gatilhos `before` que leem dados, não quem chama: valem para a RPC, para a Data API e para o dono. A passagem a `agendada` sem o conjunto aprovado é recusada para todo papel (Prova 11) |
| **Colunas protegidas** | `risco`, `risco_elevado`, `resultado`, `tipo_mudanca`, `revisao_pos_implementacao`, `excecao_congelamento` sem grant de update; só funções definer com a regra (ADR 0034 proposta) |
| **Autoaprovação** | Solicitante e responsável fora do conjunto na criação; `envolvido_no_registro` passa a contar o responsável da CHG, e `decidir_aprovacao` recusa quem virou responsável depois |
| **Desvio** (ADR 0034 proposta) | Guardas de dados por gatilho e ações do gestor em `security definer`, no molde das ADR 0029 e 0032 |
| **Riscos residuais** | (1) a anonimização da spec 0008 (`privado.anonimizar_registro`) ainda não anula os textos livres novos da CHG e do PRB (lições, revisão, justificativas, solução definitiva); (2) o prazo das APR de mudança em horas corridas (divergência 12); (3) o CAB vazio (sem grupo nem padrão) faz o envio de risco alto falhar com 22023 até o administrador definir o grupo |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Nenhum campo de pessoa novo além de `revisado_por_id`, `excecao_congelamento_por_id` e `modelos_mudanca.ativado_por_id` (ids). Os textos livres novos podem citar pessoas: risco residual 1.

## 10. Critérios de aceite

```
RF-P04
  DADO o PRB em em_analise com causa raiz vazia
  QUANDO o agente o leva a causa_identificada pela Data API
  ENTÃO o banco recusa com 23514 e o domínio devolve "Descreva a causa raiz para avançar."

RF-P07
  DADO o PRB com 3 INC do grupo do agente em em_espera, 1 de outro grupo e 1 fechado
  QUANDO o agente resolve o PRB mantendo a seleção
  ENTÃO os 3 vão a resolvido, o do outro grupo recebe a sugestão e o fechado não muda

RF-P15
  DADO a CHG normal de risco alto
  QUANDO o gestor a envia para aprovação
  ENTÃO nasce o nível 1 para o dono do serviço; aprovado, nasce o nível 2 para cada membro do CAB em maioria

RF-P16
  DADO a CHG normal em aguardando_aprovacao com o nível 1 pendente
  QUANDO o responsável a atualiza para agendada pela Data API
  ENTÃO o banco recusa com 23514

RF-P13
  DADO o congelamento de todos os serviços sobre a janela
  QUANDO o responsável agenda a CHG padrão
  ENTÃO o banco recusa; a emergencial vai com o aviso gravado

RF-P19
  DADO a CHG agendada para daqui a 2 horas
  QUANDO o responsável inicia a implementação
  ENTÃO recebe "A implementação pode começar a partir de 15 minutos antes do início da janela."
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-P01 a CT-P05 | RF-P04, RF-P07: guardas do PRB, escolha dos INC a resolver, mensagens | Unitário | `tests/unit/problemas.test.ts` |
| CT-P06 a CT-P14 | RF-P10 a RF-P21: janela, risco, conflito, congelamento, plano de aprovação, resultado do nível, guardas da CHG, início | Unitário | `tests/unit/mudancas.test.ts` |
| CT-P15 | RF-P11, RF-P12, RF-P16: paridade com o banco pelas fixtures | Unitário e banco | `tests/unit/mudancas-paridade.test.ts`, `qa/banco/problemas-e-mudancas.sql` (MUD01) |
| CT-P16 a CT-P18 | RF-P01 a RF-P27: casos de uso, dados e ações com o cliente simulado | Unitário | `tests/unit/problemas-e-mudancas-casos-de-uso.test.ts` |
| CT-P19 | `lib/dominio/{problemas,mudancas}` a 100% | Cobertura | `npm run test:cobertura` |
| CT-P20 | Banco: PRB01 em diante e MUD02 em diante, cada regra como agente, gestor, responsável, estranho e pela Data API | Ensaio de banco | `qa/banco/problemas-e-mudancas.sql` |
| CT-P21 | Prova 11: com a conferência do conjunto aprovado sabotada em `20261209100100`, falham exatamente as verificações da CHG que vai a `agendada` sem o CAB | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-P22 | RPCs pelo PostgREST real | Integração (QA) | projeto Supabase, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.8.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, comandos e armadilhas.
- `docs/00-controle` (premissas P-060 a P-062, divergências da seção 8, ADR 0034, matriz) e `docs/11-design`: texto proposto no relatório, sem edição.

## 13. Evidências

Conferido em 2026-12-10, no commit da versão 0.8.0:

| Evidência | Resultado |
| --- | --- |
| `npm run db:ensaio` | 1310 de 1310 verificações; 191 em `qa/banco/problemas-e-mudancas.sql` (MUD01, PRB01 a PRB15, MUD02 a MUD32) |
| `npm run db:ensaio:regressao` | onze provas; a Prova 11 falha exatamente MUD13a e MUD13b com a conferência do conjunto aprovado sabotada; a Prova 2 continua com REG01, REG02, REG06, REG26 e REG54 |
| `npm test` | 53 arquivos, 757 testes |
| `npm run test:cobertura` | `lib/dominio/problemas` e `lib/dominio/mudancas` a 100% em linhas, ramos, funções e instruções, com os demais domínios |
| `npm run lint`, `npm run typecheck`, `npm run build`, `npm run scan`, `npm audit --omit=dev --audit-level=critical` | sem erro; 0 vulnerabilidades |
| CT-P22 (PostgREST real) | a verificar no primeiro projeto Supabase |

## 14. Questões em aberto

1. Aceitar a maioria só no nível do CAB (P-060) e os gestores de mudança pelo papel, com a tabela fixa da RN-265 (P-061)?
2. Aceitar as catorze decisões da seção 8 (P-062)?
3. Aceitar a ADR 0034 (guardas por gatilho e ações do gestor em `security definer`)?
4. A anonimização dos textos novos (risco residual 1) entra numa revisão da spec 0008?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Contagem da superfície.** A seção 9 previa dezoito Server Actions e dezenove RPCs; saíram dezenove ações (a de avançar o PRB pela RPC genérica da spec 0004 entrou como ação própria) e 22 RPCs públicas: `avancar_mudanca` (o avanço da CHG com as justificativas na mesma transação) e as leituras `contexto_de_problema`, `contexto_de_mudanca` e `conflitos_da_mudanca` não estavam contadas. As leituras não têm Server Action: servem às páginas que esperam o design.
2. **Motivo `estado` fora da resposta.** RF-P07 listava `estado` entre os pendentes; o INC terminal ou já resolvido não é tocado nem listado (o mesmo que "não é tocado" do próprio RF-P07), e entraram `nao_vinculado` (escolhido que não é do PRB) e `falhou` (a resolução daquele INC falhou e os outros seguiram). A prévia do domínio (`previaDaResolucao`) segue a mesma regra.
3. **Funções auxiliares legíveis pela sessão.** `privado.incidentes_do_problema`, `artigo_erro_conhecido`, `conflitos_mudanca`, `sugerir_resolucao_incidente` e `motivo_incidente_pendente` têm `execute` para `authenticated`, porque as RPCs invoker as chamam; cada uma filtra por `auth.uid() is null or privado.pode_ler_interno(...)` ou confere `pode_atender_tarefa` (ADR 0034 proposta).
4. **Recusa de gatilho antes da RLS.** Num update pela Data API que a guarda recusa, a resposta é 23514, não 42501: o gatilho `before` roda antes do WITH CHECK (MUD03b).
5. **Justificativa preenchida com o mínimo na entrada.** As justificativas opcionais (conflito, fora do prazo, início, sem mudança, fechamento) e a solução definitiva da resolução, quando preenchidas, já têm o mínimo da guarda no Zod, para a mensagem do campo sair antes da recusa genérica do banco.
6. **Eventos dos INC resolvidos pelo PRB.** A ação de resolver o PRB agenda o despacho pós-commit do PRB e de cada INC em `resolvidos`.
7. **Fixtures de outros arquivos do ensaio.** `qa/banco/registros.sql` (REG54) passou a criar o modelo ativo da CHG padrão quando `public.modelos_mudanca` existe, e `qa/banco/bateria.sql` teve a fixture do relógio corrigida (r9); nenhuma verificação mudou de esperado.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-P02 | RF-090 | parcial (servidor; tela pendente) | PRB a partir de um ou vários INC, campos copiados, vínculo `causado_por` na mesma transação. A seleção na fila espera a tela. |
| RF-P01, RF-P27 | RF-110 | parcial (servidor; tela pendente) | Registro com prioridade pela matriz e origem proativa. |
| RF-P04, RF-P08 | RF-111 | parcial (servidor; tela pendente) | Grafo da spec 0004 com as guardas de dados no domínio e no banco. Divergências 2 e 3. |
| RF-P02 | RF-112 | parcial (servidor; tela pendente) | Vínculo N para 1 e o limite de um PRB por INC já vinham da spec 0004 (RN-021); a lista na página espera a tela. |
| RF-P03, RF-P26 | RF-113 | parcial (servidor; tela pendente) | Causa raiz e método, legíveis só por quem lê o interno; fatores contribuintes e evidências ficam nos anexos (outra spec). |
| RF-P05, RF-P06 | RF-114 | parcial | Contorno e vínculo com o artigo; gerar e publicar o artigo é da spec da base de conhecimento (divergência 4). |
| RF-P04, RF-P24 | RF-115 | parcial (servidor; tela pendente) | PTASK pela RPC da spec 0004; PTASK aberta impede resolver no domínio e no banco. |
| RF-P04, RF-P22 | RF-116 | parcial | A CHG `resolve` fechada com sucesso é evidência da resolução; a notificação com o botão "Resolver problema" fica com o despacho e a tela. |
| RF-P07 | RF-117 | parcial (servidor; tela pendente) | Resolução em lote com seleção e permissão por INC (divergência 5). |
| RF-P09, RF-P10, RF-P14 | RF-130 | parcial (servidor; tela pendente) | Registro por tipo e campos obrigatórios para sair do rascunho (divergência 10). |
| RF-P15 a RF-P21 | RF-131 | parcial (servidor; tela pendente) | Caminhos das três variantes e a janela de início (divergência 8). |
| RF-P09, RF-P18, RF-P23 | RF-132 | parcial (servidor; tela pendente) | Modelo ativo, pré-aprovação auditada, CTASK do modelo, janela máxima, suspensão automática (divergência 1). |
| RF-P11 | RF-133 | parcial (servidor; tela pendente) | Questionário de cinco perguntas, faixas e elevação pelo gestor. |
| RF-P15, RF-P16 | RF-134 | parcial (servidor; tela pendente) | Plano fixo por risco, CAB em maioria, autoaprovação recusada (divergências 6 e 7). A ressalva do aprovador no topo espera a tela. |
| RF-P14, RF-P15, RF-P21 | RF-135 | parcial (servidor; tela pendente) | Emergencial com INC ou justificativa, nível único de 4 horas, revisão pós-implementação obrigatória. A notificação sem agrupamento fica com o despacho. |
| RF-P19, RF-P20, RF-P24 | RF-136 | parcial (servidor; tela pendente) | CTASK por fase, pendentes até a fase, guardas de avanço. |
| RF-P25 | RF-137 | parcial | Leitura do calendário com conflito e congelamento; a página `/mudancas/calendario` espera o design. |
| RF-P12 | RF-138 | parcial (servidor; tela pendente) | Conflito por serviço e janela, justificativa ao avançar (divergência 11). |
| RF-P13 | RF-139 | parcial (servidor; tela pendente) | Congelamento, aviso na emergencial e exceção pelo gestor; janelas de manutenção do serviço ficam no cadastro (RF-338). |
| RF-P21 | RF-140 | parcial (servidor; tela pendente) | Resultado, lições e fechamento (divergência 9). |
| RF-P22 | RF-141 | parcial | Vínculo e aviso na CHG; a sugestão de CHG recente ao registrar o INC espera o painel lateral. |
