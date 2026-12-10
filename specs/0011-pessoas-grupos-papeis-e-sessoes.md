# Spec: Pessoas, grupos, papéis e sessões no servidor, sem telas

| | |
| --- | --- |
| **Spec** | `0011-pessoas-grupos-papeis-e-sessoes` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-10 |
| **Versão alvo** | 0.10.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2 com @vitest/coverage-v8 5.1.2. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a conduzir a parte de pessoas da administração (EP-17): cadastro, convite, edição, desativação e reativação de usuários, estrutura organizacional (departamentos, localizações e gestor sem ciclo), grupos com hierarquia de um nível, membros e coordenadores, nível de acesso por tipo de registro, grupos com acesso sensível, papéis com as proteções do administrador, a matriz de permissões com a explicação "por que esta pessoa vê este registro" e o encerramento das sessões de outra pessoa (RF-349, PEND-039). Sem tela (P-050): ficam as Server Actions e as leituras com os dados de que as TELA-202 a TELA-208 e a TELA-241 precisam.

Princípio, o mesmo das specs 0007, 0009 e 0010: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). A sessão não ganha insert nem update nas tabelas de pessoas e grupos: toda gravação passa por uma RPC `security definer` que confere o administrador ativo com o MFA satisfeito, e as guardas que dependem de dado (gestor sem ciclo, hierarquia de um nível, último administrador ativo, auditor sem papel de escrita, finalidade do grupo em uso, grupo inativo sem registro novo, sessão encerrada) ficam em gatilhos e funções que valem também para o dono. O domínio repete as guardas para devolver a mensagem antes de gravar; a combinação de papéis, o ciclo de gestores e a hierarquia de grupos têm duas portas provadas pelas mesmas fixtures (`tests/fixtures/administracao-casos.json`).

**Recorte.** A matriz de rastreabilidade mostra 27 requisitos MVP do EP-17 sem spec (RF-321 a RF-341, RF-344, RF-346, RF-349, RF-350, RF-351 e RF-353; o RF-349 da PEND-039 já está entre eles). Esta spec cobre os dez de pessoas, grupos, papéis e sessões (RF-321, RF-322, RF-324 a RF-330 e RF-349). Os outros dezessete ficam para a spec 0012 (seção 3).

## 2. O que já existe e não se repete

- As tabelas `perfis`, `papeis_usuario`, `grupos`, `membros_grupo`, `acessos_grupo_tipo` e `grupos_acesso_sensivel` (spec 0002), com RLS, as restritivas `_mfa` e `_demo_isolado` e os gatilhos de trilha (`trg_auditoria_perfis`, `trg_auditoria_papeis`, `trg_auditoria_grupos`, `trg_auditoria_membros`, `trg_auditoria_acessos_grupo_tipo`, `trg_auditoria_grupos_acesso_sensivel`), que gravam antes e depois de cada mudança (RN-531, RN-533).
- O efeito do nível por tipo, da hierarquia e da lista sensível na leitura: `privado.meus_grupos`, `nivel_grupo_tipo`, `acessos_atribuidos`, `tipos_ler_todos`, `passa_trava_sensivel`, `pode_ver_tarefa` e `pode_atender_tarefa` (spec 0002). Esta spec só grava o que elas já leem.
- Papel e lote sempre do banco (`public.minha_autorizacao()`, spec 0003), o 404 de `/administracao` com a auditoria da tentativa (`exigirAdministracao`) e "Sair dos outros dispositivos" (RF-A07).
- A fila de pendências externas e o tique (specs 0005 e 0008): o que precisa do Auth Admin espera um adaptador em `lib/casos-de-uso/jobs/` (ADR 0025, item 3).
- O isolamento do lote de demonstração (RN-665) e o perfil anonimizado (spec 0008).

## 3. Fora de escopo

- Telas: TELA-202 a TELA-208 e TELA-241. Esperam o design aprovado (P-050).
- **Para a spec 0012** (os dezessete restantes do EP-17): RF-323 (importação por CSV, que usará o mesmo pedido de conta desta spec), RF-331 a RF-341, RF-344, RF-346, RF-350, RF-351 e RF-353.
- O adaptador do Auth Admin (`lib/supabase/admin.ts`): convidar, criar com link de senha, banir e desbanir. As chamadas ficam a verificar no primeiro projeto hospedado (como na spec 0008, questão 4); sem o adaptador, os pedidos esperam na fila e nada vai à rede.
- Troca de e-mail de um usuário: exige confirmação no novo endereço pelo Auth (painel-de-administracao.md, 3.1). Fica com o adaptador.
- "Redefinir MFA" (RN-504) e o canal do Teams do grupo (URL cifrada, ADR 0023): ficam com a autenticação e as integrações da spec 0012.
- Repasse das aprovações pendentes de quem é desativado (RN-417, RN-511): depende das regras de delegação da aprovação; a desativação devolve a contagem e a regra fica para a 0012 (questão 6).
- E-mail aos administradores na concessão de papel (RN-517) e aos coordenadores na inclusão em grupo restrito (RN-531): esta spec grava a notificação no aplicativo; o e-mail entra com os modelos de mensagem (RF-340, spec 0012).
- Reautenticação nos últimos 10 minutos (RN-533 d): é da tela; o servidor exige o MFA satisfeito em toda gravação e a confirmação explícita onde a regra pede.

## 4. Requisitos funcionais

### Escrita (RPCs `security definer`, administrador ativo, MFA satisfeito, fora do lote isolado, correlação)

| # | Requisito |
| --- | --- |
| RF-U01 | Editar usuário (RF-321, RN-534): `public.salvar_usuario(usuario, atualizado_em, nome, telefone, cargo, departamento, localizacao, gestor, fuso, vip)` com a trava otimista por `atualizado_em` (RN-533). Nome de 1 a 120, telefone até 30, cargo até 120, fuso da lista do banco (`pg_timezone_names`) ou vazio. Departamento e localização ativos; gestor ativo, diferente da pessoa e sem ciclo (RF-U07). As colunas de texto `perfis.departamento` e `perfis.localidade` acompanham o nome escolhido (R10: quem lê o texto continua lendo). Perfil anonimizado não muda. |
| RF-U02 | Cadastrar e convidar (RF-321, RF-322, RN-505, RN-513): `public.convidar_usuario(nome, email, campos do perfil, papeis, grupos)` grava o pedido de conta em `public.convites_usuario`, modo `convite` com `instalacao.convites_ativos` ligado e `cadastro` (link de definição de senha) com ele desligado. E-mail único, sem diferenciar maiúsculas, entre perfis não anonimizados e convites abertos ("Já existe um usuário com este e-mail"). Papéis pelas regras de RF-U05; grupos ativos, com a marca de coordenador. `public.reenviar_convite(convite)` e `public.cancelar_convite(convite)`. A conta no Auth nasce pela etapa `contas` do tique (RF-U12). |
| RF-U03 | Desativar e reativar (RF-321, RN-511, RN-534): `public.desativar_usuario(usuario)` grava `ativo = false`, `desativado_em`, o corte de sessões (RF-U04) e o pedido `banir` para o Auth; recusa a própria conta e o último administrador ativo; devolve quantos registros abertos a pessoa tem como responsável e quantas aprovações pendentes ("2 registros atribuídos a Letícia continuam com ela. Reatribuir agora?"). `public.reativar_usuario(usuario)` devolve o acesso com os mesmos papéis e grava o pedido `desbanir`; perfil anonimizado não reativa. Nenhum usuário é apagado. |
| RF-U04 | Encerrar sessões de outra pessoa (RF-349, RN-510, PEND-039): `public.encerrar_sessoes_usuario(usuario)` grava `perfis.sessoes_encerradas_em = now()`, apaga as sessões da pessoa em `auth.sessions` (a renovação do token falha) e audita `sessoes_encerradas_pelo_administrador`. A barreira fica no banco: `privado.usuario_ativo()` recusa a sessão que começou antes do corte; o começo é o menor instante do claim `amr`, gravado na autenticação e repetido em cada renovação, por isso a renovação não devolve o acesso. Sem `amr` e com corte gravado, recusa. A própria conta é recusada ("Para encerrar as suas outras sessões, use Sair dos outros dispositivos"). Também acontece ao desativar e ao conceder ou revogar `administrador`. |
| RF-U05 | Papéis (RF-328, RN-515 a RN-517): `public.definir_papeis_usuario(usuario, papeis, confirmacao)` troca o conjunto inteiro (`solicitante` é implícito e não se grava). `auditor` não combina com `agente`, `coordenador`, `gestor_de_mudancas` nem `administrador`; a instalação nunca fica sem administrador ativo ("A instalação precisa de pelo menos um administrador ativo"); conceder `administrador` ou `auditor` pede a confirmação. Conceder ou revogar `administrador` encerra as sessões da pessoa (RF-349) e avisa os demais administradores no aplicativo. |
| RF-U06 | Estrutura organizacional (RF-324): `public.departamentos` (nome único, gestor opcional e ativo, ativo) e `public.localizacoes` (nome único, ativo), gravados por `public.salvar_departamento` e `public.salvar_localizacao` com a trava. Desativar não apaga e não limpa quem já está ligado. |
| RF-U07 | Gestor sem ciclo (RF-324): o gatilho de `perfis.gestor_id` sobe a cadeia do novo gestor (até 200 níveis) e recusa quando a pessoa aparece nela ("Esta escolha cria um ciclo de gestores"). Duas portas: `privado.gestor_cria_ciclo(pessoa, cadeia)` e `criaCicloDeGestor` em `lib/dominio/administracao/pessoas.ts`. |
| RF-U08 | Grupos (RF-325, RN-520 a RN-522): `public.salvar_grupo(...)` cria ou edita nome (único sem diferenciar maiúsculas), descrição, finalidade, e-mail, pai, visível ao pai, restrito (ligar pede confirmação), calendário, SLA padrão, canal (`nenhum` ou `slack` com o id do canal) e ativo, com a trava. A finalidade não muda depois que o grupo tem registro atribuído ou aprovação. Desativar com registros abertos atribuídos pede a confirmação e devolve a contagem. Grupo inativo não recebe registro novo (gatilho em `tarefas`). |
| RF-U09 | Hierarquia de um nível (RF-326, RN-523, P-017): o pai é ativo e não tem pai; um grupo que já é pai não vira filho; `visivel_para_grupo_pai` só com pai. Duas portas: `privado.hierarquia_de_grupo_valida` e `hierarquiaDeGrupoValida`. |
| RF-U10 | Membros e coordenadores (RF-325, RN-521, RN-522, RN-531): `public.incluir_membro_grupo(grupo, usuario, coordenador)` e `public.retirar_membro_grupo(grupo, usuario)`. O administrador gere qualquer grupo; o coordenador (papel `coordenador` e marca no grupo) só inclui e retira membros sem a marca nos grupos que coordena e não mexe na marca. Pessoa ativa. Inclusão em grupo restrito avisa os coordenadores dele no aplicativo. |
| RF-U11 | Acesso por tipo e acesso sensível (RF-327, RF-330, RN-524, RN-525, RN-531): `public.definir_acessos_grupo(grupo, acessos)` grava os dez tipos com os quatro níveis (`atender_atribuidos`, o padrão, apaga a linha). `public.definir_grupos_sensiveis_item(item, grupos)` grava a lista do item sensível (só grupos de atendimento ativos) e grava a linha `acesso_sensivel_alterado` em destaque na trilha. Valem na próxima consulta da pessoa (as funções da RLS leem as tabelas). |
| RF-U12 | Etapa `contas` do tique: reserva os convites pendentes e os pedidos `banir` e `desbanir`, entrega à porta `PortaContasExterna` (Auth Admin, a verificar) e conclui. `privado.concluir_convite(convite, usuario_auth)` cria o perfil (origem `convite` ou `manual`, troca de senha pendente), os papéis e os grupos numa transação. Sem a porta, nada é reservado e os pedidos esperam (como a spec 0008). |

### Leitura

| # | Requisito |
| --- | --- |
| RF-U13 | Lista de usuários (TELA-202): `public.listar_usuarios(termo, papel, grupo, estado, origem, limite, deslocamento)`, estados `ativo`, `desativado`, `convidado` e `anonimizado`; os convites abertos entram como `convidado`. Administrador e auditor; 20 por página na ação, até 100 no banco. |
| RF-U14 | Usuário (TELA-203): `public.ler_usuario(usuario)` devolve o perfil, departamento, localização, gestor, papéis, grupos com a marca de coordenador, o convite aberto, `sessoes_encerradas_em`, as contagens de registros abertos e aprovações pendentes e se é o último administrador ativo. |
| RF-U15 | Grupos (TELA-206, TELA-207): `public.listar_grupos()` com pai, membros, coordenadores, restrito e ativo; `public.ler_grupo(grupo)` com os membros, os dez níveis (o padrão quando não há linha), os itens em que o grupo tem acesso sensível e a contagem de registros abertos. |
| RF-U16 | Estrutura (TELA-241): `public.listar_estrutura()` devolve departamentos (com gestor e contagem de pessoas) e localizações. |
| RF-U17 | Matriz de permissões (RF-329, TELA-208): papel por funcionalidade em `lib/dominio/administracao/matriz.ts` (a da seção 5 de `autenticacao-e-papeis.md`, com CSV); grupo por tipo de registro por `public.matriz_de_acessos()`; pessoas por papel por `public.contagem_por_papel()`. |
| RF-U18 | Por que esta pessoa vê este registro (RF-329): `public.explicar_acesso(pessoa, numero)` (administrador e auditor) devolve se a pessoa vê e se atende, calculados pelas próprias funções da RLS com a identidade dela, e os motivos (solicitante, participante, responsável, grupo atribuído, herança do pai, ler todos do tipo, gestor de mudanças, tarefa filha, pai atendido, aprovador, trava sensível). A frase sai do domínio ("Membro do grupo Suporte de Campo, atribuído à SCTASK0002070, filha deste item"). |
| RF-U19 | Server Actions sem tela em `app/_acoes/administracao.ts`, uma por caso de uso: `exigirAdministracao` (404 com a tentativa na trilha); leituras de consulta também ao auditor (`['administrador', 'auditor']`); membros pelo coordenador com `exigirPapel(['coordenador', 'administrador'])`; Zod; caso de uso; mensagens do domínio. |

### Guardas do banco (leem dados, não quem chama; valem para o dono)

| # | Requisito |
| --- | --- |
| RF-U20 | Gestor sem ciclo; hierarquia de um nível com pai ativo; visível ao pai só com pai; finalidade imutável com uso; auditor sem papel de escrita; nunca sem administrador ativo (revogar, desativar ou anonimizar o último); grupo inativo sem registro novo; gestor de departamento ativo; sessão anterior ao corte recusada por `privado.usuario_ativo()`. |

## 5. Requisitos não funcionais

- `lib/dominio/administracao/` coberto a 100% (linhas, ramos, funções, instruções) por `npm run test:cobertura`, sem banco; os demais domínios continuam a 100%.
- Mensagens em pt-BR num só lugar (`mensagens.ts`, R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- Nenhuma chamada usa a secret key fora de `lib/casos-de-uso/jobs/` (ADR 0025). Nenhuma dependência nova.
- `privado.usuario_ativo()` continua `stable` e barata: uma leitura do perfil e do claim já carregado.

## 6. Modelo de dados

Três migrações aditivas e idempotentes (R10). Nenhuma coluna removida, nenhuma assinatura removida.

`20261211100000_cria_estrutura_e_pedidos_de_conta.sql`:

| Objeto | Papel |
| --- | --- |
| `public.departamentos`, `public.localizacoes` | RF-U06 |
| `perfis.departamento_id`, `localizacao_id`, `sessoes_encerradas_em` | RF-U01, RF-U04 (fora do grant de update da sessão) |
| `public.convites_usuario` (nome, e-mail, campos, papéis, grupos, modo, estado, tentativas, reserva, `usuario_id`) | RF-U02, RF-U12 |
| `public.pendencias_contas` (tipo `banir` ou `desbanir`, usuário, estado, tentativas, reserva) | RF-U03, RF-U12 |
| `privado.gestor_cria_ciclo`, `privado.hierarquia_de_grupo_valida`, `privado.papeis_combinam` | regras com porta TypeScript |
| gatilhos `trg_perfis_conferir_gestor`, `trg_perfis_ultimo_administrador`, `trg_papeis_usuario_ultimo_administrador`, `trg_grupos_conferir`, `trg_departamentos_conferir`, `trg_tarefas_grupo_ativo` e a trilha das tabelas novas | RF-U20 |
| `ck_convites_usuario_combinam` (combinação de papéis do pedido de conta; a de `papeis_usuario` fica na RPC, desvio 1) | RF-U05 |
| `instalacao.convites_ativos` com padrão `false` | RF-322 e D-004 (a linha existente não muda) |

Toda tabela nova com RLS, as restritivas `_mfa` e `_demo_isolado` e as políticas no mesmo arquivo. A sessão só tem `select` (administrador e auditor; departamentos e localizações também a quem está logado, para o formulário de pedido).

`20261211100100_cria_rpcs_de_pessoas_e_grupos.sql`: as RPCs de RF-U01 a RF-U18 (escrita `security definer`; leituras `security definer` só para administrador e auditor, porque devolvem colunas e contagens que a RLS de cada um não monta) e as funções de `privado` da etapa `contas` (execute só pelo dono, chamadas pela conexão dos jobs).

`20261211100200_corta_sessoes_encerradas.sql`: `privado.usuario_ativo()` (mesma assinatura) passa a recusar a sessão anterior a `perfis.sessoes_encerradas_em`, por `privado.inicio_da_sessao()`. Migração própria para a Prova 13.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/administracao.ts` chama `lib/sessao.ts` e `lib/casos-de-uso/administracao/{pessoas,grupos,consulta}.ts`, que decidem em `lib/dominio/administracao/*` (puro) e gravam por `lib/dados/administracao.ts` (só `rpc`). A etapa `contas` mora em `lib/casos-de-uso/jobs/contas.ts`, com o repositório `lib/dados/contas.ts` sobre `POSTGRES_URL`.

## 8. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão e papel → domínio (`decidir*`, quando a regra cabe sem banco) → RPC → banco (permissão, gatilhos de guarda, trava).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Registros de quem é desativado.** RN-042 manda devolver à fila com nota privada; RN-511 e o aceite do RF-321 dizem que continuam com a pessoa e o administrador é avisado ("Reatribuir agora?"). Vale o RF-321: continuam, e a desativação devolve a contagem; reatribuir é ato explícito.
2. **Convites ligados de fábrica.** O esquema nasceu com `convites_ativos = true`; RF-322 e D-004 dizem desligado. Vale RF-322: o padrão da coluna passa a `false`; a linha da instalação que já existir não muda.
3. **Sem convite, como a conta nasce.** RF-322 diz que o sistema envia o link de definição de senha; RN-513 fala em senha provisória. Vale RF-322: nenhum segredo passa pelo administrador; o modo `cadastro` cria a conta e manda o link (RN-508, troca pendente).
4. **Encerrar sessões de outra pessoa.** RN-510 deixou o método a verificar. O Auth Admin encerra sessões pelo JWT da própria pessoa (`admin.signOut(jwt, scope)`, conferido em `@supabase/auth-js`), não pelo id. Vale: o banco grava o corte e recusa a sessão antiga (barreira), e apaga as linhas de `auth.sessions` para a renovação falhar (privilégio do dono das migrações no projeto hospedado a verificar).
5. **Quem é o "início" da sessão.** O `iat` muda a cada renovação e devolveria o acesso. Vale o menor instante do claim `amr`, gravado na autenticação.
6. **Encerrar as próprias sessões pelo painel.** RF-349 não diz. Vale: recusado, porque derrubaria a sessão de quem age; o caminho é "Sair dos outros dispositivos" (RF-A07).
7. **Auditor na matriz.** RN-532 dá ao auditor só Auditoria e Privacidade; RF-329 lista o auditor na matriz. Vale RF-329 no servidor: a matriz e o "por que vê" servem ao auditor; a tela decide se aparece no menu dele (questão 3).
8. **Coordenador e a marca de coordenador.** RN-522 deixa o coordenador incluir e retirar membros "sem conceder papéis"; RF-325 dá ao administrador a escolha dos coordenadores. Vale: o coordenador não liga nem desliga a marca e não retira outro coordenador.
9. **Finalidade do grupo.** O painel diz "não muda depois que o grupo tem registros ou aprovações". Vale: registro atribuído ao grupo (qualquer estado) ou aprovação de conjunto do grupo trava a finalidade.
10. **Grupo desativado e registros abertos.** RN-520 pede aviso antes de confirmar; RF-325 diz que não recebe novos. Vale as duas: a gravação pede a confirmação quando há abertos e devolve a contagem; o gatilho recusa a atribuição nova a grupo inativo.
11. **Departamento e localidade em texto.** O esquema tem `perfis.departamento` e `perfis.localidade` em texto; RF-324 pede cadastros. Vale: as colunas de id entram ao lado (R10) e o texto passa a ser o nome do cadastro, gravado pela RPC.
12. **Gestor do departamento.** TELA-241 mostra o gestor no departamento; RF-324 fala do gestor no usuário. Vale os dois: o do usuário é o da aprovação (RN-402); o do departamento é opcional e informativo nesta spec.
13. **Último administrador.** RN-517 fala de revogar e desativar; a anonimização (spec 0008) também tira o acesso. Vale: o gatilho recusa as três quando a pessoa é o último administrador ativo.
14. **E-mail aos administradores e coordenadores** (RN-517, RN-531). Vale nesta spec a notificação no aplicativo; o e-mail espera os modelos de mensagem (RF-340).

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Vinte e duas Server Actions; vinte e duas RPCs públicas novas, só `authenticated`; quatro tabelas novas, todas com RLS, `_mfa` e `_demo_isolado` |
| **Autorização** | `exigirAdministracao` em toda ação (404 e trilha); o banco exige de novo o administrador ativo com MFA satisfeito (ou o coordenador do grupo, nos membros); leitura de consulta também ao auditor |
| **Sessões** | O corte vale na próxima consulta pela RLS (`usuario_ativo`), mesmo com o JWT ainda válido; a renovação falha porque a sessão some de `auth.sessions`. A Prova 13 mostra que, sem a migração do corte, a sessão encerrada continua lendo |
| **Escrita** | A sessão não tem insert nem update nas tabelas de pessoas e grupos; só funções definer com a regra (ADR 0036 proposta) |
| **Auth Admin** | Nenhuma chamada na requisição: o pedido vai para a fila e a etapa `contas` entrega pela porta em `lib/casos-de-uso/jobs/` (ADR 0025, item 3) |
| **Por que vê** | `explicar_acesso` troca a identidade só dentro da função (claims locais da transação, restaurados no fim) para usar as funções da RLS como a pessoa; administrador e auditor apenas; o administrador não recebe o título nem o conteúdo de registro sensível, só número, tipo e estado (RN-525) |
| **Riscos residuais** | (1) até o adaptador existir, a conta desativada não é banida no Auth: entra, mas não lê nada (RLS) e cai em `/entrar`; (2) apagar de `auth.sessions` depende do privilégio do dono das migrações no projeto hospedado (a verificar); sem ele, vale só o corte pela RLS, e a sessão continua "viva" no Auth até expirar; (3) o formato do claim `amr` (lista de `{method, timestamp}`) fica a verificar num projeto |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Campos de pessoa novos: `convites_usuario` (nome, e-mail, telefone, cargo; finalidade criar a conta; a limpeza do conteúdo quando o convite termina ficou para a spec 0012, desvio 2), `departamentos.gestor_id`, `perfis.departamento_id`, `localizacao_id` e `sessoes_encerradas_em`. A anonimização (spec 0008) ainda não limpa os ids de departamento e localização do perfil nem os convites da pessoa (desvio 3).

## 10. Critérios de aceite

```
RF-U04 (RF-349)
  DADO Rafael com sessão aberta em dois navegadores
  QUANDO o administrador encerra as sessões dele
  ENTÃO a próxima consulta de cada navegador não lê nada e a renovação do token falha

RF-U05 (RF-328)
  DADO Marcos como único administrador ativo
  QUANDO tenta remover o próprio papel de administrador
  ENTÃO recebe "A instalação precisa de pelo menos um administrador ativo" e nada muda

RF-U03 (RF-321)
  DADO Letícia ativa com 2 registros abertos em que é responsável
  QUANDO o administrador a desativa
  ENTÃO ela perde o acesso na próxima consulta e a resposta traz "2 registros atribuídos a Letícia continuam com ela. Reatribuir agora?"

RF-U02 (RF-321)
  DADO um e-mail já cadastrado
  QUANDO o administrador cadastra outra pessoa com ele
  ENTÃO recebe "Já existe um usuário com este e-mail"

RF-U07 (RF-324)
  DADO Henrique gestor de Carla
  QUANDO o administrador define Carla como gestora de Henrique
  ENTÃO recebe "Esta escolha cria um ciclo de gestores"

RF-U09 (RF-326)
  DADO "Redes" filha de "Infraestrutura"
  QUANDO o administrador define "Redes" como pai de "Infraestrutura", ou um pai para "Redes" de outro filho
  ENTÃO a gravação é recusada (ciclo e terceiro nível)

RF-U11 (RF-330)
  DADO o item sensível com acesso só de "RH Atendimento"
  QUANDO "Service Desk N1" tem ler_todos em item_requisicao
  ENTÃO os membros do Service Desk continuam sem ver os RITM desse item

RF-U18 (RF-329)
  DADO Fernanda membro do grupo da SCTASK filha do RITM
  QUANDO o administrador pergunta por que ela vê o RITM
  ENTÃO a resposta traz o grupo, a SCTASK e a relação de filha
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-U01 a CT-U06 | RF-U01 a RF-U11: decisões de cada ação com as mensagens (último administrador, própria conta, combinação, ciclo, hierarquia, níveis) | Unitário | `tests/unit/administracao-dominio.test.ts` |
| CT-U07 | RF-U17, RF-U18: matriz, CSV e frases do "por que vê" | Unitário | `tests/unit/administracao-dominio.test.ts` |
| CT-U08 | RF-U20: paridade da combinação de papéis, do ciclo de gestores e da hierarquia com o banco pelas fixtures | Unitário e banco | `tests/unit/administracao-paridade.test.ts`, `qa/banco/administracao.sql` (ADM01) |
| CT-U09 a CT-U12 | RF-U01 a RF-U19: dados (tradução e formato), casos de uso e Server Actions com o cliente simulado | Unitário | `tests/unit/administracao-casos-de-uso.test.ts` |
| CT-U13 | RF-U12: etapa `contas` com a porta falsa e sem a porta | Unitário | `tests/unit/jobs-contas.test.ts` |
| CT-U14 | `lib/dominio/administracao` a 100% | Cobertura | `npm run test:cobertura` |
| CT-U15 | Banco: ADM02 em diante, cada regra como administrador, auditor, coordenador, agente, solicitante, pela Data API (grants) e com MFA em aal1 | Ensaio de banco | `qa/banco/administracao.sql` |
| CT-U16 | Prova 13: sem `20261211100200`, a sessão encerrada continua lendo e falham exatamente as verificações do corte (ADM14) | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-U17 | Adaptador do Auth Admin, `auth.sessions` e o claim `amr` num projeto hospedado | Integração (QA) | projeto Supabase, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.10.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, Prova 13 e armadilhas.
- `docs/00-controle` (premissas a partir de P-090, divergências da seção 8, ADR 0036, pendências a partir de PEND-060, matriz) e `docs/11-design`: texto proposto no relatório, sem edição.

## 13. Evidências

| Conferência | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck`, `npm run build` (com as variáveis falsas da CI) | limpos; depois da junção com o ramo base, o lint sai com 0 e um aviso em `prototipo-html/_fonte/telas/atendimento.mjs` (variável sem uso, fora desta spec) |
| `npm test` | 60 arquivos, 936 testes, 0 falhas (78 da administração, em 4 arquivos) |
| `npm run test:cobertura` | 100% de linhas, ramos, funções e instruções nos domínios incluídos, inclusive `administracao` |
| `npm run db:ensaio` | 39 migrações, 1579 verificações, 0 falhas (130 de `administracao.sql`) |
| `npm run db:ensaio:regressao` | as treze provas passam (a Prova 13 espera exatamente ADM14a, ADM14b, ADM14c e ADM14d) |
| `npm run scan`, `npm audit --omit=dev --audit-level=critical`, busca de travessões | limpos |
| CT-U17 (adaptador do Auth Admin, `auth.sessions`, claim `amr` num projeto) | a verificar |

## 14. Questões em aberto

1. Aceitar as catorze decisões da seção 8 (P-090 a P-093 propostas)?
2. Aceitar a ADR 0036 (pessoas e grupos gravados só por funções definer; Auth Admin só pela fila da etapa `contas`)?
3. O auditor vê "Papéis" no menu da administração (divergência 7)?
4. O corte de sessões pelo claim `amr` e a remoção em `auth.sessions` precisam ser conferidos no primeiro projeto (PEND-060 proposta).
5. O adaptador do Auth Admin (`lib/supabase/admin.ts`) entra na spec 0012, junto com a importação por CSV?
6. Repasse das aprovações pendentes de quem é desativado (RN-417, RN-511): na spec 0012?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Combinação de papéis sem gatilho em `papeis_usuario`.** O gatilho `trg_papeis_usuario_conferir` derrubava a fixture do REV-029 em `qa/banco/bateria.sql`, que grava combinações que a RN-506 recusa. A combinação (RN-506) é conferida em `public.definir_papeis_usuario` e no `check` de `convites_usuario`; a sessão não grava em `papeis_usuario` (só há políticas de leitura), então a regra vale para todo caminho da sessão. O dono do banco ainda grava qualquer combinação.
2. **Conteúdo do convite não é apagado ao terminar.** Nome, e-mail, telefone e cargo do convite aceito ou cancelado ficam na linha. A limpeza entra com a retenção da categoria nova na spec 0012 (PEND proposta).
3. **Anonimização não estendida.** `privado.anonimizar_titular` (spec 0008) não limpa `departamento_id`, `localizacao_id` nem os convites da pessoa. O texto de departamento e localidade já era limpo; os ids apontam para cadastro da empresa, não para dado da pessoa. Fica para a spec 0012 (PEND proposta).
4. **Frase da desativação sem gênero.** RF-U03 citava "continuam com ela"; o domínio diz "2 registros continuam atribuídos a Letícia. Reatribuir agora?", porque o perfil não guarda gênero.
5. **Tabela de stub `auth.sessions` no ensaio.** `qa/banco/stubs.sql` ganhou `auth.sessions (id, user_id, created_at)`; o privilégio real de `delete` do dono das funções sobre `auth.sessions` num projeto fica a verificar (a função segue sem ele, pegando `insufficient_privilege`, e o corte pelo `privado.usuario_ativo()` vale de todo jeito).
6. **Adaptador do Auth Admin ausente.** A etapa `contas` do tique roda com `porta: null` e grava `sem_adaptador` sem reservar nada; os pedidos esperam na fila até o adaptador de `lib/supabase/admin.ts` (spec 0012). As chamadas `inviteUserByEmail`, `generateLink`, `createUser` e `updateUserById` com `ban_duration` foram conferidas em `node_modules/@supabase/auth-js` (2.120.0), mas não exercitadas.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-U01, RF-U02, RF-U03, RF-U12, RF-U13, RF-U14 | RF-321 | parcial | Editar, desativar, reativar e o pedido de conta. Criar a conta, banir e trocar o e-mail no Auth esperam o adaptador do Auth Admin (a verificar); as telas esperam o design. |
| RF-U02, RF-U12 | RF-322 | parcial | Convite gravado com papéis e grupos, reenviar e cancelar; o envio pelo Auth espera o adaptador. Sem autocadastro. |
| RF-U01, RF-U06, RF-U07, RF-U16 | RF-324 | parcial (servidor; tela pendente) | Departamentos, localizações, gestor sem ciclo nas duas portas (divergências 11 e 12). |
| RF-U08, RF-U10, RF-U15 | RF-325 | parcial (servidor; tela pendente) | Grupos, membros, coordenadores, desativação com aviso e sem registro novo. Canal do Teams fica com as integrações (spec 0012). |
| RF-U09 | RF-326 | parcial (servidor; tela pendente) | Um nível, sem ciclo, herança só com a marca no filho. |
| RF-U11, RF-U15 | RF-327 | parcial (servidor; tela pendente) | Dez tipos, quatro níveis, padrão sem linha, efeito na próxima consulta. |
| RF-U05, RF-U14 | RF-328 | parcial (servidor; tela pendente) | Último administrador, auditor sem escrita, confirmação, sessões encerradas ao mudar o administrador. |
| RF-U17, RF-U18 | RF-329 | parcial (servidor; tela pendente) | Matriz papel e grupo, contagem por papel e o "por que vê" com as funções da RLS. |
| RF-U11 | RF-330 | parcial (servidor; tela pendente) | Lista sensível do item com destaque na trilha; a RLS já fazia a lista prevalecer. |
| RF-U04 | RF-349 | parcial (servidor; tela pendente) | Corte no banco e sessões apagadas no Auth (a verificar no projeto). |
