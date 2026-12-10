# Spec: LGPD no servidor (retenção, anonimização e direitos do titular), sem telas

| | |
| --- | --- |
| **Spec** | `0008-lgpd-retencao-e-direitos-do-titular` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-06 |
| **Versão alvo** | 0.7.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, postgres 3.4.10, zod 4.6.7, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2 |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a cumprir o que `docs/05-dados/retencao-e-lgpd.md` promete, sem tela (P-050): a política de retenção fica numa tabela por tipo de dado, com os prazos e limites de RN-615 a RN-624, editável pelo administrador dentro dos limites; o tique da ADR 0030 roda, uma vez por dia depois das 03:15 no fuso da instalação, o expurgo e a anonimização em lotes, com limite por execução, idempotente e auditado (SD-128); a pessoa desligada é anonimizada (RN-612, RN-616) e o registro vencido também (RN-615), sem quebrar registros, relógios de SLA, violações e contagens; o titular exporta os próprios dados em JSON (RN-611, RF-428, RN-771) e pede correção e eliminação, que entram numa fila do administrador com prazo (RN-608, RN-610, RN-613); a base legal e a finalidade ficam registradas por finalidade (RN-602 a RN-607).

Princípio desta spec: **a trilha não muda, mas não copia o que foi apagado**. A auditoria continua somente inclusão (ADR 0011). A anonimização não altera nenhuma linha antiga da trilha e não grava, nas linhas novas, o conteúdo que acabou de apagar; as linhas antigas expiram pela partição (RN-618) e são lidas pela máscara do pseudônimo (seção 8, ADR 0033 proposta no relatório).

## 2. Fora de escopo

- Telas: "Meus dados" (TELA-041, `/meu-perfil/meus-dados`) e "Privacidade e retenção" (TELA-236). Esperam o design (P-050). Aqui ficam os casos de uso e as Server Actions.
- Adaptadores reais do Auth Admin e do Storage: `lib/supabase/admin.ts` ainda não existe (AGENTS.md). A troca do e-mail no Auth, o banimento, o encerramento das sessões, a remoção dos fatores e a remoção dos objetos do bucket ficam como pendência durável em `pendencias_lgpd_externas`, processada por uma porta (`PortaLgpdExterna`) com implementação falsa nos testes. Sem adaptador, a etapa conta `sem_adaptador` e não apaga nada (seção 8b diz o que continua identificável até lá).
- Retenção suspensa por litígio (seção 5 de retencao-e-lgpd.md): Fase 2.
- Tarja assistida de texto livre e a busca dos registros que citam o titular (seção 6.1): Fase 2 e tela de anonimização.
- Expiração do carrinho (RN-074, RN-624): fica com o job `expiracao_carrinho`, que avisa antes de apagar.
- Logs da plataforma (RN-622, "logs próprios 90 dias"): não há tabela de log no banco; o prazo é o do provedor.
- Complemento manual de nota privada pela encarregada (P-028, RF-352) e a lista de acessos de terceiros com o nome do leitor (RN-629): tela da encarregada.
- Drop de partição de auditoria: continua por migração revisada (RN-618, ADR 0011). O job só sinaliza.
- Revogação de consentimento e oposição (RN-633): nenhum tratamento de fábrica usa consentimento (RN-613); o tipo `informacao` continua aceito pela tabela, sem RPC nova.

## 3. Requisitos funcionais

| # | Requisito |
| --- | --- |
| RF-L01 | Política de retenção por tipo de dado (`public.politicas_retencao`): categoria, tabelas alcançadas, ação (`excluir`, `anonimizar`, `sinalizar`), prazo com unidade (`dias` ou `anos`), mínimo e máximo fixos por migração, finalidade e ativo. Padrões de RN-615 a RN-622, SD-128 e SD-129, e da P-027 para `entregas_recebidas` (tabela da seção 5). O `check` recusa prazo fora dos limites. |
| RF-L02 | Alterar a retenção (RF-352, L-003): `public.alterar_politica_retencao(categoria, prazo, motivo)` só pelo administrador em aal2, com motivo de 10 a 300 caracteres; auditoria por gatilho e uma linha `ACAO` `lgpd.alterar_retencao` com o motivo. O auditor lê (RN-543), não altera. As colunas antigas `instalacao.retencao_*` continuam e, se alteradas, propagam para a política (R10). |
| RF-L03 | Base legal por finalidade (RN-602 a RN-607): `public.finalidades_tratamento` com a finalidade, a base legal proposta de fábrica e a confirmada pelo controlador, legível por qualquer pessoa (vai para `/politica-de-privacidade`, sem login); `public.registrar_base_legal(codigo, base_legal, motivo)` só pelo administrador em aal2, auditado. |
| RF-L04 | Corte da retenção: `privado.corte_retencao(categoria, agora)` e a porta `cortePara(politica, agora)` dão o instante antes do qual o dado venceu (anos em UTC com o dia limitado ao fim do mês, como o Postgres). Provadas pelas mesmas fixtures (`tests/fixtures/lgpd-casos.json`, chave `cortes`). |
| RF-L05 | Execução da retenção: `privado.executar_retencao(agora, lote, limite_registros, limite_titulares)` exclui por categoria em lotes de até `lote` linhas por tabela (só linhas terminais: evento já despachado, envio fora de `pendente`, `enviando` e `falhou`, entrega processada, execução concluída, pedido atendido ou negado), anonimiza até `limite_registros` registros e `limite_titulares` perfis vencidos, sinaliza as partições de auditoria e a contagem de `acessos_dado_pessoal` vencidas, devolve as contagens e `restantes`, e grava uma linha `ACAO` `retencao.executar` com as contagens. Rodar de novo encontra só o que falta (idempotente). |
| RF-L06 | Etapa `retencao` do tique (ADR 0030): roda depois de `envios` só quando a hora local da instalação passou das 03:15 e ainda não houve execução `retencao_lgpd` com a chave do dia (`AAAA-MM-DD`, índice `uq_execucoes_job_chave`); fecha antes a execução presa há mais de 15 minutos; repete o lote enquanto houver `restantes` e couber no prazo de 30 s; grava `execucoes_job` com `restantes`. Execução concorrente (23505 no índice de exclusão mútua) conta `em_andamento` e não falha o tique. |
| RF-L07 | Pendências externas: a etapa `retencao` reserva até 50 linhas de `pendencias_lgpd_externas` e as entrega à `PortaLgpdExterna` (`anonimizarConta(id)`, `removerObjeto(bucket, caminho)`); sucesso conclui, falha conta tentativa com o código, sem adaptador devolve a reserva sem gastar tentativa. |
| RF-L08 | Anonimizar o titular (RN-612, RN-616): `privado.anonimizar_titular(titular, agora, origem, pedido)` recusa com a lista dos números quando a pessoa é responsável por registro aberto ou aprovadora de APR pendente; senão troca nome pelo pseudônimo `Pessoa anonimizada XXXX` (4 primeiros caracteres hexadecimais, em maiúsculas, do MD5 do id), e-mail por `anonimizado+<id>@feedsm.invalid`, anula telefone, cargo, departamento, localidade, gestor, nome de exibição, foto e fuso, desliga VIP e ativo, grava `anonimizado_em`; remove papéis, grupos, identidades externas, visões salvas, carrinhos e linhas de carrinho em que é beneficiária, delegações vigentes ou futuras, respostas sensíveis dos RITM em que é beneficiária, avisos e envios destinados a ela; enfileira a pendência do Auth e a da foto; grava `ACAO` `lgpd.anonimizar_titular` com o pseudônimo e as contagens, nunca o nome. O id continua: registros, notas, aprovações e auditoria passam a exibir o pseudônimo. |
| RF-L09 | Anonimizar pelo administrador (RN-626, RF-352): `public.anonimizar_titular(titular, confirmacao, pedido, motivo)` só pelo administrador em aal2 (conferido no JWT, sempre, não pela política condicional de MFA), com a confirmação igual ao e-mail atual do titular (sem diferença de caixa) e motivo de 10 a 300 caracteres. Com pedido, o pedido tem de ser do titular, de `eliminacao` ou `anonimizacao` e estar aberto; ele fecha como `atendida` com a resposta padrão da RN-613. A pessoa não anonimiza a si mesma. |
| RF-L10 | Anonimizar o registro vencido (RN-615, RN-617, seção 6.2): `privado.anonimizar_registro(tarefa, agora)` só para registro fechado, não anonimizado, com o pai e os filhos fechados e sem vínculo com registro aberto (senão devolve nulo e a execução conta `adiados`). Mantém id, número, tipo, estado, prioridade, categoria, serviço, grupo, datas, relógios e violações de SLA; título vira "Registro anonimizado"; anula descrição, sistemas afetados, observação de cancelamento, solicitante, quem abriu, responsável, notas de resolução, quem resolveu, chave de correlação, causa raiz, solução de contorno, justificativa e planos da mudança, comentário da REQ, comentário e observação das aprovações; zera as respostas do RITM; apaga respostas sensíveis, notas públicas e privadas (com as versões), anexos (o caminho vai para a pendência do Storage), eventos, participantes e mensagens de e-mail do registro; grava `anonimizado_em`. |
| RF-L11 | Auditoria redigida (ADR 0033 proposta): `privado.registrar_auditoria` passa a gravar, para linha de registro anonimizado (a própria `tarefas`, as extensões, notas, anexos e aprovações) e para perfil anonimizado, só as chaves das colunas alteradas em `depois` (`{"lgpd": "redigido", "colunas": [...]}`), sem `antes`. Nada é feito na linha antiga. `privado.mascarar_carga_auditoria(tabela, registro, carga)` devolve a carga antiga com os campos pessoais de perfil anonimizado trocados pelo pseudônimo, para a tela de auditoria. |
| RF-L12 | Exportar os próprios dados (RN-611, RN-771, RF-428, CT-LGPD-003): `public.exportar_meus_dados()` sem parâmetro de identidade, filtrada sempre por `auth.uid()`: perfil (sem o nome do gestor), preferências, papéis, nomes dos grupos, registros de que é solicitante (INC, REQ, RITM, PRB, CHG) ou beneficiária (RITM), não anonimizados; por registro, o próprio papel, o beneficiário como `voce` ou `outra_pessoa`, as respostas só quando ela é a beneficiária (variável `usuario` de outra pessoa vira `outra_pessoa`), as notas públicas de INC, REQ e RITM não ocultas nem excluídas com a autoria `voce` ou `atendimento` (sem nome); os próprios pedidos; os acessos de terceiros ao seu dado nos últimos 12 meses só com recurso e data. Nunca lê `notas_privadas`, `versoes_notas_privadas`, `respostas_sensiveis` nem registro em que só atende. Cada exportação grava `acessos_dado_pessoal` (`direito_titular`, referência `exportacao`) e `ACAO` `lgpd.exportar`. |
| RF-L13 | Limite da exportação (RN-753): 3 por titular nas últimas 24 horas, contado no banco pelas próprias linhas de `acessos_dado_pessoal` (somente inclusão), sob trava consultiva por titular. Vale também para quem chama a RPC direto pela Data API. Acima do limite: 54000, e o caso de uso devolve `limite_de_taxa`. |
| RF-L14 | Pedido do titular (RN-608, RN-610, RN-613): `public.pedir_direito_titular(tipo, campos, justificativa)` para `correcao` (campos `nome`, `cargo`, `departamento`, `localidade`, cada um de 1 a 120 caracteres, ao menos um) e `eliminacao` (sem campos); titular e prazo (15 dias corridos) definidos no banco, nunca pelo cliente; um pedido aberto por tipo (o repetido devolve o existente com `ja_existia`). Justificativa até 2.000 caracteres. |
| RF-L15 | Fila do administrador (RN-608, RN-636): `public.fila_pedidos_titular()` para administrador e auditor, ordenada por prazo, com o nome atual do titular (já pseudônimo, se anonimizado), tipo, estado, campos, prazo e `atrasado`. `public.atender_pedido_titular(id, estado, resposta)` só pelo administrador em aal2: `em_analise`, `atendida` ou `negada` (resposta de 10 a 2.000 caracteres para fechar); pedido fechado não muda; eliminação só fecha como `atendida` pela anonimização (RF-L09). |
| RF-L16 | Casos de uso e Server Actions sem tela: `app/_acoes/meus-dados.ts` (exportar, pedir correção, pedir eliminação; `exigirSessao`) e `app/_acoes/privacidade.ts` (atender pedido, anonimizar titular, alterar retenção, registrar base legal; `exigirAdministracao`). Cada uma: sessão, Zod, caso de uso, mensagens do domínio. |

## 4. Requisitos não funcionais

- `lib/dominio/lgpd/` coberto a 100% (linhas, ramos, funções, instruções) por `npm run test:cobertura`, sem banco; os demais domínios continuam a 100%.
- Lotes: 500 linhas por tabela, 100 registros e 50 titulares por chamada, até 30 s por tique; a função SQL não usa `execute` dinâmico.
- Log só pela lista fechada da SD-080: `job.etapa` (`tique.retencao`), `lgpd.exportar_falhou`, `lgpd.pedido_falhou`, `lgpd.administracao_falhou`; nunca nome, e-mail nem conteúdo.
- Nenhuma chamada usa a secret key: o job fala com o banco por `POSTGRES_URL` (ADR 0025); as ações, pelo cliente da pessoa.

## 5. Modelo de dados

Quatro migrações aditivas e idempotentes (R10). Nenhuma coluna removida; funções recriadas com a mesma assinatura e o mesmo contrato.

`20261208100000_cria_politicas_de_retencao_e_lgpd.sql`:

| Objeto | Papel |
| --- | --- |
| `public.finalidades_tratamento` | RF-L03, seed de RN-602 a RN-606 |
| `public.politicas_retencao` | RF-L01, seed abaixo, valores iniciais lidos de `instalacao.retencao_*` quando a linha existe |
| `public.pendencias_lgpd_externas` | RF-L07, RLS sem política (só o servidor) |
| `tarefas.anonimizado_em` | Marca da anonimização do registro (idempotência, redação da trilha) |
| `solicitacoes_titular.campos`, `resposta` | Campos pedidos na correção e a resposta do administrador (a `justificativa` continua do titular) |
| Gatilho `trg_instalacao_retencao` | Coluna antiga alterada propaga para a política (R10) |

Seed da política (prazo padrão, limites):

| Categoria | Tabelas | Ação | Prazo | Limites | Fonte |
| --- | --- | --- | --- | --- | --- |
| `registros_fechados` | `tarefas` e dependentes | anonimizar | 5 anos após `fechado_em` | 1 a 20 anos | RN-615 |
| `perfis_inativos` | `perfis` | anonimizar | 5 anos após `desativado_em` | 1 a 20 anos | RN-616 |
| `auditoria` | `auditoria` | sinalizar | 5 anos | 1 a 20 anos | RN-618 |
| `acessos_dado_pessoal` | `acessos_dado_pessoal` | sinalizar | 5 anos | 1 a 20 anos | RN-618 (divergência 3) |
| `eventos_atividade` | `eventos_atividade` | excluir | 2 anos | fixo | RN-619 |
| `notificacoes` | `notificacoes_app`, `fila_envios` | excluir | 180 dias | 7 a 730 dias | RN-620 |
| `integracoes` | `eventos_recebidos`, `entregas_webhook` | excluir | 90 dias | 7 a 730 dias | RN-621 |
| `entregas_recebidas` | `entregas_recebidas` | excluir | 7 dias | 7 a 730 dias | P-027, filas-jobs-e-sla.md (divergência 4) |
| `eventos_limite` | `eventos_limite` | excluir | 1 dia | fixo | RN-622 |
| `lembretes_enviados` | `lembretes_enviados` | excluir | 180 dias | fixo | SD-129 |
| `execucoes_job` | `execucoes_job` | excluir | 30 dias | fixo | SD-128 |
| `solicitacoes_titular` | `solicitacoes_titular` | excluir | 5 anos após o atendimento | 1 a 20 anos | inventário da seção 2 |

`20261208100100_redige_auditoria_anonimizada.sql`: `privado.registrar_auditoria` (mesma assinatura) com a redação de RF-L11; migração própria para a Prova 10.

`20261208100200_cria_anonimizacao_e_retencao.sql`: `privado.pseudonimo`, `privado.corte_retencao`, `privado.mascarar_carga_auditoria`, `privado.registrar_acao_lgpd`, `privado.anonimizar_titular`, `privado.registro_pode_anonimizar`, `privado.anonimizar_registro`, `privado.executar_retencao`, `privado.reservar_pendencias_lgpd`, `privado.concluir_pendencia_lgpd`, `privado.fuso_da_instalacao`; `privado.corte_por_prazo` (a conta pura do corte, para a paridade); `privado.validar_respostas_item` (mesma assinatura) deixa passar o registro anonimizado; as RPCs públicas de RF-L02, RF-L03, RF-L09, RF-L14 e RF-L15.

`20261208100300_cria_exportacao_do_titular.sql`: `public.exportar_meus_dados` (RF-L12, RF-L13); migração própria para a Prova 9.

Todas `security definer` com `set search_path = ''`; as privadas sem execução para `public`, `anon` e `authenticated`.

## 6. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/meus-dados.ts` e `app/_acoes/privacidade.ts` chamam `lib/sessao.ts` e `lib/casos-de-uso/lgpd/*`, que decidem em `lib/dominio/lgpd/*` (puro) e gravam e leem por `lib/dados/lgpd.ts` (RPC, cliente da pessoa). O job usa `lib/dados/retencao.ts` (conexão `POSTGRES_URL`) a partir de `lib/casos-de-uso/jobs/retencao.ts`.

## 7. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão → domínio (validação, limites) → RPC → banco (papel, aal2, limites, titular da sessão, gatilhos).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Pseudônimo**: RF-352 diz "Titular anonimizado 0042"; RN-612 diz "Pessoa anonimizada 4F2A" com o sufixo do hash do id. Vale RN-612 (procedimento detalhado).
2. **Anexos de autoria do titular**: RF-352 manda apagar; os passos de RN-612 não. Vale RN-612: o anexo é evidência do registro e sai com ele (RN-617).
3. **Retenção de `acessos_dado_pessoal`**: controles-e-lgpd.md, seção 6, propõe 2 anos; RN-618 fixa 5 anos com a auditoria. Vale RN-618. A tabela não é particionada e bloqueia `delete` (somente inclusão), então o job só sinaliza a contagem vencida (pendência proposta para particionar).
4. **Cargas de integração**: CTRL-042 cita "entregas de webhook 7 dias"; RN-621 dá 90 dias a `eventos_recebidos` e `entregas_webhook`; P-027 e filas-jobs-e-sla.md dão 7 dias ao corpo de `entregas_recebidas`. Vale cada regra para a tabela que ela nomeia.
5. **Rota**: RN-609 cita `/meus-dados`; SD da estrutura do repositório e o mapa de telas dizem `/meu-perfil/meus-dados`. Vale a rota da SD.
6. **Dado de terceiros na exportação**: RN-611 inclui as notas públicas "que recebeu"; o escopo desta etapa pede "sem dado de terceiros". Vale: a nota recebida sai com o corpo (é comunicação dirigida ao titular, que ele já lê), sem o autor; o beneficiário e o solicitante que não são o titular saem como `outra_pessoa`; as respostas só quando o titular é o beneficiário; nota oculta ou excluída não sai; o acesso de terceiro sai sem o nome do leitor.
7. **Exportação "com o token do titular (RLS)"** (RN-611): a RLS de quem também é agente alcança filas inteiras. Vale o filtro fixo por `auth.uid()` numa função definer, mais restritivo.
8. **Contador do limite**: RN-753 pede `eventos_limite`; o banco conta as próprias linhas de `acessos_dado_pessoal`, que não podem ser apagadas, para o limite valer também pela Data API.
9. **Agenda**: SD-104 e SD-128 previam um schedule próprio às 03:15 com alvo `function`; a ADR 0030 trocou o agendamento pelo tique com alvo `path`. Vale a ADR 0030: a etapa roda dentro do tique, uma vez por dia local, depois das 03:15.
10. **Perfil técnico "Pessoa anonimizada"** (seção 6.2): exigiria uma linha em `auth.users`, que o servidor não cria. Vale: as ligações anuláveis do registro vencido ficam nulas; beneficiário do RITM e aprovador (não anuláveis) continuam até a anonimização da própria pessoa (RN-616), quando passam a mostrar o pseudônimo.
11. **Storage antes da linha** (RN-617, skill §10): sem adaptador de Storage, a linha do anexo sai na transação e o caminho fica guardado em `pendencias_lgpd_externas`; o objeto não fica órfão, fica na fila.
12. **`justificativa` do pedido**: a coluna é do titular; a resposta do administrador vai na coluna nova `resposta`.
13. **Retenção na `instalacao`**: as colunas `retencao_*` cobrem 4 prazos; a política pede tipo por tipo. Vale a tabela nova; as colunas continuam (R10) e propagam por gatilho.
14. **aal2 da anonimização**: RN-626 exige sempre; `privado.mfa_satisfeito` só exige quando a política da instalação pede. Vale RN-626, conferido no JWT.
15. **Prazo do pedido**: 15 dias corridos (RN-608), contados do pedido; o texto do art. 19 fica a conferir.

## 8. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Oito Server Actions; sete RPCs públicas novas, só `authenticated` (nenhuma para `anon`; `finalidades_tratamento` é tabela legível por `anon`); três tabelas novas, todas com RLS; uma etapa nova no tique |
| **Confiança** | Titular, prazo, papel, aal2 e limite vêm do banco; a exportação não recebe identidade; o resultado é validado no servidor por um esquema estrito (`.strict()`) antes de sair, e chave a mais faz a ação falhar fechada |
| **Imutabilidade x eliminação** | (1) nenhuma linha antiga da trilha é alterada nem apagada; (2) linha nova de registro ou perfil anonimizado guarda só as chaves das colunas; (3) a carga antiga com nome e e-mail fica até o drop da partição (RN-618), com base em RN-603 (art. 7, VI e IX; art. 16, I e II, a conferir), lida pela máscara do pseudônimo; (4) `ator_id` continua o uuid e resolve para o pseudônimo. ADR 0033 proposta |
| **Forja da redação** | A redação depende de `anonimizado_em`, coluna sem grant de escrita para `authenticated`; só as funções `privado` a gravam |
| **Eventos** | A troca de responsável no registro vencido não gera evento nem envio: `anonimizar_registro` apaga os eventos do registro por último, na mesma transação, e leva o `atribuido` que o gatilho acabou de gravar (desvio 2) |
| **Anonimização** | Irreversível; administrador, aal2, confirmação pelo e-mail, motivo; auditada sem o nome |
| **Riscos residuais** | (1) até o adaptador do Auth, o e-mail real continua em `auth.users` e a conta não é banida, mas `usuario_ativo()` já nega tudo à pessoa anonimizada; (2) texto livre escrito por outros pode citar o nome (Fase 2); (3) a carga antiga da trilha guarda nome e e-mail até a partição vencer; (4) resposta de variável `email` ou `texto` pode conter dado de terceiro na exportação do beneficiário; (5) o dono do banco ainda pode apagar partições (R-011) |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 8b. Dados pessoais

| Campo novo | Finalidade | Retenção |
| --- | --- | --- |
| `solicitacoes_titular.campos` | Valores pedidos na correção (RN-610) | 5 anos após o atendimento (categoria `solicitacoes_titular`) |
| `solicitacoes_titular.resposta` | Resposta do administrador ao pedido | Igual |
| `pendencias_lgpd_externas.alvo` | Id da conta ou caminho do objeto a remover | Até a conclusão; depois, 30 dias com as execuções (a verificar no adaptador) |
| `tarefas.anonimizado_em` | Marca técnica, não é dado pessoal | Junto do registro |

O que continua identificável até os adaptadores externos: o e-mail original em `auth.users`, os fatores de MFA e as sessões do Supabase Auth (bloqueadas pela conta inativa), os objetos dos anexos já removidos do banco e a foto do perfil (bucket ainda não criado).

## 9. Critérios de aceite

```
RF-L08
  DADO Ricardo, desligado há 5 anos e 2 dias, sem registro aberto
  QUANDO a retenção roda
  ENTÃO o perfil vira "Pessoa anonimizada XXXX", o e-mail vira anonimizado+<id>@feedsm.invalid,
        os 3 INCs dele continuam na contagem com o solicitante anonimizado,
        e nenhuma linha nova da auditoria contém o nome original

RF-L10
  DADO o INC fechado há 5 anos e 1 dia, com nota pública, nota privada e anexo
  QUANDO a retenção roda
  ENTÃO o título vira "Registro anonimizado", as notas e o anexo somem, o caminho entra na pendência,
        o relógio e a violação de SLA continuam, e as linhas antigas da auditoria continuam lá

RF-L12
  DADO Carla, solicitante de 2 INCs e beneficiária de 1 RITM, e agente de outro grupo
  QUANDO exporta os próprios dados
  ENTÃO o JSON traz os 3 registros, as notas públicas sem o nome do autor, nenhuma nota privada
        e nenhum registro que ela só atende; e acessos_dado_pessoal ganha uma linha

RF-L13
  DADO Carla com 3 exportações nas últimas 24 horas
  QUANDO chama a RPC direto pela Data API
  ENTÃO o banco recusa com 54000 e nada é gravado

RF-L14
  DADO um pedido de correção aberto de Carla
  QUANDO ela pede de novo
  ENTÃO recebe o mesmo pedido, com o prazo de 15 dias definido no banco
```

## 10. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-L01 a CT-L06 | RF-L01, RF-L02, RF-L04, RF-L06: limites, corte em anos e dias, fim de mês, janela das 03:15 no fuso, chave do dia | Unitário | `tests/unit/lgpd-retencao.test.ts` |
| CT-L07 | RF-L04: paridade do corte com o banco pelas fixtures | Unitário e banco | `tests/unit/lgpd-paridade.test.ts`, `qa/banco/lgpd.sql` (LGP01) |
| CT-L08 a CT-L11 | RF-L12, RF-L14, RF-L15: pedido, campos, prazo, estado, esquema estrito da exportação, nome do arquivo, mensagens | Unitário | `tests/unit/lgpd-titular.test.ts` |
| CT-L12 a CT-L15 | RF-L06, RF-L07, RF-L16: etapa do tique com repositório e porta falsos, casos de uso e dados com o cliente simulado | Unitário | `tests/unit/lgpd-casos-de-uso.test.ts`, `tests/unit/jobs-retencao.test.ts` |
| CT-L16 | Banco (LGP02 em diante): RLS das tabelas novas, política e limites, base legal, pseudônimo, anonimização do titular (bloqueio, campos, remoções, pendências), do registro (campos, apagados, SLA preservado, adiados), redação e imutabilidade da trilha, máscara, retenção por categoria e idempotência, exportação (escopo, terceiros, nota privada, limite), pedidos e fila | Ensaio de banco | `qa/banco/lgpd.sql` |
| CT-L17 | Prova 9: com o filtro do titular sabotado em `exportar_meus_dados`, falham exatamente as verificações de dado de terceiro na exportação | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-L18 | Prova 10: sem a migração `20261208100100`, a anonimização copia o nome para a trilha e falham exatamente as verificações de redação | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-L19 | RPCs pelo PostgREST real, adaptadores do Auth Admin e do Storage | Integração (QA) | projeto Supabase, a verificar |

## 11. Impacto na documentação e no release

- Versão 0.7.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, comandos e armadilhas.
- `docs/05-dados/retencao-e-lgpd.md` continua como referência; as divergências da seção 7 ficam registradas aqui.
- `docs/00-controle` (divergências, premissas, ADR 0033, pendências, matriz) e `docs/11-design`: texto proposto no relatório, sem edição.

## 12. Evidências

Na entrega da 0.7.0 (2026-12-06):

- `npm test`: 672 testes; `npm run test:cobertura`: 100% de linhas, ramos, funções e instruções em `lib/dominio/{registros,integracoes,sla,filas,notificacoes,catalogo,requisicoes,aprovacoes,lgpd}`.
- `npm run db:ensaio`: 1119 de 1119 (bateria 479, ataques 141, autenticação 42, registros 64, SLA 73, integrações 49, catálogo 146, LGPD 125), com as migrações aplicadas duas vezes.
- `npm run db:ensaio:regressao`: as dez provas passam; a 9 derruba exatamente LGP12a e LGP12b, e a 10 exatamente LGP05h, LGP09l, LGP09m e LGP11a.
- `npm run lint`, `npm run typecheck`, `npm run build` (com as variáveis falsas da CI) e `npm run scan` limpos.

## 13. Questões em aberto

1. Aceitar a conciliação da seção 8 (ADR 0033 proposta)?
2. Aceitar as quinze decisões da seção 7?
3. Particionar `acessos_dado_pessoal` por ano para a RN-618 valer por drop (pendência proposta)?
4. A verificar no primeiro projeto Supabase: as RPCs pelo PostgREST real (CT-L19); os métodos do Auth Admin para trocar o e-mail, banir, remover fatores e encerrar as sessões de outro usuário, e o `remove` do Storage, antes de escrever `lib/supabase/admin.ts`.

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Restritivas nas tabelas novas**: `finalidades_tratamento`, `politicas_retencao` e `pendencias_lgpd_externas` ganharam `<tabela>_mfa` e `<tabela>_demo_isolado` (REV-014, P-006), que a bateria exige de toda tabela legível pela sessão (w014k, x014p). O perfil isolado do lote de demonstração não lê a política nem a base legal pela sessão; a política de privacidade continua legível como `anon`.
2. **Eventos do registro anonimizado**: em vez de mudar `privado.registrar_evento_tarefa`, `anonimizar_registro` apaga os eventos do registro como último passo, o que leva também o `atribuido` gerado pela troca de responsável. O gatilho fica como estava (menos superfície alterada).
3. **Insert direto em `solicitacoes_titular` revogado** de `authenticated`: o grant por coluna da migração 20261205120900 incluía `prazo_em`, o que deixaria o titular escolher o prazo se a política mudasse. Nenhum código usava (R10); o pedido entra só pela RPC (LGP04c).
4. **`privado.corte_por_prazo(agora, unidade, prazo)`**: a conta do corte saiu de `corte_retencao` para uma função imutável, que o ensaio prova contra as fixtures sem mexer na tabela. A porta TypeScript é `cortePara(agora, unidade, prazo)`, com `corteDaPolitica(politica, agora)` para a linha inteira.
5. **`restantes` em `detalhes`**: `privado.concluir_execucao` (spec 0005) não grava a coluna `execucoes_job.restantes`; a etapa põe `restantes` em `detalhes` e fecha `parcial` quando sobra. O que sobrar fica para o dia seguinte (a chave do dia já foi usada).
6. **Pendências sem porta não são reservadas**: com a porta ausente (hoje, sempre), a etapa não reserva nada e conta `pendencias: sem_adaptador`; com porta, o objeto de bucket que ela não trata (a foto, sem bucket) volta sem gastar tentativa.
7. **`mascarar_carga_auditoria(tabela, registro, tarefa, carga)`**: a assinatura leva também o id da tarefa, para mascarar a carga de qualquer linha de registro anonimizado (`{"lgpd": "mascarado"}`).
8. **Fila como Server Action**: `lerFilaDePedidos` em `app/_acoes/privacidade.ts`, para administrador e auditor; as demais ações só para o administrador.
9. **Lote sem progresso para**: a etapa repete a chamada só enquanto a anterior apagou ou anonimizou alguma coisa; quando o que sobra está todo adiado (registro ligado a aberto, perfil com registro aberto), para na primeira chamada, sem gravar linhas `retencao.executar` repetidas.
10. **Esquema da exportação conferido contra a saída real**: `tests/fixtures/lgpd-exportacao.json` é a saída de `exportar_meus_dados()` no ensaio, e o teste exige que o esquema estrito a aceite. Mudar a função exige regravar o arquivo.
11. **Beneficiário de RITM na exportação**: coberto no ensaio só pela função `privado.respostas_para_titular` (LGP12z); o registro de RITM inteiro fica para o projeto (CT-L19) ou para quando o ensaio de catálogo expuser a fixture.
12. **Numeração dos casos de teste**: LGP00 a LGP16 no ensaio (125 verificações); a Prova 10 derruba também LGP05h, porque a chave das tabelas novas na trilha (`codigo`, `categoria`) vem da mesma migração da redação.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura". RF citado no resto da spec sem linha aqui não é ligado (fora de escopo ou divergência).

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-L12, RF-L13, RF-L16 | RF-428 | parcial (servidor; tela pendente) | Exportação filtrada pelo `auth.uid()`, sem nota privada, limite de 3 por dia, auditada. A tela "Meus dados" espera o design. |
| RF-L01, RF-L02, RF-L08 a RF-L11, RF-L14 a RF-L16 | RF-352 | parcial | Retenção por tipo de dado com motivo e auditoria, anonimização pelo administrador com confirmação e pedido, fila de pedidos. Faltam a tela, a exportação dos dados de outra pessoa pelo administrador, o complemento manual da encarregada (seção 2) e os adaptadores do Auth e do Storage, sem os quais os anexos continuam guardados. |
