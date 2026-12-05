# Requisitos funcionais do FeedSM

Este documento lista o que o FeedSM faz, módulo por módulo, com identificador estável (`RF-nnn`), fase de entrega, papéis envolvidos, regras de negócio relacionadas e critérios de aceite no formato Dado, Quando, Então. Ele é a fonte para as histórias de usuário (`01-produto/roadmap-e-backlog.md`), para as specs da Fase 2 e para os casos de teste (`CT-nnn`). Os requisitos não funcionais (desempenho, segurança, LGPD, acessibilidade, operação) ficam em [requisitos-nao-funcionais.md](requisitos-nao-funcionais.md).

Atualizado em 2026-12-05, Fase 1. Contrato de referência: [lacunas-e-premissas.md](../00-controle/lacunas-e-premissas.md) e [glossario.md](../00-controle/glossario.md).

## Como ler

- **Faixas de ID** conforme o [README de controle](../00-controle/README.md). Cada módulo usa só uma parte da sua faixa: os números livres ficam reservados para requisitos futuros do mesmo módulo. ID nunca é reaproveitado.
- **Fase**: MVP, Fase 2 ou Fase 3. Requisitos de Fase 2 e Fase 3 trazem só a descrição; os critérios de aceite são escritos quando entrarem numa spec.
- **Papéis**: nomes técnicos de P-013 (`solicitante`, `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`). "Aprovador", "beneficiário", "observador", "visitante anônimo", "conta de integração" e "operador" não são papéis: são situações (ver glossário).
- **Regras**: os documentos de regras de negócio estão sendo escritos em paralelo. Por isso cada requisito cita a **faixa** do documento de regras correspondente (ex.: "RN-100 a RN-149 (requisicoes-itens-e-tarefas)"). A revisão substitui a faixa pelos IDs exatos quando os documentos existirem.
- **Estados** sempre pelo nome técnico do glossário (`em_espera`, `aguardando_aprovacao`). Rótulos de tela são configuráveis (RF-339).
- **URLs** citadas são propostas no padrão da skill (português, kebab-case, sem query string para navegação); a spec de cada módulo confirma. Telas internas usam coleções no plural (`/incidentes/INC0004512`, `/requisicoes/RITM0001311`, `/mudancas/calendario`), portais ficam em `/portais/<slug>`, administração em `/administracao`, e a API de máquina em `/api/v1/`.
- **Personas** dos exemplos vêm de `01-produto/personas-e-jornadas.md`: Carla Mendes (solicitante), Rafael Souza (agente N1), Juliana Prado (coordenadora e gestora de mudanças), Marcos Oliveira (administrador), Patrícia Lima (auditora e encarregada de dados).
- **Privacidade**: toda leitura citada aqui é garantida no servidor e no banco (RLS). Esconder um botão nunca é o controle; o critério de aceite de permissão negada sempre testa a chamada direta.

## Resumo por módulo e fase

| Módulo | Faixa | MVP | Fase 2 | Fase 3 | Total |
| --- | --- | --- | --- | --- | --- |
| Portais de serviço e catálogo | RF-001 a RF-049 | 18 | 3 | 0 | 21 |
| Carrinho e requisições: REQ, RITM e SCTASK | RF-050 a RF-079 | 18 | 1 | 0 | 19 |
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
| Administração, acessos, usuários e grupos | RF-320 a RF-369 | 34 | 1 | 1 | 36 |
| Integrações de entrada e de saída | RF-370 a RF-399 | 18 | 3 | 1 | 22 |
| Modo demonstração | RF-400 a RF-419 | 9 | 0 | 0 | 9 |
| Busca global, perfil, preferências e página inicial | RF-420 a RF-439 | 11 | 1 | 0 | 12 |
| **Total** | RF-001 a RF-439 | **217** | **33** | **4** | **254** |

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
| Autenticação: e-mail e senha, SSO e MFA ligáveis | RF-345 a RF-347 |
| Integrações de entrada e saída | RF-370 a RF-387 |
| Modo demonstração | RF-400 a RF-408 |
| Busca global com permissões | RF-420 a RF-422 |
| Perfil e preferências (página inicial, densidade, tema, notificações) | RF-423 a RF-430 |


## 1. Portais de serviço e catálogo (RF-001 a RF-049)

Regras de referência: `03-regras-de-negocio/catalogo-e-carrinho.md` (RN-050 a RN-099), `06-acessos-e-administracao/` (RN-500 a RN-549). Decisões: D-010, P-007, R-006.

### RF-001 Vários portais por instalação

- **Fase:** MVP
- **Papéis:** administrador (configura), solicitante (usa)
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); D-010
- **Descrição:** a instalação mantém um ou mais portais de serviço. Cada portal tem nome, slug, público (quem pode entrar), catálogo próprio, base de conhecimento própria e identidade visual própria. Um portal é marcado como padrão e responde na raiz do domínio; os demais respondem em `/portais/<slug-do-portal>` (ex.: `/portais/central-de-ti`, `/portais/portal-do-colaborador-rh`).

**Critérios de aceite**

- **Dado** a instalação com os portais "Central de TI" (padrão) e "Portal do Colaborador RH", **Quando** Carla Mendes acessa `/`, **Então** vê a página inicial da "Central de TI" e, ao acessar `/portais/portal-do-colaborador-rh`, vê o catálogo de RH com logotipo e cores do RH.
- **Dado** o portal "Portal do Colaborador RH" restrito ao público "Colaboradores CLT", **Quando** um usuário fora desse público acessa a URL do portal, **Então** recebe a página "Este portal não está disponível para você" com status 404 e nenhum item ou artigo do portal é revelado.

### RF-002 Identidade visual por portal

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** cada portal define logotipo (claro e escuro), favicon, cor primária, cor de destaque, imagem de capa opcional, texto de boas-vindas e rodapé. As cores passam pela verificação de contraste WCAG 2.2 AA (ver RNF-061) antes de salvar. Sem configuração própria, o portal herda a marca da instalação (RF-336).

**Critérios de aceite**

- **Dado** o administrador Marcos Oliveira editando o portal "Central de TI", **Quando** escolhe a cor primária `#F5D90A` com texto branco, **Então** a gravação é bloqueada com a mensagem "Contraste 1,4:1. O mínimo é 4,5:1 para texto normal" e a sugestão de usar texto escuro.
- **Dado** o portal "Portal do Colaborador RH" sem logotipo próprio, **Quando** é exibido, **Então** usa o logotipo da instalação e nenhum espaço vazio aparece no cabeçalho.

### RF-003 Portal público para navegação

- **Fase:** MVP
- **Papéis:** administrador, visitante anônimo
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); P-007; R-006
- **Descrição:** o administrador marca um portal como público. Visitante anônimo navega nas categorias, vê itens marcados individualmente como públicos e lê artigos públicos daquele portal. Itens e artigos são privados por padrão; tornar público é ato explícito por item e por artigo. Nenhum preço interno, grupo, SLA de tarefa ou dado pessoal é exibido ao anônimo.

**Critérios de aceite**

- **Dado** o portal "Central de TI" público, com o item "Acesso ao ERP" público e o item "Acesso a pastas de RH" privado, **Quando** um visitante sem sessão abre o catálogo, **Então** vê "Acesso ao ERP" e não vê "Acesso a pastas de RH", nem na listagem, nem na busca, nem por URL direta (que responde 404).
- **Dado** o portal "Portal do Colaborador RH" não público, **Quando** um visitante sem sessão acessa qualquer URL dele, **Então** é levado a `/entrar` e, depois do login, volta à URL pedida.

### RF-004 Login exigido para submeter, com retorno ao item

- **Fase:** MVP
- **Papéis:** visitante anônimo, solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); P-007
- **Descrição:** os botões "Solicitar" e "Adicionar ao carrinho" exigem sessão. Sem sessão, o sistema leva a `/entrar` guardando o destino (apenas caminho interno, nunca URL externa) e, depois do login, devolve a pessoa à página do item com o formulário vazio. Toda gravação é conferida no servidor; não basta esconder o botão.

**Critérios de aceite**

- **Dado** um visitante anônimo na página `/portais/central-de-ti/catalogo/acesso-ao-erp`, **Quando** clica em "Solicitar", **Então** é levado a `/entrar` e, depois de autenticar, volta à mesma página do item.
- **Dado** uma chamada direta à Server Action de submissão sem sessão, **Quando** chega ao servidor, **Então** é recusada sem criar REQ e o evento é registrado na auditoria como tentativa não autenticada.
- **Dado** o parâmetro de retorno com o valor `https://site-externo.com`, **Quando** o login termina, **Então** a pessoa vai para a página inicial do portal, nunca para o endereço externo.

### RF-005 Catálogo por portal com categorias

- **Fase:** MVP
- **Papéis:** solicitante, administrador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** cada portal publica um catálogo organizado em categorias e subcategorias (um nível de subcategoria no MVP). Um item pode aparecer em mais de um portal e em mais de uma categoria, sem duplicar a definição. A ordem das categorias e dos itens é definida pelo administrador.

**Critérios de aceite**

- **Dado** o item "Notebook padrão" publicado nos portais "Central de TI" e "Portal do Colaborador RH", **Quando** o administrador altera a descrição do item, **Então** a mudança aparece nos dois portais.
- **Dado** a categoria "Acessos" sem nenhum item visível para Carla, **Quando** ela navega no catálogo, **Então** a categoria não aparece na lista.

### RF-006 Quem vê e quem solicita cada item

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); RN-500 a RN-549 (acessos)
- **Descrição:** cada item tem duas listas de critérios: "pode ver" e "pode solicitar", por grupo, departamento, localização ou papel. Quem pode ver e não pode solicitar vê o item com o aviso "Você não pode solicitar este item. Fale com seu gestor." A regra é aplicada na consulta (RLS) e na submissão.

**Critérios de aceite**

- **Dado** o item "Licença Adobe Creative Cloud" com "pode solicitar" restrito ao departamento "Marketing", **Quando** Carla (departamento Financeiro) abre o item, **Então** vê a descrição, o botão "Solicitar" fica desabilitado com o aviso e uma submissão forçada pela API é recusada com erro 403.

### RF-007 Item sensível com restrição extra

- **Fase:** MVP
- **Papéis:** administrador, agente do grupo restrito
- **Regras:** RN-500 a RN-549 (acessos); RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** o item pode ser marcado como sensível (ex.: "Desligamento de colaborador", "Investigação de incidente de segurança"). Os RITM e SCTASK gerados por ele só são visíveis ao solicitante, ao beneficiário, aos aprovadores designados e aos membros dos grupos listados como "acesso sensível". Não aparecem em filas gerais, painéis, busca, feed nem exportação de quem não está nessa lista, nem para coordenador de outro grupo.

**Critérios de aceite**

- **Dado** o RITM0001402 do item sensível "Desligamento de colaborador", **Quando** Rafael Souza, agente do "Service Desk N1" sem acesso sensível, busca por "RITM0001402", **Então** a busca não retorna nada e o acesso direto pela URL responde 404.
- **Dado** o mesmo RITM, **Quando** o painel operacional calcula o volume do dia, **Então** o item conta no total agregado apenas para quem tem acesso sensível; para os demais o total exclui o registro.

### RF-008 Página do item de catálogo

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo (item público)
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); RN-300 a RN-349 (prioridade-sla-escalonamento)
- **Descrição:** a página do item mostra nome, descrição (texto formatado e sanitizado), categoria, prazo previsto em dias úteis derivado do SLA do pedido (RF-228), se exige aprovação, formulário de variáveis e os botões "Solicitar agora" e "Adicionar ao carrinho". Artigos relacionados aparecem ao lado.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com SLA de resolução de 3 dias úteis e aprovação do gestor, **Quando** Carla abre o item, **Então** vê "Prazo previsto: até 3 dias úteis após a aprovação" e "Este pedido passa pela aprovação do gestor do beneficiário".

### RF-009 Formulário dinâmico de variáveis

- **Fase:** MVP
- **Papéis:** administrador (define), solicitante (preenche)
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** o item define variáveis com os tipos: texto curto, texto longo, número, data, data e hora, escolha única (lista ou botões), escolha múltipla, sim ou não, referência a pessoa, referência a grupo, referência a serviço, anexo e texto informativo (sem resposta). Cada variável tem rótulo, texto de ajuda, obrigatoriedade, valor padrão, ordem e, quando cabe, mínimo, máximo e máscara.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com as variáveis "Módulo" (escolha única, obrigatória), "Perfil" (escolha única, obrigatória) e "Justificativa" (texto longo, opcional), **Quando** Carla envia sem escolher o perfil, **Então** o formulário mostra "Escolha o perfil de acesso" junto ao campo, leva o foco ao primeiro erro e preserva o que ela já preencheu.

### RF-010 Variáveis condicionais

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** cada variável pode ter uma condição de exibição e uma condição de obrigatoriedade, baseadas em respostas anteriores (igual, diferente, contém, preenchido, vazio; combinadas por "todas" ou "qualquer"). Variável oculta não é enviada e, se chegar ao servidor, é descartada. O servidor reavalia as condições na submissão.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com a variável "Centro de custo" visível e obrigatória só quando "Módulo" é "Financeiro", **Quando** Carla escolhe "Compras", **Então** "Centro de custo" não aparece e a submissão é aceita sem ele.
- **Dado** o mesmo item, **Quando** uma chamada forçada envia "Módulo" = "Financeiro" sem "Centro de custo", **Então** o servidor recusa com o erro de validação do campo, mesmo que o navegador não tenha mostrado o campo.

### RF-011 Validação das respostas no servidor

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** o esquema de validação de cada item é gerado a partir da definição das variáveis e aplicado no servidor em toda submissão (portal, API, e-mail não se aplica). Tipos, tamanhos, listas de opções, datas mínimas e referências a pessoa existente e ativa são conferidos. Texto livre é guardado como texto e escapado na saída.

**Critérios de aceite**

- **Dado** a variável "Data de início" com mínimo "hoje + 2 dias úteis", **Quando** a submissão traz uma data de ontem, **Então** é recusada com "A data de início precisa ser a partir de 09/12/2026".
- **Dado** a variável "Perfil" com as opções "Consulta" e "Lançamento", **Quando** a API recebe "Administrador", **Então** responde 422 com o campo e a lista de valores aceitos.

### RF-012 Versão do formulário preservada no pedido

- **Fase:** MVP
- **Papéis:** administrador, agente, solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** a submissão guarda as respostas junto com o rótulo e o tipo de cada variável no momento do pedido. Alterar ou remover uma variável do item não altera nem esconde respostas de RITM já criados.

**Critérios de aceite**

- **Dado** o RITM0001311 com a resposta "Perfil: Consulta", **Quando** o administrador renomeia a variável para "Nível de acesso", **Então** o RITM0001311 continua exibindo "Perfil: Consulta" e os novos pedidos exibem "Nível de acesso".

### RF-013 Busca no catálogo do portal

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); P-018
- **Descrição:** caixa de busca no portal que procura em nome, descrição, palavras-chave e sinônimos dos itens e nos artigos do portal, com dicionário `portuguese` (ignora acentos e plural). Resultado só traz o que a pessoa pode ver naquele portal.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com a palavra-chave "SAP", **Quando** Carla busca "sap financeiro", **Então** o item aparece no topo, seguido do artigo "Como pedir perfil no ERP".
- **Dado** um visitante anônimo, **Quando** busca "desligamento", **Então** o item privado "Desligamento de colaborador" não aparece.

### RF-014 Relatar um problema pelo portal

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** o portal tem a ação "Relatar um problema" (`/portais/<slug>/relatar-problema`) com título, descrição, serviço afetado (opcional, lista do CMDB leve), urgência percebida e anexos. Enquanto a pessoa digita o título, o portal sugere até cinco artigos (RF-285). A submissão cria um INC no estado `novo`, com impacto e urgência iniciais definidos pela regra do portal.

**Critérios de aceite**

- **Dado** Carla no portal "Central de TI", **Quando** envia "VPN não conecta desde as 9h" com serviço "VPN", **Então** é criado o INC0004513 em `novo`, atribuído ao grupo padrão do serviço "VPN", e ela vê a página de confirmação com o número e o prazo de primeira resposta.
- **Dado** Carla digitando "senha expirada", **Quando** o artigo "Trocar senha expirada" aparece na sugestão e ela marca "Isso resolveu", **Então** nenhum INC é criado e o evento conta como desvio de chamado no painel (RF-301).

### RF-015 Minhas solicitações no portal

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); RN-350 a RN-399 (notas)
- **Descrição:** a página `/portais/<slug>/minhas-solicitacoes` lista as REQ, RITM e INC de que a pessoa é solicitante ou beneficiária, com filtros "abertas", "concluídas" e "todas", estado, prazo do pedido e última atualização pública. Nunca exibe SCTASK, ITASK, notas privadas, grupo interno nem SLA de tarefa.

**Critérios de aceite**

- **Dado** a REQ0001024 de Carla com três RITM para Bruno, Letícia e Diego, **Quando** Bruno abre "Minhas solicitações", **Então** vê apenas o RITM0001311, do qual é beneficiário, e não vê os itens de Letícia e Diego.

### RF-016 Página inicial do portal e avisos

- **Fase:** MVP
- **Papéis:** administrador, solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** a página inicial de cada portal mostra boas-vindas, busca, categorias, até oito itens em destaque, artigos em destaque e avisos. Aviso tem título, texto, nível (informação, atenção, indisponibilidade), período de exibição e serviço relacionado opcional. Avisos de indisponibilidade de um serviço aparecem também no formulário "Relatar um problema" quando o serviço escolhido é o mesmo.

**Critérios de aceite**

- **Dado** o aviso "E-mail lento, equipe atuando" ligado ao serviço "E-mail corporativo", válido em 07/12/2026 das 08:00 às 18:00, **Quando** Carla escolhe "E-mail corporativo" em "Relatar um problema" às 10:15, **Então** vê o aviso acima do formulário com a opção "Quero ser avisada quando normalizar".

### RF-017 Artigos de conhecimento no portal

- **Fase:** MVP
- **Papéis:** solicitante, visitante anônimo
- **Regras:** P-011
- **Descrição:** o portal exibe os artigos publicados para aquele portal e para o público da pessoa (RF-283), com navegação por categoria e busca. Artigo interno nunca aparece no portal.

**Critérios de aceite**

- **Dado** o artigo KB0000150 "Configurar VPN no Windows 11" publicado no portal "Central de TI" com visibilidade "público", **Quando** um visitante anônimo abre `/portais/central-de-ti/artigos/configurar-vpn-no-windows-11`, **Então** lê o artigo sem login.

### RF-018 Anexos no pedido

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** P-015; RNF-120 a RNF-123
- **Descrição:** variável do tipo anexo e anexos livres no pedido e no incidente, com limite de 25 MB por arquivo, lista de tipos permitidos, verificação dos bytes do arquivo e bloqueio de download até a verificação antivírus terminar.

**Critérios de aceite**

- **Dado** Carla anexando `planilha.xlsm` com tipo não permitido, **Quando** envia, **Então** vê "Tipo de arquivo não permitido. Envie PDF, PNG, JPG, DOCX, XLSX ou TXT" e o arquivo não é gravado.
- **Dado** um anexo ainda em verificação, **Quando** o agente clica em baixar, **Então** vê "Arquivo em verificação de segurança" e o download só fica disponível depois do resultado limpo.

### RF-019 Itens favoritos e mais pedidos

- **Fase:** Fase 2
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** a pessoa marca itens como favoritos; o portal mostra "Seus favoritos" e "Mais pedidos no seu departamento nos últimos 30 dias".

### RF-020 Domínio próprio por portal

- **Fase:** Fase 2
- **Papéis:** administrador, operador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** um portal pode responder num domínio próprio (ex.: `rh.empresa.com.br`), configurado pelo operador na Vercel e associado ao portal no painel. Exige ajuste de URLs permitidas do Auth. Detalhes de configuração de domínio na Vercel: a verificar em https://vercel.com/docs/domains.

### RF-021 Pedir de novo a partir de um pedido anterior

- **Fase:** Fase 2
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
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
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** o solicitante preenche o formulário do item e escolhe "Adicionar ao carrinho". As respostas são validadas no servidor (RF-011) e o item entra no carrinho com um resumo das respostas. O carrinho é guardado no banco por pessoa e por portal e sobrevive ao fechamento do navegador por 30 dias.

**Critérios de aceite**

- **Dado** Carla com o carrinho vazio no portal "Central de TI", **Quando** adiciona "Mouse sem fio" e "Acesso ao ERP", **Então** o ícone do carrinho mostra "2" e o anúncio para leitor de tela diz "Item adicionado. Carrinho com 2 itens".
- **Dado** um carrinho com itens adicionados há 31 dias, **Quando** a rotina diária de limpeza roda, **Então** o carrinho é esvaziado e nenhum registro é criado.

### RF-051 Carrinho com vários itens e beneficiários diferentes

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** cada linha do carrinho tem um beneficiário, que por padrão é o solicitante. O solicitante escolhe outra pessoa ativa da instalação, desde que o item permita pedir para terceiros e o solicitante possa pedir para aquela pessoa (critério do item: qualquer pessoa, pessoas do mesmo departamento ou subordinados diretos). Itens diferentes podem ter beneficiários diferentes na mesma REQ.

**Critérios de aceite**

- **Dado** o carrinho de Carla com "Notebook padrão" para Bruno Costa e "Mouse sem fio" para ela mesma, **Quando** submete, **Então** a REQ0001025 tem dois RITM, um com beneficiário Bruno e outro com beneficiária Carla, e cada um aparece em "Minhas solicitações" do respectivo beneficiário.
- **Dado** o item "Acesso ao ERP" com a regra "pedir só para subordinados diretos", **Quando** Carla escolhe como beneficiário uma pessoa de outra gerência, **Então** o seletor não oferece a pessoa e uma chamada forçada é recusada com "Você só pode pedir este item para pessoas da sua equipe".

### RF-052 Mesmo item para várias pessoas numa única submissão

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** itens marcados como "por pessoa" aceitam vários beneficiários de uma vez. O carrinho gera uma linha por beneficiário com as mesmas respostas, que podem ser ajustadas individualmente antes de submeter. Na submissão cada beneficiário gera um RITM, com aprovação e atendimento próprios. Limite de 50 beneficiários por linha.

**Critérios de aceite**

- **Dado** Carla no item "Acesso ao ERP" com módulo "Financeiro" e perfil "Consulta", **Quando** escolhe Bruno Costa, Letícia Ramos e Diego Alves e submete, **Então** são criados REQ0001024 e os itens RITM0001311, RITM0001312 e RITM0001313, cada um com seu beneficiário e as mesmas respostas, e três aprovações independentes do gestor de cada beneficiário.
- **Dado** a linha de Diego, **Quando** Carla muda o perfil dele para "Lançamento" antes de submeter, **Então** só o RITM0001313 sai com "Lançamento".

### RF-053 Revisar, editar e remover itens do carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** a página `/portais/<slug>/carrinho` lista as linhas com item, beneficiário, resumo das respostas e prazo previsto. Permite editar as respostas, trocar o beneficiário, duplicar a linha e remover. Mostra o aviso "Itens com aprovação só começam depois de aprovados".

**Critérios de aceite**

- **Dado** o carrinho com três linhas, **Quando** Carla remove a linha de Letícia, **Então** a linha some, o total passa para dois e aparece "Item removido. Desfazer" por 10 segundos.

### RF-054 Solicitar agora, sem carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** "Solicitar agora" submete apenas o item da página, criando uma REQ com um ou mais RITM (se for por pessoa), sem mexer no carrinho existente.

**Critérios de aceite**

- **Dado** Carla com dois itens no carrinho, **Quando** usa "Solicitar agora" em "Troca de senha do ERP", **Então** é criada a REQ0001026 com um RITM e o carrinho continua com os dois itens.

### RF-055 Submissão atômica do carrinho

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); P-005
- **Descrição:** a submissão cria a REQ, os RITM, as aprovações e (para itens sem aprovação) as primeiras SCTASK numa única transação. Se qualquer item falhar na revalidação (item desativado, beneficiário inativo, resposta inválida), nada é criado e a pessoa vê qual linha falhou. A submissão é idempotente por uma chave enviada pelo formulário: duplo clique não gera duas REQ.

**Critérios de aceite**

- **Dado** o carrinho com três linhas e a linha 2 com beneficiário desativado depois de adicionada, **Quando** Carla submete, **Então** nenhuma REQ é criada e a linha 2 aparece marcada com "Letícia Ramos não está mais ativa. Escolha outra pessoa ou remova a linha".
- **Dado** Carla clicando duas vezes em "Enviar pedido" em menos de um segundo, **Quando** as duas chamadas chegam, **Então** existe uma única REQ0001024 e a segunda chamada devolve a mesma confirmação.

### RF-056 Estado derivado da REQ

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** a REQ não tem workflow próprio. Seu estado é calculado a partir dos RITM: `aberta` enquanto houver ao menos um RITM não terminal; `cancelada` quando todos os RITM estão `cancelado`; `concluida` quando todos são terminais e ao menos um não está `cancelado`. O cálculo roda no banco a cada mudança de RITM e não pode ser alterado manualmente.

**Critérios de aceite**

- **Dado** a REQ0001024 com RITM0001311 `concluido`, RITM0001312 `rejeitado` e RITM0001313 `em_atendimento`, **Quando** o RITM0001313 vai a `concluido`, **Então** a REQ0001024 passa a `concluida` e o solicitante recebe uma notificação de conclusão com o resultado de cada item.
- **Dado** a REQ0001027 com dois RITM, **Quando** ambos são cancelados, **Então** a REQ passa a `cancelada`.
- **Dado** um agente com acesso de escrita, **Quando** tenta alterar o estado da REQ por API, **Então** recebe 422 "O estado da requisição é calculado pelos itens".

### RF-057 Estados e transições do RITM

- **Fase:** MVP
- **Papéis:** agente, coordenador, solicitante
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** o RITM segue os estados `aguardando_aprovacao`, `aberto`, `em_atendimento`, `em_espera`, `concluido`, `nao_concluido`, `rejeitado`, `cancelado`. Nasce em `aguardando_aprovacao` se o item exige aprovação; senão em `aberto`. Vai a `em_atendimento` quando a primeira SCTASK sai de `aberta`. Vai a `concluido` quando todas as SCTASK estão terminais e ao menos uma `concluida` sem nenhuma `nao_concluida` obrigatória; vai a `nao_concluido` quando uma SCTASK obrigatória termina `nao_concluida`.

**Critérios de aceite**

- **Dado** o RITM0001311 com as SCTASK0002047 `concluida` e SCTASK0002048 `em_atendimento`, **Quando** a SCTASK0002048 vai a `concluida`, **Então** o RITM0001311 vai a `concluido` automaticamente.
- **Dado** o RITM0001312 com a SCTASK obrigatória SCTASK0002050 encerrada como `nao_concluida` com o motivo "Perfil inexistente no ERP", **Quando** não há outra SCTASK aberta, **Então** o RITM vai a `nao_concluido` e a beneficiária vê o motivo como nota pública.

### RF-058 Solicitante e beneficiário distintos

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); RN-350 a RN-399 (notas)
- **Descrição:** solicitante e beneficiário são campos distintos do RITM. Os dois veem o RITM, recebem notas públicas e notificações e podem responder. O solicitante vê a REQ inteira; o beneficiário vê só os RITM em que é beneficiário.

**Critérios de aceite**

- **Dado** o RITM0001312 com solicitante Carla e beneficiária Letícia, **Quando** o agente escreve a nota pública "Acesso liberado, entre com sua senha de rede", **Então** Carla e Letícia recebem a notificação e as duas veem a nota no portal.

### RF-059 Cancelar um item

- **Fase:** MVP
- **Papéis:** solicitante, agente, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** o solicitante cancela um RITM enquanto ele está em `aguardando_aprovacao` ou `aberto` (antes de qualquer SCTASK iniciar). Em `em_atendimento`, o solicitante pede o cancelamento e o agente decide. O cancelamento leva as aprovações pendentes a `cancelada` e as SCTASK não terminais a `cancelada`, com o motivo copiado.

**Critérios de aceite**

- **Dado** o RITM0001313 em `aguardando_aprovacao` com a aprovação APR0003312 `pendente`, **Quando** Carla cancela com o motivo "Diego saiu da equipe", **Então** o RITM vai a `cancelado`, a APR0003312 vai a `cancelada`, o aprovador recebe "Aprovação cancelada pelo solicitante" e a REQ recalcula o estado.
- **Dado** o RITM0001311 em `em_atendimento`, **Quando** Carla abre o item, **Então** o botão disponível é "Pedir cancelamento" e não "Cancelar".

### RF-060 Cancelamento da REQ em cascata

- **Fase:** MVP
- **Papéis:** solicitante, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** cancelar a REQ cancela, numa única transação, todos os RITM não terminais e, por consequência, suas aprovações pendentes e SCTASK não terminais. RITM já terminais não mudam. O solicitante só cancela a REQ se todos os RITM não terminais puderem ser cancelados por ele (RF-059); o coordenador do grupo responsável pode cancelar em qualquer estado não terminal, com motivo.

**Critérios de aceite**

- **Dado** a REQ0001024 com RITM0001311 `concluido`, RITM0001312 `aguardando_aprovacao` e RITM0001313 `aberto` com SCTASK0002060 `aberta`, **Quando** Carla cancela a REQ com o motivo "Projeto suspenso", **Então** RITM0001312 e RITM0001313 vão a `cancelado`, a SCTASK0002060 vai a `cancelada`, a aprovação pendente vai a `cancelada`, o RITM0001311 continua `concluido` e a REQ vai a `concluida`.
- **Dado** a falha de gravação de um dos itens durante o cancelamento, **Quando** a transação é desfeita, **Então** nenhum item muda de estado e Carla vê "Não foi possível cancelar agora. Nada foi alterado".

### RF-061 Visão consolidada da REQ para o solicitante

- **Fase:** MVP
- **Papéis:** solicitante
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** a página `/portais/<slug>/minhas-solicitacoes/REQ0001024` mostra todos os itens com beneficiário, estado público, prazo do pedido, aprovação (quem e quando, sem comentário privado do aprovador se marcado como interno) e conversa pública de cada item.

**Critérios de aceite**

- **Dado** a REQ0001024 com três itens, **Quando** Carla abre a página, **Então** vê os três itens, cada um com seu estado e prazo, e nenhum nome de grupo interno ou de SCTASK.

### RF-062 Agente vê a SCTASK de um RITM sem ver os demais itens da REQ

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); RN-500 a RN-549 (acessos)
- **Descrição:** a visibilidade de um agente sobre uma SCTASK dá acesso de leitura ao RITM pai (variáveis, beneficiário, notas públicas e privadas do RITM) e ao número e estado da REQ, mas não aos outros RITM da mesma REQ nem às respostas deles. A regra vale na interface, na API, na busca, no kanban do pai e na exportação, garantida por RLS.

**Critérios de aceite**

- **Dado** a REQ0001030 com RITM0001320 "Notebook padrão" e RITM0001321 "Acesso a pastas de RH", e a agente Fernanda do grupo "Suporte de Campo" atribuída à SCTASK0002070 do RITM0001320, **Quando** Fernanda abre a REQ0001030, **Então** vê apenas o RITM0001320 e a indicação "1 item não visível para você", sem título nem número do outro item.
- **Dado** a mesma agente, **Quando** consulta `GET /api/v1/registros/RITM0001321` com o próprio token, **Então** recebe 404.

### RF-063 Variáveis do RITM para o agente

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** o agente vê as respostas do formulário no RITM e em cada SCTASK filha. Pode corrigir uma resposta enquanto o RITM não é terminal, com justificativa obrigatória; a alteração gera entrada na atividade com valor antigo e novo e não reavalia aprovações já decididas, salvo se a variável estiver marcada como "reaprovar se mudar".

**Critérios de aceite**

- **Dado** o RITM0001311 com "Perfil: Consulta" e a variável marcada "reaprovar se mudar", **Quando** Rafael altera para "Lançamento" com a justificativa "Pedido confirmado por telefone", **Então** a atividade mostra "Perfil: Consulta para Lançamento", uma nova aprovação é criada em `pendente` e o RITM volta a `aguardando_aprovacao`.

### RF-064 Pedido em nome de outra pessoa pelo agente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** o agente abre um pedido em nome de um usuário (atendimento por telefone): escolhe o item, o solicitante e o beneficiário. A REQ registra "aberta por Rafael Souza em nome de Carla Mendes" e segue as mesmas regras de "pode solicitar" do solicitante escolhido.

**Critérios de aceite**

- **Dado** Rafael ao telefone com Carla, **Quando** cria o pedido "Mouse sem fio" em nome dela, **Então** a REQ0001031 mostra Carla como solicitante, a atividade registra Rafael como autor da abertura e Carla recebe a confirmação por e-mail.

### RF-065 Rejeição da aprovação encerra o item

- **Fase:** MVP
- **Papéis:** aprovador, solicitante
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** quando a regra de aprovação do RITM termina em rejeição (RF-166), o RITM vai a `rejeitado`, nenhuma SCTASK é criada e o motivo da rejeição vira nota pública para solicitante e beneficiário.

**Critérios de aceite**

- **Dado** o RITM0001312 em `aguardando_aprovacao`, **Quando** o gestor Henrique Lopes rejeita com "Letícia não precisa do módulo Financeiro", **Então** o RITM vai a `rejeitado`, nenhuma SCTASK existe para ele e Carla e Letícia recebem a notificação com o motivo.

### RF-066 Lista de trabalho do RITM com as SCTASK

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** a página do RITM para o time (`/requisicoes/RITM0001311`) mostra as SCTASK em ordem de modelo com estado, grupo, responsável e SLA de cada uma, a indicação de quais estão `pendente` aguardando predecessora, e o atalho para o kanban do pai (RF-204).

**Critérios de aceite**

- **Dado** o RITM0001311 com SCTASK0002047 `em_atendimento` e SCTASK0002048 `pendente`, **Quando** Rafael abre o RITM, **Então** a SCTASK0002048 aparece com o rótulo "Aguardando SCTASK0002047" e sem relógio de SLA.

### RF-067 Encerramento de SCTASK com resultado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** ao encerrar uma SCTASK, o agente escolhe `concluida` ou `nao_concluida` e preenche a nota de encerramento. `nao_concluida` exige motivo. A nota de encerramento é privada por padrão; o agente pode marcar "enviar ao solicitante" para publicá-la.

**Critérios de aceite**

- **Dado** a SCTASK0002047 em `em_atendimento`, **Quando** o agente tenta encerrar como `nao_concluida` sem motivo, **Então** o botão fica bloqueado com "Informe o motivo para encerrar como não concluída".

### RF-068 Copiar dados do RITM para um incidente ou para outro pedido

- **Fase:** Fase 2
- **Papéis:** agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** a partir de um RITM, o agente cria um INC relacionado (vínculo `relacionado`) ou converte um pedido aberto por engano em incidente, preservando solicitante, descrição e anexos.


## 3. Incidentes (RF-080 a RF-109)

Regras de referência: `03-regras-de-negocio/incidentes.md` (RN-150 a RN-199), `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-300 a RN-349). Estados: `novo`, `em_atendimento`, `em_espera`, `resolvido`, `fechado`, `cancelado`.

### RF-080 Registrar incidente pelo agente

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** formulário de registro rápido (`/incidentes/registrar-incidente`, também por atalho de teclado) com solicitante (busca por nome, e-mail ou matrícula), canal (telefone, portal, e-mail, chat, monitoramento, presencial), título, descrição, categoria, serviço afetado, sistema afetado, impacto, urgência, grupo e responsável. A prioridade é calculada pela matriz (RF-220). Campos obrigatórios no MVP: solicitante, título, impacto, urgência e grupo.

**Critérios de aceite**

- **Dado** Rafael Souza atendendo uma ligação de Carla, **Quando** registra "Impressora do 2º andar não imprime" com impacto `medio` e urgência `media`, **Então** é criado o INC0004514 com prioridade P3, estado `novo`, grupo "Service Desk N1" e relógios de SLA de resposta e resolução iniciados.
- **Dado** um usuário só com o papel `solicitante`, **Quando** tenta abrir `/incidentes/registrar-incidente`, **Então** é levado ao portal em "Relatar um problema" (RF-014) e o formulário interno não é exibido.

### RF-081 Estados e transições do incidente

- **Fase:** MVP
- **Papéis:** agente, coordenador, solicitante
- **Regras:** RN-150 a RN-199 (incidentes); `04-workflows/workflows-por-tipo.md`
- **Descrição:** transições permitidas no MVP: `novo` para `em_atendimento` (ao assumir ou ao primeiro trabalho), `novo` ou `em_atendimento` para `em_espera` (com motivo), `em_espera` para `em_atendimento`, `em_atendimento` para `resolvido` (com código e nota de resolução), `resolvido` para `em_atendimento` (reabertura), `resolvido` para `fechado` (confirmação ou prazo), qualquer não terminal para `cancelado` (com motivo, só agente). Transição fora da lista é recusada no servidor.

**Critérios de aceite**

- **Dado** o INC0004512 em `novo`, **Quando** uma chamada tenta levá-lo direto a `fechado`, **Então** o servidor responde 422 "Transição de novo para fechado não permitida".
- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael o assume e registra a primeira nota pública, **Então** o SLA de resposta é marcado como cumprido no horário da nota.

### RF-082 Classificação com categoria, serviço e sistema afetado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** categoria e subcategoria (lista do administrador), serviço afetado e sistema afetado (CMDB leve, RF-338). O serviço pode sugerir o grupo de atendimento padrão. Não há relacionamento entre itens de configuração no MVP.

**Critérios de aceite**

- **Dado** o serviço "VPN" com grupo padrão "Redes", **Quando** Rafael escolhe o serviço num INC ainda sem grupo, **Então** o grupo é preenchido com "Redes" e pode ser trocado antes de salvar.

### RF-083 Atribuição e reatribuição

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-150 a RN-199 (incidentes); RN-500 a RN-549 (acessos)
- **Descrição:** todo INC tem um grupo; o responsável é opcional e precisa ser membro do grupo. Reatribuir a outro grupo exige motivo, limpa o responsável e conta na métrica de reatribuições. Só membros do grupo atual e coordenadores podem reatribuir.

**Critérios de aceite**

- **Dado** o INC0004512 do grupo "Service Desk N1", **Quando** Rafael reatribui para "Redes" com o motivo "Falha no concentrador VPN", **Então** o grupo muda, o responsável fica vazio, a fila de "Redes" recebe o registro e a atividade registra o motivo.
- **Dado** a agente Fernanda do grupo "Suporte de Campo", sem acesso ao INC0004512, **Quando** tenta reatribuí-lo pela API, **Então** recebe 404.

### RF-084 Colocar em espera com motivo

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-150 a RN-199 (incidentes); RN-300 a RN-349 (sla)
- **Descrição:** ir a `em_espera` exige um `motivo_espera` (`aguardando_usuario`, `aguardando_fornecedor`, `aguardando_mudanca`, `aguardando_aprovacao`, `outro`) e, em `outro`, texto livre. O efeito no SLA segue a configuração do motivo (RF-227). Com `aguardando_usuario`, uma resposta pública do solicitante devolve o registro a `em_atendimento` automaticamente.

**Critérios de aceite**

- **Dado** o INC0004512 em `em_espera` com motivo `aguardando_usuario`, **Quando** Carla responde ao e-mail da última nota pública, **Então** a resposta entra como nota pública, o INC volta a `em_atendimento` e o relógio de resolução retoma.

### RF-085 Resolução, confirmação e fechamento automático

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** resolver exige código de resolução (lista configurável: "Resolvido com solução definitiva", "Solução de contorno", "Resolvido pelo usuário", "Sem reprodução", "Duplicado") e nota de resolução, que é pública. O solicitante recebe "Seu problema foi resolvido?" com "Sim, pode fechar" e "Não, continua". Sem resposta, o INC vai a `fechado` depois do prazo configurado (padrão 3 dias úteis, RF-344). ITASK abertas impedem resolver.

**Critérios de aceite**

- **Dado** o INC0004512 resolvido em 04/12/2026 (sexta) às 16:00 e prazo de 3 dias úteis, **Quando** Carla não responde, **Então** o INC vai a `fechado` em 09/12/2026 (quarta) às 16:00, considerando o calendário de expediente.
- **Dado** o INC0004512 com a ITASK0000120 `em_atendimento`, **Quando** Rafael tenta resolver, **Então** vê "Existe 1 tarefa aberta: ITASK0000120. Conclua ou cancele antes de resolver".

### RF-086 Reabertura pelo solicitante

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** enquanto o INC está `resolvido`, o solicitante pode responder "Não, continua" com comentário; o INC volta a `em_atendimento`, com o mesmo grupo e responsável, e o contador de reaberturas aumenta. Depois de `fechado`, não reabre: o portal oferece "Relatar de novo", que cria um INC com vínculo `relacionado`.

**Critérios de aceite**

- **Dado** o INC0004512 `fechado`, **Quando** Carla responde ao e-mail antigo, **Então** é criado o INC0004530 com vínculo `relacionado` ao INC0004512 e Carla recebe o novo número.

### RF-087 Incidente grave

- **Fase:** MVP
- **Papéis:** coordenador, agente, gestor_de_mudancas
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** um coordenador marca um INC P1 como "incidente grave". A marcação notifica imediatamente a lista de comunicação de incidente grave (configurável), fixa o registro no topo do painel operacional, abre um aviso de indisponibilidade no portal do serviço afetado (RF-016, editável antes de publicar) e exige registro de comunicações a cada intervalo configurado (padrão 60 minutos), com lembrete ao responsável.

**Critérios de aceite**

- **Dado** o INC0004540 P1 "ERP fora do ar para todas as filiais", **Quando** Juliana Prado marca como incidente grave, **Então** a lista "Comitê de crise" recebe e-mail e mensagem no canal do Teams configurado em até 1 minuto, e o portal "Central de TI" passa a exibir o aviso do serviço "ERP".
- **Dado** um agente sem papel `coordenador`, **Quando** tenta marcar o incidente como grave, **Então** a ação não aparece e a chamada direta é recusada com 403.

### RF-088 Vínculos do incidente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-150 a RN-199 (incidentes); RN-200 a RN-249 (problemas); RN-250 a RN-299 (mudancas)
- **Descrição:** vínculos `duplicado_de` (INC para INC), `pai_filho` (INC para INC), `causado_por` (INC para CHG), `relacionado` (qualquer) e o vínculo com PRB. Marcar como `duplicado_de` cancela o INC duplicado com motivo "Duplicado" e copia o solicitante como observador do original.

**Critérios de aceite**

- **Dado** o INC0004515 aberto por Letícia com o mesmo problema do INC0004512, **Quando** Rafael marca INC0004515 como duplicado de INC0004512, **Então** o INC0004515 vai a `cancelado` com motivo "Duplicado de INC0004512" e Letícia passa a receber as notas públicas do INC0004512.

### RF-089 Incidente pai propaga resolução aos filhos

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** ao resolver um INC pai, os filhos não terminais vão a `resolvido` com o mesmo código e a nota de resolução do pai, e cada solicitante recebe a notificação. Notas públicas do pai podem ser replicadas aos filhos com a opção "enviar também aos filhos".

**Critérios de aceite**

- **Dado** o INC0004540 pai com 23 filhos abertos, **Quando** Juliana resolve o pai, **Então** os 23 filhos vão a `resolvido` em até 1 minuto e cada solicitante recebe uma notificação individual.

### RF-090 Criar problema a partir de incidentes

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** a partir de um INC, ou de uma seleção de INC na fila, a ação "Criar problema" cria um PRB com título, serviço e descrição copiados e vincula os INC selecionados.

**Critérios de aceite**

- **Dado** a seleção de INC0004512, INC0004515 e INC0004518, **Quando** Juliana usa "Criar problema", **Então** é criado o PRB0000087 em `novo` com os três incidentes vinculados.

### RF-091 Artigos e erros conhecidos sugeridos

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** P-011
- **Descrição:** no INC, o painel lateral sugere artigos e erros conhecidos pelo título, categoria e serviço. O agente pode anexar um artigo ao INC como nota pública com link e marcá-lo como "ajudou a resolver".

**Critérios de aceite**

- **Dado** o INC0004512 com serviço "VPN", **Quando** Rafael abre o registro, **Então** o painel mostra o erro conhecido KB0000162 "VPN cai após atualização do cliente 7.2" ligado ao PRB0000087.

### RF-092 Incidentes criados por integração

- **Fase:** MVP
- **Papéis:** conta de integração, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** INC criados por API, webhook ou e-mail (RF-370 a RF-380) mostram o canal e a origem, guardam o identificador externo e passam pela deduplicação e correlação configuradas na origem.

**Critérios de aceite**

- **Dado** a origem "Alertmanager Produção", **Quando** chega o alerta `HighCPU` do host `srv-erp-01`, **Então** é criado o INC0004550 com canal "monitoramento", origem "Alertmanager Produção" e identificador externo igual à impressão digital do alerta.

### RF-093 Cancelamento de incidente

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** o agente cancela com motivo ("Aberto por engano", "Duplicado", "Não é incidente"). O solicitante pode retirar o próprio INC enquanto está em `novo`.

**Critérios de aceite**

- **Dado** o INC0004516 em `novo` aberto por Carla, **Quando** ela escolhe "Não preciso mais", **Então** o INC vai a `cancelado`, os relógios de SLA param sem violação e o grupo é avisado no app.

### RF-094 Pesquisa de satisfação

- **Fase:** Fase 2
- **Papéis:** solicitante, coordenador
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** ao fechar um INC ou RITM, o solicitante recebe uma pesquisa de uma pergunta (1 a 5) e comentário opcional. Resultado entra no painel gerencial.

### RF-095 Modelos de incidente

- **Fase:** Fase 2
- **Papéis:** agente, administrador
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** modelos que preenchem categoria, serviço, impacto, urgência, grupo e texto padrão para ocorrências recorrentes ("Troca de toner", "Bloqueio de conta").


## 4. Problemas (RF-110 a RF-129)

Regras de referência: `03-regras-de-negocio/problemas.md` (RN-200 a RN-249). Estados: `novo`, `em_analise`, `causa_identificada`, `erro_conhecido`, `resolvido`, `fechado`, `cancelado`.

### RF-110 Registrar problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** registro de PRB com título, descrição, serviço e sistema afetados, impacto, urgência (prioridade pela matriz), grupo e responsável. Pode nascer vazio ou a partir de incidentes (RF-090).

**Critérios de aceite**

- **Dado** Juliana Prado com papel `coordenador`, **Quando** registra "Quedas recorrentes da VPN às segundas" com impacto `alto` e urgência `media`, **Então** é criado o PRB0000088 com prioridade P2, estado `novo` e grupo "Redes".

### RF-111 Estados e transições do problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** `novo` para `em_analise`; `em_analise` para `causa_identificada` (exige causa raiz preenchida); `causa_identificada` para `erro_conhecido` (exige solução de contorno e artigo de erro conhecido publicado, RF-114); `causa_identificada` ou `erro_conhecido` para `resolvido` (exige solução definitiva ou CHG vinculada fechada); `resolvido` para `fechado` (revisão concluída pelo coordenador); qualquer não terminal para `cancelado` com motivo.

**Critérios de aceite**

- **Dado** o PRB0000087 em `em_analise` sem causa raiz, **Quando** Juliana tenta mudar para `causa_identificada`, **Então** vê "Preencha a causa raiz antes de avançar".

### RF-112 Vincular vários incidentes a um problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** um PRB tem N INC vinculados; um INC tem no máximo um PRB. A página do PRB lista os INC com estado e prioridade e o total de incidentes abertos e fechados. A página do INC mostra o PRB e, se houver, o erro conhecido.

**Critérios de aceite**

- **Dado** o INC0004518 já vinculado ao PRB0000087, **Quando** Rafael tenta vinculá-lo ao PRB0000088, **Então** vê "Este incidente já está ligado ao PRB0000087. Desvincule antes de ligar a outro problema".

### RF-113 Análise de causa raiz

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** campos de análise: sintomas, causa raiz, método usado (cinco porquês, Ishikawa, linha do tempo, outro), fatores contribuintes e evidências (anexos). Campos visíveis só a agentes com acesso ao PRB.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana preenche a causa raiz "Certificado do concentrador expira e renova às segundas 08:00, derrubando sessões", **Então** o texto fica na aba "Análise", a atividade registra a mudança e nenhum solicitante dos INC vinculados recebe esse texto.

### RF-114 Solução de contorno e erro conhecido

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas); P-011
- **Descrição:** a ação "Publicar erro conhecido" cria um artigo KB marcado como erro conhecido (RF-284), com sintomas, causa e solução de contorno pré-preenchidos, ligado ao PRB. Ao publicar o artigo, o PRB vai a `erro_conhecido`. A visibilidade padrão do artigo é interna.

**Critérios de aceite**

- **Dado** o PRB0000087 em `causa_identificada` com solução de contorno "Reconectar após 08:05", **Quando** Juliana publica o erro conhecido, **Então** é criado o KB0000162 publicado, interno, ligado ao PRB0000087, e o PRB vai a `erro_conhecido`.

### RF-115 Tarefas de problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** PTASK criadas manualmente no PRB, com grupo, responsável, prazo e descrição, seguindo o ciclo das tarefas (RF-162). PTASK abertas impedem resolver o PRB.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana cria a PTASK0000033 "Coletar logs do concentrador" para "Redes", **Então** a PTASK nasce `aberta` na fila de "Redes" com SLA de tarefa próprio.

### RF-116 Mudança que resolve o problema

- **Fase:** MVP
- **Papéis:** coordenador, gestor_de_mudancas
- **Regras:** RN-200 a RN-249 (problemas); RN-250 a RN-299 (mudancas)
- **Descrição:** a partir do PRB, "Criar mudança" cria uma CHG com vínculo `resolve`. Quando a CHG vai a `fechada` com resultado `sucesso` ou `sucesso_com_ressalvas`, o responsável do PRB recebe a sugestão "Resolver PRB0000087". O PRB não é resolvido sozinho.

**Critérios de aceite**

- **Dado** a CHG0000415 com vínculo `resolve` para o PRB0000087, **Quando** a CHG fecha com resultado `sucesso`, **Então** Juliana recebe a notificação "A mudança CHG0000415 que resolve o PRB0000087 foi concluída com sucesso" com o botão "Resolver problema".

### RF-117 Resolver o problema propõe resolver os incidentes

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-200 a RN-249 (problemas); RN-150 a RN-199 (incidentes)
- **Descrição:** ao resolver o PRB, o sistema mostra os INC vinculados não terminais e oferece resolvê-los em lote com a nota pública "Resolvido pela correção do PRB0000087". O coordenador pode desmarcar incidentes da lista.

**Critérios de aceite**

- **Dado** o PRB0000087 com 6 INC vinculados, 4 deles em `em_espera`, **Quando** Juliana resolve o PRB e confirma os 4, **Então** os 4 INC vão a `resolvido` com código "Resolvido com solução definitiva" e cada solicitante recebe a nota pública.

### RF-118 Sugestão de problema por recorrência

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** rotina diária que sugere abrir PRB quando o mesmo serviço e categoria somam 5 ou mais INC em 7 dias sem PRB vinculado.

### RF-119 Revisão de problema grave

- **Fase:** Fase 2
- **Papéis:** coordenador, gestor_de_mudancas
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** roteiro de revisão pós-incidente grave (o que aconteceu, linha do tempo, ações) gerado a partir do INC grave e dos registros vinculados, exportável em PDF.


## 5. Mudanças e calendário de mudanças (RF-130 a RF-159)

Regras de referência: `03-regras-de-negocio/mudancas.md` (RN-250 a RN-299), `03-regras-de-negocio/aprovacoes-e-delegacao.md` (RN-400 a RN-449). Estados: `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`, `cancelada`. Tipos: padrão, normal, emergencial.

### RF-130 Registrar mudança por tipo

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** a CHG nasce em `rascunho` com tipo (padrão, normal, emergencial), título, descrição, justificativa, serviços e sistemas afetados, grupo responsável, responsável pela implementação, janela planejada (início e fim), plano de implementação, plano de reversão e plano de teste. O tipo não muda depois de sair de `rascunho`.

**Critérios de aceite**

- **Dado** Juliana Prado, **Quando** registra a mudança normal "Atualizar firmware dos switches do 3º andar" com janela 09/12/2026 22:00 a 23:30, **Então** é criada a CHG0000412 em `rascunho`.
- **Dado** a CHG0000412 em `avaliacao`, **Quando** alguém tenta mudar o tipo para "padrão", **Então** o servidor recusa com "O tipo só pode ser alterado em rascunho".

### RF-131 Estados e transições da mudança

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas); `04-workflows/workflows-por-tipo.md`
- **Descrição:** normal: `rascunho`, `avaliacao`, `aguardando_aprovacao`, `agendada`, `em_implementacao`, `em_revisao`, `fechada`. Padrão: `rascunho` direto para `agendada` (pré-aprovada). Emergencial: `rascunho` para `aguardando_aprovacao` (aprovação reduzida, RF-135) e `em_revisao` obrigatória. `em_implementacao` só começa dentro da janela ou com justificativa. Qualquer estado antes de `em_implementacao` pode ir a `cancelada`.

**Critérios de aceite**

- **Dado** a CHG0000412 `agendada` para 09/12/2026 22:00, **Quando** o responsável tenta iniciar a implementação às 18:00, **Então** o sistema pede "Justificativa para iniciar fora da janela" e registra a justificativa na atividade.

### RF-132 Mudança padrão a partir de modelo pré-aprovado

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas (mantém modelos)
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** o gestor de mudanças mantém modelos de mudança padrão com descrição, planos, CTASK, serviços e grupo. O agente cria a CHG escolhendo o modelo; os campos vêm preenchidos e só a janela e os campos marcados como editáveis podem mudar. A mudança vai a `agendada` sem aprovação.

**Critérios de aceite**

- **Dado** o modelo "Reiniciar serviço de impressão" ativo, **Quando** Rafael cria uma CHG a partir dele com janela hoje 19:00 a 19:15, **Então** a CHG0000420 nasce `agendada`, com as duas CTASK do modelo, sem aprovação.
- **Dado** um modelo desativado, **Quando** uma chamada tenta criar CHG a partir dele, **Então** recebe 422 "Modelo inativo".

### RF-133 Avaliação de risco e impacto

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** em `avaliacao`, a mudança normal responde a um questionário de risco (até 10 perguntas configuráveis com peso) que produz risco `baixo`, `medio` ou `alto`. O gestor pode alterar o risco calculado com justificativa. O risco define o caminho de aprovação (RF-134).

**Critérios de aceite**

- **Dado** o questionário com pontuação 14 (faixa `medio` de 10 a 19), **Quando** Juliana conclui a avaliação da CHG0000412, **Então** o risco fica `medio` e a CHG vai a `aguardando_aprovacao` com a aprovação do gestor de mudanças e do dono do serviço.

### RF-134 Aprovação da mudança normal e comitê de mudanças

- **Fase:** MVP
- **Papéis:** gestor_de_mudancas, aprovadores designados
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao); RN-250 a RN-299 (mudancas)
- **Descrição:** risco `baixo`: aprovação do gestor de mudanças. Risco `medio`: gestor de mudanças e dono do serviço. Risco `alto`: comitê de mudanças (CAB), com a regra "maioria" ou "todos" configurável. Cada voto vira uma APR com comentário. Aprovada, a CHG vai a `agendada`; rejeitada, volta a `rascunho` com o motivo.

**Critérios de aceite**

- **Dado** a CHG0000412 com risco `medio`, **Quando** Juliana aprova e o dono do serviço "Rede local" aprova com a ressalva "Avisar a recepção", **Então** a CHG vai a `agendada` e a ressalva aparece no topo da mudança.
- **Dado** um agente que não é aprovador designado, **Quando** tenta aprovar a CHG0000412 pela API, **Então** recebe 403.

### RF-135 Mudança emergencial

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** a emergencial exige vínculo com um INC ou PRB e uma única aprovação do gestor de mudanças de plantão (ou de qualquer pessoa com papel `gestor_de_mudancas`). Pode ser implementada imediatamente após a aprovação. A revisão pós-implementação é obrigatória e a CHG não fecha sem ela.

**Critérios de aceite**

- **Dado** o INC0004540 P1, **Quando** Rafael registra a CHG0000425 emergencial "Rollback da atualização do ERP" vinculada a ele, **Então** a aprovação vai a todas as pessoas com papel `gestor_de_mudancas` e a primeira decisão vale.
- **Dado** a CHG0000425 sem vínculo com INC ou PRB, **Quando** Rafael tenta enviar para aprovação, **Então** vê "Mudança emergencial precisa estar ligada a um incidente ou problema".

### RF-136 Tarefas de mudança

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** CTASK de planejamento, implementação, teste e revisão, com ordem e paralelismo como no modelo de tarefas (RF-160). CTASK de implementação ficam `pendente` até a CHG entrar em `em_implementacao`.

**Critérios de aceite**

- **Dado** a CHG0000412 `agendada` com a CTASK0000981 "Aplicar firmware" de implementação, **Quando** a CHG vai a `em_implementacao`, **Então** a CTASK0000981 passa de `pendente` para `aberta` e aparece na fila do grupo "Redes".

### RF-137 Calendário de mudanças

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas, coordenador
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** página `/mudancas/calendario` com visões de mês, semana e lista, filtros por serviço, grupo, tipo, risco e estado, e as janelas de congelamento e de manutenção sobrepostas. Cada mudança mostra número, título, janela e cor por estado (com texto ou ícone, nunca só cor). Navegável por teclado.

**Critérios de aceite**

- **Dado** as mudanças CHG0000409 e CHG0000412 agendadas para 09/12/2026, **Quando** Juliana abre a visão de semana, **Então** vê as duas no dia 09 com horário e o ícone de conflito na CHG0000412.

### RF-138 Detecção de conflito

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** ao salvar a janela e ao agendar, o sistema detecta: (a) outra CHG não terminal com janela sobreposta e pelo menos um serviço em comum; (b) janela dentro de período de congelamento; (c) janela fora da janela de manutenção do serviço, quando houver. O conflito aparece como alerta no registro e no calendário. Conflito (a) e (c) não bloqueiam, mas exigem justificativa ao agendar; (b) bloqueia, exceto mudança emergencial.

**Critérios de aceite**

- **Dado** a CHG0000409 "Troca de nobreak" no serviço "Rede local" em 09/12/2026 21:00 a 23:00, **Quando** Juliana agenda a CHG0000412 no mesmo serviço para 22:00 a 23:30, **Então** vê "Conflito com CHG0000409 (Rede local, 22:00 a 23:00)" e precisa justificar para concluir o agendamento.
- **Dado** o congelamento "Fechamento contábil" de 28/12/2026 a 02/01/2027, **Quando** alguém tenta agendar uma mudança normal em 30/12/2026, **Então** o agendamento é bloqueado com o nome do congelamento.

### RF-139 Janelas de congelamento e de manutenção

- **Fase:** MVP
- **Papéis:** gestor_de_mudancas, administrador
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** cadastro de períodos de congelamento (nome, início, fim, serviços afetados ou todos) e janelas de manutenção recorrentes por serviço (ex.: terças 22:00 a 02:00).

**Critérios de aceite**

- **Dado** Juliana com papel `gestor_de_mudancas`, **Quando** cria o congelamento "Black Friday" de 26/11 a 30/11 para o serviço "Loja virtual", **Então** o período aparece no calendário e bloqueia mudanças normais nesse serviço.

### RF-140 Resultado e revisão pós-implementação

- **Fase:** MVP
- **Papéis:** agente, gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** em `em_revisao`, o responsável preenche o `resultado` (`sucesso`, `sucesso_com_ressalvas`, `falha`, `revertida`), início e fim reais e observações. `falha` e `revertida` exigem descrição e oferecem "Criar problema". O gestor de mudanças fecha a CHG.

**Critérios de aceite**

- **Dado** a CHG0000412 em `em_revisao`, **Quando** Juliana registra resultado `revertida` sem descrição, **Então** o fechamento fica bloqueado com "Descreva o que levou à reversão".

### RF-141 Incidente causado por mudança

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-250 a RN-299 (mudancas); RN-150 a RN-199 (incidentes)
- **Descrição:** vínculo `causado_por` de INC para CHG. A página da CHG mostra os INC causados; o indicador entra no painel gerencial (RF-305). Ao registrar um INC num serviço com CHG fechada nas últimas 48 horas, o sistema sugere a mudança como possível causa.

**Critérios de aceite**

- **Dado** a CHG0000412 fechada em 09/12/2026 23:20 no serviço "Rede local", **Quando** Rafael registra às 08:10 de 10/12 um INC no serviço "Rede local", **Então** o painel lateral mostra "Mudança recente neste serviço: CHG0000412" com o botão "Marcar como causa".

### RF-142 Aviso de mudança agendada aos interessados

- **Fase:** Fase 2
- **Papéis:** gestor_de_mudancas
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** envio de aviso aos usuários de um serviço e publicação automática de aviso no portal antes da janela (padrão 24 horas antes).

### RF-143 Pauta do comitê de mudanças

- **Fase:** Fase 2
- **Papéis:** gestor_de_mudancas
- **Regras:** RN-250 a RN-299 (mudancas)
- **Descrição:** pauta gerada com as mudanças de risco alto aguardando aprovação, votação durante a reunião e ata exportável.

### RF-144 Mudança aberta e fechada por CI/CD

- **Fase:** Fase 2
- **Papéis:** conta de integração
- **Regras:** RN-550 a RN-599 (integracoes); P-009
- **Descrição:** o pipeline de implantação abre uma mudança padrão a partir de um modelo e a fecha com o resultado da implantação, pela API.


## 6. Tarefas e aprovações (RF-160 a RF-179)

Regras de referência: `03-regras-de-negocio/requisicoes-itens-e-tarefas.md` (RN-100 a RN-149), `03-regras-de-negocio/aprovacoes-e-delegacao.md` (RN-400 a RN-449). Estados das tarefas: `pendente`, `aberta`, `em_atendimento`, `em_espera`, `concluida`, `nao_concluida`, `cancelada`. Estados da APR: `pendente`, `aprovada`, `rejeitada`, `cancelada`.

### RF-160 Modelo de tarefas sequencial e paralelo

- **Fase:** MVP
- **Papéis:** administrador (define), agente (executa)
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas); P-002
- **Descrição:** cada item de catálogo tem um modelo de tarefas organizado em etapas. Tarefas da mesma etapa são criadas em paralelo; a etapa seguinte só abre quando todas as tarefas da etapa atual estão terminais. Cada tarefa do modelo define título, descrição, grupo, responsável opcional, obrigatoriedade e SLA de tarefa. Todas as SCTASK são criadas na submissão (ou na aprovação), as das etapas futuras em `pendente`.

**Critérios de aceite**

- **Dado** o item "Admissão de colaborador" com etapa 1 "Criar conta de rede" (Acessos e Identidade) e etapa 2 com "Entregar notebook" (Suporte de Campo) e "Liberar crachá" (Facilities) em paralelo, **Quando** o RITM0001340 é aprovado, **Então** a SCTASK da etapa 1 nasce `aberta` e as duas da etapa 2 nascem `pendente`.
- **Dado** o mesmo RITM, **Quando** a SCTASK da etapa 1 vai a `concluida`, **Então** as duas SCTASK da etapa 2 passam a `aberta` ao mesmo tempo e seus relógios de SLA começam.
- **Dado** a SCTASK obrigatória da etapa 1 encerrada como `nao_concluida`, **Quando** isso acontece, **Então** as tarefas da etapa 2 vão a `cancelada` com o motivo "Etapa anterior não concluída" e o RITM vai a `nao_concluido`.

### RF-161 Condição simples em tarefa do modelo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** cada tarefa do modelo pode ter uma condição baseada nas respostas do formulário (mesmos operadores de RF-010). Se a condição é falsa na submissão, a tarefa não é criada. Grupo da tarefa pode vir de uma variável do tipo "referência a grupo".

**Critérios de aceite**

- **Dado** a tarefa "Configurar VPN" com condição "Trabalho remoto = Sim", **Quando** o RITM0001341 é submetido com "Trabalho remoto = Não", **Então** a tarefa não é criada e a etapa seguinte não espera por ela.

### RF-162 Ciclo de vida comum das tarefas

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** SCTASK, ITASK, PTASK e CTASK compartilham estados e transições: `pendente` para `aberta` (automático), `aberta` para `em_atendimento`, `em_atendimento` e `em_espera` entre si (com motivo), e encerramento em `concluida`, `nao_concluida` (com motivo) ou `cancelada`. Tarefa `pendente` não conta SLA e não pode ser assumida.

**Critérios de aceite**

- **Dado** a SCTASK0002048 em `pendente`, **Quando** um agente tenta assumi-la, **Então** vê "Esta tarefa aguarda SCTASK0002047" e a atribuição não muda.

### RF-163 Tarefa avulsa criada pelo agente

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** em RITM, INC, PRB e CHG não terminais, o agente cria tarefas avulsas com grupo, responsável, descrição e posição (paralela à etapa atual ou nova etapa ao fim).

**Critérios de aceite**

- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael cria a ITASK0000120 "Verificar regra de firewall" para "Redes", **Então** a ITASK nasce `aberta` com o contexto do INC visível ao grupo "Redes" (título, descrição, notas públicas e privadas do INC).

### RF-164 Aprovação como entidade ligável a qualquer registro

- **Fase:** MVP
- **Papéis:** aprovador, agente, administrador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** APR é uma entidade própria com número, registro alvo (RITM, CHG, PRB, INC, KB na fase 2), aprovador designado, estado, decisão, comentário, data e canal da decisão. O agente pode pedir uma aprovação avulsa em qualquer registro não terminal. Aprovador não é papel: a designação dá acesso de leitura ao registro alvo enquanto a APR existir.

**Critérios de aceite**

- **Dado** o PRB0000087, **Quando** Juliana pede aprovação avulsa de "Contratar suporte do fornecedor" ao gerente Marcos Oliveira, **Então** é criada a APR0003320 `pendente` ligada ao PRB0000087 e Marcos passa a ver o PRB em modo leitura.

### RF-165 Regras de aprovação por item de catálogo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** cada item define zero ou mais níveis de aprovação. Cada nível tem a fonte do aprovador: gestor do beneficiário, gestor do solicitante, dono do serviço, pessoa específica, membros de um grupo, ou pessoa indicada numa variável. Níveis rodam em série; dentro do nível, a regra é "qualquer um" ou "todos". As aprovações são por RITM: três beneficiários geram três conjuntos independentes.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" com nível 1 "gestor do beneficiário" e nível 2 "dono do serviço ERP", **Quando** o RITM0001311 é aprovado no nível 1 por Henrique Lopes, **Então** a APR do nível 2 é criada para o dono do serviço e o RITM continua em `aguardando_aprovacao`.
- **Dado** o beneficiário Diego sem gestor cadastrado, **Quando** o RITM0001313 é submetido, **Então** a aprovação vai ao grupo de fallback do item ("Acessos e Identidade") e a atividade registra "Gestor do beneficiário não cadastrado".

### RF-166 Resultado do nível e do conjunto

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** "qualquer um": a primeira decisão encerra o nível e cancela as demais APR do nível. "Todos": uma rejeição encerra o nível como rejeitado; aprovação exige todas. Rejeição em qualquer nível encerra o conjunto como rejeitado (RF-065). Decisão é final; o aprovador não muda o voto.

**Critérios de aceite**

- **Dado** o nível com regra "qualquer um" e três aprovadores do grupo "Segurança da Informação", **Quando** o primeiro aprova, **Então** as outras duas APR vão a `cancelada` com "Decidido por outro aprovador" e o nível termina aprovado.

### RF-167 Decidir aprovação pelo app, e-mail, Slack e Teams

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao); RN-550 a RN-599 (integracoes)
- **Descrição:** o aprovador decide pela página `/aprovacoes/APR0003310`, pelo link do e-mail (que leva à página e exige sessão, sem decidir por GET), ou pelos botões do cartão no Slack e no Teams (RF-384). Rejeitar exige comentário. A APR guarda o canal da decisão.

**Critérios de aceite**

- **Dado** Henrique Lopes recebendo o e-mail da APR0003310, **Quando** clica em "Aprovar" no e-mail, **Então** abre a página da aprovação já com a sessão (ou após login), confirma com um clique e a APR registra canal "e-mail".
- **Dado** um link de aprovação encaminhado para outra pessoa, **Quando** essa pessoa abre o link autenticada com a própria conta, **Então** vê "Esta aprovação não está designada a você" e nada é decidido.

### RF-168 Delegação de aprovações

- **Fase:** MVP
- **Papéis:** solicitante (qualquer usuário), administrador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** a pessoa define um delegado e um período (início e fim) em "Meu perfil". Durante o período, novas APR vão ao delegado e as pendentes podem ser transferidas. O administrador pode configurar delegação em nome de outra pessoa, com registro na auditoria. A decisão registra "por Ana Ribeiro, em delegação de Henrique Lopes".

**Critérios de aceite**

- **Dado** Henrique com delegação para Ana Ribeiro de 15/12/2026 a 05/01/2027, **Quando** o RITM0001350 gera aprovação em 20/12/2026, **Então** a APR vai a Ana e a página mostra "Delegada por Henrique Lopes".
- **Dado** Henrique tentando delegar para si mesmo ou para um usuário inativo, **Quando** salva, **Então** vê "Escolha uma pessoa ativa diferente de você".

### RF-169 Lembrete e expiração de aprovação

- **Fase:** MVP
- **Papéis:** aprovador, solicitante
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** lembrete ao aprovador depois de 2 dias úteis sem decisão (configurável por item). Expiração opcional por item (ex.: 10 dias úteis), com o resultado configurado: rejeitar automaticamente ou escalar ao gestor do aprovador.

**Critérios de aceite**

- **Dado** a APR0003311 criada em 01/12/2026 09:00 e lembrete de 2 dias úteis, **Quando** chega 03/12/2026 09:00 sem decisão, **Então** o aprovador recebe o lembrete pelos canais preferidos e a atividade do RITM registra o envio.

### RF-170 Minhas aprovações

- **Fase:** MVP
- **Papéis:** aprovador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** página `/aprovacoes` com as APR pendentes da pessoa (diretas e por delegação), ordenadas por antiguidade, com resumo do pedido (item, beneficiário, respostas relevantes) e decisão em lote para aprovações do mesmo item.

**Critérios de aceite**

- **Dado** Henrique com três APR pendentes do item "Acesso ao ERP", **Quando** seleciona as três e aprova em lote, **Então** cada APR é decidida individualmente, com registro próprio na atividade de cada RITM.

### RF-171 Minhas tarefas

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** lista única das tarefas atribuídas à pessoa (SCTASK, ITASK, PTASK, CTASK), com registro pai, SLA da tarefa e estado. Faz parte das filas (RF-200).

**Critérios de aceite**

- **Dado** Fernanda com SCTASK0002070 e ITASK0000121 atribuídas, **Quando** abre "Minhas tarefas", **Então** vê as duas ordenadas pelo vencimento do SLA de tarefa.

### RF-172 Aprovação de artigo e de outros alvos

- **Fase:** Fase 2
- **Papéis:** aprovador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** uso da mesma entidade APR para revisão de artigos (RF-288) e para regras de aprovação em incidentes e problemas definidas por automação (RF-260).


## 7. Notas, atividade e feed do usuário (RF-180 a RF-199)

Regras de referência: `03-regras-de-negocio/notas-publicas-e-privadas.md` (RN-350 a RN-399), `03-regras-de-negocio/notificacoes-e-automacoes.md` (RN-450 a RN-499). Decisões e riscos: D-011, P-004, R-001.

### RF-180 Nota pública

- **Fase:** MVP
- **Papéis:** agente, solicitante, beneficiário, observador
- **Regras:** RN-350 a RN-399 (notas)
- **Descrição:** nota pública faz parte da conversa com solicitante, beneficiário e observadores. Gera notificação conforme as regras (RF-255) e aparece no portal e no feed dessas pessoas. Texto com formatação básica (negrito, lista, link, código), sanitizado no servidor.

**Critérios de aceite**

- **Dado** o INC0004512, **Quando** Rafael publica a nota pública "Pode testar a VPN agora?", **Então** Carla recebe e-mail com o texto e o link do registro, vê a nota no portal e no feed.

### RF-181 Nota privada

- **Fase:** MVP
- **Papéis:** agente, coordenador, auditor (leitura)
- **Regras:** RN-350 a RN-399 (notas); P-004
- **Descrição:** nota privada é visível só a quem tem acesso de time ao registro. O editor deixa a escolha inconfundível: abas "Nota pública" e "Nota privada", fundo e borda distintos, ícone de cadeado e rótulo "Visível só para a equipe". O padrão ao abrir o editor é "Nota privada" para agentes. Trocar de privada para pública antes de enviar pede confirmação se o texto tiver mais de 0 caracteres.

**Critérios de aceite**

- **Dado** Rafael escrevendo no INC0004512 com a aba "Nota privada" ativa, **Quando** envia "Usuário é VIP, priorizar", **Então** a nota aparece com fundo distinto e cadeado para a equipe e Carla não a vê no portal.
- **Dado** o solicitante Carla, **Quando** consulta o INC0004512 pela API com o próprio token, **Então** a resposta não contém a nota privada nem a contagem de notas privadas.

### RF-182 Privacidade da nota privada em toda saída

- **Fase:** MVP
- **Papéis:** todos
- **Regras:** RN-350 a RN-399 (notas); R-001
- **Descrição:** nota privada nunca sai para quem não tem acesso de time, em nenhum caminho. A garantia está no banco (RLS e separação física, P-004) e em cada canal, com teste automatizado por canal.

**Critérios de aceite**

- **Dado** o INC0004512 com a nota privada "Senha provisória: Feed@2026", **Quando** o sistema envia qualquer e-mail, mensagem de Slack ou Teams, ou notificação no app ao solicitante, **Então** o texto da nota privada não aparece em nenhuma mensagem.
- **Dado** um webhook de saída inscrito no evento "nota adicionada", **Quando** a nota privada é criada, **Então** o webhook de saída só a envia se a assinatura tiver o escopo explícito `notas_privadas:ler`; sem o escopo, o evento não é emitido.
- **Dado** Carla, **Quando** busca "Feed@2026" na busca global, exporta CSV de "Minhas solicitações" ou abre o próprio feed, **Então** nenhum resultado, linha ou item de feed contém o texto.

### RF-183 Linha do tempo de atividade

- **Fase:** MVP
- **Papéis:** agente, solicitante (parte pública)
- **Regras:** RN-350 a RN-399 (notas); RN-001 a RN-049 (regras-gerais)
- **Descrição:** cada registro tem uma linha do tempo única com notas, mudanças de estado, de prioridade, de grupo e de responsável, aprovações, vínculos, anexos e eventos de SLA, em ordem cronológica, com filtros "só notas", "só mudanças de campo" e "tudo". O solicitante vê apenas notas públicas, mudanças de estado público e anexos públicos.

**Critérios de aceite**

- **Dado** o INC0004512 reatribuído de "Service Desk N1" para "Redes" às 10:42, **Quando** Rafael abre a atividade, **Então** vê "Rafael Souza mudou o grupo de Service Desk N1 para Redes. Motivo: Falha no concentrador VPN" com data e hora em `America/Sao_Paulo`.
- **Dado** Carla no portal, **Quando** abre o mesmo INC, **Então** não vê o nome do grupo nem o motivo da reatribuição.

### RF-184 Menção a colegas em nota privada

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-350 a RN-399 (notas)
- **Descrição:** digitar `@` na nota privada sugere pessoas com acesso de time ao registro. A pessoa mencionada recebe notificação no app e no canal preferido. Mencionar alguém sem acesso mostra o aviso "Ana Ribeiro não tem acesso a este registro" e não concede acesso.

**Critérios de aceite**

- **Dado** Rafael escrevendo nota privada no INC0004512, **Quando** menciona `@Juliana Prado`, **Então** Juliana recebe "Rafael mencionou você no INC0004512" com link e o trecho da nota, só no app e no canal pessoal dela.

### RF-185 Anexos em notas e registros

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-350 a RN-399 (notas); P-015
- **Descrição:** anexo herda a visibilidade da nota em que entrou (público ou privado). Download por URL assinada de curta duração gerada no servidor após conferir o acesso.

**Critérios de aceite**

- **Dado** o anexo `log-vpn.txt` numa nota privada, **Quando** Carla tenta abrir a URL assinada copiada de um agente depois de expirada, **Então** recebe acesso negado; e a lista de anexos do portal não mostra o arquivo.

### RF-186 Resposta do solicitante pelo portal e por e-mail

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-350 a RN-399 (notas); RN-550 a RN-599 (integracoes)
- **Descrição:** solicitante e beneficiário respondem pelo portal ou respondendo ao e-mail de notificação (threading, RF-379). A resposta entra como nota pública com autor e canal.

**Critérios de aceite**

- **Dado** o e-mail da nota pública do INC0004512, **Quando** Carla responde "Testei, funcionou", **Então** a resposta aparece como nota pública de Carla com canal "e-mail", sem o histórico citado do e-mail anterior.

### RF-187 Feed pessoal

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-350 a RN-399 (notas); D-011
- **Descrição:** página `/feed` com a linha do tempo dos registros em que a pessoa está envolvida: como solicitante, beneficiária, observadora, responsável, membro do grupo atribuído (opcional, desligado por padrão para não inundar) e aprovadora. Itens: nota pública, nota privada (só para quem tem acesso de time), mudança de estado, aprovação pedida ou decidida, menção, SLA em risco (só time). Cada item mostra registro, autor, resumo e horário relativo, com link.

**Critérios de aceite**

- **Dado** Carla com a REQ0001024 e o RITM0001311 concluído às 14:05, **Quando** abre o feed às 14:20, **Então** vê "Acesso ao ERP para Bruno Costa foi concluído, há 15 minutos" no topo.
- **Dado** Rafael com acesso de time ao INC0004512, **Quando** Juliana adiciona uma nota privada, **Então** a nota aparece no feed de Rafael e não aparece no feed de Carla.

### RF-188 Filtros do feed

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** D-011
- **Descrição:** filtros por tipo de registro, tipo de evento (conversas, estados, aprovações, menções), "só não lidos" e período. Marcar como lido individualmente ou tudo. Os filtros escolhidos ficam salvos na preferência.

**Critérios de aceite**

- **Dado** Juliana com o filtro "Menções" ativo, **Quando** volta ao feed no dia seguinte, **Então** o filtro continua aplicado e o indicador mostra "Filtro: Menções".

### RF-189 Feed e registros em tempo real

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-350 a RN-399 (notas)
- **Descrição:** novos itens de feed, notas e mudanças de estado no registro aberto chegam sem recarregar a página, por canal de tempo real que respeita as mesmas regras de visibilidade das consultas. Itens novos entram com o aviso "3 novas atualizações" em vez de deslocar a lista (sem mudar o layout sob o cursor). Mecanismo do Supabase Realtime com RLS: a verificar em https://supabase.com/docs/guides/realtime/authorization.

**Critérios de aceite**

- **Dado** Carla com o feed aberto, **Quando** o agente publica nota pública no INC0004512, **Então** em até 5 segundos aparece "1 nova atualização" no topo do feed.
- **Dado** Carla com o feed aberto, **Quando** um agente publica nota privada no mesmo INC, **Então** nenhum evento chega ao navegador de Carla.

### RF-190 Observadores do registro

- **Fase:** MVP
- **Papéis:** agente, solicitante
- **Regras:** RN-350 a RN-399 (notas)
- **Descrição:** "Seguir" adiciona a pessoa como observadora: recebe notas públicas (e privadas, se tiver acesso de time) e mudanças de estado. O solicitante pode incluir colegas como observadores no portal; observador incluído pelo solicitante tem acesso só à parte pública.

**Critérios de aceite**

- **Dado** Carla adicionando Bruno como observador do INC0004512, **Quando** o agente publica nota pública, **Então** Bruno recebe a notificação e vê a conversa pública, sem ver notas privadas.

### RF-191 Edição e exclusão de nota

- **Fase:** MVP
- **Papéis:** autor da nota, administrador
- **Regras:** RN-350 a RN-399 (notas); RN-001 a RN-049 (regras-gerais)
- **Descrição:** o autor edita a própria nota por até 15 minutos; a nota mostra "editada" e a versão anterior fica na auditoria. Nota não é excluída: o administrador pode ocultar uma nota com motivo (ex.: dado pessoal publicado por engano), deixando o marcador "Nota ocultada por Marcos Oliveira em 05/12/2026". Nota pública já enviada por e-mail não pode ser "desenviada"; a tela avisa isso.

**Critérios de aceite**

- **Dado** a nota pública de Rafael publicada às 10:00, **Quando** ele tenta editar às 10:20, **Então** a opção "Editar" não aparece e a chamada direta é recusada.

### RF-192 Respostas prontas

- **Fase:** Fase 2
- **Papéis:** agente, coordenador
- **Regras:** RN-350 a RN-399 (notas)
- **Descrição:** textos padrão por grupo com variáveis (`{{solicitante.nome}}`, `{{registro.numero}}`) inseridos no editor de notas.


## 8. Kanban e filas (RF-200 a RF-219)

Regras de referência: não há documento de regras próprio para kanban; as guardas de transição vêm de `04-workflows/workflows-por-tipo.md` e as regras de acesso de RN-500 a RN-549 (acessos). Regras gerais em RN-001 a RN-049 (regras-gerais).

### RF-200 Filas de trabalho

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-500 a RN-549 (acessos); RN-300 a RN-349 (sla)
- **Descrição:** filas prontas: "Atribuídos a mim", "Do meu grupo sem responsável", "Do meu grupo", "Minhas tarefas" (RF-171) e "Minhas aprovações" (RF-170). Ordem padrão: vencimento do SLA mais próximo, depois prioridade, depois antiguidade. Colunas: número, título, tipo, prioridade, estado, responsável, SLA restante, última atualização. Paginação de 50 linhas.

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" com INC0004512 (P2, vence em 40 min) e INC0004514 (P3, vence em 3 h), **Quando** Rafael abre "Do meu grupo", **Então** o INC0004512 aparece antes do INC0004514.
- **Dado** a agente Fernanda, que não é do "Service Desk N1", **Quando** tenta abrir a fila desse grupo pela URL, **Então** vê a fila vazia com a mensagem "Você não faz parte deste grupo" e nenhum registro é retornado pela consulta.

### RF-201 Filtros, ordenação e listas salvas

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** filtros por tipo, estado, prioridade, grupo, responsável, serviço, categoria, canal, SLA (em dia, em risco, violado) e período, refletidos na query string (compartilhável). A pessoa salva combinações como "listas salvas" pessoais. Ordenação por qualquer coluna, com lista fechada de colunas permitidas no servidor.

**Critérios de aceite**

- **Dado** Juliana na fila com filtro prioridade P1 e P2 e SLA "em risco", **Quando** salva como "Críticos em risco", **Então** a lista aparece no menu lateral e a URL `/filas/do-meu-grupo?prioridade=P1,P2&sla=em-risco` reproduz a mesma visão.
- **Dado** a URL com `ordenar=senha_hash`, **Quando** a página carrega, **Então** a ordenação volta ao padrão e nenhum erro de banco é exibido.

### RF-202 Assumir registro

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** "Assumir" atribui o registro ao agente, que precisa ser membro do grupo. Se outro agente assumiu no mesmo instante, vale o primeiro e o segundo vê "Já assumido por Ana Ribeiro".

**Critérios de aceite**

- **Dado** o INC0004514 sem responsável, **Quando** Rafael e Ana clicam "Assumir" com 200 ms de diferença, **Então** o INC fica com Rafael e Ana recebe "Já assumido por Rafael Souza", sem sobrescrita.

### RF-203 Kanban com colunas por estado

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** `04-workflows/workflows-por-tipo.md`
- **Descrição:** o quadro kanban mostra uma coluna por estado do tipo de registro (rótulos configuráveis, RF-339). Quadros com tipos mistos (ex.: equipe com INC e SCTASK) usam colunas normalizadas: "Novo ou aberto", "Em atendimento", "Em espera", "Resolvido ou concluído", com o mapeamento de cada estado documentado. Estados terminais mostram só os últimos 7 dias.

**Critérios de aceite**

- **Dado** o quadro do grupo "Redes" com tipo "Incidente", **Quando** Juliana o abre, **Então** vê as colunas Novo, Em atendimento, Em espera, Resolvido e Fechado (últimos 7 dias).

### RF-204 Visões por equipe, por tipo e por pai

- **Fase:** MVP
- **Papéis:** agente, coordenador, gestor_de_mudancas
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** três visões: por equipe (registros e tarefas do grupo), por tipo (todos os registros visíveis de um tipo) e por pai (as tarefas de um RITM, INC, PRB ou CHG). A visão por pai respeita RF-062: um agente vê só as tarefas a que tem acesso.

**Critérios de aceite**

- **Dado** a CHG0000412 com quatro CTASK, **Quando** Juliana abre "Kanban da mudança", **Então** vê as quatro CTASK distribuídas por estado, com a CTASK0000981 em "Pendente" até a implementação começar.

### RF-205 Raias

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** o quadro pode ser dividido em raias horizontais por responsável, prioridade, tipo ou serviço, com raia "Sem responsável" quando a divisão for por responsável. Raias podem ser recolhidas.

**Critérios de aceite**

- **Dado** o quadro de "Redes" com raias por responsável, **Quando** Juliana arrasta um cartão da raia "Sem responsável" para a raia "Marcos Lima", **Então** o registro é atribuído a Marcos Lima, desde que ele seja membro do grupo.

### RF-206 Limite de WIP opcional

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** o coordenador define limite de trabalho em andamento por coluna e, opcionalmente, por raia. Coluna acima do limite fica destacada com ícone e texto "5 de 4". O limite avisa e não bloqueia no MVP.

**Critérios de aceite**

- **Dado** a coluna "Em atendimento" com limite 4 e 4 cartões, **Quando** Rafael arrasta o quinto cartão, **Então** a movimentação acontece, a coluna mostra "5 de 4" com ícone de alerta e o leitor de tela anuncia "Limite de trabalho em andamento excedido".

### RF-207 Transições válidas ao arrastar

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** `04-workflows/workflows-por-tipo.md`; RN-150 a RN-199 (incidentes); RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** ao começar a arrastar, as colunas de destino inválidas ficam desabilitadas. Soltar em coluna que exige dado (motivo de espera, código de resolução, motivo de não conclusão) abre um diálogo com os campos obrigatórios; cancelar o diálogo devolve o cartão. A validação final é do servidor; em caso de recusa, o cartão volta e aparece a mensagem.

**Critérios de aceite**

- **Dado** o INC0004512 em `em_atendimento`, **Quando** Rafael solta o cartão em "Em espera", **Então** abre o diálogo "Motivo da espera" e o cartão só muda de coluna depois da escolha.
- **Dado** o INC0004512 em `novo`, **Quando** Rafael tenta soltar o cartão em "Fechado", **Então** a coluna está desabilitada e nada acontece.
- **Dado** outro agente que fechou o registro segundos antes, **Quando** Rafael solta o cartão em "Em espera", **Então** o servidor recusa, o cartão volta à coluna atualizada e aparece "Este registro mudou. Quadro atualizado".

### RF-208 Conteúdo do cartão

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** cartão com número, título (duas linhas), prioridade (rótulo e cor), responsável (iniciais e nome acessível), indicador de SLA (tempo restante, ícone e cor), quantidade de tarefas abertas e marcador de incidente grave. Densidade compacta ou confortável segue a preferência (RF-425).

**Critérios de aceite**

- **Dado** o INC0004512 com SLA de resolução em 85%, **Quando** aparece no quadro, **Então** o cartão mostra "Vence em 36 min" com ícone de relógio e cor de atenção, e o texto acessível "SLA de resolução em risco, vence em 36 minutos".

### RF-209 Quadro em tempo real

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** mudanças feitas por outras pessoas aparecem no quadro aberto em até 5 segundos, sem recarregar e sem mover o cartão que a pessoa está arrastando.

**Critérios de aceite**

- **Dado** Juliana e Rafael com o quadro de "Redes" aberto, **Quando** Rafael move o INC0004512 para "Em espera", **Então** o cartão muda de coluna na tela de Juliana em até 5 segundos.

### RF-210 Mover cartões pelo teclado

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RNF-058 a RNF-069 (acessibilidade)
- **Descrição:** todo movimento possível por arrasto é possível por teclado: foco no cartão, tecla de ação abre "Mover para" com as colunas válidas; setas navegam entre cartões. Anúncios em região viva para leitor de tela.

**Critérios de aceite**

- **Dado** o foco no cartão do INC0004514, **Quando** Rafael aciona "Mover para" e escolhe "Em atendimento", **Então** o cartão muda de coluna, o foco permanece nele e o leitor anuncia "INC0004514 movido para Em atendimento".

### RF-211 Ações em lote na fila

- **Fase:** MVP
- **Papéis:** coordenador, agente
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** seleção de várias linhas para atribuir, reatribuir grupo, mudar prioridade (coordenador) ou adicionar nota. Cada registro é validado individualmente; o resultado mostra quantos foram alterados e quais falharam e por quê. Limite de 100 por lote.

**Critérios de aceite**

- **Dado** 10 INC selecionados, 2 deles já fechados, **Quando** Juliana reatribui todos para "Redes", **Então** 8 são reatribuídos e a mensagem diz "8 alterados. 2 não alterados: INC0004501 e INC0004503 estão fechados".

### RF-212 Quadros salvos e compartilhados

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** o coordenador salva quadros com filtros, raias e limites e os compartilha com o grupo; quem abre vê só os registros a que tem acesso.

### RF-213 WIP com bloqueio

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** opção de limite de WIP que bloqueia novas entradas na coluna, com exceção para P1.


## 9. Prioridade, SLA e escalonamento (RF-220 a RF-249)

Regras de referência: `03-regras-de-negocio/prioridade-sla-escalonamento.md` (RN-300 a RN-349). Decisões: D-007, P-014. A tela de configuração está em RF-337; aqui fica o comportamento.

### RF-220 Matriz impacto x urgência

- **Fase:** MVP
- **Papéis:** agente, administrador (configura em RF-350)
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** a prioridade de INC, PRB e RITM é calculada por impacto (`alto`, `medio`, `baixo`) e urgência (`alta`, `media`, `baixa`). Matriz de fábrica:

| Impacto \ Urgência | alta | media | baixa |
| --- | --- | --- | --- |
| alto | P1 | P2 | P3 |
| medio | P2 | P3 | P4 |
| baixo | P3 | P4 | P4 |

**Critérios de aceite**

- **Dado** o INC0004512 com impacto `medio` e urgência `alta`, **Quando** é salvo, **Então** a prioridade fica P2 e o campo prioridade não é editável diretamente pelo agente.

### RF-221 Ajuste manual de prioridade

- **Fase:** MVP
- **Papéis:** coordenador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** o coordenador pode sobrepor a prioridade calculada com justificativa obrigatória. A sobreposição fica marcada no registro ("P1, ajustada por Juliana Prado") e recalcula os SLA (RF-230).

**Critérios de aceite**

- **Dado** o INC0004514 P3, **Quando** Juliana ajusta para P2 com "Diretoria afetada", **Então** a prioridade passa a P2 com o marcador de ajuste e a justificativa entra na atividade.
- **Dado** Rafael, com papel `agente` apenas, **Quando** tenta sobrepor a prioridade pela API, **Então** recebe 403.

### RF-222 Definições de SLA por tipo, prioridade e nível

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla); D-007
- **Descrição:** uma definição de SLA tem nome, alvo (tipo de registro), métrica (resposta ou resolução), condições de aplicação (prioridade, item de catálogo, serviço, grupo, categoria), duração, calendário, nível (pedido ou tarefa), condições de início, pausa e parada, limiares de alerta e ações de escalonamento. Cada definição aplicável gera um relógio por registro.

**Critérios de aceite**

- **Dado** a definição "Resolução INC P2" com 8 horas úteis no calendário "Comercial SP", **Quando** o INC0004512 nasce P2 às 09:00 de uma segunda-feira útil, **Então** o relógio de resolução vence às 17:00 do mesmo dia (expediente 08:00 a 18:00).

### RF-223 SLA padrão ITIL de fábrica

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla); D-007
- **Descrição:** a instalação nasce com estas definições ativas, editáveis e desativáveis (nunca apagadas, para preservar histórico):

| Definição | Prioridade | Resposta | Resolução | Calendário |
| --- | --- | --- | --- | --- |
| Incidente P1 | P1 | 15 minutos | 4 horas | 24x7 |
| Incidente P2 | P2 | 30 minutos | 8 horas úteis | Comercial |
| Incidente P3 | P3 | 4 horas úteis | 3 dias úteis | Comercial |
| Incidente P4 | P4 | 8 horas úteis | 5 dias úteis | Comercial |
| Item de requisição (padrão) | qualquer | 8 horas úteis | 5 dias úteis | Comercial |
| Tarefa (SCTASK, ITASK, CTASK, PTASK padrão) | qualquer | 4 horas úteis | 2 dias úteis | Comercial |
| Problema P1 e P2 | P1, P2 | não se aplica | 20 dias úteis | Comercial |

O calendário "Comercial" de fábrica é segunda a sexta, 08:00 a 18:00, `America/Sao_Paulo`, com feriados nacionais do ano corrente carregados na instalação (lista a revisar pelo administrador).

**Critérios de aceite**

- **Dado** uma instalação recém-provisionada, **Quando** Marcos abre "SLA" na administração, **Então** vê as sete definições acima ativas e marcadas como "Padrão FeedSM".
- **Dado** a definição "Incidente P4", **Quando** Marcos tenta apagá-la, **Então** a única opção é "Desativar", com o aviso "Registros existentes mantêm o relógio já iniciado".

### RF-224 SLA criado pelo administrador

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla); D-007
- **Descrição:** o administrador cria, edita, duplica e desativa definições próprias. Edição vale para relógios criados depois; relógios em andamento mantêm a versão da definição com que nasceram. Pré-visualização mostra o vencimento calculado para um horário de exemplo.

**Critérios de aceite**

- **Dado** Marcos criando "Resolução ERP crítico" com 2 horas no calendário 24x7 para o serviço "ERP" e prioridade P1, **Quando** usa a pré-visualização com início em 05/12/2026 23:00, **Então** vê vencimento em 06/12/2026 01:00.
- **Dado** a definição "Incidente P2" alterada de 8 para 6 horas úteis às 11:00, **Quando** o INC0004512, criado às 09:00, é consultado, **Então** seu relógio continua com 8 horas úteis.

### RF-225 Seleção do SLA aplicável

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** para cada métrica e nível, vale a definição ativa mais específica que casa com o registro (item ou serviço antes de prioridade genérica), com desempate pela ordem definida pelo administrador. O registro mostra qual definição foi aplicada e por quê.

**Critérios de aceite**

- **Dado** as definições "Incidente P1" (genérica) e "Resolução ERP crítico" (serviço ERP, P1), **Quando** um INC P1 do serviço ERP é criado, **Então** o relógio de resolução usa "Resolução ERP crítico" e a aba SLA mostra "Aplicada por: serviço ERP e prioridade P1".

### RF-226 Calendários de expediente e feriados

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla); P-014
- **Descrição:** calendários com fuso, dias e faixas de horário por dia da semana (mais de uma faixa por dia, ex.: 08:00 a 12:00 e 13:00 a 18:00), feriados (data, nome, recorrente anual ou não) e exceções. Datas guardadas em UTC; cálculo no fuso do calendário.

**Critérios de aceite**

- **Dado** o calendário "Comercial SP" com feriado em 25/12/2026, **Quando** um relógio de 4 horas úteis começa em 24/12/2026 (quinta) às 16:00, **Então** vence em 28/12/2026 (segunda) às 10:00.

### RF-227 Pausa do relógio

- **Fase:** MVP
- **Papéis:** agente, administrador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** o relógio pausa quando o registro entra em `em_espera` com motivo configurado como "pausa SLA" (padrão: `aguardando_usuario`, `aguardando_fornecedor` e `aguardando_aprovacao` pausam; `aguardando_mudanca` e `outro` não pausam). Tarefas em `pendente` não têm relógio. O tempo pausado é registrado e somado ao vencimento ao retomar.

**Critérios de aceite**

- **Dado** o INC0004512 P2 com SLA de resolução de 8 horas úteis e 3 horas consumidas, **Quando** o agente muda para `em_espera` com motivo `aguardando_usuario` às 14:32, **Então** o relógio pausa e o painel de SLA mostra "Pausado desde 14:32".
- **Dado** o mesmo INC, **Quando** volta a `em_atendimento` às 16:32 do mesmo dia, **Então** o vencimento é empurrado em 2 horas úteis e o histórico mostra a pausa de 14:32 a 16:32.

### RF-228 Usuário vê o SLA do pedido

- **Fase:** MVP
- **Papéis:** solicitante, beneficiário
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** no portal, o solicitante vê só o SLA de nível "pedido" do RITM ou do INC, apresentado como data prevista ("Previsto para 10/12/2026 até 18:00") e estado ("No prazo", "Pausado: aguardando sua resposta", "Atrasado"). Nunca vê SLA de tarefa, nome da definição nem percentual consumido.

**Critérios de aceite**

- **Dado** o RITM0001311 com SLA de pedido vencendo em 10/12/2026 18:00 e a SCTASK0002047 com SLA de tarefa vencendo em 08/12/2026 12:00, **Quando** Carla abre o item no portal, **Então** vê apenas "Previsto para 10/12/2026 até 18:00".

### RF-229 Time vê o SLA da tarefa

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** na SCTASK, ITASK, PTASK e CTASK, o agente vê o SLA de tarefa como principal e o SLA do pedido pai como referência ("Pedido vence em 10/12 18:00"). Filas e kanban ordenam pelo SLA de tarefa para tarefas e pelo SLA de pedido para registros.

**Critérios de aceite**

- **Dado** a SCTASK0002047, **Quando** a agente Fernanda abre a tarefa, **Então** vê "SLA da tarefa: vence 08/12 12:00 (40%)" em destaque e "SLA do pedido: 10/12 18:00" em segundo plano.

### RF-230 Recalcular SLA ao mudar prioridade

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** ao mudar a prioridade, o relógio atual é encerrado com o motivo "Prioridade alterada" e um novo relógio da definição aplicável começa contando o tempo já decorrido desde o início do registro (política de fábrica "recalcular desde a abertura"). A política alternativa "recomeçar do zero" é configurável por definição.

**Critérios de aceite**

- **Dado** o INC0004514 P3 aberto às 09:00, **Quando** às 11:00 vira P2 (resolução 8 horas úteis), **Então** o novo vencimento é 17:00 do mesmo dia e a aba SLA mostra o relógio P3 encerrado e o relógio P2 ativo.

### RF-231 Alertas de limiar

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-300 a RN-349 (sla); RN-450 a RN-499 (notificacoes)
- **Descrição:** cada definição tem limiares (fábrica: 50%, 75% e 100%). Ao cruzar 75%, o responsável e o coordenador do grupo são avisados; ao cruzar 100%, o relógio é marcado como violado (permanece violado mesmo se resolvido depois) e o coordenador é avisado. A verificação roda ao menos a cada minuto.

**Critérios de aceite**

- **Dado** o INC0004512 com resolução de 8 horas úteis iniciada às 09:00, **Quando** chega 15:00 (75%), **Então** Rafael e Juliana recebem "INC0004512 em 75% do prazo de resolução, vence às 17:00" em até 2 minutos.

### RF-232 Escalonamento automático

- **Fase:** MVP
- **Papéis:** sistema, coordenador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** cada limiar pode disparar ações: notificar pessoas ou grupo, reatribuir para outro grupo, marcar como escalado. Subir prioridade automaticamente fica para a fase 2 (RF-235). O escalonamento aparece na atividade e incrementa o nível de escalonamento do registro (0, 1, 2).

**Critérios de aceite**

- **Dado** a definição "Incidente P1" com ação "ao atingir 100%, reatribuir para Infraestrutura N2 e notificar o gerente de TI", **Quando** o INC0004540 viola o SLA, **Então** o grupo muda para "Infraestrutura N2", Marcos Oliveira é notificado e o nível de escalonamento vai a 1.

### RF-233 Escalonamento manual

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** "Escalar" oferece escalonamento funcional (outro grupo, com motivo) e hierárquico (avisar o coordenador ou gestor do grupo, com motivo), registrados separadamente.

**Critérios de aceite**

- **Dado** o INC0004514, **Quando** Rafael escala hierarquicamente com "Usuário cobra resposta da diretoria", **Então** Juliana recebe a notificação com o motivo e o registro mostra "Escalado para coordenação".

### RF-234 Indicadores de SLA no registro

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** aba "SLA" com todos os relógios do registro: definição, início, vencimento, consumido, pausas, estado (em dia, em risco, pausado, violado, cumprido, cancelado) e histórico. Estado sempre com texto e ícone, nunca só cor.

**Critérios de aceite**

- **Dado** o INC0004512 com resposta cumprida e resolução pausada, **Quando** Rafael abre a aba SLA, **Então** vê duas linhas: "Resposta: cumprido às 09:12" e "Resolução: pausado desde 14:32, 3 h 00 min consumidas de 8 h".

### RF-235 Subir prioridade por escalonamento

- **Fase:** Fase 2
- **Papéis:** sistema
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** ação de escalonamento que sobe a prioridade em um nível, com registro e recálculo de SLA.

### RF-236 Acordos com fornecedores e OLA

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** relógios específicos para tempo em `aguardando_fornecedor` (contratos de apoio) e acordos entre grupos internos (OLA), com relatório próprio.


## 10. Notificações e automações (RF-250 a RF-279)

Regras de referência: `03-regras-de-negocio/notificacoes-e-automacoes.md` (RN-450 a RN-499), `07-integracoes/` (RN-550 a RN-599). Decisões: D-005, P-010.

### RF-250 Catálogo de eventos notificáveis

- **Fase:** MVP
- **Papéis:** administrador, sistema
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** lista fechada de eventos que podem gerar notificação no MVP: registro criado, atribuído ao grupo, atribuído a mim, estado alterado, nota pública adicionada, nota privada adicionada (só destinatários de time), menção, aprovação pedida, aprovação decidida, aprovação a vencer, SLA em 75%, SLA violado, incidente grave declarado, item concluído, requisição concluída, incidente resolvido (pedido de confirmação), mudança agendada, mudança iniciada, mudança fechada.

**Critérios de aceite**

- **Dado** Marcos na tela de regras de notificação, **Quando** abre a lista de eventos, **Então** vê os 19 eventos acima, cada um com descrição e destinatários possíveis.

### RF-251 Canal e-mail

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-450 a RN-499 (notificacoes); RN-550 a RN-599 (integracoes)
- **Descrição:** envio de e-mail transacional com remetente da instalação, assunto com o número do registro entre colchetes (`[INC0004512] VPN não conecta`), cabeçalhos de threading (RF-379), versão HTML e texto, link para o registro, rodapé com "Gerenciar notificações". Provedor a definir por ADR (L-001).

**Critérios de aceite**

- **Dado** a nota pública no INC0004512, **Quando** o e-mail é enviado a Carla, **Então** o assunto é "[INC0004512] VPN não conecta desde as 9h", o corpo contém apenas a nota pública e o link `/portais/central-de-ti/minhas-solicitacoes/INC0004512`.

### RF-252 Notificações no app

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** ícone de sino no cabeçalho com contador de não lidas, painel com as últimas 50, marcar como lida, marcar todas, e link para o registro. Chega em tempo real. Notificações antigas ficam 90 dias.

**Critérios de aceite**

- **Dado** Juliana com 3 notificações não lidas, **Quando** abre o painel e clica na primeira, **Então** vai ao registro, a notificação fica lida e o contador mostra 2.

### RF-253 Canal Slack

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** o administrador conecta um espaço de trabalho do Slack e associa canais a grupos de atendimento. Eventos de grupo (registro novo no grupo, SLA em risco, incidente grave) vão ao canal; eventos pessoais vão por mensagem direta a quem vinculou a conta. Mensagem com número, título, prioridade, link e botões de ação (RF-384). Mecanismo de app, escopos e mensagens interativas: a verificar em https://api.slack.com/docs.

**Critérios de aceite**

- **Dado** o grupo "Redes" associado ao canal `#redes-chamados`, **Quando** o INC0004512 é atribuído ao grupo, **Então** o canal recebe "INC0004512 P2 VPN não conecta desde as 9h" com os botões "Assumir" e "Abrir no FeedSM".
- **Dado** uma nota privada no INC0004512, **Quando** o evento é processado, **Então** a mensagem no canal diz apenas "Nova nota interna no INC0004512" com link, sem o texto, salvo se o administrador ligou "incluir texto de notas privadas em canais internos" para aquele canal.

### RF-254 Canal Microsoft Teams

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** mesmo comportamento do Slack (canal por grupo, mensagem pessoal, cartões com ações). Mecanismo de bot, cartões adaptáveis e permissões: a verificar em https://learn.microsoft.com/microsoftteams/platform/.

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" associado ao canal "Chamados N1" do Teams, **Quando** um RITM chega ao grupo, **Então** o canal recebe um cartão com número, item, beneficiário e o botão "Assumir".

### RF-255 Regras de notificação configuráveis

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** para cada evento e tipo de registro, o administrador escolhe destinatários (solicitante, beneficiário, observadores, responsável, grupo atribuído, coordenador do grupo, aprovador, lista fixa) e canais permitidos, com condição simples (prioridade, serviço, grupo). A instalação vem com um conjunto de regras de fábrica. Regras podem ser desativadas, não apagadas.

**Critérios de aceite**

- **Dado** a regra de fábrica "Nota pública adicionada: avisar solicitante e beneficiário por e-mail e no app", **Quando** Marcos acrescenta o canal Teams para prioridade P1, **Então** notas públicas em INC P1 chegam também por mensagem pessoal no Teams a quem vinculou a conta.

### RF-256 Preferências pessoais de notificação

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** cada pessoa liga ou desliga canais por evento dentro do que a regra permite (RF-427). Eventos obrigatórios (aprovação pedida, incidente grave para a lista de crise, pedido de confirmação de resolução) não podem ser desligados no e-mail.

**Critérios de aceite**

- **Dado** Rafael desligando o e-mail de "Atribuído ao grupo", **Quando** um INC chega ao grupo dele, **Então** ele recebe só no app e no Slack, conforme a preferência.

### RF-257 Modelos de mensagem

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** modelos editáveis por evento e canal, com variáveis de uma lista fechada (`{{registro.numero}}`, `{{registro.titulo}}`, `{{solicitante.nome}}`, `{{nota.texto_publico}}`, `{{sla.previsto}}`, `{{link}}`). Não existe variável que leve texto de nota privada a destinatário de solicitante. Pré-visualização com registro de exemplo.

**Critérios de aceite**

- **Dado** Marcos editando o modelo "Item concluído", **Quando** tenta usar `{{nota.texto_privado}}` num modelo destinado ao solicitante, **Então** a gravação é recusada com "Variável não permitida para este destinatário".

### RF-258 Fila de envio, reenvio e registro de entrega

- **Fase:** MVP
- **Papéis:** sistema, administrador
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** toda notificação externa entra numa fila persistida com tentativas (fábrica: 5 tentativas com espera crescente de 1, 5, 15, 60 e 240 minutos). O administrador vê o registro de entregas por canal (enviado, falhou, descartado) com o erro do provedor resumido, sem o corpo da mensagem.

**Critérios de aceite**

- **Dado** o Slack indisponível às 10:00, **Quando** a primeira tentativa falha, **Então** o envio é tentado de novo às 10:01, 10:06 e assim por diante, e após a quinta falha aparece como "Falhou" no registro de entregas.

### RF-259 Ações automáticas fixas dos workflows

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-450 a RN-499 (notificacoes); P-010
- **Descrição:** no MVP, as automações são as ações fixas descritas nos workflows: estado derivado da REQ, abertura de etapas do modelo de tarefas, fechamento automático de INC resolvido, retorno de `em_espera` ao receber resposta do usuário, cancelamento em cascata, propagação de resolução a filhos, alertas e escalonamento de SLA, lembretes de aprovação. Nenhuma regra "quando X, então Y" configurável.

**Critérios de aceite**

- **Dado** o administrador da instalação MVP, **Quando** procura "Automações" na administração, **Então** vê a lista das ações fixas acima com descrição e parâmetros editáveis (prazos), sem editor de regras.

### RF-260 Automações "quando X, então Y"

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-450 a RN-499 (automacoes); P-010
- **Descrição:** regras com gatilho (registro criado, campo alterado, tempo decorrido, SLA em limiar, nota recebida), condições (campos do registro) e ações (RF-261), com ordem de execução e ativação por regra.

### RF-261 Ações disponíveis em automação

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-450 a RN-499 (automacoes)
- **Descrição:** atribuir grupo ou pessoa, mudar prioridade, adicionar nota pública ou privada a partir de modelo, criar tarefa, pedir aprovação, adicionar observador, notificar, chamar webhook de saída.

### RF-262 Simulação de automação

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-450 a RN-499 (automacoes)
- **Descrição:** executar a regra em modo simulação sobre um registro existente, mostrando o que mudaria sem gravar.

### RF-263 Proteção contra laço de automação

- **Fase:** Fase 2
- **Papéis:** sistema
- **Regras:** RN-450 a RN-499 (automacoes)
- **Descrição:** profundidade máxima de 3 encadeamentos por evento original e limite de 20 execuções por registro por hora; ao estourar, a regra é suspensa e o administrador é avisado.

### RF-264 Resumo diário

- **Fase:** Fase 2
- **Papéis:** todos os usuários
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** opção de receber eventos de baixa urgência agrupados num e-mail diário em horário escolhido.

### RF-265 Horário silencioso

- **Fase:** Fase 2
- **Papéis:** todos os usuários
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** faixa de horário em que notificações pessoais por Slack e Teams são retidas, exceto P1 e incidente grave.

### RF-266 WhatsApp e SMS

- **Fase:** Fase 3
- **Papéis:** solicitante, agente
- **Regras:** RN-550 a RN-599 (integracoes); D-005
- **Descrição:** canais adicionais para notificações pessoais (atualização de pedido, aprovação pedida), com opt-in explícito e provedor a definir.


## 11. Base de conhecimento e erros conhecidos (RF-280 a RF-299)

Regras de referência: não há documento de regras próprio para conhecimento; aplicam-se RN-200 a RN-249 (problemas) para erro conhecido, RN-500 a RN-549 (acessos) para visibilidade e RN-001 a RN-049 (regras-gerais). Decisão: P-011. Estados: `rascunho`, `publicado`, `arquivado`.

### RF-280 Criar e editar artigo

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais); P-011
- **Descrição:** artigo com título, resumo, corpo em texto formatado (títulos, listas, tabelas, código, imagens), categoria, palavras-chave, serviço relacionado, autor e data da última revisão. Corpo sanitizado no servidor. Número KB por P-005.

**Critérios de aceite**

- **Dado** Rafael Souza, **Quando** cria o artigo "Configurar VPN no Windows 11", **Então** é criado o KB0000150 em `rascunho`, visível só para agentes.

### RF-281 Publicar e arquivar artigo

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** P-011
- **Descrição:** no MVP o autor ou qualquer coordenador publica sem fluxo de revisão. Arquivar retira de portais e busca, mantém o link interno com aviso "Artigo arquivado" e preserva os vínculos com registros.

**Critérios de aceite**

- **Dado** o KB0000150 `publicado` e vinculado a 12 incidentes, **Quando** Juliana o arquiva, **Então** ele some do portal e da busca do solicitante, e os 12 incidentes continuam mostrando o vínculo com o aviso de arquivado.

### RF-282 Categorias de conhecimento

- **Fase:** MVP
- **Papéis:** administrador, coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** árvore de categorias com dois níveis, ordenação manual, ícone opcional. Categoria pode ser associada a um ou mais portais.

**Critérios de aceite**

- **Dado** a categoria "Acesso remoto" associada só ao portal "Central de TI", **Quando** Carla abre o portal "Portal do Colaborador RH", **Então** a categoria não aparece.

### RF-283 Visibilidade por portal e público

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-500 a RN-549 (acessos); P-007; R-006
- **Descrição:** cada artigo tem visibilidade: interno (só agentes), usuários autenticados de portais escolhidos, ou público (anônimos dos portais públicos escolhidos). O padrão é interno. Mudar para público pede confirmação "Este artigo ficará visível sem login em: Central de TI".

**Critérios de aceite**

- **Dado** o KB0000151 interno, **Quando** um visitante anônimo acessa a URL dele no portal, **Então** recebe 404.
- **Dado** o KB0000150 marcado como público no portal "Central de TI", **Quando** o mesmo visitante acessa a URL, **Então** lê o artigo.

### RF-284 Erro conhecido ligado a problema

- **Fase:** MVP
- **Papéis:** agente, coordenador
- **Regras:** RN-200 a RN-249 (problemas)
- **Descrição:** o artigo pode ser marcado como erro conhecido, com campos sintomas, causa e solução de contorno e vínculo obrigatório a um PRB (RF-114). O selo "Erro conhecido" aparece na lista e no INC quando sugerido. Quando o PRB vai a `fechado`, o autor recebe a sugestão de atualizar ou arquivar o artigo.

**Critérios de aceite**

- **Dado** o KB0000162 de erro conhecido ligado ao PRB0000087, **Quando** o PRB0000087 fecha, **Então** o autor recebe "O problema PRB0000087 foi fechado. Revise o erro conhecido KB0000162" com as opções "Atualizar" e "Arquivar".
- **Dado** um artigo marcado como erro conhecido sem PRB, **Quando** o agente tenta publicar, **Então** vê "Ligue o erro conhecido a um problema".

### RF-285 Busca e sugestão de artigos

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** P-018
- **Descrição:** busca por título, resumo, corpo e palavras-chave com dicionário `portuguese`, respeitando visibilidade. Sugestões automáticas em "Relatar um problema" (RF-014) e no painel do INC (RF-091), até cinco resultados.

**Critérios de aceite**

- **Dado** os artigos KB0000150 (público) e KB0000162 (interno), **Quando** Carla busca "vpn" no portal, **Então** vê só o KB0000150; **e quando** Rafael busca "vpn" na busca interna, vê os dois.

### RF-286 Vincular artigo a registro

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-150 a RN-199 (incidentes)
- **Descrição:** vincular artigo a INC, RITM ou PRB, com marcação "usado na resolução". A contagem de usos aparece no artigo. Inserir o link na nota pública só é permitido se o artigo for visível ao solicitante; caso contrário, o sistema avisa.

**Critérios de aceite**

- **Dado** o KB0000162 interno, **Quando** Rafael tenta inserir o link dele numa nota pública para Carla, **Então** vê "Este artigo é interno e não abrirá para a solicitante".

### RF-287 Histórico de versões do artigo

- **Fase:** MVP
- **Papéis:** agente, auditor
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** cada publicação gera uma versão com autor e data; é possível comparar duas versões e restaurar uma anterior (gera nova versão).

**Critérios de aceite**

- **Dado** o KB0000150 na versão 4, **Quando** Juliana restaura a versão 2, **Então** é criada a versão 5 com o conteúdo da 2 e o histórico mostra "Restaurada da versão 2 por Juliana Prado".

### RF-288 Fluxo de revisão e aprovação de artigo

- **Fase:** Fase 2
- **Papéis:** agente, coordenador, aprovador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao); P-011
- **Descrição:** publicação exige aprovação (APR) de revisor do grupo dono da categoria; artigos públicos exigem dois revisores.

### RF-289 Avaliação do artigo

- **Fase:** Fase 2
- **Papéis:** solicitante, agente
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** "Este artigo ajudou?" com sim ou não e comentário opcional, e lista de artigos com pior avaliação para o coordenador.

### RF-290 Validade e revisão periódica

- **Fase:** Fase 2
- **Papéis:** coordenador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** data de revisão por artigo (padrão 12 meses) com lembrete ao autor e lista de artigos vencidos.


## 12. Relatórios e painéis (RF-300 a RF-319)

Regras de referência: não há documento de regras próprio para relatórios; aplicam-se RN-300 a RN-349 (sla) para indicadores e RN-500 a RN-549 (acessos) para visibilidade. Decisão: P-012.

### RF-300 Painel operacional

- **Fase:** MVP
- **Papéis:** agente, coordenador, administrador, auditor
- **Regras:** RN-300 a RN-349 (sla); P-012
- **Descrição:** página `/paineis/operacional` com visão do dia para os grupos da pessoa (todos os grupos para administrador e auditor). Atualiza a cada 60 segundos ou por tempo real. Cada número é um link para a fila filtrada correspondente.

**Critérios de aceite**

- **Dado** Juliana coordenadora de "Redes" e "Infraestrutura N2", **Quando** abre o painel operacional, **Então** vê os indicadores apenas desses dois grupos, com o seletor "Todos os meus grupos" ativo.

### RF-301 Indicadores do painel operacional

- **Fase:** MVP
- **Papéis:** coordenador, agente
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** cartões e gráficos: abertos por prioridade, sem responsável, backlog por idade (menos de 1 dia, 1 a 3, 4 a 7, mais de 7 dias), SLA em risco (acima de 75%) e violados hoje, volume criado e resolvido por dia nos últimos 14 dias, volume por canal, incidentes graves ativos, aprovações pendentes há mais de 2 dias úteis, cumprimento de SLA dos últimos 30 dias por definição e desvios por artigo (RF-014). Gráficos com tabela alternativa acessível.

**Critérios de aceite**

- **Dado** o grupo "Redes" com 3 registros em risco, **Quando** Juliana clica no cartão "SLA em risco: 3", **Então** vai à fila `/filas/do-meu-grupo?sla=em-risco` com os 3 registros.
- **Dado** um gráfico de volume por dia, **Quando** a pessoa usa leitor de tela, **Então** encontra a opção "Ver como tabela" com os mesmos valores.

### RF-302 Filtros do painel

- **Fase:** MVP
- **Papéis:** coordenador, administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** filtros por grupo, tipo de registro, serviço e período (hoje, 7 dias, 30 dias, intervalo), refletidos na URL.

**Critérios de aceite**

- **Dado** Marcos filtrando o serviço "ERP" e 30 dias, **Quando** copia a URL e envia a Juliana, **Então** Juliana vê o mesmo filtro, limitado aos grupos a que ela tem acesso.

### RF-303 Painel respeita permissões

- **Fase:** MVP
- **Papéis:** todos os papéis com acesso a painel
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** todo número, gráfico e lista é calculado só sobre registros visíveis à pessoa, inclusive itens sensíveis (RF-007). Não há agregado calculado com chave secreta e entregue sem filtro.

**Critérios de aceite**

- **Dado** 4 RITM sensíveis de "Desligamento de colaborador" abertos hoje, **Quando** Rafael (sem acesso sensível) vê "Volume criado hoje", **Então** o número não inclui os 4 registros.

### RF-304 Exportação de listas em CSV

- **Fase:** MVP
- **Papéis:** agente, coordenador, administrador, auditor
- **Regras:** RN-500 a RN-549 (acessos); RN-600 a RN-649 (lgpd)
- **Descrição:** exportação em CSV (UTF-8 com BOM, separador ponto e vírgula) de filas e listas com as colunas visíveis, até 10.000 linhas. Notas privadas e dados pessoais além de nome e e-mail não entram na exportação padrão. Toda exportação é registrada na auditoria (quem, filtro, quantidade). Valores que começam com `=`, `+`, `-` ou `@` são prefixados para evitar execução de fórmula na planilha.

**Critérios de aceite**

- **Dado** Juliana exportando "Do meu grupo" com 230 linhas, **Quando** o arquivo é gerado, **Então** contém 230 linhas, nenhuma nota privada, e a auditoria registra "Exportação CSV, 230 linhas, filtro grupo=Redes".
- **Dado** um título de INC "=HYPERLINK(...)", **Quando** é exportado, **Então** a célula começa com apóstrofo e não é interpretada como fórmula.

### RF-305 Painel gerencial

- **Fase:** Fase 2
- **Papéis:** coordenador, administrador, auditor
- **Regras:** RN-300 a RN-349 (sla); P-012
- **Descrição:** MTTR por prioridade e grupo, tempo médio de primeira resposta, reincidência (INC reabertos e INC do mesmo solicitante e serviço em 7 dias), cumprimento de SLA por mês, taxa de sucesso de mudanças por tipo, incidentes causados por mudança, volume de requisições por item, satisfação (RF-094), backlog de problemas e erros conhecidos.

### RF-306 Painéis pessoais configuráveis

- **Fase:** Fase 2
- **Papéis:** agente, coordenador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** a pessoa monta o próprio painel com blocos de uma biblioteca (contagem, gráfico, lista) a partir de filtros salvos.

### RF-307 Painel do agente

- **Fase:** MVP
- **Papéis:** agente
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** painel pessoal fixo `/paineis/meu-trabalho` com: atribuídos a mim por estado, minhas tarefas, minhas aprovações, SLA em risco meu e resolvidos por mim nos últimos 7 dias. Pode ser escolhido como página inicial (RF-424).

**Critérios de aceite**

- **Dado** Rafael com 6 registros atribuídos, 1 em risco, **Quando** abre "Meu trabalho", **Então** vê "6 atribuídos" e "1 em risco" com link para cada lista.

### RF-308 Relatório agendado por e-mail

- **Fase:** Fase 3
- **Papéis:** coordenador, administrador
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** envio periódico de um painel ou lista em PDF ou CSV para destinatários internos com acesso aos dados.


## 13. Administração, acessos, usuários e grupos (RF-320 a RF-369)

Regras de referência: `06-acessos-e-administracao/` (RN-500 a RN-549), `05-dados/retencao-e-lgpd.md` (RN-600 a RN-649), `03-regras-de-negocio/regras-gerais.md` (RN-001 a RN-049). Decisões: D-004, P-001, P-006, P-013, P-017. Toda tela desta seção fica sob `/administracao` e exige o papel `administrador`, salvo indicação; toda gravação gera entrada na auditoria (RF-343).

### RF-320 Painel de administração

- **Fase:** MVP
- **Papéis:** administrador, auditor (leitura da auditoria)
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** área `/administracao` com seções: Usuários, Grupos, Papéis, Portais, Catálogo, Formulários e modelos de tarefas, SLA e calendários, Categorias e serviços, Estados e motivos, Notificações, Integrações, Chaves de API, Autenticação, Marca, Parâmetros, Dados e LGPD, Auditoria, Modo demonstração, Checklist de go-live. A autorização é conferida em cada página e cada Server Action, não só no menu.

**Critérios de aceite**

- **Dado** Rafael com papel `agente`, **Quando** acessa `/administracao/usuarios`, **Então** recebe 404 e a tentativa é registrada na auditoria.
- **Dado** Patrícia Lima com papel `auditor`, **Quando** abre `/administracao`, **Então** vê apenas a seção "Auditoria" em modo leitura.

### RF-321 Cadastro de usuários

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos); RN-600 a RN-649 (lgpd)
- **Descrição:** criar, editar, desativar e reativar usuários com nome, e-mail (único), telefone opcional, cargo, departamento, localização, gestor, fuso, papéis e grupos. Usuário não é apagado: desativar bloqueia o login, encerra as sessões, remove das filas de atribuição automática e preserva o histórico. Exclusão ou anonimização segue RF-352.

**Critérios de aceite**

- **Dado** a usuária ativa Letícia Ramos com 2 registros atribuídos, **Quando** Marcos a desativa, **Então** ela não consegue mais entrar, as sessões abertas são encerradas e Marcos vê "2 registros atribuídos a Letícia continuam com ela. Reatribuir agora?".
- **Dado** um e-mail já cadastrado, **Quando** Marcos tenta criar outro usuário com o mesmo e-mail, **Então** vê "Já existe um usuário com este e-mail".

### RF-322 Convite por e-mail

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos); D-004
- **Descrição:** quando ligado (padrão desligado), o administrador convida por e-mail; a pessoa define a senha pelo link do Supabase Auth. Convite expira no prazo do provedor; pode ser reenviado. Sem convite, o administrador cria o usuário e o sistema envia o link de definição de senha. Cadastro aberto (autocadastro) não existe no MVP. Mecanismo de convite do Supabase Auth: a verificar em https://supabase.com/docs/reference/javascript/auth-admin-inviteuserbyemail.

**Critérios de aceite**

- **Dado** convites ligados, **Quando** Marcos convida `bruno.costa@empresa.com.br` com papel `solicitante`, **Então** Bruno recebe o e-mail e, ao concluir, entra já com o papel e os grupos definidos no convite.
- **Dado** qualquer visitante, **Quando** procura uma página de cadastro, **Então** não existe rota de autocadastro e a API de cadastro do Auth está desligada no projeto.

### RF-323 Importação de usuários por CSV

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** importação de até 5.000 linhas com colunas nome, e-mail, departamento, cargo, localização, e-mail do gestor e grupos. Pré-visualização com validação linha a linha, modo "criar novos" ou "criar e atualizar", e relatório final. A importação não envia e-mail sem confirmação explícita.

**Critérios de aceite**

- **Dado** um CSV com 300 linhas, 4 com e-mail inválido, **Quando** Marcos importa, **Então** a pré-visualização mostra "296 válidas, 4 com erro" com o motivo de cada erro, e só as 296 são gravadas ao confirmar.

### RF-324 Estrutura organizacional

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** cadastros de departamentos e localizações e o campo gestor no usuário, usados em visibilidade de itens (RF-006), aprovações (RF-165) e pedidos para terceiros (RF-051). Ciclos de gestor (A gestor de B e B gestor de A) são recusados.

**Critérios de aceite**

- **Dado** Henrique gestor de Carla, **Quando** Marcos tenta definir Carla como gestora de Henrique, **Então** vê "Esta escolha cria um ciclo de gestores".

### RF-325 Grupos de atendimento

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** criar, editar e desativar grupos com nome, descrição, e-mail do grupo, membros, coordenadores, calendário de expediente, canal de Slack ou Teams e SLA de tarefa padrão. Grupo desativado não recebe novos registros; os existentes continuam visíveis.

**Critérios de aceite**

- **Dado** o grupo "Redes" com 5 membros, **Quando** Marcos define Juliana Prado como coordenadora, **Então** Juliana passa a ver as ações de coordenação nas filas do grupo.

### RF-326 Hierarquia de grupos

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos); P-017
- **Descrição:** grupo pode ter um grupo pai (um nível). Com "herdar visibilidade" marcado no pai, coordenadores e membros do pai veem os registros dos filhos. Sem a marcação, a hierarquia serve só para organização e relatórios.

**Critérios de aceite**

- **Dado** o grupo "Infraestrutura" pai de "Redes" e "Servidores", com herança marcada, **Quando** um membro de "Infraestrutura" abre a fila "Do meu grupo e subgrupos", **Então** vê os registros de "Redes" e "Servidores".
- **Dado** o grupo "Redes" já filho de "Infraestrutura", **Quando** Marcos tenta definir um pai para "Infraestrutura" que seja "Redes", **Então** a gravação é recusada por ciclo, e um terceiro nível também é recusado.

### RF-327 Acesso do grupo por tipo de registro

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** para cada grupo e tipo de registro (RITM, SCTASK, INC, ITASK, PRB, PTASK, CHG, CTASK, KB), o administrador define: nenhum, ler os atribuídos ao grupo, ler todos do tipo, atender os atribuídos ao grupo. A matriz alimenta as políticas de RLS. Mudanças valem na próxima requisição da pessoa.

**Critérios de aceite**

- **Dado** o grupo "Service Desk N1" com "ler todos" em INC e "nenhum" em CHG, **Quando** Rafael abre `/mudancas/CHG0000412`, **Então** recebe 404.
- **Dado** o grupo "RH Atendimento" com "atender os atribuídos ao grupo" em RITM, **Quando** um RITM de "Acesso a pastas de RH" é atribuído ao grupo, **Então** os membros do grupo o veem e os de outros grupos não.

### RF-328 Atribuição de papéis

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos); P-013
- **Descrição:** papéis de fábrica `solicitante` (todos), `agente`, `coordenador`, `gestor_de_mudancas`, `administrador`, `auditor`. Uma pessoa pode ter vários. O sistema impede remover o papel `administrador` do último administrador ativo. Atribuir `administrador` exige confirmação e, com MFA ligado, novo desafio de MFA de quem atribui.

**Critérios de aceite**

- **Dado** Marcos como único administrador ativo, **Quando** tenta remover o próprio papel de administrador, **Então** vê "A instalação precisa de pelo menos um administrador ativo" e nada muda.

### RF-329 Matriz de permissões para consulta

- **Fase:** MVP
- **Papéis:** administrador, auditor
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** página de leitura com a matriz papel x ação e grupo x tipo de registro, e a ferramenta "Por que esta pessoa vê este registro?" que explica a regra aplicada (solicitante, beneficiário, grupo, aprovador, herança, acesso sensível). Papéis personalizados ficam fora do MVP (Fase 3).

**Critérios de aceite**

- **Dado** Fernanda e o RITM0001320, **Quando** Marcos pergunta "Por que Fernanda vê RITM0001320?", **Então** a resposta é "Membro do grupo Suporte de Campo, atribuído à SCTASK0002070, filha deste item".

### RF-330 Grupos com acesso sensível

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** no item marcado como sensível (RF-007), o administrador escolhe os grupos com acesso sensível. Essa lista prevalece sobre "ler todos do tipo" e sobre herança de hierarquia. Mudanças na lista ficam em destaque na auditoria.

**Critérios de aceite**

- **Dado** o item "Desligamento de colaborador" com acesso sensível só para "RH Atendimento" e "Acessos e Identidade", **Quando** o grupo "Service Desk N1" tem "ler todos" em RITM, **Então** seus membros continuam sem ver os RITM desse item.

### RF-331 Configuração de itens e categorias do catálogo

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** criar, editar, duplicar, publicar e desativar itens com nome, descrição, imagem, categorias, portais, público (RF-003), quem vê e quem solicita (RF-006), por pessoa ou não (RF-052), pedir para terceiros (RF-051), sensível (RF-007), grupo padrão, SLA de pedido, formulário, aprovações e modelo de tarefas. Item em rascunho não aparece em portal. Pré-visualização como um usuário escolhido.

**Critérios de aceite**

- **Dado** o item "Acesso ao ERP" em rascunho, **Quando** Marcos usa "Pré-visualizar como Carla Mendes", **Então** vê a página do item como Carla veria, com o aviso "Pré-visualização. Nada será enviado".

### RF-332 Editor de formulário

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho)
- **Descrição:** editor das variáveis do item (RF-009 e RF-010): adicionar, ordenar (arrastar e por teclado), configurar tipo, rótulo, ajuda, obrigatoriedade, condições e validações. Conjuntos de variáveis reutilizáveis entre itens (ex.: "Dados do beneficiário"). O editor recusa condição que referencia variável posterior ou cria ciclo.

**Critérios de aceite**

- **Dado** a variável "Centro de custo" com condição baseada em "Módulo", **Quando** Marcos move "Centro de custo" para antes de "Módulo", **Então** vê "Centro de custo depende de Módulo e precisa vir depois dele".

### RF-333 Editor do modelo de tarefas

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-100 a RN-149 (requisicoes-itens-e-tarefas)
- **Descrição:** editor visual de etapas e tarefas (RF-160 e RF-161) com pré-visualização em diagrama. Mudanças valem para RITM criados depois.

**Critérios de aceite**

- **Dado** o modelo de "Admissão de colaborador" com 2 etapas, **Quando** Marcos adiciona a tarefa "Cadastrar no ponto eletrônico" na etapa 2, **Então** a pré-visualização mostra três tarefas paralelas na etapa 2 e RITM já existentes não ganham a nova tarefa.

### RF-334 Configuração de aprovações do item

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** níveis, fonte do aprovador, regra "qualquer um" ou "todos", grupo de fallback, lembrete e expiração (RF-165 e RF-169).

**Critérios de aceite**

- **Dado** um nível de aprovação sem grupo de fallback e fonte "gestor do beneficiário", **Quando** Marcos salva, **Então** vê o aviso "Sem fallback, pedidos de pessoas sem gestor ficarão parados" e precisa confirmar.

### RF-335 Configuração de portais

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-050 a RN-099 (catalogo-e-carrinho); D-010
- **Descrição:** criar, editar e desativar portais (RF-001 a RF-003): nome, slug (kebab-case sem acento, único, com redirecionamento permanente ao renomear), público (todos os autenticados, departamentos, grupos), navegação pública, padrão, marca, página inicial, itens e artigos em destaque, avisos.

**Critérios de aceite**

- **Dado** o portal com slug `central-ti`, **Quando** Marcos o renomeia para `central-de-ti`, **Então** `/portais/central-ti` passa a responder com redirecionamento permanente para `/portais/central-de-ti`.
- **Dado** a tentativa de ligar a navegação pública, **Quando** Marcos confirma, **Então** vê a lista dos itens e artigos já marcados como públicos naquele portal antes de concluir.

### RF-336 Marca da instalação

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** nome da instalação, logotipos (claro e escuro), favicon, cores dos tokens (com verificação de contraste nos dois temas), nome e endereço do remetente de e-mail, rodapé de e-mail e textos legais (link da política de privacidade). Arquivos de marca ficam em bucket próprio, leitura pública só para esses arquivos.

**Critérios de aceite**

- **Dado** Marcos enviando um logotipo SVG com script embutido, **Quando** salva, **Então** o arquivo é recusado com "SVG com conteúdo ativo não é permitido. Envie PNG ou SVG sem scripts".

### RF-337 Configuração de SLA e calendários

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** telas de definições de SLA (RF-222 a RF-225), calendários e feriados (RF-226), motivos que pausam (RF-227), limiares e ações de escalonamento (RF-231 e RF-232). Importação de feriados por CSV.

**Critérios de aceite**

- **Dado** um CSV com 12 feriados municipais de 2027, **Quando** Marcos importa no calendário "Comercial SP", **Então** os 12 aparecem na lista e a pré-visualização de SLA passa a considerá-los.

### RF-338 Categorias e serviços (CMDB leve)

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-001 a RN-049 (regras-gerais)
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
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** telas de regras de notificação (RF-255), modelos (RF-257), canais de grupo e registro de entregas (RF-258).

**Critérios de aceite**

- **Dado** Marcos desativando a regra "Atribuído ao grupo por e-mail", **Quando** um INC chega a um grupo, **Então** nenhum e-mail de grupo sai e a regra aparece como "Desativada por Marcos Oliveira em 05/12/2026".

### RF-341 Configuração de integrações

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** cadastro de origens de entrada (API, webhook, e-mail), conexão com Slack e Teams, webhooks de saída e registro de chamadas (RF-370 a RF-389). Segredos de terceiros nunca reaparecem depois de salvos (mostra só os 4 últimos caracteres).

**Critérios de aceite**

- **Dado** o webhook de saída com segredo de assinatura salvo, **Quando** Marcos reabre a configuração, **Então** vê "Segredo terminado em 9F2A" e a opção "Gerar novo segredo", nunca o valor completo.

### RF-342 Chaves de API

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** criar chaves ligadas a uma conta de integração (`origem_integracao`), com nome, escopos (ex.: `incidentes:criar`, `incidentes:ler`, `requisicoes:criar`, `registros:atualizar`), validade (padrão 365 dias, máximo 730), lista opcional de IPs de origem. A chave é exibida uma única vez e guardada só como hash. Revogação imediata. Último uso visível.

**Critérios de aceite**

- **Dado** Marcos criando a chave "Zabbix produção" com escopo `incidentes:criar`, **Quando** confirma, **Então** vê a chave uma vez com "Copie agora. Ela não será mostrada de novo" e a lista passa a mostrar só o prefixo.
- **Dado** a chave revogada às 10:00, **Quando** chega uma chamada às 10:00:05 com ela, **Então** a API responde 401.
- **Dado** a chave com escopo `incidentes:criar`, **Quando** é usada em `GET /api/v1/incidentes`, **Então** a API responde 403.

### RF-343 Trilha de auditoria

- **Fase:** MVP
- **Papéis:** administrador, auditor
- **Regras:** RN-001 a RN-049 (regras-gerais); RN-600 a RN-649 (lgpd)
- **Descrição:** consulta da auditoria por pessoa, registro, tipo de evento e período, com exportação CSV registrada. Eventos: login (sucesso e falha), troca de senha, mudança de papel, grupo e acesso, mudança de configuração, exclusão ou ocultação, exportação, acesso a dado pessoal sensível, uso e revogação de chave de API, carga e remoção de demonstração. A trilha é imutável (RNF-053).

**Critérios de aceite**

- **Dado** Patrícia Lima com papel `auditor`, **Quando** pesquisa "mudanças de papel em novembro de 2026", **Então** vê cada evento com data, autor, alvo, valor antigo e novo e IP de origem.
- **Dado** qualquer pessoa, inclusive administrador, **Quando** tenta editar ou apagar um evento de auditoria, **Então** não há ação na interface e a gravação é recusada pelo banco.

### RF-344 Parâmetros gerais

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** fuso padrão (`America/Sao_Paulo`), idioma (pt-BR no MVP), prazo de fechamento automático de INC resolvido (padrão 3 dias úteis), tamanho máximo de anexo (até 25 MB, P-015), tipos de anexo permitidos, validade do carrinho (30 dias), janela de edição de nota (15 minutos), formato de número de registro (somente leitura).

**Critérios de aceite**

- **Dado** Marcos tentando definir o tamanho máximo de anexo em 100 MB, **Quando** salva, **Então** vê "O máximo permitido é 25 MB".

### RF-345 Autenticação por e-mail e senha

- **Fase:** MVP
- **Papéis:** todos os usuários, administrador
- **Regras:** RN-500 a RN-549 (acessos); D-004
- **Descrição:** método padrão de fábrica, pelo Supabase Auth. Política de senha: mínimo 12 caracteres, verificação contra senhas vazadas quando o provedor oferecer (a verificar em https://supabase.com/docs/guides/auth/password-security), sem regras de composição forçada. Recuperação de senha pelo fluxo do provedor em `/recuperar-acesso`, resposta sempre igual exista ou não o e-mail. Bloqueio progressivo por e-mail (RNF-031).

**Critérios de aceite**

- **Dado** um e-mail não cadastrado, **Quando** alguém pede recuperação de senha, **Então** vê "Se o e-mail estiver cadastrado, enviamos um link", igual à resposta de um e-mail cadastrado.
- **Dado** 5 tentativas de login falhas para `carla.mendes@empresa.com.br` em 15 minutos, **Quando** vem a sexta tentativa, **Então** a tentativa é recusada com "Muitas tentativas. Tente de novo em 15 minutos", mesmo com a senha correta.

### RF-346 SSO ligável

- **Fase:** MVP (Google e Microsoft Entra ID); Fase 2 (SAML, US-204)
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos); D-004
- **Descrição:** o administrador liga login com Google e Microsoft Entra ID (OAuth do Supabase Auth), restringe por domínio de e-mail e escolhe se o e-mail e senha continua disponível. Primeiro login por SSO só entra se o usuário já existir (ou se "criar no primeiro acesso" estiver ligado, com papel `solicitante`). SAML depende de plano do Supabase: a verificar em https://supabase.com/docs/guides/auth/enterprise-sso/auth-sso-saml. A configuração do provedor no painel do Supabase é feita pelo operador, com credenciais fora do repositório.

**Critérios de aceite**

- **Dado** SSO Microsoft ligado com domínio `empresa.com.br` e "criar no primeiro acesso" desligado, **Quando** `novo.usuario@empresa.com.br`, sem cadastro, entra pelo Microsoft, **Então** vê "Seu acesso ainda não foi liberado. Fale com a TI" e nenhuma conta é criada.
- **Dado** um e-mail `alguem@gmail.com`, **Quando** tenta entrar pelo Google com restrição ao domínio `empresa.com.br`, **Então** é recusado.

### RF-347 MFA ligável e recomendado

- **Fase:** MVP
- **Papéis:** administrador, todos os usuários
- **Regras:** RN-500 a RN-549 (acessos); D-004; P-006; R-002
- **Descrição:** MFA por aplicativo autenticador (TOTP do Supabase Auth). Desligado de fábrica. O administrador liga como opcional para todos ou obrigatório por papel (recomendado: `administrador`, `coordenador`, `gestor_de_mudancas`, `agente`). Enquanto MFA não for obrigatório para `administrador`, o painel mostra aviso persistente. Ações sensíveis (mudar papel, criar chave de API, ligar modo demonstração) exigem nível de garantia de MFA quando ligado. Mecanismo de MFA e níveis de garantia: a verificar em https://supabase.com/docs/guides/auth/auth-mfa.

**Critérios de aceite**

- **Dado** MFA desligado, **Quando** Marcos entra na administração, **Então** vê o aviso "MFA desligado para administradores. Recomendamos ligar" com o botão "Configurar MFA", sem opção de dispensar para sempre.
- **Dado** MFA obrigatório para `agente`, **Quando** Rafael entra sem fator cadastrado, **Então** é levado ao cadastro do fator antes de acessar qualquer página interna.

### RF-348 Primeiro administrador

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** o primeiro administrador é criado pelo seed do provisionamento (`npm run db:seed`) com e-mail vindo de variável de ambiente e senha temporária de troca obrigatória no primeiro login. Não existe tela pública de "criar o primeiro administrador".

**Critérios de aceite**

- **Dado** uma instalação recém-provisionada, **Quando** o administrador entra pela primeira vez com a senha temporária, **Então** é obrigado a definir nova senha antes de qualquer outra página, e o evento entra na auditoria.

### RF-349 Encerrar sessões de um usuário

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** ação "Encerrar todas as sessões" no cadastro do usuário, usada em suspeita de comprometimento; também acionada ao desativar e ao trocar papéis de administrador.

**Critérios de aceite**

- **Dado** Rafael com sessão aberta em dois navegadores, **Quando** Marcos encerra as sessões dele, **Então** na próxima renovação de token os dois navegadores voltam a `/entrar`.

### RF-350 Configuração da matriz de prioridade

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-300 a RN-349 (sla)
- **Descrição:** edição da matriz impacto x urgência (RF-220), com histórico de versões. A mudança vale para cálculos feitos depois.

**Critérios de aceite**

- **Dado** Marcos mudando a célula impacto `medio` e urgência `alta` de P2 para P1, **Quando** salva, **Então** INC novos com essa combinação nascem P1 e os existentes mantêm a prioridade.

### RF-351 Configuração do kanban

- **Fase:** MVP
- **Papéis:** coordenador, administrador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** limites de WIP por grupo e coluna (RF-206), raia padrão e mapeamento das colunas normalizadas (RF-203).

**Critérios de aceite**

- **Dado** Juliana coordenadora de "Redes", **Quando** define WIP 4 para "Em atendimento", **Então** o limite aparece no quadro de "Redes" para todos os membros e não afeta o quadro de outros grupos.

### RF-352 Dados pessoais e LGPD

- **Fase:** MVP
- **Papéis:** administrador, auditor (encarregada de dados com papel `auditor` tem leitura)
- **Regras:** RN-600 a RN-649 (lgpd)
- **Descrição:** tela de pedidos do titular: exportar os dados de uma pessoa em JSON (perfil, registros em que é solicitante ou beneficiária, notas públicas de autoria dela), anonimizar uma pessoa (substitui nome, e-mail, telefone por "Titular anonimizado 0042" e apaga anexos de autoria dela, mantendo os registros para indicadores), e configurar a retenção (L-003) por tipo de registro fechado. Toda ação exige motivo e gera auditoria.

**Critérios de aceite**

- **Dado** o pedido de Letícia Ramos para exclusão, **Quando** Marcos anonimiza a titular, **Então** o RITM0001312 passa a mostrar beneficiária "Titular anonimizado 0042", os anexos enviados por ela são apagados do Storage e a auditoria guarda o motivo e o número do pedido, sem o nome original.
- **Dado** o pedido de acesso de Carla, **Quando** Marcos exporta os dados dela, **Então** o JSON contém os registros e notas públicas dela e nenhuma nota privada escrita sobre ela por agentes (ver lacuna sobre esse ponto no relatório).

### RF-353 Checklist de go-live

- **Fase:** MVP
- **Papéis:** administrador, operador
- **Regras:** RN-001 a RN-049 (regras-gerais); R-002; R-003; R-005
- **Descrição:** lista verificável antes de declarar a instalação em produção: plano do Supabase Pro ou dump agendado e testado, MFA obrigatório para administradores, `FEEDSM_PERMITE_DEMO` desligada e nenhum lote de demonstração carregado, remetente de e-mail com domínio próprio verificado, restauração de backup ensaiada, política de privacidade publicada, retenção definida, SSO ou senha revisados. Itens automáticos são conferidos pelo sistema; manuais exigem confirmação com nome e data.

**Critérios de aceite**

- **Dado** uma instalação com `FEEDSM_PERMITE_DEMO=true`, **Quando** Marcos abre o checklist, **Então** o item "Modo demonstração bloqueado" aparece reprovado e o checklist não pode ser concluído.

### RF-354 Exportar e importar configuração entre instalações

- **Fase:** Fase 2
- **Papéis:** administrador, operador
- **Regras:** RN-001 a RN-049 (regras-gerais)
- **Descrição:** exportar catálogo, formulários, modelos de tarefas, SLA, calendários, categorias, serviços e regras de notificação em arquivo JSON versionado, e importar em outra instalação com pré-visualização. Usuários, registros e segredos nunca entram no pacote.

### RF-355 Papéis personalizados

- **Fase:** Fase 3
- **Papéis:** administrador
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** criar papéis além dos de fábrica a partir de uma lista fechada de permissões, com testes de RLS gerados para cada papel novo.


## 14. Integrações de entrada e de saída (RF-370 a RF-399)

Regras de referência: `07-integracoes/` (RN-550 a RN-599). Decisões: D-005, D-006, P-009, L-001. Rotas de máquina ficam sob `/api/v1/` (padrão de URL da skill: `/api/` só para máquina, nunca página).

### RF-370 API REST de entrada

- **Fase:** MVP
- **Papéis:** conta de integração
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** API versionada em `/api/v1/` com autenticação por chave (RF-342) no cabeçalho `Authorization: Bearer`. Recursos do MVP: criar, ler, listar e atualizar INC; criar RITM a partir de item de catálogo (com respostas validadas por RF-011); adicionar nota pública ou privada (conforme escopo); ler estado de REQ e RITM; listar itens de catálogo. Respostas JSON com erros padronizados (`codigo`, `mensagem`, `campos`). Paginação por cursor, 50 itens padrão, 200 máximo. Especificação OpenAPI publicada para administradores.

```json
POST /api/v1/incidentes
{
  "titulo": "Fila de impressão parada no 2º andar",
  "descricao": "Spooler sem resposta desde 08:40",
  "solicitante_email": "carla.mendes@empresa.com.br",
  "servico": "Impressão",
  "impacto": "medio",
  "urgencia": "media",
  "id_externo": "zbx-889120"
}
```

**Critérios de aceite**

- **Dado** a chave "Zabbix produção" com escopo `incidentes:criar`, **Quando** envia o payload acima, **Então** recebe 201 com `{"numero": "INC0004560", "estado": "novo", "prioridade": "P3"}` e o INC registra a origem.
- **Dado** um payload sem `titulo`, **Quando** chega, **Então** recebe 422 com `{"codigo": "validacao", "campos": {"titulo": "obrigatório"}}` e nenhum registro é criado.
- **Dado** uma chamada sem cabeçalho de autorização, **Quando** chega, **Então** recebe 401 sem detalhes do motivo.

### RF-371 Contas de integração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes); P-013
- **Descrição:** conta de integração (`origem_integracao`) é entidade própria, não usuário: tem nome, tipo (API, webhook, e-mail), grupo padrão, solicitante padrão para registros sem pessoa identificada, escopos e estado. Registros criados por ela mostram "Criado por integração Zabbix produção".

**Critérios de aceite**

- **Dado** a conta "Alertmanager Produção" desativada, **Quando** chega um webhook com o token dela, **Então** a resposta é 401 e nada é criado.

### RF-372 Webhook de entrada com token por origem

- **Fase:** MVP
- **Papéis:** administrador, conta de integração
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** cada origem de webhook tem URL própria (`/api/v1/webhooks/entrada/<id-da-origem>`) e token próprio, enviado em cabeçalho (preferido) ou como parâmetro quando a ferramenta de origem não permitir cabeçalho (o token na URL fica registrado como risco e mascarado em logs). Corpo máximo de 1 MB. Resposta rápida (202) e processamento assíncrono.

**Critérios de aceite**

- **Dado** a origem "Grafana Produção", **Quando** chega um POST com token de outra origem, **Então** a resposta é 401 e o registro de chamadas mostra "token inválido" sem o valor do token.
- **Dado** um corpo de 3 MB, **Quando** chega, **Então** a resposta é 413 e nada é processado.

### RF-373 Mapeador genérico de payload

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes); P-009
- **Descrição:** para cada origem, o administrador mapeia caminhos do JSON recebido para campos do registro (título, descrição, serviço, impacto, urgência, identificador externo, estado do alerta), com valores fixos, tabelas de tradução (ex.: `severity: critical` para impacto `alto` e urgência `alta`) e modelos de texto. Testador: colar um payload de exemplo e ver o registro que seria criado, sem gravar.

**Critérios de aceite**

- **Dado** a origem "Grafana Produção" com mapeamento `title` para título e `state` para estado do alerta, **Quando** Marcos cola um payload de exemplo e clica "Testar", **Então** vê a pré-visualização "INC seria criado: título 'CPU alta em srv-erp-01', prioridade P2" e nenhum INC é criado.

### RF-374 Predefinições Alertmanager e Grafana

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes); P-009
- **Descrição:** predefinições que preenchem o mapeador para Prometheus Alertmanager e Grafana Alerting, editáveis depois de aplicadas. Formato dos payloads: a verificar em https://prometheus.io/docs/alerting/latest/configuration/#webhook_config e https://grafana.com/docs/grafana/latest/alerting/configure-notifications/manage-contact-points/integrations/webhook-notifier/.

**Critérios de aceite**

- **Dado** Marcos criando a origem com a predefinição "Prometheus Alertmanager", **Quando** abre o mapeador, **Então** os campos título, descrição, identificador externo e estado do alerta já estão mapeados.

### RF-375 Deduplicação

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** chave de deduplicação configurável por origem (padrão: identificador externo). Alerta com a mesma chave e INC não terminal existente não cria novo registro: incrementa o contador de ocorrências, atualiza "última ocorrência" e adiciona nota privada resumida no máximo a cada 15 minutos.

**Critérios de aceite**

- **Dado** o INC0004550 aberto para a chave `HighCPU:srv-erp-01`, **Quando** chegam mais 40 alertas iguais em 30 minutos, **Então** nenhum INC novo é criado, o INC0004550 mostra "41 ocorrências" e no máximo 2 notas privadas automáticas.

### RF-376 Correlação

- **Fase:** MVP
- **Papéis:** sistema, coordenador
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** regra de correlação por origem: alertas com chaves diferentes mas mesmo valor num campo escolhido (ex.: serviço ou host) dentro de uma janela (padrão 10 minutos) viram INC filhos de um INC pai criado no primeiro alerta.

**Critérios de aceite**

- **Dado** a correlação por `labels.service` com janela de 10 minutos, **Quando** chegam `HighCPU`, `HighLatency` e `ErrorRate` do serviço `erp` em 4 minutos, **Então** existe um INC pai com 2 INC filhos vinculados por `pai_filho`.

### RF-377 Auto-resolução

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** quando a origem envia o estado "resolvido" para a chave de um INC aberto por ela, o INC vai a `resolvido` com código "Resolvido pelo monitoramento" e nota privada, desde que nenhum agente tenha assumido o registro (configurável: resolver mesmo assumido, ou apenas adicionar nota).

**Critérios de aceite**

- **Dado** o INC0004550 sem responsável, **Quando** chega o alerta `HighCPU:srv-erp-01` com estado `resolved`, **Então** o INC vai a `resolvido` e o relógio de SLA para como cumprido.
- **Dado** o INC0004551 assumido por Rafael, **Quando** chega o estado `resolved`, **Então** o INC permanece no estado atual e recebe a nota privada "Monitoramento informou normalização às 11:42".

### RF-378 E-mail para ticket

- **Fase:** MVP
- **Papéis:** solicitante, administrador
- **Regras:** RN-550 a RN-599 (integracoes); D-006; L-001
- **Descrição:** endereços de entrada configuráveis (ex.: `ti@empresa.com.br` cria INC no grupo "Service Desk N1"). Remetente cadastrado e ativo vira solicitante; remetente desconhecido é recusado com resposta automática ou, se configurado, cria registro com solicitante "não identificado" para triagem. Assunto vira título, corpo em texto vira descrição, anexos passam pelas regras de P-015. Provedor de recebimento a definir por ADR.

**Critérios de aceite**

- **Dado** Carla enviando "Teclado com teclas falhando" para `ti@empresa.com.br`, **Quando** o e-mail é processado, **Então** é criado o INC0004561 com canal "e-mail" e Carla recebe a confirmação com o número em até 2 minutos.
- **Dado** um remetente `desconhecido@outrodominio.com` e a opção "recusar desconhecidos", **Quando** o e-mail chega, **Então** nenhum registro é criado e o evento fica no registro de chamadas como "remetente não cadastrado".

### RF-379 Threading de respostas por e-mail

- **Fase:** MVP
- **Papéis:** solicitante, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** respostas são associadas ao registro pelos cabeçalhos de resposta do e-mail e, na falta deles, pelo número entre colchetes no assunto. O texto citado de mensagens anteriores é removido. A resposta só entra se o remetente for solicitante, beneficiário, observador ou membro de time com acesso; senão é recusada.

**Critérios de aceite**

- **Dado** o e-mail de notificação do INC0004512, **Quando** Carla responde pelo cliente de e-mail dela, **Então** a resposta entra como nota pública do INC0004512.
- **Dado** um terceiro sem relação com o INC0004512 enviando e-mail com "[INC0004512]" no assunto, **Quando** chega, **Então** a mensagem não entra no registro e o evento é registrado como "remetente sem acesso".

### RF-380 Proteção contra laço e ruído de e-mail

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** mensagens automáticas (respostas de ausência, retornos de falha de entrega, cabeçalhos de envio automático) não criam registro nem reabrem; limite de 20 registros por remetente por hora; e-mails enviados pelo próprio FeedSM são ignorados na entrada.

**Critérios de aceite**

- **Dado** a resposta automática "Estou de férias até 06/01" de Henrique a uma notificação, **Quando** chega à caixa de entrada, **Então** não vira nota nem registro e aparece no registro de chamadas como "resposta automática ignorada".

### RF-381 Webhooks de saída assinados

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes); RN-350 a RN-399 (notas)
- **Descrição:** inscrição de URL externa (somente HTTPS) em eventos (RF-250) com filtro por tipo e grupo. Corpo JSON com identificador do evento, data, tipo e dados do registro sem notas privadas (salvo escopo explícito, RF-182). Assinatura HMAC SHA-256 do corpo com segredo por inscrição, no cabeçalho `X-FeedSM-Assinatura`, com carimbo de tempo para evitar repetição. Reenvio como RF-258. Destinos em rede privada ou endereço local são recusados.

**Critérios de aceite**

- **Dado** a inscrição "ERP RH" no evento "item concluído", **Quando** o RITM0001340 é concluído, **Então** o destino recebe POST com o número, estado e beneficiário, e o cabeçalho de assinatura verificável com o segredo da inscrição.
- **Dado** Marcos cadastrando o destino `http://10.0.0.5/hook`, **Quando** salva, **Então** vê "Use HTTPS e um endereço público".

### RF-382 Slack: conexão e vínculo de contas

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** o administrador instala o app do FeedSM no espaço de trabalho; cada pessoa vincula a própria conta do Slack à conta do FeedSM em "Meu perfil" (necessário para ações e mensagens pessoais). Ações de pessoas não vinculadas são recusadas com instrução de vínculo. Detalhes de instalação e assinatura de requisições do Slack: a verificar em https://api.slack.com/authentication/verifying-requests-from-slack.

**Critérios de aceite**

- **Dado** um usuário do Slack sem vínculo, **Quando** clica "Assumir" num cartão, **Então** recebe a mensagem efêmera "Vincule sua conta em Meu perfil no FeedSM para agir por aqui" e nada muda no registro.

### RF-383 Teams: conexão e vínculo de contas

- **Fase:** MVP
- **Papéis:** administrador, agente
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** mesmo modelo do Slack para Microsoft Teams. Registro do bot, permissões no locatário e validação de requisições: a verificar em https://learn.microsoft.com/microsoftteams/platform/bots/what-are-bots.

**Critérios de aceite**

- **Dado** Henrique com conta do Teams vinculada, **Quando** recebe o cartão da APR0003310, **Então** o cartão mostra item, beneficiário e os botões "Aprovar" e "Rejeitar".

### RF-384 Ações bidirecionais pelo chat: assumir e aprovar

- **Fase:** MVP
- **Papéis:** agente, aprovador
- **Regras:** RN-550 a RN-599 (integracoes); RN-400 a RN-449 (aprovacoes-e-delegacao)
- **Descrição:** botões "Assumir" (registro de grupo) e "Aprovar" e "Rejeitar" (aprovação pessoal) no Slack e no Teams. A ação é executada em nome da conta vinculada, com as mesmas permissões e validações da interface. Rejeitar abre um campo de motivo obrigatório. O cartão é atualizado com o resultado ("Assumido por Rafael Souza às 10:12").

**Critérios de aceite**

- **Dado** o cartão do INC0004512 no canal `#redes-chamados`, **Quando** Rafael (membro de "Redes", conta vinculada) clica "Assumir", **Então** o INC fica atribuído a ele e o cartão mostra "Assumido por Rafael Souza".
- **Dado** a agente Fernanda, que está no canal mas não é membro de "Redes", **Quando** clica "Assumir", **Então** recebe "Você não faz parte do grupo Redes" e nada muda.
- **Dado** o cartão da APR0003310 encaminhado a outra pessoa, **Quando** essa pessoa clica "Aprovar", **Então** recebe "Esta aprovação não está designada a você".

### RF-385 Registro de chamadas de integração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** registro por origem e destino com data, resultado, código de resposta, registro criado ou atualizado e erro resumido. O corpo recebido fica guardado por 7 dias para diagnóstico, com campos de segredo mascarados, e depois é descartado.

**Critérios de aceite**

- **Dado** a origem "Alertmanager Produção", **Quando** Marcos filtra as falhas das últimas 24 horas, **Então** vê cada chamada falha com o motivo ("mapeamento sem título") e o link do payload guardado.

### RF-386 Limite de taxa por origem e por chave

- **Fase:** MVP
- **Papéis:** sistema, administrador
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** limite configurável por chave e por origem (fábrica: 600 requisições por minuto por origem de webhook, 120 por minuto por chave de API), com resposta 429 e cabeçalho de nova tentativa. Contador fora da memória do processo.

**Critérios de aceite**

- **Dado** a chave "Zabbix produção" com limite 120 por minuto, **Quando** chega a 121ª chamada no mesmo minuto, **Então** a resposta é 429 com `Retry-After` e o registro de chamadas marca "limite excedido".

### RF-387 Idempotência na entrada

- **Fase:** MVP
- **Papéis:** conta de integração
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** chamadas de criação aceitam o cabeçalho `Idempotency-Key`; a mesma chave em até 24 horas devolve o mesmo resultado sem criar outro registro.

**Critérios de aceite**

- **Dado** duas chamadas `POST /api/v1/incidentes` com a mesma `Idempotency-Key`, **Quando** a segunda chega 3 segundos depois, **Então** recebe a mesma resposta 201 com o mesmo número de INC.

### RF-388 Predefinições adicionais de monitoramento

- **Fase:** Fase 2
- **Papéis:** administrador
- **Regras:** RN-550 a RN-599 (integracoes); P-009
- **Descrição:** predefinições para Zabbix, Datadog, Amazon CloudWatch (via SNS) e UptimeRobot, sobre o mesmo mapeador.

### RF-389 Integração de CI/CD para mudança

- **Fase:** Fase 2
- **Papéis:** conta de integração
- **Regras:** RN-550 a RN-599 (integracoes); P-009
- **Descrição:** endpoints de abertura e fechamento de mudança padrão a partir de pipeline (ver RF-144), com modelo obrigatório.

### RF-390 Mais ações pelo chat

- **Fase:** Fase 2
- **Papéis:** agente, solicitante
- **Regras:** RN-550 a RN-599 (integracoes)
- **Descrição:** abrir incidente por comando ou atalho de mensagem, responder nota pública e mudar estado pelo Slack e pelo Teams.

### RF-391 WhatsApp e SMS de entrada e saída

- **Fase:** Fase 3
- **Papéis:** solicitante
- **Regras:** RN-550 a RN-599 (integracoes); D-005
- **Descrição:** abertura e acompanhamento de chamados por WhatsApp e notificações por SMS (ver RF-266), com provedor a definir.


## 15. Modo demonstração (RF-400 a RF-419)

Regras de referência: `03-regras-de-negocio/regras-gerais.md`, seção de modo demonstração (RN-650 a RN-699). Decisões e riscos: D-009, P-008, R-005.

### RF-400 Bloqueio por variável de ambiente

- **Fase:** MVP
- **Papéis:** operador, sistema
- **Regras:** RN-650 a RN-699 (demonstracao); P-008
- **Descrição:** carga de lote de demonstração só é possível com `FEEDSM_PERMITE_DEMO=true`, validada em `lib/env.ts`. Com a variável ausente ou `false` (padrão de produção de cliente), a seção "Modo demonstração" da administração mostra apenas "Indisponível nesta instalação" e as ações de servidor recusam a operação. A remoção de um lote existente continua possível mesmo com a variável desligada, para permitir limpeza.

**Critérios de aceite**

- **Dado** uma instalação com `FEEDSM_PERMITE_DEMO` ausente, **Quando** Marcos abre `/administracao/modo-demonstracao`, **Então** vê "Modo demonstração indisponível nesta instalação" e nenhum botão de carga.
- **Dado** a mesma instalação, **Quando** uma chamada direta à ação de carga chega ao servidor, **Então** é recusada com 403 e registrada na auditoria.

### RF-401 Ativar e desativar o modo demonstração

- **Fase:** MVP
- **Papéis:** administrador
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** com a variável ligada, o administrador ativa o modo (habilita carga e os recursos de apresentação) e desativa (bloqueia novas cargas; lotes carregados continuam até serem removidos). A ativação exige confirmação digitando o nome da instalação e, com MFA ligado, desafio de MFA.

**Critérios de aceite**

- **Dado** `FEEDSM_PERMITE_DEMO=true`, **Quando** Marcos ativa o modo digitando "FeedSM Demonstração", **Então** a seção mostra "Ativo desde 05/12/2026 10:30 por Marcos Oliveira" e a auditoria registra o evento.

### RF-402 Carregar lote de dados fictícios

- **Fase:** MVP
- **Papéis:** administrador, operador
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** carga do lote "Empresa Exemplo" em uma operação: usuários fictícios com e-mails em domínio reservado (`@exemplo.com.br` ou subdomínio `.invalid` a decidir na regra), grupos, portais, itens de catálogo, artigos, SLA, e registros com datas relativas ao momento da carga (ex.: INC aberto "há 3 horas", CHG agendada "amanhã 22:00"). Todo registro criado recebe o identificador do lote. A carga é transacional: falhou, nada fica.

**Critérios de aceite**

- **Dado** o modo ativo, **Quando** o operador carrega "Empresa Exemplo" às 10:00 de 07/12/2026, **Então** são criados cerca de 30 usuários, 8 grupos, 2 portais, 25 itens, 40 artigos e 400 registros com datas entre 60 dias atrás e 14 dias à frente, todos marcados com o lote `demo-20261207-1000`.
- **Dado** uma falha na criação de qualquer registro, **Quando** a carga é interrompida, **Então** nenhum dado do lote permanece no banco.

### RF-403 Remover lote completo

- **Fase:** MVP
- **Papéis:** administrador, operador
- **Regras:** RN-650 a RN-699 (demonstracao); R-005
- **Descrição:** remove tudo o que tem o identificador do lote: registros, notas, anexos no Storage, aprovações, relógios de SLA, notificações, itens de feed, contas do Auth fictícias e configurações criadas pelo lote. Registros reais criados durante a demonstração que referenciem dados do lote são listados antes e bloqueiam a remoção até decisão explícita. Ao final, mostra a contagem removida por tabela e confirma zero remanescentes.

**Critérios de aceite**

- **Dado** o lote `demo-20261207-1000` carregado, **Quando** o operador remove o lote, **Então** a verificação final mostra "0 registros remanescentes do lote" em todas as tabelas e os arquivos do lote somem do Storage.
- **Dado** um INC real criado durante a demonstração por um usuário real com observador fictício, **Quando** o operador pede a remoção, **Então** o sistema lista esse INC e exige escolher "remover vínculo com dados fictícios" antes de prosseguir.

### RF-404 Marcação visual de dados fictícios

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** com lote carregado, toda página mostra faixa fixa "Instalação com dados de demonstração", e registros e usuários fictícios mostram o selo "Demonstração" nas listas e no detalhe.

**Critérios de aceite**

- **Dado** um lote carregado, **Quando** qualquer pessoa abre qualquer página, **Então** vê a faixa de demonstração no topo, sem cobrir conteúdo focado.

### RF-405 Instalação dedicada com reset agendado

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-650 a RN-699 (demonstracao); P-008
- **Descrição:** formato recomendado: instalação própria de demonstração com reset agendado (padrão diário às 03:00 no fuso da instalação) que remove o lote, recarrega com datas relativas e limpa registros criados durante as apresentações. Agendamento por Cron Job da Vercel (detalhes a verificar em https://vercel.com/docs/cron-jobs).

**Critérios de aceite**

- **Dado** a instalação de demonstração com reset diário, **Quando** chega 03:00, **Então** o lote anterior é removido, um novo é carregado e o INC "aberto há 3 horas" passa a ter abertura em 00:00 do dia corrente.

### RF-406 Cenários do lote

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** o lote cobre as jornadas J-01 a J-05: REQ com três beneficiários de acesso ao ERP em estados diferentes, incidente grave com filhos, problema com erro conhecido, mudança normal com conflito no calendário, SLA em risco e violado, aprovação pendente, feed com conversas públicas e privadas, alertas deduplicados de monitoramento.

**Critérios de aceite**

- **Dado** o lote carregado, **Quando** o operador abre o calendário de mudanças, **Então** existe ao menos um conflito visível na semana corrente.

### RF-407 Nenhuma saída externa real com dados fictícios

- **Fase:** MVP
- **Papéis:** sistema
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** notificações para usuários fictícios não saem por e-mail, Slack, Teams nem webhook: vão para uma caixa de saída interna de demonstração visível ao administrador. Webhooks de saída ficam suspensos para eventos de registros do lote.

**Critérios de aceite**

- **Dado** o INC fictício do lote recebendo nota pública, **Quando** a notificação é processada, **Então** nenhum e-mail é enviado ao provedor e a mensagem aparece em "Caixa de saída da demonstração".

### RF-408 Contas de demonstração por persona

- **Fase:** MVP
- **Papéis:** operador
- **Regras:** RN-650 a RN-699 (demonstracao)
- **Descrição:** na instalação dedicada, a página de login mostra "Entrar como" com as personas fictícias (solicitante, agente, coordenadora, administrador, auditora). O recurso só existe com `FEEDSM_PERMITE_DEMO=true` e lote carregado; contas fictícias não têm papel de administrador real da instalação de cliente.

**Critérios de aceite**

- **Dado** a instalação de demonstração, **Quando** o operador escolhe "Entrar como Carla (solicitante)", **Então** entra com a conta fictícia de Carla e vê o portal com os pedidos dela.
- **Dado** uma instalação com `FEEDSM_PERMITE_DEMO` desligada, **Quando** alguém acessa a página de login, **Então** a opção "Entrar como" não existe.


## 16. Busca global, perfil, preferências e página inicial (RF-420 a RF-439)

Regras de referência: não há documento de regras próprio para busca e perfil; aplicam-se RN-500 a RN-549 (acessos), RN-350 a RN-399 (notas) e RN-600 a RN-649 (lgpd). Decisões: D-011, P-018.

### RF-420 Busca global

- **Fase:** MVP
- **Papéis:** agente, coordenador, gestor_de_mudancas, administrador, auditor
- **Regras:** RN-500 a RN-549 (acessos); P-018
- **Descrição:** campo de busca no cabeçalho (atalho de teclado) que procura em número, título, descrição, notas visíveis, artigos e pessoas, com resultados agrupados por tipo, até 10 por grupo e "ver todos". Busca em texto completo do Postgres com dicionário `portuguese`. Filtros por tipo, estado e período na página de resultados `/busca?termo=...`.

**Critérios de aceite**

- **Dado** Rafael, **Quando** busca "concentrador vpn", **Então** vê o PRB0000087, o INC0004512 e o KB0000162 em menos de 1 segundo (p95, RNF-004).

### RF-421 Busca respeita permissões e notas privadas

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-500 a RN-549 (acessos); RN-350 a RN-399 (notas); R-001
- **Descrição:** a busca roda com a identidade da pessoa e passa pela RLS. Texto de nota privada só é indexado e buscável para quem tem acesso de time ao registro. Itens sensíveis não aparecem para quem não tem acesso sensível. O solicitante busca apenas nos próprios registros e nos artigos do portal.

**Critérios de aceite**

- **Dado** a nota privada "Senha provisória: Feed@2026" no INC0004512, **Quando** Carla busca "Feed@2026", **Então** não há resultado.
- **Dado** Rafael sem acesso sensível, **Quando** busca "desligamento Letícia", **Então** nenhum RITM do item "Desligamento de colaborador" aparece, nem em contagem.

### RF-422 Ir direto pelo número

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** termo no formato de número (`INC0004512`, `inc4512`, `RITM1311`) abre direto o registro se a pessoa tem acesso; sem acesso, mostra "Nenhum resultado" igual a número inexistente.

**Critérios de aceite**

- **Dado** Rafael, **Quando** digita "inc4512" e confirma, **Então** abre `/incidentes/INC0004512`.
- **Dado** Carla, **Quando** digita "CHG0000412", **Então** vê "Nenhum resultado para CHG0000412", a mesma mensagem de um número que não existe.

### RF-423 Perfil da pessoa

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-600 a RN-649 (lgpd)
- **Descrição:** página `/meu-perfil` com nome, foto (opcional), telefone, cargo, departamento, gestor e localização. A pessoa edita foto, telefone e nome de exibição; os demais campos vêm do administrador ou do SSO. Também mostra papéis e grupos (leitura) e contas de Slack e Teams vinculadas.

**Critérios de aceite**

- **Dado** Carla, **Quando** tenta editar o próprio departamento, **Então** o campo aparece somente leitura com "Alterado pela administração".

### RF-424 Escolha da página inicial

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** D-011
- **Descrição:** a pessoa escolhe a página inicial após o login: feed (`/feed`), um painel (operacional ou "Meu trabalho") ou um portal. Padrão de fábrica: portal padrão para quem só tem `solicitante`; "Meu trabalho" para agentes. O administrador pode definir o padrão por papel; a escolha da pessoa prevalece. Se a página escolhida deixar de estar disponível (portal desativado, papel removido), vale o padrão do papel.

**Critérios de aceite**

- **Dado** Juliana com a página inicial "Feed", **Quando** entra no FeedSM, **Então** cai em `/feed`.
- **Dado** Carla com a página inicial "Painel operacional" escolhida quando era agente e depois sem o papel `agente`, **Quando** entra, **Então** cai no portal padrão e vê o aviso "Sua página inicial foi redefinida".

### RF-425 Densidade da interface

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RNF-058 a RNF-069 (acessibilidade)
- **Descrição:** opção "Confortável" (padrão) ou "Compacta" para filas, kanban e listas. A densidade compacta não reduz alvos de toque abaixo de 24 px nem a fonte abaixo de 14 px.

**Critérios de aceite**

- **Dado** Rafael escolhendo "Compacta", **Quando** abre a fila, **Então** cabem ao menos 30% mais linhas na tela de 1280 por 800 px e a preferência vale em qualquer dispositivo em que ele entrar.

### RF-426 Tema claro, escuro e do sistema

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RNF-058 a RNF-069 (acessibilidade)
- **Descrição:** tema claro, escuro ou "seguir o sistema" (padrão). A marca dos portais e da instalação tem variantes para os dois temas, com contraste conferido nos dois. A escolha é aplicada antes da primeira pintura, sem piscar.

**Critérios de aceite**

- **Dado** Juliana com tema "Escuro", **Quando** abre qualquer página, **Então** a página já carrega escura, sem exibir o tema claro por um instante.

### RF-427 Preferências de notificação

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-450 a RN-499 (notificacoes)
- **Descrição:** tabela evento x canal (e-mail, app, Slack, Teams) com o que a regra da instalação permite e o que é obrigatório (RF-256). Opção "seguir automaticamente registros que eu comentar".

**Critérios de aceite**

- **Dado** Rafael sem conta do Slack vinculada, **Quando** abre as preferências, **Então** a coluna Slack aparece desabilitada com "Vincule sua conta do Slack para usar este canal".

### RF-428 Exportar meus dados

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-600 a RN-649 (lgpd)
- **Descrição:** em "Meu perfil", a pessoa baixa os próprios dados em JSON (perfil, registros de que é solicitante ou beneficiária, notas públicas de autoria dela, preferências). A consulta usa o identificador da sessão, nunca um parâmetro. Limite de 3 exportações por dia.

**Critérios de aceite**

- **Dado** Carla, **Quando** pede "Exportar meus dados", **Então** recebe um arquivo JSON com os registros dela e nenhuma nota privada, e a auditoria registra a exportação.

### RF-429 Sessões e segurança da conta

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** RN-500 a RN-549 (acessos)
- **Descrição:** em "Meu perfil": trocar senha (encerra as outras sessões), cadastrar ou remover fator de MFA (quando ligado), "Sair de todos os outros dispositivos" e últimos acessos (data e IP aproximado).

**Critérios de aceite**

- **Dado** Carla com sessões no notebook e no celular, **Quando** troca a senha no notebook, **Então** a sessão do celular é encerrada e a do notebook continua.

### RF-430 Fuso e formato pessoais

- **Fase:** MVP
- **Papéis:** todos os usuários
- **Regras:** P-014
- **Descrição:** a pessoa escolhe o próprio fuso (padrão o da instalação); datas e horas são exibidas no fuso pessoal, sempre com indicação quando difere do fuso do calendário do SLA.

**Critérios de aceite**

- **Dado** Diego com fuso `America/Manaus`, **Quando** vê o vencimento de um SLA calculado no calendário de São Paulo às 18:00, **Então** a tela mostra "17:00 (18:00 em São Paulo)".

### RF-431 Atalhos de teclado

- **Fase:** Fase 2
- **Papéis:** agente
- **Regras:** RNF-058 a RNF-069 (acessibilidade)
- **Descrição:** atalhos configuráveis para busca, novo incidente, nota pública, nota privada e navegação entre registros, com tela de ajuda e opção de desligar atalhos de uma tecla (WCAG 2.1.4).

