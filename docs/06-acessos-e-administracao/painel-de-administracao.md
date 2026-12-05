# Painel de administração

Este documento descreve cada tela da área `/administracao` do FeedSM: o que ela mostra, os campos e parâmetros que grava, quem pode abrir, a rota e as validações. Atende o RF-320 e os RF-321 a RF-356 de [../02-requisitos/requisitos-funcionais.md](../02-requisitos/requisitos-funcionais.md). Regras na faixa RN-532 a RN-544. As tabelas citadas estão em [../05-dados/modelo-de-dados.md](../05-dados/modelo-de-dados.md); papéis e login em [autenticacao-e-papeis.md](autenticacao-e-papeis.md); grupos em [grupos-e-times.md](grupos-e-times.md). Rotas seguem a skill: português, kebab-case, coleções no plural, sem query string para navegação.

## 1. Regras transversais

**RN-532 (MVP). Quem entra.** Toda rota `/administracao/*` exige o papel `administrador`, conferido no servidor em cada página e em cada Server Action, não só no menu (CTRL-028). Sem o papel, a resposta é 404 e a tentativa vai para a auditoria (RF-320). Exceções:

| Papel | O que vê em `/administracao` |
| --- | --- |
| `administrador` | Tudo, menos conteúdo de registros sensíveis e notas privadas (RN-525). |
| `auditor` | Só "Auditoria" e "Privacidade e retenção", em leitura (RF-320 e RF-352). |
| `coordenador` | Nada aqui. Gere membros e limites de WIP (RF-351) dos grupos que coordena pela tela do grupo em `/grupos/<id>` (RN-522). |
| `gestor_de_mudancas` | Nada aqui. O CAB padrão e as janelas de mudança ficam em `/mudancas/configuracao` (dependência de RN-250 a RN-299). |
| `solicitante`, `agente` | 404. |

**RN-533 (MVP). Como se grava.** Toda gravação: (a) valida a entrada com Zod no servidor; (b) usa controle de concorrência otimista pela coluna `atualizado_em` onde ela existe, ou por um hash do conteúdo carregado nas tabelas sem essa coluna (ex.: `matriz_prioridade`) (se mudou desde a abertura, mostra "Outra pessoa alterou esta configuração às 14:32. Recarregue para ver a versão atual."); (c) gera linha em `auditoria` com valores antes e depois, sem segredos (o esquema tem gatilho de auditoria em todas as tabelas de configuração desta área, entre elas `instalacao`, `parametros`, `grupos`, `membros_grupo`, `acessos_grupo_tipo`, `grupos_acesso_sensivel`, `portais`, `itens_catalogo`, `niveis_aprovacao`, `regras_aprovacao`, `definicoes_sla`, `calendarios`, `feriados`, `matriz_prioridade`, `regras_notificacao`, `codigos_resolucao`, `origens_integracao` e `webhooks_saida`; segredos ficam de fora da cópia); (d) exige reautenticação nos últimos 10 minutos (senha ou MFA) nas ações marcadas com **[reautenticar]** abaixo (CTRL-028). Configuração não é apagada quando já foi usada por algum registro: é desativada.

## 2. Mapa das telas

| Tela | Rota | RF | Regra | Fase |
| --- | --- | --- | --- | --- |
| Início e checklist de go-live | `/administracao`, `/administracao/checklist-de-go-live` | RF-320, RF-353 | RN-544 | MVP |
| Usuários | `/administracao/usuarios`, `/administracao/usuarios/convidar`, `/administracao/usuarios/importar`, `/administracao/usuarios/<id>` | RF-321 a RF-324, RF-349 | RN-534 | MVP |
| Grupos | `/administracao/grupos`, `/administracao/grupos/novo`, `/administracao/grupos/<id>` | RF-325 a RF-327, RF-330 | RN-535 | MVP |
| Papéis | `/administracao/papeis` | RF-328, RF-329 | RN-535 | MVP (papéis personalizados: Fase 3, RF-355) |
| Portais e identidade visual | `/administracao/portais`, `/administracao/portais/<slug>`, `/administracao/portais/<slug>/identidade-visual` | RF-335 | RN-536 | MVP |
| Catálogo e formulários | `/administracao/catalogo`, `/administracao/catalogo/categorias`, `/administracao/catalogo/itens/<id>`, `/administracao/catalogo/itens/<id>/formulario`, `/administracao/catalogo/itens/<id>/aprovacoes` | RF-331, RF-332, RF-334 | RN-537 | MVP |
| Modelos de tarefas | `/administracao/modelos-de-tarefas`, `/administracao/modelos-de-tarefas/<id>` | RF-333 | RN-537 | MVP |
| SLA e calendários | `/administracao/sla`, `/administracao/sla/<id>`, `/administracao/calendarios`, `/administracao/calendarios/<id>` | RF-337 | RN-538 | MVP |
| Categorias e serviços | `/administracao/categorias`, `/administracao/servicos` | RF-338 | RN-539 | MVP |
| Prioridade | `/administracao/prioridade` | RF-350 | RN-539 | MVP |
| Estados e motivos de espera | `/administracao/estados-e-motivos` | RF-339 | RN-539 | MVP |
| Kanban (visões globais; o coordenador configura o próprio grupo em `/kanban/visoes`) | `/administracao/kanban` | RF-351 | RN-539, RN-717 | MVP |
| Regras de notificação | `/administracao/notificacoes/regras` | RF-340 | RN-540 | MVP |
| Modelos de mensagem | `/administracao/notificacoes/modelos` | RF-340 | RN-540 | MVP |
| Integrações de entrada e saída | `/administracao/integracoes`, `/administracao/integracoes/entrada/nova`, `/administracao/integracoes/entrada/<id>` (teste de payload em aba e token exibido uma vez em diálogo, sem rota própria), `/administracao/integracoes/saida/<id>`, `/administracao/integracoes/canais` | RF-341 | RN-541 | MVP |
| Chaves de API | `/administracao/chaves-de-api`, `/administracao/chaves-de-api/nova` | RF-342 | RN-541 | MVP |
| Autenticação | `/administracao/autenticacao` | RF-345 a RF-347, RF-356 | RN-542 | MVP (SAML: Fase 2) |
| Auditoria | `/administracao/auditoria` | RF-343 | RN-544 | MVP |
| Marca da instalação | `/administracao/marca` | RF-336 | RN-544 | MVP |
| Parâmetros gerais | `/administracao/parametros` | RF-344 | RN-544 | MVP |
| Modo demonstração | `/administracao/modo-demonstracao` | RF-400, RF-401 | RN-544 | MVP |
| Privacidade e retenção | `/administracao/privacidade-e-retencao` | RF-352 | RN-543 | MVP |
| Exportar e importar configuração | `/administracao/configuracao/exportar` | RF-354 | não se aplica | Fase 2 |

O RF-320 chama a seção de "Dados e LGPD"; este documento usa "Privacidade e retenção" (título já citado em [../05-dados/retencao-e-lgpd.md](../05-dados/retencao-e-lgpd.md), RN-607). Os dois nomes se referem à mesma tela.

## 3. Telas

### 3.1 Usuários (RN-534, MVP)

**RN-534.** Usuário nunca é apagado pela interface; desativar preserva o histórico, e excluir dados pessoais segue a anonimização de RN-600 a RN-649.

| Campo | Tabela e coluna | Validação |
| --- | --- | --- |
| Nome | `perfis.nome` | 1 a 120 caracteres |
| E-mail | `perfis.email` e `auth.users.email` | Único, sem diferenciar maiúsculas; troca exige confirmação no novo endereço |
| Telefone, cargo, departamento, localidade | `perfis.*` | Opcionais; limites do esquema |
| Gestor | `perfis.gestor_id` | Usuário ativo; não pode ser a própria pessoa nem criar ciclo |
| VIP | `perfis.vip` | Sim ou não; destaca o solicitante na fila |
| Fuso | `perfis.fuso` | Lista IANA; vazio usa o fuso da instalação |
| Papéis | `papeis_usuario` | RN-515 a RN-518 (auditor não combina com papéis de escrita; último administrador protegido) |
| Grupos | `membros_grupo` | Lista de grupos ativos; marca de coordenador por grupo |

Ações da tela de um usuário (`/administracao/usuarios/<id>`): "Reenviar convite", "Desativar acesso" (RN-511), "Reativar", "Encerrar sessões" (RF-349; método **a verificar**, ver RN-510), "Redefinir MFA" **[reautenticar]**, "Ver auditoria deste usuário". A lista em `/administracao/usuarios` filtra por nome, e-mail, papel, grupo, estado (ativo, desativado, convidado, anonimizado) e origem (`manual`, `convite`, `csv`, `sso_jit`, `seed`).

Importação CSV (`/administracao/usuarios/importar`, RF-323): colunas `nome;email;cargo;departamento;localidade;email_gestor;grupos;papeis`, separador ponto e vírgula, UTF-8, até 2.000 linhas por arquivo (RF-323, RN-513, P-047), modo "criar novos" ou "criar e atualizar", sem envio de e-mail sem confirmação explícita. A tela mostra a prévia com erros por linha ("Linha 14: e-mail já cadastrado") antes de confirmar; nada é gravado enquanto houver erro, a menos que a pessoa escolha "Importar só as linhas válidas".

### 3.2 Grupos e papéis (RN-535, MVP)

**RN-535.** As telas de grupos e papéis gravam o que [grupos-e-times.md](grupos-e-times.md) define; a tela de papéis do MVP é uma matriz de consulta, não um editor.

Grupo (`/administracao/grupos/<id>`):

| Campo | Coluna | Validação |
| --- | --- | --- |
| Nome | `grupos.nome` | Único (RN-520) |
| Finalidade | `grupos.finalidade` | `atendimento`, `aprovacao`, `cab`; não muda depois que o grupo tem registros ou aprovações |
| Descrição e e-mail do grupo | `grupos.descricao`, `grupos.email` | Opcionais |
| Grupo pai | `grupos.pai_id` | Um nível só (RN-523) |
| Visível ao grupo pai | `grupos.visivel_para_grupo_pai` | Só com pai preenchido |
| Restrito | `grupos.restrito` | Ligar pede confirmação "Este grupo passará a atender registros sensíveis" |
| Atribuição | `grupos.atribuicao` | `manual` no MVP; `rodizio` habilitado na Fase 2 |
| Membros | `membros_grupo` | Coordenador e `recebe_rodizio` por membro |
| Nível por tipo | `acessos_grupo_tipo` | Tipo do glossário e nível `nenhum`, `ler_atribuidos`, `atender_atribuidos` (padrão sem linha) ou `ler_todos` (RF-327, RN-524) |
| Calendário e SLA padrão | `grupos.calendario_id`, `grupos.definicao_sla_padrao_id` | Opcionais; valem quando o item ou a regra não define outro |
| Canal de chat do grupo | `grupos.canal_chat`, `grupos.canal_slack_id`, `grupos.canal_teams_url_cifrada` | `slack` exige o id do canal; `teams` exige a URL, guardada cifrada (`canal_teams_url_cifrada`, com `canal_teams_url_nonce` e `canal_teams_versao_chave`, ADR 0023) e nunca devolvida à tela. O bot token e o signing secret do Slack ficam cifrados em `instalacoes_slack`, um por instalação, nunca por grupo |

Papéis (`/administracao/papeis`): matriz somente leitura com as linhas de funcionalidade e as colunas dos seis papéis de fábrica (a mesma de [autenticacao-e-papeis.md](autenticacao-e-papeis.md), seção da matriz), mais a contagem de pessoas por papel com link para a lista filtrada. Exportar a matriz em CSV.

### 3.3 Portais e identidade visual (RN-536, MVP)

**RN-536.** Cada portal tem endereço próprio `/portais/<slug>` (rota do RF-001 a RF-003), público-alvo e identidade visual que herda a marca da instalação campo a campo quando vazio. Só um portal é o padrão (`/portais` leva a ele).

| Campo | Coluna | Validação |
| --- | --- | --- |
| Nome, descrição | `portais.nome`, `portais.descricao` | 1 a 120; até 500 |
| Slug | `portais.slug` | kebab-case sem acento, até 60, único; mudar o slug cria redirecionamento permanente (301) do antigo, guardado em `slugs_antigos_portal` por gatilho (RF-335, ADR 0026) |
| Público (sem login) | `portais.publico` | Ligar exige confirmação e mostra quais itens ficam visíveis sem login (só itens com `publico_anonimo`) |
| Ativo, padrão | `portais.ativo`, `portais.padrao` | Desativar o padrão exige escolher outro |
| Público-alvo | `publico_portal` | Grupos; vazio significa todo usuário logado |
| Logo, capa | `portais.logo_caminho`, `portais.imagem_capa_caminho` | PNG, JPEG ou SVG sanitizado; logo até 512 KB, capa até 2 MB; bucket próprio `marca` com leitura pública só para arquivos de marca (RF-336; exceção à regra de Storage privado da skill); SVG só é gravado pelo servidor depois de sanitizado; SVG com script embutido é recusado ([../05-dados/politicas-rls.md](../05-dados/politicas-rls.md), seção 10.2) |
| Cores | `portais.cor_primaria`, `portais.cor_secundaria` | `#RRGGBB`; a tela recusa contraste do texto sobre a cor primária abaixo de 4,5:1 (WCAG AA) |
| Boas-vindas | `portais.texto_boas_vindas` | Até 1.000 caracteres, Markdown restrito (negrito, itálico, link) |

A identidade visual tem pré-visualização ao lado do formulário, em claro e escuro, com um item de catálogo de exemplo. Exemplo: portal "RH" (`/portais/rh`), cor `#2E7D32`, público-alvo "Todos os colaboradores", itens de admissão e férias; portal "Fornecedores" (`/portais/fornecedores`) fica para a Fase 2, com usuários externos (L-004).

### 3.4 Catálogo, formulários e modelos de tarefas (RN-537, MVP)

**RN-537.** Formulário publicado é imutável: cada publicação cria uma linha em `versoes_formulario` e os RITMs guardam a versão com que foram abertos. Editar um item publicado trabalha num rascunho até "Publicar nova versão".

Item (`/administracao/catalogo/itens/<id>`): nome, descrição curta e longa, categoria (por portal), imagem, `publicado`, `publico_anonimo` (só se o portal for público e o item não for sensível; `ck_itens_catalogo_anonimo`), `sensivel` com `grupo_restrito_id` obrigatório, `grupo_padrao_id`, `modelo_tarefas_id`, portais onde aparece (`itens_catalogo_portais`), grupos que veem e solicitam (`acessos_item_catalogo`).

Aprovações (`.../aprovacoes`): níveis em série, regras de cada nível (gestor do beneficiário, grupo de aprovação, pessoa) e modo do conjunto (todos ou qualquer um; o modo maioria fica para a Fase 2, P-048), conforme RN-401 a RN-405, e condição opcional por resposta (ex.: só se `valor_estimado > 3000`). Grava em `niveis_aprovacao` (nível, modo, prazo) e `regras_aprovacao` (tipo de aprovador e o grupo ou a pessoa); o aprovador substituto fica em `itens_catalogo.aprovador_substituto_id`.

Editor de formulário (`.../formulario`): lista ordenável de variáveis com `nome_tecnico` (`^[a-z][a-z0-9_]{0,59}$`, único no item), rótulo, ajuda, tipo (`texto`, `texto_longo`, `numero`, `data`, `data_hora`, `escolha_unica`, `escolha_multipla`, `sim_nao`, `usuario`, `grupo`, `email`, `anexo`), obrigatória, sensível (resposta cifrada, RN-625), opções, validação e condição de visibilidade. Botão "Pré-visualizar como solicitante". Exemplo de condição:

```json
{ "variavel": "tipo_equipamento", "operador": "igual", "valor": "notebook" }
```

Modelo de tarefas (`/administracao/modelos-de-tarefas/<id>`): etapas com ordem (1 a 50), título, descrição, grupo (`etapas_modelo_tarefas.grupo_id`), condição opcional sobre as respostas e prazo em minutos. Etapas com a mesma ordem rodam em paralelo; a seguinte só nasce quando todas da ordem anterior terminam (regra de RN-100 a RN-149). A tela recusa grupo de aprovação ou CAB como grupo de etapa, e grupo não restrito em modelo usado por item sensível.

### 3.5 SLA e calendários (RN-538, MVP)

**RN-538.** Toda definição de SLA aponta para um calendário; mudar uma definição vale para relógios iniciados depois da gravação, nunca retroativamente (regra de RN-300 a RN-349).

| Campo | Coluna | Validação |
| --- | --- | --- |
| Nome | `definicoes_sla.nome` | 1 a 120 |
| Tipo de registro e nível | `tipo_registro`, `nivel` | Tipos do glossário; `pedido` ou `tarefa` |
| Métrica | `metrica` | `resposta` ou `resolucao` |
| Prioridade ou item | `prioridade`, `item_catalogo_id` | Ao menos um quando houver mais de uma definição para o mesmo tipo e métrica |
| Duração | `duracao_minutos` | 1 a 525.600; a tela aceita "4 h", "2 dias úteis" e converte |
| Calendário | `calendario_id` | Ativo |
| Estados que pausam | `estados_pausa` | Estados não terminais do tipo |
| Alertas | `alerta_percentuais` | Crescentes, entre 1 e 99 |
| Escalonamentos | `regras_escalonamento` | Percentual 1 a 200 e ação da lista do esquema |

Calendário (`/administracao/calendarios/<id>`): nome, fuso, 24x7, faixas de expediente por dia da semana (permite duas faixas, ex.: 08:00 a 12:00 e 13:00 a 18:00) e feriados. Importação de feriados por CSV (`data;nome`) com pré-visualização antes de gravar (RF-337); sem chamada a serviço externo no MVP. Exemplo: "Comercial SP" (seg a sex, 08:00 a 18:00, feriados de São Paulo) e "Plantão 24x7" para P1.

### 3.6 Categorias, serviços, prioridade, estados, motivos e kanban (RN-539, MVP)

**RN-539.** Listas de domínio de processo (estados, motivos de espera, impacto, urgência, prioridade) têm códigos fixos de fábrica; o administrador muda rótulos, ativação e efeitos, nunca os códigos.

| Tela | O que se edita | Restrições |
| --- | --- | --- |
| Categorias (`/administracao/categorias`) | Árvore por tipo (`categorias_registro`), até 3 níveis | Categoria usada é desativada, não apagada |
| Serviços (`/administracao/servicos`) | Nome, descrição, criticidade, grupo de suporte | Nome único |
| Prioridade (`/administracao/prioridade`) | Matriz 3x3 impacto por urgência (`matriz_prioridade`) | Toda célula preenchida; mudança vale para registros novos |
| Estados e motivos (`/administracao/estados-e-motivos`) | Rótulo de exibição do estado por tipo; rótulo, ativação e `pausa_sla` dos motivos de espera | Códigos do glossário não mudam; `outro` exige texto livre no registro |
| Códigos de resolução e motivos de cancelamento (`/administracao/estados-e-motivos`, RF-339) | Rótulo, ativação e ordem em `codigos_resolucao` e `motivos_cancelamento`; códigos novos podem ser criados | Códigos de sistema (`de_sistema`, como `sem_retorno_do_usuario`, `resolvido_pela_origem` e `duplicado`) não são desativados nem mudam de código; código usado é desativado, não apagado |
| Kanban (`/administracao/kanban`) | Visões globais: mapeamento das colunas normalizadas (RN-701), janela dos estados terminais por tipo (RN-704) e padrões de fábrica de raia e colunas; limites de WIP de qualquer grupo (`limites_wip`). O coordenador ajusta WIP, raia padrão e colunas exibidas dos grupos que coordena pela tela do kanban, em `/kanban/visoes` (RN-717) | WIP: inteiro de 1 a 999 ou vazio; janela: 1 a 90 dias |

### 3.7 Notificações e modelos de mensagem (RN-540, MVP)

**RN-540.** Nenhuma regra de notificação dispara em nota privada (o evento não existe em `regras_notificacao.evento`), e nenhum modelo de mensagem tem variável que leia nota privada.

Regra (`/administracao/notificacoes/regras`): nome, tipo de registro (opcional), evento (`criado`, `estado_alterado`, `atribuido`, `nota_publica`, `aprovacao_solicitada`, `aprovacao_decidida`, `sla_alerta`, `sla_violado`), destinatários (`solicitante`, `beneficiario`, `responsavel`, `grupo_atribuido`, `coordenador`, `aprovador`, `observador`), canais (`email`, `slack`, `teams`, `app`) e modelo.

Modelo (`/administracao/notificacoes/modelos`): código, canal, assunto, corpo com variáveis entre chaves duplas de uma allowlist (`{{registro.numero}}`, `{{registro.titulo}}`, `{{registro.estado}}`, `{{solicitante.nome}}`, `{{nota_publica.texto}}`, `{{link}}`). Variável fora da allowlist é recusada ao salvar. Botão "Enviar teste para mim" com um registro de exemplo. Exemplo de assunto: `[{{registro.numero}}] Seu pedido foi atualizado: {{registro.estado}}`. Detalhes em RN-450 a RN-499.

### 3.8 Integrações e chaves de API (RN-541, MVP)

**RN-541.** O segredo de uma chave de API ou de um webhook de saída aparece uma única vez, na criação; o painel mostra só o prefixo. Criar chave, conceder `notas_privadas:ler` e criar ou alterar webhook de saída são **[reautenticar]** e geram alerta de segurança (CTRL-028, CTRL-032).

Integração de entrada (`/administracao/integracoes/entrada/<id>`): tipo (`origens_integracao.tipo`: `api_rest`, `webhook_generico`, `alertmanager`, `grafana`, `email` e `chat`, este para a origem das ações pelo Slack da ADR 0025, com escopo `chat:acoes`; Slack e Teams como canal de saída não são origem de entrada), grupo e solicitante padrão, janela de deduplicação (1 a 10.080 minutos), resolução automática, IPs permitidos (CIDR), mapeamento (`mapeamentos_integracao`) com predefinição e regras. Botão **"Testar payload"**: cola-se um JSON, a tela mostra o registro que seria criado sem gravar nada. Exemplo com predefinição `alertmanager`:

```json
{
  "status": "firing",
  "alerts": [{
    "labels": { "alertname": "LinkWANCaido", "severity": "critical", "site": "joinville" },
    "annotations": { "summary": "Link WAN da unidade Joinville sem resposta" },
    "fingerprint": "8f3c2a91d0b4e7aa"
  }]
}
```

Resultado da prévia: "Criaria incidente: título 'Link WAN da unidade Joinville sem resposta', grupo Monitoramento e NOC, impacto alto, urgência alta, prioridade P1, chave de deduplicação 8f3c2a91d0b4e7aa." Os mapeamentos e formatos são de [../07-integracoes/entrada-api-webhooks-email.md](../07-integracoes/entrada-api-webhooks-email.md).

Webhook de saída (`/administracao/integracoes/saida/<id>`): nome, URL `https://`, eventos, tipos de registro, segredo de assinatura gerado pelo servidor e guardado cifrado (`webhooks_saida.segredo_cifrado`), histórico das últimas entregas (`entregas_webhook`) com código de resposta e "Reenviar". Botão "Enviar evento de teste".

Chave de API (`/administracao/chaves-de-api/nova`): nome, responsável humano, escopos da allowlist de 07-integracoes (`incidentes:ler`, `incidentes:escrever`, `notas_publicas:escrever`, `notas_privadas:ler`, `requisicoes:ler`, `requisicoes:escrever`, `registros:status` e outros), grupos alcançados, validade (padrão 365 dias, máximo 730), IPs. A lista mostra prefixo, último uso, validade e "Revogar" (efeito imediato).

### 3.9 Autenticação (RN-542, MVP)

**RN-542.** O painel liga e desliga métodos de login que já estejam configurados no Supabase Auth; ele não cadastra credenciais de provedor (ID e segredo do cliente OAuth, metadados SAML), que ficam no painel do Supabase ou no `supabase sso` da CLI. Toda mudança aqui é **[reautenticar]**.

| Campo | Coluna | Validação |
| --- | --- | --- |
| E-mail e senha | `instalacao.login_senha_ativo` | Não pode ser desligado se nenhum SSO estiver ativo e testado |
| Google, Microsoft Entra ID | `login_google_ativo`, `login_microsoft_ativo` | Botão "Testar login" obrigatório antes de ligar |
| SAML | `login_saml_ativo` | Fase 2 (RN-503) |
| Domínios do SSO | `dominios_sso` | Domínios como `metalurgicaexemplo.com.br` |
| Provisionamento automático | `provisionamento_jit` | Só com domínios preenchidos (RN-513) |
| Convites | `convites_ativos` | Sim ou não |
| MFA obrigatório por papel | `mfa_obrigatorio_papeis` | Vazio de fábrica (RN-504); aviso persistente enquanto `administrador` não estiver na lista. Incluir um papel pede confirmação e lista quantas pessoas desse papel ainda não têm fator cadastrado, porque elas deixam de ver dados até cadastrar |

A tela mostra, só para leitura, o que precisa ser feito fora do app: hook de token configurado (RN-507), cadastro aberto desligado (RN-514), validade de sessão (RN-510).

### 3.10 Privacidade e retenção (RN-543, MVP)

**RN-543.** A tela concentra o que [../05-dados/retencao-e-lgpd.md](../05-dados/retencao-e-lgpd.md) deixa configurável. Leitura para o `auditor`; edição só para o `administrador`, com **[reautenticar]** em exportação de dados e anonimização.

| Bloco | Campos | Coluna ou destino |
| --- | --- | --- |
| Encarregado (DPO) | Nome, e-mail | `instalacao.dpo_nome`, `instalacao.dpo_email` |
| Bases legais | Texto por finalidade (RN-607) | Publicado em `/politica-de-privacidade` |
| Prazos de retenção | Registros (anos), auditoria (anos), logs de integração (dias), notificações (dias) | `instalacao.retencao_*`, faixas do esquema |
| Pedidos de titular | Lista de `solicitacoes_titular` com prazo e estado; ações "Exportar dados do titular", "Anonimizar" | RN-600 a RN-649 |
| Registro de acesso | Consulta a `acessos_dado_pessoal` por pessoa e período | Somente leitura |
| Próxima limpeza | Data da próxima execução da rotina diária (03:15) e prévia de quantos registros sairão | Calculado |

### 3.11 Auditoria, marca, parâmetros, modo demonstração e checklist (RN-544, MVP)

**RN-544.** Estas telas completam a configuração da instalação; a auditoria é somente leitura para todos, inclusive o administrador.

- **Auditoria (`/administracao/auditoria`).** Filtros por período (padrão: últimos 7 dias), ator, tipo de ator (`usuario`, `integracao`, `sistema`), tabela, ação e registro (`INC0004512`). Exporta CSV de até 50.000 linhas por vez **[reautenticar]**. Mostra antes e depois lado a lado.
- **Marca (`/administracao/marca`).** `instalacao.nome_empresa`, `nome_exibido`, logo, favicon, cor primária e secundária (mesmas validações de 3.3), remetente de e-mail (`remetente_email_nome`). O domínio do remetente é configurado no provedor de e-mail, fora do app.
- **Parâmetros (`/administracao/parametros`).** Lista de `parametros` com descrição e validação por chave: `incidente_dias_confirmacao` (1 a 30), `anexo_tamanho_maximo_mb` (1 a 25; P-015 e RF-344), `anexo_tipos_permitidos` (lista de tipos MIME), `itens_por_pagina` (10 a 100). Também `carrinho_validade_dias` (padrão 30) e `nota_janela_edicao_minutos` (padrão 15), do RF-344. O grupo padrão de atendimento e o CAB padrão ficam em `instalacao` (`grupo_padrao_atendimento_id`, `grupo_cab_padrao_id`), porque são chaves estrangeiras. Chave nova só por migração; a tela não cria chaves.
- **Modo demonstração (`/administracao/modo-demonstracao`).** Conforme RF-400 e RF-401 e RN-650 a RN-699: com `FEEDSM_PERMITE_DEMO` ausente, mostra "Modo demonstração indisponível nesta instalação"; com a variável ligada, lista lotes (`lotes_demo`) com estado e totais, e ações "Carregar lote" e "Remover lote" (remoção permitida mesmo com a variável desligada).
- **Checklist de go-live (`/administracao/checklist-de-go-live`).** Itens do RF-353. Automáticos: MFA obrigatório para `administrador`, nenhum lote de demonstração, `instalacao.bootstrap_concluido_em` preenchido, retenção definida, política de privacidade publicada, nenhuma chave de API sem validade. Manuais (nome e data): plano Pro ou dump agendado e testado, restauração ensaiada, domínio de e-mail verificado, hook de token configurado.

## 4. Critérios de aceite

**Dado** Carlos Lima com papel `agente`,
**Quando** ele acessa `/administracao/chaves-de-api`,
**Então** recebe 404 e a auditoria registra a tentativa com rota e horário.

**Dado** Vera Antunes com papel `auditor`,
**Quando** abre `/administracao`,
**Então** o menu mostra só "Auditoria" e "Privacidade e retenção", ambos sem botões de gravação.

**Dado** Rafael Nunes, administrador, que entrou há 40 minutos,
**Quando** ele clica em "Criar chave" com o escopo `notas_privadas:ler`,
**Então** o sistema pede senha ou código MFA antes de gravar; depois de gravada, a chave aparece uma única vez e o responsável técnico recebe o alerta de segurança.

**Dado** o item "Notebook padrão" com formulário publicado na versão 3 e o RITM0001311 aberto nessa versão,
**Quando** Rafael publica a versão 4 com uma pergunta nova obrigatória,
**Então** o RITM0001311 continua exibindo as respostas e rótulos da versão 3 e novos pedidos usam a versão 4.

**Dado** a integração "Alertmanager produção" com predefinição `alertmanager`,
**Quando** Rafael cola o payload de exemplo e clica em "Testar payload",
**Então** a tela mostra o incidente que seria criado e nenhuma linha é gravada em `tarefas` ou `eventos_recebidos`.

**Dado** a cor primária `#F2F2F2` digitada para o portal "RH",
**Quando** Rafael tenta salvar,
**Então** a tela recusa com "Contraste insuficiente com o texto branco (1,1:1). Use uma cor com contraste de pelo menos 4,5:1."

**Dado** os administradores Rafael Nunes e Marina Souza editando a definição "INC P1 resolução" ao mesmo tempo,
**Quando** Marina salva depois de Rafael,
**Então** a gravação dela é recusada com a mensagem de concorrência e nada é sobrescrito.

**Dado** só o login por e-mail e senha ativo,
**Quando** Rafael tenta desligá-lo,
**Então** a ação é recusada com "Ative e teste um login por SSO antes de desligar e-mail e senha."
