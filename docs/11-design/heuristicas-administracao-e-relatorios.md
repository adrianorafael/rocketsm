# Heurísticas aplicadas nas telas de administração e relatórios (etapa 3B-3b)

Este documento mostra como as telas das páginas `07 Administração` (TELA-200 a TELA-247) e `08 Relatórios` (TELA-250 a TELA-253) atendem as dez heurísticas de Nielsen e quais princípios de Gestalt organizam cada composição. Os identificadores, as rotas e os nós do Figma estão em `telas-administracao-e-relatorios.md`.

Abreviações: H1 a H10 são as heurísticas de Nielsen, na ordem usual.

| Sigla | Heurística |
|---|---|
| H1 | Visibilidade do estado do sistema |
| H2 | Correspondência entre o sistema e o mundo real |
| H3 | Controle e liberdade de quem usa |
| H4 | Consistência e padrões |
| H5 | Prevenção de erros |
| H6 | Reconhecer em vez de lembrar |
| H7 | Flexibilidade e eficiência de uso |
| H8 | Estética e desenho minimalista |
| H9 | Ajudar a reconhecer, diagnosticar e corrigir erros |
| H10 | Ajuda e documentação |

## 1. As dez heurísticas, com as decisões que valem para todas as telas

| Heurística | Decisão comum | Onde se vê |
|---|---|---|
| H1 | Toda situação de configuração aparece em selo com ícone e texto (Ativa, Desativada por falhas, Expira em 14 dias). O item atual da subnavegação fica marcado. Listas dizem quantos itens há. Painéis dizem a hora da última atualização. | TELA-200, 226, 232, 240, 251 |
| H2 | Vocabulário do ITIL 4 em português e de quem administra: origem, predefinição, chave, escopo, titular, expediente, feriado. Prazos com unidade (`8 h úteis`). Datas em 05/12/2026 e horas em 24 h. Nomes técnicos só onde a API usa, em fonte mono. | Todas |
| H3 | Catálogo e formulário são editados em rascunho e só valem ao publicar. Matriz de prioridade e modelos têm versão. Há "Restaurar de fábrica" nos rótulos e nos modelos de mensagem. Diálogos fecham com `Esc` e com botão, menos o do segredo, que pede a confirmação de cópia. | TELA-210, 211, 221, 222, 225, 229 |
| H4 | Toda página da administração tem a mesma moldura: subnavegação, título com uma frase, ação primária à direita, cartões por assunto. Listas usam a mesma tabela; detalhes usam cartões e coluna lateral de consequências. Token de origem e chave de API usam o mesmo diálogo. | Todas |
| H5 | O que não tem volta pede confirmação com o efeito escrito: encerrar sessões, tornar portal público, anonimizar, apagar lote. O que tranca pessoas para fora é recusado: desligar senha sem SSO testado. O que não se recupera é exibido uma vez, com confirmação de cópia. O teste de payload não grava. | TELA-203, 215, 228, 229, 233, 234, 236, 238 |
| H6 | A coluna lateral de cada formulário diz o efeito da alteração e quem usa aquilo. A matriz de permissões e a matriz de prioridade ficam inteiras à vista. Variáveis disponíveis aparecem ao lado do editor. | TELA-208, 219, 220, 221, 225 |
| H7 | Predefinições de integração, importação por CSV (usuários e feriados), atalhos no painel, reordenação por teclado e, nos painéis, cada número como link para a lista filtrada. | TELA-200, 205, 220, 227, 251 |
| H8 | Uma ação primária por tela. Cartões curtos por assunto em vez de formulário único. Nos gráficos, um tom por série, sem grade pesada, com rótulo direto só onde ajuda. | Todas |
| H9 | Erro de campo fica no campo, com ícone e texto, e diz como corrigir (contraste, JSON, endereço interno, e-mail repetido, condição). Erro de carga mantém filtros e oferece tentar de novo. Limites de exportação dizem o número e o que fazer. | Estados das TELA-202, 204, 211, 216, 228, 231, 251, 253 |
| H10 | Legendas de uma linha em cada campo que tem regra. Estados vazios explicam para que serve a tela e dão o primeiro passo. O checklist de go-live funciona como guia de implantação. | TELA-201, 226, 237 |

## 2. Tela a tela

Cada tela lista as heurísticas que mais pesam nela; as decisões comuns da seção 1 valem para todas.

### TELA-200 Painel de administração

| Heurística | Como a tela atende |
|---|---|
| H1 | Versão instalada, aviso de MFA e contagem do que falta configurar ficam na primeira dobra. |
| H6 | "Falta configurar" lista as pendências com link, sem pedir que o administrador lembre do checklist. |
| H7 | Atalhos para as três tarefas mais comuns: convidar usuário, novo item de catálogo, nova origem de integração. |
| H8 | Quatro indicadores, dois cartões e uma linha de atalhos. O auditor vê uma versão reduzida. |

Gestalt: Proximidade separa indicadores, pendências e alterações recentes. Semelhança: todo indicador usa o mesmo cartão.

### TELA-201 Checklist de go-live

| Heurística | Como a tela atende |
|---|---|
| H1 | Cada item mostra a situação com ícone e texto, e o topo soma quantos estão concluídos. |
| H5 | Declarar produção fica bloqueado enquanto houver pendência, com o motivo escrito. |
| H10 | Cada item traz uma linha dizendo como resolver e o link para a tela certa. |

Gestalt: Continuidade: a lista vertical lê como sequência. Semelhança distingue verificação automática de confirmação manual pelo mesmo componente com textos diferentes.

### TELA-202 Usuários

| Heurística | Como a tela atende |
|---|---|
| H1 | Contagem de ativos, convidados e desativados acima da tabela; estados de carregamento, sem resultados e erro desenhados. |
| H3 | Filtros têm "Limpar filtros" e são mantidos quando a busca falha. |
| H9 | O erro diz que a lista não carregou, que os filtros foram mantidos e oferece tentar de novo. |

Gestalt: Proximidade junta busca e filtros acima da tabela. Região comum: a tabela é um único bloco com cabeçalho.

### TELA-203 Usuário

| Heurística | Como a tela atende |
|---|---|
| H2 | Cada papel vem com uma frase sobre o que ele permite, no vocabulário do ITIL em português. |
| H5 | Encerrar sessões pede confirmação e diz quantas sessões caem. Mudar papel pede reautenticação. |
| H6 | Grupos, papéis e últimas sessões na mesma página, sem navegar para conferir. |

Gestalt: Região comum: um cartão por assunto (dados, papéis, grupos, sessões). Proximidade liga a legenda à caixa de seleção.

### TELA-204 Convidar usuário

| Heurística | Como a tela atende |
|---|---|
| H5 | O e-mail é conferido antes do envio e o convite mostra a validade. |
| H9 | E-mail repetido: a mensagem fica no campo, diz que a pessoa já existe e oferece abrir o cadastro. |
| H8 | Uma coluna, só os campos necessários. |

Gestalt: Continuidade vertical do formulário até o botão.

### TELA-205 Importar usuários por CSV

| Heurística | Como a tela atende |
|---|---|
| H5 | A prévia mostra o que será criado e o que tem erro antes de gravar. Nada é importado pela metade sem aviso. |
| H9 | Cada erro aponta a linha e a coluna do arquivo e diz o que corrigir. |
| H10 | Modelo de arquivo para baixar e o limite de 2.000 linhas escritos na tela. |

Gestalt: Continuidade: três passos numerados na ordem do trabalho. Semelhança: linha com erro usa o mesmo selo crítico em toda a prévia.

### TELA-206 Grupos

| Heurística | Como a tela atende |
|---|---|
| H2 | Hierarquia mostrada como "subgrupo de", do jeito que a equipe fala. |
| H1 | Número de membros e acesso restrito visíveis na linha. |
| H4 | Mesma tabela, mesma busca e mesmo botão primário da lista de usuários. |

Gestalt: Recuo (proximidade e continuidade) indica o subgrupo.

### TELA-207 Grupo

| Heurística | Como a tela atende |
|---|---|
| H5 | Marcar o grupo como sensível mostra o efeito antes de salvar e pede confirmação. |
| H2 | Acesso por tipo de registro em três níveis com nome claro: atender, ler todos do tipo, sem acesso. |
| H6 | Membros, acesso e canal de aviso na mesma página. |

Gestalt: Região comum por cartão. Semelhança: um grupo de rádio idêntico para cada tipo de registro.

### TELA-208 Papéis e matriz de permissões

| Heurística | Como a tela atende |
|---|---|
| H6 | A matriz inteira está à vista, para consulta, sem abrir papel por papel. |
| H1 | Cada célula diz "Sim", "Não" ou "Só do grupo" com ícone. |
| H10 | A própria tela é a documentação de quem pode o quê. |

Gestalt: Alinhamento em grade (continuidade) permite ler por linha e por coluna. Em 360 a grade vira lista por papel para manter a proximidade entre permissão e valor.

### TELA-209 Catálogo: itens e categorias

| Heurística | Como a tela atende |
|---|---|
| H1 | Situação de cada item (publicado, rascunho, desativado) em selo, com contagem no topo. |
| H4 | Mesmo padrão de lista das outras seções. |
| H7 | Busca e filtro por categoria e portal para achar um item entre dezenas. |

Gestalt: Semelhança dos selos de situação. Proximidade entre nome do item e categoria.

### TELA-210 Editor de item de catálogo

| Heurística | Como a tela atende |
|---|---|
| H1 | Cabeçalho diz qual versão está publicada e qual está em rascunho. |
| H3 | Editar acontece no rascunho; a versão publicada continua no ar até publicar. |
| H5 | Publicar pede confirmação e lista o que muda. |

Gestalt: Abas agrupam por assunto (região comum) e mantêm a mesma ordem em todo item.

### TELA-211 Editor de formulário

| Heurística | Como a tela atende |
|---|---|
| H1 | A prévia ao lado mostra o formulário como o solicitante vê, com a condição aplicada. |
| H2 | A condição é uma frase: "Mostrar quando Tipo de equipamento é Notebook". |
| H5 | Condição que aponta para variável inexistente ou posterior é recusada antes de publicar. |
| H7 | Reordenar por arrasto ou por teclado; duplicar variável. |
| H9 | O erro de condição nomeia a variável e a regra quebrada. |

Gestalt: Três regiões com função fixa: lista, propriedades e prévia. Figura e fundo destacam a variável selecionada. Proximidade liga a condição à variável dona dela.

### TELA-212 Aprovações do item

| Heurística | Como a tela atende |
|---|---|
| H2 | Etapas numeradas como a aprovação acontece de fato. |
| H5 | A regra de cada etapa (qualquer um ou todos) é escolha explícita. |
| H6 | Quem aprova aparece com nome e grupo, não só identificador. |

Gestalt: Continuidade: sequência vertical numerada.

### TELA-213 Modelo de tarefas

| Heurística | Como a tela atende |
|---|---|
| H2 | Sequência de cima para baixo e paralelas lado a lado, como num quadro de etapas. |
| H1 | Cada tarefa mostra grupo e prazo; a condicional mostra a condição. |
| H5 | Etapa sem tarefa não pode ser salva. |

Gestalt: Continuidade indica sequência; proximidade horizontal dentro da mesma região indica paralelismo, reforçado pelo texto "em paralelo".

### TELA-214 Portais

| Heurística | Como a tela atende |
|---|---|
| H1 | Endereço, público e situação de cada portal na linha. |
| H2 | "Pública" e "Exige login" em vez de termos técnicos. |
| H5 | A legenda avisa que desativar o portal padrão exige escolher outro. |

Gestalt: Semelhança: ícone e texto iguais para o mesmo tipo de acesso.

### TELA-215 Configuração do portal

| Heurística | Como a tela atende |
|---|---|
| H5 | Tornar público abre confirmação com o número de itens e artigos que ficam visíveis. |
| H1 | A faixa diz quantos itens aparecem sem login. |
| H3 | Mudar o slug cria redirecionamento do endereço antigo. |

Gestalt: Região comum por cartão: endereço, quem acessa, página inicial.

### TELA-216 Identidade visual do portal

| Heurística | Como a tela atende |
|---|---|
| H5 | O contraste é conferido antes de salvar, nos dois temas. |
| H9 | Contraste insuficiente mostra a razão medida e a mínima exigida. |
| H1 | Prévia nos temas claro e escuro ao lado do formulário. |

Gestalt: Figura e fundo: a prévia usa a cor escolhida como fundo real. Proximidade entre amostra de cor, campo e resultado do contraste.

### TELA-217 Marca da instalação

| Heurística | Como a tela atende |
|---|---|
| H4 | Mesmo padrão de cores e contraste da identidade do portal. |
| H1 | Prévia do e-mail com a marca aplicada. |
| H2 | O campo do remetente explica que o domínio é configurado fora do FeedSM. |

Gestalt: Região comum por cartão e prévia fixa na coluna lateral.

### TELA-218 SLA

| Heurística | Como a tela atende |
|---|---|
| H2 | Prazos escritos como "8 h úteis" e "4 h corridas". |
| H6 | Avisos de 50%, 75% e 100% ficam à vista na mesma página. |
| H4 | Prioridade com a mesma etiqueta usada na fila. |

Gestalt: Alinhamento em colunas permite comparar prazos entre prioridades.

### TELA-219 Definição de SLA

| Heurística | Como a tela atende |
|---|---|
| H1 | Um exemplo calculado mostra quando um registro venceria com as metas e o calendário escolhidos. |
| H5 | A lateral avisa que registros abertos mantêm a meta com que nasceram. |
| H6 | Os motivos que pausam o relógio aparecem aqui, com link para onde se alteram. |

Gestalt: Proximidade entre meta e explicação; coluna lateral para consequências.

### TELA-220 Calendário de expediente

| Heurística | Como a tela atende |
|---|---|
| H2 | Dias da semana por extenso e horários em 24 h. |
| H5 | A lateral diz quantos registros abertos terão o vencimento recalculado. |
| H7 | Feriados por importação de CSV além do cadastro um a um. |

Gestalt: Semelhança: sete linhas iguais, uma por dia. Alinhamento dos horários em coluna.

### TELA-221 Matriz de prioridade

| Heurística | Como a tela atende |
|---|---|
| H6 | A matriz inteira à vista, com os textos de ajuda que o agente lê. |
| H3 | Cada alteração cria versão; o histórico mostra quem mudou o quê. |
| H5 | Editar é um modo separado; a tela abre em leitura. |

Gestalt: Grade 3 por 3: continuidade em linha (impacto) e coluna (urgência). Em 360, um cartão por impacto preserva o agrupamento.

### TELA-222 Estados e motivos de espera

| Heurística | Como a tela atende |
|---|---|
| H2 | O administrador troca o rótulo que as pessoas leem, separado para agente e solicitante. |
| H5 | O nome técnico não é editável. A faixa avisa que mudar a pausa só vale para esperas novas. |
| H3 | "Restaurar rótulos de fábrica". |

Gestalt: Linha da tabela junta estado, nome técnico e rótulos (proximidade). Abas por tipo de registro.

### TELA-223 Configuração do kanban

| Heurística | Como a tela atende |
|---|---|
| H1 | A coluna "Agora" mostra a ocupação atual e avisa quando já passou do limite. |
| H5 | Limite aceita de 1 a 999; em branco significa sem limite, e isso está escrito. |
| H10 | A lateral explica o que não se configura aqui. |

Gestalt: Alinhamento da tabela: limite e ocupação lado a lado.

### TELA-224 Notificações: regras

| Heurística | Como a tela atende |
|---|---|
| H6 | Evento, destinatário e canais na mesma linha. |
| H5 | A faixa lembra que nota privada não vai para canal de grupo nem para o solicitante. |
| H4 | Mesmas caixas de seleção e o mesmo alternador em todas as linhas. |

Gestalt: Semelhança das linhas; alinhamento vertical dos canais permite ler por coluna.

### TELA-225 Notificações: modelo de mensagem

| Heurística | Como a tela atende |
|---|---|
| H1 | Prévia com um registro real ao lado do editor. |
| H5 | Variável desconhecida impede salvar. |
| H6 | Lista das variáveis disponíveis abaixo do corpo. |
| H3 | "Restaurar o modelo de fábrica" e teste que não cria nota no registro. |

Gestalt: Editor e prévia lado a lado (proximidade e simetria).

### TELA-226 Integrações

| Heurística | Como a tela atende |
|---|---|
| H1 | Recebidas, recusadas, última entrega e situação de cada origem e destino. |
| H9 | Destino desativado por falhas aparece em selo crítico com texto. |
| H10 | O estado vazio explica para que serve e lista as predefinições prontas. |

Gestalt: Três regiões: entrada, canais de conversa, saída.

### TELA-227 Nova origem a partir de predefinição

| Heurística | Como a tela atende |
|---|---|
| H2 | Predefinição com o nome da ferramenta que o administrador usa (Prometheus Alertmanager). |
| H5 | Mapeamento, repetição e resolução já vêm preenchidos pela predefinição. |
| H6 | A tabela mostra de severidade para impacto, urgência e prioridade, sem consultar documentação. |
| H8 | Cinco seções numeradas em uma coluna. |

Gestalt: Continuidade: numeração e coluna única. Figura e fundo: a predefinição escolhida tem borda de foco e fundo de seleção, além do rádio marcado.

### TELA-228 Origem: testar payload

| Heurística | Como a tela atende |
|---|---|
| H1 | O resultado mostra o incidente que seria criado, campo a campo, com a prioridade e o SLA. |
| H5 | O teste não grava nada, e a tela repete isso no título do cartão e na faixa. |
| H9 | JSON inválido aponta a linha e o que falta. |
| H3 | "Restaurar o exemplo" devolve o payload da predefinição. |

Gestalt: Simetria: entrada à esquerda, saída à direita. Proximidade entre impacto, urgência e prioridade.

### TELA-229 Token exibido uma única vez

| Heurística | Como a tela atende |
|---|---|
| H5 | O diálogo só fecha com a caixa "Copiei e guardei o token" marcada. |
| H1 | Borda tracejada, ícone e texto dizem que o valor não aparece de novo. |
| H7 | Trecho pronto para colar no alertmanager.yml e botão Copiar em cada bloco. |

Gestalt: Figura e fundo: véu sobre a página; o bloco do segredo se destaca dos outros dois por borda e tom.

### TELA-230 Slack e Teams

| Heurística | Como a tela atende |
|---|---|
| H2 | Um canal por grupo, com o nome do canal como aparece no Slack. |
| H5 | Segredos mostram só os 4 últimos caracteres. Grupo restrito fica sem canal e a tela diz por quê. |
| H10 | A lateral explica o que vai para o canal e o que muda no Teams. |

Gestalt: Tabela grupo e canal (proximidade). Lateral para regras.

### TELA-231 Webhook de saída

| Heurística | Como a tela atende |
|---|---|
| H1 | Últimas entregas com resposta e número da tentativa. |
| H9 | A faixa diz quando e por que o destino foi desativado e o que fazer para reativar. Endereço interno é recusado com texto. |
| H3 | Reenviar uma entrega e enviar evento de teste. |

Gestalt: Eventos agrupados por processo (proximidade e região comum).

### TELA-232 Chaves de API

| Heurística | Como a tela atende |
|---|---|
| H1 | Último uso e validade na linha; chave perto de expirar tem selo com o prazo. |
| H5 | A legenda avisa que revogar vale na hora e não tem volta. |
| H6 | Quem criou cada chave aparece junto do nome. |

Gestalt: Semelhança dos selos; alinhamento das datas.

### TELA-233 Nova chave de API

| Heurística | Como a tela atende |
|---|---|
| H5 | Escopos de nota privada ficam separados, com aviso e reautenticação. |
| H2 | Cada escopo tem uma frase dizendo o que permite. |
| H8 | Só nome, validade, grupo e escopos. |

Gestalt: Região comum com tom de alerta isola os escopos de nota privada do resto.

### TELA-234 Autenticação

| Heurística | Como a tela atende |
|---|---|
| H5 | E-mail e senha não desligam sem um SSO ativo e testado. |
| H1 | Situação de cada provedor em selo; quantas pessoas entraram por cada método. |
| H9 | A recusa aparece ao lado do alternador e diz o passo que falta. |

Gestalt: Um cartão por método de entrada. Cada provedor é uma região dentro do cartão de SSO.

### TELA-235 Trilha de auditoria

| Heurística | Como a tela atende |
|---|---|
| H1 | Total de eventos do período e detalhe com antes e depois. |
| H6 | Filtros sempre visíveis; o detalhe mostra ator, origem e o campo que mudou. |
| H7 | Em 1536 o detalhe fica ao lado da lista, para percorrer eventos sem perder o lugar. |
| H5 | Não existe ação de editar ou apagar; exportar pede reautenticação. |

Gestalt: Antes e depois em duas regiões iguais lado a lado (simetria). Data e hora em fonte mono alinham a coluna.

### TELA-236 Privacidade e retenção

| Heurística | Como a tela atende |
|---|---|
| H5 | Anonimizar exige motivo e a palavra digitada; o diálogo diz o que some e o que fica. |
| H2 | "Titular", "encarregado" e "pedido", como na LGPD. |
| H1 | Situação de cada pedido e horário da próxima limpeza. |

Gestalt: Abas por assunto; diálogo de perigo como figura sobre o véu.

### TELA-237 Parâmetros gerais

| Heurística | Como a tela atende |
|---|---|
| H2 | Unidades escritas nos campos: dias úteis, minutos, MB. |
| H5 | Cada campo traz o efeito em uma linha de ajuda. |
| H8 | Três cartões curtos. |

Gestalt: Região comum por assunto; pares de campos alinhados.

### TELA-238 Modo demonstração

| Heurística | Como a tela atende |
|---|---|
| H5 | Ativar exige digitar o nome da instalação; a tela avisa para não ativar em produção. |
| H1 | Ativo: faixa de demonstração e contagem do que foi criado pelo lote. |
| H9 | Instalação que não permite o modo recebe a explicação e quem pode resolver. |

Gestalt: Dois cartões: o que o lote cria e a ação.

### TELA-239 Página não encontrada

| Heurística | Como a tela atende |
|---|---|
| H9 | Mensagem curta, sem código técnico, com um caminho de volta. |
| H5 | Não revela que a rota de administração existe (RN-532). |
| H4 | Mesmo componente de estado vazio do resto do produto. |

Gestalt: Figura única centralizada no topo do conteúdo.

### TELA-240 Saúde técnica

| Heurística | Como a tela atende |
|---|---|
| H1 | Fila, falhas, atraso do relógio de SLA e última execução de cada rotina, com horário de atualização. |
| H9 | Atraso vira faixa de alerta que diz o efeito para quem atende. |
| H2 | "Rotinas em segundo plano" e "fila de envios" no lugar de nomes internos. |
| H10 | A legenda explica a diferença para a verificação pública de saúde. |

Gestalt: Indicadores no topo, tabelas por assunto abaixo. Semelhança dos selos de resultado.

### TELA-241 Estrutura organizacional (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H5 | O ciclo de gestores é recusado no próprio campo, antes de salvar. |
| H9 | A mensagem diz quem já é gestor de quem e o que fazer. |
| H1 | Departamento sem gestor tem selo de alerta e a consequência escrita. |
| H4 | Mesma tabela e mesmo diálogo das outras listas da administração. |

Gestalt: Abas agrupam os três cadastros; selos alinhados à direita.

### TELA-242 Categorias (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H5 | Desativar avisa quantos registros usam a categoria e que eles não mudam. |
| H3 | Desativar é reversível e diz isso. |
| H6 | Subcategorias e uso na própria linha. |
| H10 | O vazio explica para que servem as categorias. |

Gestalt: Uma linha por categoria, subcategorias próximas do nome.

### TELA-243 Serviços (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H2 | Criticidade e janela de manutenção em palavras de quem opera. |
| H5 | Nome repetido recusado no campo. |
| H6 | Dono e grupo padrão visíveis na lista. |
| H8 | Sistemas afetados como lista simples, sem relações de CMDB. |

Gestalt: Criticidade por semelhança de selo; janela na última coluna.

### TELA-244 Entregas de notificação (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H1 | Resultado em selo com texto e tentativas com a próxima hora. |
| H9 | Erro do provedor resumido e canal com problema em faixa, com quem é afetado. |
| H3 | Tentar agora no detalhe. |
| H8 | Sem o corpo da mensagem, só o necessário para diagnóstico. |

Gestalt: Faixa acima dos filtros; selos de resultado com a mesma forma.

### TELA-245 Origem: entregas (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H1 | Resultado, código e registro criado ou atualizado em cada linha. |
| H9 | O payload guardado mostra o motivo da falha e o campo que faltou. |
| H7 | Reprocessar depois de ajustar o mapeamento. |
| H4 | Mesma moldura da TELA-228, com a aba Entregas selecionada. |

Gestalt: Continuidade com as outras abas da origem.

### TELA-246 Caixa de saída da demonstração (3B-4c)

| Heurística | Como a tela atende |
|---|---|
| H1 | Faixa de demonstração sempre visível. |
| H2 | "Canal pretendido" diz para onde a mensagem teria ido. |
| H5 | Nada sai da instalação; webhooks do lote aparecem como suspensos. |
| H10 | A prévia diz que foi montada com o modelo atual. |

Gestalt: Faixa de demonstração separa a área do restante da administração.

### TELA-250 Painéis

| Heurística | Como a tela atende |
|---|---|
| H6 | Só aparecem os painéis que a pessoa pode abrir. |
| H1 | O cartão do painel operacional adianta os dois números que pedem atenção. |
| H8 | Dois cartões e uma linha de legenda. |

Gestalt: Semelhança: um cartão por painel.

### TELA-251 Painel operacional

| Heurística | Como a tela atende |
|---|---|
| H1 | Horário da última atualização, indicadores no topo e resumo em frase em cada gráfico. |
| H6 | Filtros sempre visíveis, com o recorte atual escrito. |
| H7 | Cada número e cada cartão levam à fila filtrada. Exportar CSV no cabeçalho. |
| H8 | Um tom para as barras; alerta e crítico só onde há alerta. |
| H9 | Erro mantém os filtros; vazio sugere o que trocar; sem permissão aponta o painel certo. |

Gestalt: Proximidade agrupa indicadores, pares de gráficos e a tabela de SLA. Semelhança: todas as barras da mesma série têm o mesmo tom. Figura e fundo distinguem criados (cheio) de resolvidos (contorno). Alinhamento à esquerda das barras permite comparar comprimentos.

### TELA-252 Painel do agente

| Heurística | Como a tela atende |
|---|---|
| H1 | O que está com a pessoa agora e o que vence primeiro. |
| H4 | Mesmos números e mesmos componentes de estado e SLA da visão geral do agente (TELA-100). |
| H7 | Link direto para cada lista e para cada registro. |

Gestalt: Indicadores, dois gráficos e uma tabela, na mesma ordem do painel operacional.

### TELA-253 Exportação CSV

| Heurística | Como a tela atende |
|---|---|
| H1 | Diz quantas linhas saem e mostra o botão em carregamento enquanto gera. |
| H5 | Avisa antes que notas privadas não entram e que a exportação fica na auditoria. |
| H9 | Limite de linhas e de frequência dizem o número, o limite e o que fazer. |

Gestalt: Diálogo como figura sobre o véu; opções em grupo de rádio.

### TELA-247 Endereço de entrada por e-mail (3B-4d)

| Heurística | Como a tela atende |
|---|---|
| H1 | O cartão Quarentena diz quantas mensagens estão retidas e desde quando. |
| H5 | Quarentena é o padrão para remetente desconhecido; nada responde a quem não está cadastrado. |
| H9 | Domínio não verificado aparece no campo do endereço, com o que fazer. |
| H10 | O cartão de autenticação explica, em frases, o que acontece com DMARC reprovado e sem SPF ou DKIM. |

Gestalt: Quatro cartões numerados na ordem da decisão; campos de destino em pares.

### Acréscimos da 3B-4d às telas existentes

| Tela | Heurística | Como atende |
|---|---|---|
| TELA-230, aba Microsoft Teams | H5 | Faixa pede co-dono do fluxo antes que o aviso pare; o diálogo pede `Enviar teste` antes de salvar. |
| TELA-230, aba Microsoft Teams | H9 | Teste que falhou diz a hora, o motivo provável e `Testar de novo`. |
| TELA-238, contas de apresentação | H5 | A senha atual nunca aparece; a nova aparece uma vez, com aviso e confirmação de que foi guardada. |
| TELA-244, reenvios | H1 | O detalhe mostra cada envio e as próximas horas de tentativa. |
| TELA-219, duplicar | H7 | `Duplicar definição` começa uma definição parecida sem redigitar. |
| TELA-227, conta de integração | H2 | Escopos com o nome técnico e a explicação ao lado. |
| TELA-253, exportação | H8 | Uma saída só, a lista que está na tela, sem opções que o RF-304 não pede. |

## 3. Princípios de Gestalt, em resumo

| Princípio | Como aparece |
|---|---|
| Proximidade | Legenda colada ao campo; filtros juntos acima da tabela; indicadores juntos no topo dos painéis. |
| Região comum | Um cartão por assunto; bloco de alerta para os escopos de nota privada; véu e diálogo para o que exige decisão. |
| Semelhança | O mesmo selo para a mesma situação em qualquer seção; a mesma barra para a mesma série; a mesma linha de tabela em todas as listas. |
| Continuidade | Seções numeradas na criação de origem; etapas em sequência nas aprovações e no modelo de tarefas; grade da matriz de prioridade e da matriz de permissões. |
| Figura e fundo | Item atual da subnavegação; predefinição selecionada; coluna cheia contra coluna de contorno no gráfico diário; prévias de marca sobre a cor escolhida. |
| Simetria | Antes e depois na auditoria; payload e resultado no teste; editor e prévia nos modelos. |

## 4. Tensões e limites

- Navegação principal recolhida na administração: ganha largura para a subnavegação e para os editores, mas esconde os rótulos da navegação principal. O item atual e as dicas de cada ícone compensam.
- A subnavegação tem 25 itens em 7 grupos. Cabe em 1280 por 800 sem rolagem com a densidade compacta; em 360 vira uma seleção, o que esconde a visão do conjunto.
- Tabelas largas (chaves de API, auditoria) viram cartões em 360. A comparação entre linhas fica pior; a leitura de cada item fica melhor.
- O painel operacional em 360 fica longo (cerca de 3.900 px). A ordem põe os indicadores primeiro, porque é o que se consulta no celular.
- O gráfico diário rotula só o pico e o último dia. Quem precisa de todos os valores usa "Ver como tabela".
- A TELA-239 não diz "sem permissão" de propósito: a rota de administração responde como inexistente para quem não tem papel.
