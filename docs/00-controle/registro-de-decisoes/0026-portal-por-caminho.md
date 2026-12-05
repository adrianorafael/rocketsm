# 0026. Cada portal é resolvido por caminho /portais/<slug>, não por subdomínio

| | |
| --- | --- |
| **Status** | Aceita |
| **Data** | 2026-12-05 |
| **Quem decidiu** | Squad com autorização do Product Owner para seguir (G2) |
| **Relacionada a** | D-010, D-022, P-007, skill R15, tabela `portais`, `10-system-design/visao-de-arquitetura.md` (SD-026 a SD-028), `10-system-design/estrutura-do-repositorio.md` (SD-053, SD-064) |

## Contexto

Uma instalação pode ter vários portais (D-010), cada um com catálogo, público e identidade visual próprios, e o portal é o diferencial comercial. É preciso decidir como a URL identifica o portal: por caminho dentro do domínio da instalação (`servicos.metalpar.com.br/portais/rh`) ou por subdomínio (`rh.servicos.metalpar.com.br`). Os documentos da Fase 1 usavam `/portais/<slug>` (requisitos funcionais e painel de administração) e, em alguns pontos, `/portal/<slug>` (regras de catálogo e carrinho).

## Decisão

O portal é resolvido pelo primeiro segmento depois de `/portais/`, igual a `portais.slug`. A coleção fica no plural, conforme a convenção 6 da R15 (coleção no plural, item como coleção mais identificador) e a maioria das citações da Fase 1; `/portal/<slug>` responde 301 para `/portais/<slug>`. Carrinho, abertura de incidente e acompanhamento das solicitações ficam sob o portal (`/portais/<slug>/carrinho`, `/portais/<slug>/minhas-solicitacoes`), porque o carrinho é por pessoa e por portal no modelo de dados. A raiz `/` leva ao portal padrão (`portais.padrao`) ou à página inicial escolhida pela pessoa. Domínio próprio por portal fica para a Fase 3, por regravação para o mesmo caminho.

## Alternativas consideradas

| Alternativa | A favor | Contra | Por que não |
| --- | --- | --- | --- |
| Subdomínio por portal | Endereço próprio por portal; separação percebida | Registro DNS e certificado por portal (ou curinga) com o TI do cliente; cookie de sessão entre subdomínios; várias origens para CSP e para a conferência de origem das Server Actions; o administrador não cria portal sozinho | Custo operacional a cada portal novo e superfície de configuração maior, contra D-024 |
| Domínio próprio por portal desde o MVP | Marca máxima | Tudo do subdomínio, mais domínio cadastrado na Vercel por portal | Fase 3, se houver demanda |
| Portal por query string (`/?portal=rh`) | Nenhuma pasta nova | Navegação por query string, proibida pela R15 | Viola a skill |
| `/portal/<slug>` no singular | Lê como "o portal RH" | Diverge da convenção de coleção da R15 e da maioria das citações | Plural prevalece, com 301 do singular |

## Consequências

- **Melhora:** criar portal é só cadastro no painel; uma sessão, uma origem, uma CSP; links da Fase 1 continuam válidos.
- **Custa:** o endereço do portal leva o prefixo `/portais/`; a marca do portal depende de logotipo, cores e textos, não do domínio.
- **Passa a ser obrigatório:** slug validado pelo `check` de `portais.slug`; 404 real para portal inexistente, inativo ou fora do público da pessoa; redirecionamento 301 ao renomear slug (tabela de slugs antigos a acrescentar ao modelo); teste de acesso anônimo por portal (CTRL-027).
