# Retenção de dados e LGPD no FeedSM

Este documento define como o FeedSM trata dados pessoais para cumprir a Lei Geral de Proteção de Dados (Lei 13.709/2018): que dados existem e onde (inventário por tabela), para quê e com que base legal, como cada direito do titular é atendido, quanto tempo cada dado fica (proposta para a lacuna L-003), como se anonimiza em vez de apagar, como se registra o acesso a dado pessoal (nível N3, P-001), quais campos são cifrados, para onde os dados viajam e quem é o encarregado. As regras usam a faixa RN-600 a RN-649. Tabelas e colunas citadas estão em [modelo-de-dados.md](modelo-de-dados.md) e [esquema-sql-inicial.sql](esquema-sql-inicial.sql).

Aviso: isto não é parecer jurídico. A skill de desenvolvimento diz o mesmo: o app implementa o que a política de privacidade promete; a base legal de cada tratamento e o texto da política são decisão da empresa cliente, com assessoria jurídica. O que está aqui é a proposta técnica e o padrão de fábrica.

## 1. Papéis na LGPD

| Papel | Quem é numa instalação do FeedSM | Observação |
| --- | --- | --- |
| Controlador | A empresa que usa o FeedSM (D-022: uma instalação por empresa) | Decide finalidades, bases legais e prazos; configura a retenção. |
| Operador | Quem opera a instalação para a empresa, se houver: o fornecedor do FeedSM em serviço gerenciado | Depende de L-006 (licença, serviço gerenciado ou os dois). Sem serviço gerenciado, não há operador além dos provedores. |
| Suboperadores | Supabase (banco, Auth, Storage, Realtime), Vercel (aplicação), provedor de e-mail (L-001), Slack e Microsoft Teams quando ligados, provedor de antivírus (L-002) | Listados na política de privacidade de cada instalação. |
| Titulares | Usuários finais (solicitantes, beneficiários), agentes, aprovadores, pessoas citadas em texto livre, remetentes de e-mail para ticket | Todos com os mesmos direitos. |
| Encarregado (DPO) | Pessoa indicada pela empresa, gravada em `instalacao.dpo_nome` e `dpo_email` | RN-635. |

## 2. Inventário de dados pessoais por tabela

Categorias: **I** identificação e contato; **P** profissional; **C** conteúdo livre (pode conter qualquer dado, inclusive sensível); **T** técnico (IP, identificadores); **S** potencialmente sensível no sentido do art. 5, II (saúde, por exemplo, num pedido de RH).

| Tabela | Campos pessoais | Titulares | Categoria | Finalidade | Retenção padrão |
| --- | --- | --- | --- | --- | --- |
| `auth.users` (Supabase Auth) | e-mail, hash de senha (do Auth), fatores de MFA, último login, IP de sessão | Todos os usuários | I, T | Autenticar | Enquanto a conta existir; na anonimização o e-mail é trocado e a conta banida (RN-612) |
| `perfis` | nome, e-mail, telefone, cargo, departamento, localidade, gestor, VIP | Todos os usuários | I, P | Identificar quem pede, atende e aprova; aprovação por gestor; prioridade VIP | Enquanto ativo; anonimizado sob pedido ou após 5 anos inativo (RN-616) |
| `papeis_usuario`, `membros_grupo` | vínculo pessoa e papel ou grupo | Agentes e administradores | P | Autorizar | Enquanto vigente; histórico na auditoria |
| `tarefas` | solicitante, responsável, quem abriu; título e descrição | Solicitantes, agentes, citados no texto | I, C, S | Registrar e atender o serviço | 5 anos após `fechado_em` (RN-615) |
| `itens_requisicao` | beneficiário; respostas do formulário | Beneficiários, citados | I, C | Entregar o item pedido | Junto do registro |
| `respostas_sensiveis` | variáveis marcadas como sensíveis (CPF, data de nascimento, dados bancários para reembolso) | Beneficiários | I, S | Só quando o item exige | Junto do registro; cifradas (RN-625) |
| `notas_publicas`, `notas_privadas` | autor; corpo | Autores, citados | C, S | Conversa e registro técnico | Junto do registro |
| `versoes_notas_privadas` | alterado_por; corpo_anterior | Autores, citados | C, S | Versão anterior de nota privada editada ou excluída (RN-364, RN-371) | Junto da nota, por cascata |
| `anexos` e bucket `anexos` | quem enviou; conteúdo do arquivo | Quem enviou, citados | C, S | Evidência e entrega | Junto do registro (RN-617) |
| `aprovacoes`, `delegacoes` | aprovador, delegado, comentário | Aprovadores | I, C | Decisão e responsabilização | Junto do registro |
| `participantes_tarefa` | pessoa e papel no registro | Envolvidos | I | Visibilidade e feed | Junto do registro |
| `eventos_atividade` | ator, resumo | Envolvidos | I, C | Feed e linha do tempo | 2 anos (RN-619) |
| `notificacoes_app` | destinatário, texto | Destinatários | I, C | Avisar | 180 dias (RN-620) |
| `fila_envios` | destino (e-mail, canal), corpo | Destinatários | I, C | Enviar e-mail, Slack, Teams | 180 dias (RN-620) |
| `mensagens_email` | remetente, Message-ID | Remetentes | I, T | Threading de e-mail para ticket | Junto do registro |
| `eventos_recebidos` | carga do evento (pode conter e-mail, nome de host, usuário) | Pessoas citadas em alertas | T, C | Deduplicação e diagnóstico | 90 dias (RN-621) |
| `entregas_webhook` | carga enviada | Envolvidos | I, C | Diagnóstico de integração | 90 dias (RN-621) |
| `identidades_externas` | id no Slack ou Teams | Usuários que vincularam | T | Ações pelo chat | Enquanto vinculado |
| `instalacoes_slack` | quem instalou; bot token e Signing Secret cifrados (não são dado pessoal) | Administrador que instalou | T | Enviar mensagens e conferir interações do Slack | Enquanto o app estiver instalado; a desinstalação apaga a linha |
| `lembretes_enviados` | chave do aviso (pode conter o número da APR ou o id do aprovador) | Aprovadores, solicitantes | T | Não repetir lembrete e aviso (SD-129) | 180 dias |
| `execucoes_job` | contagens e mensagem de erro técnica, sem conteúdo de registro | Nenhum titular direto | T | Operação e prova de vida dos jobs (SD-107) | 30 dias |
| `visoes_salvas`, `carrinhos`, `itens_carrinho` | dono, beneficiário | Usuários | I | Preferência e pedido em montagem | Carrinho: 30 dias sem uso; visões: enquanto ativo |
| `auditoria` | ator, antes e depois (podem conter nome, e-mail, título) | Todos | I, T, C | Segurança, responsabilização, defesa em processo | 5 anos (RN-618) |
| `acessos_dado_pessoal` | leitor, titular, IP | Leitores e titulares | I, T | Prestação de contas (art. 37) | 5 anos (RN-618) |
| `solicitacoes_titular` | titular, justificativa | Titulares | I, C | Atender direitos | 5 anos após atendimento |
| `eventos_limite` | chave com e-mail ou IP | Quem tentou login ou envio | T | Limite de taxa | 24 horas (RN-622) |
| Logs da Vercel e do Supabase | IP, URL, agente de usuário | Todos | T | Operação e segurança | Prazo do provedor e do plano, a verificar; logs próprios 90 dias (RN-622) |
| Backups | Tudo acima | Todos | Todas | Recuperação | Pro: 7 dias de diários; dumps próprios 30 dias (RN-623) |

**RN-600 (MVP).** Todo campo pessoal novo entra neste inventário no mesmo ramo em que a coluna é criada, com finalidade e retenção (piso P18 da skill). Campo sem finalidade não é pedido.

**RN-601 (MVP).** Formulários de catálogo não pedem dado sensível (art. 5, II) sem que a variável seja marcada `sensivel` pelo administrador. A tela do construtor de formulário avisa quando o rótulo contém termos como "CPF", "RG", "saúde", "CID", "atestado", "conta bancária" e sugere marcar.

## 3. Base legal por finalidade

Proposta de fábrica, a ser confirmada pelo controlador. Referências ao art. 7 (dados pessoais) e art. 11 (sensíveis) da LGPD; conferir o texto vigente em [planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).

| ID | Finalidade | Base legal proposta | Fase |
| --- | --- | --- | --- |
| RN-602 | Prestar o serviço de TI pedido pelo colaborador (registrar, atender, notificar) | Execução de contrato (de trabalho ou de prestação de serviço) e legítimo interesse do controlador (art. 7, V e IX) | MVP |
| RN-603 | Auditoria, registro de acesso, segurança da informação, defesa em processo | Legítimo interesse e exercício regular de direitos (art. 7, IX e VI) | MVP |
| RN-604 | Dados sensíveis em pedidos de RH ou segurança (atestado, denúncia) | Cumprimento de obrigação legal ou regulatória, ou exercício regular de direitos (art. 11, II, "a" e "d"), conforme o caso; decisão do controlador por item de catálogo | MVP |
| RN-605 | Integrações de monitoramento (alertas que citam usuários e hosts) | Legítimo interesse (art. 7, IX), com minimização: o mapeamento descarta campos não usados | MVP |
| RN-606 | Modo demonstração | Não há dado pessoal real: só fictício (P-008); misturar dado real com lote de demonstração é proibido | MVP |

**RN-607 (MVP).** O administrador registra, em **Administração > Privacidade e retenção** ([painel-de-administracao.md](../06-acessos-e-administracao/painel-de-administracao.md), RN-543), a base legal escolhida para cada finalidade; o texto aparece na política de privacidade da instalação, em `/politica-de-privacidade`, acessível sem login e linkada no rodapé (linha de base da skill, §10).

## 4. Direitos do titular

Pedidos chegam pelo item de catálogo de fábrica "Pedido de privacidade (LGPD)" no portal, pelo e-mail do encarregado ou por um agente em nome do titular. Cada pedido vira linha em `solicitacoes_titular` com `prazo_em` calculado.

**RN-608 (MVP).** Prazo padrão: confirmação de existência e acesso simplificado imediatamente, pela tela "Meus dados"; declaração completa em até 15 dias contados do pedido (art. 19 da LGPD, a conferir no texto vigente). O painel do encarregado ordena por `prazo_em`.

| Direito (art. 18) | Como o FeedSM atende | ID | Fase |
| --- | --- | --- | --- |
| Confirmação e acesso | Tela `/meus-dados` mostra perfil, papéis, grupos, registros em que a pessoa participa e acessos de terceiros ao seu dado (de `acessos_dado_pessoal`). | RN-609 | MVP |
| Correção | Telefone, página inicial e fuso pela própria pessoa; nome, cargo, departamento e gestor pelo administrador a pedido, com auditoria. Com SSO, os campos vindos do provedor são corrigidos na origem. | RN-610 | MVP |
| Portabilidade | Botão "Baixar meus dados" gera JSON com perfil, registros em que é solicitante ou beneficiário, notas públicas que escreveu ou recebeu e respostas de formulário. A consulta roda com o token do titular (RLS), nunca por parâmetro. Notas privadas não entram: são dado do controlador sobre o atendimento, não do titular, e a recusa fica justificada no pedido. | RN-611 | MVP |
| Anonimização | Procedimento da seção 6. | RN-612 | MVP |
| Eliminação | Para dados tratados com base em consentimento, eliminação. No FeedSM nenhum tratamento de fábrica usa consentimento; registros de atendimento são retidos pelo prazo (art. 16, I e II) e o pedido é atendido por anonimização, com resposta explicando o motivo e o prazo. | RN-613 | MVP |
| Informação sobre compartilhamento | A política de privacidade lista suboperadores e região (seção 9). | RN-614 | MVP |
| Revogação de consentimento e oposição | Registrados em `solicitacoes_titular` e analisados pelo encarregado. | RN-633 | MVP |

**Dado** a colaboradora Fernanda Lopes, com 12 registros como solicitante e 3 como beneficiária,
**Quando** ela clica em "Baixar meus dados" em `/meus-dados`,
**Então** recebe um JSON com os 15 registros, as notas públicas deles e suas respostas de formulário, sem nenhuma nota privada, e a ação gera uma linha `ACAO` com `acao = 'lgpd.exportar'` na auditoria.

## 5. Retenção padrão (proposta para L-003)

Os prazos abaixo são o padrão de fábrica proposto e ficam em `instalacao` (colunas `retencao_*`), editáveis pelo administrador dentro dos limites do `check`. A decisão final é do Product Owner no portão da Fase 1 (L-003).

| ID | Dado | Prazo padrão | Limites configuráveis | Ação ao vencer | Fase |
| --- | --- | --- | --- | --- | --- |
| RN-615 | Registros fechados (`tarefas` e tudo que pende dele: extensões, notas, aprovações, participantes, relógios, vínculos) | 5 anos após `fechado_em` | 1 a 20 anos | Anonimização do registro (seção 6.2); o esqueleto numérico fica para estatística | MVP |
| RN-616 | Perfis inativos | 5 anos após `desativado_em`, se não houver registro aberto ligado | 1 a 20 anos | Anonimização do titular (seção 6.1) | MVP |
| RN-617 | Anexos | Junto do registro | Igual ao registro | Objeto apagado do Storage e linha apagada na anonimização do registro | MVP |
| RN-618 | `auditoria` e `acessos_dado_pessoal` | 5 anos | 1 a 20 anos | `drop` da partição anual inteira vencida, por migração revisada; nunca `delete` | MVP |
| RN-619 | `eventos_atividade` | 2 anos | fixo no MVP | Exclusão em lote pela rotina diária | MVP |
| RN-620 | `notificacoes_app` e `fila_envios` | 180 dias | 7 a 730 dias | Exclusão em lote | MVP |
| RN-621 | `eventos_recebidos` e `entregas_webhook` | 90 dias | 7 a 730 dias | Exclusão em lote (a deduplicação só precisa da janela da origem) | MVP |
| RN-622 | `eventos_limite` e logs próprios | 24 horas e 90 dias | 7 a 730 dias para logs | Exclusão em lote | MVP |
| SD-128, SD-129 | `lembretes_enviados` e `execucoes_job` | 180 dias e 30 dias | fixo no MVP | Exclusão em lote pela rotina diária (`retencao_lgpd`; `limpeza_tecnica` para `execucoes_job`) | MVP |
| RN-623 | Dumps próprios do banco (R10, D-002) | 30 dias | não configurável pela interface | Rotação no armazenamento externo | MVP |
| RN-624 | Carrinhos sem alteração | 30 dias | fixo | Exclusão | MVP |

Regras de execução:

- A rotina de retenção roda uma vez por dia às 03:15 no fuso da instalação, pela via 2 (servidor), em lotes de 500 linhas, e grava um evento `ACAO` (`retencao.executar`) com as contagens por tabela.
- Desde a PEND-361 (spec 0021, RF-D12e), cada perfil inativo é relido sob trava antes da anonimização (a conta reativada no meio fica de fora), e a falha de um titular não desfaz a execução: ele fica adiado, com o sqlstate em `titulares_com_falha` e um evento `ACAO` `retencao.titular_falhou`.
- Registro com vínculo a registro ainda aberto (INC ligado a PRB aberto) não é anonimizado até o vínculo fechar.
- Bloqueio legal: o encarregado pode marcar um registro ou um titular com "retenção suspensa" (litígio). Implementação na Fase 2 (coluna nova em expansão); no MVP a suspensão é feita aumentando o prazo da instalação.
- Backups: o dado anonimizado some do app na hora e dos backups no fim do prazo deles (7 dias no Pro, 30 dias nos dumps próprios). A tela de anonimização diz isso, como manda a skill.

**Dado** a instalação com `retencao_registros_anos = 5` e o INC0001187 fechado em 2026-03-10,
**Quando** a rotina roda em 2031-03-11,
**Então** o INC0001187 fica com título "Registro anonimizado", descrição e notas apagadas, anexos removidos do bucket, solicitante substituído pelo perfil anonimizado, e a contagem de INCs de março de 2026 no painel continua a mesma.

## 6. Anonimização em vez de exclusão

Registros de atendimento são da empresa e sustentam indicadores, auditoria e defesa. Por isso o FeedSM não apaga o titular em cascata: `perfis.id` referencia `auth.users` com `on delete restrict` (desvio consciente da skill, que usa `on delete cascade` em apps pessoais; vira ADR).

### 6.1 Anonimizar um titular (RN-612)

Executado pela função de servidor "anonimizar titular", disparada pelo encarregado ou pela rotina de retenção, numa transação, com auditoria `ACAO` `lgpd.anonimizar_titular`:

1. Confere que não há registro aberto em que a pessoa seja responsável ou aprovadora pendente; se houver, recusa e lista os números.
2. `perfis`: `nome = 'Pessoa anonimizada 4F2A'` (sufixo com 4 caracteres do hash do id, para distinguir pessoas diferentes nos relatórios), `email = 'anonimizado+<id>@feedsm.invalid'`, `telefone`, `cargo`, `departamento`, `localidade`, `gestor_id` nulos, `vip = false`, `ativo = false`, `anonimizado_em = now()`.
3. Remove `papeis_usuario`, `membros_grupo`, `identidades_externas`, `visoes_salvas`, `carrinhos`, `delegacoes` futuras.
4. `respostas_sensiveis` dos RITMs em que é beneficiária: apagadas.
5. Supabase Auth, pelo Auth Admin API com a chave secret no servidor: e-mail trocado para o mesmo endereço inválido, fatores de MFA removidos, sessões encerradas e conta banida. O nome exato das chamadas (`updateUserById` com `ban_duration`, remoção de fatores, revogação de sessões de outro usuário) fica **a verificar** em [supabase.com/docs/reference/javascript/auth-admin-updateuserbyid](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid) antes da Fase 4.
6. O id continua o mesmo: registros, notas e auditoria seguem apontando para ele, e agora exibem "Pessoa anonimizada 4F2A".

Texto livre: o nome da pessoa pode aparecer em descrições e notas escritas por outros. O MVP não reescreve texto livre automaticamente (risco de apagar informação técnica por engano). A tela de anonimização mostra os registros onde o nome ou o e-mail aparecem (busca full text) para revisão manual pelo encarregado; ferramenta de tarja assistida na Fase 2.

**RN-626 (MVP).** A anonimização é irreversível e exige confirmação digitando o e-mail do titular, papel `administrador` e sessão `aal2`.

### 6.2 Anonimizar um registro vencido (RN-615)

Mantém `id`, `numero`, `tipo`, `estado`, `prioridade`, `categoria_id`, `servico_id`, `grupo_atribuido_id`, datas e relógios de SLA (indicadores). Troca `titulo` por "Registro anonimizado", anula `descricao`, `sistemas_afetados`, respostas e `respostas_sensiveis`; apaga notas, anexos (Storage primeiro, linha depois) e eventos; anula os textos livres das extensões (no problema, causa raiz, contorno, solução definitiva e justificativas; na mudança, justificativas, planos, lições e revisão pós-implementação, com quem revisou e quem abriu a exceção do congelamento; no incidente, as notas de resolução) e o autor dos escalonamentos (PEND-529); troca solicitante, beneficiário e responsável por um perfil técnico "Pessoa anonimizada" da instalação. A auditoria do registro não é tocada: segue seu próprio prazo (RN-618) e expira por partição.

## 7. Registro de acesso a dado pessoal (N3)

**RN-627 (MVP).** Gravam linha em `acessos_dado_pessoal` (somente inclusão, sem FK, gatilho que bloqueia `update` e `delete`, sem `delete` nem para `service_role`):

| Evento | `recurso` | Exemplo de `finalidade` |
| --- | --- | --- |
| Abrir o perfil completo de outra pessoa (telefone, gestor, histórico) | `perfil_completo` | "Atendimento do INC0004512" |
| Revelar uma resposta sensível (botão "Mostrar CPF") | `resposta_sensivel` | "Cadastro no sistema de folha, RITM0001311" |
| Exportar lista de registros com nomes | `exportacao` | "Relatório mensal de SLA" |
| Auditor ou administrador abrir registro sensível | `registro_sensivel` | "Auditoria trimestral" |
| Ler a trilha de auditoria filtrada por pessoa | `auditoria` | "Pedido LGPD 0007" |
| Relatório de pessoas (lista de usuários com contato) | `relatorio_pessoas` | "Conferência de acessos" |

**RN-628 (MVP).** Revelar resposta sensível pede a finalidade num campo obrigatório de até 200 caracteres; sem finalidade, o servidor não decifra.

**RN-629 (MVP).** O titular vê, em `/meus-dados`, quem acessou seus dados por esses caminhos nos últimos 12 meses (nome do leitor, recurso, data), exceto acessos do auditor em investigação marcada como sigilosa pelo encarregado (Fase 2).

## 8. Criptografia

**RN-625 (MVP).** Campos cifrados na aplicação, além da criptografia em repouso do provedor:

| Dado | Onde | Como |
| --- | --- | --- |
| Respostas de variáveis `sensivel` | `respostas_sensiveis.valor_cifrado`, `nonce`, `versao_chave` | AES-256-GCM no servidor (Node `crypto`), chave de 32 bytes em `FEEDSM_CHAVE_DADOS` validada por `lib/env.ts` (Zod: base64, 44 caracteres). Nunca `NEXT_PUBLIC_`. |
| Segredo de assinatura de webhook de saída | `webhooks_saida.segredo_cifrado`, `segredo_nonce`, `versao_chave` | AES-256-GCM com a chave de integrações `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` (ADR 0023), separada da chave de dados pessoais; AAD `<tabela>:<coluna>:<id>` |
| Segredo HMAC ou Basic de webhook de entrada | `origens_integracao.segredo_cifrado`, `segredo_nonce`, `versao_chave` | Igual ao anterior |
| URL do fluxo do Teams Workflows | `grupos.canal_teams_url_cifrada`, `canal_teams_url_nonce`, `canal_teams_versao_chave` | Igual ao anterior |
| Bot token e Signing Secret do Slack | `instalacoes_slack.bot_token_cifrado`, `signing_secret_cifrado`, nonces e `versao_chave` | Igual ao anterior |
| Chave de integração | `origens_integracao.hash_chave` | Não é cifra: hash SHA-256 (a chave não precisa ser recuperada) |
| Senhas | Supabase Auth | bcrypt pelo provedor; o app não guarda (P3) |

Rotação: `versao_chave` permite conviver com duas chaves (`FEEDSM_CHAVE_DADOS` e `FEEDSM_CHAVE_DADOS_ANTERIOR`); a rotina de recifragem roda depois da troca. A mesma regra vale para `FEEDSM_CHAVE_CIFRAGEM_INTEGRACOES` e `..._ANTERIOR`, com o job manual `recifrar_segredos` (ADR 0023). Supabase Vault não é usado no MVP (ADR 0023): a chave fica fora do banco, para que um dump ou uma credencial do banco vazada não revele os segredos. Em repouso, o Supabase declara criptografia do banco e do Storage pelo provedor de nuvem, **a verificar** em [supabase.com/docs/guides/security](https://supabase.com/docs/guides/security).

## 9. Transferência internacional

**RN-630 (MVP).** Cada instalação escolhe a região dos provedores no provisionamento e registra a escolha em `08-processos` e na política de privacidade.

| Provedor | Recomendação | Situação |
| --- | --- | --- |
| Supabase (banco, Auth, Storage, Realtime) | Região de São Paulo, se disponível no plano | A verificar em [supabase.com/docs/guides/platform/regions](https://supabase.com/docs/guides/platform/regions) |
| Vercel (funções) | Região de execução das funções próxima ao banco (São Paulo, se disponível) | A verificar em [vercel.com/docs/regions](https://vercel.com/docs/regions); a CDN serve de vários países por natureza |
| Provedor de e-mail (L-001) | Preferir provedor com região ou cláusulas para o Brasil | Decidido no ADR de e-mail |
| Slack e Microsoft Teams | Dados ficam no tenant da própria empresa nesses serviços | Fora do controle do FeedSM; listados como suboperadores |

**RN-631 (MVP).** Se algum provedor processar fora do Brasil, a política de privacidade da instalação informa o país e o mecanismo do art. 33 da LGPD usado (cláusulas contratuais padrão, por exemplo), conforme decisão do controlador.

**RN-632 (MVP).** Mensagens para Slack e Teams levam o mínimo: número do registro, título, estado e link. Descrição e notas não vão para o chat; a pessoa abre o link para ler.

## 10. Encarregado (DPO)

**RN-635 (MVP).** Cada instalação tem nome e e-mail do encarregado em `instalacao.dpo_nome` e `instalacao.dpo_email`, exibidos na política de privacidade e na tela "Meus dados", legíveis sem login. O checklist de go-live bloqueia a produção sem esse par preenchido.

**RN-636 (MVP).** O encarregado recebe o papel `auditor` (leitura) e acesso às telas de privacidade; a execução da anonimização exige também `administrador`. Nenhum papel novo é criado (P-013).

## 11. Incidente de segurança com dado pessoal

**RN-638 (MVP).** Suspeita de vazamento (por exemplo, nota privada exposta, R-001) abre um INC P1 sensível no grupo "Segurança da Informação", com o encarregado como observador. A comunicação à ANPD e aos titulares segue o regulamento vigente (Resolução CD/ANPD nº 15/2024, prazo a conferir em [gov.br/anpd](https://www.gov.br/anpd)); o FeedSM fornece, pela auditoria e por `acessos_dado_pessoal`, a lista de registros e titulares afetados.

## 12. Minimização nas integrações e no modo demonstração

**RN-640 (MVP).** O mapeador de webhook guarda em `eventos_recebidos.carga` a carga recebida por 90 dias para diagnóstico; campos não mapeados não são copiados para o registro.

**RN-641 (MVP).** Webhooks de saída enviam só os campos escolhidos pelo administrador na configuração, nunca nota privada, resposta sensível ou e-mail de terceiros que não sejam solicitante ou responsável.

**RN-642 (MVP).** Lotes de demonstração usam nomes e e-mails fictícios em domínio reservado (`@exemplo.feedsm.invalid`); a carga recusa e-mail de domínio que conste em `instalacao.dominios_sso` (o domínio real da empresa).

## 13. Critérios de aceite

**Dado** Ricardo Mendes, desligado há 5 anos e 2 dias, sem registro aberto,
**Quando** a rotina de retenção roda,
**Então** o perfil passa a "Pessoa anonimizada 7C1D", o e-mail no Auth vira `anonimizado+<id>@feedsm.invalid`, a conta fica banida, e os 48 INCs antigos dele continuam na contagem do painel com o solicitante anonimizado.

**Dado** o RITM0001311 com a variável sensível "CPF do colaborador",
**Quando** a agente Júlia Castro clica em "Mostrar CPF" sem preencher a finalidade,
**Então** o servidor não decifra; quando ela informa "Cadastro na folha", o valor aparece e `acessos_dado_pessoal` ganha uma linha com `recurso = 'resposta_sensivel'`.

**Dado** a partição `auditoria_2026` e `retencao_auditoria_anos = 5`,
**Quando** chega 2032-01-01,
**Então** a rotina sinaliza a partição como vencida e a remoção acontece por migração revisada com `drop table public.auditoria_2026`, sem nenhum `delete` na trilha.

**Dado** um titular que pede eliminação dos seus dados,
**Quando** o encarregado atende o pedido,
**Então** o titular é anonimizado (não eliminado), a resposta registrada em `solicitacoes_titular.justificativa` cita a retenção legal dos registros de atendimento, e o prazo de 15 dias é respeitado.
