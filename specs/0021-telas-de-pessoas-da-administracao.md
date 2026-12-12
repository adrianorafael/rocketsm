# Spec: Telas de pessoas da administração (primeira leva da administração)

| | |
| --- | --- |
| **Spec** | `0021-telas-de-pessoas-da-administracao` |
| **Status** | aguardando aprovação (G1). Não aprovada; nenhum código antes do portão |
| **Autor** | squad da Fase 5 (analista e arquiteto) |
| **Data** | 2026-12-12 |
| **Versão alvo** | 0.20.0 |
| **Stack** | Next.js 16.5.0 (App Router, Server Components, Server Actions), React 19.3.1, Tailwind 4.3.5, @supabase/ssr 0.12.7, @supabase/supabase-js 2.120.0, zod 4.6.7. Nenhuma dependência nova |
| **Nível de segurança** | N3 (P-001) |
| **Squad (R19)** | os oito papéis, mais o revisor humano (D-008, risco aceito R-004). A Designer confere as divergências da seção 8 antes do código (PEND-270 e PEND-271 propostas) |

---

## 1. Objetivo

Primeira spec de telas da área `/administracao`, no modelo das specs 0015, 0018 e 0019 e dos pareceres delas (`docs/11-design/revisao-telas-0015.md`, `revisao-telas-0018.md` e `revisao-telas-0019.md`). Leva ao código a administração de pessoas, que o servidor das specs 0011, 0012 e 0019 já sustenta sem tela (PEND-071 e PEND-231):

1. **A moldura da administração**, reduzida ao que existe (seção 8, divergência 1): navegação lateral recolhida, subnavegação e o 404 da RN-532.
2. **TELA-202 Usuários** (`/administracao/usuarios`): lista com busca, filtros, paginação e os estados sem resultados, carregando e erro.
3. **TELA-203 Usuário** (`/administracao/usuarios/<id>`): dados, papéis, grupos e o cartão "Acesso e sessões" com encerrar sessões, redefinir o segundo fator, desativar e, como divergência à espera da Designer, desbloquear o segundo fator (PEND-231).
4. **TELA-204 Convidar usuário** (`/administracao/usuarios/convidar`), com o erro de e-mail repetido.

Princípio, o mesmo das specs de telas anteriores: **a tela é casca, a regra está no servidor**. Identidade só por `getClaims()`; papel, lote e exigência de MFA só por `public.minha_autorizacao()`. Toda gravação passa pelas Server Actions de `app/_acoes/administracao.ts` (spec 0011, RF-U19), que já exigem o administrador e devolvem só as mensagens do domínio (CTRL-045).

### Por que este recorte

- É uma escolha de prioridade, não o único caminho possível: vários grupos da página `07 Administração` têm quadro aprovado (G3 aprovado com ressalvas, corrigidas na 3B-5; `docs/11-design/README.md`) e servidor pronto (tabela da seção 3). Pessoas vem primeiro porque é a primeira tarefa da instalação depois do provisionamento (convidar quem atende), porque o único caminho hoje para desbloquear o segundo fator é o runbook (PEND-231, RB-15) e porque a pendência mais antiga que pede tela é a PEND-071. As TELA-202, 203 e 204 têm quadros de 1280 e 360 e os estados citados na seção 7.
- Cabe numa versão: três páginas, uma moldura, uma migração só de leitura (seção 6) e uma mudança pequena na TELA-002 (reconfirmar o código, RF-D21).
- O resto da administração ou não tem servidor (PEND-170 a PEND-181), ou tem servidor e quadro e fica para as próximas levas, uma por grupo (seção 3).

## 2. O que já existe e não se repete

- Server Actions `listarUsuarios`, `lerUsuario`, `listarGrupos`, `listarEstrutura`, `salvarUsuario`, `convidarUsuario`, `reenviarConvite`, `cancelarConvite`, `desativarUsuario`, `reativarUsuario`, `encerrarSessoesUsuario`, `definirPapeisUsuario`, `trocarEmailUsuario`, `redefinirMfaUsuario`, `desbloquearSegundoFatorUsuario`, `incluirMembroGrupo` e `retirarMembroGrupo` (`app/_acoes/administracao.ts`), com os casos de uso de `lib/casos-de-uso/administracao/` e as RPCs das migrações 20261211100100 (spec 0011), da spec 0012, 20261217101300 (`definir_papeis_usuario`, última cópia) e 20261218100800 (desbloqueio, spec 0019).
- `exigirAdministracao` (`lib/sessao.ts`): 404 e trilha `acesso_negado_administracao` para quem não tem o papel (P-051, RN-532).
- As regras do domínio: `decidirPapeis` (combinação, confirmação de administrador e auditor), `recusarPropriaConta`, `conferirGestor`, o último administrador, as mensagens de `lib/dominio/administracao/mensagens.ts` e os esquemas de `lib/dominio/administracao/entradas.ts` (20 por página, `LIMITES_DA_ADMINISTRACAO`).
- A fundação visual das specs 0015 a 0019: `Botao`, `BotaoLink`, `Migalhas`, `Faixa`, `EstadoVazio`, `Esqueleto`, `Icone`, `PaginaDeErro`, os campos das telas de entrada (`.controle`, `CampoTexto`), a CSP com nonce que bloqueia, o tema pelo cookie e o e2e contra o Supabase falso.
- `app/not-found.tsx` e `app/forbidden.tsx`, que a CSP aceita (sem estilo inline).

## 3. Fora de escopo (recortado, com pendência proposta)

- **TELA-200 Painel de administração e `/administracao`.** O quadro (`72:14356`) pede indicadores, o aviso de MFA, "Falta configurar" e "Alterações recentes", que nenhuma leitura de hoje junta. A rota `administracao` continua em `ROTAS_SEM_TELA`, sem `page.tsx` (o CT-030 só cobra a pasta que tem página). PEND-272 proposta. O primeiro administrador continua indo a `/` (P-263).
- **As outras telas da página 07.** Situação conferida pelos exports de `app/_acoes/` (`administracao.ts`, `configuracao.ts`, `notificacoes.ts`, `integracoes-de-saida.ts`, `privacidade.ts`) e pelas RPCs; "a conferir" onde a leitura desta spec não bastou:

| Telas | Servidor | Por que fica fora desta leva |
| --- | --- | --- |
| TELA-201 Checklist de go-live | pronto (`lerChecklistGoLive`, `confirmarItemGoLive`, `concluirGoLive`, spec 0013) | junto da TELA-200, que o abre e que não tem leitura (PEND-272) |
| TELA-205 Importação, TELA-206 a 208 Grupos, grupo, papéis e matriz, TELA-241 Estrutura | pronto (specs 0011 e 0012) | próxima leva de pessoas: prévia linha a linha, matriz com cabeçalho fixo e rádios por tipo são componentes novos (PEND-276) |
| TELA-221 Prioridade, TELA-222 Estados e motivos, TELA-237 Parâmetros, TELA-242 Categorias, TELA-243 Serviços | pronto (`configuracao.ts`, spec 0013) | leva da configuração do processo; a TELA-218 a 220 (SLA e calendários) do mesmo grupo espera servidor (PEND-177) |
| TELA-224 Regras e TELA-225 Modelos de notificação, TELA-244 Entregas | pronto em parte (`notificacoes.ts`, `lerRegistroDeEntregas`; specs 0014 e 0017) | leva de comunicação, com a PEND-187 (aviso do `criado_em` no reenvio) e o que as PEND-170, 172, 180 e 181 ainda pedem ao servidor |
| TELA-230 Slack e Teams (aba do Teams), TELA-231 Webhook de saída | pronto para o Teams e o webhook (`configuracao.ts`, `integracoes-de-saida.ts`; specs 0014 e 0016); Slack sem servidor (PEND-173) | leva de integrações, com a PEND-143 |
| TELA-236 Privacidade e retenção | pronto (`privacidade.ts`, spec 0008) | leva do auditor e da conformidade (PEND-277) |
| TELA-226 a 229, 245 e 247 Origens de entrada | criação e teste prontos (spec 0006); edição, suspensão, rotação e reprocessamento sem servidor (PEND-174) | espera a PEND-174 |
| TELA-209 a 217 Catálogo, portais e marca; TELA-223 Kanban; TELA-234 Autenticação | sem servidor (PEND-175, 176, 178, 179) | espera servidor |
| TELA-232 e 233 Chaves de API, TELA-235 Auditoria, TELA-238 e 246 Demonstração, TELA-240 Saúde técnica | sem RPC de tela encontrada nesta leitura (a conferir) | espera servidor ou a conferência |

- **PEND-170 a PEND-181.** São servidor incompleto da administração (modelo por regra, canal de grupo como destinatário, resumo editável, Slack, origens de entrada, editores do catálogo, portais e marca, SLA e calendários, kanban, SSO, variáveis dos modelos e preferências por canal), não telas. Seguem com a próxima spec de servidor da administração; nada nesta spec depende delas.
- **Visão do auditor.** O mapa dá as TELA-202 a 204 só ao administrador; o auditor recebe o 404 aqui e tem as telas dele (TELA-200 reduzida, 235, 236, 240) noutra leva (PEND-277 proposta), embora as Server Actions de consulta o aceitem (seção 8, divergência 3).
- **"Ver auditoria desta pessoa"** depende da TELA-235 (PEND-278 proposta); o link não aparece na 0.20.0.
- **"Reatribuir agora?"** depois de desativar (RF-321): depende das telas do atendimento (PEND-279 proposta). A tela mostra o aviso do servidor sem o link.
- **Moldura completa** (`NavLateral` com os itens do atendimento, `BarraSuperior` com busca, "Novo incidente", sino e ajuda, menu do perfil) e um caminho do portal para a administração: dependem das telas do atendimento e do cabeçalho completo do portal (PEND-129). PEND-273 proposta.
- **Dispositivo de cada sessão** ("navegador no notebook e celular"): só o número de sessões abertas (seção 8, divergência 7).

## 4. Requisitos funcionais

### Moldura e autorização

- **RF-D01** `app/administracao/layout.tsx` desenha a moldura da administração e chama `sessaoDaAdministracao()`, que envolve `exigirAdministracao(['administrador'])` em `React.cache` (como `sessaoDoPortal`): layout e página a chamam, e a conferência, a leitura de `minha_autorizacao()` e a trilha do acesso negado acontecem uma vez por requisição. A página nunca confia só no layout. Toda Server Action continua chamando `exigirAdministracao` por conta própria.
- **RF-D02** Quem tem sessão sem o papel `administrador` (agente, coordenador, gestor de mudanças, auditor, solicitante) recebe o 404 de `app/not-found.tsx`, o mesmo de uma rota inexistente, com status 404, e a tentativa vai à trilha (RN-532). Nenhum `loading.tsx` existe em `app/administracao/` nem acima dele: pela documentação do Next 16.5.0 (`dist/docs/app/api-reference/file-conventions/not-found.md` e `app/guides/streaming.md`), o `notFound()` depois do início do streaming sai com status 200, o que distinguiria a rota existente da inexistente. O carregando da TELA-202 é um `<Suspense>` dentro da página, depois da conferência (RF-D05). Que o layout conclua a conferência antes do primeiro byte está a verificar no e2e (CT-D10, a sonda do 404).
- **RF-D03** Moldura reduzida (divergência 1): a `NavLateral` recolhida (64 px) com a marca, o único item "Administração" marcado como atual (`aria-current="page"` no item da área) e as iniciais da pessoa no pé, sem menu; a `BarraSuperior` sem busca, "Novo incidente", ajuda e sino; a subnavegação da administração (224 px, título "Administração", `nav` com `aria-label="Administração"`) só com o grupo "Pessoas e acessos" e o item "Usuários" (`ItemSubNav` atual). Abaixo de `md` (768 px), a subnavegação vira a seleção "Seção da administração" no topo do conteúdo, como nos quadros de 360, com a única opção.
- **RF-D04** Migalhas: "Administração" sem link (a TELA-200 não existe), "Usuários" com link para a lista e o nome da pessoa ou "Convidar" como página atual (`aria-current="page"`), em fonte mono como nos quadros.

### TELA-202 Usuários

- **RF-D05** Título "Usuários" (`h1`, foco na troca de rota), o apoio "<n> ativos, <n> convidados e <n> desativados. Usuário não é apagado: desativar preserva o histórico." (contagens de `public.contar_pessoas_por_estado()`, seção 6), os botões "Importar CSV" (fora, divergência 4) e "Convidar usuário" (`BotaoLink` primário para `administracao.usuarios.convidar`). Filtros num `form` GET com os campos "Buscar" (placeholder "Nome ou e-mail"), "Papel" (Todos e os cinco papéis graváveis de `PAPEIS_GRAVAVEIS`; o banco trata `solicitante` como "todos"), "Grupo" (Todos e os grupos de `listar_grupos`) e "Situação" (Todas, Ativos, Convidados, Desativados); os valores vão à URL (`?termo=&papel=&grupo=&situacao=&pagina=`) e passam por `EsquemaListarUsuarios` no servidor; valor inválido vale como "todos" e não quebra a página. O botão "Filtrar" do formulário existe para quem não usa o envio pelo Enter (divergência 5).
- **RF-D06** Tabela com as colunas Pessoa (iniciais, nome e e-mail), Papéis, Grupos, Situação (`Selo` com ícone e texto: "Ativo", "Convidado", "Desativado", "Anonimizado"; o quadro alterna "Ativa" e "Ativo", divergência 11), Último acesso (data e hora de `public.ultimos_acessos_de_usuarios()`, "Hoje, 09:14" no dia, `dd/mm/aaaa` antes; convidado: "Convite enviado em dd/mm") e a coluna de ações. O nome é o link para a ficha (`administracao.usuario`); o convite sem conta (`id` nulo) não tem link e mostra as ações do convite no menu da linha (RF-D07). As setas não percorrem linhas (divergência 6): Tab vai de link em link.
- **RF-D07** Menu da linha (botão "Mais ações de <nome>", `aria-haspopup="menu"`, `aria-expanded`, Esc fecha e devolve o foco): ativo, desativado e convidado com conta, "Abrir cadastro" (a linha de `perfis` vem de `listar_usuarios` com `convite_id` nulo, e as ações do convite ficam na ficha, onde `ler_usuario` traz `convite.id`, RF-D14); convidado sem conta (linha de `convites_usuario`, `id` nulo), "Reenviar convite" e "Cancelar convite" pelo `convite_id`; anonimizado, nenhum (o botão não aparece). Cancelar pede confirmação num diálogo (divergência 8).
- **RF-D08** Paginação: 20 por página (`LIMITES_DA_ADMINISTRACAO.porPagina`, divergência 9), "Mostrando <a> a <b> de <total> usuários", "Anterior" e "Próxima" (desabilitados nas pontas) e os números de página com reticências, cada um como link com a busca atual. Página além do total volta à última página existente.
- **RF-D09** Estados (quadros `72:18589`, `72:18807` e `72:19063`), sempre com os filtros na tela: sem resultados, `EstadoVazio` "Nenhum usuário com esses filtros", o texto que nomeia os filtros ativos (por exemplo, "Não há ninguém desativado com o papel Auditor. Tire o filtro de situação ou de papel.") e "Limpar filtros" (link para a lista sem busca); carregando, o `Esqueleto` com a legenda "Carregando usuários" no lugar da tabela; erro (`FalhaDeDependencia` na leitura), "Não foi possível carregar os usuários", "A conexão com o servidor falhou. Nenhuma alteração foi perdida." e "Tentar de novo" (link para a mesma URL), com o ícone de erro. Lista vazia sem filtro não acontece (a sessão é de um administrador).

### TELA-203 Usuário

- **RF-D10** Cabeçalho (quadro `72:19282`): título com o nome, o apoio "<e-mail>. Entrou por <origem> em <data>." (a data é o `cadastrado_em` de `ler_acesso_de_usuario`, seção 6, porque `ler_usuario` não a traz; origem por extenso: convite, cadastro manual, importação, SSO, instalação, demonstração), o `Selo` da situação e o botão primário "Salvar alterações", que envia o formulário inteiro da página (RF-D11). O id da rota precisa ser UUID; id inválido ou pessoa inexistente (`nao_encontrado`) dá `notFound()` antes de qualquer `Suspense`.
- **RF-D11** Cartão "Dados": Nome (com a caixa VIP fora do quadro; o valor atual vai num campo oculto, porque `EsquemaSalvarUsuario` lê caixa ausente como `false` e salvar a ficha zeraria o VIP; divergência 17), E-mail (com a ajuda "Trocar o e-mail pede confirmação no novo endereço."), Telefone (opcional), Cargo, Departamento e Localização (`select` com os ativos de `listar_estrutura`, mais "Nenhum"), Gestor (combobox com busca, RF-D16) e Fuso horário ("Padrão da instalação (<fuso>)" e a lista IANA de `Intl.supportedValuesOf('timeZone')`, a verificar no runtime da Vercel; com a lista indisponível, só o padrão e o valor atual). Cartão "Papéis": o apoio "Uma pessoa pode ter vários papéis. Todo usuário é solicitante.", "Solicitante" marcado e desabilitado, e uma caixa por papel gravável com a frase do quadro como descrição ligada por `aria-describedby` ("Atende registros dos grupos de que faz parte", "Gere a fila, os membros e os limites do seu grupo", "Avalia, agenda e conduz o CAB", "Configura a instalação. Pede confirmação e novo código do segundo fator.", "Só leitura. Não combina com papéis que alteram registros."). A caixa que não combina com o que está marcado fica desabilitada com a descrição visível (como "Auditor" no quadro); o servidor confere de novo (`decidirPapeis`).
- **RF-D12** "Salvar alterações" chama a ação nova `salvarFichaDoUsuario` (adaptador em `app/_acoes/administracao.ts`, caso de uso novo em `lib/casos-de-uso/administracao/ficha.ts`), que: (1) valida tudo antes de gravar; (2) se os papéis mudam `administrador`, exige a confirmação (diálogo, divergência 10) e a reautenticação (RF-D20) antes de qualquer gravação; (3) grava os dados com a trava `atualizado_em` (`salvarUsuario`), (4) os papéis, se mudaram (`definirPapeis`), e (5) pede a troca do e-mail, se mudou (`trocarEmail`). Para na primeira falha e diz o que ficou gravado: "Os dados foram salvos. Os papéis não: <mensagem do domínio>." (divergência 2). A trava vencida (40001) mostra a mensagem do domínio, "O cadastro mudou desde que você abriu. Atualize a página e tente de novo." (RN-533 b, `M.conflitoDeVersao`). O formulário usa `onSubmit` com `preventDefault` e `startTransition` (o React 19 limparia os campos com `<form action>`).
- **RF-D13** Cartão "Grupos" com o apoio "Os grupos definem o que a pessoa vê e atende.", a tabela Grupo e Função no grupo (`Selo` "Coordenadora" ou "Coordenador" pelo quadro; a tela usa "Coordenação" e "Membro", divergência 11) e "Remover" por linha (`retirarMembroGrupo`, sem diálogo, com a mensagem de sucesso anunciada e o foco no título do cartão), e "Adicionar a um grupo", que abre um diálogo com o grupo (`select` dos grupos ativos em que a pessoa não está), a caixa "Coordena este grupo" e "Adicionar" (`incluirMembroGrupo`; divergência 8). Sem grupo: "Nenhum grupo. A pessoa só pede itens e abre incidentes pelo portal."
- **RF-D14** Cartão "Acesso e sessões" (leitura de `public.ler_acesso_de_usuario()`, seção 6): "Último acesso" ("Nunca entrou" sem registro), "Sessões abertas" (número; "Nenhuma"), "Segundo fator" ("Aplicativo autenticador, desde <data>", ou "Não cadastrado"), "Origem do cadastro". Ações por situação (`acoesDaFicha`, domínio puro em `lib/dominio/administracao/ficha.ts`):
  - ativo: "Encerrar todas as sessões" (diálogo do quadro `72:19900`: título "Encerrar todas as sessões de <nome>?", texto "Ela sai do FeedSM em todos os dispositivos e precisa entrar de novo. O que já foi salvo não se perde. Use quando houver suspeita de acesso indevido. A ação fica registrada na auditoria.", "Voltar" e "Encerrar sessões"; o pronome segue o quadro, a tela usa "A pessoa sai..." porque o perfil não guarda gênero, divergência 11), "Redefinir segundo fator" (só com fator cadastrado; diálogo e reautenticação, RF-D20) e "Desativar acesso" (diálogo, divergência 8);
  - ativo com o segundo fator bloqueado (`segundo_fator_bloqueado`): também "Desbloquear segundo fator", com a faixa de alerta "A verificação em duas etapas desta pessoa está bloqueada por muitas tentativas de código nas últimas 24 horas." acima das ações (divergência 12; PEND-231 e PEND-270);
  - convidado: "Reenviar convite" e "Cancelar convite";
  - desativado: "Reativar acesso";
  - anonimizado: nenhuma ação, e os campos de Dados e Papéis em leitura;
  - a própria conta: nenhuma das ações deste cartão (o servidor já recusa); o texto "Para encerrar as suas sessões ou trocar o seu segundo fator, use a sua conta." no lugar.
  O resultado de cada ação aparece numa `Faixa` com `role="status"` no topo do conteúdo, com o aviso do domínio (por exemplo, o de registros que continuam com a pessoa e o do repasse das aprovações, depois de desativar), e a página relê a ficha (`revalidatePath` da rota, a conferir em `node_modules/next/dist/docs` na implementação).
- **RF-D15** Diálogos: `<dialog>` nativo aberto por `showModal()` (o navegador prende o foco), título ligado por `aria-labelledby`, Esc e "Voltar" fecham, o foco volta ao botão que abriu; o botão destrutivo é o `Botao` de tom crítico; nenhum atributo `style`. A ação roda só no botão de confirmação, por POST.
- **RF-D16** Combobox de pessoa (Gestor, na ficha e no convite): campo com `role="combobox"`, lista com `role="listbox"`, setas, Enter e Esc; a busca chama a Server Action `listarUsuarios` com `estado=ativo` e o termo (mínimo de 2 caracteres, 300 ms depois da última tecla), mostra até 20 nomes e o anúncio "<n> pessoas encontradas" numa região `aria-live="polite"`. O valor enviado é o id escolhido; texto sem escolha não vale e mostra "Escolha uma pessoa da lista.". A própria pessoa não aparece como gestora dela (o servidor recusa de novo, `conferirGestor`).

### TELA-204 Convidar usuário

- **RF-D17** Título "Convidar usuário", apoio "A pessoa recebe um e-mail com um link de uso único para definir a própria senha." (com `instalacao.convites_ativos` falso, o título fica "Cadastrar usuário" e o apoio "A pessoa recebe um e-mail para definir a própria senha.", divergência 13); cartão "Quem é" com Nome, E-mail, Departamento e Gestor; cartão "O que pode fazer" com o apoio "Todo usuário é solicitante. Marque os outros papéis só se a pessoa atende ou administra.", as caixas Agente, Coordenador, Gestor de mudanças e Administrador com as descrições do quadro, e "Grupos" (combobox de grupos ativos com seleção múltipla: cada grupo escolhido vira uma linha com "Remover", até `L.gruposPorPedido`); a faixa informativa "O convite expira no prazo do provedor de autenticação. Se expirar, reenvie pela lista de usuários." (só no modo convite); "Enviar convite" e "Cancelar" (link para a lista). Foco inicial no `h1`, como nas telas do portal.
- **RF-D18** "Enviar convite" chama `convidarUsuario` (sem coordenação: `coordenadorDe` vazio, P-309); marcar Administrador pede a confirmação e a reautenticação (RF-D20). E-mail repetido (quadro `73:13771`): o erro fica no campo com ícone, "Já existe um usuário com este e-mail.", o link "Abrir o cadastro de <nome>" quando a lista acha a pessoa pelo e-mail exato, e o foco vai ao campo. Sucesso: volta à lista com a faixa "Convite enviado para <nome>." ("Cadastro criado para <nome>." no modo cadastro) e o `id` do pedido. O formulário mantém o que foi digitado quando o servidor recusa.
- **RF-D19** Os campos da pessoa que o quadro não desenha (telefone, cargo, localização, fuso, VIP, auditor) ficam para a ficha, depois do convite; o servidor aceita o convite sem eles.

### Reautenticação (CTRL-028, RN-533 d, RF-328)

- **RF-D20** Conceder ou retirar `administrador`, "Redefinir segundo fator" e "Desbloquear segundo fator" exigem, nas Server Actions `salvarFichaDoUsuario`, `definirPapeisUsuario`, `convidarUsuario` (com Administrador marcado), `redefinirMfaUsuario` e `desbloquearSegundoFatorUsuario` (as quatro últimas já exportadas e chamáveis por POST, então a conferência vai nelas, não só na ação nova), que quem pede tenha fator TOTP verificado e que o `amr` assinado da sessão tenha `totp` há até 600 s (60 s de tolerância à frente), conferido na Server Action pela função pura `reautenticacaoRecente` (`lib/dominio/autenticacao.ts`, ao lado de `recuperacaoRecente`), com o horário do método lido por `lerIdentidade` (campo novo `segundoFatorEm` na `Sessao`). Sem fator: "Para esta ação, cadastre a verificação em duas etapas na sua conta." com o link para `configurar-segundo-fator` com a volta. Sem confirmação recente: "Para esta ação, confirme o código do segundo fator." com o link "Confirmar o código" para `confirmar-segundo-fator?reconfirmar=1&voltar=<ficha>`. Nada é gravado nesses dois casos (P-303).
- **RF-D21** TELA-002 em modo reconfirmar: com `reconfirmar=1`, a página aceita a sessão em aal2 e desenha o mesmo formulário (quadro `33:362`) com o título "Confirme que é você" e o apoio "Para continuar, digite o código de 6 dígitos que aparece agora no seu aplicativo autenticador."; a ação `verificarSegundoFator` aceita a sessão em aal2 quando o campo `reconfirmar` vem, conta a tentativa nos mesmos limites (`segundo_fator` e `segundo_fator_dia`) e volta à `voltar` conferida. Sem fator verificado, vai ao cadastro, como hoje. Que o `mfa.challengeAndVerify` em aal2 renove o horário do `totp` no `amr` está a verificar num projeto (PEND-275 proposta); o Auth falso do e2e faz assim.

## 5. Requisitos não funcionais

- Os mesmos das specs 0015, 0018 e 0019: CSP com nonce que bloqueia, sem atributo `style`, sem `next/image` nem `next/font`, sem script inline, sem variante `sm:` (a primeira quebra é `md`), alvos de 44 px em toque e 24 px em ponteiro (`alvo/ponteiro-minimo`, densidade compacta em 1280), 320, 360 e 1280 sem rolagem lateral (abaixo de `md`, a tabela de usuários vira uma pilha de cartões, como no quadro de 360 `72:18313`, e a de grupos da ficha vira o "cartão da linha" do quadro `72:19659`), claro e escuro, `prefers-reduced-motion`.
- Client Component nunca importa valor de módulo que importa o Zod (`acoesDaFicha` e `reautenticacaoRecente` ficam em módulos sem Zod quando a tela precisar deles; `import type` pode).
- Nenhum dado pessoal no log: `lib/observabilidade` só com a lista fechada da SD-080; o e-mail e o nome da pessoa administrada nunca vão ao log.
- Leituras pelo cliente da sessão (publishable key e cookies); nenhuma secret key, nenhum `lib/supabase/admin.ts` nas telas.
- Português do Brasil sem travessão; datas `dd/mm/aaaa` e horas em 24 h, no fuso da instalação.

## 6. Modelo de dados

Uma migração nova, `supabase/migrations/<AAAAMMDDHHMMSS>_cria_leituras_de_acesso_da_administracao.sql` (o prefixo sai do `npx supabase migration new` na implementação, depois das migrações da 0.19.2), **só com funções novas de leitura** (R10: o código 0.19.x não as chama, e nenhuma chave nova entra em `ler_usuario` ou `listar_usuarios`, que são lidas por esquema Zod estrito):

| Função | O que devolve | Segurança |
| --- | --- | --- |
| `public.contar_pessoas_por_estado()` | `{ ativo, convidado, desativado, anonimizado }`, com a mesma regra de estado de `listar_usuarios` (convite pendente sem conta conta como convidado) | `security definer`, `search_path = ''`, sessão de administrador ativo com `privado.mfa_satisfeito()` (a guarda de `privado.entrar_na_administracao`, sem o auditor que `privado.exigir_consulta_de_pessoas` aceita, P-302), senão 42501; execução só de `authenticated` |
| `public.ultimos_acessos_de_usuarios(p_usuarios uuid[])` | `[{ id, ultimo_acesso }]` só dos ids pedidos (até 20; mais que isso, 22023), pelo `last_sign_in_at` de `auth.users` | as mesmas guardas; o id que não é perfil não volta |
| `public.ler_acesso_de_usuario(p_usuario uuid)` | `{ cadastrado_em, ultimo_acesso, sessoes_abertas, fator_desde, segundo_fator_bloqueado }` (`cadastrado_em` é o `criado_em` do perfil): as sessões de `auth.sessions` ainda válidas e iniciadas depois de `perfis.sessoes_encerradas_em`; o `created_at` do fator TOTP verificado mais antigo de `auth.mfa_factors`; o bloqueio pela mesma regra de `public.registrar_teto_do_segundo_fator` (50 tentativas em `segundo_fator_dia:<usuario>` nas últimas 24 horas e nenhum desbloqueio depois da primeira delas). P0002 para perfil inexistente | as mesmas guardas |

As colunas de `auth.sessions` (`not_after`, `refreshed_at`), `auth.users.last_sign_in_at` e a leitura delas pelo dono das migrações estão a verificar num projeto (PEND-275 proposta; mesma ressalva da PEND-230 para `auth.mfa_factors`). O ensaio usa os stubs de `qa/banco/stubs.sql`, que ganham `auth.sessions` com as colunas lidas (o stub já existe para o corte de sessões) e `last_sign_in_at` em `auth.users`, comparados como texto onde o Auth usa enum.

A regra do bloqueio fica numa função só, `privado.segundo_fator_bloqueado(p_usuario)`, chamada pela leitura nova; o prefixo, o 50 e as 24 horas passam a ter uma terceira porta, e `tests/unit/segundo-fator-teto.test.ts` passa a conferir também a migração nova contra `LIMITES`; `registrar_teto_do_segundo_fator` **não é recriada** (a Prova 37 tira a guarda dela; recriar faria a prova antiga passar sem a correção, armadilha do AGENTS.md). A paridade entre a função nova e a conta de `registrar_teto_do_segundo_fator` fica provada pelas mesmas fixtures no ensaio (TAD03).

Ensaio novo: `qa/banco/administracao-telas.sql` (TAD01 a TAD06, prefixo de fixture `c2100000`), antes de `configuracao.sql`. Prova de regressão nova (a seguinte à última da 0.19.2): troca com `sed` o trecho `or not privado.tem_papel('administrador') then` por `then` nas três leituras (o trecho precisa continuar com essa forma, numa linha só, depois da linha das outras guardas, em cada função) e espera exatamente TAD01a a TAD01c.

Nenhuma tabela nova; nenhuma coluna nova; nenhuma função existente recriada.

## 7. Telas e rotas

| Tela | Rota (nome em `lib/rotas.ts`) | Arquivo | Quadros |
| --- | --- | --- | --- |
| Moldura | (layout) | `app/administracao/layout.tsx`, `components/administracao/moldura.tsx`, `subnavegacao.tsx` | a moldura de `72:17855`, a seleção de 360 de `72:18313` |
| TELA-202 | `administracao.usuarios` `/administracao/usuarios` | `app/administracao/usuarios/page.tsx` | `72:17855` (1280), `72:18313` (360), `72:18589` (sem resultados), `72:18807` (carregando), `72:19063` (erro) |
| TELA-203 | `administracao.usuario` `/administracao/usuarios/[usuario]` | `app/administracao/usuarios/[usuario]/page.tsx` | `72:19282` (1280), `72:19659` (360), `72:19900` (encerrar sessões) |
| TELA-204 | `administracao.usuarios.convidar` `/administracao/usuarios/convidar` | `app/administracao/usuarios/convidar/page.tsx` | `73:13359` (1280), `73:13629` (360), `73:13771` (e-mail repetido) |
| TELA-239 | (qualquer `/administracao/*` sem o papel) | `app/not-found.tsx`, sem mudança | `88:18108` e `88:18293` (divergência 14) |
| TELA-002 | `confirmar-segundo-fator` com `?reconfirmar=1` | a página da spec 0018 | `33:362` (RF-D21) |

`administracao` continua em `ROTAS_SEM_TELA` (sem `page.tsx`, sem link na moldura). As três rotas novas entram em `ROTAS` com a pasta, no mesmo commit. A pasta estática `convidar` tem precedência sobre `[usuario]` no App Router (a conferir em `dist/docs/app/api-reference/file-conventions/dynamic-routes.md`), e o UUID exigido em `[usuario]` impede a colisão de qualquer forma. Nenhuma rota entra em `TELAS_DE_ENTRADA`: depois de entrar, a administradora volta à ficha que abriu.

Componentes novos em `components/administracao/`: `tabela-de-usuarios.tsx`, `menu-da-linha.tsx`, `ficha-do-usuario.tsx` (o formulário inteiro), `cartao-de-acesso.tsx`, `dialogo.tsx`, `combobox-de-pessoa.tsx`, `seletor-de-grupos.tsx`, `paginacao.tsx`; e `components/ui/selo.tsx` (o `Selo` da 3B-3b, com ícone e texto por tom). Nenhum novo token: só o bloco `@theme` do handoff.

## 8. Regras de negócio e divergências

1. **Moldura reduzida** (RF-D03): os quadros têm a `NavLateral` com oito itens do atendimento e a `BarraSuperior` com busca, "Novo incidente", ajuda e sino; nada disso tem tela ou servidor no código, e link para tela que não existe seria um 404 dentro do produto. A subnavegação mostra só o que existe, e cresce a cada leva. Proposta P-301; PEND-273.
2. **"Salvar alterações" único, não atômico** (RF-D12): o quadro tem um botão para a página toda, e o servidor tem três RPCs (dados, papéis, e-mail), cada uma com a própria trilha e as próprias recusas. A ação grava na ordem dados, papéis, e-mail, para na primeira falha e diz o que ficou gravado; a reautenticação e a confirmação vêm antes de qualquer gravação. Uma RPC composta mudaria o contrato do servidor da 0011 (R10) sem ganho de segurança. Proposta P-304.
3. **Auditor fora** (RF-D02): o mapa dá as três telas só ao administrador; as Server Actions de consulta aceitam o auditor, mas a página não. Proposta P-302.
4. **"Importar CSV" sem tela**: o quadro tem o botão ao lado de "Convidar usuário". Um botão desabilitado esconderia o motivo de quem usa leitor de tela, e um link levaria a um 404; a tela **não mostra** o botão até a TELA-205 existir (PEND-276). Proposta P-301 (mesma regra da moldura).
5. **Filtros por GET com "Filtrar"**: o quadro não tem botão; a lista filtra pelo envio do formulário (Enter no campo de busca ou mudança de seleção que submete só com JavaScript). Sem JavaScript, o "Filtrar" visível é o único caminho, e trocar a seleção não submete sozinho (WCAG 3.2.2, mudança de contexto na entrada). Proposta P-313.
6. **Sem setas entre linhas**: o quadro manda as setas percorrerem as linhas e Enter abrir. A tabela é de leitura com um link por linha: Tab entre links é o padrão da tabela e não exige `role="grid"` com o gerenciamento de foco que ele pede. Proposta P-313.
7. **Sessões só pelo número** (RF-D14): "2: navegador no notebook e celular" pede a leitura do agente do navegador em `auth.sessions` (`user_agent`, a verificar) e uma classificação de dispositivo. Fica "2 sessões abertas". Proposta P-310.
8. **Diálogos e estados sem quadro**: desativar, cancelar convite, adicionar a um grupo, confirmar o papel de administrador, o menu da linha aberto, a ficha de convidado, desativado e anonimizado. Seguem o diálogo aprovado de encerrar sessões (`72:19900`) e o `Selo`; textos propostos na seção 10. A Designer confere antes do código (PEND-271).
9. **20 por página** (RF-D08): o quadro mostra 25 ("Mostrando 1 a 25 de 850"); o servidor pagina de 20 (spec 0011). Fica 20. Proposta P-305.
10. **Confirmação do papel de administrador**: o servidor pede `confirmacao` para conceder `administrador` ou `auditor` (`decidirPapeis`); o quadro só diz "Pede confirmação". Diálogo "Dar o papel de administrador a <nome>?" com "A pessoa poderá configurar toda a instalação, inclusive pessoas e papéis. A ação fica registrada na auditoria e os outros administradores são avisados.", "Voltar" e "Dar o papel"; para auditor, "Dar o papel de auditor a <nome>?" e "A pessoa poderá ler a trilha de auditoria e a privacidade, sem alterar nada.". Retirar administrador: "Retirar o papel de administrador de <nome>?", "As sessões da pessoa são encerradas.".
11. **Sem gênero nos textos**: os quadros usam "Ativa", "Coordenadora", "Ela sai do FeedSM". O perfil não guarda gênero; a tela usa "Ativo", "Coordenação" e "A pessoa sai". Proposta P-311.
12. **"Desbloquear segundo fator" sem quadro** (PEND-231): o quadro `72:19282` tem três botões no cartão "Acesso e sessões". O desbloqueio entra como quarto botão, o mesmo `Botao` secundário de "Redefinir segundo fator" (ícone `refresh-cw`), visível só quando a leitura diz que há bloqueio, com a faixa de alerta acima. Sem diálogo (não tira acesso de ninguém); com a reautenticação. A spec só segue para o código com o aceite da Designer (PEND-270 proposta; questão 1). Proposta P-306.
13. **Modo cadastro** (RF-322, convites desligados por padrão): o quadro só desenha o convite. Com `convites_ativos` falso, a mesma tela troca o título, o apoio e o botão ("Cadastrar usuário") e esconde a faixa da validade. Proposta P-309.
14. **TELA-239 pela raiz** (RF-D02): o quadro desenha o 404 dentro da área de atendimento, com a `NavLateral`. Sem a área do atendimento, o 404 é o `app/not-found.tsx` da raiz, o mesmo de qualquer rota inexistente: é o que a RN-532 precisa (não revelar a rota). Proposta P-312.
15. **Reautenticação mais estrita que a RF-328**: a RF-328 pede o desafio "com MFA ligado". Aqui, quem não tem fator não concede o papel de administrador (nem redefine ou desbloqueia, o que o banco já recusa fora de aal2). Proposta P-303; questão 2.
16. **Sem caminho de entrada na interface**: nenhuma tela existente leva à administração (o portal não tem o menu do perfil, PEND-129). A administradora chega pela URL; o caminho entra com a PEND-273.
17. **VIP fora do quadro**: o cartão "Dados" não desenha a caixa VIP, que o servidor grava (RN-534). A ficha leva o valor atual num campo oculto; editar o VIP pela tela fica para a Designer (PEND-271). Proposta P-304.

## 9. Segurança

- Superfície nova: três páginas, a ação `salvarFichaDoUsuario`, o modo reconfirmar da TELA-002 e três RPCs de leitura. Todas as gravações reusam as Server Actions e as RPCs da spec 0011, 0012 e 0019, que exigem o administrador ativo com MFA satisfeito no banco.
- Barreiras, cada uma com teste que falha sem ela (seção 11 e 13):
  - a página confere o papel por conta própria, e não só o layout (`sessaoDaAdministracao` em ambos);
  - 404 com status 404 e corpo igual ao da rota inexistente, com a trilha gravada uma vez (sem `loading.tsx` acima da conferência);
  - a reautenticação na Server Action antes de qualquer gravação de papel de administrador, de redefinição e de desbloqueio;
  - as três leituras novas só para o administrador ativo com MFA satisfeito; `ultimos_acessos_de_usuarios` só devolve os ids pedidos e no máximo 20;
  - o modo reconfirmar não abre a TELA-002 a quem não tem sessão nem fator, e a volta passa por `destinoOuInicio`.
- A reautenticação fica só na Server Action: quem tem a sessão e chama a RPC direto pela Data API grava papel com `mfa_satisfeito` e `confirmacao`, sem a confirmação recente do código. A mesma exigência no banco fica para depois (PEND-274 proposta), porque recriar `definir_papeis_usuario`, `redefinir_mfa_usuario` ou `desbloquear_segundo_fator_usuario` mexe em funções que as Provas 25, 30 e 38 removem ou sabotam.
- Sem sessão, `/administracao/*` manda a `/entrar` com a volta, como toda rota com sessão (spec 0003); quem não tem sessão distingue a rota existente da inexistente. O 404 da RN-532 vale para quem tem sessão e não tem o papel. Proposta P-312; o nome das rotas está no repositório público de qualquer forma.
- Enumeração de e-mail: o erro de e-mail repetido só aparece ao administrador, que já lista todas as pessoas.
- Mensagens só do domínio (CTRL-045); nenhum id interno, código do Postgres ou `id_correlacao` na tela.
- Formulários por Server Action com a conferência de Origin do Next (CTRL-023); diálogo de confirmação nunca grava num GET.

## 10. Critérios de aceite

- **Dado** Renata, administradora em aal2, **Quando** abre `/administracao/usuarios`, **Então** vê "Usuários", as contagens, os filtros e a tabela de 20 linhas com "Mostrando 1 a 20 de <total> usuários".
- **Dado** o filtro Situação "Desativados" e Papel "Auditor" sem ninguém, **Quando** filtra, **Então** vê "Nenhum usuário com esses filtros" com os filtros na tela e "Limpar filtros" leva à lista sem busca.
- **Dado** a leitura da lista falhando, **Quando** Renata abre a lista, **Então** vê "Não foi possível carregar os usuários" e "Tentar de novo", com os filtros na tela.
- **Dado** Rafael, agente, e Patrícia, auditora, **Quando** abrem `/administracao/usuarios` ou a ficha de alguém, **Então** recebem status 404 com o mesmo corpo de `/administracao/rota-que-nao-existe`, e a trilha recebe `acesso_negado_administracao` uma vez por requisição.
- **Dado** a ficha de Juliana, **Quando** Renata troca o cargo e salva, **Então** vê a faixa de sucesso e o cargo novo depois de recarregar; **Quando** outra sessão salvou antes, **Então** vê "O cadastro mudou desde que você abriu. Atualize a página e tente de novo." e nada é gravado.
- **Dado** a ficha de Juliana, **Quando** Renata marca Administrador e salva com o código confirmado há mais de 10 minutos, **Então** vê o diálogo de confirmação e depois "Para esta ação, confirme o código do segundo fator."; nada é gravado; **Quando** confirma o código pela TELA-002, **Então** volta à ficha e o papel é gravado.
- **Dado** a ficha de Juliana, **Quando** Renata segue "Encerrar todas as sessões", **Então** vê o diálogo com o título "Encerrar todas as sessões de Juliana Prado?"; Esc fecha e devolve o foco ao botão; "Encerrar sessões" grava e mostra a faixa de sucesso.
- **Dado** Juliana com o segundo fator bloqueado, **Quando** Renata abre a ficha, **Então** vê a faixa de alerta e "Desbloquear segundo fator"; com o código confirmado há pouco, o desbloqueio grava e a faixa some.
- **Dado** a própria ficha, **Quando** Renata abre, **Então** não vê as ações de acesso, só o texto que manda à própria conta.
- **Dado** o convite com um e-mail que já existe, **Quando** Renata envia, **Então** vê "Já existe um usuário com este e-mail." no campo, com o foco nele e o resto do formulário mantido.
- **Dado** qualquer tela nova em 320, 360 e 1280, claro e escuro, **Quando** o axe roda, **Então** nenhuma violação, alvos no tamanho da densidade, sem rolagem lateral, nenhuma violação de CSP, o foco no `h1` na troca de rota.

Textos propostos para os estados sem quadro (divergência 8; a Designer confere): desativar, "Desativar o acesso de <nome>?", "A pessoa não entra mais no FeedSM e as sessões abertas são encerradas. Os registros e o histórico continuam. As aprovações pendentes vão para o substituto, quando houver. Você pode reativar depois.", "Voltar" e "Desativar acesso"; cancelar convite, "Cancelar o convite de <nome>?", "O link enviado deixa de valer. Para convidar de novo, comece outro convite.", "Voltar" e "Cancelar convite"; redefinir o segundo fator, "Redefinir o segundo fator de <nome>?", "O aplicativo autenticador cadastrado deixa de valer e as sessões são encerradas. No próximo acesso a pessoa cadastra um novo.", "Voltar" e "Redefinir"; adicionar a um grupo, "Adicionar <nome> a um grupo", "Grupo", "Coordena este grupo", "Voltar" e "Adicionar".

## 11. Casos de teste

| Caso | Cobre | Tipo | Onde |
| --- | --- | --- | --- |
| CT-D01 | Rotas novas no mapa com pasta; `administracao` continua em `ROTAS_SEM_TELA` sem `page.tsx`; `rota('administracao.usuario', { usuario })` codifica o valor | Unitário | `tests/unit/rotas.test.ts` |
| CT-D02 | `sessaoDaAdministracao`: uma conferência e uma trilha por requisição; agente e auditor dão 404; administrador sem MFA satisfeito vai ao segundo fator | Unitário | `tests/unit/administracao-telas.test.ts` |
| CT-D03 | Filtros da URL pelo esquema (valor inválido vira "todos"), página além do total, texto do vazio que nomeia os filtros, erro de leitura vira o estado de erro | Unitário | `tests/unit/administracao-telas.test.ts` |
| CT-D04 | `salvarFichaDoUsuario`: ordem dados, papéis, e-mail; para na primeira falha e diz o que gravou; nada grava sem a confirmação ou sem a reautenticação; trava vencida; o VIP atual sobrevive ao salvar | Unitário | `tests/unit/administracao-telas.test.ts` |
| CT-D05 | `reautenticacaoRecente`: `totp` dentro de 600 s, fora, à frente além de 60 s, sem horário (falha fechada), sem fator; as cinco Server Actions que a exigem, cada uma chamada direto | Unitário | `tests/unit/autorizacao.test.ts`, `tests/unit/administracao-telas.test.ts` |
| CT-D06 | Convite: modo convite e modo cadastro, e-mail repetido no campo, confirmação do administrador, `coordenadorDe` vazio | Unitário | `tests/unit/administracao-telas.test.ts` |
| CT-D07 | `acoesDaFicha` por situação, com fator, bloqueado e a própria conta | Unitário | `tests/unit/administracao-telas.test.ts` |
| CT-D08 | As três leituras: a sessão sem o papel de administrador recusada, agente e auditora inclusive, uma verificação por função (TAD01a a TAD01c), anon sem execução e administrador sem MFA satisfeito recusado (TAD02), bloqueio pela mesma regra do teto e o desbloqueio que o zera (TAD03), só os ids pedidos e o teto de 20 (TAD04), sessões encerradas pela marca não contam (TAD05), contagem por estado igual à de `listar_usuarios`, com linhas em cada estado (TAD06) | Ensaio do banco | `qa/banco/administracao-telas.sql` |
| CT-D09 | Prova de regressão: sem a guarda do administrador nas leituras, falham exatamente TAD01a a TAD01c | Ensaio do banco | `qa/banco/provar-regressao.sh` |
| CT-D10 | e2e: lista, filtros, vazio, erro, paginação, menu da linha, ficha, salvar, conflito de trava, papel de administrador com reconfirmação, encerrar sessões (diálogo, Esc, foco de volta), desativar, desbloquear, convite e e-mail repetido; a sonda do 404 (agente e auditora contra a rota inexistente: status e corpo, sem o nonce) e a trilha gravada uma vez; axe, alvos, rolagem, CSP e foco em 1280, 360 e 320, claro e escuro | E2E | `tests/e2e/administracao.e2e.mjs` |
| CT-D11 | TELA-002 em modo reconfirmar: aal2 com `reconfirmar` desenha o formulário, sem `reconfirmar` segue ao destino; a ação aceita aal2 só com o campo, conta os limites e volta à volta conferida | Unitário e E2E | `tests/unit/autenticacao-acoes.test.ts`, `tests/e2e/administracao.e2e.mjs` |
| CT-D12 | Os arquivos novos de `app/administracao/` e `components/administracao/` sem `style`, sem `sm:`, sem `next/image` nem `next/font`, sem `console` | Unitário | `tests/unit/telas-tema.test.ts`, lint |
| CT-D13 | O mesmo contra o Auth e o banco reais: `auth.sessions`, `last_sign_in_at`, `auth.mfa_factors` lidos pelo dono das migrações, e o `totp` renovado no `amr` em aal2 | Integração (QA) | a verificar (PEND-275) |

### O que o Supabase falso ganha (`tests/e2e/supabase-falso.mjs`)

- Pessoas: Renata Farias (administradora, MFA exigido, fator verificado), Rafael Souza (agente) e Patrícia Lima (auditora), mais uma lista de pelo menos 25 perfis fictícios (domínio `e2e.invalid`, com a arroba escrita pelo escape Unicode `\u0040` como nas pessoas que já existem) para a paginação, com um convidado sem conta, um desativado e um anonimizado. Os dados existentes (Carla, Marcos, Pedro, Letícia, Ana, Rita) não mudam.
- RPCs com o formato dos esquemas de `lib/dados/administracao.ts` e as recusas do banco: `listar_usuarios` (filtros, `total`, `limite`, `deslocamento`), `ler_usuario` (P0002), `listar_grupos`, `listar_estrutura`, `salvar_usuario` (40001 para a trava, 23514 para o ciclo de gestores), `definir_papeis_usuario` (23514 último administrador), `trocar_email_usuario` (23505), `convidar_usuario` (23505, `modo`), `encerrar_sessoes_usuario`, `desativar_usuario`, `reativar_usuario`, `reenviar_convite`, `cancelar_convite`, `redefinir_mfa_usuario` e `desbloquear_segundo_fator_usuario` (42501 fora de aal2), `incluir_membro_grupo`, `retirar_membro_grupo`, e as três leituras novas.
- `registrar_evento_de_acesso` guarda cada chamada numa lista que o teste lê (rota interna do falso), para contar a trilha do 404.
- Uma forma de forçar a falha da leitura da lista (cabeçalho ou termo reservado, como o portal `lento` da 0015) para o estado de erro, e o estado bloqueado de uma pessoa.
- O Auth falso: `cookiePara(sub, 'aal2', 'totp', desde)` já monta o `amr` com a idade; o `verify` em aal2 renova o horário do `totp`, como se espera do real (PEND-275).
- `instalacao.convites_ativos` lido pela tela, com os dois valores.

## 12. Impacto na documentação e no release

- Versão 0.20.0 no `package.json`, no `package-lock.json` e no CHANGELOG.
- `README.md` (telas), `AGENTS.md` (armadilhas novas: a moldura reduzida que cresce a cada leva, o 404 sem `loading.tsx`, a reautenticação na Server Action, o número de verificações do ensaio e de provas), `qa/banco/README.md` (`administracao-telas.sql`), `docs/09-seguranca/controles-e-lgpd.md` (CTRL-028: a reautenticação das ações de pessoas), `docs/10-system-design/estrutura-do-repositorio.md` (as pastas novas), `docs/manutencao.md` (o que fica a verificar num projeto: as colunas do Auth e o `amr` em aal2), `.env.example` sem mudança (nenhuma variável nova).
- `docs/00-controle` e `docs/11-design` não são editados por esta spec: as premissas P-300 a P-313 e as pendências PEND-270 a PEND-280 vão propostas (lista no fim); o fechamento parcial da PEND-071 (TELA-202 e TELA-203; a importação fica na PEND-276) e da PEND-231 (com a PEND-270) fica com o controle do projeto.

## 13. Evidências

A preencher na implementação: números de testes unitários, cobertura, e2e, verificações do ensaio do banco e provas de regressão, e a tabela "Prova das barreiras" (cada barreira da seção 9 sabotada e restaurada, com o número de testes que falharam sem ela). Nenhum número é escrito antes de medido.

## 14. Questões em aberto

1. A Designer aceita o botão "Desbloquear segundo fator" e a faixa de bloqueio no cartão "Acesso e sessões" (divergência 12), ou desenha um quadro antes? Sem o aceite, o desbloqueio sai do recorte e a PEND-231 continua aberta.
2. A reautenticação estrita (divergência 15, P-303) serve, sabendo que a administradora sem fator não concede o papel de administrador pela tela?
3. O "Salvar alterações" não atômico (divergência 2) serve, ou o Product Owner prefere um botão por cartão?
4. O recorte (TELA-202, 203 e 204, sem a TELA-200) serve para a 0.20.0, sabendo que `/administracao` continua sem página?

---

## Aprovação

| | |
| --- | --- |
| **Aprovada em** | pendente |
| **Por** | pendente |
| **Forma** | pendente (G1) |
| **Alterações pedidas** | nenhuma até aqui |

## Desvios na implementação

Nenhum até aqui.

## Premissas e pendências propostas

Só propostas; o registro em `docs/00-controle` fica com o controle do projeto.

| Número | Proposta |
| --- | --- |
| P-300 | Primeira leva da administração: moldura reduzida e TELA-202, 203 e 204; a TELA-200 e `/administracao` ficam para a próxima leva |
| P-301 | A moldura da administração mostra só os itens e botões cujas telas existem; a subnavegação cresce a cada leva, e nada aponta para tela que não existe (divergências 1 e 4) |
| P-302 | As TELA-202 a 204 são só do administrador; o auditor recebe o 404 aqui, mesmo com as consultas aceitando o auditor no servidor |
| P-303 | Conceder ou retirar `administrador`, redefinir e desbloquear o segundo fator exigem fator TOTP verificado de quem pede e `totp` no `amr` há até 600 s (60 s à frente), conferidos na Server Action; a reconfirmação é a TELA-002 com `reconfirmar=1` |
| P-304 | "Salvar alterações" grava dados, papéis e e-mail nessa ordem, para na primeira falha e diz o que ficou gravado |
| P-305 | A lista pagina de 20 em 20, como o servidor, e não de 25 como o quadro |
| P-306 | "Desbloquear segundo fator" é um botão do cartão "Acesso e sessões", visível só com o bloqueio, sem diálogo e com a reautenticação; sujeito ao aceite da Designer |
| P-307 | Desativar e cancelar convite pedem confirmação no diálogo do padrão de encerrar sessões; reativar e reenviar não |
| P-308 | O menu da linha da TELA-202 oferece as ações por situação (abrir, reenviar e cancelar convite) |
| P-309 | O convite pela tela sai sem coordenação e sem o papel de auditor, como o quadro; o modo cadastro usa a mesma tela com título e botão próprios |
| P-310 | A ficha mostra o número de sessões abertas, sem o dispositivo |
| P-311 | Os textos das telas de pessoas não supõem gênero ("Ativo", "Coordenação", "A pessoa") |
| P-312 | O 404 da administração é o `app/not-found.tsx` da raiz, com status 404 e sem `loading.tsx` acima da conferência; sem sessão, o login, como toda rota com sessão |
| P-313 | Filtros da lista por GET na URL, com "Filtrar" visível e sem envio automático sem JavaScript; a tabela é navegada por Tab, sem setas entre linhas |
| PEND-270 | Designer: aceite ou quadro do "Desbloquear segundo fator" e da faixa de bloqueio na TELA-203 (portão antes do código desta parte) |
| PEND-271 | Designer: conferir os diálogos e estados sem quadro (a caixa VIP na ficha, desativar, cancelar convite, adicionar a um grupo, confirmar administrador e auditor, menu da linha aberto, ficha de convidado, desativado e anonimizado, modo cadastro, reconfirmação na TELA-002) |
| PEND-272 | TELA-200 Painel de administração e a página `/administracao` (indicadores, aviso de MFA, "Falta configurar", alterações recentes); depois dela, o destino do primeiro administrador (RN-548, P-263) |
| PEND-273 | Moldura completa da administração (`NavLateral` com o atendimento, `BarraSuperior` com busca, "Novo incidente", ajuda e sino, menu do perfil) e o caminho do portal para a administração |
| PEND-274 | Reautenticação recente também no banco para papel de administrador, redefinição e desbloqueio do segundo fator (hoje só na Server Action) |
| PEND-275 | Conferir num projeto `auth.sessions` (`not_after`, `refreshed_at`), `auth.users.last_sign_in_at` e a leitura pelo dono das migrações, e que o `challengeAndVerify` em aal2 renova o horário do `totp` no `amr` |
| PEND-276 | Próxima leva da administração de pessoas: TELA-205 (importação), TELA-206 a 208 (grupos, grupo, papéis e matriz) e TELA-241 (estrutura), todas com servidor |
| PEND-277 | Telas da visão do auditor (TELA-200 reduzida, TELA-235, TELA-236, TELA-240) |
| PEND-278 | "Ver auditoria desta pessoa" na TELA-203, com a TELA-235 |
| PEND-279 | "Reatribuir agora?" depois de desativar (RF-321), com as telas do atendimento |
| PEND-280 | O dispositivo de cada sessão aberta na ficha ("navegador no notebook e celular"), se o Product Owner quiser, com a leitura do `user_agent` a verificar |

## Rastreabilidade com os requisitos de produto

| RF de produto | Cobertura | Nesta spec |
| --- | --- | --- |
| RF-320 | parcial | RF-D01, RF-D02, RF-D03 (quem entra, 404 e trilha; a TELA-200 fica na PEND-272) |
| RF-321 | parcial | RF-D05 a RF-D14 (cadastro, desativar, reativar; a importação fica na PEND-276) |
| RF-322 | total | RF-D07, RF-D17 a RF-D19 (convite e cadastro) |
| RF-328 | parcial | RF-D11, RF-D12, RF-D20, RF-D21 (papéis, confirmação e novo desafio; grupos e estrutura ficam na PEND-276) |
| RF-347 | parcial | RF-D14, RF-D20 (segundo fator, redefinir e desbloquear) |
| RF-349 | total | RF-D14, RF-D15 (encerrar sessões) |

Regras de negócio: RN-504 (RF-D14, RF-D20), RN-532 (RF-D02), RN-533 (RF-D12) e RN-534 (RF-D05). Pendências: PEND-071 e PEND-231 em RF-D05 a RF-D14 (a importação fica na PEND-276; o desbloqueio, com a PEND-270).
