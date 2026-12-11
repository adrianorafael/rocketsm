# Spec: Telas do portal do solicitante (J-01, primeiro recorte)

| | |
| --- | --- |
| **Spec** | `0015-telas-do-portal` |
| **Status** | autorizado a seguir, revisão pendente (G1, P-050). Não aprovada |
| **Autor** | squad da Fase 5 |
| **Data** | 2026-12-11 |
| **Versão alvo** | 0.14.0 (0.13.0 se a spec 0014 não estiver na base no merge final) |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions, `useActionState`), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, zod 4.6.7, `lucide-react` (dependência nova, ISC), Playwright e axe-core já presentes para o e2e |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004) |

---

## 1. Objetivo

Primeira spec de telas. Leva ao código o portal do solicitante da jornada J-01 (`docs/11-design/prototipos-e-fluxos.md`, seção 4.1): a fundação visual (tokens do `@theme` do handoff, fontes IBM Plex servidas pelo app, tema claro e escuro, foco visível, alvos de 44 px), a moldura do portal e as telas do caminho de compra, sobre o servidor das specs 0003 e 0007. O protótipo HTML (`prototipo-html/`, medido contra o Figma em `docs/11-design/fidelidade-fase-4.md` e `revisao-fidelidade-g4.md`) é a referência visual; os textos são os dos quadros.

Princípio: **a tela é casca, a regra está no servidor**. Toda página com sessão começa por `exigirSessao`; toda gravação chama as Server Actions de `app/_acoes/catalogo.ts` (spec 0007), sem repetir regra; toda leitura passa por um caso de uso e pela camada `lib/dados`, com a RLS da pessoa.

**Recorte.** A J-01 do portal tem dez telas (TELA-010, 013, 014, 015, 016, 017, 018, 022, 038 e 042). Juntas, com todos os estados, 1280 e 360, claro e escuro, não cabem com qualidade numa spec, e a primeira ainda precisa montar a fundação visual e o e2e. Critério do corte: entra o caminho de compra até o acompanhamento em lista, que o servidor já sustenta com leituras simples sob a RLS existente, sem migração. Entram **TELA-010, TELA-013, TELA-014, TELA-015, TELA-016 e TELA-017**. Ficam para a próxima spec de telas do portal (seção 3) **TELA-018, TELA-038, TELA-022 e TELA-042**.

## 2. O que já existe e não se repete

- Sessão e autorização (`lib/sessao.ts`, spec 0003): `exigirSessao`, o 403 por `forbidden()` e o papel lido de `public.minha_autorizacao()`.
- Catálogo, carrinho e envio (spec 0007): `public.portal_por_slug`, `public.formulario_do_item`, `public.disponibilidade_carrinho`, `public.submeter_carrinho`, o carrinho pela Data API com a RLS `carrinhos_proprios` e `itens_carrinho_proprios`, o gatilho de limite (RN-070, P-044) e as Server Actions `acrescentarLinha`, `alterarLinha`, `removerLinha` e `enviarPedido`.
- O formulário dinâmico em duas portas (`lib/dominio/catalogo/formulario.ts` e `privado.validar_respostas`): a tela só desenha a definição e mostra os erros por campo que a ação devolve (`campos`).
- A RLS de leitura de `portais`, `categorias_catalogo`, `itens_catalogo`, `itens_catalogo_portais` (spec 0002) e o atalho 3 de `tarefas_select` (REV-013: o solicitante lê os próprios INC, REQ e RITM pela coluna).
- `proxy.ts`: correlação, nonce de CSP, manutenção e renovação da sessão.
- O mapa de rotas `lib/rotas.ts` (SD-065) e os 301 de `next.config.ts`.

## 3. Fora de escopo

- **Para a próxima spec de telas do portal (número a definir; a 0016 é o restante do servidor da administração, PEND-106):** TELA-018 (detalhe da requisição, com andamento, conversa e "Pedir cancelamento"), TELA-038 (cancelar pedido inteiro, parcial e erro), TELA-022 (aprovações, rejeitar com motivo) e TELA-042 (decidir aprovação pelo chat, só a página de decisão). O link "Abrir REQ..." da TELA-017 e o botão "Acompanhar o pedido" da TELA-016 levam à rota `portal.solicitacao`, que nesta spec responde com a página "em construção" do portal (divergência 9).
- **Escolher outra pessoa como beneficiária** (`SeletorPessoa`, RF-051): `public.buscar_pessoas(termo)` é citada na migração 20261205120900 mas não existe (PEND-120). Nesta spec a linha vai só para a própria pessoa; item que exige outra pessoa mostra o aviso.
- **"Solicitar agora"** (RF-054): o servidor não tem submissão de um item fora do carrinho (spec 0007, seção 2). O botão não aparece (PEND-121).
- **Anexos no formulário**: a variável `anexo` é recusada com `nao_suportado` até o antivírus (spec 0007). A área de anexos não aparece.
- **Avisos do portal, itens e artigos em destaque** (RF-016, RF-017, RF-019): não há tabela de avisos nem marca de destaque no item, e a lista de artigos do portal pertence às telas da base de conhecimento. A TELA-010 mostra boas-vindas, busca, ações rápidas e categorias (PEND-122).
- **Prazo e última atualização pública na TELA-017** (RF-228, "Mensagem" do cartão): a leitura do relógio do pedido e das notas públicas para o solicitante entra com o detalhe da TELA-018 (próxima spec de telas do portal).
- **Visitante** (TELA-011) e portal público sem sessão; busca (TELA-012); "Relatar um problema" (TELA-019 em diante); conhecimento; feed. As rotas `entrar` e `feed` continuam sem tela.
- **Identidade visual por portal** (RF-002, `cor_primaria`): exigiria estilo por portal sob a CSP com nonce (divergência 6).

## 4. Requisitos funcionais

### Fundação

- **RF-T01** Tokens: `app/globals.css` traz o bloco `@theme` do handoff (seção 1.1) sem mudança de valor, mais o tema escuro por `prefers-color-scheme` quando a pessoa não escolheu (preferência `sistema`), e por `data-tema` no `<html>` quando escolheu (cookie `feedsm-tema`, sem dado pessoal). Nenhum valor solto de cor, espaço, raio, texto ou sombra fora do bloco.
- **RF-T02** Fontes IBM Plex Sans e Mono (subconjunto Latin1, OFL) servidas pelo próprio app (`public/fontes`, `@font-face` em `app/globals.css`); marca em `public/marca` e favicon em `app/icon.svg` e `app/apple-icon.png`, copiados de `docs/11-design/marca` (desvio 1).
- **RF-T03** Componentes em `components/ui` (Botao, Campo, Faixa, Etiqueta de estado, Migalhas, Abas por link, Paginacao, EstadoVazio, Esqueleto, Icone) e `components/portal` (cabeçalho e rodapé do portal, cartões de categoria e de item, formulário do item, linha e resumo do carrinho, cartão de solicitação), sem `style` inline.
- **RF-T04** Acessibilidade: "Ir para o conteúdo", foco no `h1` ao trocar de rota, anel de foco em `:focus-visible`, alvos de 44 px, estado em texto e ícone (nunca só cor), erros ligados ao campo por `aria-describedby` e anunciados.

### Telas

- **RF-T05** TELA-010 Início do portal (`portal`, `/portais/[portal]`): boas-vindas com o primeiro nome da pessoa, a ação rápida "Pedir um serviço" e as categorias do portal com a contagem de serviços visíveis.
- **RF-T06** TELA-013 Catálogo por categoria (`portal.categoria`, `/portais/[portal]/catalogo/[categoria]`): migalhas, título, descrição, contagem e os cartões dos itens visíveis com prazo previsto e marca de aprovação; estados carregando, vazio e erro.
- **RF-T07** TELA-014 Item do catálogo (`portal.item`, `/portais/[portal]/itens/[item]`): descrição, formulário gerado da definição vigente (texto, texto longo, número, data, data e hora, escolha única, escolha múltipla, sim ou não, e-mail; usuário, grupo e anexo ficam com aviso), condições de exibição avaliadas no navegador pela mesma porta do domínio, "Sobre este serviço" (prazo e quem recebe) e "Adicionar ao carrinho" pela ação `acrescentarLinha`. Estado de erro de validação com a faixa "Faltam n informações..." e o erro em cada campo, como devolvido pelo servidor. Item fora do alcance ou inexistente: 404.
- **RF-T08** TELA-015 Carrinho (`portal.carrinho`, `/portais/[portal]/carrinho`): linhas com o serviço, para quem, o resumo das respostas, prazo e marca de aprovação; "Remover" pela ação `removerLinha`; linha indisponível (`disponibilidade_carrinho`) com o aviso e fora do envio; faixa do limite (20 linhas ou 50 itens, P-044); resumo do pedido; comentário opcional (até 1.000 caracteres); "Enviar pedido" pela ação `enviarPedido` com chave de idempotência gerada no servidor por carrinho exibido; estados vazio, enviando (`aria-busy`), erro de envio (faixa crítica e a linha marcada).
- **RF-T09** TELA-016 Confirmação de envio: estado do carrinho depois do envio, com o número da REQ, os RITM criados e o próximo passo de cada um, e os botões "Acompanhar o pedido" e "Voltar ao início" (SD-053).
- **RF-T10** TELA-017 Minhas solicitações (`portal.solicitacoes`, `/portais/[portal]/minhas-solicitacoes`): REQ e INC em que a pessoa é solicitante e RITM de que é beneficiária (RF-015), abas Abertas, Concluídas e Todas com contagem, estado em etiqueta, resumo dos itens da REQ por estado, paginação de 20 e estados carregando, vazio e erro. Nunca SCTASK, nota privada, grupo interno nem SLA de tarefa.
- **RF-T11** Moldura do portal em `app/(publico)/portais/[portal]/layout.tsx`: cabeçalho com marca, navegação (Catálogo, Minhas solicitações), carrinho com a contagem de linhas, as iniciais da pessoa, e rodapé (busca, Conhecimento, sino e menu do perfil: desvio 2). Abaixo de 768 px, menu em gaveta pelo elemento `<details>` (sem script próprio).
- **RF-T12** Erros e vazios das rotas: `loading.tsx` (esqueleto), `error.tsx` (mensagem com o `digest` do Next e "Tentar de novo") e `not-found.tsx` no segmento do portal e na raiz (desvios 3 e 4).

### Leitura (sem migração)

- **RF-T13** `lib/dados/portal.ts` e `lib/casos-de-uso/portal/`: categorias ativas do portal com a contagem de itens visíveis; categoria e itens dela no portal; nomes dos itens das linhas do carrinho; minhas solicitações com filtro, contagem e página; o nome da pessoa. Tudo pela Data API com a RLS da sessão, com esquema Zod estrito.

### Segurança

- **RF-T14** CSP passa a bloquear (`Content-Security-Policy`) em produção, com o nonce por requisição; Report-Only só no `next dev` (que precisa de `'unsafe-eval'` e de estilo inline do Next). O `frame-ancestors 'none'` continua também em `next.config.ts` (PEND-022, divergência 5).

## 5. Requisitos não funcionais

- Renderização dinâmica (nonce): `app/layout.tsx` já chama `await connection()`.
- Nenhum JavaScript próprio fora dos componentes cliente do formulário do item, do envio do carrinho e do foco na troca de rota.
- Nenhum `style=""` em componente: a CSP de estilo é `'self' 'nonce-...'` e atributo de estilo não leva nonce.
- 360 px sem rolagem lateral; 1280 px como no protótipo.
- `prefers-reduced-motion`: sem animação além da opacidade.

## 6. Modelo de dados

Nenhuma migração. Leituras novas sobre tabelas existentes, sob a RLS da sessão:

| Leitura | Tabela e colunas | Política |
| --- | --- | --- |
| Categorias e contagem | `categorias_catalogo (id, nome, descricao, icone, ordem)` e `itens_catalogo_portais (item_catalogo_id)` com `itens_catalogo!inner(id, categoria_id, publicado)` | `categorias_catalogo_select`, `itens_catalogo_portais_select`, `itens_catalogo_select` |
| Itens da categoria | `itens_catalogo (id, nome, descricao_curta)` com `itens_catalogo_portais!inner(portal_id)`; prazo e aprovação de `formulario_do_item` não entram na lista (divergência 7) | idem |
| Carrinho | `itens_carrinho` com `itens_catalogo(nome, por_pessoa)` e `respostas` | `itens_carrinho_proprios` |
| Minhas solicitações | `tarefas (id, numero, tipo, estado, titulo, criado_em, atualizado_em, pai_id)`, `itens_requisicao (id, beneficiario_id)` | `tarefas_select` (atalho 3 e `pode_ver_tarefa`), `itens_requisicao_select` |
| Nome da pessoa | `perfis (nome, nome_exibicao)` | `perfis_select` (o próprio) |

## 7. Telas e rotas

| Tela | Rota (nome em `lib/rotas.ts`) | Arquivo |
| --- | --- | --- |
| TELA-010 | `portal` `/portais/[portal]` | `app/(publico)/portais/[portal]/page.tsx` |
| TELA-013 | `portal.categoria` `/portais/[portal]/catalogo/[categoria]` | `app/(publico)/portais/[portal]/catalogo/[categoria]/page.tsx` |
| TELA-014 | `portal.item` `/portais/[portal]/itens/[item]` | `app/(publico)/portais/[portal]/itens/[item]/page.tsx` |
| TELA-015 e TELA-016 | `portal.carrinho` `/portais/[portal]/carrinho` | `app/(publico)/portais/[portal]/(solicitante)/carrinho/page.tsx` |
| TELA-017 | `portal.solicitacoes` `/portais/[portal]/minhas-solicitacoes` | `app/(publico)/portais/[portal]/(solicitante)/minhas-solicitacoes/page.tsx` |
| (próxima) | `portal.solicitacao` `/portais/[portal]/minhas-solicitacoes/[numero]` | página "em construção" do portal |
| (TELA-012) | `portal.buscar` `/portais/[portal]/buscar` | em `ROTAS_SEM_TELA` |

## 8. Regras de negócio e divergências

1. **Item e categoria por id.** O mapa de rotas usa slug (`itens/acesso-ao-erp`, `catalogo/acessos-e-identidade`), mas `itens_catalogo` e `categorias_catalogo` não têm coluna de slug. Nesta spec o segmento é o id numérico; o slug exige migração e entra com os editores do catálogo (PEND-123). Proposta P-180.
2. **Portal exige sessão nesta spec.** As páginas do portal estão em `(publico)` como no `estrutura-do-repositorio.md`, mas chamam `exigirSessao`: o visitante (TELA-011) e o portal público ficam para depois. Sem sessão, a pessoa vai para `entrar`, que ainda não tem tela. Proposta P-181.
3. **Só para mim.** Sem `buscar_pessoas`, a linha do carrinho vai para a própria pessoa. Item que não aceita a própria pessoa (`aceita_outra_pessoa` sem a pessoa no público) recebe a recusa do servidor como erro de envio. Proposta P-182 e PEND-120.
4. **Sem "Solicitar agora"** (RF-054) e sem anexos: o servidor não tem a submissão avulsa nem o antivírus. Proposta P-183 e PEND-121.
5. **CSP bloqueando.** A spec 0001 deixou a troca para "depois da primeira tela navegada no preview". Esta é a primeira tela; a troca vem agora com prova automática (e2e conta zero `securitypolicyviolation` em cada página, com o cabeçalho que bloqueia), e o preview na Vercel fica a verificar. Em `next dev`, a política segue em Report-Only. Proposta P-184 e ADR 0040.
6. **Sem cor por portal.** `cor_primaria` exigiria um `<style>` com nonce por portal e a conferência de contraste (RF-335, RF-336). A moldura usa a marca do FeedSM. Proposta P-185.
7. **Prazo e aprovação nos cartões da TELA-013 e da TELA-010.** O prazo típico e a marca de aprovação vêm de `formulario_do_item`, uma chamada por item. Nos cartões da lista nesta spec ficam só nome e descrição curta; o prazo e a aprovação aparecem no item (TELA-014) e no carrinho. Uma RPC de lista com prazo entra com os editores do catálogo (PEND-124). Proposta P-186.
8. **Confirmação como estado do carrinho.** SD-053: depois do envio, a mesma rota mostra a TELA-016 a partir do estado da ação (não há rota própria). Recarregar a página volta ao carrinho (vazio).
9. **Destino "em construção".** O detalhe da REQ (TELA-018) é da próxima spec de telas do portal. A rota `portal.solicitacao` existe para os links não quebrarem e responde com o estado vazio "Esta página chega na próxima versão." no lugar do detalhe. Proposta P-187.
10. **Chave de idempotência do envio.** Gerada no servidor (`crypto.randomUUID()`) a cada renderização do carrinho e enviada como campo oculto: dois cliques no mesmo carrinho exibido mandam a mesma chave e o banco devolve o mesmo pedido (RF-C14).
11. **Tema.** Preferência `sistema` segue o sistema por CSS; `claro` e `escuro` vêm de um cookie lido no layout. A tela de preferências que grava o cookie é de outra spec; sem o cookie vale o sistema.

## 9. Segurança

- Toda página com sessão chama `exigirSessao` antes de ler qualquer dado; as leituras usam o cliente da pessoa (publishable key), nunca a secret.
- Nenhum dado de outra pessoa na tela: os nomes dos beneficiários vêm do próprio perfil (só a pessoa), e as solicitações, da RLS.
- Mensagens de erro são as do domínio; nenhuma mensagem do banco chega à tela (CTRL-045).
- CSP que bloqueia, com nonce, sem `unsafe-inline` em produção (RF-T14); fontes e imagens do próprio app.
- Formulários: Server Actions com a conferência de Origin do Next (CTRL-023).

## 10. Critérios de aceite

- **Dado** Carla com sessão no portal `central-de-ti`, **Quando** abre `/portais/central-de-ti`, **Então** vê "Olá, Carla. Como podemos ajudar?" e as categorias com a contagem de serviços.
- **Dado** a categoria Acessos e identidade, **Quando** Carla abre a página dela, **Então** vê os itens visíveis, e "Nenhum serviço nesta categoria" quando não há.
- **Dado** o item Acesso ao ERP Financeiro, **Quando** Carla envia o formulário sem centro de custo e sem justificativa, **Então** a página mostra "Faltam 2 informações para enviar o pedido: centro de custo e justificativa. Os campos estão marcados abaixo." e o erro em cada campo, ligado por `aria-describedby`.
- **Dado** o formulário completo, **Quando** Carla clica em "Adicionar ao carrinho", **Então** a linha entra no carrinho e o contador do cabeçalho muda.
- **Dado** o carrinho com uma linha indisponível, **Quando** Carla abre o carrinho, **Então** vê a linha com "Indisponível" e o botão "Enviar 2 serviços".
- **Dado** o carrinho válido, **Quando** Carla envia, **Então** vê "Pedido REQ... enviado" com os RITM e "Acompanhar o pedido".
- **Dado** Carla com REQ aberta, **Quando** abre "Minhas solicitações", **Então** vê a aba Abertas com a contagem e o cartão da REQ com o resumo dos itens.
- **Dado** qualquer página nova em 1280 e 360, claro e escuro, **Quando** o axe-core roda, **Então** não há violação; todo alvo clicável tem ao menos 44 px; não há rolagem lateral a 360; e o navegador não registra violação de CSP.

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-T01 | Bloco de tema igual ao do handoff; tema escuro por sistema igual ao de `data-tema` | Unitário | `tests/unit/telas-tema.test.ts` |
| CT-T02 | Nenhum `style=` nem cor hexadecimal solta em `app/` e `components/` | Unitário | `tests/unit/telas-tema.test.ts` |
| CT-T03 | Leituras do portal: formato, filtros, contagem, tradução de erro | Unitário | `tests/unit/portal-dados.test.ts` |
| CT-T04 | Casos de uso do portal com o cliente simulado (sem sessão não lê; entradas inválidas) | Unitário | `tests/unit/portal-dados.test.ts` |
| CT-T05 | Apresentação pura: estados em texto, resumo do carrinho, resumo dos itens da REQ, faixa de faltas, primeiro nome | Unitário | `tests/unit/portal-apresentacao.test.ts` |
| CT-T06 | CSP: cabeçalho que bloqueia em produção, Report-Only em desenvolvimento | Unitário | `tests/unit/proxy.test.ts` |
| CT-T07 | Rotas novas com pasta e `ROTAS_SEM_TELA` coerente | Unitário | `tests/unit/rotas.test.ts` (CT-030) |
| CT-T08 | Caminho feliz da J-01 até "Minhas solicitações", com erro de validação, linha indisponível e erro de envio, contra `next build && next start` com um Supabase falso (JWKS, PostgREST mínimo); axe-core, alvos de 44 px, rolagem lateral e violações de CSP em cada página, 1280 e 360, claro e escuro; capturas | E2E | `tests/e2e/portal.e2e.mjs` |
| CT-T09 | O mesmo caminho num projeto Supabase real (PostgREST, RLS e `getClaims` reais) | Integração (QA) | a verificar |

Sem teste unitário de componente: o projeto não tem `jsdom` nem `happy-dom`, e o e2e cobre a renderização no navegador real.

## 12. Impacto na documentação e no release

- Versão 0.14.0 (ou 0.13.0, seção de cabeçalho) no `package.json`, no `package-lock.json` e no CHANGELOG.
- `README.md` (como rodar o e2e), `AGENTS.md` (armadilhas de tela), `docs/manutencao.md` (e2e e CSP).
- `docs/00-controle` (premissas a partir de P-180, ADR 0040 proposta, pendências a partir de PEND-120, matriz): texto proposto no relatório, sem edição.

## 13. Evidências

- `npm run lint`, `npm run typecheck`, `npm test` (inclui CT-T01 a CT-T07), `npm run test:cobertura` (domínio do portal a 100%) e `npm run build` com as variáveis fictícias da CI.
- `npm run test:e2e` (CT-T08): 378 verificações, nenhuma falha, nas quatro variantes (1280 e 360, claro e escuro). Capturas de cada tela e estado, inclusive carregando, erro e não encontrado, gravadas na pasta de `E2E_CAPTURAS`.
- Correção da revisão das telas (PEND-160 a PEND-166): `npm run test:e2e` com as verificações novas, o foco no `h1` depois de cada troca de rota pelo cliente (início para categoria, categoria para item, item para carrinho, confirmação para Minhas solicitações, lista para o pedido, menu para Minhas solicitações, marca para o início, e depois do carregando de Minhas solicitações), os estados com quadro, o rodapé, a política sem sessão, as saídas do 404 e do erro e as diferenças baixas, cada página com axe, alvos de 44 px, rolagem lateral e CSP. 591 verificações, nenhuma falha, depois do merge da 0016. Com o `foco-no-titulo.tsx` antigo e o resto igual, o mesmo e2e dá 18 falhas: nas quatro variantes, início para categoria, categoria para item, marca para o início e Minhas solicitações depois do carregando, e a 360 px a gaveta que não fecha. O menu para Minhas solicitações sem atraso passou também com o componente antigo (a resposta chega antes do esqueleto); o caso com o esqueleto é o do carregando.
- `npm run scan`, `npm run db:ensaio`, `npm run db:ensaio:regressao` e `npm audit --omit=dev --audit-level=critical` sem mudança de resultado (esta spec não tem migração).

## 14. Questões em aberto

1. O recorte (seis telas nesta spec, quatro na próxima) serve?
2. Aceitar as divergências 1 a 11 (P-180 a P-187 propostas)?
3. Aceitar a ADR 0040 proposta (CSP bloqueando com nonce em produção, sem estilo inline em componente, tema sem script)?
4. Ler "não tocar nos arquivos da 0014" como "não mexer nos módulos de notificação e integração; arquivos novos em `lib/dados` e `lib/casos-de-uso` e um bloco em `lib/dados/index.ts` podem"?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | autorizado a seguir, revisão pendente (G1, P-050) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

1. **Fontes por `@font-face`, não `next/font/local`.** O `next/font` grava um `<style>` sem nonce e a CSP de estilo o recusa; os arquivos woff2 ficam em `public/fontes` com a licença OFL, e o `@font-face` em `app/globals.css` usa `font-display: swap`.
2. **Moldura reduzida.** Busca, "Conhecimento", sino e menu do perfil não aparecem: as telas deles não existem (TELA-012, 030, 038). O avatar mostra as iniciais sem menu. A ação rápida "Relatar um problema" sai do início (TELA-022 fica na próxima spec de telas do portal); as rotas `portal.buscar`, `portal.relatar-problema` e `portal.artigos` não foram criadas (CT-030 exige pasta para toda rota).
3. **Erro mostra `error.digest`, não o id de correlação.** O componente de erro do Next só recebe o `digest`, que liga a página ao log do servidor.
4. **Erro e 404 também na raiz.** O `error.tsx` de um segmento não pega o erro do layout do mesmo segmento, e o `notFound()` do layout do portal sobe para a raiz. Sem `app/error.tsx` e `app/not-found.tsx`, o Next mostra as páginas padrão, com estilo inline que a CSP recusa (o e2e acusou). As duas páginas da raiz não têm a moldura do portal.
5. **404 de item com segmento inválido sai com status 200.** O `notFound()` da página roda depois do início do streaming (`loading.tsx`); o Next mantém 200 e acrescenta `noindex` (`dist/docs/app/api-reference/file-conventions/not-found.md`). Portal inexistente continua 404, porque falha no layout, antes do streaming.
6. **Comentário com 1.000 caracteres na tela**, como o quadro; o servidor aceita 2.000 (spec 0007).
7. **Sem a marca "Exige aprovação" nos cartões e na linha do carrinho** e sem a linha "N itens passam por aprovação" no resumo: nenhuma leitura de hoje diz se o item exige aprovação (PEND-124).
8. **Sem "Esvaziar carrinho"**: a ação não existe na spec 0007; a pessoa remove linha por linha.
9. **Lista de Minhas solicitações com teto de 500 linhas por fonte**, filtrada e paginada em memória (`TETO_DA_LISTA`); acima disso mostra as mais recentes (PEND-125).
10. **Slug antigo redireciona para o início do portal novo**, não para a mesma subpágina: `portal_por_slug` devolve só o slug.
11. **Tema pelo cookie `feedsm-tema` sem tela para gravá-lo**: sem cookie vale o sistema; a escolha fica com a tela de perfil.
12. **Textos sem quadro no Figma.** Escritos aqui no tom do protótipo e revistos pela Designer (`docs/11-design/revisao-telas-0015.md`, seção 4; PEND-126 fechada). Ficam, sem quadro: "Nenhum serviço disponível neste portal" e o apoio; "Não foi possível carregar esta página" e "Tente de novo em instantes..." como erro genérico; "Esta página não existe ou não está disponível para você."; "Para quem é o pedido" e "Para você, <nome>" (o quadro usa o `SeletorPessoa`, PEND-120); "Este campo ainda não pode ser preenchido pelo portal..." (usuário, grupo e anexo); "Este pedido gera 1 item, para você."; "Item fora do catálogo"; a confirmação com o serviço que ficou no carrinho (desvio 19); a página provisória do pedido. Passaram ao texto do quadro (desvio 15): carrinho vazio (39:5696), Minhas solicitações vazia, com erro e carregando (44:4326, 44:4465, 44:4190) e categoria vazia e com erro (56:9174, 56:9322). Saiu "Pedir para outra pessoa chega numa próxima versão do portal.". O critério de aceite da categoria vazia (seção 10) lê-se agora com o texto do quadro, "Nenhum serviço desta categoria está disponível para você".
13. **Casos de teste.** O e2e é o CT-T08; o CT-T07 é o CT-030 de `tests/unit/rotas.test.ts` com as rotas novas. A mensagem do commit do e2e cita "CT-T07 e CT-T08" por engano.

14. **Foco no `h1` espera o conteúdo** (PEND-160, RF-T04). O `FocoNoTitulo` observava a troca do caminho, e nas rotas com `loading.tsx` a tela nesse instante é o esqueleto. Agora, se não há título pronto, um `MutationObserver` em `#conteudo` espera o `h1` fora de `[data-esqueleto]` (marca do `Esqueleto`), por até 15 s. O título que o `loading.tsx` de Minhas solicitações desenha fica dentro do esqueleto e não recebe o foco. O Next 16.5 não move o foco na navegação (`dist/docs/app/guides/upgrading/version-16.md`). Na mesma troca, a gaveta do menu (`details.menu-portal`) fecha: o layout a mantém montada e aberta entre as páginas.
15. **Estados com quadro** (PEND-161). Carrinho vazio mantém o título "Carrinho" e o vazio vira `h2`, como o quadro. Minhas solicitações passa para o grupo `minhas-solicitacoes/(lista)/`, com `loading.tsx` (título fixo, cartões e "Carregando as suas solicitações." visível) e `error.tsx` (título fixo, erro no lugar da lista, sem as abas, cuja contagem é a leitura que falhou); o grupo evita que os dois valham para o pedido (`[numero]`). A categoria ganha `error.tsx` próprio: como a categoria e os itens vêm da mesma leitura, o título da página com erro é o do erro, não o nome da categoria, e a migalha volta ao catálogo. O código do Next (`digest`) desses dois erros fica no log, não na tela (o quadro não o mostra). "Relate o que você precisa" do vazio da categoria é texto do quadro e aponta para a TELA-019, que ainda não existe (desvio 2). Os outros esqueletos continuam com "Carregando" só para o leitor de tela: só o quadro 44:4190 tem texto (achado 13).
16. **`/` reduzida** (PEND-164, SD-027). O 404 e o erro da raiz ganham "Ir para o início", que leva a `/`. A página nova exige sessão e redireciona para o portal ativo padrão que a pessoa alcança, ou o primeiro por nome (`lerPortalDeEntrada`, Data API sob `portais_select`); sem portal, mostra "Nenhum portal disponível para você" (texto sem quadro). Sem sessão vai para `entrar`, como o portal (P-181); como `entrar` ainda não tem tela, quem chega sem sessão ao 404, ao erro ou à política e segue "Ir para o início" cai no 404 de novo, até a tela de entrada existir. Página inicial escolhida (RF-424), feed e portal público para o visitante ficam com as telas deles. O erro de dentro do portal continua sem a saída, porque tem a moldura. O vazio de `/` (pessoa sem portal) não passa pelo e2e: o Supabase falso sempre devolve um portal.
17. **Política de privacidade** (PEND-162, RNF-046). Rota `politica-de-privacidade` sem sessão e sem banco, com texto MÍNIMO E PROVISÓRIO marcado na própria tela, até a tela de textos legais da administração (RF-433) e uma leitura sem sessão do texto e do contato do encarregado existirem (a verificar com a Designer e o DPO). Sem quadro próprio. O rodapé mostra o nome do portal e o link; o nome da empresa do quadro ("Central de TI, Aurora Alimentos") não tem leitura hoje. A 360 px o rodapé fica em linha, como o quadro.
18. **Erro de envio do carrinho** (PEND-163). Sem "Editar respostas" (RF-053 parcial), a faixa diz "O pedido não foi enviado e nada foi criado. Remova a linha marcada e peça o serviço de novo pelo catálogo.", a linha marcada diz "As respostas desta linha não foram aceitas. Remova a linha e peça o serviço de novo." e ganha "Pedir de novo", que abre o item. Só a recusa de formulário de `submeter_carrinho` marca uma linha (`lib/dados/catalogo.ts`), então o texto da linha não esconde outra causa. Textos sem quadro, para a Designer: estes dois, "Pedir de novo", "Fechar o aviso" (X da faixa do formulário), a migalha "Serviços da categoria" do erro da TELA-013, "Nenhum portal disponível para você" e o texto provisório da política.
19. **Confirmação** (PEND-165 e PEND-166). "Acompanhar o pedido" leva a Minhas solicitações até a TELA-018; a página provisória continua no "Abrir REQ..." da lista (divergência 9). Sem "Enviamos uma cópia para" e o e-mail (a ação não diz se a cópia saiu) e "Depois disso" com um dos três pontos do quadro (os outros falam de beneficiários e do feed, que esta spec não tem). A faixa do que ficou no carrinho concorda com o número ("por estarem indisponíveis").
20. **Diferenças baixas** (PEND-166). Corrigidas: migalha do item com a categoria do portal (`lerCategoriaDoItem`; a 360 px a volta é a categoria; sem categoria ativa, "Catálogo"); faixa de erro do formulário acima do formulário e do "Sobre este serviço", com o X que a fecha e devolve o foco ao primeiro campo marcado; fecho da linha indisponível na concordância do que sobra ("O outro serviço segue normalmente."); subtítulo do início "Peça um serviço do catálogo.". Declaradas: o aviso de campo não suportado continua "em parte" (com campo obrigatório de usuário, grupo ou anexo a pessoa não consegue enviar; o item segue visível); o cartão "Pedir um serviço" continua no início sem categorias (sugestão da seção 4 não aplicada); a linha indisponível sem "Ele saiu do catálogo em <data>" (`disponibilidade_carrinho` não devolve a data) e com o texto do domínio ("Remova do carrinho."); Minhas solicitações a 360 px com a paginação, não "Carregar mais".

## Rastreabilidade com os requisitos de produto

Liga os requisitos locais desta spec aos RF de `docs/02-requisitos/requisitos-funcionais.md`, só os do MVP. Um RF de produto por linha; `scripts/docs/gerar-matriz-de-rastreabilidade.py` lê só as colunas "RF de produto" e "Cobertura".

| Requisito local | RF de produto | Cobertura | Observação |
| --- | --- | --- | --- |
| RF-T05, RF-T11 | RF-001 | parcial | Portal por caminho com a moldura; a lista de portais e o portal padrão em `/` ficam pendentes. |
| RF-T05, RF-T06 | RF-005 | parcial | Categorias com contagem e itens por categoria; subcategoria não existe no modelo. |
| RF-T06, RF-T07 | RF-006 | parcial | O item fora do alcance é 404; o aviso de item visível mas não solicitável aparece no item. |
| RF-T07 | RF-008 | parcial | Página do item com formulário, prazo e "Sobre este serviço"; artigos relacionados e "Solicitar agora" pendentes. |
| RF-T07 | RF-009 | parcial | Tipos desenhados; usuário, grupo e anexo com aviso. |
| RF-T07 | RF-010 | total | Condições de exibição no navegador pela porta do domínio e reavaliadas no servidor (spec 0007). |
| RF-T07 | RF-011 | parcial | Erros por campo da ação; anexo e dado cifrado como na spec 0007. |
| RF-T10 | RF-015 | parcial | Lista, filtros e estado; prazo e última atualização pública na próxima spec de telas do portal. |
| RF-T05 | RF-016 | parcial | Boas-vindas e categorias; busca na TELA-012; avisos e destaques pendentes (PEND-122). |
| RF-T07, RF-T08 | RF-050 | total | Adicionar ao carrinho pela ação da spec 0007, contador no cabeçalho, carrinho por portal. A expiração em 30 dias segue com o job (spec 0007). |
| RF-T08 | RF-051 | parcial | Beneficiário por linha só a própria pessoa (PEND-120). |
| RF-T08 | RF-052 | parcial | Um RITM por beneficiário e limites com a faixa; vários beneficiários esperam a PEND-120. |
| RF-T08 | RF-053 | parcial | Remover linha; editar respostas e duplicar na próxima spec de telas do portal. |
| RF-T08, RF-T09 | RF-055 | total | Envio atômico com chave de idempotência, linha indisponível fora do envio, erro de envio com a linha marcada, confirmação. |
| RF-T09 | RF-056 | parcial | Estado de cada RITM na confirmação; a derivação é da spec 0002. |
| RF-T09, RF-T10 | RF-061 | parcial | Resumo dos itens da REQ na lista; a visão consolidada é a TELA-018 (próxima spec de telas do portal). |
