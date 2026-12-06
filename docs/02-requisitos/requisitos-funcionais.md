# Requisitos funcionais do FeedSM

Este documento lista o que o FeedSM faz, módulo por módulo, com identificador estável (`RF-nnn`), fase de entrega, papéis envolvidos, regras de negócio relacionadas e critérios de aceite no formato Dado, Quando, Então. Ele é a fonte para as histórias de usuário (`01-produto/roadmap-e-backlog.md`), para as specs da Fase 2 e para os casos de teste (`CT-nnn`). Os requisitos não funcionais (desempenho, segurança, LGPD, acessibilidade, operação) ficam em [requisitos-nao-funcionais.md](requisitos-nao-funcionais.md).

Atualizado em 2026-12-05, Fase 1. Contrato de referência: [lacunas-e-premissas.md](../00-controle/lacunas-e-premissas.md) e [glossario.md](../00-controle/glossario.md).

## Como ler

- **Faixas de ID** conforme o [README de controle](../00-controle/README.md). Cada módulo usa só uma parte da sua faixa: os números livres ficam reservados para requisitos futuros do mesmo módulo. ID nunca é reaproveitado.
- **Fase**: MVP, Fase 2 ou Fase 3. Requisitos de Fase 2 e Fase 3 trazem só a descrição; os critérios de aceite são escritos quando entrarem numa spec.
- **Papéis**: nomes técnicos de P-013 (`solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`). "Aprovador", "beneficiário", "observador", "visitante anônimo", "conta de integração" e "operador" não são papéis: são situações (ver glossário).
- **Regras**: cada requisito cita os IDs exatos das regras de negócio que o governam, com o documento entre parênteses (ex.: "RN-162, RN-163 (incidentes)"). A abertura de cada seção cita o documento de regras do módulo e a sua faixa, só como mapa. Kanban, conhecimento, relatórios e busca têm regras em `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md` (RN-700 a RN-779). Em divergência de valor, a regra de negócio prevalece e este documento é corrigido. Os valores numéricos citados nas descrições (limites, prazos, janelas) repetem a regra citada, que é a fonte.
- **Estados** sempre pelo nome técnico do glossário (`em_espera`, `aguardando_aprovacao`). Rótulos de tela são configuráveis (RF-339).
- **URLs** citadas são propostas no padrão da skill (português, kebab-case, sem query string para navegação); a spec de cada módulo confirma. Telas internas usam coleções no plural (`/incidentes/INC0004512`, `/requisicoes/RITM0001311`, `/mudancas/calendario`), portais ficam em `/portais/<slug>`, administração em `/administracao`, e a API de máquina em `/api/v1/`.
- **Personas** dos exemplos vêm de `01-produto/personas-e-jornadas.md`: Carla Mendes (solicitante), Rafael Souza (agente N1), Juliana Prado (coordenadora e gestora de mudanças), Marcos Oliveira (administrador), Patrícia Lima (auditora e encarregada de dados).
- **Privacidade**: toda leitura citada aqui é garantida no servidor e no banco (RLS). Esconder um botão nunca é o controle; o critério de aceite de permissão negada sempre testa a chamada direta.

## Resumo por módulo e fase

| Módulo | Faixa | MVP | Fase 2 | Fase 3 | Total |
| --- | --- | --- | --- | --- | --- |
| Portais de serviço e catálogo | RF-001 a RF-049 | 18 | 3 | 0 | 21 |
| Carrinho e requisições: REQ, RITM e SCTASK | RF-050 a RF-079 | 19 | 1 | 0 | 20 |
| Incidentes | RF-080 a RF-109 | 14 | 2 | 0 | 16 |
| Problemas | RF-110 a RF-129 | 8 | 2 | 0 | 10 |
| Mudanças e calendário de mudanças | RF-130 a RF-159 | 12 | 3 | 0 | 15 |
| Tarefas e aprovações | RF-160 a RF-179 | 12 | 1 | 0 | 13 |
| Notas, atividade e feed do usuário | RF-180 a RF-199 | 12 | 1 | 0 | 13 |
| Kanban e filas | RF-200 a RF-219 | 12 | 2 | 0 | 14 |
| Prioridade, SLA e escalonamento | RF-220 a RF-249 | 15 | 2 | 0 | 17 |
| Notificações e automações | RF-250 a RF-279 | 10 | 6 | 1 | 17 |
| Base de conhecimento e erros conhecidos | RF-280 a RF-299 | 8 | 3 | 0 | 11 |
| Relatórios e painéis | RF-300 a RF-319 | 6 | 2 | 1 | 9 |
| Administração, acessos, usuários e grupos | RF-320 a RF-369 | 34 | 2 | 1 | 37 |
| Integrações de entrada e de saída | RF-370 a RF-399 | 18 | 3 | 1 | 22 |
| Modo demonstração | RF-400 a RF-419 | 9 | 0 | 0 | 9 |
| Busca global, perfil, preferências e página inicial | RF-420 a RF-439 | 11 | 1 | 0 | 12 |
| **Total** | RF-001 a RF-439 | **218** | **34** | **4** | **256** |

## Cobertura dos temas obrigatórios

| Tema | Requisitos |
| --- | --- |
| Vários portais, navegação pública, login para submeter, identidade e catálogo por portal | RF-001 a RF-005, RF-335 |
| Formulário dinâmico com variáveis condicionais | RF-009 a RF-012, RF-332 |
| Carrinho com vários itens e beneficiários (acesso ao ERP para três pessoas) | RF-050 a RF-055 |
| REQ com estado derivado e cancelamento em cascata | RF-056, RF-059, RF-060 |
| Agente vê a SCTASK de um RITM sem ver os outros itens da REQ; item sensível | RF-062, RF-007, RF-330 |
| Modelo de tarefas sequencial e paralelo | RF-160, RF-161, RF-333 |
| Aprovações por item, delegação, aprovação pelo chat | RF-164 a RF-170, RF-334, RF-384 |
| Notas públicas e privadas, privacidade em toda saída | RF-180 a RF-182, RF-421 |
| Feed do usuário e escolha da página inicial | RF-187 a RF-189, RF-424 |
| Kanban (equipe, tipo, pai, raias, WIP, transições válidas) | RF-203 a RF-210 |
| Calendário de mudanças com conflito | RF-137 a RF-139 |
| SLA (pedido e tarefa, pausa, calendário, escalonamento, padrão ITIL e do administrador) | RF-220 a RF-234, RF-337 |
| Notificações por evento (e-mail, Slack, Teams, app) | RF-250 a RF-258 |
| Automações | RF-260 a RF-263 (Fase 2) |
| Base de conhecimento e erro conhecido | RF-280 a RF-287, RF-114 |
| Painel operacional (MVP) e gerencial (Fase 2) | RF-300 a RF-304, RF-307, RF-305 |
| Administração completa | RF-320 a RF-353 |
| Autenticação: e-mail e senha, SSO e MFA ligáveis | RF-345 a RF-347, RF-356 (SAML, Fase 2) |
| Integrações de entrada e saída | RF-370 a RF-387 |
| Modo demonstração | RF-400 a RF-408 |
| Busca global com permissões | RF-420 a RF-422 |
| Perfil e preferências (página inicial, densidade, tema, notificações) | RF-423 a RF-430 |


## 1. Portais de serviço e catálogo (RF-001 a RF-049)

Regras de referência: `03-regras-de-negocio/catalogo-e-carrinho.md` (RN-050 a RN-099), `06-acessos-e-administracao/` (RN-500 a RN-549). Decisões: D-010, P-007, R-006.

### RF-001 Vários portais por instalação

- **Fase:** MVP
- **Papéis:** administrador (configura), solicitante (usa)
- **Regras:** RN-050, RN-051, RN-052 (catalogo-e-carrinho); RN-536 (painel de administração); D-010
- **Descrição:** a instalação mantém um ou mais portais de serviço. Cada portal tem nome, slug, público (quem pode entrar), catálogo próprio, base de conhecimento própria e identidade visual própria. Um portal é marcado como padrão e responde na raiz do domínio; os demais respondem em `/portais/<slug-do-portal>` (ex.: `/portais/central-de-ti`, `/portais/portal-do-colaborador-rh`).

**Critérios de aceite**

- **Dado** a instalação com os portais "Central de TI" (padrão) e "Portal do Colaborador RH", **Quando** Carla Mendes acessa `/`, **Então** vê a página inicial da "Central de TI" e, ao acessar `/portais/portal-do-colaborador-rh`, vê o catálogo de RH com logotipo e cores do RH.
- **Dado** o portal "Portal do Colaborador RH" restrito ao público "Colaboradores CLT", **Quando** um usuário fora desse público acessa a URL do portal, **Então** recebe a página "Este portal não está disponível para você" com status 404 e nenhum item ou artigo do portal é revelado.

### RF-002 Identidade visual por portal

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-536 (painel de administração); RN-050 (catalogo-e-carrinho); P-030
- **Descrição:** cada portal define logotipo (claro e escuro), favicon, cor primária, cor de destaque, imagem de capa opcional, texto de boas-vindas e rodapé. As cores passam pela verificação de contraste WCAG 2.2 AA (ver RNF-061) antes de salvar. Sem configuração própria, o portal herda a marca da instalação (RF-336).

**Critérios de aceite**

- **Dado** o administrador Marcos Oliveira editando o portal "Central de TI", **Quando** escolhe a cor primária `#F5D90A` com texto branco, **Então** a gravação é bloqueada com a mensagem "Contraste 1,4:1. O mínimo é 4,5:1 para texto normal" e a sugestão de usar texto escuro.
- **Dado** o portal "Portal do Colaborador RH" sem logotipo próprio, **Quando** é exibido, **Então** usa o logotipo da instalação e nenhum espaço vazio aparece no cabeçalho.

### RF-003 Portal público para navegação

- **Fase:** MVP
- **Papéis:** administrador, visitante anônimo
- **Regras:** RN-053, RN-054 (catalogo-e-carrinho); P-007; R-006
- **Descrição:** o administrador marca um portal como público. Visitante anônimo navega nas categorias, vê itens marcados individualmente como públicos e lê artigos públicos daquele portal. Itens e artigos são privados por padrão; tornar público é ato explícito por item e por artigo. Nenhum preço interno, grupo, SLA de tarefa ou dado pessoal é exibido ao anônimo.

**Critérios de aceite**

- **Dado** o portal "Central de TI" público, com o item "Acesso ao ERP" público e o item "Acesso a pastas de RH" privado, **Quando** um visitante sem sessão abre o catálogo, **Então** vê "Acesso ao ERP" e não vê "Acesso a pastas de RH", nem na listagem, nem na busca, nem por URL direta (que responde 404).
- **Dado** o portal "Portal do Colaborador RH" não público, **Quando** um visitante sem sessão acessa qualquer URL dele, **Então** é levado a `/entrar` e, depois do login, volta à URL pedida.

### RF-004 Login exigido para submeter, com retorno ao item

- **Fase:** MVP
- **Papéis:** visitante anônimo, solicitante
- **Regras:** RN-055 (catalogo-e-carrinho); P-007
- **Descrição:** os botões "Solicitar" e "Adicionar ao carrinho" exigem sessão. Sem sessão, o sistema leva a `/entrar` guardando o destino (apenas caminho interno, nunca URL externa) e, depois do login, devolve a pessoa à página do item com o formulário vazio. Toda gravação é conferida no servidor; não basta esconder o botão.

**Critérios de aceite**

- **Dado** um visitante anônimo na página `/portais/central-de-ti/itens/acesso-ao-erp`, **Quando** clica em "Solicitar", **Então** é levado a `/entrar` e, depois de autenticar, volta à mesma página do item.
- **Dado** uma chamada direta à Server Action de submissão sem sessão, **Quando** chega ao servidor, **Então** é recusada sem criar REQ e o evento é registrado na auditoria como tentativa não autenticada.
- **Dado** o parâmetro de retorno com o valor `https://site-externo.com`, **Quando** o login termina, **Então** a pessoa vai para a página inicial do portal, nunca para o endereço externo.

### RF-005 Catálogo por portal com categorias

- **Fase:** MVP
- **Papéis:** solicitante, administrador
- **Regras:** RN-052, RN-060 (catalogo-e-carrinho)
- **Descrição:** cada portal publica um catálogo organizado em categorias e subcategorias (um nível de subcategoria no MVP). Um item pode aparecer em mais de um portal e em mais de uma categoria, sem duplicar a definição. A ordem das categorias e dos itens é definida pelo administrador.

**Critérios de aceite**

- **Dado** o item "Notebook padrão" publicado nos portais "Central de TI" e "Portal do Colaborador RH", **Quando** o administrador altera a descrição do item, **Então** a mudança aparece nos dois portais.
- **Dado** a categoria "Acessos" sem nenhum item visível para Carla, **Quando** ela navega no catálogo, **Então** a categoria não aparece na lista.

### RF-006 Quem vê e quem solicita cada item

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-057, RN-058, RN-059 (catalogo-e-carrinho); RN-530 (grupos-e-times)
- **Descrição:** cada item tem duas listas de critérios: "pode ver" e "pode solicitar", por grupo, departamento, localização ou papel. Quem pode ver e não pode solicitar vê o item com o aviso "Você não pode solicitar este item. Fale com seu gestor." A regra é aplicada na consulta (RLS) e na submissão.

**Critérios de aceite**

- **Dado** o item "Licença Adobe Creative Cloud" com "pode solicitar" restrito ao departamento "Marketing", **Quando** Carla (departamento Financeiro) abre o item, **Então** vê a descrição, o botão "Solicitar" fica desabilitado com o aviso e uma submissão por chamada direta à Server Action é recusada com erro 403.

### RF-007 Item sensível com restrição extra

- **Fase:** MVP
- **Papéis:** administrador, agente do grupo restrito
- **Regras:** RN-030, RN-031, RN-032 (regras-gerais); RN-525 (grupos-e-times); RN-115 (requisicoes-itens-e-tarefas)
- **Descrição:** o item pode ser marcado como sensível (ex.: "Desligamento de colaborador", "Investigação de incidente de segurança"). Os RITM e SCTASK gerados por ele só são visíveis ao solicitante, ao beneficiário, aos aprovadores designados e aos membros dos grupos listados como "acesso sensível". Não aparecem em filas gerais, painéis, busca, feed nem exportação de quem não está nessa lista, nem para coordenador de outro grupo.

**Critérios de aceite**

- **Dado** o RITM0001402 do item sensível "Desligamento de colaborador", **Quando** Rafael Souza, agente do "Service Desk N1" sem acesso sensível, busca por "RITM0001402", **Então** a busca não retorna nada e o acesso direto pela URL responde 404.
- **Dado** o mesmo RITM, **Quando** o painel operacional calcula o volume do dia, **Então** o item conta no total agregado apenas para quem tem acesso sensível; para os demais o total exclui o registro.

### RF-008 Página do item de catálogo

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo (item público)
- **Regras:** RN-056, RN-057 (catalogo-e-carrinho); RN-096 (catalogo-e-carrinho); RN-310 (prioridade-sla-escalonamento)
- **Descrição:** a página do item mostra nome, descrição (texto formatado e sanitizado), categoria, prazo previsto em dias úteis derivado do SLA do pedido (RF-228), se exige aprovação, formulário de variáveis e os botões "Solicitar agora" e "Adicionar ao carrinho". Artigos relacionados aparecem ao lado.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com SLA de resolução de 3 dias úteis e aprovação do gestor, **Quando** Carla abre o item, **Então** vê "Prazo previsto: até 3 dias úteis após a aprovação" e "Este pedido passa pela aprovação do gestor do beneficiário".

### RF-009 Formulário dinâmico de variáveis

- **Fase:** MVP
- **Papéis:** administrador (define), solicitante (preenche)
- **Regras:** RN-061 (catalogo-e-carrinho)
- **Descrição:** o item define variáveis dos tipos de RN-061: texto curto (até 255 caracteres), texto longo (até 4.000), número, data, lista de escolha única, múltipla escolha, usuário, grupo, anexo (até 5 arquivos por variável) e caixa de seleção. Cada variável tem nome técnico em `snake_case` único no item, rótulo acima do campo, texto de ajuda opcional, obrigatoriedade, ordem e, quando cabe, mínimo, máximo e condição de exibição. Expressão regular personalizada e consulta a dado externo ficam para a fase 2.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com as variáveis "Módulo" (lista, obrigatória), "Perfil" (lista, obrigatória) e "Justificativa" (texto longo, opcional), **Quando** Carla envia sem escolher o perfil, **Então** o formulário mostra "Escolha o perfil de acesso" junto ao campo, leva o foco ao primeiro erro e preserva o que ela já preencheu.
- **Dado** a caixa de seleção obrigatória "Li e concordo com a política de uso", **Quando** Carla envia sem marcar, **Então** o servidor recusa a submissão com o erro no campo.

### RF-010 Variáveis condicionais

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-062, RN-063, RN-065 (catalogo-e-carrinho)
- **Descrição:** cada variável pode ter uma condição de exibição e uma condição de obrigatoriedade, baseadas em respostas anteriores (igual, diferente, contém, preenchido, vazio; combinadas por "todas" ou "qualquer"). Variável oculta não é enviada e, se chegar ao servidor, é descartada. O servidor reavalia as condições na submissão.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com a variável "Centro de custo" visível e obrigatória só quando "Módulo" é "Financeiro", **Quando** Carla escolhe "Compras", **Então** "Centro de custo" não aparece e a submissão é aceita sem ele.
- **Dado** o mesmo item, **Quando** uma chamada forçada envia "Módulo" = "Financeiro" sem "Centro de custo", **Então** o servidor recusa com o erro de validação do campo, mesmo que o navegador não tenha mostrado o campo.

### RF-011 Validação das respostas no servidor

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-064, RN-065 (catalogo-e-carrinho)
- **Descrição:** o esquema de validação de cada item é gerado a partir da definição das variáveis e aplicado no servidor em toda submissão (portal, API, e-mail não se aplica). Tipos, tamanhos, listas de opções, datas mínimas e referências a pessoa existente e ativa são conferidos. Texto livre é guardado como texto e escapado na saída.

**Critérios de aceite**

- **Dado** a variável "Data de início" com mínimo "hoje + 2 dias úteis", **Quando** a submissão traz uma data de ontem, **Então** é recusada com "A data de início precisa ser a partir de 09/12/2026".
- **Dado** a variável "Perfil" com as opções "Consulta" e "Lançamento", **Quando** a API recebe "Administrador", **Então** responde 422 com o campo e a lista de valores aceitos.

### RF-012 Versão do formulário preservada no pedido

- **Fase:** MVP
- **Papéis:** administrador, agente, solicitante
- **Regras:** RN-067 (catalogo-e-carrinho); RN-537 (painel de administração)
- **Descrição:** a submissão guarda as respostas junto com o rótulo e o tipo de cada variável no momento do pedido. Alterar ou remover uma variável do item não altera nem esconde respostas de RITM já criados.

**Critérios de aceite**

- **Dado** o RITM0001311 com a resposta "Perfil: Consulta", **Quando** o administrador renomeia a variável para "Nível de acesso", **Então** o RITM0001311 continua exibindo "Perfil: Consulta" e os novos pedidos exibem "Nível de acesso".

### RF-013 Busca no catálogo do portal

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo
- **Regras:** RN-057 (catalogo-e-carrinho); RN-760, RN-722 (kanban-conhecimento-relatorios-e-busca); P-018
- **Descrição:** caixa de busca no portal que procura em nome, descrição, palavras-chave e sinônimos dos itens e nos artigos do portal, com dicionário `portuguese` (ignora acentos e plural). Resultado só traz o que a pessoa pode ver naquele portal.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com a palavra-chave "SAP", **Quando** Carla busca "sap financeiro", **Então** o item aparece no topo, seguido do artigo "Como pedir perfil no ERP".
- **Dado** um visitante anônimo, **Quando** busca "desligamento", **Então** o item privado "Desligamento de colaborador" não aparece.

### RF-014 Relatar um problema pelo portal

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-150, RN-151 (incidentes); RN-726, RN-727 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** o portal tem a ação "Relatar um problema" (`/portais/<slug>/relatar-problema`) com título, descrição, serviço afetado (opcional, lista do CMDB leve), urgência percebida e anexos. Enquanto a pessoa digita o título, o portal sugere até cinco artigos (RF-285). A submissão cria um INC no estado `novo`, com impacto e urgência iniciais definidos pela regra do portal.

**Critérios de aceite**

- **Dado** Carla no portal "Central de TI", **Quando** envia "VPN não conecta desde as 9h" com serviço "VPN", **Então** é criado o INC0004513 em `novo`, atribuído ao grupo padrão do serviço "VPN", e ela vê a página de confirmação com o número e o prazo de primeira resposta.
- **Dado** Carla digitando "senha expirada", **Quando** o artigo "Trocar senha expirada" aparece na sugestão e ela marca "Isso resolveu", **Então** nenhum INC é criado e o evento conta como desvio de chamado no painel (RF-301).

### RF-015 Minhas solicitações no portal

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-033, RN-034, RN-035 (regras-gerais); RN-127 (requisicoes-itens-e-tarefas); RN-351 (notas-publicas-e-privadas)
- **Descrição:** a página `/portais/<slug>/minhas-solicitacoes` lista as REQ, RITM e INC de que a pessoa é solicitante ou beneficiária, com filtros "abertas", "concluídas" e "todas", estado, prazo do pedido e última atualização pública. Nunca exibe SCTASK, ITASK, notas privadas, grupo interno nem SLA de tarefa.

**Critérios de aceite**

- **Dado** a REQ0001024 de Carla com três RITM para Bruno, Letícia e Diego, **Quando** Bruno abre "Minhas solicitações", **Então** vê apenas o RITM0001311, do qual é beneficiário, e não vê os itens de Letícia e Diego.

### RF-016 Página inicial do portal e avisos

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-050, RN-053 (catalogo-e-carrinho); RN-176 (incidentes)
- **Descrição:** a página inicial de cada portal mostra boas-vindas, busca, categorias, até oito itens em destaque, artigos em destaque e avisos. Aviso tem título, texto, nível (informação, atenção, indisponibilidade), período de exibição e serviço relacionado opcional. Avisos de indisponibilidade de um serviço aparecem também no formulário "Relatar um problema" quando o serviço escolhido é o mesmo, com o botão "Me avisar quando resolver", que cria um INC filho do incidente grave (RN-176).

**Critérios de aceite**

- **Dado** o aviso "E-mail lento, equipe atuando" ligado ao serviço "E-mail corporativo", válido em 07/12/2026 das 08:00 às 18:00, **Quando** Carla escolhe "E-mail corporativo" em "Relatar um problema" às 10:15, **Então** vê o aviso acima do formulário com o botão "Me avisar quando resolver".

### RF-017 Artigos de conhecimento no portal

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo
- **Regras:** RN-722, RN-729 (kanban-conhecimento-relatorios-e-busca); RN-053, RN-054 (catalogo-e-carrinho); P-011
- **Descrição:** o portal exibe os artigos publicados para aquele portal e para o público da pessoa (RF-283), com navegação por categoria e busca. Artigo interno nunca aparece no portal.

**Critérios de aceite**

- **Dado** o artigo KB0000150 "Configurar VPN no Windows 11" publicado no portal "Central de TI" com visibilidade "público", **Quando** um visitante anônimo abre `/portais/central-de-ti/artigos/configurar-vpn-no-windows-11`, **Então** lê o artigo sem login.

### RF-018 Anexos no pedido

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-013 (regras-gerais); RN-061 (catalogo-e-carrinho); P-015; RNF-120, RNF-121, RNF-122, RNF-123
- **Descrição:** variável do tipo anexo (até 5 arquivos por variável) e anexos livres no pedido e no incidente, com limite de 25 MB por arquivo e 10 arquivos por envio, lista de tipos permitidos de fábrica (pdf, png, jpg, jpeg, gif, txt, csv, log, docx, xlsx, pptx, odt, ods, zip, eml, msg) e lista de bloqueio fixa (executáveis, scripts, html, svg). O arquivo fica "Em verificação" até o antivírus liberar; enquanto isso, só o nome aparece. Arquivo reprovado vai para quarentena, invisível para todos menos o administrador, e o autor é avisado.

**Critérios de aceite**

- **Dado** Carla anexando `planilha.xlsm`, fora da lista permitida, **Quando** envia, **Então** vê a mensagem de tipo não permitido com a lista de tipos aceitos e o arquivo não é gravado.
- **Dado** um anexo ainda em verificação, **Quando** o agente abre o registro, **Então** vê só o nome com o selo "Em verificação" e nenhum link de download.

### RF-019 Itens favoritos e mais pedidos

- **Fase:** Fase 2
- **Papéis:** solicitante
- **Regras:** RN-057 (catalogo-e-carrinho)
- **Descrição:** a pessoa marca itens como favoritos; o portal mostra "Seus favoritos" e "Mais pedidos no seu departamento nos últimos 30 dias".

### RF-020 Domínio próprio por portal

- **Fase:** Fase 2
- **Papéis:** administrador, operador
- **Regras:** RN-536 (painel de administração)
- **Descrição:** um portal pode responder num domínio próprio (ex.: `rh.empresa.com.br`), configurado pelo operador na Vercel e associado ao portal no painel. Exige ajuste de URLs permitidas do Auth. Detalhes de configuração de domínio na Vercel: a verificar em https://vercel.com/docs/domains.

### RF-021 Pedir de novo a partir de um pedido anterior

- **Fase:** Fase 2
- **Papéis:** solicitante
- **Regras:** RN-064, RN-067, RN-077 (catalogo-e-carrinho)
- **Descrição:** a partir de um RITM concluído, a ação "Pedir de novo" abre o item com as respostas anteriores preenchidas, revalidadas contra a versão atual do formulário.


## 2. Carrinho e requisições: REQ, RITM e SCTASK (RF-050 a RF-079)

Regras de referência: `03-regras-de-negocio/catalogo-e-carrinho.md` (RN-050 a RN-099), `03-regras-de-negocio/requisicoes-itens-e-tarefas.md` (RN-100 a RN-149), `03-regras-de-negocio/aprovacoes-e-delegacao.md` (RN-400 a RN-449). Estados conforme o glossário, seção 2.

```mermaid
flowchart LR
  C[Carrinho de Carla] -->|submeter| REQ[REQ0001024]
  REQ --> R1[RITM0001311 Bruno]
  REQ --> R2[RITM0001312 Letícia]
  REQ --> R3[RITM0001313 Diego]
  R1 --> A1[APR0003310 gestor]
  A1 -->|aprovada| T1[SCTASK0002047 Acessos e Identidade]
  T1 --> T2[SCTASK0002048 Treinamento ERP]
```

### RF-050 Adicionar item ao carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-068, RN-069, RN-070, RN-074 (catalogo-e-carrinho)
- **Descrição:** o solicitante preenche o formulário do item e escolhe "Adicionar ao carrinho". As respostas são validadas no servidor (RF-011) e o item entra no carrinho com um resumo das respostas. O carrinho é guardado no banco, um por pessoa e por portal (RN-068), só ela o vê, e linhas sem alteração há 30 dias corridos são removidas com seus anexos, com aviso no app 7 dias antes (RN-074).

**Critérios de aceite**

- **Dado** Carla com o carrinho vazio no portal "Central de TI", **Quando** adiciona "Mouse sem fio" e "Acesso ao ERP", **Então** o ícone do carrinho mostra "2" e o anúncio para leitor de tela diz "Item adicionado. Carrinho com 2 itens".
- **Dado** uma linha alterada pela última vez em 07/11/2026, **Quando** a rotina diária roda em 07/12/2026, **Então** a linha e seus anexos são removidos e nenhum registro é criado.
- **Dado** Carla com 2 itens no carrinho do portal "Central de TI", **Quando** abre o portal "Portal do Colaborador RH", **Então** vê um carrinho vazio e o carrinho da "Central de TI" continua com 2 itens.

### RF-051 Carrinho com vários itens e beneficiários diferentes

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-059, RN-071 (catalogo-e-carrinho); RN-034 (regras-gerais)
- **Descrição:** cada linha do carrinho tem um beneficiário, que por padrão é o solicitante. O item diz se aceita pedido para outra pessoa ("Pode ser pedido para outra pessoa", padrão sim); o beneficiário precisa ser usuário ativo e estar no público "Quem vê" do item. Itens sensíveis podem restringir quem pede para outra pessoa a um grupo. Itens diferentes podem ter beneficiários diferentes na mesma REQ.

**Critérios de aceite**

- **Dado** o carrinho de Carla com "Notebook padrão" para Bruno Costa e "Mouse sem fio" para ela mesma, **Quando** submete, **Então** a REQ0001025 tem dois RITM, um com beneficiário Bruno e outro com beneficiária Carla, e cada um aparece em "Minhas solicitações" do respectivo beneficiário.
- **Dado** o item "Desligamento de colaborador", que só o grupo "RH Operações" pode pedir para outra pessoa, **Quando** Carla tenta escolher um beneficiário por chamada forçada, **Então** o servidor recusa e o campo de beneficiário não aparece para ela na tela.
- **Dado** um beneficiário fora do público "Quem vê" do item, **Quando** Carla tenta escolhê-lo, **Então** o seletor não o oferece e a submissão forçada é recusada com "Esta pessoa não pode receber este item".

### RF-052 Mesmo item para várias pessoas numa única submissão

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-070, RN-071, RN-081 (catalogo-e-carrinho)
- **Descrição:** itens marcados como "por pessoa" aceitam até 25 beneficiários por linha, com as mesmas respostas para todos. Na submissão cada beneficiário gera um RITM, com aprovação e atendimento próprios. Para respostas diferentes, a pessoa duplica a linha. Vale o limite de 20 linhas por carrinho e 50 RITM por submissão.

**Critérios de aceite**

- **Dado** Carla no item "Acesso ao ERP" com módulo "Financeiro" e perfil "Consulta", **Quando** escolhe Bruno Costa, Letícia Ramos e Diego Alves e submete, **Então** são criados REQ0001024 e os itens RITM0001311, RITM0001312 e RITM0001313, cada um com seu beneficiário e as mesmas respostas, e três conjuntos de aprovação independentes.
- **Dado** Carla precisando do perfil "Lançamento" só para Diego, **Quando** duplica a linha, deixa Diego sozinho na cópia e muda o perfil, **Então** só o RITM0001313 sai com "Lançamento".
- **Dado** uma linha com 26 beneficiários, **Quando** Carla tenta adicionar, **Então** vê que o limite é de 25 pessoas por linha.

### RF-053 Revisar, editar e remover itens do carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-073, RN-075 (catalogo-e-carrinho)
- **Descrição:** a página `/portais/<slug>/carrinho` lista as linhas com item, beneficiário, resumo das respostas e prazo previsto. Permite editar as respostas, trocar o beneficiário, duplicar a linha e remover. Mostra o aviso "Itens com aprovação só começam depois de aprovados".

**Critérios de aceite**

- **Dado** o carrinho com três linhas, **Quando** Carla remove a linha de Letícia, **Então** a linha some, o total passa para dois e aparece "Item removido. Desfazer" por 10 segundos.

### RF-054 Solicitar agora, sem carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-076, RN-080 (catalogo-e-carrinho)
- **Descrição:** "Solicitar agora" submete apenas o item da página, criando uma REQ com um ou mais RITM (se for por pessoa), sem mexer no carrinho existente.

**Critérios de aceite**

- **Dado** Carla com dois itens no carrinho, **Quando** usa "Solicitar agora" em "Troca de senha do ERP", **Então** é criada a REQ0001026 com um RITM e o carrinho continua com os dois itens.

### RF-055 Submissão atômica do carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-077, RN-079, RN-080 (catalogo-e-carrinho); P-005
- **Descrição:** a submissão cria a REQ, os RITM, as aprovações e (para itens sem aprovação) as primeiras SCTASK numa única transação. Se qualquer item falhar na revalidação (item desativado, beneficiário inativo, resposta inválida), nada é criado e a pessoa vê qual linha falhou. A submissão é idempotente por uma chave enviada pelo formulário: duplo clique não gera duas REQ.

**Critérios de aceite**

- **Dado** o carrinho com três linhas e a linha 2 com beneficiário desativado depois de adicionada, **Quando** Carla submete, **Então** nenhuma REQ é criada e a linha 2 aparece marcada com "Letícia Ramos não está mais ativa. Escolha outra pessoa ou remova a linha".
- **Dado** Carla clicando duas vezes em "Enviar pedido" em menos de um segundo, **Quando** as duas chamadas chegam, **Então** existe uma única REQ0001024 e a segunda chamada devolve a mesma confirmação.

### RF-056 Estado derivado da REQ

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-100, RN-101, RN-102 (requisicoes-itens-e-tarefas)
- **Descrição:** a REQ não tem workflow próprio. Seu estado segue a tabela-verdade de RN-101: `aberta` se existe ao menos um RITM não terminal; `concluida` se todos os RITM são terminais e ao menos um está `concluido` ou `nao_concluido`; `cancelada` se todos estão `rejeitado` ou `cancelado`. O cálculo roda no banco a cada mudança de RITM e não pode ser alterado manualmente.

**Critérios de aceite**

- **Dado** a REQ0001024 com RITM0001311 `concluido`, RITM0001312 `rejeitado` e RITM0001313 `em_atendimento`, **Quando** o RITM0001313 vai a `concluido`, **Então** a REQ0001024 passa a `concluida`.
- **Dado** a REQ0001027 com um RITM `rejeitado` e outro `cancelado`, **Quando** o segundo é cancelado, **Então** a REQ passa a `cancelada`.
- **Dado** um agente com acesso de escrita, **Quando** tenta alterar o estado da REQ por chamada direta, **Então** recebe 422 "O estado da requisição é calculado pelos itens".

### RF-057 Estados e transições do RITM

- **Fase:** MVP
- **Papéis:** agente, coordenador, solicitante
- **Regras:** RN-103, RN-104, RN-105, RN-106, RN-109, RN-110, RN-111 (requisicoes-itens-e-tarefas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** o RITM segue os estados `aguardando_aprovacao`, `aberto`, `em_atendimento`, `em_espera`, `concluido`, `nao_concluido`, `rejeitado`, `cancelado`. Nasce em `aguardando_aprovacao` se o item exige aprovação; senão em `aberto`. Vai a `em_atendimento` quando a primeira SCTASK sai de `aberta`. Vai a `concluido` quando todas as SCTASK estão terminais e ao menos uma `concluida` sem nenhuma `nao_concluida` obrigatória; vai a `nao_concluido` quando uma SCTASK obrigatória termina `nao_concluida`.

**Critérios de aceite**

- **Dado** o RITM0001311 com as SCTASK0002047 `concluida` e SCTASK0002048 `em_atendimento`, **Quando** a SCTASK0002048 vai a `concluida`, **Então** o RITM0001311 vai a `concluido` automaticamente.
- **Dado** o RITM0001312 com a SCTASK obrigatória SCTASK0002050 encerrada como `nao_concluida` com o motivo "Perfil inexistente no ERP", **Quando** não há outra SCTASK aberta, **Então** o RITM vai a `nao_concluido` e a beneficiária vê o motivo como nota pública.

### RF-058 Solicitante e beneficiário distintos

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-034 (regras-gerais); RN-059, RN-071 (catalogo-e-carrinho); RN-127 (requisicoes-itens-e-tarefas); RN-351 (notas-publicas-e-privadas)
- **Descrição:** solicitante e beneficiário são campos distintos do RITM. Os dois veem o RITM, recebem notas públicas e notificações e podem responder. O solicitante vê a REQ inteira; o beneficiário vê só os RITM em que é beneficiário.

**Critérios de aceite**

- **Dado** o RITM0001312 com solicitante Carla e beneficiária Letícia, **Quando** o agente escreve a nota pública "Acesso liberado, entre com sua senha de rede", **Então** Carla e Letícia recebem a notificação e as duas veem a nota no portal.

### RF-059 Cancelar um item

- **Fase:** MVP
- **Papéis:** solicitante, agente, coordenador
- **Regras:** RN-118, RN-120, RN-121 (requisicoes-itens-e-tarefas)
- **Descrição:** o solicitante cancela um RITM enquanto ele está em `aguardando_aprovacao` ou `aberto` sem nenhuma tarefa em `em_atendimento`. Nos demais estados, solicitante e beneficiário usam "Pedir cancelamento", que registra nota pública e notifica o grupo do RITM. O cancelamento leva as aprovações pendentes a `cancelada` e as SCTASK não terminais a `cancelada`, com o motivo copiado.

**Critérios de aceite**

- **Dado** o RITM0001313 em `aguardando_aprovacao` com a aprovação APR0003312 `pendente`, **Quando** Carla cancela com o motivo "Diego saiu da equipe", **Então** o RITM vai a `cancelado`, a APR0003312 vai a `cancelada`, o aprovador recebe "Aprovação cancelada pelo solicitante" e a REQ recalcula o estado.
- **Dado** o RITM0001311 em `em_atendimento`, **Quando** Carla abre o item, **Então** o botão disponível é "Pedir cancelamento" e não "Cancelar".

### RF-060 Cancelamento da REQ em cascata

- **Fase:** MVP
- **Papéis:** solicitante, agente, coordenador
- **Regras:** RN-118, RN-119, RN-120, RN-121 (requisicoes-itens-e-tarefas)
- **Descrição:** cancelar a REQ cancela, numa única transação, todos os RITM que quem cancela pode cancelar (RF-059), cada um com o motivo da REQ, e, em cascata, as SCTASK não terminais e as APR pendentes deles, parando os relógios de SLA. RITM que a pessoa não pode cancelar continuam e recebem o pedido de cancelamento como nota pública. Nunca mudam: tarefas e RITM terminais, aprovações já decididas, notas, anexos e registros só vinculados.

**Critérios de aceite**

- **Dado** a REQ0001024 com RITM0001311 `concluido`, RITM0001312 `aguardando_aprovacao` e RITM0001313 `aberto` com a SCTASK0002060 `aberta`, **Quando** Carla cancela a REQ com o motivo "Projeto suspenso", **Então** RITM0001312 e RITM0001313 vão a `cancelado`, a SCTASK0002060 vai a `cancelada`, a aprovação pendente vai a `cancelada`, o RITM0001311 continua `concluido` e a REQ vai a `concluida`.
- **Dado** a REQ0001028 com o RITM0001330 `aberto` e o RITM0001331 com tarefa `em_atendimento`, **Quando** Carla cancela a REQ, **Então** só o RITM0001330 é cancelado e Carla vê "1 item cancelado. O item RITM0001331 já está em atendimento e só o time pode cancelar; seu pedido de cancelamento foi registrado nele".
- **Dado** a falha de gravação de um dos itens durante o cancelamento, **Quando** a transação é desfeita, **Então** nenhum item muda de estado e Carla vê "Não foi possível cancelar agora. Nada foi alterado".

### RF-061 Visão consolidada da REQ para o solicitante

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-033, RN-035 (regras-gerais); RN-127 (requisicoes-itens-e-tarefas)
- **Descrição:** a página `/portais/<slug>/minhas-solicitacoes/REQ0001024` mostra todos os itens com beneficiário, estado público, prazo do pedido, aprovação (quem e quando, sem comentário privado do aprovador se marcado como interno) e conversa pública de cada item.

**Critérios de aceite**

- **Dado** a REQ0001024 com três itens, **Quando** Carla abre a página, **Então** vê os três itens, cada um com seu estado e prazo, e nenhum nome de grupo interno ou de SCTASK.

### RF-062 Agente vê a SCTASK de um RITM sem ver os demais itens da REQ

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-115 (requisicoes-itens-e-tarefas); RN-367 (notas-publicas-e-privadas); RN-524 (grupos-e-times); P-031
- **Descrição:** a visibilidade de um agente sobre uma SCTASK dá acesso de leitura ao RITM pai inteiro (variáveis, beneficiário, anexos do formulário, notas públicas e privadas do RITM, aprovações); das SCTASK irmãs, só número, título, grupo, estado e etapa; da REQ, só número, solicitante e data de submissão; dos outros RITM da mesma REQ, nada, nem existência nem contagem (P-031). A regra vale na interface, na API, na busca, no kanban do pai e na exportação. Como a RLS sozinha não restringe colunas, o resumo das irmãs e o cabeçalho da REQ vêm de visão restrita ou função `security definer` (P-031).

**Critérios de aceite**

- **Dado** a REQ0001030 com RITM0001320 "Notebook padrão" e RITM0001321 "Acesso a pastas de RH", e a agente Fernanda do grupo "Suporte de Campo" atribuída à SCTASK0002070 do RITM0001320, **Quando** Fernanda abre a REQ0001030, **Então** vê o cabeçalho da REQ0001030 (número, solicitante e data) e apenas o RITM0001320, sem nenhuma indicação de que existe outro item.
- **Dado** a mesma agente, **Quando** consulta o RITM0001321 por chamada direta à API REST do banco com a própria sessão, ou abre `/requisicoes/RITM0001321`, **Então** a consulta não retorna linhas e a página responde 404.

### RF-063 Variáveis do RITM para o agente

- **Fase:** MVP
- **Papéis:** agente, coordenador, solicitante, beneficiário
- **Regras:** RN-125 (requisicoes-itens-e-tarefas)
- **Descrição:** o agente vê as respostas do formulário no RITM e em cada SCTASK filha. Depois da submissão, solicitante e beneficiário não editam variáveis: corrigem por nota pública. Agentes do grupo do RITM corrigem uma variável enquanto o RITM não é terminal, com motivo; a correção fica na auditoria com valor anterior e novo, gera nota pública automática e não recria tarefas nem reavalia aprovações já decididas.

**Critérios de aceite**

- **Dado** o RITM0001311 com "Perfil: Consulta", **Quando** Rafael altera para "Lançamento" com o motivo "Pedido confirmado por telefone", **Então** a atividade e a auditoria mostram "Perfil: Consulta para Lançamento", Carla e Bruno recebem a nota pública automática "O campo Perfil foi alterado de Consulta para Lançamento por Rafael Souza" e a aprovação já concedida continua válida.
- **Dado** Bruno, beneficiário, **Quando** tenta alterar uma resposta por chamada direta, **Então** a gravação é recusada.

### RF-064 Pedido em nome de outra pessoa pelo agente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-059 (catalogo-e-carrinho)
- **Descrição:** o agente abre um pedido em nome de um usuário (atendimento por telefone): escolhe o item, o solicitante e o beneficiário. A REQ registra "aberta por Rafael Souza em nome de Carla Mendes" e segue as mesmas regras de "pode solicitar" do solicitante escolhido.

**Critérios de aceite**

- **Dado** Rafael ao telefone com Carla, **Quando** cria o pedido "Mouse sem fio" em nome dela, **Então** a REQ0001031 mostra Carla como solicitante, a atividade registra Rafael como autor da abertura e Carla recebe a confirmação por e-mail.

### RF-065 Rejeição da aprovação encerra o item

- **Fase:** MVP
- **Papéis:** aprovador, solicitante
- **Regras:** RN-105 (requisicoes-itens-e-tarefas); RN-408, RN-409 (aprovacoes-e-delegacao)
- **Descrição:** quando a regra de aprovação do RITM termina em rejeição (RF-166), o RITM vai a `rejeitado`, nenhuma SCTASK é criada e o motivo da rejeição vira nota pública para solicitante e beneficiário.

**Critérios de aceite**

- **Dado** o RITM0001312 em `aguardando_aprovacao`, **Quando** o gestor Henrique Lopes rejeita com "Letícia não precisa do módulo Financeiro", **Então** o RITM vai a `rejeitado`, nenhuma SCTASK existe para ele e Carla e Letícia recebem a notificação com o motivo.

### RF-066 Lista de trabalho do RITM com as SCTASK

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-107, RN-108, RN-111 (requisicoes-itens-e-tarefas); RN-702 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** a página do RITM para o time (`/requisicoes/RITM0001311`) mostra as SCTASK em ordem de modelo com estado, grupo, responsável e SLA de cada uma, a indicação de quais estão `pendente` aguardando predecessora, e o atalho para o kanban do pai (RF-204).

**Critérios de aceite**

- **Dado** o RITM0001311 com SCTASK0002047 `em_atendimento` e SCTASK0002048 `pendente`, **Quando** Rafael abre o RITM, **Então** a SCTASK0002048 aparece com o rótulo "Aguardando SCTASK0002047" e sem relógio de SLA.

### RF-067 Encerramento de SCTASK com resultado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-111, RN-113, RN-114 (requisicoes-itens-e-tarefas); RN-368 (notas-publicas-e-privadas)
- **Descrição:** ao encerrar uma SCTASK, o agente escolhe `concluida` ou `nao_concluida`, informa o código de fechamento e a nota de encerramento, que é privada (tarefas só aceitam nota privada). `nao_concluida` exige motivo de pelo menos 10 caracteres. A conversa com o solicitante acontece no RITM: o editor da tarefa oferece "Responder ao solicitante no RITM0001311", e quando o RITM conclui a nota de conclusão da última tarefa é oferecida como nota pública do RITM.

**Critérios de aceite**

- **Dado** a SCTASK0002047 em `em_atendimento`, **Quando** o agente tenta encerrar como `nao_concluida` sem motivo, **Então** o botão fica bloqueado com "Informe o motivo para encerrar como não concluída".
- **Dado** o editor de notas da SCTASK0002047, **Quando** o agente procura a aba de resposta pública, **Então** vê apenas "Responder ao solicitante no RITM0001311", que abre o editor público do RITM.

### RF-068 Copiar dados do RITM para um incidente ou para outro pedido

- **Fase:** Fase 2
- **Papéis:** agente
- **Regras:** RN-020 (regras-gerais); RN-333 (prioridade-sla-escalonamento)
- **Descrição:** a partir de um RITM, o agente cria um INC relacionado (vínculo `relacionado`) ou converte um pedido aberto por engano em incidente, preservando solicitante, descrição e anexos.

### RF-069 Reabertura do item

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário, agente, coordenador
- **Regras:** RN-012 (regras-gerais); RN-122, RN-123 (requisicoes-itens-e-tarefas)
- **Descrição:** RITM `concluido` pode ser reaberto pelo solicitante ("Informar que não foi atendido") ou por agente do grupo em até 5 dias úteis após a conclusão; RITM `nao_concluido` só pelo coordenador do grupo, no mesmo prazo. Ao reabrir, o RITM volta a `em_atendimento` com o mesmo grupo e sem responsável, as tarefas não reabrem sozinhas, a REQ volta a `aberta` e o relógio de resolução retoma.

**Critérios de aceite**

- **Dado** o RITM0001311 `concluido` em 07/12/2026 com duas SCTASK `concluida`, **Quando** Carla informa em 09/12/2026 que não foi atendido, **Então** o RITM vai a `em_atendimento`, as SCTASK continuam `concluida`, a REQ0001024 volta a `aberta` e o grupo recebe "RITM0001311 foi reaberto".
- **Dado** o mesmo RITM concluído há 6 dias úteis, **Quando** Carla abre o item, **Então** a ação de reabrir não aparece e o portal oferece "Fazer novo pedido".


## 3. Incidentes (RF-080 a RF-109)

Regras de referência: `03-regras-de-negocio/incidentes.md` (RN-150 a RN-199), `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-300 a RN-349). Estados: `novo`, `em_atendimento`, `em_espera`, `resolvido`, `fechado`, `cancelado`.

### RF-080 Registrar incidente pelo agente

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-150, RN-152, RN-155, RN-156, RN-157 (incidentes); RN-726 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** formulário de registro rápido (`/incidentes/registrar-incidente`, também por atalho de teclado) com solicitante (busca por nome, e-mail ou matrícula), canal (telefone, portal, e-mail, chat, monitoramento, presencial), título, descrição, categoria, serviço afetado, sistema afetado, impacto, urgência, grupo e responsável. A prioridade é calculada pela matriz (RF-220). Campos obrigatórios no MVP: solicitante, título, impacto, urgência e grupo.

**Critérios de aceite**

- **Dado** Rafael Souza atendendo uma ligação de Carla, **Quando** registra "Impressora do 2º andar não imprime" com impacto `medio` e urgência `media`, **Então** é criado o INC0004514 com prioridade P3, estado `novo`, grupo "Service Desk N1" e relógios de SLA de resposta e resolução iniciados.
- **Dado** um usuário só com o papel `solicitante`, **Quando** tenta abrir `/incidentes/registrar-incidente`, **Então** é levado ao portal em "Relatar um problema" (RF-014) e o formulário interno não é exibido.

### RF-081 Estados e transições do incidente

- **Fase:** MVP
- **Papéis:** agente, coordenador, solicitante
- **Regras:** RN-158, RN-162, RN-165, RN-166, RN-170, RN-171 (incidentes); `04-workflows/workflows-por-tipo.md`
- **Descrição:** transições permitidas no MVP: as de `04-workflows/workflows-por-tipo.md`: `novo` para `em_atendimento` (ao assumir ou ao primeiro trabalho), `novo` ou `em_atendimento` para `em_espera` (com motivo), `em_espera` para `em_atendimento`, `novo`, `em_atendimento` ou `em_espera` para `resolvido` (com código e nota de resolução), `resolvido` para `em_atendimento` (reabertura), `resolvido` para `fechado` (confirmação ou prazo), `novo`, `em_atendimento` ou `em_espera` para `cancelado` (com motivo, pelo agente ou pelo próprio solicitante, RN-161). `resolvido` não vai a `cancelado`. Transição fora da lista é recusada no servidor. (Ajustado pela P-052.)

**Critérios de aceite**

- **Dado** o INC0004512 em `novo`, **Quando** uma chamada tenta levá-lo direto a `fechado`, **Então** o servidor responde 422 "Transição de novo para fechado não permitida".
- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael o assume e registra a primeira nota pública, **Então** o SLA de resposta é marcado como cumprido no horário da nota.

### RF-082 Classificação com categoria, serviço e sistema afetado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-155 (incidentes); RN-028, RN-029 (regras-gerais)
- **Descrição:** categoria e subcategoria (lista do administrador), serviço afetado e sistema afetado (CMDB leve, RF-338). O serviço pode sugerir o grupo de atendimento padrão. Não há relacionamento entre itens de configuração no MVP.

**Critérios de aceite**

- **Dado** o serviço "VPN" com grupo padrão "Redes", **Quando** Rafael escolhe o serviço num INC ainda sem grupo, **Então** o grupo é preenchido com "Redes" e pode ser trocado antes de salvar.

### RF-083 Atribuição e reatribuição

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-006, RN-007, RN-008, RN-009 (regras-gerais); RN-157 (incidentes); RN-529 (grupos-e-times)
- **Descrição:** todo INC tem um grupo; o responsável é opcional e precisa ser membro do grupo. Reatribuir a outro grupo exige motivo, limpa o responsável e conta na métrica de reatribuições. Só membros do grupo atual e coordenadores podem reatribuir.

**Critérios de aceite**

- **Dado** o INC0004512 do grupo "Service Desk N1", **Quando** Rafael reatribui para "Redes" com o motivo "Falha no concentrador VPN", **Então** o grupo muda, o responsável fica vazio, a fila de "Redes" recebe o registro e a atividade registra o motivo.
- **Dado** a agente Fernanda do grupo "Suporte de Campo", sem acesso ao INC0004512, **Quando** tenta reatribuí-lo por chamada direta à Server Action, **Então** recebe 404.

### RF-084 Colocar em espera com motivo

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-158 (incidentes); RN-314, RN-315 (prioridade-sla-escalonamento)
- **Descrição:** ir a `em_espera` exige um `motivo_espera` (`aguardando_usuario`, `aguardando_fornecedor`, `aguardando_mudanca`, `aguardando_aprovacao`, `outro`) e, em `outro`, texto livre. O efeito no SLA segue a configuração do motivo (RF-227). Com `aguardando_usuario`, uma resposta pública do solicitante devolve o registro a `em_atendimento` automaticamente.

**Critérios de aceite**

- **Dado** o INC0004512 em `em_espera` com motivo `aguardando_usuario`, **Quando** Carla responde ao e-mail da última nota pública, **Então** a resposta entra como nota pública, o INC volta a `em_atendimento` e o relógio de resolução retoma.

### RF-085 Resolução, confirmação e fechamento automático

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-162, RN-163, RN-165, RN-170 (incidentes)
- **Descrição:** resolver exige código de resolução (lista configurável: "Resolvido com solução definitiva", "Solução de contorno", "Resolvido pelo usuário", "Sem reprodução", "Duplicado") e nota de resolução, que é pública. O solicitante recebe "Seu problema foi resolvido?" com "Sim, pode fechar" e "Não, continua". Sem resposta, o INC vai a `fechado` depois do prazo configurado (padrão 3 dias úteis, RF-344). ITASK abertas impedem resolver.

**Critérios de aceite**

- **Dado** o INC0004512 resolvido em 04/12/2026 (sexta) às 16:00 e prazo de 3 dias úteis, **Quando** Carla não responde, **Então** o INC vai a `fechado` em 09/12/2026 (quarta) às 16:00, considerando o calendário de expediente.
- **Dado** o INC0004512 com a ITASK0000120 `em_atendimento`, **Quando** Rafael tenta resolver, **Então** vê "Existe 1 tarefa aberta: ITASK0000120. Conclua ou cancele antes de resolver".

### RF-086 Reabertura pelo solicitante

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-012 (regras-gerais); RN-166, RN-167, RN-171 (incidentes); RN-316 (prioridade-sla-escalonamento)
- **Descrição:** enquanto o INC está `resolvido`, o solicitante pode responder "Não, continua" com comentário; o INC volta a `em_atendimento`, com o mesmo grupo e responsável, e o contador de reaberturas aumenta. Depois de `fechado`, não reabre: o portal oferece "Relatar de novo", que cria um INC com vínculo `relacionado`.

**Critérios de aceite**

- **Dado** o INC0004512 `fechado`, **Quando** Carla responde ao e-mail antigo, **Então** é criado o INC0004530 com vínculo `relacionado` ao INC0004512 e Carla recebe o novo número.

### RF-087 Incidente grave

- **Fase:** MVP
- **Papéis:** coordenador, agente, gestor_de_mudancas
- **Regras:** RN-175, RN-176, RN-177 (incidentes)
- **Descrição:** todo INC P1 é incidente grave automaticamente; o coordenador pode declarar grave um INC P2, com motivo. Ao ficar grave: marca "Incidente grave", notificação imediata ao coordenador do grupo, aos coordenadores dos grupos dos serviços afetados e aos administradores por todos os canais ativos, coordenador vira responsável se não houver um, o registro entra no painel "Incidentes graves" e o sistema propõe um aviso de indisponibilidade no portal do serviço afetado (RF-016, editável antes de publicar). Enquanto o INC estiver grave e não resolvido, o responsável recebe lembrete a cada 30 minutos para atualizar o aviso; ao resolver, o aviso recebe o texto final e sai do topo em 2 horas. Resolver exige PRB vinculado ou justificativa "Sem análise de causa" do coordenador.

**Critérios de aceite**

- **Dado** o INC0004540 "ERP fora do ar para todas as filiais", **Quando** a prioridade passa a P1, **Então** o INC recebe a marca "Incidente grave", os coordenadores dos grupos do serviço "ERP" e os administradores recebem a notificação em até 1 minuto, e o portal "Central de TI" oferece publicar o aviso do serviço "ERP".
- **Dado** um agente sem papel `coordenador`, **Quando** tenta declarar grave um INC P2, **Então** a ação não aparece e a chamada direta é recusada com 403.
- **Dado** o INC0004540 grave sem PRB, **Quando** Rafael tenta resolver, **Então** vê "Vincule um problema ou peça ao coordenador para justificar o encerramento sem análise de causa".

### RF-088 Vínculos do incidente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-020, RN-021, RN-023, RN-024, RN-025, RN-027 (regras-gerais); RN-178, RN-179 (incidentes); RN-282 (mudancas)
- **Descrição:** vínculos `duplicado_de` (INC para INC), `pai_filho` (INC para INC), `causado_por` (INC para CHG ou para PRB), `relacionado` (qualquer). Marcar como `duplicado_de` leva o INC duplicado a `fechado` com o código `duplicado` (RN-024), sem passar por `cancelado`, e copia o solicitante como observador do original. (Ajustado pela P-052.)

**Critérios de aceite**

- **Dado** o INC0004515 aberto por Letícia com o mesmo problema do INC0004512, **Quando** Rafael marca INC0004515 como duplicado de INC0004512, **Então** o INC0004515 vai a `fechado` com o código `duplicado` e a nota "Duplicado de INC0004512", e Letícia passa a receber as notas públicas do INC0004512.

### RF-089 Incidente pai propaga resolução aos filhos

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-025 (regras-gerais); RN-175, RN-176 (incidentes)
- **Descrição:** ao resolver um INC pai, os filhos não terminais vão a `resolvido` com o mesmo código e a nota de resolução do pai, e cada solicitante recebe a notificação. Notas públicas do pai podem ser replicadas aos filhos com a opção "enviar também aos filhos".

**Critérios de aceite**

- **Dado** o INC0004540 pai com 23 filhos abertos, **Quando** Juliana resolve o pai, **Então** os 23 filhos vão a `resolvido` em até 1 minuto e cada solicitante recebe uma notificação individual.

### RF-090 Criar problema a partir de incidentes

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200, RN-210 (problemas); RN-021 (regras-gerais)
- **Descrição:** a partir de um INC, ou de uma seleção de INC na fila, a ação "Criar problema" cria um PRB com título, serviço e descrição copiados e vincula os INC selecionados.

**Critérios de aceite**

- **Dado** a seleção de INC0004512, INC0004515 e INC0004518, **Quando** Juliana usa "Criar problema", **Então** é criado o PRB0000087 em `novo` com os três incidentes vinculados.

### RF-091 Artigos e erros conhecidos sugeridos

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-725, RN-726, RN-728 (kanban-conhecimento-relatorios-e-busca); RN-208 (problemas); P-011
- **Descrição:** no INC, o painel lateral sugere artigos e erros conhecidos pelo título, categoria e serviço. O agente pode anexar um artigo ao INC como nota pública com link, só se o artigo for legível pelo solicitante (RN-728), e marcá-lo como "usado na resolução".

**Critérios de aceite**

- **Dado** o INC0004512 com serviço "VPN", **Quando** Rafael abre o registro, **Então** o painel mostra o erro conhecido KB0000162 "VPN cai após atualização do cliente 7.2" ligado ao PRB0000087.

### RF-092 Incidentes criados por integração

- **Fase:** MVP
- **Papéis:** conta de integração, agente
- **Regras:** RN-154, RN-180, RN-181 (incidentes); RN-550, RN-571, RN-573 (integracoes)
- **Descrição:** INC criados por API, webhook ou e-mail (RF-370 a RF-380) mostram o canal e a origem, guardam o identificador externo e passam pela deduplicação e correlação configuradas na origem.

**Critérios de aceite**

- **Dado** a origem "Alertmanager Produção", **Quando** chega o alerta `HighCPU` do host `srv-erp-01`, **Então** é criado o INC0004550 com canal "monitoramento", origem "Alertmanager Produção" e identificador externo igual à impressão digital do alerta.

### RF-093 Cancelamento de incidente

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-161 (incidentes)
- **Descrição:** o agente cancela com motivo ("Aberto por engano", "Duplicado", "Não é incidente"). O solicitante pode cancelar o próprio INC enquanto ele não está `resolvido` (`novo`, `em_atendimento` ou `em_espera`), com o motivo "Não preciso mais de ajuda" (RN-161). (Ajustado pela P-052.)

**Critérios de aceite**

- **Dado** o INC0004516 em `novo` aberto por Carla, **Quando** ela escolhe "Não preciso mais", **Então** o INC vai a `cancelado`, os relógios de SLA param sem violação e o grupo é avisado no app.

### RF-094 Pesquisa de satisfação

- **Fase:** Fase 2
- **Papéis:** solicitante, coordenador
- **Regras:** RN-165 (incidentes); sem regra específica de pesquisa de satisfação (Fase 2, regra a escrever na spec)
- **Descrição:** ao fechar um INC ou RITM, o solicitante recebe uma pesquisa de uma pergunta (1 a 5) e comentário opcional. Resultado entra no painel gerencial.

### RF-095 Modelos de incidente

- **Fase:** Fase 2
- **Papéis:** agente, administrador
- **Regras:** RN-152, RN-155 (incidentes)
- **Descrição:** modelos que preenchem categoria, serviço, impacto, urgência, grupo e texto padrão para ocorrências recorrentes ("Troca de toner", "Bloqueio de conta").


## 4. Problemas (RF-110 a RF-129)

Regras de referência: `03-regras-de-negocio/problemas.md` (RN-200 a RN-249). Estados: `novo`, `em_analise`, `causa_identificada`, `erro_conhecido`, `resolvido`, `fechado`, `cancelado`.

### RF-110 Registrar problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200, RN-201, RN-202, RN-203 (problemas)
- **Descrição:** registro de PRB com título, descrição, serviço e sistema afetados, impacto, urgência (prioridade pela matriz), grupo e responsável. Pode nascer vazio ou a partir de incidentes (RF-090).

**Critérios de aceite**

- **Dado** Juliana Prado com papel `coordenador`, **Quando** registra "Quedas recorrentes da VPN às segundas" com impacto `alto` e urgência `media`, **Então** é criado o PRB0000088 com prioridade P2, estado `novo` e grupo "Redes".

### RF-111 Estados e transições do problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-204, RN-205, RN-207, RN-213, RN-217, RN-219, RN-220 (problemas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** `novo` para `em_analise`; `em_analise` para `causa_identificada` (exige causa raiz preenchida); `causa_identificada` para `erro_conhecido` (exige solução de contorno e artigo de erro conhecido publicado, RF-114); `causa_identificada` ou `erro_conhecido` para `resolvido` (exige solução definitiva ou CHG vinculada fechada); `resolvido` para `fechado` (revisão concluída pelo coordenador); qualquer não terminal para `cancelado` com motivo.

**Critérios de aceite**

- **Dado** o PRB0000087 em `em_analise` sem causa raiz, **Quando** Juliana tenta mudar para `causa_identificada`, **Então** vê "Preencha a causa raiz antes de avançar".

### RF-112 Vincular vários incidentes a um problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-021 (regras-gerais); RN-210 (problemas)
- **Descrição:** um PRB tem N INC vinculados; um INC tem no máximo um PRB. A página do PRB lista os INC com estado e prioridade e o total de incidentes abertos e fechados. A página do INC mostra o PRB e, se houver, o erro conhecido.

**Critérios de aceite**

- **Dado** o INC0004518 já vinculado ao PRB0000087, **Quando** Rafael tenta vinculá-lo ao PRB0000088, **Então** vê "Este incidente já está ligado ao PRB0000087. Desvincule antes de ligar a outro problema".

### RF-113 Análise de causa raiz

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-202, RN-205 (problemas)
- **Descrição:** campos de análise: sintomas, causa raiz, método usado (cinco porquês, Ishikawa, linha do tempo, outro), fatores contribuintes e evidências (anexos). Campos visíveis só a agentes com acesso ao PRB.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana preenche a causa raiz "Certificado do concentrador expira e renova às segundas 08:00, derrubando sessões", **Então** o texto fica na aba "Análise", a atividade registra a mudança e nenhum solicitante dos INC vinculados recebe esse texto.

### RF-114 Solução de contorno e erro conhecido

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-206, RN-207, RN-208, RN-209 (problemas); RN-725 (kanban-conhecimento-relatorios-e-busca); P-011
- **Descrição:** a ação "Publicar erro conhecido" cria um artigo KB marcado como erro conhecido (RF-284), com sintomas, causa e solução de contorno pré-preenchidos, ligado ao PRB. Ao publicar o artigo, o PRB vai a `erro_conhecido`. A visibilidade padrão do artigo é interna.

**Critérios de aceite**

- **Dado** o PRB0000087 em `causa_identificada` com solução de contorno "Reconectar após 08:05", **Quando** Juliana publica o erro conhecido, **Então** é criado o KB0000162 publicado, interno, ligado ao PRB0000087, e o PRB vai a `erro_conhecido`.

### RF-115 Tarefas de problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-211, RN-212 (problemas); RN-303 (prioridade-sla-escalonamento)
- **Descrição:** PTASK criadas manualmente no PRB, com grupo, responsável, prazo e descrição, seguindo o ciclo das tarefas (RF-162), sem SLA de fábrica (RN-303; o administrador pode criar um). PTASK abertas impedem resolver o PRB.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana cria a PTASK0000033 "Coletar logs do concentrador" para "Redes", **Então** a PTASK nasce `aberta` na fila de "Redes", sem relógio de SLA enquanto não houver definição para PTASK.

### RF-116 Mudança que resolve o problema

- **Fase:** MVP
- **Papéis:** coordenador, gestor_de_mudancas
- **Regras:** RN-022 (regras-gerais); RN-214, RN-216 (problemas)
- **Descrição:** a partir do PRB, "Criar mudança" cria uma CHG com vínculo `resolve`. Quando a CHG vai a `fechada` com resultado `sucesso` ou `sucesso_com_ressalvas`, o responsável do PRB recebe a sugestão "Resolver PRB0000087". O PRB não é resolvido sozinho.

**Critérios de aceite**

- **Dado** a CHG0000415 com vínculo `resolve` para o PRB0000087, **Quando** a CHG fecha com resultado `sucesso`, **Então** Juliana recebe a notificação "A mudança CHG0000415 que resolve o PRB0000087 foi concluída com sucesso" com o botão "Resolver problema".

### RF-117 Resolver o problema propõe resolver os incidentes

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-215 (problemas); RN-164 (incidentes)
- **Descrição:** ao resolver o PRB, o sistema mostra os INC vinculados não terminais e oferece resolvê-los em lote com a nota pública "Resolvido pela correção do PRB0000087". O coordenador pode desmarcar incidentes da lista.

**Critérios de aceite**

- **Dado** o PRB0000087 com 6 INC vinculados, 4 deles em `em_espera`, **Quando** Juliana resolve o PRB e confirma os 4, **Então** os 4 INC vão a `resolvido` com código "Resolvido com solução definitiva" e cada solicitante recebe a nota pública.

### RF-118 Sugestão de problema por recorrência

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-201 (problemas)
- **Descrição:** rotina diária que sugere abrir PRB quando o mesmo serviço e categoria somam 5 ou mais INC em 7 dias sem PRB vinculado.

### RF-119 Revisão de problema grave

- **Fase:** Fase 2
- **Papéis:** coordenador, gestor_de_mudancas
- **Regras:** RN-177 (incidentes); RN-200 (problemas)
- **Descrição:** roteiro de revisão pós-incidente grave (o que aconteceu, linha do tempo, ações) gerado a partir do INC grave e dos registros vinculados, exportável em PDF.


## 5. Mudanças e calendário de mudanças (RF-130 a RF-159)

Regras de referência: `03-regras-de-negocio/mudancas.md` (RN-250 a RN-299), `03-regras-de-negocio/aprovacoes-e-delegacao.md` (RN-400 a RN-449). Estados: `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`, `cancelada`. Tipos: padrão, normal, emergencial.

### RF-130 Registrar mudança por tipo

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250, RN-251, RN-255, RN-257 (mudancas)
- **Descrição:** a CHG nasce em `rascunho` com tipo (padrão, normal, emergencial), título, descrição, justificativa, serviços e sistemas afetados, grupo responsável, responsável pela implementação, janela planejada (início e fim), plano de implementação, plano de reversão e plano de teste. O tipo não muda depois de sair de `rascunho`.

**Critérios de aceite**

- **Dado** Juliana Prado, **Quando** registra a mudança normal "Atualizar firmware dos switches do 3º andar" com janela 09/12/2026 22:00 a 23:30, **Então** é criada a CHG0000412 em `rascunho`.
- **Dado** a CHG0000412 em `avaliacao`, **Quando** alguém tenta mudar o tipo para "padrão", **Então** o servidor recusa com "O tipo só pode ser alterado em rascunho".

### RF-131 Estados e transições da mudança

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250, RN-268, RN-273, RN-280 (mudancas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** normal: `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`. Padrão: `rascunho` direto para `agendada` (pré-aprovada). Emergencial: `rascunho` para `aguardando_aprovacao` (aprovação reduzida, RF-135) e `em_revisao` obrigatória. "Iniciar implementação" só é aceito entre 15 minutos antes do início e o fim da janela; fora disso, só o `gestor_de_mudancas` inicia, com justificativa. Qualquer estado antes de `em_implementacao` pode ir a `cancelada`.

**Critérios de aceite**

- **Dado** a CHG0000412 `agendada` para 09/12/2026 22:00, **Quando** o responsável (sem papel `gestor_de_mudancas`) tenta iniciar a implementação às 18:00, **Então** o servidor recusa; **e quando** Juliana, gestora de mudanças, inicia às 18:00, **Então** o sistema pede a justificativa e a registra na atividade.

### RF-132 Mudança padrão a partir de modelo pré-aprovado

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas (mantém modelos)
- **Regras:** RN-252, RN-253 (mudancas)
- **Descrição:** o gestor de mudanças mantém modelos de mudança padrão com descrição, planos, CTASK, serviços e grupo. O agente cria a CHG escolhendo o modelo; os campos vêm preenchidos e só a janela e os campos marcados como editáveis podem mudar. A mudança vai a `agendada` sem aprovação.

**Critérios de aceite**

- **Dado** o modelo "Reiniciar serviço de impressão" ativo, **Quando** Rafael cria uma CHG a partir dele com janela hoje 19:00 a 19:15, **Então** a CHG0000420 nasce `agendada`, com as duas CTASK do modelo, sem aprovação.
- **Dado** um modelo desativado, **Quando** uma chamada tenta criar CHG a partir dele, **Então** recebe 422 "Modelo inativo".

### RF-133 Avaliação de risco e impacto

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-258, RN-259, RN-260 (mudancas)
- **Descrição:** em `avaliacao`, a mudança normal responde ao questionário de risco de RN-258, que soma de 0 a 18 pontos: 0 a 5 `baixo`, 6 a 11 `medio`, 12 a 18 `alto`. O `gestor_de_mudancas` pode subir o risco calculado com justificativa, nunca baixar. O risco define o caminho de aprovação (RF-134).

**Critérios de aceite**

- **Dado** o questionário da CHG0000412 com pontuação 9, **Quando** Juliana conclui a avaliação, **Então** o risco fica `medio` e, ao enviar para aprovação, as APR seguem a tabela de risco médio.
- **Dado** a CHG0000412 com risco calculado `medio`, **Quando** Juliana tenta mudar para `baixo`, **Então** a opção não existe e a chamada direta é recusada.

### RF-134 Aprovação da mudança normal e comitê de mudanças

- **Fase:** MVP
- **Papéis:** gestor_de_mudancas, aprovadores designados
- **Regras:** RN-265, RN-266, RN-267, RN-270, RN-271 (mudancas); RN-405, RN-415, RN-416 (aprovacoes-e-delegacao)
- **Descrição:** ao passar de `avaliacao` para `aguardando_aprovacao`, as APR seguem o risco: `baixo`, grupo "Gestores de mudança" em modo "qualquer um"; `medio`, dono do serviço principal e depois "Gestores de mudança" em "qualquer um"; `alto`, dono do serviço principal e depois o comitê de mudanças (CAB) em modo "maioria". Solicitante e responsável da CHG são excluídos das APR. O CAB é um grupo marcado como comitê, com dia e horário de reunião informativos e pauta formada pelas APR pendentes do CAB. Aprovada, a CHG vai a `agendada`; rejeitada, volta a `rascunho` com o motivo.

**Critérios de aceite**

- **Dado** a CHG0000412 com risco `medio`, **Quando** o dono do serviço "Rede local" aprova com a ressalva "Avisar a recepção" e um membro de "Gestores de mudança" aprova, **Então** a CHG vai a `agendada` e a ressalva aparece no topo da mudança.
- **Dado** um agente que não é aprovador designado, **Quando** tenta aprovar a CHG0000412 por chamada direta, **Então** recebe 403.
- **Dado** Juliana como responsável da CHG0000412 e membro de "Gestores de mudança", **Quando** as APR são criadas, **Então** nenhuma APR é designada a ela.

### RF-135 Mudança emergencial

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-268, RN-269 (mudancas)
- **Descrição:** a emergencial vai de `rascunho` direto a `aguardando_aprovacao`, sem `avaliacao`, com um único nível: grupo "Gestores de mudança" em modo "qualquer um". Exige vínculo com o INC que a motivou ou justificativa (ex.: vulnerabilidade divulgada). Ao enviar, os gestores de mudança são notificados por todos os canais, sem agrupamento. Pode ser implementada logo após a aprovação; a revisão posterior é obrigatória e a CHG não fecha sem ela.

**Critérios de aceite**

- **Dado** o INC0004540 P1, **Quando** Rafael registra a CHG0000425 emergencial "Rollback da atualização do ERP" vinculada a ele, **Então** a APR vai ao grupo "Gestores de mudança" e a primeira aprovação vale.
- **Dado** a CHG0000425 sem vínculo com INC e sem justificativa, **Quando** Rafael tenta enviar para aprovação, **Então** vê "Ligue a mudança emergencial a um incidente ou escreva a justificativa".

### RF-136 Tarefas de mudança

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-276, RN-277 (mudancas)
- **Descrição:** CTASK de planejamento, implementação, teste e revisão, com ordem e paralelismo como no modelo de tarefas (RF-160). CTASK de implementação ficam `pendente` até a CHG entrar em `em_implementacao`.

**Critérios de aceite**

- **Dado** a CHG0000412 `agendada` com a CTASK0000981 "Aplicar firmware" de implementação, **Quando** a CHG vai a `em_implementacao`, **Então** a CTASK0000981 passa de `pendente` para `aberta` e aparece na fila do grupo "Redes".

### RF-137 Calendário de mudanças

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas, coordenador
- **Regras:** RN-261 (mudancas)
- **Descrição:** página `/mudancas/calendario` com visões de mês, semana e lista, filtros por serviço, grupo, tipo, risco e estado, e as janelas de congelamento e de manutenção sobrepostas. Cada mudança mostra número, título, janela e cor por estado (com texto ou ícone, nunca só cor). Navegável por teclado.

**Critérios de aceite**

- **Dado** as mudanças CHG0000409 e CHG0000412 agendadas para 09/12/2026, **Quando** Juliana abre a visão de semana, **Então** vê as duas no dia 09 com horário e o ícone de conflito na CHG0000412.

### RF-138 Detecção de conflito

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-261, RN-262 (mudancas)
- **Descrição:** duas CHG estão em conflito quando compartilham pelo menos um serviço (principal ou afetado) e as janelas se sobrepõem, considerando CHG em `avaliacao`, `aguardando_aprovacao`, `agendada` e `em_implementacao`. O conflito é calculado ao salvar janela ou serviços e aparece nas duas CHG e no calendário. Não bloqueia: para avançar de estado com conflito, quem avança marca "Ciente do conflito com CHG0000409" e escreve a justificativa, que o comitê vê na aprovação. Congelamento é tratado em RF-139.

**Critérios de aceite**

- **Dado** a CHG0000409 "Troca de nobreak" no serviço "Rede local" em 09/12/2026 21:00 a 23:00, **Quando** Juliana salva a CHG0000412 no mesmo serviço para 22:00 a 23:30, **Então** as duas mostram o conflito e o calendário marca ambas.
- **Dado** a CHG0000412 em conflito, **Quando** Juliana tenta enviar para aprovação sem marcar "Ciente do conflito" e sem justificativa, **Então** o servidor recusa a transição.

### RF-139 Janelas de congelamento e exceção

- **Fase:** MVP
- **Papéis:** gestor_de_mudancas, administrador
- **Regras:** RN-263, RN-264 (mudancas)
- **Descrição:** o `gestor_de_mudancas` e o administrador cadastram congelamentos: nome, início, fim, abrangência (todos os serviços ou lista) e motivo. CHG padrão e normal com janela sobreposta a congelamento que abranja algum dos seus serviços não vão a `agendada` nem a `aguardando_aprovacao`. CHG emergencial pode, com aviso registrado. O `gestor_de_mudancas` pode conceder exceção a uma CHG normal específica, com justificativa auditada e visível no calendário. Janelas de manutenção recorrentes por serviço ficam no cadastro do serviço (RF-338) e aparecem no calendário como informação.

**Critérios de aceite**

- **Dado** o congelamento "Fechamento contábil de dezembro" de 28/12/2026 a 05/01/2027 para todos os serviços, **Quando** alguém tenta enviar para aprovação uma mudança normal com janela em 30/12/2026, **Então** o servidor recusa com "A janela cai no congelamento Fechamento contábil de dezembro (28/12 a 05/01). Escolha outra janela."
- **Dado** a mesma mudança, **Quando** Juliana concede exceção com justificativa, **Então** só essa CHG pode avançar e o calendário mostra a exceção.

### RF-140 Resultado e revisão pós-implementação

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-278, RN-279, RN-283 (mudancas)
- **Descrição:** em `em_revisao`, o responsável preenche o `resultado` (`sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`), início e fim reais e observações. `falha` e `revertida` exigem descrição e oferecem "Criar problema". O gestor de mudanças fecha a CHG.

**Critérios de aceite**

- **Dado** a CHG0000412 em `em_revisao`, **Quando** Juliana registra resultado `revertida` sem descrição, **Então** o fechamento fica bloqueado com "Descreva o que levou à reversão".

### RF-141 Incidente causado por mudança

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-282 (mudancas); RN-023 (regras-gerais); RN-179 (incidentes)
- **Descrição:** vínculo `causado_por` de INC para CHG. A página da CHG mostra os INC causados; o indicador entra no painel gerencial (RF-305). Ao registrar um INC num serviço com CHG fechada nas últimas 48 horas, o sistema sugere a mudança como possível causa.

**Critérios de aceite**

- **Dado** a CHG0000412 fechada em 09/12/2026 23:20 no serviço "Rede local", **Quando** Rafael registra às 08:10 de 10/12 um INC no serviço "Rede local", **Então** o painel lateral mostra "Mudança recente neste serviço: CHG0000412" com o botão "Marcar como causa".

### RF-142 Aviso de mudança agendada aos interessados

- **Fase:** Fase 2
- **Papéis:** gestor_de_mudancas
- **Regras:** sem regra específica de aviso de mudança (Fase 2); calendário em RN-261 (mudancas); eventos em RN-450 (notificacoes-e-automacoes)
- **Descrição:** envio de aviso aos usuários de um serviço e publicação automática de aviso no portal antes da janela (padrão 24 horas antes).

### RF-143 Pauta do comitê de mudanças

- **Fase:** Fase 2
- **Papéis:** gestor_de_mudancas
- **Regras:** RN-266 (mudancas); RN-527 (grupos-e-times)
- **Descrição:** pauta gerada com as mudanças de risco alto aguardando aprovação, votação durante a reunião e ata exportável.

### RF-144 Mudança aberta e fechada por CI/CD

- **Fase:** Fase 2
- **Papéis:** conta de integração
- **Regras:** RN-284 (mudancas); P-009
- **Descrição:** o pipeline de implantação abre uma mudança padrão a partir de um modelo e a fecha com o resultado da implantação, pela API.


## 6. Tarefas e aprovações (RF-160 a RF-179)

Regras de referência: `03-regras-de-negocio/requisicoes-itens-e-tarefas.md` (RN-100 a RN-149), `03-regras-de-negocio/aprovacoes-e-delegacao.md` (RN-400 a RN-449). Estados das tarefas: `pendente`, `aberta`, `em_atendimento`, `em_espera`, `concluida`, `nao_concluida`, `cancelada`. Estados da APR: `pendente`, `aprovada`, `rejeitada`, `cancelada`.

### RF-160 Modelo de tarefas sequencial e paralelo

- **Fase:** MVP
- **Papéis:** administrador (define), agente (executa)
- **Regras:** RN-090, RN-091, RN-094, RN-097 (catalogo-e-carrinho); RN-107, RN-108, RN-113 (requisicoes-itens-e-tarefas); P-002
- **Descrição:** cada item de catálogo tem um modelo de tarefas organizado em etapas. Tarefas da mesma etapa são criadas em paralelo; a etapa seguinte só abre quando todas as tarefas da etapa atual estão terminais. Cada tarefa do modelo define título, descrição, grupo, responsável opcional, obrigatoriedade e SLA de tarefa. Todas as SCTASK são criadas na submissão (ou na aprovação), as das etapas futuras em `pendente`.

**Critérios de aceite**

- **Dado** o item "Admissão de colaborador" com etapa 1 "Criar conta de rede" (Acessos e Identidade) e etapa 2 com "Entregar notebook" (Suporte de Campo) e "Liberar crachá" (Facilities) em paralelo, **Quando** o RITM0001340 é aprovado, **Então** a SCTASK da etapa 1 nasce `aberta` e as duas da etapa 2 nascem `pendente`.
- **Dado** o mesmo RITM, **Quando** a SCTASK da etapa 1 vai a `concluida`, **Então** as duas SCTASK da etapa 2 passam a `aberta` ao mesmo tempo e seus relógios de SLA começam.
- **Dado** a SCTASK obrigatória da etapa 1 encerrada como `nao_concluida`, **Quando** isso acontece, **Então** as tarefas da etapa 2 vão a `cancelada` com o motivo "Etapa anterior não concluída" e o RITM vai a `nao_concluido`.

### RF-161 Condição simples em tarefa do modelo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-092 (catalogo-e-carrinho); RN-107 (requisicoes-itens-e-tarefas)
- **Descrição:** cada tarefa do modelo pode ter uma condição baseada nas respostas do formulário (mesmos operadores de RF-010). Se a condição é falsa na submissão, a tarefa não é criada. Grupo da tarefa pode vir de uma variável do tipo "referência a grupo".

**Critérios de aceite**

- **Dado** a tarefa "Configurar VPN" com condição "Trabalho remoto = Sim", **Quando** o RITM0001341 é submetido com "Trabalho remoto = Não", **Então** a tarefa não é criada e a etapa seguinte não espera por ela.

### RF-162 Ciclo de vida comum das tarefas

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-108, RN-110, RN-112, RN-113, RN-114, RN-123 (requisicoes-itens-e-tarefas); RN-329 (prioridade-sla-escalonamento)
- **Descrição:** SCTASK, ITASK, PTASK e CTASK compartilham estados e transições: `pendente` para `aberta` (automático), `aberta` para `em_atendimento`, `em_atendimento` e `em_espera` entre si (com motivo), e encerramento em `concluida`, `nao_concluida` (com motivo) ou `cancelada`. Tarefa `pendente` não conta SLA e não pode ser assumida.

**Critérios de aceite**

- **Dado** a SCTASK0002048 em `pendente`, **Quando** um agente tenta assumi-la, **Então** vê "Esta tarefa aguarda SCTASK0002047" e a atribuição não muda.

### RF-163 Tarefa avulsa criada pelo agente

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-116 (requisicoes-itens-e-tarefas); RN-159 (incidentes); RN-211 (problemas); RN-276 (mudancas)
- **Descrição:** em RITM, INC, PRB e CHG não terminais, o agente cria tarefas avulsas com grupo, responsável, descrição e posição (paralela à etapa atual ou nova etapa ao fim).

**Critérios de aceite**

- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael cria a ITASK0000120 "Verificar regra de firewall" para "Redes", **Então** a ITASK nasce `aberta` com o contexto do INC visível ao grupo "Redes" (título, descrição, notas públicas e privadas do INC).

### RF-164 Aprovação como entidade ligável a qualquer registro

- **Fase:** MVP
- **Papéis:** aprovador, agente, administrador
- **Regras:** RN-400, RN-410, RN-411 (aprovacoes-e-delegacao)
- **Descrição:** APR é uma entidade própria com número, registro alvo (RITM, CHG, PRB, INC, KB na fase 2), aprovador designado, estado, decisão, comentário, data e canal da decisão. O agente pode pedir uma aprovação avulsa em qualquer registro não terminal. Aprovador não é papel: a designação dá acesso de leitura ao registro alvo enquanto a APR existir.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana pede aprovação avulsa de "Contratar suporte do fornecedor" ao gerente Marcos Oliveira, **Então** é criada a APR0003320 `pendente` ligada ao PRB0000087 e Marcos passa a ver o PRB em modo leitura.

### RF-165 Regras de aprovação por item de catálogo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-401, RN-402, RN-404, RN-405, RN-415, RN-417 (aprovacoes-e-delegacao)
- **Descrição:** cada item define zero ou mais níveis de aprovação. Cada nível tem a fonte do aprovador: gestor do beneficiário, gestor do solicitante, dono do serviço, pessoa específica, membros de um grupo, ou pessoa indicada numa variável. Níveis rodam em série; dentro do nível, o modo é "todos" ou "qualquer um" (RN-405); o modo "maioria" fica para a Fase 2 (P-048). Ninguém aprova pedido em que é solicitante ou beneficiário: a aprovação sobe para o gestor dessa pessoa (RN-415). As aprovações são por RITM: três beneficiários geram três conjuntos independentes.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com nível 1 "gestor do beneficiário" e nível 2 "dono do serviço ERP", **Quando** o RITM0001311 é aprovado no nível 1 por Henrique Lopes, **Então** a APR do nível 2 é criada para o dono do serviço e o RITM continua em `aguardando_aprovacao`.
- **Dado** o beneficiário Diego sem gestor cadastrado, **Quando** o RITM0001313 é submetido, **Então** a aprovação vai ao aprovador substituto do item (sequência de substituição de RN-415) e a atividade registra "Gestor do beneficiário não cadastrado".
- **Dado** Henrique Lopes, gestor de Bruno, pedindo "Acesso ao ERP" para Bruno, **Quando** a regra "gestor do beneficiário" resolveria Henrique, **Então** a APR vai ao gestor de Henrique com a nota "Aprovador original é o solicitante".

### RF-166 Resultado do nível e do conjunto

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-405, RN-406, RN-407, RN-409, RN-411 (aprovacoes-e-delegacao)
- **Descrição:** "qualquer um": a primeira aprovação encerra o nível e cancela as demais APR do nível; o nível só é rejeitado se todas rejeitarem. "Todos": uma rejeição encerra o nível como rejeitado; aprovação exige todas. "Maioria": aprova com mais da metade e rejeita quando a maioria não é mais alcançável (RN-406). Padrão: "todos" para pessoa única, "qualquer um" para grupo. Rejeição em qualquer nível encerra o conjunto como rejeitado (RF-065). Decisão é final; o aprovador não muda o voto.

**Critérios de aceite**

- **Dado** o nível com regra "qualquer um" e três aprovadores do grupo "Segurança da Informação", **Quando** o primeiro aprova, **Então** as outras duas APR vão a `cancelada` com "Decidido por outro aprovador" e o nível termina aprovado.

### RF-167 Decidir aprovação pelo app, e-mail, Slack e Teams

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-408, RN-424, RN-425, RN-426, RN-427 (aprovacoes-e-delegacao)
- **Descrição:** o aprovador decide pela página `/aprovacoes/APR0003310`, pelos botões do e-mail (link assinado de uso único, válido por 72 horas, que abre a página de confirmação com sessão obrigatória e nunca decide sozinho), ou pelos botões do cartão no Slack, que decidem dentro do chat, e no Teams, que no MVP abrem a página de confirmação do FeedSM (P-022, RF-384). Rejeitar exige comentário. A APR guarda o canal da decisão.

**Critérios de aceite**

- **Dado** Henrique Lopes recebendo o e-mail da APR0003310, **Quando** clica em "Aprovar" no e-mail, **Então** abre a página da aprovação já com a sessão (ou após login), confirma com um clique e a APR registra canal "e-mail".
- **Dado** um link de aprovação encaminhado para outra pessoa, **Quando** essa pessoa abre o link autenticada com a própria conta, **Então** vê "Este link não é mais válido. Abra suas aprovações no FeedSM." sem nenhuma informação do pedido.
- **Dado** o filtro antivírus do servidor de e-mail abrindo o link "Aprovar", **Quando** a requisição chega, **Então** nada é decidido e a APR continua `pendente`.

### RF-168 Delegação de aprovações

- **Fase:** MVP
- **Papéis:** solicitante (qualquer usuário), administrador
- **Regras:** RN-418, RN-419, RN-420, RN-421, RN-422 (aprovacoes-e-delegacao)
- **Descrição:** a pessoa define um delegado e um período (início e fim) em "Meu perfil". Durante o período, novas APR vão ao delegado e as pendentes podem ser transferidas. O administrador pode configurar delegação em nome de outra pessoa, com registro na auditoria. A decisão registra "por Ana Ribeiro, em delegação de Henrique Lopes".

**Critérios de aceite**

- **Dado** Henrique com delegação para Ana Ribeiro de 15/12/2026 a 05/01/2027, **Quando** o RITM0001350 gera aprovação em 20/12/2026, **Então** a APR vai a Ana e a página mostra "Delegada por Henrique Lopes".
- **Dado** Henrique tentando delegar para si mesmo ou para um usuário inativo, **Quando** salva, **Então** vê "Escolha uma pessoa ativa diferente de você".

### RF-169 Lembrete e expiração de aprovação

- **Fase:** MVP
- **Papéis:** aprovador, solicitante
- **Regras:** RN-412, RN-413, RN-414 (aprovacoes-e-delegacao)
- **Descrição:** lembrete ao aprovador depois de 2 dias úteis sem decisão (configurável por item). Expiração opcional por item (ex.: 10 dias úteis), com o resultado configurado: rejeitar automaticamente ou escalar ao gestor do aprovador.

**Critérios de aceite**

- **Dado** a APR0003311 criada em 01/12/2026 09:00 e lembrete de 2 dias úteis, **Quando** chega 03/12/2026 09:00 sem decisão, **Então** o aprovador recebe o lembrete pelos canais preferidos e a atividade do RITM registra o envio.

### RF-170 Minhas aprovações

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-403, RN-421 (aprovacoes-e-delegacao)
- **Descrição:** página `/aprovacoes` com as APR pendentes da pessoa (diretas e por delegação), ordenadas por antiguidade, com resumo do pedido (item, beneficiário, respostas relevantes) e decisão em lote para aprovações do mesmo item.

**Critérios de aceite**

- **Dado** Henrique com três APR pendentes do item "Acesso ao ERP", **Quando** seleciona as três e aprova em lote, **Então** cada APR é decidida individualmente, com registro próprio na atividade de cada RITM.

### RF-171 Minhas tarefas

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-108 (requisicoes-itens-e-tarefas); RN-712 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** lista única das tarefas atribuídas à pessoa (SCTASK, ITASK, PTASK, CTASK), com registro pai, SLA da tarefa e estado. Faz parte das filas (RF-200).

**Critérios de aceite**

- **Dado** Fernanda com SCTASK0002070 e ITASK0000121 atribuídas, **Quando** abre "Minhas tarefas", **Então** vê as duas ordenadas pelo vencimento do SLA de tarefa.

### RF-172 Aprovação de artigo e de outros alvos

- **Fase:** Fase 2
- **Papéis:** aprovador
- **Regras:** RN-410 (aprovacoes-e-delegacao); RN-730 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** uso da mesma entidade APR para revisão de artigos (RF-288) e para regras de aprovação em incidentes e problemas definidas por automação (RF-260).


## 7. Notas, atividade e feed do usuário (RF-180 a RF-199)

Regras de referência: `03-regras-de-negocio/notas-publicas-e-privadas.md` (RN-350 a RN-399), `03-regras-de-negocio/notificacoes-e-automacoes.md` (RN-450 a RN-499). Decisões e riscos: D-011, P-004, R-001.

### RF-180 Nota pública

- **Fase:** MVP
- **Papéis:** agente, solicitante, beneficiário, observador
- **Regras:** RN-350, RN-351, RN-369 (notas-publicas-e-privadas); RN-455 (notificacoes-e-automacoes)
- **Descrição:** nota pública faz parte da conversa com solicitante, beneficiário e observadores. Gera notificação conforme as regras (RF-255) e aparece no portal e no feed dessas pessoas. Texto com formatação básica (negrito, lista, link, código), sanitizado no servidor.

**Critérios de aceite**

- **Dado** o INC0004512, **Quando** Rafael publica a nota pública "Pode testar a VPN agora?", **Então** Carla recebe e-mail com o texto e o link do registro, vê a nota no portal e no feed.

### RF-181 Nota privada

- **Fase:** MVP
- **Papéis:** agente, coordenador, auditor (leitura)
- **Regras:** RN-350, RN-351, RN-352 (notas-publicas-e-privadas); P-004
- **Descrição:** nota privada (rótulo "Nota privada", glossário) é visível só a quem tem acesso de time ao registro. O editor deixa a escolha inconfundível: abas "Nota privada" e "Resposta ao solicitante", fundo e borda distintos, ícone de cadeado e rótulo "Visível só para a equipe". Para agentes, o editor abre em "Nota privada". O botão de envio da resposta pública mostra o destino ("Enviar resposta para Carla Mendes e 1 pessoa em cópia"). Trocar de aba mantém o texto e muda cor e rótulo. Nota privada nunca vira pública.

**Critérios de aceite**

- **Dado** Rafael escrevendo no INC0004512 com a aba "Nota privada" ativa, **Quando** envia "Usuário é VIP, priorizar", **Então** a nota aparece com fundo distinto e cadeado para a equipe e Carla não a vê no portal.
- **Dado** a solicitante Carla, **Quando** consulta o INC0004512 por chamada direta à API REST do banco com a própria sessão, **Então** a resposta não contém a nota privada nem a contagem de notas privadas.

### RF-182 Privacidade da nota privada em toda saída

- **Fase:** MVP
- **Papéis:** todos
- **Regras:** RN-355, RN-356, RN-357, RN-358, RN-359, RN-373 (notas-publicas-e-privadas); RN-580 (integracoes, saída); RN-761 (kanban-conhecimento-relatorios-e-busca); R-001
- **Descrição:** texto, trecho, anexo, nome de anexo e contagem de nota privada nunca saem para quem não tem acesso de time, em nenhum caminho, e nunca saem por canal externo, inclusive canais de grupo de agentes no Slack e no Teams. A garantia está no banco (RLS e separação física, P-004) e em cada canal, com teste automatizado por canal. Exceções controladas: a notificação no app ao responsável e aos mencionados traz trecho (o app aplica RLS); a exportação por agente com acesso inclui notas privadas só se ele marcar "Incluir notas privadas", com rodapé de aviso e auditoria; a API só entrega nota privada a chave com o escopo sensível `notas_privadas:ler`, concedido com confirmação de um segundo administrador (RN-558).

**Critérios de aceite**

- **Dado** o INC0004512 com a nota privada "Senha provisória: Feed@2026", **Quando** o sistema envia qualquer e-mail, mensagem de Slack ou Teams, inclusive ao canal do grupo "Redes", **Então** nenhuma mensagem contém o texto: o canal recebe só "Nova nota privada de Rafael Souza no INC0004512" com link.
- **Dado** um webhook de saída inscrito em `registro.atualizado`, **Quando** a nota privada é criada, **Então** não existe evento de nota privada no catálogo de webhooks e o payload de qualquer evento não inclui notas privadas.
- **Dado** Carla, **Quando** busca "Feed@2026", exporta "Minhas solicitações" ou abre o próprio feed, **Então** nenhum resultado, linha ou item de feed contém o texto, e o registro não aparece como resultado por causa desse termo.

### RF-183 Linha do tempo de atividade

- **Fase:** MVP
- **Papéis:** agente, solicitante (parte pública)
- **Regras:** RN-003, RN-015 (regras-gerais); RN-366, RN-370 (notas-publicas-e-privadas)
- **Descrição:** cada registro tem uma linha do tempo única com notas, mudanças de estado, de prioridade, de grupo e de responsável, aprovações, vínculos, anexos e eventos de SLA, em ordem cronológica, com filtros "só notas", "só mudanças de campo" e "tudo". O solicitante vê apenas notas públicas, mudanças de estado público e anexos públicos.

**Critérios de aceite**

- **Dado** o INC0004512 reatribuído de "Service Desk N1" para "Redes" às 10:42, **Quando** Rafael abre a atividade, **Então** vê "Rafael Souza mudou o grupo de Service Desk N1 para Redes. Motivo: Falha no concentrador VPN" com data e hora em `America/Sao_Paulo`.
- **Dado** Carla no portal, **Quando** abre o mesmo INC, **Então** não vê o nome do grupo nem o motivo da reatribuição.

### RF-184 Menção a colegas

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-362, RN-363 (notas-publicas-e-privadas); RN-456 (notificacoes-e-automacoes)
- **Descrição:** digitar `@` sugere pessoas: em nota privada, só quem lê notas privadas daquele registro; em resposta ao solicitante, qualquer pessoa que leia o registro. A menção gera notificação e evento no feed. Em nota privada, o trecho vai só na notificação do app; por e-mail, Slack e Teams vai apenas o aviso sem conteúdo. Menção não concede acesso: mencionar alguém sem acesso grava a nota sem o vínculo, a pessoa não é notificada e o autor vê "Ana Ribeiro não tem acesso a este registro e não foi notificada". Mencionar um grupo notifica o coordenador do grupo.

**Critérios de aceite**

- **Dado** Rafael escrevendo nota privada no INC0004512, **Quando** menciona `@Juliana Prado`, **Então** Juliana recebe no app "Rafael mencionou você no INC0004512" com o trecho, e por e-mail recebe só "Você foi mencionada numa nota privada do INC0004512" com o link.
- **Dado** a menção a uma pessoa sem acesso ao registro, **Quando** a nota é gravada, **Então** a pessoa não recebe nada e o autor vê o aviso.

### RF-185 Anexos em notas e registros

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-013 (regras-gerais); RN-360 (notas-publicas-e-privadas); P-015
- **Descrição:** anexo herda a visibilidade da nota em que entrou (público ou privado). Download por URL assinada de curta duração gerada no servidor após conferir o acesso.

**Critérios de aceite**

- **Dado** o anexo `log-vpn.txt` numa nota privada, **Quando** Carla tenta abrir a URL assinada copiada de um agente depois de expirada, **Então** recebe acesso negado; e a lista de anexos do portal não mostra o arquivo.

### RF-186 Resposta do solicitante pelo portal e por e-mail

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-353, RN-354 (notas-publicas-e-privadas); RN-011 (regras-gerais); RN-577, RN-578 (integracoes)
- **Descrição:** solicitante e beneficiário respondem pelo portal ou respondendo ao e-mail de notificação (threading, RF-379). A resposta entra como nota pública com autor e canal. Resposta a registro em estado terminal que não reabre (`fechado`, `fechada`, `cancelado`, `cancelada`, `rejeitado`) não vira nota: nasce um registro novo vinculado como `relacionado` ao anterior e a pessoa recebe o novo número (RN-011).

**Critérios de aceite**

- **Dado** o e-mail da nota pública do INC0004512, **Quando** Carla responde "Testei, funcionou", **Então** a resposta aparece como nota pública de Carla com canal "e-mail", sem o histórico citado do e-mail anterior.
- **Dado** o INC0004512 em `fechado`, **Quando** Carla responde ao último e-mail dele com "Voltou a falhar", **Então** nasce o INC0004575 com vínculo `relacionado` ao INC0004512, o INC0004512 não recebe nota e Carla recebe a confirmação com o número INC0004575.

### RF-187 Feed pessoal

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-037, RN-038 (regras-gerais); RN-355 (notas-publicas-e-privadas); D-011
- **Descrição:** página `/feed` com a linha do tempo dos registros em que a pessoa está envolvida: como solicitante, beneficiária, observadora, responsável, membro do grupo atribuído (opcional, desligado por padrão para não inundar) e aprovadora. Itens: nota pública, nota privada (só para quem tem acesso de time), mudança de estado, aprovação pedida ou decidida, menção, SLA em risco (só time). Cada item mostra registro, autor, resumo e horário relativo, com link.

**Critérios de aceite**

- **Dado** Carla com a REQ0001024 e o RITM0001311 concluído às 14:05, **Quando** abre o feed às 14:20, **Então** vê "Acesso ao ERP para Bruno Costa foi concluído, há 15 minutos" no topo.
- **Dado** Rafael com acesso de time ao INC0004512, **Quando** Juliana adiciona uma nota privada, **Então** a nota aparece no feed de Rafael e não aparece no feed de Carla.

### RF-188 Filtros do feed

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-039 (regras-gerais); D-011
- **Descrição:** filtros "Tudo", "Meus pedidos", "Meu trabalho", "Menções" e "Aprovações" (RN-039), mais "só não lidos". O feed mostra os últimos 90 dias em páginas de 30 eventos; eventos mais antigos ficam no histórico do registro. Marcar como lido individualmente ou tudo. Os filtros escolhidos ficam salvos na preferência.

**Critérios de aceite**

- **Dado** Juliana com o filtro "Menções" ativo, **Quando** volta ao feed no dia seguinte, **Então** o filtro continua aplicado e o indicador mostra "Filtro: Menções".

### RF-189 Feed e registros em tempo real

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-037, RN-038 (regras-gerais); RN-710 (kanban-conhecimento-relatorios-e-busca); RNF-009
- **Descrição:** novos itens de feed, notas e mudanças de estado no registro aberto chegam sem recarregar a página, por canal de tempo real que respeita as mesmas regras de visibilidade das consultas. Itens novos entram com o aviso "3 novas atualizações" em vez de deslocar a lista (sem mudar o layout sob o cursor). Mecanismo do Supabase Realtime com RLS: a verificar em https://supabase.com/docs/guides/realtime/authorization.

**Critérios de aceite**

- **Dado** Carla com o feed aberto, **Quando** o agente publica nota pública no INC0004512, **Então** em até 5 segundos aparece "1 nova atualização" no topo do feed.
- **Dado** Carla com o feed aberto, **Quando** um agente publica nota privada no mesmo INC, **Então** nenhum evento chega ao navegador de Carla.

### RF-190 Pessoas em cópia

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-036 (regras-gerais)
- **Descrição:** o agente adiciona pessoas em cópia (lista de observação) num INC ou RITM; o solicitante pode adicionar colegas que tenham acesso ao mesmo portal. Pessoa em cópia recebe notificações de nota pública e mudança de estado e lê o registro como um beneficiário, sem reabrir nem cancelar. Registros sensíveis não aceitam pessoas em cópia.

**Critérios de aceite**

- **Dado** Carla adicionando Bruno em cópia do INC0004512, **Quando** o agente publica nota pública, **Então** Bruno recebe a notificação e vê a conversa pública, sem ver notas privadas.
- **Dado** o RITM0001402 do item sensível "Desligamento de colaborador", **Quando** o agente tenta adicionar alguém em cópia, **Então** a ação não está disponível e a chamada direta é recusada.

### RF-191 Edição e exclusão de nota

- **Fase:** MVP
- **Papéis:** autor da nota, auditor (leitura da trilha)
- **Regras:** RN-364, RN-365, RN-371 (notas-publicas-e-privadas)
- **Descrição:** o autor edita ou exclui a própria nota por até 15 minutos; ninguém edita nota de outra pessoa, nem o administrador. A edição mostra "editada às 10:14" e guarda a versão anterior na auditoria. A exclusão é lógica: aparece "Nota excluída por Rafael Souza às 10:05", o conteúdo fica na auditoria e os anexos deixam de gerar URL. Nota pública já enviada por e-mail não é "desenviada"; a tela avisa antes de excluir.

**Critérios de aceite**

- **Dado** a nota pública de Rafael publicada às 10:00, **Quando** ele tenta editar às 10:20, **Então** a opção "Editar" não aparece e a chamada direta é recusada.

### RF-192 Respostas prontas

- **Fase:** Fase 2
- **Papéis:** agente, coordenador
- **Regras:** RN-369 (notas-publicas-e-privadas); sem regra específica de respostas prontas
- **Descrição:** textos padrão por grupo com variáveis (`{{solicitante.nome}}`, `{{registro.numero}}`) inseridos no editor de notas.


## 8. Kanban e filas (RF-200 a RF-219)

Regras de referência: `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`, seção 1 (RN-700 a RN-719); guardas de transição em `04-workflows/workflows-por-tipo.md`; filas de grupo em RN-528 (grupos-e-times).

### RF-200 Filas de trabalho

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-528 (grupos-e-times); RN-712, RN-713 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** filas prontas: "Atribuídos a mim", "Do meu grupo sem responsável", "Do meu grupo", "Minhas tarefas" (RF-171) e "Minhas aprovações" (RF-170). Ordem padrão: vencimento do SLA mais próximo, depois prioridade, depois antiguidade. Colunas: número, título, tipo, prioridade, estado, responsável, SLA restante, última atualização. Paginação conforme RN-713 (50 linhas por página, por cursor).

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" com INC0004512 (P2, vence em 40 min) e INC0004514 (P3, vence em 3 h), **Quando** Rafael abre "Do meu grupo", **Então** o INC0004512 aparece antes do INC0004514.
- **Dado** a agente Fernanda, que não é do "Service Desk N1", **Quando** tenta abrir a fila desse grupo pela URL, **Então** vê a fila vazia com a mensagem "Você não faz parte deste grupo" e nenhum registro é retornado pela consulta.

### RF-201 Filtros, ordenação e listas salvas

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-712, RN-715 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** filtros por tipo, estado, prioridade, grupo, responsável, serviço, categoria, canal, SLA (em dia, em risco, violado) e período, refletidos na query string (compartilhável). A pessoa salva combinações como "listas salvas" pessoais. Ordenação por qualquer coluna, com lista fechada de colunas permitidas no servidor.

**Critérios de aceite**

- **Dado** Juliana na fila com filtro prioridade P1 e P2 e SLA "em risco", **Quando** salva como "Críticos em risco", **Então** a lista aparece no menu lateral e a URL `/filas/do-meu-grupo?prioridade=P1,P2&sla=em-risco` reproduz a mesma visão.
- **Dado** a URL com `ordenar=senha_hash`, **Quando** a página carrega, **Então** a ordenação volta ao padrão e nenhum erro de banco é exibido.

### RF-202 Assumir registro

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-006, RN-010 (regras-gerais)
- **Descrição:** "Assumir" atribui o registro ao agente, que precisa ser membro do grupo. Se outro agente assumiu no mesmo instante, vale o primeiro e o segundo vê "Já assumido por Ana Ribeiro".

**Critérios de aceite**

- **Dado** o INC0004514 sem responsável, **Quando** Rafael e Ana clicam "Assumir" com 200 ms de diferença, **Então** o INC fica com Rafael e Ana recebe "Já assumido por Rafael Souza", sem sobrescrita.

### RF-203 Kanban com colunas por estado

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-700, RN-701, RN-703, RN-704 (kanban-conhecimento-relatorios-e-busca); `04-workflows/workflows-por-tipo.md`
- **Descrição:** o quadro kanban mostra uma coluna por estado do tipo de registro (rótulos configuráveis, RF-339). Quadros com tipos mistos (ex.: equipe com INC e SCTASK) usam as colunas normalizadas "Novo ou aberto", "Em atendimento", "Em espera" e "Resolvido ou concluído", com o mapeamento de RN-701. Colunas de estados terminais mostram só os registros recentes, na janela de RN-704 (7 dias para RITM, tarefas e INC; 30 dias para PRB e CHG).

**Critérios de aceite**

- **Dado** o quadro do grupo "Redes" com tipo "Incidente", **Quando** Juliana o abre, **Então** vê as colunas Novo, Em atendimento, Em espera, Resolvido e Concluído (últimos 7 dias), com Cancelado oculta por padrão.

### RF-204 Visões por equipe, por tipo e por pai

- **Fase:** MVP
- **Papéis:** agente, coordenador, gestor_de_mudancas
- **Regras:** RN-702, RN-703 (kanban-conhecimento-relatorios-e-busca); RN-115 (requisicoes-itens-e-tarefas)
- **Descrição:** três visões: por equipe (registros e tarefas do grupo), por tipo (todos os registros visíveis de um tipo) e por pai (as tarefas de um RITM, INC, PRB ou CHG). A visão por pai respeita RF-062: um agente vê só as tarefas a que tem acesso.

**Critérios de aceite**

- **Dado** a CHG0000412 com quatro CTASK, **Quando** Juliana abre "Kanban da mudança", **Então** vê as quatro CTASK distribuídas por estado, com a CTASK0000981 em "Pendente" até a implementação começar.

### RF-205 Raias

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-705 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** o quadro pode ser dividido em raias horizontais por responsável, prioridade, tipo ou serviço, com raia "Sem responsável" quando a divisão for por responsável. Raias podem ser recolhidas.

**Critérios de aceite**

- **Dado** o quadro de "Redes" com raias por responsável, **Quando** Juliana arrasta um cartão da raia "Sem responsável" para a raia "Marcos Lima", **Então** o registro é atribuído a Marcos Lima, desde que ele seja membro do grupo.

### RF-206 Limite de WIP opcional

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-706 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** o coordenador define limite de trabalho em andamento por coluna nos grupos que coordena (RN-706). Coluna acima do limite fica destacada com ícone e texto "5 de 4". O limite avisa e não bloqueia no MVP; limite por raia e limite que bloqueia, com exceção para P1, ficam para a Fase 2 (RF-213, RN-707).

**Critérios de aceite**

- **Dado** a coluna "Em atendimento" com limite 4 e 4 cartões, **Quando** Rafael arrasta o quinto cartão, **Então** a movimentação acontece, a coluna mostra "5 de 4" com ícone de alerta e o leitor de tela anuncia "Limite de trabalho em andamento excedido".

### RF-207 Transições válidas ao arrastar

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-708 (kanban-conhecimento-relatorios-e-busca); RN-018 (regras-gerais); `04-workflows/workflows-por-tipo.md`
- **Descrição:** ao começar a arrastar, as colunas de destino inválidas ficam desabilitadas. Soltar em coluna que exige dado (motivo de espera, código de resolução, motivo de não conclusão) abre um diálogo com os campos obrigatórios; cancelar o diálogo devolve o cartão. A validação final é do servidor; em caso de recusa, o cartão volta e aparece a mensagem.

**Critérios de aceite**

- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael solta o cartão em "Em espera", **Então** abre o diálogo "Motivo da espera" e o cartão só muda de coluna depois da escolha.
- **Dado** o INC0004512 em `novo`, **Quando** Rafael tenta soltar o cartão em "Fechado", **Então** a coluna está desabilitada e nada acontece.
- **Dado** outro agente que fechou o registro segundos antes, **Quando** Rafael solta o cartão em "Em espera", **Então** o servidor recusa, o cartão volta à coluna atualizada e aparece "Este registro mudou. Quadro atualizado".

### RF-208 Conteúdo do cartão

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-711 (kanban-conhecimento-relatorios-e-busca); RN-324 (prioridade-sla-escalonamento)
- **Descrição:** cartão com número, título (duas linhas), prioridade (rótulo e cor), responsável (iniciais e nome acessível), indicador de SLA (tempo restante, ícone e cor), quantidade de tarefas abertas e marcador de incidente grave. Densidade compacta ou confortável segue a preferência (RF-425).

**Critérios de aceite**

- **Dado** o INC0004512 com SLA de resolução em 85%, **Quando** aparece no quadro, **Então** o cartão mostra "Vence em 36 min" com ícone de relógio e cor de atenção, e o texto acessível "SLA de resolução em risco, vence em 36 minutos".

### RF-209 Quadro em tempo real

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-710 (kanban-conhecimento-relatorios-e-busca); RNF-009
- **Descrição:** mudanças feitas por outras pessoas, pelo sistema ou por integração aparecem no quadro aberto no prazo de RN-710 (até 5 segundos no p95), sem recarregar e sem mover o cartão que a pessoa está arrastando. Se o canal de tempo real cair, o quadro avisa e passa a consultar a cada 30 segundos.

**Critérios de aceite**

- **Dado** Juliana e Rafael com o quadro de "Redes" aberto, **Quando** Rafael move o INC0004512 para "Em espera", **Então** o cartão muda de coluna na tela de Juliana em até 5 segundos.

### RF-210 Mover cartões pelo teclado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-709 (kanban-conhecimento-relatorios-e-busca); RNF-059, RNF-064
- **Descrição:** todo movimento possível por arrasto é possível por teclado: foco no cartão, tecla de ação abre "Mover para" com as colunas válidas; setas navegam entre cartões. Anúncios em região viva para leitor de tela.

**Critérios de aceite**

- **Dado** o foco no cartão do INC0004514, **Quando** Rafael aciona "Mover para" e escolhe "Em atendimento", **Então** o cartão muda de coluna, o foco permanece nele e o leitor anuncia "INC0004514 movido para Em atendimento".

### RF-211 Ações em lote na fila

- **Fase:** MVP
- **Papéis:** coordenador, agente
- **Regras:** RN-714 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** seleção de várias linhas para atribuir, reatribuir grupo, mudar prioridade (coordenador) ou adicionar nota. Cada registro é validado individualmente; o resultado mostra quantos foram alterados e quais falharam e por quê. Limite por lote conforme RN-714 (100 registros).

**Critérios de aceite**

- **Dado** 10 INC selecionados, 2 deles já fechados, **Quando** Juliana reatribui todos para "Redes", **Então** 8 são reatribuídos e a mensagem diz "8 alterados. 2 não alterados: INC0004501 e INC0004503 estão fechados".

### RF-212 Quadros salvos e compartilhados

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-716 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** o coordenador salva quadros com filtros, raias e limites e os compartilha com o grupo; quem abre vê só os registros a que tem acesso.

### RF-213 WIP com bloqueio

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-707 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** opção de limite de WIP que bloqueia novas entradas na coluna, com exceção para P1, incidente grave e transições do sistema (RN-707).


## 9. Prioridade, SLA e escalonamento (RF-220 a RF-249)

Regras de referência: `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-300 a RN-349). Decisões: D-007, P-014. A tela de configuração está em RF-337; aqui fica o comportamento.

### RF-220 Matriz impacto x urgência e prioridade do item

- **Fase:** MVP
- **Papéis:** agente, administrador (configura em RF-350)
- **Regras:** RN-300, RN-301 (prioridade-sla-escalonamento); RN-096, RN-330 (catalogo-e-carrinho e prioridade-sla-escalonamento)
- **Descrição:** a prioridade de INC e PRB é calculada por impacto (`alto`, `medio`, `baixo`) e urgência (`alta`, `media`, `baixa`). O RITM nasce com a prioridade padrão do item de catálogo (fábrica P3), que o agente pode alterar depois com recálculo de SLA. Matriz de fábrica (fonte: RN-300):

| Impacto \ Urgência | alta | media | baixa |
| --- | --- | --- | --- |
| alto | P1 | P2 | P3 |
| medio | P2 | P3 | P4 |
| baixo | P3 | P4 | P4 |

**Critérios de aceite**

- **Dado** o INC0004512 com impacto `medio` e urgência `alta`, **Quando** é salvo, **Então** a prioridade fica P2 e o campo prioridade não é editável diretamente pelo agente.
- **Dado** o item "Acesso ao ERP" com prioridade padrão P3, **Quando** o RITM0001311 é criado, **Então** nasce P3 e usa a definição de SLA de RITM P3 ou a específica do item.

### RF-221 Ajuste manual de prioridade

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-302 (prioridade-sla-escalonamento)
- **Descrição:** o coordenador pode sobrepor a prioridade calculada com motivo obrigatório (mínimo 10 caracteres); o `gestor_de_mudancas` pode fazer o mesmo em CHG e CTASK. A sobreposição fica marcada no registro ("P1, ajustada por Juliana Prado"), congela o recálculo por impacto e urgência até "Voltar à prioridade calculada" e recalcula os SLA (RF-230).

**Critérios de aceite**

- **Dado** o INC0004514 P3, **Quando** Juliana ajusta para P2 com "Diretoria afetada", **Então** a prioridade passa a P2 com o marcador de ajuste e a justificativa entra na atividade.
- **Dado** Rafael, com papel `agente` apenas, **Quando** tenta sobrepor a prioridade por chamada direta, **Então** o servidor recusa com "Só o coordenador do grupo pode ajustar a prioridade fora da matriz. Altere o impacto ou a urgência, ou peça ao coordenador."

### RF-222 Definições de SLA por tipo, prioridade e nível

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-303, RN-305, RN-306, RN-309 (prioridade-sla-escalonamento); D-007
- **Descrição:** uma definição de SLA tem nome, alvo (tipo de registro), métrica (resposta ou resolução), condições de aplicação (prioridade, item de catálogo, serviço, grupo, categoria), duração, calendário, nível (pedido ou tarefa), condições de início, pausa e parada, limiares de alerta e ações de escalonamento. Cada definição aplicável gera um relógio por registro.

**Critérios de aceite**

- **Dado** a definição "Resolução INC P2" com 8 horas úteis no calendário "Comercial SP", **Quando** o INC0004512 nasce P2 às 09:00 de uma segunda-feira útil, **Então** o relógio de resolução vence às 17:00 do mesmo dia (expediente 08:00 a 18:00).

### RF-223 SLA padrão ITIL de fábrica

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-303, RN-318, RN-319 (prioridade-sla-escalonamento); D-007
- **Descrição:** a instalação nasce com as 20 definições da tabela de RN-303, ativas, editáveis e desativáveis (nunca apagadas, para preservar histórico). Resumo (a fonte dos valores é RN-303):

| Tipo | P1 | P2 | P3 | P4 |
| --- | --- | --- | --- | --- |
| INC (resposta / resolução) | 15 min / 4 h corridas | 30 min / 8 h úteis | 4 h / 24 h úteis | 8 h / 40 h úteis |
| RITM (resposta / resolução, úteis) | 1 h / 8 h | 4 h / 16 h | 8 h / 40 h | 16 h / 80 h |
| SCTASK (resolução, úteis) | 4 h | 8 h | 24 h | 40 h |
| ITASK (resolução) | 2 h corridas | 4 h úteis | 16 h úteis | 32 h úteis |
| PRB (resposta: sair de `novo`, úteis) | 4 h | 8 h | 24 h | 40 h |

PTASK, CTASK, CHG e REQ não têm SLA de fábrica (CHG segue a janela planejada; REQ não tem relógio próprio). O calendário de fábrica é "Expediente padrão": segunda a sexta, 08:00 a 18:00, no fuso da instalação (RN-318), com os feriados nacionais carregados para revisão do administrador (RN-319).

**Critérios de aceite**

- **Dado** uma instalação recém-provisionada, **Quando** Marcos abre "SLA" na administração, **Então** vê as 20 definições de RN-303 ativas e marcadas como "Padrão FeedSM".
- **Dado** a definição "Incidente P4", **Quando** Marcos tenta apagá-la, **Então** a única opção é "Desativar", com o aviso "Registros existentes mantêm o relógio já iniciado".

### RF-224 SLA criado pelo administrador

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-305, RN-308 (prioridade-sla-escalonamento); RN-538 (painel de administração); D-007
- **Descrição:** o administrador cria, edita, duplica e desativa definições próprias. Edição vale para relógios criados depois; relógios em andamento mantêm a versão da definição com que nasceram. Pré-visualização mostra o vencimento calculado para um horário de exemplo.

**Critérios de aceite**

- **Dado** Marcos criando "Resolução ERP crítico" com 2 horas no calendário 24x7 para o serviço "ERP" e prioridade P1, **Quando** usa a pré-visualização com início em 05/12/2026 23:00, **Então** vê vencimento em 06/12/2026 01:00.
- **Dado** a definição "Incidente P2" alterada de 8 para 6 horas úteis às 11:00, **Quando** o INC0004512, criado às 09:00, é consultado, **Então** seu relógio continua com 8 horas úteis.

### RF-225 Seleção do SLA aplicável

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-306, RN-307 (prioridade-sla-escalonamento)
- **Descrição:** para cada métrica e nível, vale a definição ativa mais específica que casa com o registro (item ou serviço antes de prioridade genérica), com desempate pela ordem definida pelo administrador. O registro mostra qual definição foi aplicada e por quê.

**Critérios de aceite**

- **Dado** as definições "Incidente P1" (genérica) e "Resolução ERP crítico" (serviço ERP, P1), **Quando** um INC P1 do serviço ERP é criado, **Então** o relógio de resolução usa "Resolução ERP crítico" e a aba SLA mostra "Aplicada por: serviço ERP e prioridade P1".

### RF-226 Calendários de expediente e feriados

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-318, RN-319, RN-320 (prioridade-sla-escalonamento); P-014
- **Descrição:** calendários com fuso, dias e faixas de horário por dia da semana (mais de uma faixa por dia, ex.: 08:00 a 12:00 e 13:00 a 18:00), feriados (data, nome, recorrente anual ou não) e exceções. Datas guardadas em UTC; cálculo no fuso do calendário.

**Critérios de aceite**

- **Dado** o calendário "Comercial SP" com feriado em 25/12/2026, **Quando** um relógio de 4 horas úteis começa em 24/12/2026 (quinta) às 16:00, **Então** vence em 28/12/2026 (segunda) às 10:00.

### RF-227 Pausa do relógio

- **Fase:** MVP
- **Papéis:** agente, administrador
- **Regras:** RN-314, RN-315, RN-329 (prioridade-sla-escalonamento)
- **Descrição:** o relógio pausa quando o registro entra em `em_espera` com motivo configurado como "pausa SLA" (padrão de RN-314: `aguardando_usuario`, `aguardando_aprovacao` e `aguardando_mudanca` pausam; `aguardando_fornecedor` e `outro` não pausam). Tarefas em `pendente` não têm relógio. O tempo pausado é registrado e somado ao vencimento ao retomar.

**Critérios de aceite**

- **Dado** o INC0004512 P2 com SLA de resolução de 8 horas úteis e 3 horas consumidas, **Quando** o agente muda para `em_espera` com motivo `aguardando_usuario` às 14:32, **Então** o relógio pausa e o painel de SLA mostra "Pausado desde 14:32".
- **Dado** o mesmo INC, **Quando** volta a `em_atendimento` às 16:32 do mesmo dia, **Então** o vencimento é empurrado em 2 horas úteis e o histórico mostra a pausa de 14:32 a 16:32.

### RF-228 Usuário vê o SLA do pedido

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-309, RN-310 (prioridade-sla-escalonamento)
- **Descrição:** no portal, o solicitante vê só o SLA de nível "pedido" do RITM ou do INC, apresentado como data prevista ("Previsto para 10/12/2026 até 18:00") e estado ("No prazo", "Pausado: aguardando sua resposta", "Atrasado"). Nunca vê SLA de tarefa, nome da definição nem percentual consumido.

**Critérios de aceite**

- **Dado** o RITM0001311 com SLA de pedido vencendo em 10/12/2026 18:00 e a SCTASK0002047 com SLA de tarefa vencendo em 08/12/2026 12:00, **Quando** Carla abre o item no portal, **Então** vê apenas "Previsto para 10/12/2026 até 18:00".

### RF-229 Time vê o SLA da tarefa

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-309 (prioridade-sla-escalonamento)
- **Descrição:** na SCTASK e na ITASK (que têm SLA de fábrica) e na PTASK e CTASK (quando o administrador criar definição para elas), o agente vê o SLA de tarefa como principal e o SLA do pedido pai como referência ("Pedido vence em 10/12 18:00"). Filas e kanban ordenam pelo SLA de tarefa para tarefas e pelo SLA de pedido para registros.

**Critérios de aceite**

- **Dado** a SCTASK0002047, **Quando** a agente Fernanda abre a tarefa, **Então** vê "SLA da tarefa: vence 08/12 12:00 (40%)" em destaque e "SLA do pedido: 10/12 18:00" em segundo plano.

### RF-230 Recalcular SLA ao mudar prioridade

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-321, RN-322 (prioridade-sla-escalonamento)
- **Descrição:** ao mudar a prioridade, a definição aplicável é reavaliada para os relógios ainda não parados; a nova meta vale a partir do início original e o tempo decorrido é mantido. Se o tempo decorrido já supera a nova meta, o relógio fica `violado` com o indicador "violado por reclassificação". Relógios de resposta já parados não mudam.

**Critérios de aceite**

- **Dado** o INC0004514 P3 aberto às 09:00 de 07/12/2026, **Quando** às 11:00 vira P2 (resolução 8 horas úteis), **Então** o novo vencimento é 17:00 do mesmo dia e a auditoria registra meta anterior e nova.
- **Dado** o mesmo INC com 9 horas úteis decorridas, **Quando** vira P2, **Então** o relógio fica `violado` com o indicador "violado por reclassificação".

### RF-231 Alertas de limiar

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-323, RN-324, RN-325 (prioridade-sla-escalonamento); RN-450, RN-453 (notificacoes-e-automacoes)
- **Descrição:** limiares de fábrica: em 50% notifica o responsável (ou o grupo, se não houver responsável); em 75% notifica o coordenador e o responsável e marca "SLA em risco" na fila e no kanban; em 100% o relógio fica `violado`, a violação é gravada sem possibilidade de edição (aceita justificativa do coordenador) e o coordenador é notificado. A verificação roda ao menos a cada minuto.

**Critérios de aceite**

- **Dado** o INC0004512 com resolução de 8 horas úteis iniciada às 09:00, **Quando** chega 13:00 (50%), **Então** Rafael recebe "INC0004512 atingiu 50% do prazo de resolução. Vence às 17:00." em até 2 minutos.
- **Dado** o mesmo INC, **Quando** chega 15:00 (75%), **Então** Juliana, coordenadora, é notificada e o cartão mostra o selo "SLA em risco".

### RF-232 Escalonamento automático

- **Fase:** MVP
- **Papéis:** sistema, coordenador
- **Regras:** RN-325, RN-326 (prioridade-sla-escalonamento)
- **Descrição:** em 100%, registro sem responsável é atribuído ao coordenador do grupo; registro com responsável continua com ele e só gera notificação. Cada definição pode desligar a reatribuição. Grupo sem coordenador: notifica os administradores e não reatribui. Subir prioridade automaticamente fica para a fase 2 (RF-235). O escalonamento aparece na atividade e incrementa o nível de escalonamento do registro (0, 1, 2).

**Critérios de aceite**

- **Dado** o INC0004570 sem responsável no grupo "Redes", coordenado por Juliana Prado, **Quando** o SLA de resolução vence, **Então** o relógio fica `violado`, Juliana passa a ser a responsável e recebe "INC0004570 violou o SLA de resolução e foi atribuído a você".
- **Dado** o INC0004571 com responsável Rafael Souza, **Quando** o SLA vence, **Então** Rafael continua responsável e Juliana recebe a notificação de violação.

### RF-233 Escalonamento manual

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-328 (prioridade-sla-escalonamento)
- **Descrição:** "Escalar" oferece escalonamento funcional (outro grupo, com motivo) e hierárquico (avisar o coordenador ou gestor do grupo, com motivo), registrados separadamente.

**Critérios de aceite**

- **Dado** o INC0004514, **Quando** Rafael escala hierarquicamente com "Usuário cobra resposta da diretoria", **Então** Juliana recebe a notificação com o motivo e o registro mostra "Escalado para coordenação".

### RF-234 Indicadores de SLA no registro

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-317, RN-332 (prioridade-sla-escalonamento)
- **Descrição:** aba "SLA" com todos os relógios do registro: definição, início, vencimento, consumido, pausas, estado (em dia, em risco, pausado, violado, cumprido, cancelado) e histórico. Estado sempre com texto e ícone, nunca só cor.

**Critérios de aceite**

- **Dado** o INC0004512 com resposta cumprida e resolução pausada, **Quando** Rafael abre a aba SLA, **Então** vê duas linhas: "Resposta: cumprido às 09:12" e "Resolução: pausado desde 14:32, 3 h 00 min consumidas de 8 h".

### RF-235 Subir prioridade por escalonamento

- **Fase:** Fase 2
- **Papéis:** sistema
- **Regras:** RN-302, RN-321, RN-328 (prioridade-sla-escalonamento)
- **Descrição:** ação de escalonamento que sobe a prioridade em um nível, com registro e recálculo de SLA.

### RF-236 Acordos com fornecedores e OLA

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-314 (prioridade-sla-escalonamento)
- **Descrição:** relógios específicos para tempo em `aguardando_fornecedor` (contratos de apoio) e acordos entre grupos internos (OLA), com relatório próprio.


## 10. Notificações e automações (RF-250 a RF-279)

Regras de referência: `03-regras-de-negocio/notificacoes-e-automacoes.md` (RN-450 a RN-499), `07-integracoes/` (RN-550 a RN-599). Decisões: D-005, P-010.

### RF-250 Catálogo de eventos notificáveis

- **Fase:** MVP
- **Papéis:** administrador, sistema
- **Regras:** RN-450, RN-454, RN-457 (notificacoes-e-automacoes)
- **Descrição:** lista fechada de eventos de RN-450, com destinatários e canais ligados de fábrica: registro criado, registro atribuído, nota pública, nota privada para o time (aviso sem conteúdo fora do app), mudança de estado (para o solicitante, só os estados visíveis a ele), aprovação pedida, aprovação decidida, SLA a 50%, SLA em risco (75%) ou violado, menção e incidente grave declarado. Quem causou o evento não é notificado da própria ação. Eventos de lote de demonstração não saem do app.

**Critérios de aceite**

- **Dado** Marcos na tela de regras de notificação, **Quando** abre a lista de eventos, **Então** vê os eventos de RN-450, cada um com os destinatários e canais de fábrica.
- **Dado** Rafael escrevendo nota pública no INC0004512 do qual é responsável, **Quando** a nota é gravada, **Então** Rafael não recebe notificação da própria nota e Carla recebe.

### RF-251 Canal e-mail

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-451, RN-457, RN-462, RN-464, RN-466 (notificacoes-e-automacoes); RN-584, RN-585, RN-586 (integracoes, saída)
- **Descrição:** envio de e-mail transacional com remetente da instalação, assunto com o número do registro entre colchetes (`[INC0004512] VPN não conecta`), cabeçalhos de threading (RF-379), versão HTML e texto, link para o registro, rodapé com "Gerenciar notificações". Provedor a definir por ADR (L-001).

**Critérios de aceite**

- **Dado** a nota pública no INC0004512, **Quando** o e-mail é enviado a Carla, **Então** o assunto é "[INC0004512] VPN não conecta desde as 9h", o corpo contém apenas a nota pública e o link `/portais/central-de-ti/minhas-solicitacoes/INC0004512`.

### RF-252 Notificações no app

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-451, RN-457 (notificacoes-e-automacoes); RN-620 (lgpd)
- **Descrição:** ícone de sino no cabeçalho com contador de não lidas, painel com as últimas 50, marcar como lida, marcar todas, e link para o registro. Chega em tempo real. Notificações antigas ficam pelo prazo de retenção de RN-620 (180 dias, configurável).

**Critérios de aceite**

- **Dado** Juliana com 3 notificações não lidas, **Quando** abre o painel e clica na primeira, **Então** vai ao registro, a notificação fica lida e o contador mostra 2.

### RF-253 Canal Slack

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-467, RN-468 (notificacoes-e-automacoes); RN-580, RN-587, RN-588 (integracoes, saída)
- **Descrição:** o administrador conecta um espaço de trabalho do Slack e associa canais a grupos de atendimento. Eventos de grupo (registro novo no grupo, SLA em risco, incidente grave) vão ao canal; eventos pessoais vão por mensagem direta a quem vinculou a conta. Mensagem com número, título, prioridade, link e botões de ação (RF-384). Mecanismo de app, escopos e mensagens interativas: a verificar em https://api.slack.com/docs.

**Critérios de aceite**

- **Dado** o grupo "Redes" associado ao canal `#redes-chamados`, **Quando** o INC0004512 é atribuído ao grupo, **Então** o canal recebe "INC0004512 P2 VPN não conecta desde as 9h" com os botões "Assumir" e "Abrir no FeedSM".
- **Dado** uma nota privada no INC0004512, **Quando** o evento é processado, **Então** a mensagem no canal diz apenas "Nova nota privada no INC0004512" com link, sem texto, trecho ou anexo, mesmo sendo um canal só de agentes (RN-580).

### RF-254 Canal Microsoft Teams

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-467 (notificacoes-e-automacoes); RN-580, RN-594 (integracoes, saída); P-022
- **Descrição:** no MVP (P-022), mensagens para canais do Teams são enviadas como cartão adaptável para a URL de um fluxo do app Workflows do Teams, cadastrada pelo administrador por canal e guardada cifrada (os conectores de webhook do Office 365 foram aposentados, conforme `07-integracoes/saida-chat-email-whatsapp-sms.md`). Os botões do cartão ("Abrir no FeedSM", "Assumir", "Aprovar") são do tipo que abre URL (`Action.OpenUrl`) e levam à página de confirmação do FeedSM, que exige login e confirmação de um clique; nenhum token de ação vai no link. Ação sem sair do Teams exige bot registrado no Entra ID do cliente e fica para a Fase 2 (RF-390). Mensagem pessoal no Teams exige o bot e fica para a Fase 2 (P-022). Detalhes da plataforma: a verificar em https://learn.microsoft.com/microsoftteams/platform/.

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" associado a um fluxo do canal "Chamados N1", **Quando** um RITM chega ao grupo, **Então** o canal recebe um cartão com número, item e o botão "Assumir", que abre `/requisicoes/RITM0001311/assumir` no FeedSM.
- **Dado** o cartão encaminhado a outra pessoa, **Quando** ela clica "Assumir", **Então** a página exige login e, se ela não for do grupo, mostra "Você não faz parte do grupo Service Desk N1" sem alterar o registro.

### RF-255 Regras de notificação configuráveis

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-471, RN-454 (notificacoes-e-automacoes); RN-540 (painel de administração)
- **Descrição:** para cada evento e tipo de registro, o administrador escolhe destinatários (solicitante, beneficiário, observadores, responsável, grupo atribuído, coordenador do grupo, aprovador, lista fixa) e canais permitidos, com condição simples (prioridade, serviço, grupo). A instalação vem com um conjunto de regras de fábrica. Regras podem ser desativadas, não apagadas.

**Critérios de aceite**

- **Dado** a regra de fábrica "Nota pública adicionada: avisar solicitante e beneficiário por e-mail e no app", **Quando** Marcos acrescenta o canal Slack para prioridade P1, **Então** notas públicas em INC P1 chegam também por mensagem direta no Slack a quem vinculou a conta (no Teams, mensagem pessoal só com o bot da Fase 2, P-022).

### RF-256 Preferências pessoais de notificação

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-452, RN-453 (notificacoes-e-automacoes)
- **Descrição:** cada pessoa liga ou desliga canais por evento dentro do que a regra permite (RF-427). Eventos obrigatórios (aprovação pedida, incidente grave para a lista de crise, pedido de confirmação de resolução) não podem ser desligados no e-mail.

**Critérios de aceite**

- **Dado** Rafael desligando o e-mail de "Atribuído ao grupo", **Quando** um INC chega ao grupo dele, **Então** ele recebe só no app e no Slack, conforme a preferência.

### RF-257 Modelos de mensagem

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-465, RN-457 (notificacoes-e-automacoes); RN-584 (integracoes, saída)
- **Descrição:** modelos editáveis por evento e canal, com variáveis de uma lista fechada (`{{registro.numero}}`, `{{registro.titulo}}`, `{{solicitante.nome}}`, `{{nota.texto_publico}}`, `{{sla.previsto}}`, `{{link}}`). Não existe variável que leve texto de nota privada a destinatário de solicitante. Pré-visualização com registro de exemplo.

**Critérios de aceite**

- **Dado** Marcos editando o modelo "Item concluído", **Quando** tenta usar `{{nota.texto_privado}}` num modelo destinado ao solicitante, **Então** a gravação é recusada com "Variável não permitida para este destinatário".

### RF-258 Fila de envio, reenvio e registro de entrega

- **Fase:** MVP
- **Papéis:** sistema, administrador
- **Regras:** RN-470 (notificacoes-e-automacoes); RN-581, RN-582, RN-583 (integracoes, saída)
- **Descrição:** toda notificação externa entra numa fila persistida gravada na mesma transação da mudança (outbox, RN-581) com tentativas para falha temporária (até 5, com espera de 1, 5, 15, 60 e 240 minutos). Falha definitiva (endereço inexistente, conta desvinculada) não é repetida e marca o canal da pessoa como "com problema". Na hora do envio, a permissão do destinatário é conferida de novo; sem permissão, a entrega fica `suprimida`. Webhooks de saída têm política própria (RF-381). O administrador vê o registro de entregas por canal (enviado, falhou, descartado) com o erro do provedor resumido, sem o corpo da mensagem.

**Critérios de aceite**

- **Dado** o Slack indisponível às 10:00, **Quando** a primeira tentativa falha, **Então** o envio é tentado de novo às 10:01, 10:06 e assim por diante, e após a quinta falha aparece como "Falhou" no registro de entregas.

### RF-259 Ações automáticas fixas dos workflows

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-102 (requisicoes-itens-e-tarefas); RN-108 (requisicoes-itens-e-tarefas); RN-170 (incidentes); RN-315 (prioridade-sla-escalonamento); P-010
- **Descrição:** no MVP, as automações são as ações fixas descritas nos workflows: estado derivado da REQ, abertura de etapas do modelo de tarefas, fechamento automático de INC resolvido, retorno de `em_espera` ao receber resposta do usuário, cancelamento em cascata, propagação de resolução a filhos, alertas e escalonamento de SLA, lembretes de aprovação. Nenhuma regra "quando X, então Y" configurável.

**Critérios de aceite**

- **Dado** o administrador da instalação MVP, **Quando** procura "Automações" na administração, **Então** vê a lista das ações fixas acima com descrição e parâmetros editáveis (prazos), sem editor de regras.

### RF-260 Automações "quando X, então Y"

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-480, RN-481, RN-482 (notificacoes-e-automacoes); P-010
- **Descrição:** regras com gatilho (registro criado, campo alterado, tempo decorrido, SLA em limiar, nota recebida), condições (campos do registro) e ações (RF-261), com ordem de execução e ativação por regra.

### RF-261 Ações disponíveis em automação

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-483, RN-486 (notificacoes-e-automacoes)
- **Descrição:** atribuir grupo ou pessoa, mudar prioridade, adicionar nota pública ou privada a partir de modelo, criar tarefa, pedir aprovação, adicionar observador, notificar, chamar webhook de saída.

### RF-262 Simulação de automação

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-487 (notificacoes-e-automacoes)
- **Descrição:** executar a regra em modo simulação sobre um registro existente, mostrando o que mudaria sem gravar.

### RF-263 Proteção contra laço de automação

- **Fase:** Fase 2
- **Papéis:** sistema
- **Regras:** RN-485 (notificacoes-e-automacoes)
- **Descrição:** conforme RN-485: a automação não dispara por mudança feita por ela mesma; a cadeia para depois de 5 execuções encadeadas no mesmo registro; cada automação executa no máximo 100 vezes por hora e, acima disso, é desativada e o administrador é avisado.

### RF-264 Resumo diário

- **Fase:** Fase 2
- **Papéis:** todos os usuários
- **Regras:** sem regra específica de resumo diário (Fase 2); agrupamento em RN-462 (notificacoes-e-automacoes)
- **Descrição:** opção de receber eventos de baixa urgência agrupados num e-mail diário em horário escolhido.

### RF-265 Horário silencioso

- **Fase:** Fase 2
- **Papéis:** todos os usuários
- **Regras:** RN-472 (notificacoes-e-automacoes)
- **Descrição:** faixa de horário em que notificações pessoais por Slack (e por Teams, quando houver o bot) são retidas, exceto P1 e incidente grave.

### RF-266 WhatsApp e SMS

- **Fase:** Fase 3
- **Papéis:** solicitante, agente
- **Regras:** RN-451 (notificacoes-e-automacoes); D-005
- **Descrição:** canais adicionais para notificações pessoais (atualização de pedido, aprovação pedida), com opt-in explícito e provedor a definir.


## 11. Base de conhecimento e erros conhecidos (RF-280 a RF-299)

Regras de referência: `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`, seção 2 (RN-720 a RN-739); erro conhecido também em RN-207, RN-208 e RN-218 (problemas). Decisão: P-011. Estados: `rascunho`, `publicado`, `arquivado`.

### RF-280 Criar e editar artigo

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-720, RN-721 (kanban-conhecimento-relatorios-e-busca); P-011
- **Descrição:** artigo com título, resumo, corpo em texto formatado (títulos, listas, tabelas, código, imagens), categoria, palavras-chave, serviço relacionado, autor e data da última revisão. Corpo sanitizado no servidor. Número KB por P-005.

**Critérios de aceite**

- **Dado** Rafael Souza, **Quando** cria o artigo "Configurar VPN no Windows 11", **Então** é criado o KB0000150 em `rascunho`, visível só para agentes.

### RF-281 Publicar e arquivar artigo

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-720, RN-729 (kanban-conhecimento-relatorios-e-busca); RN-012 (regras-gerais); P-011
- **Descrição:** no MVP publica, sem fluxo de revisão, quem tem nível de atendimento em KB pelo grupo da categoria do artigo (RF-327), o que inclui o autor e o coordenador desse grupo, e o administrador (RN-720). Arquivar retira de portais, busca e sugestões, mantém o link interno com aviso "Artigo arquivado" e preserva os vínculos com registros. Arquivado não volta a publicado: para reaproveitar o texto, "Duplicar como rascunho" cria um artigo novo (RN-729).

**Critérios de aceite**

- **Dado** o KB0000150 `publicado` e vinculado a 12 incidentes, **Quando** Juliana o arquiva, **Então** ele some do portal e da busca do solicitante, e os 12 incidentes continuam mostrando o vínculo com o aviso de arquivado.

### RF-282 Categorias de conhecimento

- **Fase:** MVP
- **Papéis:** administrador, coordenador
- **Regras:** RN-720, RN-722 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** árvore de categorias com dois níveis, ordenação manual, ícone opcional. Categoria pode ser associada a um ou mais portais.

**Critérios de aceite**

- **Dado** a categoria "Acesso remoto" associada só ao portal "Central de TI", **Quando** Carla abre o portal "Portal do Colaborador RH", **Então** a categoria não aparece.

### RF-283 Visibilidade por portal e público

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-722, RN-723, RN-724 (kanban-conhecimento-relatorios-e-busca); RN-053 (catalogo-e-carrinho); P-007; R-006
- **Descrição:** cada artigo tem visibilidade: interno (só agentes), usuários autenticados de portais escolhidos, ou público (anônimos dos portais públicos escolhidos). O padrão é interno. Mudar para público pede confirmação "Este artigo ficará visível sem login em: Central de TI".

**Critérios de aceite**

- **Dado** o KB0000151 interno, **Quando** um visitante anônimo acessa a URL dele no portal, **Então** recebe 404.
- **Dado** o KB0000150 marcado como público no portal "Central de TI", **Quando** o mesmo visitante acessa a URL, **Então** lê o artigo.

### RF-284 Erro conhecido ligado a problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-725 (kanban-conhecimento-relatorios-e-busca); RN-207, RN-208, RN-218 (problemas)
- **Descrição:** o artigo pode ser marcado como erro conhecido, com campos sintomas, causa e solução de contorno e vínculo obrigatório a um PRB (RF-114). O selo "Erro conhecido" aparece na lista e no INC quando sugerido. Quando o PRB vai a `fechado`, o autor recebe a sugestão de atualizar ou arquivar o artigo.

**Critérios de aceite**

- **Dado** o KB0000162 de erro conhecido ligado ao PRB0000087, **Quando** o PRB0000087 fecha, **Então** o autor recebe "O problema PRB0000087 foi fechado. Revise o erro conhecido KB0000162" com as opções "Atualizar" e "Arquivar".
- **Dado** um artigo marcado como erro conhecido sem PRB, **Quando** o agente tenta publicar, **Então** vê "Ligue o erro conhecido a um problema".

### RF-285 Busca e sugestão de artigos

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-722, RN-726, RN-760 (kanban-conhecimento-relatorios-e-busca); P-018
- **Descrição:** busca por título, resumo, corpo e palavras-chave com dicionário `portuguese`, respeitando visibilidade. Sugestões automáticas em "Relatar um problema" (RF-014) e no painel do INC (RF-091): até cinco resultados, a partir de 3 caracteres, com erro conhecido do mesmo serviço primeiro (RN-726).

**Critérios de aceite**

- **Dado** os artigos KB0000150 (público) e KB0000162 (interno), **Quando** Carla busca "vpn" no portal, **Então** vê só o KB0000150; **e quando** Rafael busca "vpn" na busca interna, vê os dois.

### RF-286 Vincular artigo a registro

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-728, RN-724 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** vincular artigo a INC, RITM ou PRB, com marcação "usado na resolução". A contagem de usos aparece no artigo. Inserir o link na nota pública só é permitido se o artigo for visível ao solicitante; caso contrário, o sistema avisa.

**Critérios de aceite**

- **Dado** o KB0000162 interno, **Quando** Rafael tenta inserir o link dele numa nota pública para Carla, **Então** vê "Este artigo é interno e não abrirá para a solicitante".

### RF-287 Histórico de versões do artigo

- **Fase:** MVP
- **Papéis:** agente, auditor
- **Regras:** RN-721 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** cada publicação gera uma versão com autor e data; é possível comparar duas versões e restaurar uma anterior (gera nova versão).

**Critérios de aceite**

- **Dado** o KB0000150 na versão 4, **Quando** Juliana restaura a versão 2, **Então** é criada a versão 5 com o conteúdo da 2 e o histórico mostra "Restaurada da versão 2 por Juliana Prado".

### RF-288 Fluxo de revisão e aprovação de artigo

- **Fase:** Fase 2
- **Papéis:** agente, coordenador, aprovador
- **Regras:** RN-730 (kanban-conhecimento-relatorios-e-busca); RN-410, RN-415 (aprovacoes-e-delegacao); P-011
- **Descrição:** publicação exige aprovação (APR) de revisor do grupo dono da categoria; artigos públicos exigem dois revisores.

### RF-289 Avaliação do artigo

- **Fase:** Fase 2
- **Papéis:** solicitante, agente
- **Regras:** RN-731 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** "Este artigo ajudou?" com sim ou não e comentário opcional, e lista de artigos com pior avaliação para o coordenador.

### RF-290 Validade e revisão periódica

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-731 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** data de revisão por artigo (padrão 12 meses) com lembrete ao autor e lista de artigos vencidos.


## 12. Relatórios e painéis (RF-300 a RF-319)

Regras de referência: `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`, seção 3 (RN-740 a RN-759), com as definições exatas de cada métrica; cumprimento de SLA em RN-332 (prioridade-sla-escalonamento). Decisão: P-012.

### RF-300 Painel operacional

- **Fase:** MVP
- **Papéis:** agente, coordenador, administrador, auditor
- **Regras:** RN-740, RN-746 (kanban-conhecimento-relatorios-e-busca); P-012
- **Descrição:** página `/paineis/operacional` com visão do dia para os grupos da pessoa (todos os grupos para administrador e auditor). Atualiza a cada 60 segundos ou por tempo real. Cada número é um link para a fila filtrada correspondente.

**Critérios de aceite**

- **Dado** Juliana coordenadora de "Redes" e "Infraestrutura N2", **Quando** abre o painel operacional, **Então** vê os indicadores apenas desses dois grupos, com o seletor "Todos os meus grupos" ativo.

### RF-301 Indicadores do painel operacional

- **Fase:** MVP
- **Papéis:** coordenador, agente
- **Regras:** RN-741, RN-742, RN-743, RN-744, RN-745 (kanban-conhecimento-relatorios-e-busca); RN-332 (prioridade-sla-escalonamento)
- **Descrição:** cartões e gráficos: abertos por prioridade, sem responsável, backlog por idade (menos de 1 dia, 1 a 3, 4 a 7, mais de 7 dias), SLA em risco (a partir de 75%) e violados hoje, com as definições exatas de RN-741 a RN-745, volume criado e resolvido por dia nos últimos 14 dias, volume por canal, incidentes graves ativos, aprovações pendentes há mais de 2 dias úteis, cumprimento de SLA dos últimos 30 dias por definição e desvios por artigo (RF-014). Gráficos com tabela alternativa acessível.

**Critérios de aceite**

- **Dado** o grupo "Redes" com 3 registros em risco, **Quando** Juliana clica no cartão "SLA em risco: 3", **Então** vai à fila `/filas/do-meu-grupo?sla=em-risco` com os 3 registros.
- **Dado** um gráfico de volume por dia, **Quando** a pessoa usa leitor de tela, **Então** encontra a opção "Ver como tabela" com os mesmos valores.

### RF-302 Filtros do painel

- **Fase:** MVP
- **Papéis:** coordenador, administrador
- **Regras:** RN-746 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** filtros por grupo, tipo de registro, serviço e período (hoje, 7 dias, 30 dias, intervalo), refletidos na URL.

**Critérios de aceite**

- **Dado** Marcos filtrando o serviço "ERP" e 30 dias, **Quando** copia a URL e envia a Juliana, **Então** Juliana vê o mesmo filtro, limitado aos grupos a que ela tem acesso.

### RF-303 Painel respeita permissões

- **Fase:** MVP
- **Papéis:** todos os papéis com acesso a painel
- **Regras:** RN-740 (kanban-conhecimento-relatorios-e-busca); RN-031 (regras-gerais); RN-665 (regras-gerais, modo demonstração)
- **Descrição:** todo número, gráfico e lista é calculado só sobre registros visíveis à pessoa, inclusive itens sensíveis (RF-007). Não há agregado calculado com chave secreta e entregue sem filtro.

**Critérios de aceite**

- **Dado** 4 RITM sensíveis de "Desligamento de colaborador" abertos hoje, **Quando** Rafael (sem acesso sensível) vê "Volume criado hoje", **Então** o número não inclui os 4 registros.

### RF-304 Exportação de listas em CSV

- **Fase:** MVP
- **Papéis:** agente, coordenador, administrador, auditor
- **Regras:** RN-752, RN-753 (kanban-conhecimento-relatorios-e-busca); RN-358 (notas-publicas-e-privadas); RN-031 (regras-gerais)
- **Descrição:** exportação em CSV (UTF-8 com BOM, separador ponto e vírgula) de filas e listas com as colunas visíveis, respeitando a RLS de quem exporta, até o limite de linhas de RN-752 (10.000) e a frequência de RN-753 (20 por hora por agente). Notas privadas só entram pela RN-358; dados pessoais além de nome e e-mail não entram na exportação padrão. Toda exportação é registrada na auditoria (quem, filtro, quantidade). Valores que começam com `=`, `+`, `-`, `@`, tabulação ou retorno de carro recebem um apóstrofo no início para evitar execução de fórmula na planilha.

**Critérios de aceite**

- **Dado** Juliana exportando "Do meu grupo" com 230 linhas, **Quando** o arquivo é gerado, **Então** contém 230 linhas, nenhuma nota privada, e a auditoria registra "Exportação CSV, 230 linhas, filtro grupo=Redes".
- **Dado** um título de INC "=HYPERLINK(...)", **Quando** é exportado, **Então** a célula começa com apóstrofo e não é interpretada como fórmula.

### RF-305 Painel gerencial

- **Fase:** Fase 2
- **Papéis:** coordenador, administrador, auditor
- **Regras:** RN-747, RN-748, RN-749, RN-750, RN-751 (kanban-conhecimento-relatorios-e-busca); P-012
- **Descrição:** MTTR por prioridade e grupo (RN-747), tempo médio de primeira resposta (RN-748), taxa de reabertura e taxa de recorrência (INC do mesmo solicitante e serviço em até 7 dias, RN-749), cumprimento de SLA por mês, taxa de sucesso de mudanças por tipo (RN-750), incidentes causados por mudança (RN-751), volume de requisições por item, satisfação (RF-094), backlog de problemas e erros conhecidos.

### RF-306 Painéis pessoais configuráveis

- **Fase:** Fase 2
- **Papéis:** agente, coordenador
- **Regras:** RN-755 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** a pessoa monta o próprio painel com blocos de uma biblioteca (contagem, gráfico, lista) a partir de filtros salvos.

### RF-307 Painel do agente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-746 (kanban-conhecimento-relatorios-e-busca); RN-324 (prioridade-sla-escalonamento)
- **Descrição:** painel pessoal fixo `/paineis/meu-trabalho` com: atribuídos a mim por estado, minhas tarefas, minhas aprovações, SLA em risco meu e resolvidos por mim nos últimos 7 dias. Pode ser escolhido como página inicial (RF-424).

**Critérios de aceite**

- **Dado** Rafael com 6 registros atribuídos, 1 em risco, **Quando** abre "Meu trabalho", **Então** vê "6 atribuídos" e "1 em risco" com link para cada lista.

### RF-308 Relatório agendado por e-mail

- **Fase:** Fase 3
- **Papéis:** coordenador, administrador
- **Regras:** RN-755 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** envio periódico de um painel ou lista em PDF ou CSV para destinatários internos com acesso aos dados.


## 13. Administração, acessos, usuários e grupos (RF-320 a RF-369)

Regras de referência: `06-acessos-e-administracao/` (RN-500 a RN-549), `05-dados/retencao-e-lgpd.md` (RN-600 a RN-649), `03-regras-de-negocio/regras-gerais.md` (RN-001 a RN-049). Decisões: D-004, P-001, P-006, P-013, P-017. Toda tela desta seção fica sob `/administracao` e exige o papel `administrador`, salvo indicação; toda gravação gera entrada na auditoria (RF-343).

### RF-320 Painel de administração

- **Fase:** MVP
- **Papéis:** administrador, auditor (leitura de "Auditoria" e de "Privacidade e retenção")
- **Regras:** RN-532, RN-533, RN-543, RN-544 (painel de administração)
- **Descrição:** área `/administracao` com seções: Usuários, Grupos, Papéis, Portais, Catálogo, Formulários e modelos de tarefas, SLA e calendários, Categorias e serviços, Estados e motivos, Notificações, Integrações, Chaves de API, Autenticação, Marca, Parâmetros, Privacidade e retenção, Auditoria, Modo demonstração, Checklist de go-live (nomes das telas conforme `06-acessos-e-administracao/painel-de-administracao.md`). A autorização é conferida em cada página e cada Server Action, não só no menu. O `auditor` vê só "Auditoria" e "Privacidade e retenção", em leitura (RN-532, RN-543, RF-352); o administrador vê tudo, menos o conteúdo de registros sensíveis e notas privadas de que não participa (RN-525); coordenador e gestor de mudanças configuram o que lhes cabe fora de `/administracao` (RN-532).

**Critérios de aceite**

- **Dado** Rafael com papel `agente`, **Quando** acessa `/administracao/usuarios`, **Então** recebe 404 e a tentativa é registrada na auditoria.
- **Dado** Patrícia Lima com papel `auditor`, **Quando** abre `/administracao`, **Então** vê apenas as seções "Auditoria" e "Privacidade e retenção", ambas em modo leitura, sem botões de exportar dados de titular, anonimizar ou alterar retenção.
- **Dado** Patrícia Lima, **Quando** envia por chamada direta a ação de alterar a retenção de registros fechados, **Então** o servidor recusa e a tentativa vai para a auditoria.

### RF-321 Cadastro de usuários

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-534 (painel de administração); RN-511 (autenticacao-e-papeis); RN-042 (regras-gerais); RN-616 (lgpd)
- **Descrição:** criar, editar, desativar e reativar usuários com nome, e-mail (único), telefone opcional, cargo, departamento, localização, gestor, fuso, papéis e grupos. Usuário não é apagado: desativar bloqueia o login, encerra as sessões, remove das filas de atribuição automática e preserva o histórico. Exclusão ou anonimização segue RF-352.

**Critérios de aceite**

- **Dado** a usuária ativa Letícia Ramos com 2 registros atribuídos, **Quando** Marcos a desativa, **Então** ela não consegue mais entrar, as sessões abertas são encerradas e Marcos vê "2 registros atribuídos a Letícia continuam com ela. Reatribuir agora?".
- **Dado** um e-mail já cadastrado, **Quando** Marcos tenta criar outro usuário com o mesmo e-mail, **Então** vê "Já existe um usuário com este e-mail".

### RF-322 Convite por e-mail

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-505 (autenticacao-e-papeis); D-004
- **Descrição:** quando ligado (padrão desligado), o administrador convida por e-mail; a pessoa define a senha pelo link do Supabase Auth. Convite expira no prazo do provedor; pode ser reenviado. Sem convite, o administrador cria o usuário e o sistema envia o link de definição de senha. Cadastro aberto (autocadastro) não existe no MVP. Mecanismo de convite do Supabase Auth: a verificar em https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail.

**Critérios de aceite**

- **Dado** convites ligados, **Quando** Marcos convida `bruno.costa@empresa.com.br` com papel `solicitante`, **Então** Bruno recebe o e-mail e, ao concluir, entra já com o papel e os grupos definidos no convite.
- **Dado** qualquer visitante, **Quando** procura uma página de cadastro, **Então** não existe rota de autocadastro e a API de cadastro do Auth está desligada no projeto.

### RF-323 Importação de usuários por CSV

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-513 (autenticacao-e-papeis); RN-534 (painel de administração)
- **Descrição:** importação de até 2.000 linhas (RN-513) com colunas nome, e-mail, departamento, cargo, localização, e-mail do gestor e grupos. Pré-visualização com validação linha a linha, modo "criar novos" ou "criar e atualizar", e relatório final. A importação não envia e-mail sem confirmação explícita.

**Critérios de aceite**

- **Dado** um CSV com 300 linhas, 4 com e-mail inválido, **Quando** Marcos importa, **Então** a pré-visualização mostra "296 válidas, 4 com erro" com o motivo de cada erro, e só as 296 são gravadas ao confirmar.

### RF-324 Estrutura organizacional

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-534 (painel de administração); RN-402 (aprovacoes-e-delegacao)
- **Descrição:** cadastros de departamentos e localizações e o campo gestor no usuário, usados em visibilidade de itens (RF-006), aprovações (RF-165) e pedidos para terceiros (RF-051). Ciclos de gestor (A gestor de B e B gestor de A) são recusados.

**Critérios de aceite**

- **Dado** Henrique gestor de Carla, **Quando** Marcos tenta definir Carla como gestora de Henrique, **Então** vê "Esta escolha cria um ciclo de gestores".

### RF-325 Grupos de atendimento

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-520, RN-521, RN-522 (grupos-e-times)
- **Descrição:** criar, editar e desativar grupos com nome, descrição, e-mail do grupo, membros, coordenadores, calendário de expediente, canal de Slack ou Teams e SLA de tarefa padrão. Grupo desativado não recebe novos registros; os existentes continuam visíveis.

**Critérios de aceite**

- **Dado** o grupo "Redes" com 5 membros, **Quando** Marcos define Juliana Prado como coordenadora, **Então** Juliana passa a ver as ações de coordenação nas filas do grupo.

### RF-326 Hierarquia de grupos

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-523 (grupos-e-times); P-017
- **Descrição:** grupo pode ter um grupo pai (um nível). Com "herdar visibilidade" marcado no pai, coordenadores e membros do pai veem os registros dos filhos. Sem a marcação, a hierarquia serve só para organização e relatórios.

**Critérios de aceite**

- **Dado** o grupo "Infraestrutura" pai de "Redes" e "Servidores", com herança marcada, **Quando** um membro de "Infraestrutura" abre a fila "Do meu grupo e subgrupos", **Então** vê os registros de "Redes" e "Servidores".
- **Dado** o grupo "Redes" já filho de "Infraestrutura", **Quando** Marcos tenta definir um pai para "Infraestrutura" que seja "Redes", **Então** a gravação é recusada por ciclo, e um terceiro nível também é recusado.

### RF-327 Acesso do grupo por tipo de registro

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-524, RN-523, RN-525 (grupos-e-times); RN-115 (requisicoes-itens-e-tarefas)
- **Descrição:** para cada grupo e tipo de registro (REQ, RITM, SCTASK, INC, ITASK, PRB, PTASK, CHG, CTASK, KB), o administrador escolhe um de quatro níveis (`acessos_grupo_tipo.nivel`):

| Nível | Técnico | Lê | Atende (muda estado e campos, escreve nota privada, é destino de atribuição) |
| --- | --- | --- | --- |
| Nenhum | `nenhum` | Nada do tipo pelo grupo, nem os atribuídos (a pessoa continua vendo o que pede, de que é beneficiária, aprovadora ou responsável individual) | Não; o grupo não aparece como destino de atribuição do tipo |
| Ler os atribuídos | `ler_atribuidos` | Registros do tipo atribuídos ao grupo e aos filhos que o grupo herda (RN-523) | Não; o grupo acompanha, mas não altera (ex.: grupo de gestão que só consulta) |
| Atender os atribuídos (padrão, vale quando não há linha) | `atender_atribuidos` | Registros do tipo atribuídos ao grupo e aos filhos herdados | Os mesmos |
| Ler todos do tipo | `ler_todos` | Todos os registros do tipo, exceto sensíveis | Só os atribuídos ao grupo |

Em KB, "atender" significa criar, editar, publicar e arquivar artigos das categorias do grupo (RN-720) e "ler" significa ler rascunhos e arquivados. Registros sensíveis seguem só a lista de grupos com acesso sensível (RN-525, RF-330), que prevalece sobre qualquer nível. O caso da SCTASK (RN-115, P-031) vale em qualquer nível. O papel `gestor_de_mudancas` lê todas as CHG sem depender desta matriz (RN-524). A matriz alimenta as políticas de RLS e as funções de acesso (`pode_ver_tarefa`, `pode_atender_tarefa`); mudanças valem na próxima requisição da pessoa e vão para a auditoria (RN-531). Atender registros de outros grupos (o antigo "atender todos do tipo") não existe no MVP: o caminho é reatribuir.

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" com `ler_todos` em INC e `nenhum` em CHG, **Quando** Rafael abre `/mudancas/CHG0000412`, **Então** recebe 404.
- **Dado** o mesmo grupo com `ler_todos` em INC, **Quando** Rafael abre o INC0004600, atribuído a "Acessos e Identidade", **Então** lê o registro, mas os botões de estado e de nota privada não aparecem e a chamada direta de mudança de estado é recusada.
- **Dado** o grupo "RH Atendimento" com `atender_atribuidos` em RITM, **Quando** um RITM de "Acesso a pastas de RH" é atribuído ao grupo, **Então** os membros do grupo o veem e o atendem, e os de outros grupos sem `ler_todos` em RITM não o veem.
- **Dado** o grupo "Gestão de Problemas" com `ler_atribuidos` em PRB, **Quando** um membro abre o PRB0000087 atribuído ao grupo, **Então** lê o registro e não consegue mudar o estado nem escrever nota privada, inclusive por chamada direta.
- **Dado** o grupo "Redes" com `nenhum` em RITM, **Quando** um coordenador tenta reatribuir o RITM0001311 para "Redes", **Então** o grupo não aparece na lista e a chamada direta é recusada.

### RF-328 Atribuição de papéis

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-515, RN-516, RN-517 (autenticacao-e-papeis); P-013
- **Descrição:** papéis de fábrica `solicitante` (todos), `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. Uma pessoa pode ter vários. O sistema impede remover o papel `administrador` do último administrador ativo. Atribuir `administrador` exige confirmação e, com MFA ligado, novo desafio de MFA de quem atribui.

**Critérios de aceite**

- **Dado** Marcos como único administrador ativo, **Quando** tenta remover o próprio papel de administrador, **Então** vê "A instalação precisa de pelo menos um administrador ativo" e nada muda.

### RF-329 Matriz de permissões para consulta

- **Fase:** MVP
- **Papéis:** administrador, auditor
- **Regras:** RN-535 (painel de administração); RN-515 (autenticacao-e-papeis); RN-524 (grupos-e-times)
- **Descrição:** página de leitura com a matriz papel x ação e grupo x tipo de registro, e a ferramenta "Por que esta pessoa vê este registro?" que explica a regra aplicada (solicitante, beneficiário, grupo, aprovador, herança, acesso sensível). Papéis personalizados ficam fora do MVP (Fase 3).

**Critérios de aceite**

- **Dado** Fernanda e o RITM0001320, **Quando** Marcos pergunta "Por que Fernanda vê RITM0001320?", **Então** a resposta é "Membro do grupo Suporte de Campo, atribuído à SCTASK0002070, filha deste item".

### RF-330 Grupos com acesso sensível

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-525, RN-531 (grupos-e-times); RN-030 (regras-gerais)
- **Descrição:** no item marcado como sensível (RF-007), o administrador escolhe os grupos com acesso sensível. Essa lista prevalece sobre "ler todos do tipo" e sobre herança de hierarquia. Mudanças na lista ficam em destaque na auditoria.

**Critérios de aceite**

- **Dado** o item "Desligamento de colaborador" com acesso sensível só para "RH Atendimento" e "Acessos e Identidade", **Quando** o grupo "Service Desk N1" tem "ler todos" em RITM, **Então** seus membros continuam sem ver os RITM desse item.

### RF-331 Configuração de itens e categorias do catálogo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-056, RN-057, RN-058, RN-081, RN-095, RN-096, RN-098, RN-099 (catalogo-e-carrinho); RN-537 (painel de administração)
- **Descrição:** criar, editar, duplicar, publicar e desativar itens com nome, descrição, imagem, categorias, portais, público (RF-003), quem vê e quem solicita (RF-006), por pessoa ou não (RF-052), pedir para terceiros (RF-051), sensível (RF-007), grupo padrão, SLA de pedido, formulário, aprovações e modelo de tarefas. Item em rascunho não aparece em portal. Pré-visualização como um usuário escolhido.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" em rascunho, **Quando** Marcos usa "Pré-visualizar como Carla Mendes", **Então** vê a página do item como Carla veria, com o aviso "Pré-visualização. Nada será enviado".

### RF-332 Editor de formulário

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-061, RN-062, RN-063, RN-066 (catalogo-e-carrinho); RN-537 (painel de administração)
- **Descrição:** editor das variáveis do item (RF-009 e RF-010): adicionar, ordenar (arrastar e por teclado), configurar tipo, rótulo, ajuda, obrigatoriedade, condições e validações. Conjuntos de variáveis reutilizáveis entre itens (ex.: "Dados do beneficiário"). O editor recusa condição que referencia variável posterior ou cria ciclo.

**Critérios de aceite**

- **Dado** a variável "Centro de custo" com condição baseada em "Módulo", **Quando** Marcos move "Centro de custo" para antes de "Módulo", **Então** vê "Centro de custo depende de Módulo e precisa vir depois dele".

### RF-333 Editor do modelo de tarefas

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-090, RN-091, RN-092, RN-093, RN-094, RN-097 (catalogo-e-carrinho)
- **Descrição:** editor visual de etapas e tarefas (RF-160 e RF-161) com pré-visualização em diagrama. Mudanças valem para RITM criados depois.

**Critérios de aceite**

- **Dado** o modelo de "Admissão de colaborador" com 2 etapas, **Quando** Marcos adiciona a tarefa "Cadastrar no ponto eletrônico" na etapa 2, **Então** a pré-visualização mostra três tarefas paralelas na etapa 2 e RITM já existentes não ganham a nova tarefa.

### RF-334 Configuração de aprovações do item

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-401, RN-402, RN-404, RN-405, RN-412, RN-413 (aprovacoes-e-delegacao)
- **Descrição:** níveis, fonte do aprovador, regra "qualquer um" ou "todos", grupo de fallback, lembrete e expiração (RF-165 e RF-169).

**Critérios de aceite**

- **Dado** um nível de aprovação sem grupo de fallback e fonte "gestor do beneficiário", **Quando** Marcos salva, **Então** vê o aviso "Sem fallback, pedidos de pessoas sem gestor ficarão parados" e precisa confirmar.

### RF-335 Configuração de portais

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-050, RN-051, RN-053 (catalogo-e-carrinho); RN-530 (grupos-e-times); RN-536 (painel de administração); D-010
- **Descrição:** criar, editar e desativar portais (RF-001 a RF-003): nome, slug (kebab-case sem acento, único, com redirecionamento permanente ao renomear), público (todos os autenticados, departamentos, grupos), navegação pública, padrão, marca, página inicial, itens e artigos em destaque, avisos.

**Critérios de aceite**

- **Dado** o portal com slug `central-ti`, **Quando** Marcos o renomeia para `central-de-ti`, **Então** `/portais/central-ti` passa a responder com redirecionamento permanente para `/portais/central-de-ti`.
- **Dado** a tentativa de ligar a navegação pública, **Quando** Marcos confirma, **Então** vê a lista dos itens e artigos já marcados como públicos naquele portal antes de concluir.

### RF-336 Marca da instalação

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-544 (painel de administração); RN-466 (notificacoes-e-automacoes); P-030
- **Descrição:** nome da instalação, logotipos (claro e escuro), favicon, cores dos tokens (com verificação de contraste nos dois temas), nome e endereço do remetente de e-mail, rodapé de e-mail e textos legais (link da política de privacidade). Arquivos de marca ficam em bucket próprio, leitura pública só para esses arquivos.

**Critérios de aceite**

- **Dado** Marcos enviando um logotipo SVG com script embutido, **Quando** salva, **Então** o arquivo é recusado com "SVG com conteúdo ativo não é permitido. Envie PNG ou SVG sem scripts".

### RF-337 Configuração de SLA e calendários

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-538 (painel de administração); RN-305, RN-314, RN-318, RN-319, RN-323 (prioridade-sla-escalonamento)
- **Descrição:** telas de definições de SLA (RF-222 a RF-225), calendários e feriados (RF-226), motivos que pausam (RF-227), limiares e ações de escalonamento (RF-231 e RF-232). Importação de feriados por CSV.

**Critérios de aceite**

- **Dado** um CSV com 12 feriados municipais de 2027, **Quando** Marcos importa no calendário "Comercial SP", **Então** os 12 aparecem na lista e a pré-visualização de SLA passa a considerá-los.

### RF-338 Categorias e serviços (CMDB leve)

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-028, RN-029 (regras-gerais); RN-539 (painel de administração)
- **Descrição:** categorias e subcategorias por tipo de registro; serviços com nome, descrição, dono (pessoa), grupo de atendimento padrão, criticidade e janela de manutenção; sistemas afetados como lista simples ligada ao serviço. Sem relacionamentos entre itens de configuração.

**Critérios de aceite**

- **Dado** o serviço "ERP" com dono Henrique Lopes e grupo padrão "Sistemas Corporativos", **Quando** um INC é registrado com serviço "ERP" sem grupo, **Então** o grupo sugerido é "Sistemas Corporativos".

### RF-339 Rótulos de estado e motivos de espera

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** P-002
- **Descrição:** alterar rótulos de exibição dos estados fixos (sem mudar o valor técnico) e dos motivos de espera, definir se cada motivo pausa SLA, e configurar códigos de resolução e motivos de cancelamento.

**Critérios de aceite**

- **Dado** o estado `em_espera` do INC, **Quando** Marcos muda o rótulo para "Pendente com terceiros", **Então** filas, kanban e portal exibem o novo rótulo e a API continua devolvendo `em_espera`.

### RF-340 Configuração de notificações

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-540 (painel de administração); RN-465, RN-471 (notificacoes-e-automacoes)
- **Descrição:** telas de regras de notificação (RF-255), modelos (RF-257), canais de grupo e registro de entregas (RF-258).

**Critérios de aceite**

- **Dado** Marcos desativando a regra "Atribuído ao grupo por e-mail", **Quando** um INC chega a um grupo, **Então** nenhum e-mail de grupo sai e a regra aparece como "Desativada por Marcos Oliveira em 05/12/2026".

### RF-341 Configuração de integrações

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-541 (painel de administração); RN-551 (integracoes); RN-588 (integracoes, saída)
- **Descrição:** cadastro de origens de entrada (API, webhook, e-mail), conexão com Slack e Teams, webhooks de saída e registro de chamadas (RF-370 a RF-389). Segredos de terceiros nunca reaparecem depois de salvos (mostra só os 4 últimos caracteres).

**Critérios de aceite**

- **Dado** o webhook de saída com segredo de assinatura salvo, **Quando** Marcos reabre a configuração, **Então** vê "Segredo terminado em 9F2A" e a opção "Gerar novo segredo", nunca o valor completo.

### RF-342 Chaves de API

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-553, RN-554, RN-555, RN-556, RN-557, RN-558 (integracoes); RN-541 (painel de administração); P-021
- **Descrição:** criar chaves ligadas a uma conta de integração (`origem_integracao`), com nome, escopos da lista fechada de `07-integracoes/entrada-api-webhooks-email.md` (`incidentes:ler`, `incidentes:escrever`, `notas_publicas:escrever`, `notas_privadas:ler`, `notas_privadas:escrever`, `requisicoes:ler`, `requisicoes:escrever`, `registros:status`), grupos alcançados, responsável humano, validade (padrão 365 dias, máximo 730) e lista opcional de IPs de origem. Escopo fora da lista é recusado. A chave é exibida uma única vez e guardada só como hash SHA-256 com prefixo de localização. Os escopos sensíveis `notas_privadas:ler` e `notas_privadas:escrever` exigem a marcação "equivalente a agente" e confirmação de um segundo administrador (ou reautenticação e registro em auditoria quando há um só). A chave acessa o banco pelo papel dedicado da integração, sem contornar a RLS (P-021). Revogação imediata. Último uso visível.

**Critérios de aceite**

- **Dado** Marcos criando a chave "Zabbix produção" com escopo `incidentes:escrever`, **Quando** confirma, **Então** vê a chave uma vez com "Copie agora. Ela não será mostrada de novo" e a lista passa a mostrar só o prefixo.
- **Dado** a chave revogada às 10:00, **Quando** chega uma chamada às 10:00:05 com ela, **Então** a API responde 401.
- **Dado** a chave com escopo `incidentes:escrever` e sem `incidentes:ler`, **Quando** é usada em `GET /api/v1/incidentes`, **Então** a API responde 403.
- **Dado** a chave "Integração ERP" com `incidentes:ler`, **Quando** lê as notas do INC0004512, que tem duas notas públicas e três privadas, **Então** recebe só as duas públicas, sem campo que indique a existência das privadas.

### RF-343 Trilha de auditoria

- **Fase:** MVP
- **Papéis:** administrador, auditor
- **Regras:** RN-003, RN-004 (regras-gerais); RN-544 (painel de administração); RN-754 (kanban-conhecimento-relatorios-e-busca); RN-618 (lgpd)
- **Descrição:** consulta da auditoria por pessoa, registro, tipo de evento e período, com exportação CSV registrada. Eventos: login (sucesso e falha), troca de senha, mudança de papel, grupo e acesso, mudança de configuração, exclusão ou ocultação, exportação, acesso a dado pessoal sensível, uso e revogação de chave de API, carga e remoção de demonstração. A trilha é imutável (RNF-053).

**Critérios de aceite**

- **Dado** Patrícia Lima com papel `auditor`, **Quando** pesquisa "mudanças de papel em novembro de 2026", **Então** vê cada evento com data, autor, alvo, valor antigo e novo e IP de origem.
- **Dado** qualquer pessoa, inclusive administrador, **Quando** tenta editar ou apagar um evento de auditoria, **Então** não há ação na interface e a gravação é recusada pelo banco.

### RF-344 Parâmetros gerais

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-544 (painel de administração); RN-014 (regras-gerais); RN-170 (incidentes)
- **Descrição:** fuso padrão (`America/Sao_Paulo`), idioma (pt-BR no MVP), prazo de fechamento automático de INC resolvido (padrão 3 dias úteis), tamanho máximo de anexo (até 25 MB, P-015), tipos de anexo permitidos, validade do carrinho (30 dias), janela de edição de nota (15 minutos), formato de número de registro (somente leitura).

**Critérios de aceite**

- **Dado** Marcos tentando definir o tamanho máximo de anexo em 100 MB, **Quando** salva, **Então** vê "O máximo permitido é 25 MB".

### RF-345 Autenticação por e-mail e senha

- **Fase:** MVP
- **Papéis:** todos os usuários, administrador
- **Regras:** RN-500, RN-509, RN-514 (autenticacao-e-papeis); D-004
- **Descrição:** método padrão de fábrica, pelo Supabase Auth. Política de senha: mínimo 12 caracteres, verificação contra senhas vazadas quando o provedor oferecer (a verificar em https://supabase.com/docs/guides/auth/password-security), sem regras de composição forçada. Recuperação de senha pelo fluxo do provedor em `/recuperar-acesso`, resposta sempre igual exista ou não o e-mail. Bloqueio progressivo por e-mail (RNF-031).

**Critérios de aceite**

- **Dado** um e-mail não cadastrado, **Quando** alguém pede recuperação de senha, **Então** vê "Se o e-mail estiver cadastrado, enviamos um link", igual à resposta de um e-mail cadastrado.
- **Dado** 5 tentativas de login falhas para `carla.mendes@empresa.com.br` em 15 minutos, **Quando** vem a sexta tentativa, **Então** a tentativa é recusada com "Muitas tentativas. Tente de novo em 15 minutos", mesmo com a senha correta.

### RF-346 SSO ligável com Google e Microsoft Entra ID

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-501, RN-502 (autenticacao-e-papeis); RN-542 (painel de administração); D-004
- **Descrição:** o administrador liga login com Google e Microsoft Entra ID (OAuth do Supabase Auth), restringe por domínio de e-mail e escolhe se o e-mail e senha continua disponível. Primeiro login por SSO só entra se o usuário já existir (ou se "criar no primeiro acesso" estiver ligado, com papel `solicitante`). SAML é tratado em RF-356 (Fase 2). A configuração do provedor no painel do Supabase é feita pelo operador, com credenciais fora do repositório.

**Critérios de aceite**

- **Dado** SSO Microsoft ligado com domínio `empresa.com.br` e "criar no primeiro acesso" desligado, **Quando** `novo.usuario@empresa.com.br`, sem cadastro, entra pelo Microsoft, **Então** vê "Seu acesso ainda não foi liberado. Fale com a TI" e nenhuma conta é criada.
- **Dado** um e-mail `alguem@gmail.com`, **Quando** tenta entrar pelo Google com restrição ao domínio `empresa.com.br`, **Então** é recusado.

### RF-347 MFA ligável e recomendado

- **Fase:** MVP
- **Papéis:** administrador, todos os usuários
- **Regras:** RN-504 (autenticacao-e-papeis); RN-548 (bootstrap-do-primeiro-admin); D-004; P-006; R-002
- **Descrição:** MFA por aplicativo autenticador (TOTP do Supabase Auth). Desligado de fábrica. O administrador liga como opcional para todos ou obrigatório por papel (recomendado: `administrador`, `coordenador`, `gestor_de_mudancas`, `agente`). Enquanto MFA não for obrigatório para `administrador`, o painel mostra aviso persistente. Ações sensíveis (mudar papel, criar chave de API, ligar modo demonstração) exigem nível de garantia de MFA quando ligado. Mecanismo de MFA e níveis de garantia: a verificar em https://supabase.com/docs/guides/auth/auth-mfa.

**Critérios de aceite**

- **Dado** MFA desligado, **Quando** Marcos entra na administração, **Então** vê o aviso "MFA desligado para administradores. Recomendamos ligar" com o botão "Configurar MFA", sem opção de dispensar para sempre.
- **Dado** MFA obrigatório para `agente`, **Quando** Rafael entra sem fator cadastrado, **Então** é levado ao cadastro do fator antes de acessar qualquer página interna.

### RF-348 Primeiro administrador

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-545, RN-546, RN-547, RN-548, RN-549 (bootstrap-do-primeiro-admin); P-026
- **Descrição:** o primeiro administrador é criado pelo seed do provisionamento (`npm run db:seed`) com o e-mail de `ADMIN_EMAIL`, que recebe um **convite por e-mail** (P-026, ADR 0019). Não existe senha inicial em variável de ambiente nem tela pública de "criar o primeiro administrador". A pessoa define a própria senha pelo link de uso único do convite (`/aceitar-convite`), e a instalação grava `bootstrap_concluido_em`; depois disso o seed recusa criar outro administrador. MFA é recomendado logo no primeiro acesso (P-006).

**Critérios de aceite**

- **Dado** uma instalação recém-provisionada com `ADMIN_EMAIL=renata.moura@metalpar.com.br`, **Quando** o operador roda `npm run db:seed`, **Então** Renata recebe o convite por e-mail, define a senha pelo link, cai no checklist de go-live com a recomendação de MFA no topo, e o evento entra na auditoria.
- **Dado** `bootstrap_concluido_em` já gravado, **Quando** o operador roda o seed de novo com outro e-mail em `ADMIN_EMAIL`, **Então** o seed recusa com "Primeiro administrador já existe" e nenhum convite é enviado.

### RF-349 Encerrar sessões de um usuário

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-510, RN-511 (autenticacao-e-papeis)
- **Descrição:** ação "Encerrar todas as sessões" no cadastro do usuário, usada em suspeita de comprometimento; também acionada ao desativar e ao trocar papéis de administrador.

**Critérios de aceite**

- **Dado** Rafael com sessão aberta em dois navegadores, **Quando** Marcos encerra as sessões dele, **Então** na próxima renovação de token os dois navegadores voltam a `/entrar`.

### RF-350 Configuração da matriz de prioridade

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 (prioridade-sla-escalonamento); RN-539 (painel de administração)
- **Descrição:** edição da matriz impacto x urgência (RF-220), com histórico de versões. A mudança vale para cálculos feitos depois.

**Critérios de aceite**

- **Dado** Marcos mudando a célula impacto `medio` e urgência `alta` de P2 para P1, **Quando** salva, **Então** INC novos com essa combinação nascem P1 e os existentes mantêm a prioridade.

### RF-351 Configuração do kanban

- **Fase:** MVP
- **Papéis:** coordenador, administrador
- **Regras:** RN-704, RN-705, RN-706, RN-717 (kanban-conhecimento-relatorios-e-busca); RN-522 (grupos-e-times); P-049
- **Descrição:** configuração em dois níveis. O administrador cuida das visões globais em `/administracao/kanban`: mapeamento das colunas normalizadas (RF-203), janela dos estados terminais por tipo e padrões de fábrica de raia e colunas. O coordenador cuida das visões dos grupos que coordena pela própria tela do kanban, em `/kanban/visoes`, sem entrar na administração: limites de WIP por coluna (RF-206), raia padrão e colunas exibidas no quadro do grupo.

**Critérios de aceite**

- **Dado** Juliana coordenadora de "Redes", **Quando** define WIP 4 para "Em atendimento" em `/kanban/visoes`, **Então** o limite aparece no quadro de "Redes" para todos os membros e não afeta o quadro de outros grupos.
- **Dado** Juliana sem o papel de administrador, **Quando** abre `/administracao/kanban`, **Então** recebe a página de acesso negado, e o ajuste do quadro de "Redes" continua disponível em `/kanban/visoes`.

### RF-352 Dados pessoais e LGPD

- **Fase:** MVP
- **Papéis:** administrador, auditor (encarregada de dados com papel `auditor` tem leitura)
- **Regras:** RN-543 (painel de administração); RN-609, RN-611, RN-612, RN-613, RN-615 (lgpd); P-028
- **Descrição:** tela "Privacidade e retenção" com os pedidos do titular: exportar os dados de uma pessoa em JSON com o conteúdo de RN-611 (perfil, registros em que é solicitante ou beneficiária, notas públicas que escreveu ou recebeu, respostas de formulário), sem notas privadas por padrão (P-028: a encarregada de dados complementa manualmente, quando decidir, com registro na auditoria), anonimizar uma pessoa (substitui nome, e-mail, telefone por "Titular anonimizado 0042" e apaga anexos de autoria dela, mantendo os registros para indicadores), e configurar a retenção (L-003) por tipo de registro fechado. Toda ação exige motivo e gera auditoria.

**Critérios de aceite**

- **Dado** o pedido de Letícia Ramos para exclusão, **Quando** Marcos anonimiza a titular, **Então** o RITM0001312 passa a mostrar beneficiária "Titular anonimizado 0042", os anexos enviados por ela são apagados do Storage e a auditoria guarda o motivo e o número do pedido, sem o nome original.
- **Dado** o pedido de acesso de Carla, **Quando** Marcos exporta os dados dela, **Então** o JSON contém os registros e notas públicas dela e nenhuma nota privada escrita sobre ela por agentes (P-028, RN-611).
- **Dado** o pedido formal de acesso de Carla que a encarregada de dados decidiu complementar, **Quando** Patrícia Lima anexa ao atendimento do pedido o trecho de nota privada que cita Carla, **Então** a auditoria registra quem complementou, qual nota e o motivo, e a exportação automática continua sem notas privadas.

### RF-353 Checklist de go-live

- **Fase:** MVP
- **Papéis:** administrador, operador
- **Regras:** RN-544 (painel de administração); RN-548 (bootstrap-do-primeiro-admin); RN-650 (regras-gerais, modo demonstração); R-002; R-003; R-005
- **Descrição:** lista verificável antes de declarar a instalação em produção: plano do Supabase Pro ou dump agendado e testado, MFA obrigatório para administradores, `FEEDSM_PERMITE_DEMO` desligada e nenhum lote de demonstração carregado, remetente de e-mail com domínio próprio verificado, restauração de backup ensaiada, política de privacidade publicada, retenção definida, SSO ou senha revisados. Itens automáticos são conferidos pelo sistema; manuais exigem confirmação com nome e data.

**Critérios de aceite**

- **Dado** uma instalação com `FEEDSM_PERMITE_DEMO=true`, **Quando** Marcos abre o checklist, **Então** o item "Modo demonstração bloqueado" aparece reprovado e o checklist não pode ser concluído.

### RF-354 Exportar e importar configuração entre instalações

- **Fase:** Fase 2
- **Papéis:** administrador, operador
- **Regras:** sem regra específica (Fase 2); configuração em RN-544 (painel de administração)
- **Descrição:** exportar catálogo, formulários, modelos de tarefas, SLA, calendários, categorias, serviços e regras de notificação em arquivo JSON versionado, e importar em outra instalação com pré-visualização. Usuários, registros e segredos nunca entram no pacote.

### RF-355 Papéis personalizados

- **Fase:** Fase 3
- **Papéis:** administrador
- **Regras:** RN-515 (autenticacao-e-papeis)
- **Descrição:** criar papéis além dos de fábrica a partir de uma lista fechada de permissões, com testes de RLS gerados para cada papel novo.

### RF-356 SSO por SAML

- **Fase:** Fase 2
- **Papéis:** administrador, operador
- **Regras:** RN-503 (autenticacao-e-papeis); D-004; US-204
- **Descrição:** login pelo provedor de identidade corporativo via SAML 2.0, com as mesmas regras de RF-346 (usuário precisa existir ou "criar no primeiro acesso", restrição por domínio). Depende de recurso e plano do Supabase Auth: a verificar em https://supabase.com/docs/guides/auth/enterprise-sso/auth-sso-saml.


## 14. Integrações de entrada e de saída (RF-370 a RF-399)

Regras de referência: `07-integracoes/` (RN-550 a RN-599). Decisões: D-005, D-006, P-009, L-001. Rotas de máquina ficam sob `/api/v1/` (padrão de URL da skill: `/api/` só para máquina, nunca página).

### RF-370 API REST de entrada

- **Fase:** MVP
- **Papéis:** conta de integração
- **Regras:** RN-550, RN-557, RN-561, RN-562, RN-563 (integracoes)
- **Descrição:** API versionada em `/api/v1/`, recursos em português, `snake_case` no JSON, número legível como identificador público, autenticação só por chave no cabeçalho `Authorization: Bearer` (RF-342), sem CORS, corpo até 256 KB e erros em `application/problem+json` em português. Recursos do MVP: criar, ler, listar e atualizar INC; criar RITM a partir de item de catálogo com variáveis validadas; adicionar nota pública (nota privada só com escopo sensível); ler estado de REQ e RITM; listar itens de catálogo. A prioridade nunca é aceita na entrada: vem da matriz. O solicitante precisa ser usuário ativo; a API não cria usuário. Contrato OpenAPI 3.1 em `07-integracoes/entrada-api-webhooks-email.md`.

```json
POST /api/v1/incidentes
Idempotency-Key: zbx-889120
{
  "titulo": "Fila de impressão parada no 2º andar",
  "descricao": "Spooler sem resposta desde 08:40",
  "solicitante_email": "carla.mendes@empresa.com.br",
  "servico": "Impressão",
  "impacto": "medio",
  "urgencia": "media"
}
```

**Critérios de aceite**

- **Dado** a chave "Zabbix produção" com escopo `incidentes:escrever`, **Quando** envia o payload acima, **Então** recebe 201 com o número `INC0004560`, estado `novo` e prioridade `P3`, e o INC registra canal `api` e a origem.
- **Dado** um payload com `"prioridade": "P1"`, **Quando** chega, **Então** o campo é recusado e a prioridade continua vindo de impacto e urgência.
- **Dado** `solicitante_email` de usuário inativo, **Quando** chega, **Então** a resposta é 422 com o erro no campo e nenhum registro é criado.
- **Dado** uma chamada sem cabeçalho de autorização ou com a chave na query string, **Quando** chega, **Então** recebe 401 sem detalhe do motivo.

### RF-371 Contas de integração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-551 (integracoes); P-013; P-021; P-024
- **Descrição:** conta de integração (`origem_integracao`) é entidade própria, não usuário: tem nome, tipo (API, webhook, e-mail), escopos, grupos alcançados, estado (`ativa`, `suspensa`, `revogada`) e responsável humano. Origem de webhook exige um solicitante padrão, usuário real da instalação, sem o qual não pode ser ativada. Registros criados por ela mostram "Criado por integração Zabbix produção".

**Critérios de aceite**

- **Dado** a conta "Alertmanager Produção" desativada, **Quando** chega um webhook com o token dela, **Então** a resposta é 401 e nada é criado.

### RF-372 Webhook de entrada com token por origem

- **Fase:** MVP
- **Papéis:** administrador, conta de integração
- **Regras:** RN-564, RN-565, RN-566, RN-567, RN-568 (integracoes)
- **Descrição:** cada origem tem URL própria com identificador público não sequencial (`/api/v1/webhooks/entrada/whk_3mF8qL2zT9`) e segredo que nunca vai na URL. Modos de autenticação: token em cabeçalho (gerado pelo FeedSM, exibido uma vez, guardado como hash), assinatura HMAC SHA-256 do corpo com carimbo de tempo (recusa acima de 5 minutos de diferença) ou Basic só quando a origem não oferece outro. Limites por origem: 600 requisições por minuto, corpo até 1 MB, até 500 alertas por requisição. Resposta 202 e processamento assíncrono.

**Critérios de aceite**

- **Dado** a origem "Grafana Produção", **Quando** chega um POST com token de outra origem, **Então** a resposta é 401 sem corpo explicativo e o registro de chamadas mostra "falha de autenticação" sem o valor do token.
- **Dado** 10 falhas de autenticação em 5 minutos na mesma origem, **Quando** a décima acontece, **Então** o administrador recebe um alerta.
- **Dado** um corpo de 3 MB, **Quando** chega, **Então** a resposta é 413 e nada é processado.

### RF-373 Mapeador genérico de payload

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-569, RN-570 (integracoes); P-009
- **Descrição:** para cada origem, o administrador mapeia caminhos do JSON recebido para campos do registro (título, descrição, serviço, impacto, urgência, identificador externo, estado do alerta), com valores fixos, tabelas de tradução (ex.: `severity: critical` para impacto `alto` e urgência `alta`) e modelos de texto. Testador: colar um payload de exemplo e ver o registro que seria criado, sem gravar.

**Critérios de aceite**

- **Dado** a origem "Grafana Produção" com mapeamento `title` para título e `state` para estado do alerta, **Quando** Marcos cola um payload de exemplo e clica "Testar", **Então** vê a pré-visualização "INC seria criado: título 'CPU alta em srv-erp-01', prioridade P2" e nenhum INC é criado.

### RF-374 Predefinições Alertmanager e Grafana

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** P-009; seções 3.4 e 3.5 de `07-integracoes/entrada-api-webhooks-email.md`
- **Descrição:** predefinições que preenchem o mapeador para Prometheus Alertmanager e Grafana Alerting, editáveis depois de aplicadas. Formato dos payloads: a verificar em https://prometheus.io/docs/alerting/latest/configuration/#webhook_config e https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/integrations/webhook-notifier/.

**Critérios de aceite**

- **Dado** Marcos criando a origem com a predefinição "Prometheus Alertmanager", **Quando** abre o mapeador, **Então** os campos título, descrição, identificador externo e estado do alerta já estão mapeados.

### RF-375 Deduplicação

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-571, RN-572 (integracoes)
- **Descrição:** chave de deduplicação = origem mais a impressão digital do alerta (configurável no mapeador). Enquanto o alerta estiver disparado, nova ocorrência só incrementa o contador de ocorrências e "visto em": nenhum INC novo e nenhuma notificação nova. Alerta com a mesma chave que volta a disparar até 4 horas depois de o INC ir a `resolvido` (configurável de 0 a 72 horas) reabre o INC com nota privada; depois disso, ou com o INC `fechado`, nasce INC novo com vínculo `relacionado`.

**Critérios de aceite**

- **Dado** o INC0004550 aberto para a chave `HighCPU:srv-erp-01`, **Quando** chegam mais 40 alertas iguais em 30 minutos, **Então** nenhum INC novo é criado, nenhuma notificação nova sai e o INC0004550 mostra "41 ocorrências".
- **Dado** o INC0004550 resolvido às 03:00, **Quando** o mesmo alerta volta a disparar às 03:41, **Então** o INC volta a `em_atendimento` com a nota privada "Alerta voltou a disparar às 03:41".

### RF-376 Correlação

- **Fase:** MVP
- **Papéis:** sistema, coordenador
- **Regras:** RN-573 (integracoes)
- **Descrição:** alerta novo, com chave de deduplicação diferente, cuja chave de correlação (ex.: serviço ou host) casa com a de um alerta ligado a INC não terminal aberto há no máximo 30 minutos (configurável de 0 a 240; 0 desliga) é anexado a esse INC em vez de criar outro. O INC recebe nota privada com o resumo do alerta, e a prioridade sobe se a do novo alerta for maior; nunca desce sozinha.

**Critérios de aceite**

- **Dado** a correlação por `labels.service` e o INC0004552 aberto às 10:00 pelo alerta `HighCPU` do serviço `erp`, **Quando** chegam `HighLatency` às 10:03 e `ErrorRate` às 10:04 do mesmo serviço, **Então** nenhum INC novo é criado e o INC0004552 recebe duas notas privadas com o resumo de cada alerta.

### RF-377 Auto-resolução

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-574, RN-575, RN-576 (integracoes)
- **Descrição:** quando todos os alertas ligados ao INC estão resolvidos na origem e nenhum humano interveio no INC (nota, mudança de estado, responsável, grupo, prioridade, impacto, urgência ou vínculo; visualização não conta), o INC vai a `resolvido` com código `resolvido_pela_origem` e nota pública padrão, e segue o prazo normal de confirmação. Com intervenção humana, a resolução do alerta só gera nota privada e notifica o responsável. Ligado de fábrica nas predefinições de monitoramento e desligado no payload genérico.

**Critérios de aceite**

- **Dado** o INC0004550 sem nenhuma ação humana, **Quando** chega o alerta `HighCPU:srv-erp-01` com estado `resolved` às 04:02, **Então** o INC vai a `resolvido` com código `resolvido_pela_origem`, o solicitante padrão da origem recebe a nota pública e o relógio de resolução para às 04:02.
- **Dado** o INC0004551 em que Rafael escreveu uma nota privada, **Quando** chega o estado `resolved`, **Então** o INC continua no estado atual, recebe a nota privada "Todos os alertas ligados foram normalizados na origem às 04:02. Avalie a resolução." e Rafael é notificado.

### RF-378 E-mail para ticket

- **Fase:** MVP
- **Papéis:** solicitante, administrador
- **Regras:** RN-577, RN-578, RN-579 (integracoes); RN-153 (incidentes); RN-011 (regras-gerais); D-006; P-023; L-001
- **Descrição:** endereços de entrada configuráveis (ex.: `ti@empresa.com.br` cria INC no grupo "Service Desk N1"). Cada endereço é uma origem de integração do tipo e-mail com portal, tipo de registro criado (INC por padrão), grupo padrão e política para remetente desconhecido. Remetente cadastrado e ativo vira solicitante. O resultado de SPF, DKIM e DMARC informado pelo provedor é lido: DMARC reprovado vai para quarentena, e e-mail sem autenticação alinhada pode abrir registro novo mas nunca vira nota em registro existente nem aprova nada. Remetente desconhecido vai para quarentena e nunca recebe resposta automática; o administrador pode liberar domínios (P-023). Assunto vira título, corpo em texto vira descrição, anexos passam pelas regras de P-015. E-mail cujo threading aponta para registro em estado terminal que não reabre vira registro novo vinculado como `relacionado` (RN-011). Provedor de recebimento a definir por ADR.

**Critérios de aceite**

- **Dado** Carla enviando "Teclado com teclas falhando" para `ti@empresa.com.br`, **Quando** o e-mail é processado, **Então** é criado o INC0004561 com canal "e-mail" e Carla recebe a confirmação com o número em até 2 minutos.
- **Dado** um remetente `desconhecido@outrodominio.com` de domínio não liberado, **Quando** o e-mail chega, **Então** nenhum registro é criado, a mensagem fica na quarentena como "remetente não cadastrado" e nenhuma resposta automática é enviada (P-023).

### RF-379 Threading de respostas por e-mail

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-577 (integracoes); RN-353, RN-354 (notas-publicas-e-privadas); RN-011 (regras-gerais); RN-585 (integracoes, saída)
- **Descrição:** respostas são associadas ao registro primeiro pelos cabeçalhos `In-Reply-To` e `References` contra os `Message-ID` guardados de todo e-mail enviado e recebido, e depois pelo número entre colchetes no assunto. O casamento pelo assunto só vale se o remetente participa do registro (solicitante, beneficiário, responsável ou membro do grupo atribuído); caso contrário nasce registro novo com vínculo `relacionado` e nota privada explicando. Se o registro encontrado está em estado terminal que não reabre, a resposta também vira registro novo com vínculo `relacionado` (RN-011). O texto citado de mensagens anteriores é removido.

**Critérios de aceite**

- **Dado** o e-mail de notificação do INC0004512, **Quando** Carla responde pelo cliente de e-mail dela, **Então** a resposta entra como nota pública do INC0004512.
- **Dado** um terceiro sem relação com o INC0004512 enviando e-mail novo com "[INC0004512]" no assunto, **Quando** chega, **Então** a mensagem não entra no INC0004512: nasce um registro novo com vínculo `relacionado` e a nota privada "E-mail cita INC0004512, mas o remetente não participa do registro."

### RF-380 Proteção contra laço e ruído de e-mail

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-579 (integracoes); RN-464 (notificacoes-e-automacoes)
- **Descrição:** é descartado sem resposta, e registrado, o e-mail com sinais de envio automático (`Auto-Submitted` diferente de `no`, `Precedence` em massa, cabeçalhos de resposta automática, listas de distribuição, remetente `MAILER-DAEMON`, `postmaster`, `noreply`, ou igual a um endereço de entrada da instalação). Limite de 10 mensagens por hora do mesmo remetente para o mesmo endereço e 20 por dia no mesmo registro; acima disso, quarentena e alerta. Todo e-mail enviado pelo FeedSM leva `Auto-Submitted: auto-generated`.

**Critérios de aceite**

- **Dado** a resposta automática de férias de Henrique a uma notificação, com `Auto-Submitted: auto-replied`, **Quando** chega à caixa de entrada, **Então** não vira nota nem registro e aparece no registro de chamadas como "resposta automática ignorada".
- **Dado** o 11º e-mail em uma hora do mesmo remetente para `ti@empresa.com.br`, **Quando** chega, **Então** vai para quarentena e o administrador é alertado.

### RF-381 Webhooks de saída assinados

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-357 (notas-publicas-e-privadas); RN-580, RN-582, RN-595, RN-596, RN-597, RN-598 (integracoes, saída)
- **Descrição:** inscrição de URL externa em eventos do catálogo de webhooks (que não tem evento de nota privada) com filtro por tipo e grupo. Corpo JSON com a projeção pública do registro, nunca notas privadas. Cabeçalhos `X-FeedSM-Evento`, `X-FeedSM-Id-Evento`, `X-FeedSM-Tentativa`, `X-FeedSM-Timestamp` e `X-FeedSM-Assinatura` (HMAC SHA-256 de versão, carimbo de tempo e corpo, com segredo por inscrição). Destino validado no cadastro e a cada entrega contra endereço não público (SSRF). Novas tentativas para 408, 429, 5xx e erro de rede em 1 min, 5 min, 30 min, 2 h, 6 h, 12 h e 24 h; depois, fila de mortos por 30 dias com reenvio manual. Desativação automática após 20 falhas definitivas seguidas ou 72 horas sem sucesso.

**Critérios de aceite**

- **Dado** a inscrição "ERP RH" no evento de item concluído, **Quando** o RITM0001340 é concluído, **Então** o destino recebe POST com número, estado e beneficiário e a assinatura verificável com o segredo da inscrição.
- **Dado** Marcos cadastrando o destino `https://10.0.0.5/hook`, **Quando** salva, **Então** vê "Use um endereço público com HTTPS".
- **Dado** o destino respondendo 503 três vezes e 200 na quarta, **Quando** as tentativas terminam, **Então** a entrega fica `entregue` com 4 tentativas e o mesmo `X-FeedSM-Id-Evento` em todas.

### RF-382 Slack: conexão e vínculo de contas

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-588, RN-589 (integracoes, saída); RN-468 (notificacoes-e-automacoes)
- **Descrição:** o administrador instala o app do FeedSM no espaço de trabalho; cada pessoa vincula a própria conta do Slack à conta do FeedSM em "Meu perfil" (necessário para ações e mensagens pessoais). Ações de pessoas não vinculadas são recusadas com instrução de vínculo. O vínculo é iniciado e confirmado por quem está logado no FeedSM, por link de uso único válido por 10 minutos, nunca por coincidência de e-mail. Detalhes de instalação e assinatura de requisições do Slack: a verificar em https://api.slack.com/authentication/verifying-requests-from-slack.

**Critérios de aceite**

- **Dado** um usuário do Slack sem vínculo, **Quando** clica "Assumir" num cartão, **Então** recebe a mensagem efêmera "Vincule sua conta em Meu perfil no FeedSM para agir por aqui" e nada muda no registro.

### RF-383 Teams: cadastro dos canais

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-467 (notificacoes-e-automacoes); RN-594 (integracoes, saída); P-022
- **Descrição:** o administrador cadastra, por grupo, a URL do fluxo do app Workflows do canal do Teams (guardada cifrada) e testa o envio. O cadastro mostra o aviso de que o fluxo pertence a um usuário dono do Teams e precisa de co-dono para não ficar órfão. Mensagens acima de 24 KB são truncadas antes do envio. Limites e formato: a verificar em https://learn.microsoft.com/microsoftteams/platform/.

**Critérios de aceite**

- **Dado** Marcos cadastrando a URL do fluxo do canal "Chamados N1", **Quando** clica "Enviar teste", **Então** o canal recebe o cartão "Teste do FeedSM" e a URL salva passa a aparecer só com os 4 últimos caracteres.

### RF-384 Ações bidirecionais pelo chat: assumir e aprovar

- **Fase:** MVP
- **Papéis:** agente, aprovador
- **Regras:** RN-469 (notificacoes-e-automacoes); RN-590, RN-591, RN-592, RN-593 (integracoes, saída); RN-426 (aprovacoes-e-delegacao); P-022
- **Descrição:** no Slack, os botões "Assumir" e "Aprovar" e "Rejeitar" agem dentro do chat em nome da conta vinculada, com as mesmas permissões e validações da interface, conferidas no servidor a cada clique. Aprovações que exigem justificativa e de mudança emergencial aparecem só com link. No Teams, no MVP, os mesmos botões abrem a página de confirmação do FeedSM (RF-254). Ação repetida é idempotente. Toda ação pelo chat vai para a auditoria com o canal e os dois identificadores (chat e FeedSM).

**Critérios de aceite**

- **Dado** o cartão do INC0004512 no canal `#redes-chamados`, **Quando** Rafael (membro de "Redes", conta vinculada) clica "Assumir", **Então** o INC fica atribuído a ele e a mensagem mostra "Assumido por Rafael Souza".
- **Dado** a agente Fernanda, no canal mas fora do grupo "Redes", **Quando** clica "Assumir", **Então** recebe "Você não faz parte do grupo Redes" e nada muda.
- **Dado** a APR0003310 já aprovada às 09:14, **Quando** Henrique clica "Aprovar" de novo, **Então** recebe "Esta aprovação já foi decidida em 05/12 às 09:14".

### RF-385 Registro de chamadas de integração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-570 (integracoes)
- **Descrição:** registro por origem e destino com data, resultado, código de resposta, registro criado ou atualizado e erro resumido. As últimas 50 entregas de cada origem ficam guardadas por 7 dias, com corpo truncado em 64 KB e sem cabeçalhos de autenticação, para diagnóstico e reprocessamento.

**Critérios de aceite**

- **Dado** a origem "Alertmanager Produção", **Quando** Marcos filtra as falhas das últimas 24 horas, **Então** vê cada chamada falha com o motivo ("mapeamento sem título") e o link do payload guardado.

### RF-386 Limite de taxa por origem e por chave

- **Fase:** MVP
- **Papéis:** sistema, administrador
- **Regras:** RN-568 (integracoes)
- **Descrição:** limites de fábrica: API, 120 leituras e 60 escritas por minuto por origem (configuráveis até 600 e 300); 20 respostas 401 em 5 minutos por IP geram bloqueio de 15 minutos; webhook, 600 requisições por minuto por origem. Resposta 429 com `Retry-After`. Contador em tabela do banco, nunca na memória do processo.

**Critérios de aceite**

- **Dado** a chave "Zabbix produção" com o limite de escrita padrão, **Quando** chega a 61ª escrita no mesmo minuto, **Então** a resposta é 429 com `Retry-After` e o registro de chamadas marca "limite excedido".

### RF-387 Idempotência na entrada

- **Fase:** MVP
- **Papéis:** conta de integração
- **Regras:** RN-559, RN-560 (integracoes)
- **Descrição:** todo `POST` aceita `Idempotency-Key`; para criação de incidente e de requisição ela é obrigatória quando a origem exige (padrão ligado para chaves novas). A mesma chave com o mesmo corpo em até 24 horas devolve a resposta original com `Idempotent-Replayed: true`; com corpo diferente, 422; ainda em processamento, 409.

**Critérios de aceite**

- **Dado** duas chamadas `POST /api/v1/incidentes` com a mesma `Idempotency-Key` e o mesmo corpo, **Quando** a segunda chega 3 segundos depois, **Então** recebe a mesma resposta 201 com o mesmo número de INC e o cabeçalho `Idempotent-Replayed: true`.
- **Dado** a mesma chave com corpo diferente, **Quando** chega, **Então** a resposta é 422 "Chave de idempotência já usada com outro conteúdo."

### RF-388 Predefinições adicionais de monitoramento

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-569, RN-570 (integracoes); P-009
- **Descrição:** predefinições para Zabbix, Datadog, Amazon CloudWatch (via SNS) e UptimeRobot, sobre o mesmo mapeador.

### RF-389 Integração de CI/CD para mudança

- **Fase:** Fase 2
- **Papéis:** conta de integração
- **Regras:** RN-284 (mudancas); P-009
- **Descrição:** endpoints de abertura e fechamento de mudança padrão a partir de pipeline (ver RF-144), com modelo obrigatório.

### RF-390 Mais ações pelo chat

- **Fase:** Fase 2
- **Papéis:** agente, solicitante
- **Regras:** RN-590, RN-591 (integracoes, saída); P-022
- **Descrição:** bot do Teams para assumir e aprovar sem sair do Teams (no MVP o cartão leva à página de confirmação, RF-254), abrir incidente por comando ou atalho de mensagem, responder nota pública e mudar estado pelo Slack e pelo Teams.

### RF-391 WhatsApp e SMS de entrada e saída

- **Fase:** Fase 3
- **Papéis:** solicitante
- **Regras:** D-005
- **Descrição:** abertura e acompanhamento de chamados por WhatsApp e notificações por SMS (ver RF-266), com provedor a definir.


## 15. Modo demonstração (RF-400 a RF-419)

Regras de referência: `03-regras-de-negocio/regras-gerais.md`, seção de modo demonstração (RN-650 a RN-699). Decisões e riscos: D-009, P-008, R-005.

### RF-400 Bloqueio por variável de ambiente

- **Fase:** MVP
- **Papéis:** operador, sistema
- **Regras:** RN-651, RN-664 (regras-gerais, modo demonstração); P-008
- **Descrição:** carga de lote de demonstração só é possível com `FEEDSM_PERMITE_DEMO=true`, validada em `lib/env.ts`. Com a variável ausente ou `false` (padrão de produção de cliente), a seção "Modo demonstração" da administração mostra apenas "Indisponível nesta instalação" e as ações de servidor recusam a operação. A remoção de um lote existente continua possível mesmo com a variável desligada, para permitir limpeza.

**Critérios de aceite**

- **Dado** uma instalação com `FEEDSM_PERMITE_DEMO` ausente, **Quando** Marcos abre `/administracao/modo-demonstracao`, **Então** vê "Modo demonstração indisponível nesta instalação" e nenhum botão de carga.
- **Dado** a mesma instalação, **Quando** uma chamada direta à ação de carga chega ao servidor, **Então** é recusada com 403 e registrada na auditoria.

### RF-401 Ativar e desativar o modo demonstração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-650, RN-651, RN-652 (regras-gerais, modo demonstração)
- **Descrição:** com a variável ligada, o administrador ativa o modo (habilita carga e os recursos de apresentação) e desativa (bloqueia novas cargas; lotes carregados continuam até serem removidos). A ativação exige confirmação digitando o nome da instalação e, com MFA ligado, desafio de MFA.

**Critérios de aceite**

- **Dado** `FEEDSM_PERMITE_DEMO=true`, **Quando** Marcos ativa o modo digitando "FeedSM Demonstração", **Então** a seção mostra "Ativo desde 05/12/2026 10:30 por Marcos Oliveira" e a auditoria registra o evento.

### RF-402 Carregar lote de dados fictícios

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-652, RN-653, RN-654, RN-655, RN-656, RN-657 (regras-gerais, modo demonstração)
- **Descrição:** carga do lote "Empresa Exemplo" em uma operação, só pelo `administrador` e com no máximo um lote por instalação: conteúdo conforme RN-654 (300 usuários fictícios com e-mails no domínio reservado `demo.feedsm.invalid`, 2 portais, 25 itens, 12 grupos, 15 serviços, cerca de 900 registros principais: 480 INC, 150 REQ com 220 RITM, 20 PRB e 30 CHG, mais as tarefas, e 40 artigos) e registros com datas relativas ao momento da carga (ex.: INC aberto "há 3 horas", CHG agendada "amanhã 22:00"). Todo registro criado recebe o identificador do lote. A carga é transacional: falhou, nada fica.

**Critérios de aceite**

- **Dado** o modo ativo, **Quando** Marcos carrega "Empresa Exemplo" às 10:00 de 07/12/2026, **Então** o lote de RN-654 é criado com datas entre 60 dias atrás e 14 dias à frente, todo marcado com o lote `demo-20261207-1000`.
- **Dado** um lote já carregado, **Quando** o administrador tenta carregar outro, **Então** recebe "Já existe um lote de demonstração carregado. Remova o lote atual antes de carregar outro".
- **Dado** uma falha na criação de qualquer registro, **Quando** a carga é interrompida, **Então** nenhum dado do lote permanece no banco.

### RF-403 Remover lote completo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-661, RN-662 (regras-gerais, modo demonstração); RN-004, RN-016 (regras-gerais); P-029; R-005
- **Descrição:** remove os dados de negócio que têm o identificador do lote: registros, notas, anexos no Storage, aprovações, relógios de SLA, notificações, itens de feed, contas do Auth fictícias e configurações criadas pelo lote. A auditoria do lote não é apagada: as linhas mantêm o identificador do lote e são filtradas da interface (P-029). Se encontrar referência de linha real para linha do lote, para antes de apagar qualquer coisa e lista as referências. Ao final, mostra a contagem removida por tabela e confirma zero remanescentes.

**Critérios de aceite**

- **Dado** o lote `demo-20261207-1000` carregado, **Quando** o operador remove o lote, **Então** a verificação final mostra "0 registros remanescentes do lote" em todas as tabelas de negócio, os arquivos do lote somem do Storage e as linhas de auditoria do lote continuam no banco, fora da tela de auditoria.
- **Dado** um INC real, **Quando** alguém tenta vinculá-lo a um registro do lote ou atribuí-lo a um grupo fictício, **Então** o servidor recusa (RN-662).
- **Dado** uma referência de linha real para linha do lote encontrada durante a remoção, **Quando** a remoção começa, **Então** ela para antes de apagar qualquer coisa e lista as referências.

### RF-404 Marcação visual de dados fictícios

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-660 (regras-gerais, modo demonstração)
- **Descrição:** com lote carregado, toda página mostra faixa fixa "Instalação com dados de demonstração", e registros e usuários fictícios mostram o selo "Demonstração" nas listas e no detalhe.

**Critérios de aceite**

- **Dado** um lote carregado, **Quando** qualquer pessoa abre qualquer página, **Então** vê a faixa de demonstração no topo, sem cobrir conteúdo focado.

### RF-405 Instalação dedicada com reset agendado

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-663, RN-655 (regras-gerais, modo demonstração); P-008
- **Descrição:** formato recomendado: instalação própria de demonstração com reset agendado (padrão diário às 03:00 no fuso da instalação) que remove o lote, recarrega com datas relativas e limpa registros criados durante as apresentações. Agendamento pelo job `reset_demo`, Schedule `diario-demo` do Vercel Schedules com alvo `function` e fuso `America/Sao_Paulo` (ADR 0020, `10-system-design/filas-jobs-e-sla.md` SD-130 e SD-132).

**Critérios de aceite**

- **Dado** a instalação de demonstração com reset diário, **Quando** chega 03:00, **Então** o lote anterior é removido, um novo é carregado e o INC "aberto há 3 horas" passa a ter abertura em 00:00 do dia corrente.

### RF-406 Cenários do lote

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-654 (regras-gerais, modo demonstração)
- **Descrição:** o lote cobre as jornadas J-01 a J-05: REQ com três beneficiários de acesso ao ERP em estados diferentes, incidente grave com filhos, problema com erro conhecido, mudança normal com conflito no calendário, SLA em risco e violado, aprovação pendente, feed com conversas públicas e privadas, alertas deduplicados de monitoramento.

**Critérios de aceite**

- **Dado** o lote carregado, **Quando** o operador abre o calendário de mudanças, **Então** existe ao menos um conflito visível na semana corrente.

### RF-407 Nenhuma saída externa real com dados fictícios

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-658 (regras-gerais, modo demonstração)
- **Descrição:** notificações para usuários fictícios não saem por e-mail, Slack, Teams nem webhook: vão para uma caixa de saída interna de demonstração visível ao administrador. Webhooks de saída ficam suspensos para eventos de registros do lote.

**Critérios de aceite**

- **Dado** o INC fictício do lote recebendo nota pública, **Quando** a notificação é processada, **Então** nenhum e-mail é enviado ao provedor e a mensagem aparece em "Caixa de saída da demonstração".

### RF-408 Contas de demonstração por persona

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-657 (regras-gerais, modo demonstração)
- **Descrição:** na instalação dedicada, o administrador vê, na seção de demonstração, as senhas das contas de apresentação ("Solicitante", "Agente N1", "Coordenador", "Gestor de mudanças"), usadas no login normal. Na instalação mista, as contas fictícias não fazem login, salvo se o administrador ligar "Permitir login das contas de demonstração", ação auditada que expira em 24 horas.

**Critérios de aceite**

- **Dado** a instalação de demonstração com lote carregado, **Quando** o operador entra com a conta "Solicitante" do lote, **Então** vê o portal com os pedidos dessa persona.
- **Dado** uma instalação mista com o login das contas de demonstração desligado, **Quando** alguém tenta entrar com uma conta `@demo.feedsm.invalid`, **Então** o login é recusado.
- **Dado** o login das contas de demonstração ligado às 10:00, **Quando** chega 10:00 do dia seguinte, **Então** a permissão expira sozinha e o evento fica na auditoria.


## 16. Busca global, perfil, preferências e página inicial (RF-420 a RF-439)

Regras de referência: `03-regras-de-negocio/kanban-conhecimento-relatorios-e-busca.md`, seção 4 (RN-760 a RN-779); página inicial em RN-040 e RN-041 (regras-gerais); nota privada na busca em RN-359 (notas-publicas-e-privadas); direitos do titular em RN-609 a RN-614 (lgpd). Decisões: D-011, P-018, P-028.

### RF-420 Busca global

- **Fase:** MVP
- **Papéis:** agente, coordenador, gestor_de_mudancas, administrador, auditor
- **Regras:** RN-760, RN-764 (kanban-conhecimento-relatorios-e-busca); P-018
- **Descrição:** campo de busca no cabeçalho (atalho de teclado) que procura em número, título, descrição, notas visíveis, artigos e pessoas, com resultados agrupados por tipo, até 10 por grupo e "ver todos". Busca em texto completo do Postgres com dicionário `portuguese`. Filtros por tipo, estado e período na página de resultados `/buscar?termo=...`.

**Critérios de aceite**

- **Dado** Rafael, **Quando** busca "concentrador vpn", **Então** vê o PRB0000087, o INC0004512 e o KB0000162 em menos de 1 segundo (p95, RNF-004).

### RF-421 Busca respeita permissões e notas privadas

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-761, RN-762 (kanban-conhecimento-relatorios-e-busca); RN-359 (notas-publicas-e-privadas); RN-031 (regras-gerais); R-001
- **Descrição:** a busca roda com a identidade da pessoa e passa pela RLS. Texto de nota privada só é indexado e buscável para quem tem acesso de time ao registro. Itens sensíveis não aparecem para quem não tem acesso sensível. O solicitante busca apenas nos próprios registros e nos artigos do portal.

**Critérios de aceite**

- **Dado** a nota privada "Senha provisória: Feed@2026" no INC0004512, **Quando** Carla busca "Feed@2026", **Então** não há resultado.
- **Dado** Rafael sem acesso sensível, **Quando** busca "desligamento Letícia", **Então** nenhum RITM do item "Desligamento de colaborador" aparece, nem em contagem.

### RF-422 Ir direto pelo número

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-763, RN-762 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** termo no formato de número (`INC0004512`, `inc4512`, `RITM1311`) abre direto o registro se a pessoa tem acesso; sem acesso, mostra "Nenhum resultado" igual a número inexistente.

**Critérios de aceite**

- **Dado** Rafael, **Quando** digita "inc4512" e confirma, **Então** abre `/incidentes/INC0004512`.
- **Dado** Carla, **Quando** digita "CHG0000412", **Então** vê "Nenhum resultado para CHG0000412", a mesma mensagem de um número que não existe.

### RF-423 Perfil da pessoa

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-769 (kanban-conhecimento-relatorios-e-busca); RN-610 (lgpd)
- **Descrição:** página `/meu-perfil` com nome, foto (opcional), telefone, cargo, departamento, gestor e localização. A pessoa edita foto, telefone e nome de exibição; os demais campos vêm do administrador ou do SSO. Também mostra papéis e grupos (leitura) e contas de Slack e Teams vinculadas.

**Critérios de aceite**

- **Dado** Carla, **Quando** tenta editar o próprio departamento, **Então** o campo aparece somente leitura com "Alterado pela administração".

### RF-424 Escolha da página inicial

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-040, RN-041 (regras-gerais); RN-765 (kanban-conhecimento-relatorios-e-busca); D-011
- **Descrição:** a pessoa escolhe a página inicial após o login: feed (`/feed`), um painel (operacional ou "Meu trabalho") ou um portal. Padrão de fábrica (RN-041): `solicitante` vai ao portal principal; `agente`, `coordenador` e `gestor_de_mudancas` vão aos painéis (fila do grupo ou "Meu trabalho"); `administrador` e `auditor` vão ao feed. O administrador pode mudar o padrão por papel; a escolha da pessoa prevalece. Se a página escolhida deixar de estar disponível (portal desativado, papel removido), vale o padrão do papel.

**Critérios de aceite**

- **Dado** Juliana com a página inicial "Feed", **Quando** entra no FeedSM, **Então** cai em `/feed`.
- **Dado** Carla com a página inicial "Painel operacional" escolhida quando era agente e depois sem o papel `agente`, **Quando** entra, **Então** cai no portal padrão e vê o aviso "Sua página inicial foi redefinida".

### RF-425 Densidade da interface

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-767 (kanban-conhecimento-relatorios-e-busca); RNF-062, RNF-073
- **Descrição:** opção "Confortável" (padrão) ou "Compacta" para filas, kanban e listas. A densidade compacta não reduz alvos de toque abaixo de 24 px nem a fonte abaixo de 14 px.

**Critérios de aceite**

- **Dado** Rafael escolhendo "Compacta", **Quando** abre a fila, **Então** cabem ao menos 30% mais linhas na tela de 1280 por 800 px e a preferência vale em qualquer dispositivo em que ele entrar.

### RF-426 Tema claro, escuro e do sistema

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-766 (kanban-conhecimento-relatorios-e-busca); RNF-061
- **Descrição:** tema claro, escuro ou "seguir o sistema" (padrão). A marca dos portais e da instalação tem variantes para os dois temas, com contraste conferido nos dois. A escolha é aplicada antes da primeira pintura, sem piscar.

**Critérios de aceite**

- **Dado** Juliana com tema "Escuro", **Quando** abre qualquer página, **Então** a página já carrega escura, sem exibir o tema claro por um instante.

### RF-427 Preferências de notificação

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-452, RN-453 (notificacoes-e-automacoes); RN-770 (kanban-conhecimento-relatorios-e-busca)
- **Descrição:** tabela evento x canal (e-mail, app e Slack no MVP; Teams pessoal só na Fase 2, com o bot, P-022) com o que a regra da instalação permite e o que é obrigatório (RF-256). Opção "seguir automaticamente registros que eu comentar".

**Critérios de aceite**

- **Dado** Rafael sem conta do Slack vinculada, **Quando** abre as preferências, **Então** a coluna Slack aparece desabilitada com "Vincule sua conta do Slack para usar este canal".

### RF-428 Exportar meus dados

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-771, RN-753 (kanban-conhecimento-relatorios-e-busca); RN-611 (lgpd); P-028
- **Descrição:** em "Meu perfil", a pessoa baixa os próprios dados em JSON com o conteúdo de RN-611 (perfil, preferências, registros de que é solicitante ou beneficiária, notas públicas que escreveu ou recebeu, respostas de formulário), sem notas privadas (P-028). A consulta usa o identificador da sessão, nunca um parâmetro. Limite de exportações por dia conforme RN-753 (3 por titular).

**Critérios de aceite**

- **Dado** Carla, **Quando** pede "Exportar meus dados", **Então** recebe um arquivo JSON com os registros dela e nenhuma nota privada, e a auditoria registra a exportação.

### RF-429 Sessões e segurança da conta

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-504, RN-510 (autenticacao-e-papeis); P-041, P-042, P-043
- **Descrição:** em "Meu perfil", rota `/meu-perfil/seguranca`: trocar senha (encerra as outras sessões); cadastrar o fator de MFA, trocar o aplicativo autenticador com nova verificação e remover o fator só quando a política da instalação não exige MFA; "Sair dos outros dispositivos" (encerra as demais sessões e mantém a atual); lista de sessões com navegador, sistema, cidade aproximada e acessos dos últimos 30 dias. Sem códigos de recuperação de MFA no MVP: quem perde o aplicativo pede ao administrador a remoção do fator (P-041). A troca obrigatória de senha do primeiro login fica em `/trocar-senha` e não pede a senha atual (P-043).

**Critérios de aceite**

- **Dado** Carla com sessões no notebook e no celular, **Quando** troca a senha no notebook, **Então** a sessão do celular é encerrada e a do notebook continua.
- **Dado** Carla com sessões no notebook e no celular, **Quando** clica em "Sair dos outros dispositivos" no notebook, **Então** a sessão do celular é encerrada e a do notebook continua.
- **Dado** a política que exige MFA para o papel `agente`, **Quando** o agente Carlos abre `/meu-perfil/seguranca`, **Então** vê "Trocar aplicativo" e não vê "Remover fator".

### RF-430 Fuso e formato pessoais

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-768 (kanban-conhecimento-relatorios-e-busca); RN-014 (regras-gerais); P-014
- **Descrição:** a pessoa escolhe o próprio fuso (padrão o da instalação); datas e horas são exibidas no fuso pessoal, sempre com indicação quando difere do fuso do calendário do SLA.

**Critérios de aceite**

- **Dado** Diego com fuso `America/Manaus`, **Quando** vê o vencimento de um SLA calculado no calendário de São Paulo às 18:00, **Então** a tela mostra "17:00 (18:00 em São Paulo)".

### RF-431 Atalhos de teclado

- **Fase:** Fase 2
- **Papéis:** agente
- **Regras:** RN-773 (kanban-conhecimento-relatorios-e-busca); RNF-059
- **Descrição:** atalhos configuráveis para busca, novo incidente, nota pública, nota privada e navegação entre registros, com tela de ajuda e opção de desligar atalhos de uma tecla (WCAG 2.1.4).

