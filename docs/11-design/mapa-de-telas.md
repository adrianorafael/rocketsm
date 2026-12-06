# Mapa de telas

Este arquivo é a fonte única dos identificadores `TELA-nnn` do FeedSM. Para cada tela desenhada no arquivo Figma `8BWZwPyLpRqwpVbzWirW8K`, diz a rota, os papéis que a usam, os requisitos funcionais que ela desenha, onde está no Figma, quais quadros e estados existem e em que fase entra. Os documentos de telas por área (`telas-portal-acesso-e-sistema.md`, `telas-atendimento.md` e `telas-administracao-e-relatorios.md`) continuam com as notas de comportamento, foco e teclado; quando um identificador TELA divergir entre eles e este mapa, vale este mapa. Rotas seguem o mapa de rotas do system design (divergências na seção 2), e ligações a RF seguem os documentos de telas até a designer conferir a seção 3. O script `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê a tabela da seção 1 para preencher a coluna Tela de `docs/00-controle/matriz-de-rastreabilidade.md`.

Gerado a partir dos documentos de telas em 2026-12-05 por outro papel, enquanto a Designer estava indisponível (PEND-020); a conferir pela designer na retomada da etapa 3B-4.

Fontes: os três documentos de telas citados acima; o estado registrado em `retomada/README.md`; o mapa de rotas de `docs/10-system-design/estrutura-do-repositorio.md` (SD-050 e SD-053 a SD-057); os papéis de `docs/00-controle/glossario.md` (seção 3); as fases de `docs/02-requisitos/requisitos-funcionais.md`. Nada foi conferido no Figma: os nós e os estados são os registrados nos documentos de telas.

## 1. Tabela principal

Como ler as colunas:

- **ID**: identificador estável. Faixas: TELA-001 a TELA-099 (acesso, portal e sistema), TELA-100 a TELA-199 (atendimento), TELA-200 a TELA-249 (administração) e TELA-250 a TELA-299 (relatórios). Em uso: 001 a 008, 010 a 026, 030 a 036, 100 a 114, 200 a 240 e 250 a 253, num total de 92 telas.
- **Rota**: a rota do documento de telas, com o registro de exemplo usado no desenho. Quando ela diverge do mapa de rotas, a célula diz isso e a seção 2 explica.
- **Perfis**: papéis de fábrica do glossário (Solicitante, Agente, Coordenador de grupo, Gestor de mudanças, Administrador, Auditor). "Todos os papéis" quer dizer os seis. Aprovador não é papel: aparece como situação entre parênteses. Todo usuário tem o papel Solicitante, por isso as telas do portal aparecem só com ele.
- **RF**: os requisitos funcionais que o documento de telas diz que a tela desenha. Regras de negócio (RN) citadas nesses documentos ficaram de fora desta coluna; o RNF-088 da TELA-240 ficou, por ser requisito. Nenhum RF foi acrescentado aqui: ligações prováveis que faltam estão na seção 3.
- **Página Figma**: página do arquivo, com o nó da página.
- **Nó 1280 claro**: o primeiro quadro de 1280 px no modo claro listado no documento de telas. Quando esse quadro já mostra uma aba ou um estado, o nome vem entre parênteses.
- **Estados desenhados**: as combinações de largura e modo que têm quadro e, depois, os estados, abas e variantes com quadro próprio. Nos documentos da administração e dos relatórios, os quadros de estado não dizem a largura nem o modo.
- **Fase**: a fase mais cedo entre os RF da linha, pela marca de `requisitos-funcionais.md`. As telas com RF de fases diferentes estão listadas logo abaixo da tabela. Telas sem RF: MVP quando o system design traz a rota ou o arquivo no MVP; "não se aplica" para folhas de padrão.

| ID | Tela | Rota | Perfis | RF | Página Figma | Nó 1280 claro | Estados desenhados | Fase |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TELA-001 | Login | `/entrar` | Todos os papéis, antes de entrar (sem sessão) | RF-004, RF-345, RF-346 | 05 Portal do Usuário (`2:6`) | [`33:120`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-120) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: erro de credenciais | MVP |
| TELA-002 | Verificação em duas etapas | `/confirmar-segundo-fator` | Todos os papéis, durante a entrada | RF-347 | 05 Portal do Usuário (`2:6`) | [`33:362`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-362) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de código | MVP |
| TELA-003 | Recuperar acesso | `/recuperar-acesso` | Todos os papéis, antes de entrar (sem sessão) | RF-345 | 05 Portal do Usuário (`2:6`) | [`33:496`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-496) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: link enviado | MVP |
| TELA-004 | Redefinir senha | `/redefinir-senha` | Todos os papéis, antes de entrar (sem sessão) | RF-345 | 05 Portal do Usuário (`2:6`) | [`33:625`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-625) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de validação | MVP |
| TELA-005 | Aceitar convite | `/aceitar-convite` | Todos os papéis, antes de entrar (sem sessão) | RF-345, RF-348 | 05 Portal do Usuário (`2:6`) | [`33:788`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-788) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: convite inválido | MVP |
| TELA-006 | Primeiro administrador | `/aceitar-convite` (primeiro administrador) | Administrador (primeiro administrador) | RF-347, RF-348 | 05 Portal do Usuário (`2:6`) | [`33:949`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=33-949) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-007 | Configurar segundo fator | `/configurar-segundo-fator` | Todos os papéis | RF-347 | 05 Portal do Usuário (`2:6`) | [`73:10009`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-10009) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de código | MVP |
| TELA-008 | Trocar senha | `/trocar-senha` | Todos os papéis | RF-345 | 05 Portal do Usuário (`2:6`) | [`73:10363`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-10363) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: primeiro login; erro de validação | MVP |
| TELA-010 | Início do portal | `/portais/central-de-ti` | Solicitante | RF-001, RF-002, RF-005, RF-013, RF-016, RF-017, RF-019 | 05 Portal do Usuário (`2:6`) | [`38:813`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=38-813) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: não se aplica | MVP |
| TELA-011 | Início do portal para visitante | `/portais/central-de-ti` (sem sessão) | Solicitante, ainda sem sessão (portal público) | RF-003, RF-004 | 05 Portal do Usuário (`2:6`) | [`38:1482`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=38-1482) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-012 | Busca | `/portais/central-de-ti/buscar?termo=vpn` | Solicitante | RF-013, RF-285 | 05 Portal do Usuário (`2:6`) | [`38:1764`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=38-1764) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: carregando; vazio; erro | MVP |
| TELA-013 | Catálogo por categoria | `/portais/central-de-ti/catalogo/acessos-e-identidade` | Solicitante | RF-005, RF-006, RF-008 | 05 Portal do Usuário (`2:6`) | [`38:2397`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=38-2397) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: carregando; vazio; erro | MVP |
| TELA-014 | Item do catálogo com formulário | `/portais/central-de-ti/itens/acesso-ao-erp` | Solicitante | RF-004, RF-008, RF-009, RF-010, RF-011, RF-018, RF-050, RF-052, RF-054 | 05 Portal do Usuário (`2:6`) | [`39:4224`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=39-4224) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: erro de validação; visitante; limite do carrinho | MVP |
| TELA-015 | Carrinho | `/portais/central-de-ti/carrinho` | Solicitante | RF-050, RF-051, RF-052, RF-053, RF-055 | 05 Portal do Usuário (`2:6`) | [`39:5209`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=39-5209) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: vazio; erro de envio; enviando; linha indisponível; limite do carrinho | MVP |
| TELA-016 | Confirmação de envio | `/portais/central-de-ti/carrinho` (pedido enviado) | Solicitante | RF-055, RF-056, RF-061 | 05 Portal do Usuário (`2:6`) | [`39:6659`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=39-6659) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-017 | Minhas solicitações | `/portais/central-de-ti/minhas-solicitacoes` | Solicitante | RF-015, RF-056, RF-061 | 05 Portal do Usuário (`2:6`) | [`44:3889`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-3889) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: carregando; vazio; erro | MVP |
| TELA-018 | Detalhe da requisição | `/portais/central-de-ti/minhas-solicitacoes/REQ0001024` | Solicitante | RF-021, RF-056, RF-057, RF-058, RF-059, RF-061, RF-069, RF-180, RF-182, RF-183, RF-186 | 05 Portal do Usuário (`2:6`) | [`44:4808`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-4808) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: itens concluídos; informar que não foi atendido | MVP |
| TELA-019 | Relatar um problema | `/portais/central-de-ti/relatar-problema` | Solicitante | RF-014, RF-018, RF-285 | 05 Portal do Usuário (`2:6`) | [`44:5514`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-5514) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de validação | MVP |
| TELA-020 | Base de conhecimento, lista | `/portais/central-de-ti/artigos` | Solicitante | RF-017, RF-282, RF-283, RF-285 | 05 Portal do Usuário (`2:6`) | [`44:6025`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-6025) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: carregando; sem resultados; erro | MVP |
| TELA-021 | Artigo | `/portais/central-de-ti/artigos/configurar-vpn-no-windows-11` | Solicitante | RF-017, RF-289 | 05 Portal do Usuário (`2:6`) | [`44:6595`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-6595) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-022 | Aprovações | `/aprovacoes` | Solicitante (quando designado aprovador) | RF-065, RF-166 | 05 Portal do Usuário (`2:6`) | [`45:13527`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=45-13527) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: rejeitar com motivo; carregando; vazio; erro | MVP |
| TELA-023 | Feed pessoal | `/feed` | Solicitante | RF-182, RF-187, RF-188, RF-189, RF-424 | 05 Portal do Usuário (`2:6`) | [`45:14485`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=45-14485) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: carregando; vazio; erro | MVP |
| TELA-024 | Meu perfil | `/meu-perfil` | Todos os papéis | RF-423 | 05 Portal do Usuário (`2:6`) | [`45:15571`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=45-15571) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de validação | MVP |
| TELA-025 | Preferências | `/meu-perfil/preferencias` | Todos os papéis | RF-424, RF-425, RF-426, RF-427, RF-430 | 05 Portal do Usuário (`2:6`) | [`45:16102`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=45-16102) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: salvo | MVP |
| TELA-026 | Segurança da conta | `/meu-perfil/seguranca` | Todos os papéis | RF-347, RF-429 | 05 Portal do Usuário (`2:6`) | [`73:17155`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-17155) | Quadros: 1280 claro, 360 claro, 1280 escuro, 360 escuro. Estados, abas e variantes: segundo fator desligado; confirmar saída | MVP |
| TELA-030 | Estados vazios úteis | sem rota própria (padrão) | Todos os papéis | RF-013, RF-015 | 05 Portal do Usuário (`2:6`) | [`47:8690`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-8690) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-031 | Sem permissão (403) | qualquer rota com resposta 403 | Todos os papéis | RF-006, RF-007 | 05 Portal do Usuário (`2:6`) | [`47:8776`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-8776) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-032 | Página não encontrada (404) | `app/not-found.tsx` | Todos os papéis | não se aplica | 05 Portal do Usuário (`2:6`) | [`47:8827`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-8827) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP (sem RF; SD-050, `app/not-found.tsx`) |
| TELA-033 | Erro inesperado (500) | `app/error.tsx` | Todos os papéis | não se aplica | 05 Portal do Usuário (`2:6`) | [`47:8879`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-8879) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP (sem RF; SD-050, `app/error.tsx`) |
| TELA-034 | Manutenção programada | página estática (resposta 503) (diverge do mapa, ver seção 2) | Todos os papéis | não se aplica | 05 Portal do Usuário (`2:6`) | [`47:8931`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-8931) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP (sem RF; SD-054, `/manutencao`) |
| TELA-035 | Indicadores de carregamento | sem rota própria (padrão) | Todos os papéis | não se aplica | 05 Portal do Usuário (`2:6`) | [`47:9027`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-9027) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | não se aplica (padrão sem RF) |
| TELA-036 | Faixa de modo demonstração | `/portais/central-de-ti` (todas as páginas) | Todos os papéis | RF-404 | 05 Portal do Usuário (`2:6`) | [`47:9095`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-9095) | Quadros: 1280 claro, 360 claro, 1280 escuro. Estados, abas e variantes: não se aplica | MVP |
| TELA-037 | Incidente na visão do solicitante | `/portais/central-de-ti/minhas-solicitacoes/INC0004512` | Solicitante | RF-086, RF-093 | 05 Portal do Usuário (`2:6`) | [`122:13407`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=122-13407) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: resolvido; reaberto; fechado; diálogo cancelar | MVP |
| TELA-038 | Cancelar pedido inteiro | `/portais/central-de-ti/minhas-solicitacoes/REQ0001024` (diálogo sobre a TELA-018) | Solicitante | RF-060 | 05 Portal do Usuário (`2:6`) | [`122:14439`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=122-14439) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: parcial; erro | MVP |
| TELA-039 | Integrações pessoais | `/meu-perfil/integracoes` | Todos os papéis | RF-382 | 05 Portal do Usuário (`2:6`) | [`123:21226`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=123-21226) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: vinculada; confirmar desvínculo; desvinculada; Slack não conectado | MVP |
| TELA-040 | Confirmar vínculo com o Slack | `/meu-perfil/vincular-slack` | Todos os papéis | RF-382 | 05 Portal do Usuário (`2:6`) | [`123:21846`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=123-21846) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: vinculado; expirado | MVP |
| TELA-041 | Meus dados | `/meu-perfil/meus-dados` | Todos os papéis | RF-428 | 05 Portal do Usuário (`2:6`) | [`123:22174`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=123-22174) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: gerando; pronto; limite; erro | MVP |
| TELA-042 | Decidir aprovação pelo chat | `/aprovacoes/APR0003310` | Solicitante e qualquer papel (quando designado aprovador) | RF-384 | 05 Portal do Usuário (`2:6`) | [`123:22751`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=123-22751) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de comentário; aprovada; já decidida | MVP |
| TELA-100 | Visão geral do agente | `/atendimento` (diverge do mapa, ver seção 2) | Agente, Coordenador de grupo, Gestor de mudanças | RF-170, RF-171, RF-187, RF-200, RF-229, RF-234 | 06 Atendimento (`2:7`) | [`43:3109`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=43-3109) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-101 | Fila por equipe | `/filas/do-meu-grupo` (variações: `/filas/atribuidos-a-mim`, `/filas/grupos/7`) | Agente, Coordenador de grupo, Gestor de mudanças | RF-200, RF-201, RF-202, RF-211, RF-229, RF-234 | 06 Atendimento (`2:7`) | [`41:70`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=41-70) | Quadros: 1280 claro, 1536 claro, 1280 escuro, 360 claro. Estados, abas e variantes: vazio; sem resultados; carregando; erro; sem permissão | MVP |
| TELA-102 | Kanban da equipe | `/kanban` | Agente, Coordenador de grupo, Gestor de mudanças | RF-203, RF-204, RF-205, RF-206, RF-207, RF-208, RF-209, RF-210 | 06 Atendimento (`2:7`) | [`44:11010`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=44-11010) | Quadros: 1280 claro, 1536 claro, 1280 escuro, 360 claro. Estados, abas e variantes: arrastando; carregando e tempo real interrompido; vazio | MVP |
| TELA-103 | Kanban por tipo (incidentes) | `/kanban/visoes/12` | Agente, Coordenador de grupo, Gestor de mudanças | RF-081, RF-203, RF-204, RF-206, RF-207, RF-208 | 06 Atendimento (`2:7`) | [`46:7000`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=46-7000) | Quadros: 1280 claro, 1536 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-104 | Kanban do pai (tarefas da CHG0000412) | `/kanban/visoes/18` | Agente, Coordenador de grupo, Gestor de mudanças | RF-136, RF-160, RF-162, RF-204, RF-207 | 06 Atendimento (`2:7`) | [`46:8512`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=46-8512) | Quadros: 1280 claro, 1536 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-105 | Detalhe do RITM | `/requisicoes/RITM0001311` | Agente, Coordenador de grupo, Gestor de mudanças | RF-062, RF-063, RF-066, RF-067, RF-164, RF-166, RF-229, RF-234 | 06 Atendimento (`2:7`) | [`51:11986`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=51-11986) (aba Detalhes) | Quadros: 1280 claro, 1536 claro. Estados, abas e variantes: aba Detalhes; aba Tarefas; aba Aprovações | MVP |
| TELA-106 | Detalhe do incidente | `/incidentes/INC0004512` | Agente, Coordenador de grupo, Gestor de mudanças | RF-081, RF-082, RF-083, RF-084, RF-085, RF-087, RF-088, RF-091, RF-180, RF-181, RF-182, RF-183, RF-185, RF-190, RF-227, RF-234 | 06 Atendimento (`2:7`) | [`47:17896`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=47-17896) (Atividade, editor em nota privada) | Quadros: 1280 claro, 1536 claro, 1280 escuro, 360 claro. Estados, abas e variantes: Atividade, editor em nota privada; Atividade, editor em resposta ao solicitante; Atividade; aba Detalhes; aba Tarefas; aba Vínculos; aba Aprovações; aba SLA; aba Histórico; erro ao salvar; carregando; sem permissão | MVP |
| TELA-107 | Detalhe do problema | `/problemas/PRB0000087` | Agente, Coordenador de grupo, Gestor de mudanças | RF-111, RF-112, RF-113, RF-114, RF-115, RF-116, RF-117 | 06 Atendimento (`2:7`) | [`52:13885`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=52-13885) (aba Detalhes) | Quadros: 1280 claro, 1536 claro. Estados, abas e variantes: aba Detalhes; aba Vínculos; aba Tarefas | MVP |
| TELA-108 | Detalhe da mudança | `/mudancas/CHG0000412` | Agente, Coordenador de grupo, Gestor de mudanças | RF-131, RF-133, RF-134, RF-136, RF-138, RF-139, RF-140, RF-142 | 06 Atendimento (`2:7`) | [`52:15204`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=52-15204) (aba Detalhes) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: aba Detalhes; aba Tarefas; aba Aprovações; aba SLA | MVP |
| TELA-109 | Detalhe da tarefa (SCTASK) | `/tarefas/SCTASK0002055` | Agente, Coordenador de grupo, Gestor de mudanças | RF-062, RF-066, RF-067, RF-162, RF-181, RF-229 | 06 Atendimento (`2:7`) | [`51:13534`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=51-13534) (aba Detalhes) | Quadros: 1280 claro, 1536 claro. Estados, abas e variantes: aba Detalhes; aba Atividade | MVP |
| TELA-110 | Calendário de mudanças | `/mudancas/calendario` | Agente, Coordenador de grupo, Gestor de mudanças, Auditor | RF-137, RF-138, RF-139, RF-143 | 06 Atendimento (`2:7`) | [`55:16119`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=55-16119) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-111 | Central de aprovações | `/aprovacoes` | Agente, Coordenador de grupo, Gestor de mudanças (quando designados aprovadores) | RF-164, RF-166, RF-167, RF-168, RF-169, RF-170 | 06 Atendimento (`2:7`) | [`55:16975`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=55-16975) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: vazio | MVP |
| TELA-112 | Criação rápida de incidente | `/incidentes/registrar-incidente` | Agente, Coordenador de grupo, Gestor de mudanças | RF-080, RF-220, RF-223, RF-431 | 06 Atendimento (`2:7`) | [`56:27063`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=56-27063) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de validação | MVP |
| TELA-113 | Busca global | `/buscar?termo=vpn` | Agente, Coordenador de grupo, Gestor de mudanças | RF-420, RF-421, RF-422, RF-431 | 06 Atendimento (`2:7`) | [`56:28128`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=56-28128) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: sem resultados | MVP |
| TELA-114 | Painel de notificações | sem rota própria (painel aberto pelo sino em qualquer rota do atendimento) | Agente, Coordenador de grupo, Gestor de mudanças | RF-182, RF-231, RF-252 | 06 Atendimento (`2:7`) | [`56:28492`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=56-28492) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: vazio | MVP |
| TELA-115 | Confirmar assumir incidente | `/incidentes/INC0004512/assumir` | Agente, Coordenador de grupo | RF-384 | 06 Atendimento (`2:7`) | [`114:56970`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-56970) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: assumido; sem permissão | MVP |
| TELA-116 | Registrar problema | `/problemas/registrar-problema` | Agente, Coordenador de grupo, Gestor de mudanças | RF-110, RF-090 | 06 Atendimento (`2:7`) | [`114:58191`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-58191) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: a partir de incidentes; erro de validação | MVP |
| TELA-117 | Registrar mudança | `/mudancas/registrar-mudanca` | Agente, Coordenador de grupo, Gestor de mudanças | RF-130, RF-132, RF-135 | 06 Atendimento (`2:7`) | [`114:59079`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-59079) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: padrão; emergencial; 360 emergencial; erro de validação | MVP |
| TELA-118 | Pedido em nome de outra pessoa | `/requisicoes/registrar-pedido` (premissa proposta: o mapa não define rota) | Agente, Coordenador de grupo | RF-064 | 06 Atendimento (`2:7`) | [`115:31256`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=115-31256) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: item não permitido; enviado | MVP |
| TELA-119 | Ajustar prioridade | Diálogo sobre `/incidentes/INC0004512` | Coordenador de grupo, Gestor de mudanças | RF-221 | 06 Atendimento (`2:7`) | [`114:60706`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-60706) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro; ajustada | MVP |
| TELA-120 | Escalar | Diálogo sobre `/incidentes/INC0004512` | Agente, Coordenador de grupo | RF-233 | 06 Atendimento (`2:7`) | [`114:61450`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-61450) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: funcional; escalado | MVP |
| TELA-121 | Cancelar incidente | Diálogo sobre `/incidentes/INC0004512` | Agente, Coordenador de grupo | RF-093 | 06 Atendimento (`2:7`) | [`114:61757`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-61757) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro | MVP |
| TELA-122 | Criar problema a partir de incidentes | Ação em lote em `/filas/do-meu-grupo` e menu `Mais ações` de `/incidentes/INC0004512` | Agente, Coordenador de grupo, Gestor de mudanças | RF-090 | 06 Atendimento (`2:7`) | [`115:31994`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=115-31994) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: criado; menu Mais ações no detalhe | MVP |
| TELA-123 | Nova tarefa avulsa | Diálogo sobre a aba Tarefas de `/incidentes/INC0004512` (vale para os outros detalhes) | Agente, Coordenador de grupo, Gestor de mudanças | RF-163 | 06 Atendimento (`2:7`) | [`114:62023`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=114-62023) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro | MVP |
| TELA-124 | Nota: menção, edição, exclusão e incidente pai | Linha do tempo de `/incidentes/INC0004512` | Agente, Coordenador de grupo, Gestor de mudanças | RF-184, RF-191, RF-089, RF-286 | 06 Atendimento (`2:7`) | [`115:32650`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=115-32650) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: sem acesso; editando; editada; confirmar exclusão; excluída; incidente pai; link de artigo interno | MVP |
| TELA-125 | Incidente causado por mudança | `/incidentes/registrar-incidente` e aba Vínculos de `/mudancas/CHG0000412` | Agente, Coordenador de grupo, Gestor de mudanças | RF-141 | 06 Atendimento (`2:7`) | [`115:34404`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=115-34404) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: marcada como causa; aba Vínculos da CHG | MVP |
| TELA-126 | Base de conhecimento interna | `/conhecimento` | Agente, Coordenador de grupo, Gestor de mudanças | RF-284, RF-281 | 06 Atendimento (`2:7`) | [`117:32013`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=117-32013) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: sem resultados; carregando | MVP |
| TELA-127 | Escrever artigo | `/conhecimento/escrever-artigo` | Agente, Coordenador de grupo, Gestor de mudanças | RF-280, RF-284 | 06 Atendimento (`2:7`) | [`117:32797`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=117-32797) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro conhecido ligado; sem problema | MVP |
| TELA-128 | Artigo interno | `/conhecimento/KB0000150` | Agente, Coordenador de grupo, Gestor de mudanças; Auditor (leitura) | RF-281, RF-286, RF-287, RF-284 | 06 Atendimento (`2:7`) | [`117:33771`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=117-33771) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: menu; aba Vínculos; aba Versões; diálogo arquivar; arquivado; diálogo vincular; erro conhecido com problema fechado | MVP |
| TELA-200 | Painel de administração | `/administracao` | Administrador; Auditor (visão do auditor) | RF-320, RF-347, RF-353 | 07 Administração (`2:8`) | [`72:14356`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=72-14356) | Quadros: 1280 claro, 1280 escuro, 360 claro. Estados, abas e variantes: visão do auditor | MVP |
| TELA-201 | Checklist de go-live | `/administracao/checklist-de-go-live` | Administrador | RF-353 | 07 Administração (`2:8`) | [`72:17295`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=72-17295) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-202 | Usuários | `/administracao/usuarios` | Administrador | RF-321 | 07 Administração (`2:8`) | [`72:17855`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=72-17855) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: sem resultados; carregando; erro | MVP |
| TELA-203 | Usuário | `/administracao/usuarios/<id>` | Administrador | RF-321, RF-328, RF-349 | 07 Administração (`2:8`) | [`72:19282`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=72-19282) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: confirmar encerrar sessões | MVP |
| TELA-204 | Convidar usuário | `/administracao/usuarios/convidar` | Administrador | RF-322 | 07 Administração (`2:8`) | [`73:13359`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-13359) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de e-mail repetido | MVP |
| TELA-205 | Importar usuários por CSV | `/administracao/usuarios/importar` | Administrador | RF-323 | 07 Administração (`2:8`) | [`73:14045`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-14045) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-206 | Grupos | `/administracao/grupos` | Administrador | RF-325, RF-326 | 07 Administração (`2:8`) | [`73:14692`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-14692) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-207 | Grupo | `/administracao/grupos/<id>` | Administrador | RF-325, RF-327, RF-330 | 07 Administração (`2:8`) | [`74:4404`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=74-4404) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-208 | Papéis e matriz de permissões | `/administracao/papeis` | Administrador | RF-328, RF-329 | 07 Administração (`2:8`) | [`73:16276`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=73-16276) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-209 | Catálogo: itens e categorias | `/administracao/catalogo` | Administrador | RF-331 | 07 Administração (`2:8`) | [`74:5208`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=74-5208) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-210 | Editor de item de catálogo | `/administracao/catalogo/itens/<id>` | Administrador | RF-331 | 07 Administração (`2:8`) | [`74:5954`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=74-5954) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-211 | Editor de formulário | `/administracao/catalogo/itens/<id>/formulario` | Administrador | RF-332 | 07 Administração (`2:8`) | [`75:17260`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=75-17260) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: erro de condição | MVP |
| TELA-212 | Aprovações do item | `/administracao/catalogo/itens/<id>/aprovacoes` | Administrador | RF-334 | 07 Administração (`2:8`) | [`75:19438`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=75-19438) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-213 | Modelo de tarefas | `/administracao/modelos-de-tarefas/<id>` | Administrador | RF-333 | 07 Administração (`2:8`) | [`75:19994`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=75-19994) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-214 | Portais | `/administracao/portais` | Administrador | RF-335 | 07 Administração (`2:8`) | [`76:10144`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=76-10144) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-215 | Configuração do portal | `/administracao/portais/<slug>` | Administrador | RF-335 | 07 Administração (`2:8`) | [`76:10516`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=76-10516) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: confirmar portal público | MVP |
| TELA-216 | Identidade visual do portal | `/administracao/portais/<slug>/identidade-visual` | Administrador | RF-335 | 07 Administração (`2:8`) | [`76:11473`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=76-11473) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de contraste | MVP |
| TELA-217 | Marca da instalação | `/administracao/marca` | Administrador | RF-336 | 07 Administração (`2:8`) | [`76:12227`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=76-12227) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-218 | SLA | `/administracao/sla` | Administrador | RF-337 | 07 Administração (`2:8`) | [`80:8918`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-8918) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-219 | Definição de SLA | `/administracao/sla/<id>` | Administrador | RF-337 | 07 Administração (`2:8`) | [`80:9662`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-9662) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-220 | Calendário de expediente | `/administracao/calendarios/<id>` | Administrador | RF-337 | 07 Administração (`2:8`) | [`80:10137`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-10137) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-221 | Matriz de prioridade | `/administracao/prioridade` | Administrador | RF-350 | 07 Administração (`2:8`) | [`80:10878`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=80-10878) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-222 | Estados e motivos de espera | `/administracao/estados-e-motivos` | Administrador | RF-339 | 07 Administração (`2:8`) | [`82:10272`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=82-10272) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-223 | Configuração do kanban | `/administracao/kanban` | Administrador | RF-351 | 07 Administração (`2:8`) | [`82:11213`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=82-11213) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-224 | Notificações: regras | `/administracao/notificacoes/regras` | Administrador | RF-340 | 07 Administração (`2:8`) | [`82:34900`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=82-34900) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-225 | Notificações: modelo de mensagem | `/administracao/notificacoes/modelos` | Administrador | RF-340 | 07 Administração (`2:8`) | [`82:12529`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=82-12529) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-226 | Integrações | `/administracao/integracoes` | Administrador | RF-341 | 07 Administração (`2:8`) | [`83:11742`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=83-11742) | Quadros: 1280 claro, 1280 escuro, 360 claro. Estados, abas e variantes: vazio | MVP |
| TELA-227 | Nova origem a partir de predefinição | `/administracao/integracoes/entrada/nova` | Administrador | RF-341 | 07 Administração (`2:8`) | [`83:12823`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=83-12823) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-228 | Origem: testar payload | `/administracao/integracoes/entrada/<id>` | Administrador | RF-341 | 07 Administração (`2:8`) | [`83:13367`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=83-13367) | Quadros: 1280 claro, 1280 escuro, 360 claro. Estados, abas e variantes: erro de JSON inválido | MVP |
| TELA-229 | Token exibido uma única vez | `/administracao/integracoes/entrada/<id>` | Administrador | RF-341 | 07 Administração (`2:8`) | [`83:14333`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=83-14333) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-230 | Slack e Teams | `/administracao/integracoes/canais` | Administrador | RF-341 | 07 Administração (`2:8`) | [`85:13497`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=85-13497) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-231 | Webhook de saída | `/administracao/integracoes/saida/<id>` | Administrador | RF-341 | 07 Administração (`2:8`) | [`85:14205`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=85-14205) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro de endereço interno | MVP |
| TELA-232 | Chaves de API | `/administracao/chaves-de-api` | Administrador | RF-342 | 07 Administração (`2:8`) | [`85:15222`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=85-15222) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-233 | Nova chave de API | `/administracao/chaves-de-api/nova` | Administrador | RF-342 | 07 Administração (`2:8`) | [`85:15720`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=85-15720) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: chave exibida uma única vez | MVP |
| TELA-234 | Autenticação | `/administracao/autenticacao` | Administrador | RF-345, RF-346, RF-347 | 07 Administração (`2:8`) | [`86:15118`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=86-15118) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: erro ao desligar e-mail e senha sem SSO testado | MVP |
| TELA-235 | Trilha de auditoria | `/administracao/auditoria` | Administrador; Auditor (leitura) | RF-343 | 07 Administração (`2:8`) | [`86:15985`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=86-15985) | Quadros: 1280 claro, 1536 claro, 360 claro. Estados, abas e variantes: sem resultados; carregando; visão do auditor | MVP |
| TELA-236 | Privacidade e retenção | `/administracao/privacidade-e-retencao` | Administrador; Auditor (leitura) | RF-352 | 07 Administração (`2:8`) | [`86:17843`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=86-17843) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: confirmar anonimização | MVP |
| TELA-237 | Parâmetros gerais | `/administracao/parametros` | Administrador | RF-344 | 07 Administração (`2:8`) | [`88:17022`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=88-17022) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-238 | Modo demonstração | `/administracao/modo-demonstracao` | Administrador | RF-344 | 07 Administração (`2:8`) | [`88:17443`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=88-17443) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: ativo; não permitido na instalação | MVP |
| TELA-239 | Página não encontrada (sem papel de administração) | `/administracao/*` | Agente, Coordenador de grupo, Gestor de mudanças (sem papel de administração) | RF-320 | 07 Administração (`2:8`) | [`88:18108`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=88-18108) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: não se aplica | MVP |
| TELA-240 | Saúde técnica | `/administracao/saude-tecnica` | Administrador; Auditor (leitura) | RF-320, RNF-088 | 07 Administração (`2:8`) | [`88:18328`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=88-18328) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: relógio de SLA atrasado; visão do auditor | MVP |
| TELA-250 | Painéis | `/paineis` | Agente, Coordenador de grupo, Gestor de mudanças, Administrador, Auditor | RF-300, RF-307 | 08 Relatórios (`2:9`) | [`90:72`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=90-72) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: visão do agente | MVP |
| TELA-251 | Painel operacional | `/paineis/operacional` | Coordenador de grupo, Administrador, Auditor; Agente pelo mapa de rotas (variante não desenhada, ver seção 2) | RF-300, RF-301, RF-302, RF-303 | 08 Relatórios (`2:9`) | [`90:489`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=90-489) | Quadros: 1280 claro, 1536 claro, 1280 escuro, 360 claro. Estados, abas e variantes: ver como tabela; vazio; carregando; erro; sem permissão | MVP |
| TELA-252 | Painel do agente | `/paineis/meu-trabalho` | Agente, Coordenador de grupo, Gestor de mudanças | RF-307 | 08 Relatórios (`2:9`) | [`91:2186`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=91-2186) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: vazio | MVP |
| TELA-253 | Exportação CSV | `/paineis/operacional` | Coordenador de grupo, Administrador, Auditor | RF-304 | 08 Relatórios (`2:9`) | [`91:3045`](https://www.figma.com/design/8BWZwPyLpRqwpVbzWirW8K?node-id=91-3045) (diálogo aberto) | Quadros: 1280 claro, 360 claro. Estados, abas e variantes: diálogo aberto; gerando; limite de linhas; limite de frequência | MVP |

Telas com RF de fases diferentes (a tela entra no MVP; só a TELA-018 registra que o elemento de fase seguinte está marcado como tal no quadro):

- TELA-010: RF-019 é Fase 2 (itens favoritos e mais pedidos).
- TELA-018: RF-021 é Fase 2 (Pedir de novo, marcado assim no quadro).
- TELA-021: RF-289 é Fase 2 (avaliação do artigo).
- TELA-108: RF-142 é Fase 2 (aviso de mudança agendada).
- TELA-110: RF-143 é Fase 2 (pauta do comitê de mudanças).
- TELA-112 e TELA-113: RF-431 é Fase 2 (atalhos de teclado).

Nenhuma tela tem só RF de Fase 2 ou Fase 3. Telas sem RF: TELA-032, TELA-033 e TELA-034 (MVP pelo system design) e TELA-035 (folha de padrão).

Contagem por faixa: 32 telas de acesso, portal e sistema (TELA-001 a TELA-036), 15 de atendimento (TELA-100 a TELA-114), 41 de administração (TELA-200 a TELA-240) e 4 de relatórios (TELA-250 a TELA-253).

## 2. Divergências de rota

Cada rota da seção 1 foi comparada, pelo padrão (o número ou o identificador de exemplo pode mudar), com o mapa de rotas de `docs/10-system-design/estrutura-do-repositorio.md` no estado de hoje. As listas de lacunas dos documentos de telas foram lidas, mas não usadas como verdade: várias já foram resolvidas no mapa.

### 2.1 Rota da tela diferente do mapa

| Tela | Rota no documento de telas | O que diz o mapa | O que falta decidir |
| --- | --- | --- | --- |
| TELA-100 Visão geral do agente | `/atendimento`, como página com indicadores e blocos | SD-055: `/atendimento` é a entrada do console e redireciona para a fila padrão da pessoa | Ou o mapa passa a dar a `/atendimento` a página de visão geral, ou a visão geral ganha outra rota e a TELA-100 muda de rota. Decisão do system design com a designer. |
| TELA-034 Manutenção programada | "página estática (resposta 503)" | SD-054 e SD-050: rota `/manutencao`, em `app/(publico)/manutencao/page.tsx`, servida pelo `proxy.ts` quando a instalação está em manutenção | O mapa já decide: a tela é `/manutencao`. Falta só corrigir o documento de telas e o nome do quadro. |

### 2.2 Divergências registradas nos documentos de telas que o mapa atual já resolveu

| Tela | O que o documento de telas diz | Estado no mapa |
| --- | --- | --- |
| TELA-020 Base de conhecimento, lista | Rota proposta, ausente no mapa | SD-053 traz `/portais/central-de-ti/artigos` (lista e busca da base do portal). A seção 1 usa essa rota sem a marca de proposta. |
| TELA-006 Primeiro administrador | O mapa também cita `/primeiro-acesso` | SD-054: `/primeiro-acesso` não existe e responde 404 (RN-545); o primeiro administrador entra por `/aceitar-convite` (ADR 0019). A rota da tela está certa. O mapa traz ainda `/configuracao-inicial`, sem tela (ver 2.4). |
| TELA-016 Confirmação de envio | Sem rota própria; alternativa de redirecionar ao detalhe da REQ | SD-053: estado da tela do carrinho, seguido de redirecionamento ao detalhe da REQ. Os dois caminhos valem juntos. |
| TELA-026 Segurança da conta | A RN-510 cita `/minha-conta/seguranca` | SD-054 e SD-064: a rota é `/meu-perfil/seguranca`, com 301 de `/minha-conta/...`. |
| TELA-031 Sem permissão (403) | Pressupõe uma página comum a todas as rotas | SD-054: acesso negado não tem rota própria; o 403 é renderizado na própria rota pedida. Igual ao desenho. |
| TELA-113 Busca global | O RF cita `/busca?termo=` | SD-056: a rota canônica é `/buscar`, com 301 de `/busca`. A tela já usa `/buscar`. |
| TELA-227 Nova origem a partir de predefinição | `/administracao/integracoes/entrada/nova` sem entrada no mapa | SD-057 traz a rota. |
| TELA-228 e TELA-229 Testar payload e token exibido uma vez | Aba e diálogo de `/administracao/integracoes/entrada/<id>`, sem rota própria | SD-057 confirma (P-049). |
| TELA-230 Slack e Teams | `/administracao/integracoes/canais` sem entrada no mapa | SD-057 traz a rota (P-049). |

### 2.3 Rota igual ao mapa, com divergência de acesso ou de comportamento

| Tela | Divergência |
| --- | --- |
| TELA-251 Painel operacional | O documento de telas diz que o mapa dá a rota a coordenador, administrador e auditor, e o agente vê o estado sem permissão. Hoje o SD-056 dá `/paineis/operacional` também ao agente, só com os próprios grupos (RF-300, RF-303, P-046). A variante do agente foi desenhada na 3B-4a (`115:4030`). |
| TELA-022 e TELA-111 Aprovações | As duas telas usam `/aprovacoes`. No mapa é uma rota só, em `app/(conta)/aprovacoes/`, para qualquer aprovador. A TELA-022 usa o cabeçalho do portal e a TELA-111 usa a navegação lateral do atendimento. Falta registrar no mapa que a moldura muda pelo papel de quem abre, ou separar as rotas. |
| TELA-239 Página não encontrada na administração | A tela responde 404 a quem não é administrador nem auditor, sem dizer que a rota existe (RN-532). O SD-054 diz que acesso negado é 403 na própria rota. A regra RN-532 explica o 404; convém o mapa registrar essa exceção para `/administracao/*`. |
| TELA-112 Criação rápida de incidente | Desenhada como diálogo sobre a tela atual em 1280. O mapa dá a ela rota própria, `/incidentes/registrar-incidente`. Falta definir o que aparece quando a pessoa abre essa rota direto, em 1280. |
| TELA-223 Configuração do kanban | Coerente com o mapa (só administrador). O coordenador configura o quadro do próprio grupo em `/kanban/visoes` (SD-055, RF-351, RN-717, P-049), que não tem tela; o diálogo do coordenador está no escopo da 3B-4a (item 13). |
| TELA-114 Painel de notificações | Sem rota, e o mapa também não tem. Coerente; se a Fase 4 quiser uma página com o histórico completo, falta a rota. |

### 2.4 Rotas de tela do mapa sem TELA

Rotas de página (não API, não redirecionamento) que o mapa traz e que nenhuma tela desenha:

- Portal e conta: `/` (decisão de página inicial, SD-027), `/portais` (lista de portais), `/portais/central-de-ti/minhas-solicitacoes/INC0004512` (incidente na visão do solicitante), `/configuracao-inicial` (assistente do primeiro administrador), `/meu-perfil/integracoes`, `/meu-perfil/vincular-slack`, `/meu-perfil/meus-dados` e `/politica-de-privacidade`.
- Atendimento: `/filas` (lista de filas), `/kanban/visoes` (visões e configuração do coordenador), `/requisicoes/REQ0001024` (requisição na visão do atendente), `/incidentes` (lista), `/incidentes/INC0004512/assumir` (página de confirmação, SD-062), `/problemas` e `/problemas/registrar-problema`, `/mudancas` e `/mudancas/registrar-mudanca`, `/mudancas/configuracao`, `/aprovacoes/APR0003310` e `/conhecimento`, `/conhecimento/escrever-artigo` e `/conhecimento/KB0000150`.
- Administração: `/administracao/grupos/novo`, `/administracao/catalogo/categorias`, `/administracao/modelos-de-tarefas` (lista), `/administracao/categorias`, `/administracao/servicos` e `/administracao/calendarios` (lista). `telas-administracao-e-relatorios.md` registra que estas seguem o padrão de lista e formulário já desenhado.
- Fase 2: `/paineis/gerencial` e `/administracao/configuracao/exportar`.

## 3. RF do MVP com interface e sem tela

Critério: RF marcado MVP em `requisitos-funcionais.md` que nenhum dos três documentos de telas cita na coluna de RF e cuja descrição pede uma tela, um estado de tela ou uma ação da pessoa na interface. Ficam de fora os RF só de backend, de job ou de API (lista em 3.3, para conferência).

Números: dos 218 RF do MVP, 148 têm tela ligada e 70 não têm. Desses 70, 53 pedem interface (29 sem tela que cubra e 24 com provável cobertura por uma tela existente, ainda sem ligação) e 17 são de backend, job ou API.

### 3.1 Sem tela que cubra (29 RF)

| RF | Título | Interface que a descrição pede | Rota do mapa ou lugar provável | Observação |
| --- | --- | --- | --- | --- |
| RF-060 | Cancelamento da REQ em cascata | ação de cancelar a REQ inteira, com motivo e confirmação | `/portais/central-de-ti/minhas-solicitacoes/<numero>` e `/requisicoes/<numero>` | a TELA-018 desenha só o cancelamento por item (RF-059) |
| RF-064 | Pedido em nome de outra pessoa pelo agente | formulário do agente para pedir em nome de outra pessoa | console de atendimento; rota não definida no mapa | nenhuma tela de pedido no console |
| RF-086 | Reabertura pelo solicitante | botões "Não, continua" e "Relatar de novo" no incidente resolvido ou fechado | `/portais/central-de-ti/minhas-solicitacoes/INC0004512` | a visão do incidente pelo solicitante não tem tela |
| RF-089 | Incidente pai propaga resolução aos filhos | opção "enviar também aos filhos" no editor de nota do incidente pai | `/incidentes/<numero>` | a TELA-106 não mostra incidente pai |
| RF-090 | Criar problema a partir de incidentes | ação "Criar problema" no incidente e na seleção da fila | `/incidentes/<numero>` e `/filas/...` | não aparece nas TELA-101 e TELA-106 |
| RF-093 | Cancelamento de incidente | ação de cancelar com motivo e retirada pelo solicitante | `/incidentes/<numero>` e portal | diálogo de motivo citado só como especificação na 3B-2 |
| RF-110 | Registrar problema | formulário de registro de problema | `/problemas/registrar-problema` | rota do mapa sem tela |
| RF-130 | Registrar mudança por tipo | formulário de registro de mudança por tipo | `/mudancas/registrar-mudanca` | rota do mapa sem tela |
| RF-132 | Mudança padrão a partir de modelo pré-aprovado | escolha do modelo de mudança padrão e campos travados | `/mudancas/registrar-mudanca` e `/mudancas/configuracao` | rotas do mapa sem tela |
| RF-135 | Mudança emergencial | envio da mudança emergencial com vínculo ou justificativa | `/mudancas/registrar-mudanca` | a TELA-108 é uma mudança normal |
| RF-141 | Incidente causado por mudança | lista de incidentes causados na mudança e sugestão de causa ao registrar incidente | `/mudancas/<numero>` e `/incidentes/registrar-incidente` | não aparece nas TELA-108 e TELA-112 |
| RF-163 | Tarefa avulsa criada pelo agente | criação de tarefa avulsa com grupo, responsável e posição | abas Tarefas dos detalhes | as abas Tarefas desenhadas não mostram o formulário |
| RF-184 | Menção a colegas | sugestão de pessoas ao digitar `@` no editor | editor de nota | `telas-atendimento.md` registra que não foi desenhada |
| RF-191 | Edição e exclusão de nota | editar e excluir a própria nota, com marca "editada" e "Nota excluída" | linha do tempo dos detalhes | sem estado desenhado |
| RF-221 | Ajuste manual de prioridade | sobrepor a prioridade com motivo e voltar à calculada | detalhes de registro | sem diálogo desenhado |
| RF-233 | Escalonamento manual | ação "Escalar" funcional e hierárquica, com motivo | detalhes de registro | sem diálogo desenhado |
| RF-258 | Fila de envio, reenvio e registro de entrega | marca de canal "com problema" e consulta de entregas pelo administrador | `/administracao/notificacoes/...` | a aba de entregas de notificação ficou de fora na 3B-3b |
| RF-280 | Criar e editar artigo | editor de artigo | `/conhecimento/escrever-artigo` e `/conhecimento/KB0000150` | base de conhecimento interna sem tela |
| RF-281 | Publicar e arquivar artigo | publicar, arquivar e duplicar artigo | `/conhecimento/KB0000150` | idem |
| RF-284 | Erro conhecido ligado a problema | marca de erro conhecido no artigo e selo na lista e no incidente | `/conhecimento/...` e `/incidentes/<numero>` | idem |
| RF-286 | Vincular artigo a registro | vincular artigo a registro, com "usado na resolução" | detalhes de registro e artigo | a aba Vínculos da TELA-106 trata vínculos entre registros |
| RF-287 | Histórico de versões do artigo | comparar e restaurar versões do artigo | `/conhecimento/KB0000150` | idem |
| RF-324 | Estrutura organizacional | cadastro de departamentos, localizações e gestor | administração; rota não definida no mapa | `telas-administracao-e-relatorios.md` diz que segue o padrão de lista e formulário |
| RF-338 | Categorias e serviços (CMDB leve) | cadastro de categorias, serviços e sistemas afetados | `/administracao/categorias` e `/administracao/servicos` | idem |
| RF-382 | Slack: conexão e vínculo de contas | vínculo da conta do Slack pela própria pessoa | `/meu-perfil/integracoes` e `/meu-perfil/vincular-slack` | rotas do mapa sem tela |
| RF-384 | Ações bidirecionais pelo chat: assumir e aprovar | página de confirmação aberta pelos botões do Teams | `/incidentes/<numero>/assumir` e `/aprovacoes/APR0003310` | rotas do mapa sem tela (SD-062) |
| RF-385 | Registro de chamadas de integração | registro das últimas entregas por origem e destino | `/administracao/integracoes/entrada/<id>` | a aba Entregas aparece só como aba não selecionada |
| RF-407 | Nenhuma saída externa real com dados fictícios | caixa de saída interna de demonstração visível ao administrador | `/administracao/modo-demonstracao` | a TELA-238 não a cita |
| RF-428 | Exportar meus dados | baixar os próprios dados em JSON | `/meu-perfil/meus-dados` | rota do mapa sem tela |

### 3.2 Com provável cobertura por tela existente, sem ligação nos documentos (24 RF)

A designer confere se a tela desenha o RF e, se sim, acrescenta a ligação no documento de telas e na coluna RF da seção 1.

| RF | Título | Interface que a descrição pede | Tela que provavelmente cobre |
| --- | --- | --- | --- |
| RF-161 | Condição simples em tarefa do modelo | condição em tarefa do modelo | TELA-213 (componente `EtapaModelo` com variante condicional) |
| RF-165 | Regras de aprovação por item de catálogo | níveis e fontes de aprovação do item | TELA-212 |
| RF-222 | Definições de SLA por tipo, prioridade e nível | definição de SLA | TELA-218 e TELA-219 |
| RF-224 | SLA criado pelo administrador | criar, editar, duplicar e desativar SLA, com pré-visualização | TELA-218 e TELA-219 |
| RF-225 | Seleção do SLA aplicável | o registro mostra a definição de SLA aplicada e o motivo | aba SLA da TELA-106 |
| RF-226 | Calendários de expediente e feriados | calendário com faixas e feriados | TELA-220 |
| RF-228 | Usuário vê o SLA do pedido | data prevista e estado do SLA no portal | TELA-017 e TELA-018 |
| RF-253 | Canal Slack | conexão do Slack e canais por grupo | TELA-230 |
| RF-254 | Canal Microsoft Teams | URL do fluxo do Teams por canal | TELA-230 |
| RF-255 | Regras de notificação configuráveis | regras de notificação | TELA-224 |
| RF-256 | Preferências pessoais de notificação | preferências pessoais de notificação | TELA-025 |
| RF-257 | Modelos de mensagem | modelos de mensagem com pré-visualização | TELA-225 |
| RF-371 | Contas de integração | cadastro da conta de integração | TELA-226 a TELA-228 |
| RF-372 | Webhook de entrada com token por origem | URL da origem e token exibido uma vez | TELA-228 e TELA-229 |
| RF-373 | Mapeador genérico de payload | mapeador e testador de payload | TELA-228 |
| RF-374 | Predefinições Alertmanager e Grafana | predefinições Alertmanager e Grafana | TELA-227 |
| RF-378 | E-mail para ticket | endereços de entrada de e-mail | TELA-226 |
| RF-381 | Webhooks de saída assinados | inscrição de webhook de saída | TELA-231 |
| RF-383 | Teams: cadastro dos canais | cadastro e teste dos canais do Teams | TELA-230 |
| RF-400 | Bloqueio por variável de ambiente | "Indisponível nesta instalação" na seção de demonstração | TELA-238 (estado não permitido na instalação) |
| RF-401 | Ativar e desativar o modo demonstração | ativar e desativar o modo demonstração com confirmação | TELA-238 |
| RF-402 | Carregar lote de dados fictícios | carregar o lote de demonstração | TELA-238 |
| RF-403 | Remover lote completo | remover o lote completo | TELA-238 |
| RF-408 | Contas de demonstração por persona | senhas das contas de apresentação | TELA-238 |

### 3.3 Excluídos por serem de backend, job ou API (17 RF)

| RF | Título | Motivo da exclusão |
| --- | --- | --- |
| RF-012 | Versão do formulário preservada no pedido | gravação das respostas com a versão do formulário (dado) |
| RF-092 | Incidentes criados por integração | processamento da entrada por integração (identificador externo, deduplicação e correlação); a exibição do canal e da origem no incidente fica para a designer conferir |
| RF-230 | Recalcular SLA ao mudar prioridade | recálculo de SLA pelo sistema |
| RF-232 | Escalonamento automático | escalonamento automático por job |
| RF-250 | Catálogo de eventos notificáveis | lista fechada de eventos; a configuração é o RF-255 |
| RF-251 | Canal e-mail | envio de e-mail transacional |
| RF-259 | Ações automáticas fixas dos workflows | ações automáticas dos workflows |
| RF-370 | API REST de entrada | API REST |
| RF-375 | Deduplicação | deduplicação de alertas |
| RF-376 | Correlação | correlação de alertas |
| RF-377 | Auto-resolução | auto-resolução pela origem |
| RF-379 | Threading de respostas por e-mail | threading de e-mail |
| RF-380 | Proteção contra laço e ruído de e-mail | proteção contra laço de e-mail |
| RF-386 | Limite de taxa por origem e por chave | limite de taxa |
| RF-387 | Idempotência na entrada | idempotência da API |
| RF-405 | Instalação dedicada com reset agendado | reset agendado por job |
| RF-406 | Cenários do lote | conteúdo do lote de demonstração (dado) |

## 4. Telas que existem no Figma mas faltam no escopo da 3B-4

Leitura adotada: telas já desenhadas (com quadro registrado nos documentos de telas) que têm pendência conhecida, registrada nos documentos de telas ou levantada neste mapa, e que não constam dos itens das etapas 3B-4a e 3B-4b em `retomada/README.md`. Limite: nada foi conferido no Figma; a lista sai só dos documentos. Os itens já previstos na 3B-4 (TELA-002, TELA-100 na data, TELA-235, TELA-239, TELA-251, escuro de TELA-007, 008, 026 e dos estados novos de 014, 015 e 018, SLA P3, página 07 e diálogo do coordenador) não se repetem aqui. Pendências dos documentos de telas já resolvidas em `00-controle/lacunas-e-premissas.md` (P-042 para a TELA-026, P-047 para a TELA-205 e P-048 para a TELA-212) também ficaram de fora.

| Tela | Pendência fora do escopo da 3B-4 | Origem |
| --- | --- | --- |
| TELA-100 | Rota: a página de visão geral diverge do redirecionamento que o mapa dá a `/atendimento`. A 3B-4a só corrige a data. | Seção 2.1 |
| TELA-034 | Nome do quadro e documento com "página estática" no lugar de `/manutencao`. | Seção 2.1 |
| TELA-022 e TELA-111 | Duas molduras para a mesma rota `/aprovacoes`, sem decisão registrada no mapa. | Seção 2.3 |
| TELA-112 | Falta o desenho da rota aberta direto em 1280 (hoje só diálogo). | Seção 2.3 |
| TELA-106 e o componente `EditorNota` | Menção a colegas (RF-184, MVP) não desenhada. Respostas prontas (RF-192) é Fase 2. | `telas-atendimento.md`, seção 6, item 16 |
| TELA-106 e demais detalhes do atendimento | Diálogos de motivo (espera, rejeição, resolução), menu `Mover para` e lista de atalhos só como especificação, sem quadro. | `telas-atendimento.md`, seção 6, item 17 |
| TELA-222 e TELA-236 | Abas que passam de 328 px em 360 e rolam na horizontal. | `telas-administracao-e-relatorios.md`, seção 7, item 16 |
| TELA-253 | Opções "série diária" e "todos os registros do período" além do que o RF-304 descreve (premissa ainda sem decisão em `lacunas-e-premissas.md`). | `telas-administracao-e-relatorios.md`, seção 7, item 14 |
| TELA-014 e TELA-015 | Os quadros de limite do carrinho usam o texto antigo da RN-070 ("limite de 20 itens"). A P-044 corrigiu a regra para "O carrinho aceita até 20 linhas ou 50 itens. Envie este pedido e comece outro." Os quadros precisam do texto novo. | `telas-portal-acesso-e-sistema.md`, seção 5, lista de lacunas e premissas da 3B-3a, item 7; P-044 |
| Telas da página 06, exceto TELA-101, TELA-102 e TELA-106 | Escuro não conferido por captura. | `telas-atendimento.md`, seção 6, item 12 |
| TELA-212, 213, 218, 219, 220, 224, 225, 226, 227, 228, 229, 230, 231, 238, 017, 018, 025 e 106 | Ligação a RF que a tela provavelmente desenha e o documento não cita. | Seção 3.2 |
| TELA-020 | O documento de telas ainda marca a rota como proposta e ausente no mapa. | Seção 2.2 |
