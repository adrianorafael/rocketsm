# Spec 0034: administração, go-live, notificações, auditoria e LGPD

- **Situação:** proposta, aprovação pendente (seção 13). Base conferida: 0.32.1; specs 0031 e 0033 lidas no commit 9d04b80.
- **Telas:** TELA-201 Checklist de go-live, TELA-224 Notificações: regras, TELA-225 Notificações: modelo de mensagem, TELA-244 Entregas de notificação, TELA-235 Trilha de auditoria, TELA-236 Privacidade e retenção.
- **Requisitos de origem:** RF-353, RF-340, RF-255, RF-257, RF-258, RF-343, RF-352; RN-532, RN-543, RN-544, RN-612, RN-626, RN-627.
- **Prefixos:** RF-AD, CT-AD, ensaio ADG, fixtures `c3100000`, provas 460 a 479, migrações a partir de `20270113100000`.

## 1. Objetivo

Dar ao administrador o caminho até "Declarar em produção" e as telas de operação da instalação nesta semana, e ao auditor a leitura da trilha e da privacidade. O servidor existe em grande parte: a entrega é tela, mais cinco RPCs.

## 2. O que já existe (conferido nas migrações e no código)

| Peça | Situação |
|---|---|
| Checklist | `ler_checklist_go_live`, `confirmar_item_go_live`, `concluir_go_live` (só administrador); 7 itens automáticos e 6 manuais (`lib/dominio/configuracao/tipos.ts`); ações em `app/_acoes/configuracao.ts` |
| Regras | `ler_regras_notificacao`, `salvar_regra_notificacao` (trava por `atualizado_em`), `ler_alcance_regra_notificacao`, `definir_alcance_regra_notificacao`; ações prontas |
| Modelos | `ler_modelos_mensagem`, `salvar_modelo_mensagem`, `restaurar_modelo_mensagem`, `enviar_teste_modelo` (com teto por hora), pré-visualização; ações prontas |
| Entregas | `ler_registro_de_entregas(canal, estado, limite até 200)`, só administrador, sem período nem cursor; `reenviar_envio` (só `falhou` e `dead_letter`); `ler_canais_com_problema` |
| Histórico de tentativa | Não existe: `fila_envios` guarda só `tentativas`, `ultimo_erro`, `proxima_tentativa_em`, `criado_em`, `enviado_em` |
| Trilha | `public.auditoria` imutável; política `auditoria_select` (auditor lê tudo; administrador, só o não sensível); `privado.mascarar_carga_auditoria`. **Não há RPC de leitura da trilha** e `authenticated` tem `select` direto na tabela (ver D-2) |
| Acesso a dado pessoal | `acessos_dado_pessoal` (recursos `auditoria`, `registro_sensivel`, `exportacao`) |
| LGPD | `fila_pedidos_titular` (administrador e auditor), `atender_pedido_titular`, `anonimizar_titular` (confirmação pelo e-mail; reautenticação quando o titular é administrador ou auditor), `alterar_politica_retencao`, `registrar_base_legal`; ações em `app/_acoes/privacidade.ts`; `politicas_retencao` legível por administrador e auditor, `finalidades_tratamento` por todos |
| Área | Só `app/administracao/usuarios`. Layout e proxy aceitam apenas `administrador` |

**O que impede o go-live hoje.** Três itens automáticos leem colunas de `instalacao` que nenhuma função grava: `nome_da_empresa` (`nome_empresa`), `politica_de_privacidade` (`dpo_nome`, `dpo_email`, mais as bases legais confirmadas) e `mfa_administradores` (`mfa_obrigatorio_papeis`). A primeira e a segunda são resolvidas aqui (RF-AD08); a terceira, pela spec 0033.

## 3. Dependências e coordenação

| Item | Dono | Efeito nesta spec |
|---|---|---|
| Nome da empresa e encarregado de dados | **0034** (esta) | RPCs de identificação. A 0033 (D-3) previa um cartão na TELA-237 só se nenhuma outra spec cobrisse: esta cobre, e a 0033 não o faz |
| `mfa_obrigatorio_papeis` (TELA-234, PEND-282) | 0033 | Não gravamos a coluna. O item do checklist leva a `/administracao/autenticacao`. Sem a TELA-234 integrada o go-live não conclui |
| Parâmetros e fuso (TELA-237), SLA | 0033 | Nenhum |
| Moldura com várias seções, `SecaoEstreita`, TELA-200 | 0031 | Acrescentamos "Operação" (Checklist de go-live, Notificações) e "Controle" (Auditoria, Privacidade e retenção). Quem integrar por último junta as listas |
| Exportação dos próprios dados (`/meu-perfil/meus-dados`) | 0030 | Atende o pedido de acesso do titular sem RPC nova aqui |

## 4. Fora de escopo

- Criar regra nova, editar alcance (condições, pessoas, grupos, dono do serviço) e canais Slack e Teams de grupo na tela. As RPCs de alcance ficam como estão.
- Variáveis do RF-257 que o servidor não tem (`nota.texto_publico`, `solicitante.nome`, `sla.previsto`).
- Exportar os dados de outra pessoa pelo administrador (não há RPC; D-6), prévia da próxima limpeza, registro de acesso por titular, tarja assistida.
- Horário de cada tentativa na TELA-244 e visão do auditor nela (D-3).
- Alterar `privado.avaliar_go_live`, `fatos_go_live` ou qualquer função que uma prova sabote.
- Item de go-live "há SLA ativo" (pendência da 0033).

## 5. Requisitos

### Comuns e acesso do auditor

- **RF-AD01** Página só do administrador começa por `sessaoDaAdministracao()`, antes de `params` e `searchParams`. Sem `loading.tsx`, sem atributo `style`, 404 para quem não pode.
- **RF-AD02** `lib/seguranca/administracao.ts` ganha `papeisDoCaminho(caminho)`: `administrador` e `auditor` somente nos caminhos **exatos** `/administracao/auditoria` e `/administracao/privacidade-e-retencao`; no resto, só `administrador`. `esconderAdministracao` recebe o caminho e usa a regra.
- **RF-AD03** O layout passa a usar `sessaoDaConsultaAdministrativa()` (administrador ou auditor); as duas páginas do auditor usam a mesma. A moldura recebe os papéis: o auditor vê só "Controle", e o link da marca dele vai para a auditoria. Toda outra página continua exigindo administrador por si (o teste de fonte confere uma a uma).
- **RF-AD04** Gravação por Server Action, `onSubmit` com `preventDefault`, trava por `atualizado_em` onde a RPC tem, `MensagemDaAcao`.
- **RF-AD05** O auditor não vê botão de gravar e a ação o recusa (`exigirAdministracao` sem o papel). Exceção escrita: as linhas de trilha e de acesso que as próprias leituras e a exportação dele geram.

### TELA-201 Checklist de go-live

- **RF-AD06** Lista na ordem fixa dos 13 itens, com situação (ícone e texto), tipo (automático ou manual), uma linha de "como resolver" e link só para tela que existe. Topo com "N de 13 concluídos".

| Item | Como resolver na tela |
|---|---|
| `nome_da_empresa`, `politica_de_privacidade` | Diálogo "Identificação" (RF-AD08) e link para as bases legais (TELA-236) |
| `segundo_administrador` | Link para Convidar usuário |
| `mfa_administradores` | Link para Autenticação (0033), com o aviso: o fator TOTP precisa ter 24 horas; cadastrar na véspera |
| `primeiro_administrador`, `demonstracao_bloqueada`, `chaves_com_validade` | Texto que aponta o passo do `docs/provisionamento.md` |
| Seis manuais | Caixa de seleção com observação (até 300), mostrando quem confirmou e quando |

- **RF-AD07** "Declarar em produção" fica desabilitado com o motivo ao lado enquanto houver pendência; habilitado, pede confirmação. Depois de concluído, mostra a data.
- **RF-AD08** Diálogo "Identificação": nome da empresa (1 a 120, diferente de "Empresa não configurada"), nome do encarregado (até 120) e e-mail (até 254); os dois do encarregado vêm juntos ou nenhum. O mesmo componente serve a aba Encarregado da TELA-236.

### TELA-224 Notificações: regras

- **RF-AD09** Uma linha por regra, agrupada por evento (cartão abaixo de 768 px): nome, destinatários, caixas por canal, alternador "Ativa" e, se desativada, "Desativada por X em data". Faixa fixa: nota privada não vai a canal de grupo nem ao solicitante.
- **RF-AD10** Salvar por linha, reenviando sem mudança os campos que a tela não edita. Conflito (`40001`): "Atualize a página". O alcance existente não é tocado.

### TELA-225 Notificações: modelo de mensagem

- **RF-AD11** Escolha do modelo, assunto, corpo, "Ativo", lista das variáveis daquele modelo e pré-visualização ao lado. Variável desconhecida impede salvar e é apontada no campo.
- **RF-AD12** "Enviar teste para mim" mostra o endereço antes; "Restaurar o modelo de fábrica" pede confirmação.

### TELA-244 Entregas de notificação

- **RF-AD13** Somente administrador. Tabela do mais recente para o mais antigo (200 linhas, com aviso "mostrando as 200 mais recentes"), filtros por canal e resultado, faixa dos canais com problema. Nunca mostra assunto, corpo nem endereço.
- **RF-AD14** Função pura `resultadoDaEntrega(estado, tentativas)`: `enviado` = Enviado; `falhou`, e `pendente` ou `enviando` com tentativas = Nova tentativa; `dead_letter` = Falhou; `descartado` = Descartado; `suprimida` e `bloqueada_nota_privada` = Suprimida (com o motivo); `pendente` ou `enviando` sem tentativa = Na fila; `retida` = Retida pelo limite; `resumida` = Enviada em resumo. O filtro manda um estado do banco por opção.
- **RF-AD15** Detalhe (diálogo): tentativas, último erro (até 200), próxima tentativa e "Tentar agora" para `falhou` e `dead_letter`.

### TELA-235 Trilha de auditoria

- **RF-AD16** Administrador e auditor, só leitura. Filtros: período (obrigatório, padrão 7 dias, máximo 92), pessoa, número do registro, tipo de evento (lista fechada no domínio, traduzida em tabela, operação e ação) e "Incluir demonstração" (desligado, P-029). **Nenhum filtro lê `antes` ou `depois`**: a busca no conteúdo revelaria o valor mascarado.
- **RF-AD17** Lista sem carga: data e hora, autor, tipo, alvo, canal, IP. Cursor por `(criado_em, id)`, 50 por página, "Anterior" e "Próxima"; total com teto ("mais de 1.000").
- **RF-AD18** Detalhe de um evento: antes e depois **já mascarados**, lado a lado, com os campos que mudaram. Em 1536 px ao lado da lista; nas outras larguras, abaixo.
- **RF-AD19** Ler a trilha filtrada por pessoa grava acesso `auditoria`, só na primeira página de cada consulta (cursor nulo); abrir evento de registro sensível grava `registro_sensivel` (RN-627). A `finalidade` (obrigatória na tabela) é texto fixo: "Consulta da trilha filtrada por pessoa", "Leitura de evento de registro sensível na trilha" e "Exportação da trilha de auditoria".
- **RF-AD20** "Exportar": CSV das colunas da lista, sem carga, com os filtros atuais; até 5.000 linhas (acima disso recusa e pede período menor, sem truncar), 5 por hora por pessoa, **reautenticação** (entra na tabela do RF-D20), linha `ACAO` `auditoria.exportar` e acesso `exportacao`. A reautenticação exige fator TOTP estabelecido há 24 horas (`28R02`), também do auditor. Célula que começa por `=`, `+`, `-`, `@`, tabulação ou quebra de linha sai prefixada por apóstrofo; aspas escapadas.

### TELA-236 Privacidade e retenção

- **RF-AD21** Abas (`?aba=`): **Pedidos**, **Retenção** (prazos por categoria e bases legais) e **Encarregado**. O auditor vê as três em leitura.
- **RF-AD22** Pedidos: tabela com titular, tipo, situação, prazo e "Atrasado"; o administrador põe em análise, atende ou nega com resposta (10 a 2000 para fechar) e, nos pedidos de eliminação ou anonimização, anonimiza. A exportação do próprio titular é orientada pelo texto (`/meu-perfil/meus-dados`).
- **RF-AD23** Anonimizar: diálogo de perigo que diz o que some e o que fica (inclusive cópias de segurança), exige motivo (10 a 300) e o **e-mail do titular** digitado (RN-626), com o link para a ficha; o botão de perigo não é o foco inicial. Recusa por registro aberto lista os números.
- **RF-AD24** Retenção: mudar prazo dentro da faixa e confirmar base legal de cada finalidade, sempre com motivo (10 a 300). A base proposta aparece como sugestão. `atender_pedido_titular`, `anonimizar_titular`, `alterar_politica_retencao` e `registrar_base_legal` exigem sessão aal2 (`privado.exigir_administrador_aal2`), mesmo com a lista de MFA vazia, caso em que o login não pede o código. Sem fator, a tela leva ao cadastro; em aal1 com fator, a `/confirmar-segundo-fator?reconfirmar=1` com a volta (RF-D21 da spec 0021). Até lá, os botões de gravar ficam presos, com o motivo escrito.

## 6. Telas e rotas

| Tela | Rota (chave em `lib/rotas.ts`) | Quem | Leitura | Gravação |
|---|---|---|---|---|
| TELA-201 | `/administracao/checklist-de-go-live` (`administracao.go-live`) | Admin | `ler_checklist_go_live`, `ler_identificacao_da_instalacao` | `confirmar_item_go_live`, `concluir_go_live`, `salvar_identificacao_da_instalacao` |
| TELA-224 | `/administracao/notificacoes/regras` | Admin | `ler_regras_notificacao` | `salvar_regra_notificacao` |
| TELA-225 | `/administracao/notificacoes/modelos` | Admin | `ler_modelos_mensagem` | salvar, restaurar, teste |
| TELA-244 | `/administracao/notificacoes/entregas` | Admin | `ler_registro_de_entregas`, `ler_canais_com_problema` | `reenviar_envio` |
| TELA-235 | `/administracao/auditoria` | Admin e auditor | `ler_trilha_de_auditoria`, `ler_evento_de_auditoria` | exportação |
| TELA-236 | `/administracao/privacidade-e-retencao` | Admin e auditor | fila, identificação, `politicas_retencao`, `finalidades_tratamento` | RPCs de LGPD, identificação |

## 7. Contratos novos

Todas `security definer`, `set search_path = ''`, `grant` só a `authenticated`, recusa de `anon` e do perfil de demonstração isolado (`privado.perfil_demo_isolado()`). Respostas lidas por esquema Zod estrito. Nada novo nas demais telas.

| RPC | Entrada | Saída | Guarda |
|---|---|---|---|
| `ler_identificacao_da_instalacao()` | nada | `{nome_empresa, dpo_nome, dpo_email, atualizado_em}` | ativo, MFA satisfeito, administrador ou auditor |
| `salvar_identificacao_da_instalacao(p_nome_empresa, p_dpo_nome, p_dpo_email, p_atualizado_em, p_id_correlacao)` | RF-AD08 | idem | `privado.entrar_na_administracao`; `40001`, `22023` |
| `ler_trilha_de_auditoria(p_filtros, p_cursor, p_limite)` | chaves fechadas `de`, `ate`, `pessoa`, `numero`, `tabela`, `operacao`, `acao`, `demo`; limite até 100 | `{linhas, proximo, total, total_limitado}` | administrador ou auditor, MFA; volátil (grava acesso) |
| `ler_evento_de_auditoria(p_id, p_criado_em)` | chave do evento | a linha, com `antes` e `depois` mascarados; `null` se não pode | idem |
| `exportar_trilha_de_auditoria(p_filtros, p_id_correlacao)` | os filtros | `{linhas}` | idem, `privado.exigir_reautenticacao()`, limite (`54000`) |

Regras das três da trilha:

- Predicado igual ao da `auditoria_select`, em linha de forma fixa em cada uma: `and (v_auditor or (not a.sensivel and (a.tarefa_id is null or not privado.tarefa_sensivel(a.tarefa_id))))`.
- Toda carga passa por `privado.mascarar_carga_auditoria`.
- `criado_em` vai no cursor e volta ao detalhe como o texto lido, nunca como `Date` (perderia os microssegundos).
- `pessoa` casa com `ator_id`, ou com o começo de `registro_id` quando a tabela é `perfis` ou `papeis_usuario` (chave `usuario:papel`). `numero` vira `tarefa_id`; número sem acesso devolve lista vazia, igual ao inexistente.
- Evento sem permissão e evento inexistente dão a mesma resposta.

TypeScript: `lib/dados/auditoria.ts` e identificação em `lib/dados/configuracao.ts`; leitura de políticas e finalidades em `lib/dados/lgpd.ts`; CSV e tipos de evento em `lib/dominio/auditoria/`; ações da auditoria em `app/_acoes/auditoria.ts`.

## 8. Segurança e ameaças

| Ameaça | Controle |
|---|---|
| Auditor alcança tela ou ação de gravação | Regra por caminho exato, guarda em cada página, ação e RPC (CT-AD02, ADG02) |
| Administrador lê evento de registro sensível | Predicado fixo nas três RPCs (ADG04) |
| Filtro como oráculo do dado mascarado | Filtro só por coluna; chave fora da lista é `22023` (ADG05) |
| Dado de titular anonimizado na trilha antiga | Máscara na leitura; exportação sem carga (ADG06). Pela Data API, ver D-2 |
| Exportação em massa | Reautenticação, 5.000 linhas, 92 dias, 5 por hora, trilha (ADG08) |
| Fórmula no CSV | Escape (CT-AD05) |
| E-mail do encarregado trocado por sessão roubada | Administrador, MFA quando exigido e trilha. Sem reautenticação: não concede nem toma conta (critério do RF-D20) |
| Número de registro sensível em Entregas | Comportamento atual da RPC, não mudado aqui (pendência) |

## 9. Casos de teste

**Unitários** (`tests/unit/`): CT-AD01 `papeisDoCaminho` (exatos, subcaminho, barra final); CT-AD02 ações recusam o auditor nas gravações; CT-AD03 telas sem `loading.tsx`, guarda antes dos parâmetros, moldura por papel; CT-AD04 filtros e tipos de evento; CT-AD05 CSV com escape; CT-AD06 `resultadoDaEntrega` para todos os estados; CT-AD07 identificação e tradução dos erros; CT-AD08 esquemas recusam chave a mais.

**Ensaio** (`qa/banco/administracao-golive.sql`, prefixo `ADG`, `c3100000`, antes do `configuracao.sql`; não conclui o go-live; salva e devolve `instalacao`):

- ADG01 identificação: grava, audita, `40001`, `22023`, e os fatos `nome_configurado` e `encarregado` viram verdadeiros.
- ADG02 recusas das cinco RPCs: `anon`, solicitante, agente, inativo, sem o segundo fator exigido, lote isolado; auditor não salva.
- ADG03 cursor, período acima de 92 dias, total com teto, demonstração fora por padrão.
- ADG04 administrador não vê sensível (fotografia e atual), nem por detalhe, número ou exportação; auditor vê, com linha de acesso.
- ADG05 chave de filtro desconhecida recusada. ADG06 titular e registro anonimizados saem mascarados.
- ADG07 acesso gravado no filtro por pessoa. ADG08 exportação: `28R02`, `28R01`, acima de 5.000, sexta na hora `54000`, linhas de trilha e acesso.

**Provas** (460 a 479, linha de forma fixa): 460 guarda da leitura da identificação; 461 da gravação; 462 recusa do perfil isolado; 463 guarda da lista; 464 do detalhe; 465, 466 e 467 o predicado sensível da lista, do detalhe e da exportação; 468 e 469 a máscara do detalhe (`antes`, `depois`); 470 o teto de período; 471 a reautenticação; 472 o limite por hora; 473 o teto de linhas; 474 o acesso por pessoa; 475 a demonstração fora. 476 a 479 livres para a revisão.

**e2e** (`tests/e2e/adm-golive.e2e.mjs`, falso em `adm-golive-falso.mjs`, `E2E_SO_ADM_GOLIVE=1`): CT-AD20 item manual e identificação mudam o checklist, botão preso com pendência; CT-AD21 regra e modelo, com conflito e variável inválida; CT-AD22 entregas e "Tentar agora"; CT-AD23 trilha com filtros, detalhe e exportação com o diálogo do código; CT-AD24 pedidos, anonimização e base legal; CT-AD25 auditor vê só as duas telas, sem botões, e recebe nas outras o 404 idêntico ao da rota inexistente; CT-AD26 axe, CSP e 360 px.

## 10. Migrações

1. `20270113100000_cria_identificacao_da_instalacao.sql`.
2. `20270113100100_cria_leituras_da_trilha_de_auditoria.sql`: índice `auditoria (criado_em desc, id desc)`, lista e detalhe.
3. `20270113100200_cria_exportacao_da_trilha.sql`.

Só função e índice novos, idempotentes, compatíveis com o código anterior (R10).

## 11. A verificar

- Se `salvar_regra_notificacao` aceita de volta os campos das regras de fábrica como lidos (conferido: ela não toca o alcance).
- O código de erro de `anonimizar_titular` para confirmação errada e registro aberto já tem mensagem em `lib/dados/lgpd.ts`: conferir cada um na tela.
- Que o índice na tabela particionada entra em todas as partições no projeto hospedado.
- O `totp` do `amr` renovado num projeto real (CT-D13), de que a exportação depende.
- `ip` e `ator` de eventos antigos de integração e de sistema (ator nulo aparece como "Sistema" ou o nome da origem).

## 12. Decisões abertas, pendências, documentação e estimativa

### Decisões abertas

| | Decisão | Recomendação |
|---|---|---|
| D-1 | O go-live depende da TELA-234 (0033) para o MFA | Integrar a TELA-234 antes; ela já é a primeira na ordem de corte da 0033. Não duplicar aqui nem usar SQL à mão. Ordem no dia: cadastrar o fator dos administradores (e do auditor que for exportar) na véspera, confirmar o código, identificação e bases legais, ligar o MFA (0033), declarar em produção |
| D-2 | `authenticated` lê `auditoria` direto pela Data API, sem máscara (administrador no não sensível, auditor em tudo) | Não revogar nesta semana (o ensaio e a RF vigente contam com o grant; revogar é emenda própria). Registrar pendência de N3 e risco aceito no portão |
| D-3 | TELA-244: o mapa dá leitura ao auditor; RF-320, RN-532 e o documento de telas não | Só administrador, sem RPC nova. Auditor depois, se o Product Owner confirmar |
| D-4 | Abas Retenção e Encarregado da TELA-236 e o diálogo Identificação não têm quadro no design | Construir com os componentes existentes, como premissa proposta, aprovada no portão. Sem elas o go-live não conclui |
| D-5 | O design pede a palavra ANONIMIZAR; a RN-626 e o banco pedem o e-mail | E-mail (regra de negócio e banco vencem); Designer atualiza o quadro depois |
| D-6 | Administrador exportar dados de outra pessoa (RF-352, RN-543) não tem RPC | Depois do go-live. Nesta semana o titular baixa em `/meu-perfil/meus-dados` (0030); sem acesso ao sistema, o operador atende pelo procedimento manual, registrado na resposta do pedido |
| D-7 | Ordem de corte | Entrega A (bloqueia o go-live): identificação, TELA-201 e TELA-236. Entrega B: TELA-235, auditor e exportação (a exportação é o primeiro corte). Entrega C: TELA-224, 225 e 244 (as regras e modelos de fábrica já funcionam sem tela) |

### Pendências propostas (sem número)

- Revogar o `select` direto em `auditoria` e levar os leitores às RPCs.
- `ler_registro_de_entregas` mostra ao administrador o número de registro sensível; dar a ela período, cursor e o filtro de sensível.
- Histórico por tentativa de envio.
- Exportação dos dados do titular pelo encarregado, com o complemento da P-028.
- Criar regra e editar alcance na tela.
- Caminho do auditor até `/administracao/auditoria` a partir do restante do produto.

### Documentação a atualizar na entrega (R13)

`CHANGELOG.md`, versão no `package.json`, `README.md`, `docs/provisionamento.md` (passo 10: identificação, bases legais, fator na véspera), `AGENTS.md` (regra por caminho, linhas de forma fixa, contagens do ensaio, falso novo), emenda da spec 0021 (RF-D20 com a exportação da trilha).

### Estimativa

As seis telas, o auditor e a exportação são mais que um dia folgado de agente. Sem medição anterior: entrega A, 3 h; entrega B, 4 h; entrega C, 3 h 30 min; total perto de 10 h 30 min, com banco, camadas, telas, provas e e2e. A e B cabem em um dia; C fica para o dia seguinte se for preciso. Revisão por outra pessoa (R19) e portão de release ficam fora da conta.

## 13. Aprovação

**Nota do portão G1 (2026-12-23).** Product Owner (delegado): D-1 e D-3 a D-7 seguem a recomendação da seção 12. D-2, julgada pela revisão: **não** fica como risco aceito. O `select` direto em `auditoria` é achado médio e vira condição desta spec (C1, entrega A), o que substitui a recomendação da D-2 e a primeira pendência proposta. Parecer: aprovada com condições C1 a C12, em `docs/09-seguranca/revisao-spec-0034.md`; a emenda que as incorpora vem antes do código de cada entrega. A premissa da D-7 sobre regras de fábrica não confere (C10).

| Papel | Resultado |
|---|---|
| Product Owner (decisões D-1 a D-7) | D-1 e D-3 a D-7 aceitas; D-2 pela nota acima |
| Designer (D-4, D-5) | pendente |
| Security (D-2, seção 8) | aprovada com condições |

Aprovação: **pendente**.

**Decisões do coordenador sobre o G1 (2026-12-26).** Faixa de provas: 460 a 479 e mais 490 a 492 (a faixa 480 a 489 é da fase C da spec 0030); onde a revisão diz 480 a 482, leia 490 a 492. C10: a primeira regra de notificação nasce na tela (TELA-224), sem semente por migração; o checklist de go-live mostra "nenhuma regra de notificação" como aviso, não como bloqueio.

## 14. Emenda da entrega A (condições do G1)

Vale sobre o texto acima onde houver diferença. Base: 0.33.0.

### Migrações da entrega A

- `20270113100000_cria_identificacao_da_instalacao.sql` (RF-AD08, C2).
- `20270113100300_revoga_leitura_direta_da_trilha.sql` (C1).
- `20270113100400_oculta_quem_confirmou_a_base_legal.sql` (C3).

As numerações `100100` e `100200` continuam reservadas à entrega B.

### C1: leitura direta da trilha (substitui a D-2)

`authenticated` perde o `select` inteiro em `public.auditoria` e nas partições. A política `auditoria_select` continua, sem efeito até existir uma função que aplique o mesmo predicado (entrega B). A pendência "revogar o `select` direto em `auditoria`" sai da seção 12. A sessão passa a não ler a trilha por caminho nenhum até a entrega B. As verificações do ensaio que provam a política (bateria e ataques) liberam o `select` só durante o bloco (`teste.abrir_trilha` e `teste.fechar_trilha`, que devolvem o estado anterior), e as que só conferem que uma linha foi gravada leem como dono; a ausência do privilégio é verificada à parte, por OID, na tabela e em cada partição, com controle positivo (função `security definer` existente que grava na trilha na mesma sessão).

### C2: identificação

- Gravação com `perform privado.exigir_administrador_aal2();` numa linha própria (cobre ativo, papel e `aal2`, portanto também o MFA satisfeito) e `for update` na instalação antes de comparar `atualizado_em`. A leitura usa `privado.exigir_consulta_de_pessoas()` (ativo, MFA, administrador ou auditor).
- Formato nas duas portas, com as mesmas fixtures (`tests/fixtures/identificacao-casos.json`): nome da empresa de 1 a 120 e diferente de "Empresa não configurada"; encarregado até 120; e-mail até 254, na forma `x@y.z` sem espaço; nenhum dos três com caractere de controle ou de direção; nome e e-mail do encarregado juntos ou nenhum. Recusa de formato: `22023`.
- Depois de `go_live_concluido_em`, o encarregado muda, mas não se apaga (`23514`).
- A tela em `aal1` prende o botão de gravar como no RF-AD24, e o diálogo diz que nome e e-mail do encarregado são públicos.

### C3: quem confirmou a base legal

`anon` e `authenticated` perdem o `select` da tabela `finalidades_tratamento` e o recebem por coluna, sem `confirmada_por`. A TELA-236 pede as colunas pelo nome e mostra quando a base foi confirmada, não quem.

### C4: TELA-236

Anonimizar conta de administrador ou auditor abre o diálogo "Confirme que é você" (`28R01`, `28R02`). O campo do e-mail nunca vem preenchido e o endereço não aparece no diálogo. Reduzir prazo de retenção pede confirmação que diz que o dado vencido é apagado ou anonimizado no próximo ciclo. O texto do motivo pede para não citar nome nem e-mail.

### C11: recusa do perfil isolado e provas

As RPCs novas não têm linha própria de `privado.perfil_demo_isolado()`: a guarda de papel já recusa (`papeis_atuais` tira `administrador` e `auditor` do perfil isolado). A prova 462 como escrita sai, e a ADG02 prova o comportamento com o perfil isolado que tem o papel em instalação mista, aceito com `demo_dedicada`. Provas da entrega A: 460 guarda da leitura da identificação; 461 recusa de apagar o encarregado depois do go-live; 462 a revogação da trilha (C1); 490 o `aal2` da gravação (C2); 491 `confirmada_por` (C3); 492 o formato no banco.

### Alcance da entrega A

O acesso do auditor (RF-AD02, RF-AD03 e C12) é da entrega B, junto da TELA-235. Na entrega A a TELA-236 é só do administrador. O link do item `mfa_administradores` usa a rota `administracao.autenticacao` (`/administracao/autenticacao`), da spec 0033, que ainda não existe neste ramo. O checklist avisa, sem bloquear, quando não há nenhuma regra de notificação (decisão do coordenador sobre a C10).

## 15. Desvios da implementação da entrega A

- Os limites de texto da LGPD (`TAMANHO_RESPOSTA`, `TAMANHO_MOTIVO`) foram para `lib/dominio/lgpd/limites.ts`, sem Zod: o componente cliente da TELA-236 importa daqui, e o Zod testa `Function("")` ao carregar, o que a CSP recusa. `titular.ts` reexporta os dois.
- A ação da privacidade devolve o motivo da reautenticação (`28R01`, `28R02`) para a tela abrir o diálogo do código (C4), como as ações da spec 0021.
- O link de `mfa_administradores` vai sem pré-busca até a rota `/administracao/autenticacao` (spec 0033) chegar: a pré-busca de uma rota que responde 404 não termina.

## 16. Desvios da implementação da entrega C

- As três telas moram em `/administracao/notificacoes/regras`, `/modelos` e `/entregas`, com abas comuns; `/administracao/notificacoes` leva às regras depois da guarda. O item "Notificações" entrou na seção Operação da moldura.
- TELA-224: só os canais e "Ativa" se editam na linha; nome, tipo, evento e destinatários voltam como foram lidos, e o alcance (condições, pessoas e grupos da spec 0017) não passa pela tela. As restrições da nota privada e da tarefa interna são conferidas antes de enviar por `motivoDaRegraInvalida`, a mesma porta do banco. O conflito de versão usa a mensagem já existente da spec 0017 ("Recarregue para ver a versão atual").
- TELA-225: a lista dos modelos é ordenada pelo nome mostrado, e o primeiro abre quando nenhum é escolhido (`?modelo=`). O teste usa o texto SALVO (`enviar_teste_modelo` não recebe texto); o diálogo diz isso quando há alteração não salva. O endereço vem de `ler_meu_perfil`; se a leitura falha, o diálogo fala do "e-mail do seu perfil" sem mostrar o endereço.
- TELA-244: o caso de uso novo `lerEntregas` pede 200 linhas (`LINHAS_DAS_ENTREGAS`); `lerRegistroDeEntregas` continua com 50 por padrão para quem já o chamava. `ESTADOS_DE_ENVIO` ganhou `retida` e `resumida` para o filtro. "Reenvios" é `tentativas - 1`, nunca negativo. O detalhe mostra o motivo da supressão em texto (`textoDoMotivo`), sem o código do banco.
- Os textos, `resultadoDaEntrega` e a data de Brasília moram em `lib/dominio/notificacoes/telas.ts`, sem Zod, porque os componentes do cliente os importam.

## 17. Acréscimo da 0.42.3 (PEND-607)

O checklist de go-live avisa, sem bloquear, quando nenhuma definição de SLA está ativa, pelo mesmo caminho do aviso das regras de notificação (decisão do coordenador sobre a C10): a TELA-201 lê `ler_sla_da_administracao` e conta as definições com `ativo`; sem leitura, a faixa diz que não foi possível conferir. Não é item novo do checklist: os treze itens têm duas portas e fixtures (spec 0013), e um prazo vazio não impede que a instalação funcione. A faixa leva à TELA-218.

## 18. Emenda da entrega B (condições do G1 e corte do go-live)

**Alcance.** A entrega B do go-live é a TELA-235 (trilha de auditoria) **só para o administrador**, com as leituras da seção 7 e o registro de acesso. Ficam para a Fase 2, por decisão do orquestrador (o auditor está fora do escopo do go-live combinado com o Product Owner) e pela D-7 (a exportação é o primeiro corte): o acesso do auditor às páginas (RF-AD02, RF-AD03, a TELA-236 em leitura e o teste de fonte do C12 que conta com ele), a exportação (RF-AD20, C8), o botão "Exportar" e a linha da tabela do RF-D20. Nada disso entra no código desta entrega; as duas pendências são PEND-633 (auditor) e PEND-634 (exportação). As RPCs já aceitam o papel `auditor` (predicado igual ao da `auditoria_select`), para a Fase 2 não precisar de cópia.

**Numeração.** A seção 14 reservou `20270113100100` e `100200`, mas já existem migrações de `20270114`: a entrega B usa `20270114101000`. Provas: 463 a 468 já foram usadas por outras correções; esta entrega usa 469 a 476.

**Contradições resolvidas.**
- RF-AD19 contra C5: vale a C5. Ler a trilha filtrada por pessoa grava acesso `auditoria` (titular é a pessoa do filtro) em **toda** chamada, com ou sem cursor; filtrar por número de registro sensível grava `registro_sensivel`, também em toda chamada. Nenhum parâmetro desliga o registro.
- Seção 7 contra C11: as RPCs não têm linha própria de `privado.perfil_demo_isolado()`; a guarda de papel recusa (vale a C11).

**C6 (máscara).** Função nova `privado.mascarar_linha_da_trilha(p_tabela, p_registro, p_tarefa, p_carga)`, sem grant para a sessão: aplica `privado.mascarar_carga_auditoria` (que não é recriada) e devolve `{"lgpd": "mascarado"}` para a linha de `convites_usuario` cujo convite não existe mais ou cuja pessoa (`usuario_id`) está anonimizada. Lista e detalhe nunca leem nome de autor ou alvo da carga: o autor vem de `perfis.nome` por `ator_id`; o alvo é o número do registro (`tarefa_id`) ou, para `perfis` e `papeis_usuario`, o nome do perfil pelo começo de `registro_id`; nos demais, a tabela.

**C7.** O predicado, o filtro do lote de demonstração e a omissão do vínculo com destino sensível (linha de `vinculos_tarefas` cujo `destino_id`, lido do `depois` ou do `antes`, é registro sensível, a quem não é auditor) vêm antes da contagem e do cursor, cada um em linha de forma fixa. O total para em 1.001 (`total_limitado`). Orçamento: a primeira página com 7 dias e sem filtro em até 1 s com a trilha do ensaio; a medição vai para a observação da verificação.

**Contrato (confirma a seção 7).** `ler_trilha_de_auditoria(p_filtros jsonb, p_cursor jsonb default null, p_limite integer default 50)`, volátil: chaves fechadas (`22023` para chave desconhecida, período sem `de` ou `ate`, `ate` antes de `de`, mais de 92 dias, `pessoa` que não é uuid, limite fora de 1 a 100); cursor `{criado_em, id}`, ordem `criado_em desc, id desc`. Resposta `{linhas, proximo, total, total_limitado}`; cada linha `{id, criado_em, autor, ator_tipo, tabela, operacao, acao, alvo, canal, ip, demonstracao}`, `criado_em` em texto. `ler_evento_de_auditoria(p_id bigint, p_criado_em text)`: a linha com `antes`, `depois` (mascarados) e `campos` (as chaves que mudaram), ou `null` para o evento sem permissão e o inexistente; evento de registro sensível grava `registro_sensivel`. Guarda das duas, numa linha cada: sessão ativa com MFA satisfeito (`42501`) e papel `administrador` ou `auditor` (`42501`).

**Tela.** Filtros em linha (período, pessoa pelo combobox, número, tipo de evento da lista fechada do domínio, "Incluir demonstração"), enviados por GET; lista paginada por cursor, com "Anterior" pela pilha de cursores no endereço; detalhe por `?evento=`, abaixo da lista e, a partir de 1536 px, ao lado. Nenhuma ação de editar, apagar ou exportar. O item "Auditoria" entra em Controle na moldura. Divergência do quadro (como a 6 da spec 0021): as setas não percorrem as linhas; Tab vai de link em link na coluna "Quando" e Enter abre o detalhe. Os links da própria página não fazem pré-busca (`prefetch={false}`), porque a leitura grava o acesso (C5).

**Ensaio e provas.** `qa/banco/administracao-auditoria.sql` (ADB, prefixo `c3200000`, antes do `configuracao.sql`). Provas: 469 guarda da sessão; 470 guarda do papel; 471 predicado do sensível; 472 vínculo com destino sensível; 473 registro de acesso por pessoa; 474 registro de acesso do registro sensível; 475 máscara do convite; 476 filtro da demonstração.

**Revisão da 0.44.0 (0.44.1).** Na cópia de 20270114101000 o cursor só filtrava os 1.001 primeiros eventos do período: quem passava da vigésima página não alcançava o resto. A migração 20270114101100 move a seleção para `privado.eventos_da_trilha` (sem grant para a sessão), usado pela contagem (até 1.001, sem cursor) e pela página (com o cursor na própria seleção), e recopia `public.ler_trilha_de_auditoria`. As Provas 469 a 474 e 476 sabotam as duas cópias; o ADB13 prova o teto de 1.000 e a página depois do milésimo evento. A data do endereço que não existe no calendário (`2026-02-31`) volta ao período padrão na tela, sem chegar ao banco. O endereço guarda os 50 cursores mais recentes (`CURSORES_NO_ENDERECO`): "Próxima" nunca para, e "Anterior" além de 50 páginas volta à primeira. O link da linha leva a âncora `#detalhe-do-evento`, para o detalhe abrir à vista abaixo da lista; em 1536 px o painel ao lado fica fixo na rolagem.

## 19. Emenda: a política de privacidade mostra quem trata os dados (PEND-146, 2026-12-28)

A PEND-146 é do go-live. A página pública `/politica-de-privacidade` (spec 0015, desvio 17) traz um texto mínimo marcado como provisório e não diz qual empresa trata os dados nem como falar com o encarregado. A entrega A já grava os dois na identificação da instalação. Corte (decisão do orquestrador como delegado do PO):

- **Agora (0.48.0):**
  - A página lê da instalação, sem sessão, o nome da empresa e o encarregado, e mostra os dois.
  - O nome e o e-mail do encarregado já são legíveis por `anon` (grant de colunas da spec 0002).
  - O nome da empresa ganha o mesmo grant, na migração `20270114101500`. A coluna é texto, sem pessoa nem uuid, então o x014p não muda.
- **Fase 2 (PEND-636):** o texto completo da política editável pela administração (RF-433, tela de textos legais). Até lá, a faixa "Texto provisório" continua, e o texto mínimo segue verdadeiro sobre o que o sistema guarda.

Contrato:

- **RF-AD30.** A página lê `instalacao` (`nome_empresa`, `dpo_nome`, `dpo_email`) pelo cliente do servidor com a chave publishable; a RLS e o grant de colunas decidem.
  - Com a empresa configurada (diferente de "Empresa não configurada"), a página diz "Quem trata os seus dados neste portal é {empresa}."
  - Com o encarregado configurado, diz "fale com o encarregado de dados: {nome}, pelo e-mail abaixo", com o e-mail como link `mailto:` numa linha própria (alvo de toque mínimo; quebra em qualquer ponto a 320 px).
  - Sem um deles, ou com a leitura falhando, a página volta ao texto genérico ("fale com o encarregado de dados da sua empresa"), sem erro na tela e com o log da falha.
  - A página nunca mostra outra coluna da instalação.
- **CT-AD30.** O ensaio ADG ganha a ADG06:
  - `anon` lê as três colunas;
  - `anon` não lê `permite_demo`, `convites_ativos` nem `go_live_concluido_em`.
- **CT-AD31.** No e2e do portal, a página mostra a empresa e o encarregado do falso, com o link `mailto:`. Sem eles, o texto genérico. A página continua abrindo sem sessão.

