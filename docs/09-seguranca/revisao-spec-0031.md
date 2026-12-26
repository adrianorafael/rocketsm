# Revisão de segurança e arquitetura: portão G1 da spec 0031

Revisor: agente de segurança e arquitetura do squad, sem participação na escrita da spec (R19). Data: 2026-12-23. Nível do projeto: N3 (P-001). Objeto: `specs/0031-administracao-estrutura-e-grupos.md` (proposta) no commit `9c6193b`, portão de aprovação da spec (R3), antes de qualquer código. As decisões DA-01 a DA-06 foram tomadas conforme a recomendação da spec e não são reabertas; a DA-03 foi avaliada quanto ao risco, como pedido.

Nenhum comando foi rodado contra Supabase ou Vercel reais. A leitura foi contra `supabase/migrations/`, `lib/`, `app/`, `proxy.ts`, `qa/banco/` e `docs/`. As sondas rodaram num Postgres 16 local montado por `qa/banco/rodar.sh --manter` (3264 de 3264 verificações; a regressão não foi rodada), em transação desfeita. Evidências na seção 4.

## 1. Resumo

**Veredito: aprovada com condições.** A spec é casca sobre servidor pronto, a única peça nova (`contar_uso_de_categorias`) tem a guarda certa e as ações reaproveitadas não mudam. O problema é que a tela expõe duas RPCs antigas que têm falhas: a explicação de acesso entrega ao administrador quem abriu e quem participa de registro sensível (G0031-01), e a inclusão em grupo não avisa ninguém quando o grupo é o de categoria sensível sem a marca "Restrito" (G0031-02). Nenhuma das duas nasce nesta spec (as duas já respondem pela Data API), mas dar tela é o momento de fechá-las.

| Severidade | Quantidade |
| --- | --- |
| Crítica | 0 |
| Alta | 1 |
| Média | 3 |
| Baixa | 3 |

Conferido e correto:

- `ler_categorias_e_servicos`, `salvar_categoria` e `salvar_servico` usam `privado.entrar_na_administracao`, que exige sessão, conta ativa, MFA satisfeito e `administrador`; o perfil do lote em instalação mista não exerce o papel (REV-029). `contar_uso_de_categorias`, como especificada, herda isso, e `public.tarefas` já tem `idx_tarefas_categoria`.
- `salvar_grupo`, `salvar_departamento`, `salvar_localizacao` e `definir_acessos_grupo` têm a guarda do administrador e as de dados; nenhuma recebe fato que decide segurança de quem chama.
- `matrizEmCsv` sai só de constante do código, sem dado de pessoa nem de registro, e `campoCsv` neutraliza início por `=`, `+`, `-`, `@`, tabulação e retorno. Sem injeção de fórmula e sem dado pessoal (LGPD); não pede trilha.
- O `matcher` do proxy (`/administracao/:path*`) e `ehCaminhoDaAdministracao` cobrem a raiz `/administracao`, que passa a existir.
- Pessoa do lote em grupo real já não alcança registro real (REV-029; T029 de `ataques4.sql`).

## 2. Achados

| ID | Sev. | Onde | Descrição e cenário | Evidência | Correção |
| --- | --- | --- | --- | --- | --- |
| G0031-01 | alta | RF-M11, `public.explicar_acesso` (20261211100100) | Só o `titulo` passa por `passa_trava_sensivel`. `ve`, `atende` e `motivos` são calculados com a identidade da pessoa perguntada e saem sempre. O administrador sem acesso a um registro sensível descobre quem o abriu, quem é beneficiário, participante, responsável ou aprovador, e pode varrer pessoa por número, sem trilha. A RN-525 só lhe dá número, tipo, estado e grupo. Numa denúncia de assédio, isso identifica quem denunciou. O motivo `item_da_requisicao` cita ainda o número e o grupo de um item que pode ser sensível numa REQ que não é. | E1 | Na própria RPC (migração nova, mesma assinatura): quem não passa a trava do registro sensível recebe recusa com código próprio, sem `ve`, `atende` nem `motivos`; o motivo que aponta item sensível sai da resposta; trilha da consulta (C1). |
| G0031-02 | média | RF-M07, DA-03, seção 7 (linha da sessão roubada), `incluir_membro_grupo` | O aviso da RN-531 só sai quando `grupos.restrito` é verdadeiro, só aos coordenadores, e nunca a quem age. A trava do sensível usa `grupo_restrito_id` e a lista sensível, não a marca. O administrador (ou quem lhe roubou a sessão) se inclui num grupo de categoria sensível e passa a ler o conteúdo sem que ninguém seja avisado quando o grupo não tem a marca, não tem coordenador ou o coordenador é ele. Desligar "Restrito" não pede confirmação. A spec promete mais do que o código entrega. | E2 | Ampliar o aviso para todo grupo sensível e dar destinatário quando não há coordenador (C2). |
| G0031-03 | média | seção 12; `incluir_membro_grupo`, `privado.grupos_do_convite`, `salvar_grupo` (pai), `salvar_categoria`, `salvar_servico` | Confirmada a falta de guarda de lote. Em instalação mista, o administrador real põe pessoa real em grupo do lote, pessoa do lote como coordenadora de grupo real (que passa a gerir membros dele e a receber o aviso com o nome de pessoa real), e aponta categoria sensível, serviço e grupo pai reais para grupo ou pessoa do lote. Registro real roteado assim pode ficar sem leitor (só o registro de incidente recusa grupo de outro lote, 20270104100000), e `grupo_restrito_id` é `on delete restrict`: a remoção do lote trava. Hoje o impacto é baixo porque não há carga de lote implementada; passa a ser real com a tela de escolha, que não distingue o lote (`listar_grupos` não o devolve). | E3 | Guarda nas RPCs, não em gatilho (a T029 insere o caso pelo dono de propósito) (C3). |
| G0031-04 | média | seção 8 | As provas 400 a 402 não cobrem o que se corrige acima, e a 402 tira dois filtros independentes de uma vez: um deles pode faltar sem que ela acuse, se a fixture só tiver um dos casos. A verificação de `anon` por chamada não distingue a falta do `revoke` (a guarda também devolve 42501). | leitura | C6. |
| G0031-05 | baixa | RF-M14, RF-M15, seção 6 | A contagem inclui registros do lote para o administrador real (RN-665: ficam fora para usuários reais). Ela exclui sensíveis e `em_uso` não: "Em uso" sem número numa categoria comum revela que há só registro sensível nela, e o "<n> registros usam esta categoria" afirma um total que não é total. | leitura | C4. A inferência binária fica como risco aceito, com a DA-06. |
| G0031-06 | baixa | RF-M02, CT-M06 | O requisito não fala de `generateMetadata` (o título do grupo vem de leitura) nem de `[grupo]` inválido para quem não administra. O padrão da área exige os dois depois da guarda. | `app/administracao/_sessao.ts`, AGENTS.md | C5. |
| G0031-07 | baixa | seção 7 (CSV), RF-M10 | Sem falha hoje. O texto é constante; se um dia entrar nome de grupo ou de pessoa no CSV, deixa de ser. | leitura | C7. |

## 3. DA-03: sem reautenticação para grupo e categoria sensível

**Aceita para esta versão, com condição (C2).** O argumento da spec vale em parte: a tela não cria capacidade, porque as três ações (incluir membro, `definir_acessos_grupo`, `salvar_categoria`) já respondem à Data API com o cookie do administrador, e exigir o código só na tela não fecharia nada. Mas a inclusão de si mesmo num grupo sensível dá leitura que o papel de administrador não tem (RN-525), efeito comparável ao de ganhar `auditor`, que pede a reautenticação (RF-D20). Sem ela, o que sobra é detecção: trilha (existe) e aviso (incompleto, G0031-02). Por isso o aviso é condição, e a reautenticação no banco (acrescentar as RPCs de grupo e categoria sensível à tabela do RF-D20) fica registrada como risco residual e pendência que a revisão humana precisa aceitar antes do primeiro uso com dado sensível real. Não se aplica a `definir_acessos_grupo` sozinho: nenhum nível abre registro sensível.

Consequência da C1, para o PO: o auditor recebe 404 na área nesta versão, e o administrador sem acesso recebe a recusa. Ninguém explica pela tela o acesso a um registro sensível, o que é divergência declarada do RF-329 (motivo "acesso sensível"). Não bloqueia.

## 4. Evidências

Fixtures do ensaio, administrador sem vínculo com o registro (`...000e`), RITM0000003 sensível do grupo 3 "RH Confidencial".

- **E1.** O administrador não lê o registro (`select` devolve 0). `explicar_acesso(solicitante, 'RITM0000003')` devolve `ve: true` e `motivos: [solicitante, participante beneficiario]`, com `titulo: null` e `sensivel: true`. Nenhuma linha em `public.auditoria` da consulta.
- **E2.** `incluir_membro_grupo(3, proprio_uuid)`: passa a ler o RITM0000003 e nasce 0 aviso (o grupo não tinha coordenador). Com coordenador e a marca, 1 aviso; com `restrito = false` e coordenador, lê e nasce 0 aviso.
- **E3.** `incluir_membro_grupo` aceitou pessoa real num grupo do lote e pessoa do lote como coordenadora do grupo real 1; `salvar_categoria` aceitou categoria sensível real com grupo do lote, `salvar_grupo` aceitou pai do lote e `salvar_servico` aceitou grupo e dono do lote.

## 5. Condições para quem implementa

Migrações novas por `npx supabase migration new`, cópia inteira da definição vigente, sem editar migração aplicada, mesma assinatura (R10). Se alguma cópia tiver linha que as provas procuram, seguir a regra das linhas de forma fixa e não repeti-las no cabeçalho.

- **C1 (G0031-01), antes de publicar o RF-M11.** Em `explicar_acesso`: registro sensível cujo leitor não passa `privado.passa_trava_sensivel` é recusado com SQLSTATE próprio (traduzido em `lib/dados/administracao.ts` para "Este registro é sensível e a explicação não está disponível para você."); o motivo `item_da_requisicao` que aponta item sensível que o leitor não passa é omitido (só ele: a tarefa filha não diverge do pai na marca sensível, por `privado.proteger_identidade_tarefa`, então filtrar `pai` e `tarefa_filha` seria linha morta); a consulta atendida grava `acesso.explicado` por `privado.registrar_acao_de_pessoas` (pessoa e número, sem título). O auditor, que passa a trava, continua recebendo tudo. Ensaio (AES05): recusa ao administrador no sensível, controle positivo no não sensível e com o administrador membro do grupo restrito, item sensível de REQ comum omitido, linha da trilha. Teste unitário da mensagem e o mesmo comportamento no falso do e2e. Cortar o RF-M11 (lista de corte da seção 11) não dispensa a correção da RPC: se for cortado, ela vira pendência com prazo antes do primeiro uso com dado sensível.
- **C2 (G0031-02, DA-03).** Em `incluir_membro_grupo`, o aviso da RN-531 segue o que a trava abre, não só a marca. Vale quando o grupo: tem `restrito`; ou está configurado como sensível (`grupo_restrito_id` de categoria sensível ativa ou de item sensível, ou linha em `grupos_acesso_sensivel`); ou já abre registro sensível por `passa_trava_sensivel` (`tarefas` com `sensivel` e `grupo_restrito_id` ou `grupo_atribuido_id` igual ao grupo, ou linha em `grupos_sensiveis_tarefa` de registro sensível). Quando não há coordenador além de quem age e da pessoa incluída, avisa os demais administradores ativos. Vale na primeira inclusão. Resíduos declarados: inclusão vinda de convite (`privado.concluir_convite`, sem cópia) e registro sensível que chega ao grupo depois da inclusão. A RF-M06 confirma também o desligar de "Restrito". A seção 7 da spec passa a dizer o que o aviso cobre. O risco da falta de reautenticação entra no registro de riscos.
- **C3 (G0031-03).** Sem `instalacao.demo_dedicada`, recusar com 22023 quando o lote diverge: pessoa e grupo em `incluir_membro_grupo` e em `privado.grupos_do_convite`; grupo e pai em `salvar_grupo`; grupo do lote em `salvar_categoria`; grupo ou dono do lote em `salvar_servico`. `grupos_do_convite` cobre `convidar_usuario` e `importar_usuarios`. A guarda fica nas RPCs, não em gatilho. Mensagem na tela, sem citar o lote de outra pessoa. A T029 e a bateria inteira continuam verdes.
- **C4 (G0031-05).** RF-M14 passa a dizer que a contagem não inclui registros sensíveis (por exemplo, "Ao menos <n> registros usam esta categoria. Eles não mudam."). Registros do lote de demonstração continuam na contagem: a RN-665 diz que o administrador real vê os dois, e só ele chama a função.
- **C5 (G0031-06).** Toda página, inclusive `/administracao`, e todo `generateMetadata` chamam `sessaoDaAdministracao()` antes de `params`, `searchParams` e de qualquer leitura. CT-M06 cobre o `generateMetadata`; CT-M19 inclui `/administracao`, `/administracao/grupos/abc` e um id inexistente, com resposta igual à da rota inexistente.
- **C6 (G0031-04).** Verificações AES com controle positivo e provas, cada uma removendo uma linha só, com a verificação que espera:

  | Prova | Tira | Espera |
  | --- | --- | --- |
  | 400 | a guarda de `contar_uso_de_categorias` | AES02 |
  | 401 | o `revoke` (troca por `grant` a `anon`); a verificação usa `has_function_privilege` | AES02 (parte `anon`) |
  | 402 | `not t.sensivel` (fixture: registro sensível em categoria comum) | AES03 |
  | 403 | `not c.sensivel` (fixture: registro comum em categoria sensível) | AES03 |
  | 404 | a recusa do sensível em `explicar_acesso` | AES05 |
  | 405 | a omissão do item sensível (fixture: REQ comum com RITM sensível) | AES05 |
  | 406 | a trilha da consulta | AES05 |
  | 407 | a guarda de lote de `incluir_membro_grupo` | AES da C3 |
  | 408 | a de `grupos_do_convite` | AES da C3 |
  | 409 | a de `salvar_categoria` | AES da C3 |
  | 410 | a do pai em `salvar_grupo` | AES da C3 |
  | 411 | a do grupo em `salvar_servico` | AES da C3 |
  | 412 | a do dono em `salvar_servico` | AES da C3 |
  | 413 | a condição de grupo sensível no aviso | AES da C2 |
  | 414 | o aviso aos administradores sem coordenador | AES da C2 |

  Nenhuma linha morta (mesma falha apontada no G1 da spec 0032, G0032-07). As provas 400 a 402 foram conferidas: a 400 é a única guarda da função nova, a 401 só acusa por `has_function_privilege`, e a 402 da spec só é viva separada em 402 e 403. A fixture da 403 (registro comum em categoria sensível) só se monta marcando a categoria como sensível depois de o registro existir, porque `trg_tarefas_categoria_sensivel` e a guarda do registro de incidente recusam o caminho direto; sem ela, `not t.sensivel` mascara o filtro e a prova passa no vazio. Não acrescentar recusa própria do perfil isolado em `contar_uso_de_categorias` nem em `explicar_acesso`: a guarda geral já o barra (`privado.papeis_atuais`), e a linha nunca seria alcançada. Na 413, cada origem (marca, categoria, item, lista, registro já atribuído ou restrito ao grupo) tem fixture em que só ela vale; a remoção de uma só origem, se escrita em linha própria, ganha número na folga.

  Fixtures `c2e00000-...`, arquivo antes do `configuracao.sql`, faixa 415 a 419 de folga. Se uma linha não puder ser removida sozinha, registrar o motivo na spec.
- **C7 (G0031-07).** O CSV continua só de `matrizEmCsv()`; qualquer valor novo passa por `campoCsv`, e dado de pessoa ou de registro exige emenda da spec (LGPD e trilha). CT-M04 confere que nenhum campo começa por `=`, `+`, `-` ou `@`.

A spec emendada com C1 a C4 (corpo ou seção de emenda) antes do primeiro commit de código dessas peças; a revisão de código (R19) confere o resto. Não há novo G1 completo.

## 6. Pendências propostas

Números pelo orquestrador.

| Texto proposto | Origem |
| --- | --- |
| Reautenticação no banco para incluir em grupo sensível, mudar grupo ou marca de categoria sensível e acesso por tipo (junto da PEND-282). | G0031-02, DA-03 |
| Inclusão por convite em grupo sensível não avisa os coordenadores (`privado.concluir_convite`). | C2 |
| Seletores de grupo e de pessoa não indicam o lote de demonstração. | G0031-03 |
| "Em uso" sem número revela categoria comum com só registros sensíveis. | G0031-05 |
