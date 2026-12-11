# Spec: Configuração da instalação e do processo, e o canal do Teams por grupo, no servidor e sem telas

| | |
| --- | --- |
| **Spec** | `0013-configuracao-da-instalacao-e-do-processo` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.12.0 |
| **Stack** | Next.js 16.5.0, @supabase/supabase-js 2.120.0, zod 4.6.7, postgres 3.4.10, Postgres 16 nos testes locais, vitest 5.1.2, `node:crypto` (AES-256-GCM). Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

O servidor passa a conduzir a configuração da instalação e das listas de processo que o painel de administração edita (EP-17): parâmetros gerais e fuso padrão (RF-344), matriz de prioridade com histórico de versões (RF-350), rótulos dos estados, motivos de espera, códigos de resolução e motivos de cancelamento (RF-339), categorias por tipo de registro e serviços do CMDB leve (RF-338), o checklist de go-live (RF-353) e o canal do Microsoft Teams por grupo, com a URL cifrada na aplicação (ADR 0023, `lib/cifragem.ts`). Sem tela (P-050): ficam as Server Actions e as leituras com os dados de que as TELA-201, TELA-221, TELA-222, TELA-230 (aba Teams), TELA-237, TELA-242 e TELA-243 precisam.

Princípio, o mesmo das specs 0007 a 0012: **o banco é a barreira, o servidor é a mensagem** (ADR 0032). A sessão continua sem insert nem update nessas tabelas: toda gravação passa por uma RPC `security definer` que confere o administrador ativo com o MFA satisfeito, e as guardas que dependem de dado (valor do parâmetro, matriz completa, hierarquia de categoria, grupo de suporte ativo, checklist completo) ficam em gatilhos e funções que valem também para o dono. O domínio repete as regras para devolver a mensagem antes de gravar; o valor do parâmetro, a matriz completa, a hierarquia de categoria e a avaliação do checklist têm duas portas provadas pelas mesmas fixtures (`tests/fixtures/configuracao-casos.json`).

**Recorte.** A PEND-070 deixou para esta spec dezesseis requisitos MVP do EP-17 (RF-331 a RF-341, RF-344, RF-346, RF-350, RF-351 e RF-353) e o canal do Teams por grupo. Cada um é um editor com regras próprias; juntos não cabem com qualidade. O critério do corte: entra o que já tem tabela com "escrita só pelas funções do painel" e precisa de RPC e guarda, sem arquivo no Storage, sem contrato de Auth a verificar e sem versionamento de formulário. Entram RF-338, RF-339, RF-344, RF-350, RF-353 e o canal do Teams por grupo (o resto do RF-325 da spec 0011, que a TELA-230 mostra). Ficam para a spec 0014 (seção 3): os editores do catálogo (RF-331 a RF-334), portais e marca (RF-335, RF-336, que dividem o bucket `marca`, a limpeza de SVG e a regra de contraste), SLA e calendários (RF-337), notificações (RF-340), o resto das integrações (RF-341), SSO (RF-346) e kanban (RF-351).

## 2. O que já existe e não se repete

- As tabelas `parametros`, `instalacao`, `matriz_prioridade`, `estados_por_tipo`, `motivos_espera`, `codigos_resolucao`, `motivos_cancelamento`, `categorias_registro`, `servicos` e `grupos` (spec 0002), com RLS, a restritiva `_mfa` e a leitura por qualquer logado ativo (menos `parametros`, sem grant). A trilha de `instalacao`, `parametros`, `matriz_prioridade`, `codigos_resolucao`, `motivos_cancelamento` e `grupos` (esta sem a URL cifrada).
- O cálculo da prioridade pelo banco (`privado.prioridade_matriz`, gatilho `antes_inserir_tarefa`): a matriz editada vale para o registro criado depois, sem código novo. A porta TypeScript (`lib/dominio/registros/prioridade.ts`) segue com a matriz de fábrica para a prévia.
- As colunas do canal do Teams em `grupos` (`canal_teams_url_cifrada`, `canal_teams_url_nonce`, `canal_teams_versao_chave`, ADR 0023) fora do grant de leitura da sessão e da trilha, e as variáveis `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` e `..._ANTERIOR` em `lib/env.ts`.
- A entrada da administração (`privado.entrar_na_administracao`, `exigirAdministracao` com 404 e trilha, spec 0011) e a linha ACAO da trilha (`privado.registrar_acao_de_pessoas`).
- `salvar_grupo` (spec 0011), que recusa ligar o Teams por ali e mantém o canal quando ele já é `teams`.

## 3. Fora de escopo

- Telas: TELA-201, TELA-221, TELA-222, TELA-230, TELA-237, TELA-242 e TELA-243. Esperam o design aprovado (P-050).
- **Para a spec 0014:** RF-331 a RF-337, RF-340, RF-341 (origens, Slack, webhooks de saída e registro de chamadas), RF-346 e RF-351. O RF-346 depende de um gancho do Auth antes de criar o usuário cujo contrato não está em `node_modules` e de um fluxo OAuth que o app ainda não tem; o RF-336 e o RF-335 dependem do bucket `marca` e da limpeza de SVG.
- O envio ao Teams (RF-254, RN-594): esta spec só grava e mostra o canal; a conferência do destino na entrega (DNS, CTRL-016) é do envio.
- A atribuição automática do grupo de suporte do serviço na abertura do INC (RN-157, item 2): o portal abre o INC sem grupo (REV-010, política `tarefas_insert`); a tela sugere o grupo pelo serviço, que todo logado lê (divergência 17).
- A recifragem com a chave nova (job `recifrar_segredos`, ADR 0023 item 4): `lib/cifragem.ts` já decifra com a chave anterior; o job fica com a rotação.

## 4. Requisitos funcionais

### Escrita (RPCs `security definer`, administrador ativo, MFA satisfeito, correlação)

| # | Requisito |
| --- | --- |
| RF-W01 | Parâmetros gerais (RF-344, painel 3.11): `public.salvar_parametro(chave, valor, atualizado_em)` grava uma chave existente com a trava otimista. Chave desconhecida é 404 (chave nova só por migração). O valor é conferido pelo gatilho `trg_parametros_conferir`, que vale também para o dono (divergências 1 e 11): `incidente_dias_confirmacao` inteiro de 1 a 10; `anexo_tamanho_maximo_mb` de 1 a 25 ("O máximo permitido é 25 MB"); `anexo_tipos_permitidos` lista de 1 a 50 tipos MIME distintos, sem os de conteúdo ativo; `itens_por_pagina` de 10 a 100; `carrinho_validade_dias` de 1 a 90; `nota_janela_edicao_minutos` de 1 a 60. Duas portas: `privado.parametro_invalido` e `motivoDoParametroInvalido`. |
| RF-W02 | Fuso padrão (RF-344, RN-014): `public.salvar_fuso_padrao(fuso, atualizado_em)` grava `instalacao.fuso`, um nome de `pg_timezone_names`. Idioma (`pt-BR`) e formato do número do registro são só leitura. |
| RF-W03 | Matriz de prioridade (RF-350, RN-300, RN-539): `public.definir_matriz_prioridade(celulas, hash)` troca a matriz inteira. As nove combinações de impacto e urgência, cada uma uma vez, com prioridade P1 a P4 (duas portas: `privado.matriz_prioridade_valida` e `matrizDePrioridadeValida`). A trava é o hash do conteúdo carregado (RN-533 b, `privado.hash_matriz_prioridade`). Cada gravação com mudança cria uma linha em `versoes_matriz_prioridade` com a matriz inteira; a de fábrica é a versão 1. Vale para o cálculo seguinte: registro existente mantém a prioridade até impacto ou urgência mudarem (RN-300). |
| RF-W04 | Rótulos e motivos de espera (RF-339, RN-539, P-002): `public.salvar_rotulo_estado(tipo, estado, rotulo, atualizado_em)` muda só o rótulo (1 a 60); o código técnico não muda. `public.salvar_motivo_espera(codigo, rotulo, pausa_sla, ativo, atualizado_em)` muda rótulo, ativação e o efeito no SLA (vale para a próxima pausa, RN-314). |
| RF-W05 | Códigos de resolução (RF-339, RN-163): `public.salvar_codigo_resolucao(codigo, atualizado_em, tipo, rotulo, ativo, ordem)` cria (sem `atualizado_em`; código `^[a-z][a-z0-9_]{2,59}$`, único) ou edita rótulo, ativação e ordem. Tipo e código não mudam; código de sistema não é desativado (restrição `ck_codigos_resolucao_sistema`). |
| RF-W06 | Motivos de cancelamento (RF-339, RN-118): `public.salvar_motivo_cancelamento(id, atualizado_em, tipo, rotulo, uso, exige_texto, ativo, ordem)` cria ou edita; rótulo único por tipo sem diferenciar maiúsculas; o tipo não muda. |
| RF-W07 | Categorias (RF-338, RN-155, RN-030): `public.salvar_categoria(id, atualizado_em, tipo, nome, pai, sensivel, grupo_restrito, ativo)` cria ou edita a árvore por tipo de registro, até três níveis (divergência 2). O gatilho `trg_categorias_registro_conferir` recusa pai de outro tipo, pai inativo, ciclo, profundidade acima de três contando a subárvore, grupo restrito que não seja de atendimento ativo e desativar com subcategoria ativa. Duas portas: `privado.hierarquia_de_categoria_valida` e `hierarquiaDeCategoriaValida`. O tipo não muda; nada é apagado. |
| RF-W08 | Serviços (RF-338, RN-028, RN-029): `public.salvar_servico(id, atualizado_em, nome, descricao, criticidade, grupo_suporte, dono, janela_manutencao, sistemas, ativo)` com nome único sem diferenciar maiúsculas, grupo de suporte de atendimento ativo, dono ativo e não anonimizado (gatilho `trg_servicos_conferir`, que confere só o que mudou), e a lista simples de sistemas (até 50, cada um de 1 a 120, sem repetição). |
| RF-W09 | Checklist de go-live (RF-353, RN-544, RN-548): `public.confirmar_item_go_live(item, confirmado, observacao)` grava ou desfaz a confirmação de um item manual com nome e data; `public.concluir_go_live(permite_demo)` (parâmetro sem efeito, desvio 4) grava `instalacao.go_live_concluido_em` só quando todos os itens estão aprovados (23514 senão). |
| RF-W10 | Canal do Teams por grupo (RF-325, RF-341, ADR 0023, CTRL-018): a Server Action recebe a URL do fluxo do Workflows, o domínio a confere (`https`, sem usuário nem senha, sem `localhost` nem IP literal fora de faixa pública, até 2.048 caracteres; divergência 13), `lib/cifragem.ts` cifra com AES-256-GCM e AAD `grupos:canal_teams_url_cifrada:<id>`, e `public.definir_canal_teams_grupo(grupo, atualizado_em, cifrada, nonce, versao, final)` grava o texto cifrado, o nonce, a versão da chave, os quatro últimos caracteres em claro e liga `canal_chat = 'teams'`. `public.remover_canal_teams_grupo(grupo, atualizado_em)` apaga os quatro campos e volta a `nenhum`. Nenhuma RPC devolve a URL nem o texto cifrado; a trilha grava a ação sem valor. |

### Leitura (administrador ativo com MFA)

| # | Requisito |
| --- | --- |
| RF-W11 | `public.ler_parametros()`: as chaves com valor, descrição e `atualizado_em`, o fuso, o idioma, o `atualizado_em` da instalação e o exemplo do formato do número (TELA-237). |
| RF-W12 | `public.ler_matriz_prioridade()`: as nove células, o hash e as últimas 20 versões com autor e data (TELA-221). |
| RF-W13 | `public.ler_estados_e_motivos()`: estados por tipo, motivos de espera, códigos de resolução e motivos de cancelamento, cada linha com `atualizado_em` (TELA-222). |
| RF-W14 | `public.ler_categorias_e_servicos()`: a árvore com o nível e o uso de cada categoria, e os serviços com grupo, dono e sistemas (TELA-242, TELA-243). |
| RF-W15 | `public.ler_checklist_go_live(permite_demo)`: cada item com tipo (automático ou manual), situação e, no manual, quem confirmou e quando; se pode concluir e quando foi concluído (TELA-201). O fato "permite demonstração" vem de `instalacao.permite_demo`, espelho de `FEEDSM_PERMITE_DEMO` gravado no provisionamento; o parâmetro fica na assinatura sem efeito (divergência 10, desvio 4). |
| RF-W16 | `public.ler_canal_teams_grupo(grupo)`: canal, se há URL, os quatro últimos caracteres ("terminado em 9F2A") e a versão da chave, nunca o valor (RF-341). |
| RF-W17 | Server Actions sem tela em `app/_acoes/configuracao.ts`, uma por caso de uso, com `exigirAdministracao(['administrador'])` (404 com a tentativa na trilha), Zod, caso de uso e as mensagens do domínio. |

### Guardas do banco (leem dados, não quem chama; valem para o dono)

| # | Requisito |
| --- | --- |
| RF-W18 | Valor de parâmetro por chave; matriz completa só pela RPC; hierarquia de categoria por tipo, até três níveis, sem ciclo, com pai ativo e sem desativar com filha ativa; categoria sensível com grupo de atendimento ativo; serviço com grupo de suporte de atendimento ativo e dono ativo; item manual do checklist só da lista fechada. A sessão não tem escrita direta em nenhuma dessas tabelas. |

## 5. Requisitos não funcionais

- `lib/dominio/configuracao/` coberto a 100% (linhas, ramos, funções, instruções) por `npm run test:cobertura`, sem banco; os demais domínios continuam a 100%.
- `lib/cifragem.ts` com os testes obrigatórios da ADR 0023: ida e volta, nonce único, AAD trocado falha, chave errada falha, chave anterior decifra e texto cifrado sem o claro.
- Mensagens em pt-BR num só lugar (`lib/dominio/configuracao/mensagens.ts`, R17); nenhuma mensagem do banco chega à pessoa (CTRL-045).
- A URL do Teams nunca vai ao log, à trilha nem à resposta; o log da ação grava só o código de falha.

## 6. Modelo de dados

Cinco migrações aditivas e idempotentes (R10; as duas últimas vieram do desvio 4). Nenhuma coluna removida, nenhuma assinatura existente muda.

`20261213100000_amplia_configuracao_de_processo.sql`:

| Objeto | Papel |
| --- | --- |
| `atualizado_em` (com o gatilho `definir_atualizado_em`) em `estados_por_tipo`, `motivos_espera`, `codigos_resolucao`, `motivos_cancelamento`, `categorias_registro` e `servicos` | trava otimista (RN-533 b, divergência 3) |
| `servicos.sistemas text[]` | RF-W08 |
| `grupos.canal_teams_url_final` (quatro caracteres) | RF-W10, RF-W16 |
| `instalacao.go_live_concluido_em` (quem concluiu fica na trilha) | RF-W09 |
| `public.versoes_matriz_prioridade` (matriz inteira por versão, autor, data; a de fábrica como versão 1) | RF-W03 |
| `public.confirmacoes_go_live` (item da lista fechada, quem, quando, observação) | RF-W09 |
| `privado.parametro_invalido`, `privado.matriz_prioridade_valida`, `privado.hash_matriz_prioridade`, `privado.hierarquia_de_categoria_valida`, `privado.avaliar_go_live` | regras com porta TypeScript |
| gatilhos `trg_categorias_registro_conferir`, `trg_servicos_conferir` e a trilha de `estados_por_tipo`, `motivos_espera`, `categorias_registro`, `servicos` e das tabelas novas | RF-W18, RN-533 c |

As duas tabelas novas com RLS, as restritivas `_mfa` e `_demo_isolado` e a leitura por administrador e auditor, no mesmo arquivo. Sem grant de escrita.

`20261213100100_cria_rpcs_de_configuracao.sql`: as RPCs de RF-W01 a RF-W16 e `privado.fatos_go_live`.

`20261213100200_protege_parametros.sql`: o gatilho `trg_parametros_conferir`. Migração própria para a Prova 15.

`20261213100300_adiciona_permite_demo_da_instalacao.sql`: `instalacao.permite_demo boolean not null default true`, sem grant para `anon` nem `authenticated`, gravada só no provisionamento pelo papel de serviço ou pelo dono (como `demo_dedicada`, REV-014). O padrão `true` falha fechado: o go-live não conclui até o provisionamento gravar `false`.

`20261213100400_le_permite_demo_do_banco.sql`: `privado.fatos_go_live` lê a coluna e ignora o parâmetro. Migração própria para a Prova 16.

## 7. Telas e rotas

Nenhuma tela nem rota nova. Arquitetura (ADR 0025): `app/_acoes/configuracao.ts` chama `lib/sessao.ts` e `lib/casos-de-uso/administracao/configuracao.ts`, que decide em `lib/dominio/configuracao/*` (puro), cifra por `lib/cifragem.ts` (só servidor) e grava por `lib/dados/configuracao.ts` (só `rpc`).

## 8. Regras de negócio e divergências

Ordem de cada gravação: entrada (Zod) → sessão e papel → domínio (quando a regra cabe sem banco) → cifra (só o Teams) → RPC → banco (permissão, gatilhos de guarda, trava).

Divergências entre os documentos, decididas pela regra mais específica (texto proposto para `docs/00-controle` no relatório):

1. **Prazo do fechamento automático.** O painel (3.11) aceita `incidente_dias_confirmacao` de 1 a 30; a RN-170 diz entre 1 e 10 dias úteis. Vale a RN-170, a regra do comportamento: 1 a 10.
2. **Níveis de categoria.** A RN-155 fala em lista de dois níveis; o painel (3.6) aceita até três. Vale o painel, o mais específico do editor: até três níveis; o INC continua usando categoria e subcategoria na tela.
3. **Trava das listas.** A RN-533 b pede `atualizado_em` onde existe e hash onde não existe. Vale: a coluna `atualizado_em` entra, aditiva, nas seis tabelas editadas linha a linha; o hash fica para a matriz, gravada inteira.
4. **Histórico da matriz.** O RF-350 pede histórico de versões e nenhum documento diz a forma. Vale: uma linha por gravação com a matriz inteira, autor e data, e a de fábrica como versão 1.
5. **Códigos fixos e códigos novos.** A RN-539 diz que os códigos não mudam; o painel e o RF-339 deixam criar códigos de resolução e motivos de cancelamento. Vale: estados e motivos de espera só mudam rótulo, ativação e pausa; códigos de resolução e motivos de cancelamento ganham linhas novas, e o código de uma linha existente nunca muda.
6. **Apagar configuração.** O painel apaga o que nunca foi usado e desativa o usado. Vale: nada se apaga pelo painel nesta spec, tudo se desativa (a linha fica para o histórico e para a trilha).
7. **Retenção no checklist.** O painel lista "retenção definida" como automático, mas toda categoria nasce com o prazo de fábrica. Vale: item manual, "Prazos de retenção revisados com o encarregado de dados".
8. **Política de privacidade publicada.** O painel não diz o fato. Vale: encarregado com nome e e-mail e todas as bases legais confirmadas (RN-607).
9. **Segundo administrador.** O RF-353 não o lista; a RN-548 o põe no topo do checklist. Vale a RN-548: item automático, ao menos dois administradores ativos.
10. **Modo demonstração bloqueado.** `FEEDSM_PERMITE_DEMO` é variável de ambiente; o banco não a lê. Vale: o banco guarda o espelho em `instalacao.permite_demo`, que só o provisionamento grava, e confere o resto (modo ligado na instalação, lote carregado ou carregando). O valor de quem chama não conta (desvio 4).
11. **Tipos de anexo e faixas sem número no documento.** O painel diz "lista de tipos MIME"; o RF-344 não dá faixa para o carrinho nem para a janela da nota. Vale: de 1 a 50 tipos no formato MIME, sem repetição e sem os de conteúdo ativo (`text/html`, `application/xhtml+xml`, `image/svg+xml`, `text/javascript`, `application/javascript`, `application/x-msdownload`); carrinho de 1 a 90 dias; janela da nota de 1 a 60 minutos.
12. **Item manual depois de concluído.** O RF-353 não diz. Vale: a confirmação pode ser desfeita; a data de conclusão fica, e a leitura mostra o item reprovado.
13. **Destino do Teams.** O documento de saída não traz lista de hosts do Workflows. Vale a conferência do cadastro do CTRL-016 que cabe sem rede: só `https`, sem usuário e senha, sem porta fora da 443, sem `localhost` nem IP literal privado, de loopback, de enlace local ou reservado (IPv4, IPv6 e IPv4 mapeado), até 2.048 caracteres. A resolução do nome fica com o envio.
14. **Segredo exibido.** O RF-341 mostra os quatro últimos caracteres. Vale: coluna aditiva com esses quatro caracteres, gravada junto com a cifra; o resto nunca sai do servidor.
15. **Categoria sensível.** A RN-030 pede grupo restrito; o esquema exige só um grupo. Vale: grupo de atendimento ativo, como o item sensível da spec 0011.
16. **Desativar categoria com filhas.** Nenhum documento diz. Vale: recusado enquanto houver subcategoria ativa ("Desative as subcategorias antes").
17. **Grupo do serviço na abertura.** RF-338 e RN-157 sugerem ou preenchem o grupo de suporte do serviço; o portal abre o INC sem grupo (REV-010). Vale: a tela sugere (o serviço é legível por todo logado); a atribuição automática fica para a spec do atendimento.
18. **Calendário do serviço.** A RN-028 cita o calendário de expediente do serviço; nem o painel nem o RF-338 o pedem e o esquema não tem a coluna. Vale: fora desta spec.

## 9. Segurança

| Item | Decisão |
| --- | --- |
| **Superfície** | Dezenove Server Actions; dezenove RPCs públicas novas, só `authenticated`; duas tabelas novas, com RLS, `_mfa` e `_demo_isolado` |
| **Autorização** | `exigirAdministracao` em toda ação (404 e trilha); o banco exige de novo o administrador ativo com MFA satisfeito |
| **Escrita** | A sessão não tem insert nem update em nenhuma tabela desta spec; só funções definer com a regra |
| **Segredo do Teams** | Cifrado na aplicação antes da RPC (ADR 0023), AAD com o id do grupo; a coluna cifrada fica fora do grant e da trilha; o banco nunca vê a URL em claro |
| **Checklist** | Todos os fatos vêm do banco. "Permite demonstração" vem de `instalacao.permite_demo`, que a sessão não lê nem grava; um administrador que chame a RPC direto pela Data API com `p_permite_demo = false` não muda nada (CFG12, Prova 16). Espelho diferente do ambiente é erro de provisionamento, não de quem chama (a verificar no provisionamento) |
| **Riscos residuais** | (1) a passagem de `bytea` como `\x<hex>` pelo PostgREST até a RPC fica a verificar num projeto (a mesma da spec 0006); (2) a rotação da chave (`recifrar_segredos`) não existe ainda; (3) o destino do Teams que resolve para IP privado só é barrado no envio |
| **Revisor humano (N3)** | pendente; o agente não preenche |

## 9b. Dados pessoais

Nenhum campo novo de pessoa além de autoria: `versoes_matriz_prioridade.criado_por` e `confirmacoes_go_live.confirmado_por` (finalidade: auditoria da configuração). O dono do serviço já existia.

## 10. Critérios de aceite

```
RF-W01 (RF-344)
  DADO Marcos administrador
  QUANDO define o tamanho máximo de anexo em 100 MB
  ENTÃO recebe "O máximo permitido é 25 MB" e o valor não muda, também para quem grava direto no banco

RF-W03 (RF-350)
  DADO a célula impacto medio e urgência alta em P2
  QUANDO Marcos a muda para P1
  ENTÃO o INC novo com essa combinação nasce P1, o existente mantém P2 e o histórico ganha a versão 2

RF-W03 (RN-533)
  DADO Rafael e Marina com a matriz aberta
  QUANDO Marina salva depois de Rafael
  ENTÃO recebe "Outra pessoa alterou esta configuração. Recarregue para ver a versão atual." e nada muda

RF-W04 (RF-339)
  DADO o estado em_espera do INC
  QUANDO Marcos muda o rótulo para "Pendente com terceiros"
  ENTÃO a leitura dos estados traz o rótulo novo e o código continua em_espera

RF-W07 (RF-338)
  DADO "Rede > VPN > Cliente"
  QUANDO Marcos cria uma subcategoria de "Cliente"
  ENTÃO recebe "A categoria pode ter no máximo três níveis"

RF-W09 (RF-353)
  DADO a instalação com FEEDSM_PERMITE_DEMO=true
  QUANDO Marcos abre o checklist
  ENTÃO o item "Modo demonstração bloqueado" aparece reprovado e a conclusão é recusada

RF-W10, RF-W16 (RF-341)
  DADO o grupo "Redes" com o canal do Teams salvo
  QUANDO Marcos reabre o canal
  ENTÃO vê "terminado em" com os quatro últimos caracteres e nunca a URL; a coluna do banco não contém a URL em claro
```

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-W01 | RF-W01 a RF-W10: decisões do domínio com as mensagens (parâmetros, matriz, hierarquia, checklist, URL do Teams, entradas Zod) | Unitário | `tests/unit/configuracao-dominio.test.ts` |
| CT-W02 | Paridade do parâmetro, da matriz, da hierarquia de categoria e do checklist com o banco pelas fixtures | Unitário e banco | `tests/unit/configuracao-paridade.test.ts`, `qa/banco/configuracao.sql` (CFG01) |
| CT-W03 | `lib/cifragem.ts`: ida e volta, nonce único, AAD trocado, chave errada, chave anterior, sem o claro | Unitário | `tests/unit/cifragem.test.ts` |
| CT-W04 | RF-W01 a RF-W17: dados (tradução e formato), casos de uso e Server Actions com o cliente simulado | Unitário | `tests/unit/configuracao-casos-de-uso.test.ts` |
| CT-W05 | `lib/dominio/configuracao` a 100% | Cobertura | `npm run test:cobertura` |
| CT-W06 | Banco: CFG02 em diante, cada regra como administrador, auditor, agente e pela Data API (grants), com MFA em aal1, trava, trilha e a coluna cifrada sem o claro | Ensaio de banco | `qa/banco/configuracao.sql` |
| CT-W07 | Prova 15: sem `20261213100200`, o parâmetro fora da faixa é gravado pela RPC e pelo dono e falham exatamente as verificações do valor (CFG03) | Regressão de banco | `qa/banco/provar-regressao.sh` |
| CT-W09 | Desvio 4: o parâmetro de quem chama não aprova a demonstração; a sessão não lê nem grava `instalacao.permite_demo`; Prova 16 sem `20261213100400` derruba exatamente CFG12a, CFG12b e CFG12e | Ensaio e regressão de banco | `qa/banco/configuracao.sql` (CFG12), `qa/banco/provar-regressao.sh` |
| CT-W08 | `bytea` pela Data API e decifrar o que o projeto devolve | Integração (QA) | projeto Supabase, a verificar |

## 12. Impacto na documentação e no release

- Versão 0.12.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `AGENTS.md`, `README.md`, `qa/banco/README.md`, `docs/manutencao.md`: contagens, Provas 15 e 16 e armadilhas.
- `docs/00-controle` (premissas a partir de P-124, porque P-120 a P-123 já foram registradas, divergências da seção 8, ADR 0038 proposta, pendências a partir de PEND-090, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

Na worktree, versão 0.12.0, em 2026-12-11:

| Conferência | Resultado |
| --- | --- |
| `npm run lint`, `npm run typecheck` | sem erro |
| `npm test` (`npm run test:cobertura`) | 67 arquivos, 1141 testes; `lib/dominio/**` a 100% em linhas, ramos, funções e comandos, `lib/dominio/configuracao` incluído |
| `npm run build` com as variáveis falsas da CI | concluído |
| `npm run db:ensaio` | 48 migrações aplicadas duas vezes; 1832 verificações, nenhuma falha; 193 de `qa/banco/configuracao.sql` |
| `npm run db:ensaio:regressao` | dezesseis provas; a Prova 15 derruba exatamente CFG03a a CFG03f; a Prova 16, CFG12a, CFG12b e CFG12e |
| `npm run scan`, `npm audit --omit=dev --audit-level=critical`, grep de travessão | limpos; 0 vulnerabilidades |
| CT-W08 (`bytea` pela Data API num projeto) | a verificar |

## 14. Questões em aberto

1. Aceitar as dezoito decisões da seção 8 (P-124 a P-141 propostas)?
2. Aceitar a ADR 0038 proposta (configuração gravada só por função, trava por `atualizado_em` aditivo e hash na matriz, segredo de integração cifrado na Server Action antes da RPC com os quatro últimos caracteres em claro)?
3. O recorte e a lista da spec 0014 servem?
4. A faixa do carrinho (1 a 90 dias) e da janela da nota (1 a 60 minutos) servem ao negócio?
5. O auditor lê o histórico da matriz e o checklist? Nesta spec, as tabelas novas são legíveis pelo auditor e as RPCs de leitura servem só ao administrador (RN-532).

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Quem concluiu o go-live.** O modelo previa `instalacao.go_live_concluido_por`. A bateria recusou (x014p): `instalacao` é legível por `anon` e por todo logado sem a restritiva do lote, e não pode ter coluna de pessoa. Ficou só `go_live_concluido_em`; quem concluiu está na trilha de `instalacao`.
2. **Trilha das tabelas com chave por código.** `privado.registrar_auditoria` grava `registro_id = '?'` em `estados_por_tipo`, `motivos_espera`, `codigos_resolucao` e `confirmacoes_go_live` (não têm `id`). Recriar a função para ler a chave neutralizaria a Prova 10, que remove a migração dela; a linha da trilha tem tabela, ator, data e o conteúdo em `antes` e `depois`. Pendência proposta.
3. **Porta da URL do Teams.** A conferência também recusa porta explícita fora da 443 (divergência 13 atualizada): o Workflows não usa outra.
4. **Fato do ambiente no checklist (resolvido).** A primeira versão recebia `permite_demo` de quem chama, e um administrador pela Data API passava `false` e concluía o go-live numa instalação que permite demonstração (nível N3, não aceito na revisão). Agora o banco lê `instalacao.permite_demo` (20261213100300), espelho de `FEEDSM_PERMITE_DEMO` gravado só no provisionamento, e `privado.fatos_go_live` ignora o parâmetro (20261213100400). O parâmetro fica na assinatura das duas RPCs (R10) e o caso de uso ainda manda `env.FEEDSM_PERMITE_DEMO`, sem efeito. Provado por CFG12 e pela Prova 16. Fica a verificar no provisionamento que o espelho acompanha o ambiente; o padrão `true` falha fechado.
5. **Hierarquia antes do banco.** O gatilho recusa ciclo, profundidade, pai de outro tipo, pai inativo, filha ativa e grupo da sensível com o mesmo 23514; o caso de uso lê a árvore e avalia antes (`avaliarCategoria`) para dar a mensagem certa. Corrida entre a leitura e a gravação cai na mensagem genérica.
6. **Versão da chave.** Sem o job `recifrar_segredos`, toda gravação usa a versão 1 e a leitura tenta a chave atual e depois a anterior.

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-W07, RF-W08, RF-W14 | RF-338 | parcial (servidor; tela pendente) | Árvore por tipo até três níveis, serviços com dono, grupo e sistemas. A sugestão do grupo na abertura é da tela (divergência 17). |
| RF-W04 a RF-W06, RF-W13 | RF-339 | parcial (servidor; tela pendente) | Rótulos sem mudar o código, motivos de espera com pausa, códigos de resolução e motivos de cancelamento. |
| RF-W01, RF-W02, RF-W11 | RF-344 | parcial (servidor; tela pendente) | Faixas por chave nas duas portas e no gatilho; fuso padrão; idioma e formato do número só leitura. |
| RF-W03, RF-W12 | RF-350 | parcial (servidor; tela pendente) | Matriz completa, trava por hash e histórico de versões; vale para o cálculo seguinte. |
| RF-W09, RF-W15 | RF-353 | parcial (servidor; tela pendente) | Itens automáticos do banco e do ambiente, manuais com nome e data, conclusão só com tudo aprovado. |
| RF-W10, RF-W16 | RF-325 | parcial (servidor; tela pendente) | Canal do Teams por grupo com a URL cifrada (ADR 0023); o envio fica com as notificações. |
| RF-W10, RF-W16 | RF-341 | parcial | Só o canal do Teams por grupo; origens, Slack, webhooks de saída e registro de chamadas ficam para a spec 0014. |
